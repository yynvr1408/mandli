from __future__ import annotations

from typing import Dict, Optional

from app.schemas.voice import ExtractedCommand
from app.services.ledger_service import decimal_to_str
from app.services.query_service import format_inr
from app.services.speech_normalizer import translate_item_for_locale, translate_unit_for_locale

_EXPENSE_REASON_MAP: Dict[str, Dict[str, str]] = {
    "hi": {
        "transport": "यातायात",
        "transportation": "यातायात",
        "rent": "किराया",
        "electricity": "बिजली बिल",
        "salary": "वेतन",
        "petrol": "पेट्रोल",
        "diesel": "डीज़ल",
        "ice": "बर्फ",
        "tea": "चाय",
    },
    "te": {
        "transport": "రవాణా",
        "transportation": "రవాణా",
        "rent": "అద్దె",
        "electricity": "కరెంట్ బిల్లు",
        "salary": "జీతం",
        "petrol": "పెట్రోల్",
        "diesel": "డీజిల్",
        "ice": "ఐస్",
        "tea": "టీ",
    },
}


def _localize_expense_reason(notes: Optional[str], language: str) -> str:
    clean = (notes or "").strip().rstrip(".!?,। ")
    if not clean:
        return ""
    lang = (language or "").lower()
    low = clean.lower()
    if lang.startswith("hi"):
        mapped = _EXPENSE_REASON_MAP["hi"].get(low)
        if not mapped:
            for k, v in _EXPENSE_REASON_MAP["hi"].items():
                if k in low:
                    mapped = v
                    break
        return f" {mapped or clean} के लिए"
    if lang.startswith("te"):
        mapped = _EXPENSE_REASON_MAP["te"].get(low)
        if not mapped:
            for k, v in _EXPENSE_REASON_MAP["te"].items():
                if k in low:
                    mapped = v
                    break
        return f" {mapped or clean} కోసం"
    return f" for {clean}"


