from __future__ import annotations

import json
import logging
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.models.entities import Transaction, utc_now
from app.repositories import ledger_repo
from app.services import ledger_service
from app.services.speech_normalizer import translate_item_for_locale, translate_unit_for_locale

logger = logging.getLogger("mandli.query")


def format_inr(paise: int) -> str:
    rupees = Decimal(paise) / Decimal(100)
    if paise % 100 == 0:
        return f"₹{int(rupees):,}"
    return f"₹{rupees:,.2f}"


def answer_spoken_query(
    db: Session,
    *,
    shop_id: str,
    intent: str,
    language: str,
    customer_name: Optional[str] = None,
    item_name: Optional[str] = None,
    utterance: Optional[str] = None,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """Execute deterministic database-backed business queries and grounded general QA."""
    now = utc_now()
    today_str = now.date().isoformat()

    if intent == "query_top_debtors":
        debtors = ledger_service.get_ranked_debtors(db, shop_id)
        data = [
            {
                "customer_id": d.id,
                "name": d.name,
                "outstanding_paise": d.outstanding_paise,
                "oldest_unpaid_at": d.oldest_unpaid_at.isoformat() if d.oldest_unpaid_at else None,
                "is_simulated": d.is_simulated,
            }
            for d in debtors
        ]
        if not debtors:
            msg = _localize(
                language,
                en="No customers currently have pending balances.",
                hi="अभी किसी ग्राहक पर कोई उधार बाकी नहीं है।",
                te="ప్రస్తుతం ఏ కస్టమర్ వద్ద బాకీ లేదు.",
            )
        else:
            top = debtors[0]
            count = len(debtors)
            count_te = "ఒక కస్టమర్ వద్ద" if count == 1 else f"{count} మంది కస్టమర్ల వద్ద"
            msg = _localize(
                language,
                en=f"{top.name} owes the most at {format_inr(top.outstanding_paise)}. {count} customers have pending balances.",
                hi=f"{top.name} पर सबसे ज्यादा {format_inr(top.outstanding_paise)} बाकी है। कुल {count} ग्राहकों का उधार बाकी है।",
                te=f"{top.name} వద్ద అత్యధికంగా {format_inr(top.outstanding_paise)} బాకీ ఉంది. మొత్తం {count_te} బాకీ ఉంది.",
            )
        return {"query_type": intent, "records": data, "response_text": msg}

    if intent == "query_unpaid_customers":
        debtors = ledger_service.get_ranked_debtors(db, shop_id)
        data = [
            {"customer_id": d.id, "name": d.name, "outstanding_paise": d.outstanding_paise, "is_simulated": d.is_simulated}
            for d in debtors
        ]
        total_pending = sum(d.outstanding_paise for d in debtors)
        if not debtors:
            msg = _localize(
                language,
                en="All customer accounts are settled.",
                hi="सभी ग्राहकों का हिसाब चुकता है।",
                te="కస్టమర్లందరి బాకీలు పూర్తిగా తీరిపోయాయి.",
            )
        else:
            names_en = ", ".join(f"{d.name} ({format_inr(d.outstanding_paise)})" for d in debtors[:3])
            names_indic = ", ".join(f"{d.name} {format_inr(d.outstanding_paise)}" for d in debtors[:3])
            msg = _localize(
                language,
                en=f"{len(debtors)} customers owe {format_inr(total_pending)} in total. Top pending: {names_en}.",
                hi=f"{len(debtors)} ग्राहकों पर कुल {format_inr(total_pending)} बाकी है। प्रमुख नाम: {names_indic}।",
                te=f"{len(debtors)} మంది కస్టమర్ల వద్ద మొత్తం {format_inr(total_pending)} బాకీ ఉంది. ముఖ్యంగా: {names_indic}.",
            )
        return {"query_type": intent, "records": data, "response_text": msg}

    if intent == "query_customer_balance":
        balances = ledger_service.get_customer_balances(db, shop_id)
        target = None
        if customer_name:
            lower = customer_name.strip().lower()
            for b in balances:
                if b.name.lower() == lower or b.name.lower().startswith(lower):
                    target = b
                    break
        if target is None:
            msg = _localize(
                language,
                en=f"I could not find customer '{customer_name or ''}' in your ledger.",
                hi=f"खाते में ग्राहक '{customer_name or ''}' नहीं मिला।",
                te=f"మీ ఖాతాలో '{customer_name or ''}' అనే కస్టమర్ కనబడలేదు.",
            )
            return {"query_type": intent, "records": [], "response_text": msg}
        msg = _localize(
            language,
            en=f"{target.name} currently owes {format_inr(target.outstanding_paise)}.",
            hi=f"{target.name} पर अभी {format_inr(target.outstanding_paise)} बाकी है।",
            te=f"{target.name} వద్ద ప్రస్తుతం {format_inr(target.outstanding_paise)} బాకీ ఉంది.",
        )
        return {
            "query_type": intent,
            "records": [target.model_dump(mode="json")],
            "response_text": msg,
        }

    if intent == "query_pending_credit":
        debtors = ledger_service.get_ranked_debtors(db, shop_id)
        total_pending = sum(d.outstanding_paise for d in debtors)
        msg = _localize(
            language,
            en=f"Total pending customer credit is {format_inr(total_pending)} across {len(debtors)} customers.",
            hi=f"ग्राहकों पर कुल {format_inr(total_pending)} उधार बाकी है ({len(debtors)} ग्राहक)।",
            te=f"{len(debtors)} మంది కస్టమర్ల నుండి రావాల్సిన మొత్తం బాకీ {format_inr(total_pending)}.",
        )
        return {
            "query_type": intent,
            "total_pending_paise": total_pending,
            "customer_count": len(debtors),
            "response_text": msg,
        }

    if intent in ("query_daily_sales", "query_daily_expenses", "query_daily_collections"):
        summary = ledger_service.get_daily_summary(db, shop_id, today_str)
        if intent == "query_daily_sales":
            msg = _localize(
                language,
                en=f"Today's total sales are {format_inr(summary.total_sales_paise)} ({format_inr(summary.cash_sales_paise)} cash and {format_inr(summary.credit_given_paise)} credit).",
                hi=f"आज की कुल बिक्री {format_inr(summary.total_sales_paise)} है, इसमें नकद {format_inr(summary.cash_sales_paise)} और उधार {format_inr(summary.credit_given_paise)} है।",
                te=f"ఈరోజు మొత్తం అమ్మకాలు {format_inr(summary.total_sales_paise)}, అందులో నగదు {format_inr(summary.cash_sales_paise)}, బాకీ {format_inr(summary.credit_given_paise)}.",
            )
        elif intent == "query_daily_expenses":
            msg = _localize(
                language,
                en=f"Today's recorded expenses are {format_inr(summary.total_expenses_paise)}.",
                hi=f"आज का कुल खर्च {format_inr(summary.total_expenses_paise)} दर्ज हुआ है।",
                te=f"ఈరోజు నమోదైన ఖర్చు {format_inr(summary.total_expenses_paise)}.",
            )
        else:
            msg = _localize(
                language,
                en=f"You collected {format_inr(summary.cash_collected_paise)} today across cash sales and credit repayments.",
                hi=f"आज नकद बिक्री और उधार वसूली मिलाकर {format_inr(summary.cash_collected_paise)} मिले हैं।",
                te=f"ఈరోజు నగదు అమ్మకాలు, బాకీ వసూళ్లతో కలిపి {format_inr(summary.cash_collected_paise)} వచ్చాయి.",
            )
        return {"query_type": intent, "summary": summary.model_dump(mode="json"), "response_text": msg}

    if intent == "query_low_stock":
        items = ledger_service.list_items_out(db, shop_id)
        low = [it for it in items if it.is_low_stock]
        if not low:
            msg = _localize(
                language,
                en="All products are adequately stocked.",
                hi="सभी सामान पर्याप्त स्टॉक में हैं।",
                te="అన్ని సరుకులు సరిపడా స్టాక్ లో ఉన్నాయి.",
            )
        else:
            preview_en = ", ".join(f"{it.name} ({it.stock_quantity} {it.unit})" for it in low[:4])
            preview_loc = ", ".join(
                f"{translate_item_for_locale(it.name, language)} {it.stock_quantity} {translate_unit_for_locale(it.unit, language)}"
                for it in low[:4]
            )
            suffix = f" and {len(low) - 4} more" if len(low) > 4 else ""
            msg = _localize(
                language,
                en=f"{len(low)} items are running low: {preview_en}{suffix}.",
                hi=f"{len(low)} सामान कम बचे हैं: {preview_loc}।",
                te=f"{len(low)} సరుకుల నిల్వ తక్కువగా ఉంది: {preview_loc}.",
            )
        return {
            "query_type": intent,
            "records": [it.model_dump(mode="json") for it in low],
            "response_text": msg,
        }

    if intent == "query_item_stock":
        found = ledger_repo.find_item_by_name(db, shop_id, item_name or "")
        if not found:
            msg = _localize(
                language,
                en=f"Item '{item_name or ''}' was not found in your inventory.",
                hi=f"स्टॉक में {item_name or ''} नहीं मिला।",
                te=f"దుకాణం స్టాక్ లో {item_name or ''} కనబడలేదు.",
            )
            return {"query_type": intent, "records": [], "response_text": msg}
        qty = ledger_service.decimal_to_str(found.stock_quantity)
        item_loc = translate_item_for_locale(found.name, language)
        unit_loc = translate_unit_for_locale(found.unit, language)
        msg = _localize(
            language,
            en=f"You have {qty} {found.unit} of {found.name} in stock.",
            hi=f"आपके पास {item_loc} का {qty} {unit_loc} स्टॉक उपलब्ध है।",
            te=f"మీ వద్ద {item_loc} నిల్వ {qty} {unit_loc} ఉంది.",
        )
        return {
            "query_type": intent,
            "records": [
                {
                    "item_id": found.id,
                    "name": found.name,
                    "stock_quantity": qty,
                    "unit": found.unit,
                    "is_low_stock": found.stock_quantity <= found.reorder_level,
                }
            ],
            "response_text": msg,
        }

    if intent == "query_top_selling":
        cutoff = now - timedelta(days=7)
        txs = list(
            db.scalars(
                select(Transaction)
                .options(selectinload(Transaction.items))
                .where(
                    Transaction.shop_id == shop_id,
                    Transaction.status == "committed",
                    Transaction.type.in_(["sale", "credit_sale"]),
                    Transaction.created_at >= cutoff,
                )
            )
        )
        totals: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {"item_name": "", "unit": "", "quantity": Decimal("0"), "revenue_paise": 0}
        )
        for tx in txs:
            for ti in tx.items:
                entry = totals[ti.item_name]
                entry["item_name"] = ti.item_name
                entry["unit"] = ti.unit
                entry["quantity"] += ti.quantity
                entry["revenue_paise"] += ti.total_amount_paise
        ranked = sorted(totals.values(), key=lambda x: (-x["revenue_paise"], -x["quantity"]))[:5]
        serialized = [
            {
                "item_name": r["item_name"],
                "unit": r["unit"],
                "quantity": ledger_service.decimal_to_str(r["quantity"]),
                "revenue_paise": r["revenue_paise"],
            }
            for r in ranked
        ]
        if not serialized:
            msg = _localize(
                language,
                en="No itemised sales were recorded in the last 7 days.",
                hi="पिछले 7 दिनों में कोई आइटम बिक्री दर्ज नहीं हुई है।",
                te="గత 7 రోజుల్లో వస్తువుల వారీగా అమ్మకాలు నమోదు కాలేదు.",
            )
        else:
            top = serialized[0]
            top_item_loc = translate_item_for_locale(top["item_name"], language)
            top_unit_loc = translate_unit_for_locale(top["unit"], language)
            msg = _localize(
                language,
                en=f"{top['item_name']} sold the most this week ({top['quantity']} {top['unit']}, {format_inr(top['revenue_paise'])}).",
                hi=f"इस हफ्ते सबसे ज्यादा {top_item_loc} बिका, कुल {top['quantity']} {top_unit_loc}, {format_inr(top['revenue_paise'])}।",
                te=f"ఈ వారం ఎక్కువగా {top_item_loc} అమ్ముడైంది, మొత్తం {top['quantity']} {top_unit_loc}, విలువ {format_inr(top['revenue_paise'])}.",
            )
        return {"query_type": intent, "records": serialized, "response_text": msg}

    if intent == "query_last_transaction":
        return _answer_last_transaction(
            db,
            shop_id=shop_id,
            language=language,
            tx_filter=notes,
            customer_name=customer_name,
            item_name=item_name,
        )

    if intent == "query_general":
        return _answer_general_question(
            db,
            shop_id=shop_id,
            language=language,
            utterance=utterance or notes or "",
            customer_name=customer_name,
            item_name=item_name,
        )

    return {
        "query_type": intent,
        "records": [],
        "response_text": "Query completed.",
    }


