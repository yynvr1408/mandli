from __future__ import annotations

from typing import Optional

from app.schemas.voice import ExtractedCommand
from app.services.ledger_service import decimal_to_str
from app.services.query_service import format_inr


def build_readback(cmd: ExtractedCommand, language: str) -> str:
    amount_str = format_inr(cmd.total_amount_paise or 0)
    qty_str = decimal_to_str(cmd.quantity) if cmd.quantity is not None else ""
    unit_str = cmd.unit or ""

    if cmd.intent == "credit_sale":
        cust = cmd.customer or "Customer"
        item_part = f" ({qty_str} {unit_str} {cmd.item})" if cmd.item and qty_str else (f" ({cmd.item})" if cmd.item else "")
        return _t(
            language,
            en=f"Record credit sale of {amount_str} for {cust}{item_part}. Confirm?",
            hi=f"{cust} के नाम {amount_str} का उधार{item_part} दर्ज करें। क्या मैं इसे सेव कर दूं?",
            te=f"{cust} పేరు మీద {amount_str} అప్పు{item_part} నమోదు చేయాలా? నిర్ధారించండి.",
        )

    if cmd.intent == "sale":
        if cmd.item and qty_str:
            return _t(
                language,
                en=f"Record sale of {qty_str} {unit_str} {cmd.item} for {amount_str}. Confirm?",
                hi=f"{qty_str} {unit_str} {cmd.item} की बिक्री {amount_str} में दर्ज करें। कन्फर्म करें?",
                te=f"{qty_str} {unit_str} {cmd.item} అమ్మకం {amount_str} కు నమోదు చేయాలా? నిర్ధారించండి.",
            )
        return _t(
            language,
            en=f"Record sale of {amount_str}. Confirm?",
            hi=f"{amount_str} की बिक्री दर्ज करें। कन्फर्म करें?",
            te=f"{amount_str} అమ్మకం నమోదు చేయాలా? నిర్ధారించండి.",
        )

    if cmd.intent == "purchase":
        item_label = cmd.item or "stock"
        return _t(
            language,
            en=f"Record stock purchase of {qty_str} {unit_str} {item_label} for total {amount_str}. Confirm?",
            hi=f"{qty_str} {unit_str} {item_label} की खरीद कुल {amount_str} में दर्ज करें। कन्फर्म करें?",
            te=f"{qty_str} {unit_str} {item_label} కొనుగోలు మొత్తం {amount_str} కు నమోదు చేయాలా? నిర్ధారించండి.",
        )

    if cmd.intent == "repayment":
        cust = cmd.customer or "Customer"
        return _t(
            language,
            en=f"Record repayment of {amount_str} from {cust}. Confirm?",
            hi=f"{cust} से {amount_str} का भुगतान प्राप्त दर्ज करें। कन्फर्म करें?",
            te=f"{cust} నుండి {amount_str} చెల్లింపు అందినట్లు నమోదు చేయాలా? నిర్ధారించండి.",
        )

    if cmd.intent == "expense":
        reason = f" for {cmd.notes}" if cmd.notes else ""
        return _t(
            language,
            en=f"Record expense of {amount_str}{reason}. Confirm?",
            hi=f"{amount_str} का खर्च{reason} दर्ज करें। कन्फर्म करें?",
            te=f"{amount_str} ఖర్చు{reason} నమోదు చేయాలా? నిర్ధారించండి.",
        )

    if cmd.intent == "correction":
        qty_note = f"{qty_str} {unit_str} ".strip() if qty_str else ""
        amt_note = f" ({amount_str})" if cmd.total_amount_paise else ""
        return _t(
            language,
            en=f"Revise your last transaction to {qty_note}{cmd.item or ''}{amt_note}. Original record will stay preserved. Confirm?",
            hi=f"पिछले लेनदेन को {qty_note}{cmd.item or ''}{amt_note} में सुधारें। पुराना रिकॉर्ड सुरक्षित रहेगा। कन्फर्म करें?",
            te=f"చివరి లావాదేవీని {qty_note}{cmd.item or ''}{amt_note} కు సవరించాలా? పాత రికార్డు భద్రంగా ఉంటుంది. నిర్ధారించండి.",
        )

    if cmd.intent == "create_reminder":
        cust = cmd.customer or "Customer"
        return _t(
            language,
            en=f"Create a payment collection reminder draft for {cust} (will NOT send automatically). Confirm?",
            hi=f"{cust} के लिए पेमेंट रिमाइंडर ड्राफ्ट बनाएं (अपने आप नहीं भेजा जाएगा)। कन्फर्म करें?",
            te=f"{cust} కోసం పేమెంట్ రిమైండర్ డ్రాఫ్ట్ తయారు చేయాలా (ఆటోమేటిక్‌గా పంపబడదు)? నిర్ధారించండి.",
        )

    if cmd.intent == "learn_alias":
        target = cmd.item or cmd.customer or "item"
        return _t(
            language,
            en=f"Teach Mandli that '{cmd.alias_phrase}' means '{target}' for your shop. Confirm?",
            hi=f"मंडीली को सिखाएं कि आपकी दुकान में '{cmd.alias_phrase}' का मतलब '{target}' है। कन्फर्म करें?",
            te=f"మీ దుకాణంలో '{cmd.alias_phrase}' అంటే '{target}' అని మండ్లీకి నేర్పించాలా? నిర్ధారించండి.",
        )

    if cmd.intent == "update_item_price":
        return _t(
            language,
            en=f"Set default price of {cmd.item or 'item'} to {amount_str}. Confirm?",
            hi=f"{cmd.item or 'सामान'} की कीमत {amount_str} सेट करें। कन्फर्म करें?",
            te=f"{cmd.item or 'వస్తువు'} ధరను {amount_str} కు మార్చాలా? నిర్ధారించండి.",
        )

    return _t(
        language,
        en=f"Confirm this operation ({amount_str})?",
        hi=f"क्या आप इस लेनदेन ({amount_str}) की पुष्टि करते हैं?",
        te=f"ఈ లావాదేవీని ({amount_str}) నిర్ధారిస్తున్నారా?",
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
    if intent == "repayment" and customer_name:
        bal_str = format_inr(max(0, new_balance_paise or 0))
        return _t(
            language,
            en=f"{customer_name} paid {amount_str}. Outstanding balance is now {bal_str}.",
            hi=f"{customer_name} ने {amount_str} चुकाए। अब बाकी उधार {bal_str} है।",
            te=f"{customer_name} {amount_str} చెల్లించారు. ఇప్పుడు మిగిలిన బాకీ {bal_str}.",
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
            hi=f"{amount_str} की खरीद दर्ज हुई। {item_name} का स्टॉक अब {new_stock_str} {unit or ''} है।",
            te=f"{amount_str} కొనుగోలు నమోదైంది. {item_name} స్టాక్ ఇప్పుడు {new_stock_str} {unit or ''}.",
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
            hi=f"सुधार ({amount_str}) सेव हो गया। पुराना रिकॉर्ड सुरक्षित है।",
            te=f"సవరణ ({amount_str}) సేవ్ అయింది. అసలు లావాదేవీ చరిత్ర భద్రంగా ఉంది.",
        )
    if intent == "update_item_price":
        return _t(
            language,
            en=f"Updated {item_name or 'item'} default price to {amount_str}.",
            hi=f"{item_name or 'सामान'} की कीमत {amount_str} सेट हो गई है।",
            te=f"{item_name or 'వస్తువు'} ధర {amount_str} కు మార్చబడింది.",
        )
    return _t(
        language,
        en=f"Operation of {amount_str} committed to ledger.",
        hi=f"{amount_str} का लेनदेन खाते में दर्ज हो गया।",
        te=f"{amount_str} లావాదేవీ ఖాతాలో నమోదైంది.",
    )


def build_cancellation_response(language: str) -> str:
    return _t(
        language,
        en="Transaction cancelled. Nothing was saved.",
        hi="लेनदेन रद्द कर दिया गया। कुछ भी सेव नहीं हुआ।",
        te="లావాదేవీ రద్దు చేయబడింది. ఏమీ సేవ్ కాలేదు.",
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
            te="మొత్తం ఎంత నమోదు చేయాలి?",
        )
    if "quantity" in missing_fields:
        return _t(
            language,
            en="What quantity should I record?",
            hi="कितनी मात्रा दर्ज करनी है?",
            te="ఎంత పరిమాణం నమోదు చేయాలి?",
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
        te="దయచేసి వస్తువు, పరిమాణం లేదా రూపాయల మొత్తం స్పష్టంగా చెప్పగలరా?",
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