def build_readback(cmd: ExtractedCommand, language: str) -> str:
    amount_str = format_inr(cmd.total_amount_paise or 0)
    qty_str = decimal_to_str(cmd.quantity) if cmd.quantity is not None else ""
    item_en = cmd.item or ""
    item_hi = translate_item_for_locale(item_en, "hi-IN")
    item_te = translate_item_for_locale(item_en, "te-IN")
    unit_en = cmd.unit or ""
    unit_hi = translate_unit_for_locale(unit_en, "hi-IN")
    unit_te = translate_unit_for_locale(unit_en, "te-IN")

    if cmd.intent == "credit_sale":
        cust = cmd.customer or _t(language, en="Customer", hi="ग्राहक", te="కస్టమర్")
        item_part_en = f" for {qty_str} {unit_en} {item_en}" if item_en and qty_str else (f" for {item_en}" if item_en else "")
        item_part_hi = f" {qty_str} {unit_hi} {item_hi} का" if item_hi and qty_str else (f" {item_hi} का" if item_hi else "")
        item_part_te = f" {qty_str} {unit_te} {item_te}" if item_te and qty_str else (f" {item_te}" if item_te else "")
        return _t(
            language,
            en=f"Record credit sale of {amount_str} for {cust}{item_part_en}. Confirm?",
            hi=f"{cust} के नाम {amount_str}{item_part_hi} उधार दर्ज करें। क्या इसे सेव कर दूं?",
            te=f"{cust} పేరు మీద {amount_str}{item_part_te} అప్పు రాయాలా? సేవ్ చేయాలా?",
        )

    if cmd.intent == "sale":
        if cmd.item and qty_str:
            return _t(
                language,
                en=f"Record sale of {qty_str} {unit_en} {item_en} for {amount_str}. Confirm?",
                hi=f"{qty_str} {unit_hi} {item_hi} की बिक्री {amount_str} में दर्ज करें। सेव करें?",
                te=f"{qty_str} {unit_te} {item_te} అమ్మకం {amount_str} కు సేవ్ చేయాలా?",
            )
        return _t(
            language,
            en=f"Record sale of {amount_str}. Confirm?",
            hi=f"{amount_str} की बिक्री दर्ज करें। सेव करें?",
            te=f"{amount_str} అమ్మకం నమోదు చేయాలా? సేవ్ చేయాలా?",
        )

    if cmd.intent == "purchase":
        return _t(
            language,
            en=f"Record stock purchase of {qty_str} {unit_en} {item_en or 'stock'} for total {amount_str}. Confirm?",
            hi=f"{qty_str} {unit_hi} {item_hi or 'सामान'} की खरीद कुल {amount_str} में दर्ज करें। सेव करें?",
            te=f"{qty_str} {unit_te} {item_te or 'సరుకు'} కొనుగోలు మొత్తం {amount_str} కు సేవ్ చేయాలా?",
        )

    if cmd.intent == "repayment":
        cust = cmd.customer or _t(language, en="Customer", hi="ग्राहक", te="కస్టమర్")
        return _t(
            language,
            en=f"Record repayment of {amount_str} from {cust}. Confirm?",
            hi=f"{cust} से {amount_str} का भुगतान प्राप्त दर्ज करें। सेव करें?",
            te=f"{cust} నుండి {amount_str} చెల్లింపు వచ్చినట్లు సేవ్ చేయాలా?",
        )

    if cmd.intent == "expense":
        reason = _localize_expense_reason(cmd.notes, language)
        return _t(
            language,
            en=f"Record expense of {amount_str}{reason}. Confirm?",
            hi=f"{amount_str} का खर्च{reason} दर्ज करें। सेव करें?",
            te=f"{amount_str} ఖర్చు{reason} నమోదు చేయాలా? సేవ్ చేయాలా?",
        )

    if cmd.intent == "correction":
        qty_en = f"{qty_str} {unit_en} ".strip() if qty_str else ""
        qty_hi = f"{qty_str} {unit_hi} ".strip() if qty_str else ""
        qty_te = f"{qty_str} {unit_te} ".strip() if qty_str else ""
        amt_note = f", {amount_str}" if cmd.total_amount_paise else ""
        return _t(
            language,
            en=f"Revise your last transaction to {qty_en}{item_en}{amt_note}. Original record will stay preserved. Confirm?",
            hi=f"पिछले लेनदेन को {qty_hi}{item_hi}{amt_note} में सुधारें। पुराना रिकॉर्ड सुरक्षित रहेगा। सेव करें?",
            te=f"చివరి లెక్కను {qty_te}{item_te}{amt_note} కు మార్చాలా? పాత రికార్డు భద్రంగా ఉంటుంది. సేవ్ చేయాలా?",
        )

    if cmd.intent == "create_reminder":
        cust = cmd.customer or _t(language, en="Customer", hi="ग्राहक", te="కస్టమర్")
        return _t(
            language,
            en=f"Create a payment collection reminder draft for {cust} (will NOT send automatically). Confirm?",
            hi=f"{cust} के लिए भुगतान याद दिलाने का संदेश तैयार करें, यह अपने आप नहीं भेजा जाएगा। सेव करें?",
            te=f"{cust} కోసం డబ్బు గుర్తుచేసే సందేశం తయారు చేయాలా? ఇది తనంతట తానుగా వెళ్ళదు. సేవ్ చేయాలా?",
        )

    if cmd.intent == "learn_alias":
        target = cmd.item or cmd.customer or "item"
        return _t(
            language,
            en=f"Teach Mandli that '{cmd.alias_phrase}' means '{target}' for your shop. Confirm?",
            hi=f"मंडली को सिखाएं कि आपकी दुकान में {cmd.alias_phrase} का मतलब {target} है। सेव करें?",
            te=f"మీ దుకాణంలో {cmd.alias_phrase} అంటే {target} అని మండలికి నేర్పించాలా? సేవ్ చేయాలా?",
        )

    if cmd.intent == "update_item_price":
        return _t(
            language,
            en=f"Set default price of {item_en or 'item'} to {amount_str}. Confirm?",
            hi=f"{item_hi or 'सामान'} की कीमत {amount_str} सेट करें। सेव करें?",
            te=f"{item_te or 'వస్తువు'} ధరను {amount_str} కు మార్చాలా? సేవ్ చేయాలా?",
        )

    return _t(
        language,
        en=f"Confirm this operation ({amount_str})?",
        hi=f"क्या आप {amount_str} के इस लेनदेन को सेव करना चाहते हैं?",
        te=f"{amount_str} లెక్కను సేవ్ చేయాలా?",
    )