def _serialize_tx_record(tx: Transaction, cust_map: Dict[str, str]) -> Dict[str, Any]:
    cust = cust_map.get(tx.customer_id) if tx.customer_id else None
    item_parts = [
        f"{ledger_service.decimal_to_str(it.quantity)} {it.unit} {it.item_name}"
        for it in (tx.items or [])
    ]
    return {
        "id": tx.id,
        "type": tx.type,
        "customer_name": cust,
        "total_amount_paise": tx.total_amount_paise,
        "amount_display": format_inr(tx.total_amount_paise),
        "payment_method": tx.payment_method,
        "items_summary": ", ".join(item_parts) if item_parts else None,
        "notes": tx.notes,
        "raw_utterance": tx.raw_utterance,
        "created_at": tx.created_at.isoformat() if tx.created_at else None,
    }


def _answer_last_transaction(
    db: Session,
    *,
    shop_id: str,
    language: str,
    tx_filter: Optional[str] = None,
    customer_name: Optional[str] = None,
    item_name: Optional[str] = None,
) -> Dict[str, Any]:
    customers = ledger_repo.list_customers(db, shop_id)
    cust_map = {c.id: c.name for c in customers}
    txs = ledger_repo.list_transactions(db, shop_id, limit=80, include_cancelled=False)
    committed = [t for t in txs if t.status == "committed"]

    filter_norm = (tx_filter or "all").strip().lower()
    if filter_norm not in ("", "all"):
        if filter_norm == "sale":
            # Include cash/UPI sales and credit sales if user simply asked "last sale", preferring matching type
            candidates = [t for t in committed if t.type == "sale"] or [
                t for t in committed if t.type in ("sale", "credit_sale")
            ]
        else:
            candidates = [t for t in committed if t.type == filter_norm]
    else:
        candidates = committed

    if customer_name:
        c_low = customer_name.strip().lower()
        filtered_c = [
            t for t in candidates
            if t.customer_id and c_low in (cust_map.get(t.customer_id, "").lower())
        ]
        if filtered_c:
            candidates = filtered_c

    if item_name:
        i_low = item_name.strip().lower()
        filtered_i = [
            t for t in candidates
            if any(i_low in (it.item_name or "").lower() for it in (t.items or []))
            or i_low in (t.raw_utterance or "").lower()
        ]
        if filtered_i:
            candidates = filtered_i

    if not candidates:
        type_labels_hi = {
            "all": "लेनदेन",
            "sale": "नकद बिक्री",
            "credit_sale": "उधार बिक्री",
            "purchase": "सामान खरीद",
            "repayment": "उधार वसूली",
            "expense": "खर्च",
        }
        type_labels_te = {
            "all": "లావాదేవీ",
            "sale": "నగదు అమ్మకం",
            "credit_sale": "బాకీ అమ్మకం",
            "purchase": "కొనుగోలు",
            "repayment": "బాకీ చెల్లింపు",
            "expense": "ఖర్చు",
        }
        label_en = filter_norm.replace("_", " ") if filter_norm != "all" else "transaction"
        label_hi = type_labels_hi.get(filter_norm, "लेनदेन")
        label_te = type_labels_te.get(filter_norm, "లావాదేవీ")
        msg = _localize(
            language,
            en=f"No {label_en} entries have been recorded yet.",
            hi=f"अभी तक कोई {label_hi} दर्ज नहीं हुई है।",
            te=f"ఇప్పటివరకు ఎలాంటి {label_te} నమోదు కాలేదు.",
        )
        return {"query_type": "query_last_transaction", "records": [], "response_text": msg}

    latest = candidates[0]
    rec = _serialize_tx_record(latest, cust_map)
    amt_str = rec["amount_display"]
    time_str_en = latest.created_at.strftime("%d %b, %I:%M %p") if latest.created_at else ""
    time_str_loc = _format_spoken_datetime(latest.created_at, language)
    item_desc_en = f" for {rec['items_summary']}" if rec["items_summary"] else ""
    loc_item_parts = [
        f"{ledger_service.decimal_to_str(it.quantity)} {translate_unit_for_locale(it.unit, language)} {translate_item_for_locale(it.item_name, language)}"
        for it in (latest.items or [])
    ]
    items_loc = ", ".join(loc_item_parts)
    cust_desc = f" with {rec['customer_name']}" if rec["customer_name"] else ""
    type_en = latest.type.replace("_", " ")
    type_hi = {
        "sale": "नकद बिक्री",
        "credit_sale": "उधार बिक्री",
        "purchase": "सामान खरीद",
        "repayment": "उधार वसूली",
        "expense": "खर्च",
    }.get(latest.type, type_en)
    type_te = {
        "sale": "నగదు అమ్మకం",
        "credit_sale": "బాకీ అమ్మకం",
        "purchase": "సరుకు కొనుగోలు",
        "repayment": "బాకీ చెల్లింపు",
        "expense": "ఖర్చు",
    }.get(latest.type, type_en)

    cust_name = rec["customer_name"] or ""
    pay_part_en = f" via {latest.payment_method.upper()}" if latest.payment_method else ""
    time_part_en = f" on {time_str_en}" if time_str_en else ""
    time_part_hi = f", {time_str_loc} को" if time_str_loc else ""
    time_part_te = f", {time_str_loc} న" if time_str_loc else ""
    items_part_hi = f", {items_loc}" if items_loc else ""
    items_part_te = f", {items_loc}" if items_loc else ""
    cust_part_hi = f", ग्राहक {cust_name}" if cust_name else ""
    cust_part_te = f", కస్టమర్ {cust_name}" if cust_name else ""

    msg = _localize(
        language,
        en=f"Your last {type_en} was {amt_str}{item_desc_en}{cust_desc}{pay_part_en}{time_part_en}.",
        hi=f"आपकी आखिरी {type_hi} {amt_str} की थी{items_part_hi}{cust_part_hi}{time_part_hi}।",
        te=f"మీ చివరి {type_te} {amt_str} కు జరిగింది{items_part_te}{cust_part_te}{time_part_te}.",
    )
    return {
        "query_type": "query_last_transaction",
        "records": [_serialize_tx_record(t, cust_map) for t in candidates[:5]],
        "response_text": msg,
    }


