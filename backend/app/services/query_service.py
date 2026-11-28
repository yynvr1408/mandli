from __future__ import annotations

from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.entities import Transaction, utc_now
from app.repositories import ledger_repo
from app.services import ledger_service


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
) -> Dict[str, Any]:
    """Execute deterministic database-backed business queries and produce concise spoken responses."""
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
            msg = _localize(
                language,
                en=f"{top.name} owes the most at {format_inr(top.outstanding_paise)}. {len(debtors)} customers have pending balances.",
                hi=f"{top.name} पर सबसे ज्यादा {format_inr(top.outstanding_paise)} बाकी है। कुल {len(debtors)} ग्राहकों का उधार बाकी है।",
                te=f"{top.name} వద్ద అత్యధికంగా {format_inr(top.outstanding_paise)} బాకీ ఉంది. మొత్తం {len(debtors)} మందికి బాకీ ఉంది.",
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
                te="కస్టమర్లందరి ఖాతాలు సెటిల్ అయ్యాయి.",
            )
        else:
            names = ", ".join(f"{d.name} ({format_inr(d.outstanding_paise)})" for d in debtors[:3])
            msg = _localize(
                language,
                en=f"{len(debtors)} customers owe {format_inr(total_pending)} in total. Top pending: {names}.",
                hi=f"{len(debtors)} ग्राहकों पर कुल {format_inr(total_pending)} बाकी है। प्रमुख: {names}।",
                te=f"{len(debtors)} మంది కస్టమర్ల వద్ద మొత్తం {format_inr(total_pending)} బాకీ ఉంది. ముఖ్యంగా: {names}.",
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
                hi=f"आज की कुल बिक्री {format_inr(summary.total_sales_paise)} है (नकद {format_inr(summary.cash_sales_paise)} और उधार {format_inr(summary.credit_given_paise)})।",
                te=f"ఈరోజు మొత్తం అమ్మకాలు {format_inr(summary.total_sales_paise)} (నగదు {format_inr(summary.cash_sales_paise)}, అప్పు {format_inr(summary.credit_given_paise)}).",
            )
        elif intent == "query_daily_expenses":
            msg = _localize(
                language,
                en=f"Today's recorded expenses are {format_inr(summary.total_expenses_paise)}.",
                hi=f"आज का कुल खर्च {format_inr(summary.total_expenses_paise)} दर्ज हुआ है।",
                te=f"ఈరోజు నమోదైన ఖర్చులు {format_inr(summary.total_expenses_paise)}.",
            )
        else:
            msg = _localize(
                language,
                en=f"You collected {format_inr(summary.cash_collected_paise)} today across cash sales and credit repayments.",
                hi=f"आज नकद बिक्री और उधार वसूली मिलाकर {format_inr(summary.cash_collected_paise)} प्राप्त हुए।",
                te=f"ఈరోజు నగదు అమ్మకాలు మరియు బాకీ వసూళ్లతో కలిపి {format_inr(summary.cash_collected_paise)} వసూలైంది.",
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
                te="అన్ని సరుకులు తగినంత స్టాక్‌లో ఉన్నాయి.",
            )
        else:
            preview = ", ".join(f"{it.name} ({it.stock_quantity} {it.unit})" for it in low[:4])
            suffix = f" and {len(low) - 4} more" if len(low) > 4 else ""
            msg = _localize(
                language,
                en=f"{len(low)} items are running low: {preview}{suffix}.",
                hi=f"{len(low)} सामान कम स्टॉक में हैं: {preview}।",
                te=f"{len(low)} సరుకుల స్టాక్ తక్కువగా ఉంది: {preview}.",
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
                hi=f"स्टॉक में '{item_name or ''}' नहीं मिला।",
                te=f"ఇన్వెంటరీలో '{item_name or ''}' కనబడలేదు.",
            )
            return {"query_type": intent, "records": [], "response_text": msg}
        qty = ledger_service.decimal_to_str(found.stock_quantity)
        msg = _localize(
            language,
            en=f"You have {qty} {found.unit} of {found.name} in stock.",
            hi=f"आपके पास {found.name} का {qty} {found.unit} स्टॉक उपलब्ध है।",
            te=f"మీ వద్ద {found.name} స్టాక్ {qty} {found.unit} ఉంది.",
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
            msg = _localize(
                language,
                en=f"{top['item_name']} sold the most this week ({top['quantity']} {top['unit']}, {format_inr(top['revenue_paise'])}).",
                hi=f"इस हफ्ते सबसे ज्यादा {top['item_name']} बिका ({top['quantity']} {top['unit']}, {format_inr(top['revenue_paise'])})।",
                te=f"ఈ వారం అత్యధికంగా {top['item_name']} అమ్ముడైంది ({top['quantity']} {top['unit']}, {format_inr(top['revenue_paise'])}).",
            )
        return {"query_type": intent, "records": serialized, "response_text": msg}

    return {
        "query_type": intent,
        "records": [],
        "response_text": "Query completed.",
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
        low_part = (
            f"{low_items[0].name} जैसे {len(low_items)} सामान कम हैं।"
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
        low_part = (
            f"{low_items[0].name} సహా {len(low_items)} సరుకుల స్టాక్ తక్కువగా ఉంది."
            if low_items
            else "అన్ని సరుకుల స్టాక్ సరిపడా ఉంది."
        )
        debtor_part = (
            f"అత్యధికంగా {top_debtor.name} వద్ద {format_inr(top_debtor.outstanding_paise)} బాకీ ఉంది."
            if top_debtor
            else "ఎవరి వద్దా బాకీ లేదు."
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