def build_commit_response(
    *,
    intent: str,
    total_amount_paise: int,
    language: str,
    customer_name: Optional[str] = None,
    new_balance_paise: Optional[int] = None,
    item_name: Optional[str] = None,
    new_stock_str: Optional[str] = None,
    unit: Optional[str] = None,
) -> str:
    amount_str = format_inr(total_amount_paise)
    item_hi = translate_item_for_locale(item_name, "hi-IN")
    item_te = translate_item_for_locale(item_name, "te-IN")
    unit_hi = translate_unit_for_locale(unit, "hi-IN")
    unit_te = translate_unit_for_locale(unit, "te-IN")

    if intent == "repayment" and customer_name:
        bal_str = format_inr(max(0, new_balance_paise or 0))
        return _t(
            language,
            en=f"{customer_name} paid {amount_str}. Outstanding balance is now {bal_str}.",
            hi=f"{customer_name} ने {amount_str} चुकाए। अब बाकी उधार {bal_str} है।",
            te=f"{customer_name} {amount_str} కట్టారు. ఇప్పుడు మిగిలిన బాకీ {bal_str}.",
        )
    if intent == "credit_sale" and customer_name:
        bal_str = format_inr(max(0, new_balance_paise or 0))
        return _t(
            language,
            en=f"Credit sale of {amount_str} recorded for {customer_name}. Total balance is now {bal_str}.",
            hi=f"{customer_name} के नाम {amount_str} का उधार दर्ज हुआ। कुल बाकी {bal_str} है।",
            te=f"{customer_name} పేరు మీద {amount_str} అప్పు నమోదైంది. మొత్తం బాకీ {bal_str}.",
        )
    if intent == "purchase" and item_name and new_stock_str:
        return _t(
            language,
            en=f"Purchase of {amount_str} recorded. {item_name} stock is now {new_stock_str} {unit or ''}.",
            hi=f"{amount_str} की खरीद दर्ज हुई। {item_hi} का स्टॉक अब {new_stock_str} {unit_hi} है।",
            te=f"{amount_str} కొనుగోలు నమోదైంది. {item_te} నిల్వ ఇప్పుడు {new_stock_str} {unit_te}.",
        )
    if intent == "sale":
        return _t(
            language,
            en=f"Your sale of {amount_str} has been recorded.",
            hi=f"{amount_str} की बिक्री दर्ज कर दी गई है।",
            te=f"{amount_str} అమ్మకం నమోదైంది.",
        )
    if intent == "expense":
        return _t(
            language,
            en=f"Expense of {amount_str} has been recorded.",
            hi=f"{amount_str} का खर्च दर्ज कर दिया गया है।",
            te=f"{amount_str} ఖర్చు నమోదైంది.",
        )
    if intent == "correction":
        return _t(
            language,
            en=f"Revision saved ({amount_str}). Original transaction history remains preserved.",
            hi=f"सुधार {amount_str} सेव हो गया। पुराना रिकॉर्ड सुरक्षित है।",
            te=f"సవరణ {amount_str} సేవ్ అయింది. పాత లెక్క అలాగే భద్రంగా ఉంది.",
        )
    if intent == "update_item_price":
        return _t(
            language,
            en=f"Updated {item_name or 'item'} default price to {amount_str}.",
            hi=f"{item_hi or 'सामान'} की कीमत {amount_str} सेट हो गई है।",
            te=f"{item_te or 'వస్తువు'} ధర {amount_str} కు మారింది.",
        )
    return _t(
        language,
        en=f"Operation of {amount_str} committed to ledger.",
        hi=f"{amount_str} का लेनदेन खाते में दर्ज हो गया।",
        te=f"{amount_str} లెక్క ఖాతాలో నమోదైంది.",
    )


def build_cancellation_response(language: str) -> str:
    return _t(
        language,
        en="Transaction cancelled. Nothing was saved.",
        hi="लेनदेन रद्द कर दिया गया। कुछ भी सेव नहीं हुआ।",
        te="లెక్క రద్దు చేశాము. ఏమీ సేవ్ కాలేదు.",
    )


def build_clarification_question(missing_fields: list[str], intent: str, language: str) -> str:
    if "customer" in missing_fields:
        return _t(
            language,
            en="Which customer is this for?",
            hi="यह किस ग्राहक के लिए है?",
            te="ఇది ఏ కస్టమర్ కోసం?",
        )
    if "amount" in missing_fields:
        return _t(
            language,
            en="What is the amount?",
            hi="कितनी राशि दर्ज करनी है?",
            te="ఎంత మొత్తం రాయాలి?",
        )
    if "quantity" in missing_fields:
        return _t(
            language,
            en="What quantity should I record?",
            hi="कितनी मात्रा दर्ज करनी है?",
            te="ఎంత పరిమాణం రాయాలి?",
        )
    if "item" in missing_fields:
        return _t(
            language,
            en="Which product is this for?",
            hi="यह किस सामान के लिए है?",
            te="ఇది ఏ వస్తువు కోసం?",
        )
    return _t(
        language,
        en="Could you repeat that with item, quantity, or rupee amount?",
        hi="कृपया सामान, मात्रा या रुपये की राशि स्पष्ट बताएं?",
        te="దయచేసి వస్తువు, పరిమాణం లేదా రూపాయలు స్పష్టంగా చెప్పండి?",
    )


def pick_lang(language: str, *, en: str, hi: str, te: str) -> str:
    """Return the localized string for English, Hindi, or Telugu."""
    if language.startswith("hi"):
        return hi
    if language.startswith("te"):
        return te
    return en


def _t(language: str, *, en: str, hi: str, te: str) -> str:
    return pick_lang(language, en=en, hi=hi, te=te)