def _format_spoken_datetime(dt: Any, language: str) -> str:
    if not dt:
        return ""
    months_hi = ["", "जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]
    months_te = ["", "జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"]
    day = dt.day
    mo = dt.month
    hr24 = dt.hour
    mn = dt.minute
    hr12 = hr24 % 12 or 12
    if language.startswith("hi"):
        period = "रात" if (hr24 >= 20 or hr24 < 4) else ("सुबह" if hr24 < 12 else ("दोपहर" if hr24 < 17 else "शाम"))
        t_part = f"{period} {hr12} बजे" if mn == 0 else f"{period} {hr12}:{mn:02d}"
        return f"{day} {months_hi[mo]}, {t_part}"
    if language.startswith("te"):
        period = "రాత్రి" if (hr24 >= 20 or hr24 < 4) else ("ఉదయం" if hr24 < 12 else ("మధ్యాహ్నం" if hr24 < 16 else "సాయంత్రం"))
        t_part = f"{period} {hr12} గంటలకు" if mn == 0 else f"{period} {hr12}:{mn:02d}"
        return f"{day} {months_te[mo]}, {t_part}"
    return dt.strftime("%d %b, %I:%M %p")


def _build_shop_qa_snapshot(db: Session, shop_id: str) -> Dict[str, Any]:
    now = utc_now()
    today_str = now.date().isoformat()
    yesterday_str = (now.date() - timedelta(days=1)).isoformat()

    today_sum = ledger_service.get_daily_summary(db, shop_id, today_str)
    yest_sum = ledger_service.get_daily_summary(db, shop_id, yesterday_str)
    debtors = ledger_service.get_ranked_debtors(db, shop_id)
    items = ledger_service.list_items_out(db, shop_id)
    customers = ledger_repo.list_customers(db, shop_id)
    cust_map = {c.id: c.name for c in customers}
    txs = ledger_repo.list_transactions(db, shop_id, limit=15, include_cancelled=False)

    return {
        "today_date": today_str,
        "today": {
            "total_sales": format_inr(today_sum.total_sales_paise),
            "cash_sales": format_inr(today_sum.cash_sales_paise),
            "credit_given": format_inr(today_sum.credit_given_paise),
            "purchases": format_inr(today_sum.total_purchases_paise),
            "expenses": format_inr(today_sum.total_expenses_paise),
            "cash_collected": format_inr(today_sum.cash_collected_paise),
            "total_outstanding_udhaar": format_inr(today_sum.outstanding_credit_paise),
        },
        "yesterday": {
            "total_sales": format_inr(yest_sum.total_sales_paise),
            "cash_collected": format_inr(yest_sum.cash_collected_paise),
            "expenses": format_inr(yest_sum.total_expenses_paise),
        },
        "recent_transactions": [
            _serialize_tx_record(t, cust_map)
            for t in txs
            if t.status == "committed"
        ][:12],
        "top_debtors": [
            {"name": d.name, "outstanding": format_inr(d.outstanding_paise)}
            for d in debtors[:8]
        ],
        "low_stock_items": [
            {"name": it.name, "qty": str(it.stock_quantity), "unit": it.unit}
            for it in items if it.is_low_stock
        ][:10],
        "catalog_sample": [
            {
                "name": it.name,
                "qty": str(it.stock_quantity),
                "unit": it.unit,
                "price": format_inr(it.default_price_paise),
            }
            for it in items[:25]
        ],
    }


def _call_llm_grounded_qa(utterance: str, language: str, snapshot: Dict[str, Any]) -> Optional[str]:
    settings = get_settings()
    chain = settings.fast_llm_chain
    if not chain:
        return None

    lang_name = (
        "Hindi (Devanagari script)"
        if language.startswith("hi")
        else ("Telugu (Telugu script)" if language.startswith("te") else "English")
    )
    prompt = (
        f"You are Mandli, an intelligent voice shop assistant for an Indian retail store.\n"
        f"Reply in {lang_name} using 1 to 3 clear, natural spoken sentences.\n"
        "STRICT RULES:\n"
        "1. Answer ONLY using facts in SHOP_DATA below. Never invent transactions, names, or prices.\n"
        "2. For voice clarity in Hindi or Telugu: spell numbers and amounts out cleanly in native words or write ₹ amounts cleanly without parentheses, markdown bullets, asterisks, or English date codes.\n"
        "3. Translate item names, payment modes (cash/credit/UPI), and dates into natural everyday Hindi or Telugu when replying in those languages.\n"
        "4. If the question is a greeting or general help request, briefly answer and suggest 1-2 examples of what the user can speak.\n\n"
        f"SHOP_DATA:\n{json.dumps(snapshot, ensure_ascii=False)}\n\n"
        f"User question: {utterance}\n"
        "Response text only:"
    )

    timeout = httpx.Timeout(8.0)
    for provider, api_key, model in chain:
        try:
            if provider == "groq":
                chosen = model or "qwen/qwen3.8-27b"
                with httpx.Client(timeout=timeout) as client:
                    resp = client.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                        json={
                            "model": chosen,
                            "temperature": 0.1,
                            "max_tokens": 220,
                            "messages": [{"role": "user", "content": prompt}],
                        },
                    )
                    resp.raise_for_status()
                    ans = (resp.json()["choices"][0]["message"]["content"] or "").strip()
                    if ans:
                        return ans
            elif provider == "gemini":
                chosen = model or "gemini-3.5-flash-lite"
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{chosen}:generateContent?key={api_key}"
                with httpx.Client(timeout=timeout) as client:
                    resp = client.post(
                        url,
                        json={
                            "contents": [{"parts": [{"text": prompt}]}],
                            "generationConfig": {"temperature": 0.1, "maxOutputTokens": 220},
                        },
                    )
                    resp.raise_for_status()
                    ans = (resp.json()["candidates"][0]["content"]["parts"][0]["text"] or "").strip()
                    if ans:
                        return ans
            elif provider == "openai":
                chosen = model or "gpt-4o-mini"
                with httpx.Client(timeout=timeout) as client:
                    resp = client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                        json={
                            "model": chosen,
                            "temperature": 0.1,
                            "max_tokens": 220,
                            "messages": [{"role": "user", "content": prompt}],
                        },
                    )
                    resp.raise_for_status()
                    ans = (resp.json()["choices"][0]["message"]["content"] or "").strip()
                    if ans:
                        return ans
        except Exception as exc:
            logger.warning("Grounded QA provider %s failed (%s).", provider, type(exc).__name__)
    return None


def _answer_general_question(
    db: Session,
    *,
    shop_id: str,
    language: str,
    utterance: str,
    customer_name: Optional[str] = None,
    item_name: Optional[str] = None,
) -> Dict[str, Any]:
    low = (utterance or "").lower()
    snapshot = _build_shop_qa_snapshot(db, shop_id)

    # 1. Try grounded cloud LLM when keys exist for nuanced/arbitrary questions
    llm_answer = _call_llm_grounded_qa(utterance, language, snapshot)
    if llm_answer:
        return {
            "query_type": "query_general",
            "records": snapshot["recent_transactions"][:5],
            "response_text": llm_answer,
        }

    # 2. Deterministic offline/zero-key fallbacks for general & context-light questions
    if any(w in low for w in ["last ", "latest ", "recent ", "previous ", "आखिरी", "पिछला", "చివరి", "ఆఖరి"]):
        return _answer_last_transaction(
            db,
            shop_id=shop_id,
            language=language,
            tx_filter="sale" if ("sale" in low or "sold" in low or "అమ్మకం" in low or "बिक्री" in low) else "all",
            customer_name=customer_name,
            item_name=item_name,
        )

    if any(w in low for w in ["yesterday", "कल की", "कल का", "నిన్న"]):
        y = snapshot["yesterday"]
        msg = _localize(
            language,
            en=f"Yesterday's total sales were {y['total_sales']}, cash collected was {y['cash_collected']}, and expenses were {y['expenses']}.",
            hi=f"कल की कुल बिक्री {y['total_sales']}, नकद वसूली {y['cash_collected']} और खर्च {y['expenses']} रहा।",
            te=f"నిన్న మొత్తం అమ్మకాలు {y['total_sales']}, వసూలైన నగదు {y['cash_collected']}, ఖర్చు {y['expenses']}.",
        )
        return {"query_type": "query_general", "records": [y], "response_text": msg}

    if any(w in low for w in ["purchase", "restock", "खरीद", "కొనుగోలు"]):
        msg = _localize(
            language,
            en=f"Today's total stock purchases are {snapshot['today']['purchases']}.",
            hi=f"आज कुल {snapshot['today']['purchases']} की सामान खरीद दर्ज है।",
            te=f"ఈరోజు మొత్తం సరుకు కొనుగోళ్లు {snapshot['today']['purchases']}.",
        )
        return {"query_type": "query_general", "records": [snapshot["today"]], "response_text": msg}

    if item_name and any(w in low for w in ["price", "rate", "cost", "दाम", "भाव", "ధర", "రేటు"]):
        found = ledger_repo.find_item_by_name(db, shop_id, item_name)
        if found:
            price = format_inr(found.default_price_paise)
            qty = ledger_service.decimal_to_str(found.stock_quantity)
            item_loc = translate_item_for_locale(found.name, language)
            unit_loc = translate_unit_for_locale(found.unit, language)
            msg = _localize(
                language,
                en=f"{found.name} is priced at {price} per {found.unit}, with {qty} {found.unit} in stock.",
                hi=f"{item_loc} का भाव {price} प्रति {unit_loc} है और स्टॉक में {qty} {unit_loc} उपलब्ध है।",
                te=f"{item_loc} ధర {unit_loc} కు {price}, ప్రస్తుతం {qty} {unit_loc} స్టాక్ లో ఉంది.",
            )
            return {"query_type": "query_general", "records": [found.name], "response_text": msg}

    if customer_name:
        balances = ledger_service.get_customer_balances(db, shop_id)
        match = next(
            (b for b in balances if b.name.lower() == customer_name.lower() or b.name.lower().startswith(customer_name.lower())),
            None,
        )
        if match:
            bal = format_inr(match.outstanding_paise)
            msg = _localize(
                language,
                en=f"{match.name}'s current pending udhaar is {bal}. You can say '{match.name} paid' or '{match.name} took on credit' to update.",
                hi=f"{match.name} पर अभी {bal} उधार बाकी है। अपडेट करने के लिए बोलें कि {match.name} ने पैसे दिए या सामान उधार लिया।",
                te=f"{match.name} వద్ద ప్రస్తుతం {bal} బాకీ ఉంది. మార్చడానికి {match.name} డబ్బులు కట్టారు అని చెప్పండి.",
            )
            return {"query_type": "query_general", "records": [match.model_dump(mode="json")], "response_text": msg}

    if item_name:
        found = ledger_repo.find_item_by_name(db, shop_id, item_name)
        if found:
            price = format_inr(found.default_price_paise)
            qty = ledger_service.decimal_to_str(found.stock_quantity)
            item_loc = translate_item_for_locale(found.name, language)
            unit_loc = translate_unit_for_locale(found.unit, language)
            msg = _localize(
                language,
                en=f"You have {qty} {found.unit} of {found.name} at {price} per {found.unit}.",
                hi=f"आपके पास {item_loc} का {qty} {unit_loc} स्टॉक है, भाव {price} प्रति {unit_loc} है।",
                te=f"మీ వద్ద {item_loc} {qty} {unit_loc} ఉంది, ధర {unit_loc} కు {price}.",
            )
            return {"query_type": "query_general", "records": [found.name], "response_text": msg}

    # Comprehensive factual overview / friendly help fallback
    t = snapshot["today"]
    last_tx = snapshot["recent_transactions"][0] if snapshot["recent_transactions"] else None
    last_note = (
        f" Latest entry: {last_tx['type'].replace('_', ' ')} of {last_tx['amount_display']}."
        if last_tx
        else ""
    )
    msg = _localize(
        language,
        en=f"Today's sales are {t['total_sales']}, cash collected is {t['cash_collected']}, expenses are {t['expenses']}, and total udhaar is {t['total_outstanding_udhaar']}.{last_note} Ask me about any transaction, customer, or item!",
        hi=f"आज की कुल बिक्री {t['total_sales']}, नकद वसूली {t['cash_collected']}, खर्च {t['expenses']} और कुल उधार {t['total_outstanding_udhaar']} है। आप कोई भी पिछला सौदा, ग्राहक उधार या सामान पूछ सकते हैं!",
        te=f"ఈరోజు అమ్మకాలు {t['total_sales']}, నగదు వసూలు {t['cash_collected']}, ఖర్చు {t['expenses']}, మొత్తం బాకీ {t['total_outstanding_udhaar']}. మీరు ఏదైనా పాత లెక్క, కస్టమర్ బాకీ లేదా సరుకు వివరాలు అడగవచ్చు!",
    )
    return {
        "query_type": "query_general",
        "records": snapshot["recent_transactions"][:3],
        "response_text": msg,
    }


def build_spoken_briefing(db: Session, shop_id: str, language: str = "en-IN") -> Dict[str, Any]:
    """Build a crisp 15-second end-of-day spoken Hisaab summary for non-reading users."""
    summary = ledger_service.get_daily_summary(db, shop_id)
    debtors = ledger_service.get_ranked_debtors(db, shop_id)
    top_debtor = debtors[0] if debtors else None
    low_items = summary.low_stock_items

    sales_str = format_inr(summary.total_sales_paise)
    collected_str = format_inr(summary.cash_collected_paise)
    exp_str = format_inr(summary.total_expenses_paise)
    udhaar_str = format_inr(summary.outstanding_credit_paise)

    if language.startswith("hi"):
        first_low_hi = translate_item_for_locale(low_items[0].name, "hi-IN") if low_items else ""
        low_part = (
            f"{first_low_hi} जैसे {len(low_items)} सामान कम हैं।"
            if low_items
            else "सारा स्टॉक पर्याप्त है।"
        )
        debtor_part = (
            f"सबसे ज्यादा उधार {top_debtor.name} पर {format_inr(top_debtor.outstanding_paise)} बाकी है।"
            if top_debtor
            else "किसी ग्राहक पर उधार बाकी नहीं है।"
        )
        briefing = (
            f"नमस्ते! आज की कुल बिक्री {sales_str} रही, नकद वसूली {collected_str} और खर्च {exp_str} रहा। "
            f"कुल उधार {udhaar_str} बाकी है। {debtor_part} {low_part}"
        )
    elif language.startswith("te"):
        first_low_te = translate_item_for_locale(low_items[0].name, "te-IN") if low_items else ""
        low_part = (
            f"{first_low_te} తో కలిపి {len(low_items)} సరుకుల నిల్వ తక్కువగా ఉంది."
            if low_items
            else "అన్ని సరుకుల నిల్వ సరిపడా ఉంది."
        )
        debtor_part = (
            f"అత్యధికంగా {top_debtor.name} వద్ద {format_inr(top_debtor.outstanding_paise)} బాకీ ఉంది."
            if top_debtor
            else "ఎవరి దగ్గరా బాకీ లేదు."
        )
        briefing = (
            f"నమస్కారం! ఈరోజు మొత్తం అమ్మకాలు {sales_str}, చేతికి వచ్చిన నగదు {collected_str}, ఖర్చు {exp_str}. "
            f"మొత్తం రావాల్సిన బాకీ {udhaar_str}. {debtor_part} {low_part}"
        )
    else:
        low_part = (
            f"{len(low_items)} items including {low_items[0].name} are running low."
            if low_items
            else "All items are well stocked."
        )
        debtor_part = (
            f"{top_debtor.name} owes the most at {format_inr(top_debtor.outstanding_paise)}."
            if top_debtor
            else "No customers owe money."
        )
        briefing = (
            f"Namaste! Today's total sales are {sales_str}, cash collected is {collected_str}, and expenses are {exp_str}. "
            f"Total pending udhaar is {udhaar_str}. {debtor_part} {low_part}"
        )

    return {
        "shop_id": shop_id,
        "language": language,
        "briefing_text": briefing,
        "summary": summary.model_dump(mode="json"),
    }


def _localize(language: str, *, en: str, hi: str, te: str) -> str:
    if language.startswith("hi"):
        return hi
    if language.startswith("te"):
        return te
    return en
