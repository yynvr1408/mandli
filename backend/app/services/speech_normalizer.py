from __future__ import annotations

import re
from typing import Dict, List, Tuple

_HI_0_TO_99: List[str] = [
    "शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ",
    "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
    "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
    "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
    "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
    "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
    "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
    "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उनासी",
    "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अठासी", "नवासी",
    "नब्बे", "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
]

_TE_UNITS: List[str] = [
    "సున్నా", "ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది",
    "పది", "పదకొండు", "పన్నెండు", "పదమూడు", "పద్నాలుగు", "పదిహేను", "పదహారు", "పదిహేడు", "పద్దెనిమిది", "పంతొమ్మిది",
]

_TE_TENS: Dict[int, str] = {
    20: "ఇరవై",
    30: "ముప్పై",
    40: "నలభై",
    50: "యాభై",
    60: "అరవై",
    70: "డెబ్బై",
    80: "ఎనభై",
    90: "తొంభై",
}

_ITEM_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "hi": {
        "sona masoori rice": "सोना मसूरी चावल",
        "basmati rice": "बासमती चावल",
        "wheat flour (atta)": "गेहूं का आटा",
        "toor dal": "अरहर दाल",
        "moong dal": "मूंग दाल",
        "chana dal": "चना दाल",
        "urad dal": "उड़द दाल",
        "refined sugar": "चीनी",
        "sugar": "चीनी",
        "jaggery (gur)": "गुड़",
        "jaggery": "गुड़",
        "iodized salt": "नमक",
        "salt": "नमक",
        "sunflower cooking oil": "सूरजमुखी खाने का तेल",
        "groundnut oil": "मूंगफली तेल",
        "cow ghee": "गाय का घी",
        "mustard oil": "सरसों का तेल",
        "fresh milk": "ताज़ा दूध",
        "milk": "दूध",
        "curd cup": "दही",
        "tea powder": "चाय पत्ती",
        "instant coffee": "कॉफी पाउडर",
        "parle-g biscuits": "पारले-जी बिस्कुट",
        "marie gold biscuits": "मारी गोल्ड बिस्कुट",
        "good day butter": "गुड डे बिस्कुट",
        "instant noodles": "नूडल्स पैकेट",
        "potato chips": "आलू चिप्स",
        "roasted peanuts": "भुनी मूंगफली",
        "turmeric powder": "हल्दी पाउडर",
        "red chilli powder": "लाल मिर्च पाउडर",
        "coriander powder": "धनिया पाउडर",
        "cumin seeds (jeera)": "जीरा",
        "mustard seeds": "सरसों",
        "garam masala": "गरम मसाला",
        "poha (flattened rice)": "पोहा",
        "suji / rava": "सूजी",
        "besan (gram flour)": "बेसन",
        "bath soap": "नहाने का साबुन",
        "detergent powder": "कपड़े धोने का पाउडर",
        "washing powder": "कपड़े धोने का पाउडर",
        "dishwash bar": "बर्तन का साबुन",
        "toothpaste": "टूथपेस्ट",
        "hair oil": "बालों का तेल",
        "tamarind": "इमली",
        "assorted groceries": "किराना सामान",
        "blouse stitching": "ब्लाउज सिलाई",
        "shirt stitching": "शर्ट सिलाई",
        "trouser stitching": "पैंट सिलाई",
        "kurta stitching": "कुर्ता सिलाई",
        "garment alteration": "कपड़ा सुधार",
        "cotton fabric": "सूती कपड़ा",
        "cotton lining": "सूती अस्तर",
        "sewing thread spool": "सिलाई धागा",
    },
    "te": {
        "sona masoori rice": "సోనా మసూరి బియ్యం",
        "basmati rice": "బాస్మతి బియ్యం",
        "wheat flour (atta)": "గోధుమ పిండి",
        "toor dal": "కందిపప్పు",
        "moong dal": "పెసరపప్పు",
        "chana dal": "శనగపప్పు",
        "urad dal": "మినప్పప్పు",
        "refined sugar": "చక్కెర",
        "sugar": "చక్కెర",
        "jaggery (gur)": "బెల్లం",
        "jaggery": "బెల్లం",
        "iodized salt": "ఉప్పు",
        "salt": "ఉప్పు",
        "sunflower cooking oil": "వంట నూనె",
        "groundnut oil": "వేరుశనగ నూనె",
        "cow ghee": "ఆవు నెయ్యి",
        "mustard oil": "ఆవాల నూనె",
        "fresh milk": "తాజా పాలు",
        "milk": "పాలు",
        "curd cup": "పెరుగు కప్పు",
        "tea powder": "టీ పొడి",
        "instant coffee": "కాఫీ పొడి",
        "parle-g biscuits": "పార్లే జీ బిస్కెట్లు",
        "marie gold biscuits": "మేరీ గోల్డ్ బిస్కెట్లు",
        "good day butter": "గుడ్ డే బిస్కెట్లు",
        "instant noodles": "నూడిల్స్ ప్యాకెట్",
        "potato chips": "బంగాళాదుంప చిప్స్",
        "roasted peanuts": "వేరుశనగ",
        "turmeric powder": "పసుపు",
        "red chilli powder": "కారం",
        "coriander powder": "ధనియాల పొడి",
        "cumin seeds (jeera)": "జీలకర్ర",
        "mustard seeds": "ఆవాలు",
        "garam masala": "గరం మసాలా",
        "poha (flattened rice)": "అటుకులు",
        "suji / rava": "బొంబాయి రవ్వ",
        "besan (gram flour)": "శనగపిండి",
        "bath soap": "స్నానపు సబ్బు",
        "detergent powder": "సర్ఫ్ పొడి",
        "washing powder": "సర్ఫ్ పొడి",
        "dishwash bar": "గిన్నెల సబ్బు",
        "toothpaste": "టూత్ పేస్ట్",
        "hair oil": "జుట్టు నూనె",
        "tamarind": "చింతపండు",
        "assorted groceries": "కిరాణా సరుకులు",
        "blouse stitching": "బ్లౌజ్ కుట్టు",
        "shirt stitching": "షర్ట్ కుట్టు",
        "trouser stitching": "ప్యాంట్ కుట్టు",
        "kurta stitching": "కుర్తా కుట్టు",
        "garment alteration": "బట్టల సవరణ",
        "cotton fabric": "కాటన్ బట్ట",
        "cotton lining": "కాటన్ లైనింగ్",
        "sewing thread spool": "కుట్టు దారం",
    },
}

_UNIT_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "hi": {
        "kg": "किलो", "g": "ग्राम", "l": "लीटर", "ml": "मिलीलीटर",
        "pcs": "पीस", "packet": "पैकेट", "bag": "बोरी", "bottle": "बोतल",
        "box": "डिब्बा", "dozen": "दर्जन", "meter": "मीटर", "set": "सेट", "roll": "रोल",
    },
    "te": {
        "kg": "కిలోలు", "g": "గ్రాములు", "l": "లీటర్లు", "ml": "మిల్లీలీటర్లు",
        "pcs": "పీసులు", "packet": "ప్యాకెట్లు", "bag": "బస్తాలు", "bottle": "బాటిళ్లు",
        "box": "బాక్సులు", "dozen": "డజను", "meter": "మీటర్లు", "set": "సెట్లు", "roll": "రోల్స్",
    },
}


def translate_item_for_locale(name: str | None, language: str) -> str:
    if not name:
        return ""
    lang = (language or "").lower()
    prefix = "te" if lang.startswith("te") else ("hi" if lang.startswith("hi") else "en")
    if prefix == "en":
        return name
    return _ITEM_TRANSLATIONS[prefix].get(name.strip().lower(), name)


def translate_unit_for_locale(unit: str | None, language: str) -> str:
    if not unit:
        return ""
    lang = (language or "").lower()
    prefix = "te" if lang.startswith("te") else ("hi" if lang.startswith("hi") else "en")
    if prefix == "en":
        return unit
    return _UNIT_TRANSLATIONS[prefix].get(unit.strip().lower(), unit)

# Phonetic Indic renderings of common UI/shop Latin tokens so Telugu/Hindi TTS keeps native prosody.
_HI_TERM_MAP: Dict[str, str] = {
    "upi": "यूपीआई",
    "otp": "ओटीपी",
    "pdf": "पीडीएफ",
    "qr": "क्यूआर",
    "utr": "यूटीआर",
    "sms": "एसएमएस",
    "phonepe": "फ़ोनपे",
    "gpay": "गूगल पे",
    "google pay": "गूगल पे",
    "paytm": "पेटीएम",
    "bhim": "भीम",
    "whatsapp": "व्हाट्सएप",
    "mandli": "मंडली",
    "kirana": "किराना",
    "general store": "जनरल स्टोर",
    "all upi apps": "सभी यूपीआई ऐप",
    "cash": "नकद",
    "credit": "उधार",
    "ramesh": "रमेश",
    "suresh": "सुरेश",
    "reddy": "रेड्डी",
    "lakshmi": "लक्ष्मी",
    "sri": "श्री",
    "balaji": "बालाजी",
    "deccan": "डेक्कन",
    "devi": "देवी",
    "anil": "अनिल",
    "kumar": "कुमार",
    "meena": "मीना",
    "kumari": "कुमारी",
    "venkatesh": "वेंकटेश",
    "rao": "राव",
    "priya": "प्रिया",
    "sharma": "शर्मा",
    "kiran": "किरण",
    "babu": "बाबू",
    "srinivas": "श्रीनिवास",
    "goud": "गौड़",
    "padma": "पद्मा",
    "rani": "रानी",
    "mahesh": "महेश",
    "yadav": "यादव",
    "farida": "फ़रीदा",
    "begum": "बेगम",
    "naveen": "नवीन",
    "gupta": "गुप्ता",
    "swathi": "स्वाति",
    "harish": "हरीश",
    "chandra": "चंद्रा",
}

_TE_TERM_MAP: Dict[str, str] = {
    "upi": "యూపీఐ",
    "otp": "ఓటీపీ",
    "pdf": "పీడీఎఫ్",
    "qr": "క్యూఆర్",
    "utr": "యూటీఆర్",
    "sms": "ఎస్ఎంఎస్",
    "phonepe": "ఫోన్ పే",
    "gpay": "గూగుల్ పే",
    "google pay": "గూగుల్ పే",
    "paytm": "పేటీఎం",
    "bhim": "భీమ్",
    "whatsapp": "వాట్సాప్",
    "mandli": "మండ్లీ",
    "kirana": "కిరాణా",
    "general store": "జనరల్ స్టోర్",
    "all upi apps": "అన్ని యూపీఐ యాప్స్",
    "cash": "నగదు",
    "credit": "బాకీ",
    "ramesh": "రమేష్",
    "suresh": "సురేష్",
    "reddy": "రెడ్డి",
    "lakshmi": "లక్ష్మి",
    "sri": "శ్రీ",
    "balaji": "బాలాజీ",
    "deccan": "డెక్కన్",
    "devi": "దేవి",
    "anil": "అనిల్",
    "kumar": "కుమార్",
    "meena": "మీనా",
    "kumari": "కుమారి",
    "venkatesh": "వెంకటేష్",
    "rao": "రావు",
    "priya": "ప్రియా",
    "sharma": "శర్మ",
    "kiran": "కిరణ్",
    "babu": "బాబు",
    "srinivas": "శ్రీనివాస్",
    "goud": "గౌడ్",
    "padma": "పద్మ",
    "rani": "రాణి",
    "mahesh": "మహేష్",
    "yadav": "యాదవ్",
    "farida": "ఫరీదా",
    "begum": "బేగం",
    "naveen": "నవీన్",
    "gupta": "గుప్తా",
    "swathi": "స్వాతి",
    "harish": "హరీష్",
    "chandra": "చంద్ర",
}

_MONTHS: Dict[str, Tuple[str, str, str]] = {
    "jan": ("January", "जनवरी", "జనవరి"),
    "feb": ("February", "फ़रवरी", "ఫిబ్రవరి"),
    "mar": ("March", "मार्च", "మార్చి"),
    "apr": ("April", "अप्रैल", "ఏప్రిల్"),
    "may": ("May", "मई", "మే"),
    "jun": ("June", "जून", "జూన్"),
    "jul": ("July", "जुलाई", "జులై"),
    "aug": ("August", "अगस्त", "ఆగస్టు"),
    "sep": ("September", "सितंबर", "సెప్టెంబర్"),
    "sept": ("September", "सितंबर", "సెప్టెంబర్"),
    "oct": ("October", "अक्टूबर", "అక్టోబర్"),
    "nov": ("November", "नवंबर", "నవంబర్"),
    "dec": ("December", "दिसंबर", "డిసెంబర్"),
}
_MONTH_NUMS = [
    "", "jan", "feb", "mar", "apr", "may", "jun",
    "jul", "aug", "sep", "oct", "nov", "dec",
]

# Each entry: (regex, (en_s, en_p), (hi_s, hi_p), (te_s, te_p), telugu_half_form)
_UNIT_DEFS: List[Tuple[re.Pattern[str], Tuple[str, str], Tuple[str, str], Tuple[str, str]]] = [
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:kgs?|kilograms?|కిలోలు|కిలోల|కిలో|కేజీలు|కేజీ|किलोग्राम|किलो)\b", re.IGNORECASE | re.UNICODE), ("kilogram", "kilograms"), ("किलो", "किलो"), ("కిలో", "కిలోలు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:gms?|grams?|గ్రాములు|గ్రాము|గ్రా|ग्राम)\b", re.IGNORECASE | re.UNICODE), ("gram", "grams"), ("ग्राम", "ग्राम"), ("గ్రాము", "గ్రాములు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ltrs?|litres?|liters?|l|లీటర్లు|లీటర్ల|లీటర్|లీ|लीटर)\b", re.IGNORECASE | re.UNICODE), ("litre", "litres"), ("लीटर", "लीटर"), ("లీటర్", "లీటర్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ml|millilitres?|milliliters?|మిల్లీలీటర్లు|మిల్లీలీటర్|मिलीलीटर)\b", re.IGNORECASE | re.UNICODE), ("millilitre", "millilitres"), ("मिलीलीटर", "मिलीलीटर"), ("మిల్లీలీటర్", "మిల్లీలీటర్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:pcs|pc|pieces?|పీసులు|పీసు|పీస్|पीस|नग)\b", re.IGNORECASE | re.UNICODE), ("piece", "pieces"), ("पीस", "पीस"), ("పీసు", "పీసులు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:pkts?|packets?|packs?|pack|ప్యాకెట్లు|ప్యాకెట్ల|ప్యాకెట్|पैकेट)\b", re.IGNORECASE | re.UNICODE), ("packet", "packets"), ("पैकेट", "पैकेट"), ("ప్యాకెట్", "ప్యాకెట్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:bags?|బస్తాలు|బస్తాల|బస్తా|बोरियां|बोरी)\b", re.IGNORECASE | re.UNICODE), ("bag", "bags"), ("बोरी", "बोरियां"), ("బస్తా", "బస్తాలు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:bottles?|బాటిళ్లు|బాటిళ్ళు|బాటిల్|बोतलें|बोतल)\b", re.IGNORECASE | re.UNICODE), ("bottle", "bottles"), ("बोतल", "बोतलें"), ("బాటిల్", "బాటిళ్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:boxes|box|బాక్సులు|బాక్స్|डिब्बे|डिब्बा)\b", re.IGNORECASE | re.UNICODE), ("box", "boxes"), ("डिब्बा", "डिब्बे"), ("బాక్స్", "బాక్సులు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:doz|dozens?|డజన్లు|డజను|दर्जन)\b", re.IGNORECASE | re.UNICODE), ("dozen", "dozen"), ("दर्जन", "दर्जन"), ("డజను", "డజన్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:mtrs?|meters?|metres?|మీటర్లు|మీటర్|मीटर)\b", re.IGNORECASE | re.UNICODE), ("meter", "meters"), ("मीटर", "मीटर"), ("మీటర్", "మీటర్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:sets?|సెట్లు|సెట్|सेट)\b", re.IGNORECASE | re.UNICODE), ("set", "sets"), ("सेट", "सेट"), ("సెట్", "సెట్లు")),
    (re.compile(r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rolls?|రోల్స్|రోల్|रोल)\b", re.IGNORECASE | re.UNICODE), ("roll", "rolls"), ("रोल", "रोल"), ("రోల్", "రోల్స్")),
]

_ISO_DATE_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
_TIME_RE = re.compile(r"\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?\b", re.IGNORECASE)
_PHONE_OR_LONG_RE = re.compile(r"(?:\+\d{1,3}[\s-]?)?(?<!\d)\d{5}[\s-]\d{5}(?!\d)|(?<!\d)\d{10,}(?!\d)")
_PREFIX_RUPEE_RE = re.compile(r"(?:(-)\s*)?(?:₹|rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*/-)?", re.IGNORECASE)
_SUFFIX_RUPEE_RE = re.compile(
    r"(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(rupees?|rs\.?|रुपये|रुपए|रुपया|రూపాయలు|రూపాయల|రూపాయి)(?!\w)",
    re.IGNORECASE | re.UNICODE,
)
_FORMATTED_NUM_RE = re.compile(r"(?<!\d)(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)(?!\d)")
_BARE_NUM_RE = re.compile(r"(?<!\d)(\d+(?:\.\d+)?)(?!\d)")


def int_to_hindi(n: int) -> str:
    """Convert non-negative integer up to 99,99,99,999 into natural Devanagari words."""
    if n < 0:
        return f"माइनस {int_to_hindi(-n)}"
    if n < 100:
        return _HI_0_TO_99[n]
    if n > 999_999_999:
        return " ".join(_HI_0_TO_99[int(ch)] for ch in str(n))

    parts: List[str] = []
    crore, rem = divmod(n, 10_000_000)
    if crore:
        parts.append(f"{int_to_hindi(crore)} करोड़")
    lakh, rem = divmod(rem, 100_000)
    if lakh:
        parts.append(f"{int_to_hindi(lakh)} लाख")
    thousand, rem = divmod(rem, 1_000)
    if thousand:
        parts.append(f"{int_to_hindi(thousand)} हज़ार")
    hundred, rem = divmod(rem, 100)
    if hundred:
        parts.append(f"{_HI_0_TO_99[hundred]} सौ")
    if rem:
        parts.append(_HI_0_TO_99[rem])
    return " ".join(parts)


def int_to_telugu(n: int, *, before_noun: bool = False, adj: bool = False) -> str:
    """
    Convert non-negative integer into idiomatic spoken Telugu words.
    `before_noun=True` applies euphonic `-ల` / `ఒక` endings (e.g. `తొమ్మిది వేల రెండు వందల రూపాయలు`).
    """
    if n < 0:
        return f"మైనస్ {int_to_telugu(-n, before_noun=before_noun, adj=adj)}"
    if n == 0:
        return _TE_UNITS[0]
    if n == 1:
        return "ఒక" if (before_noun or adj) else "ఒకటి"
    if n < 20:
        return _TE_UNITS[n]
    if n < 100:
        tens = (n // 10) * 10
        unit = n % 10
        if unit == 0:
            return _TE_TENS[tens]
        unit_word = "ఒక" if (unit == 1 and adj) else _TE_UNITS[unit]
        return f"{_TE_TENS[tens]} {unit_word}"
    if n > 999_999_999:
        return " ".join(_TE_UNITS[int(ch)] for ch in str(n))

    if n < 1_000:
        h, rem = divmod(n, 100)
        if h == 1:
            return "వంద" if rem == 0 else f"నూట {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"
        if rem == 0:
            suffix = "వందల" if (before_noun or adj) else "వందలు"
            return f"{_TE_UNITS[h]} {suffix}"
        return f"{_TE_UNITS[h]} వందల {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"

    if n < 100_000:
        k, rem = divmod(n, 1_000)
        if k == 1:
            return "వెయ్యి" if rem == 0 else f"వెయ్యి {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"
        k_words = int_to_telugu(k, adj=True)
        if rem == 0:
            suffix = "వేల" if (before_noun or adj) else "వేలు"
            return f"{k_words} {suffix}"
        return f"{k_words} వేల {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"

    if n < 10_000_000:
        lakh, rem = divmod(n, 100_000)
        if lakh == 1:
            return "ఒక లక్ష" if rem == 0 else f"ఒక లక్ష {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"
        l_words = int_to_telugu(lakh, adj=True)
        if rem == 0:
            suffix = "లక్షల" if (before_noun or adj) else "లక్షలు"
            return f"{l_words} {suffix}"
        return f"{l_words} లక్షల {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"

    crore, rem = divmod(n, 10_000_000)
    if crore == 1:
        return "ఒక కోటి" if rem == 0 else f"ఒక కోటి {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"
    c_words = int_to_telugu(crore, adj=True)
    if rem == 0:
        suffix = "కోట్ల" if (before_noun or adj) else "కోట్లు"
        return f"{c_words} {suffix}"
    return f"{c_words} కోట్ల {int_to_telugu(rem, before_noun=before_noun, adj=adj)}"


def _digits_to_words(digits: str, lang_idx: int) -> str:
    if lang_idx == 2:
        return " ".join(_TE_UNITS[int(c)] for c in digits if c.isdigit())
    if lang_idx == 1:
        return " ".join(_HI_0_TO_99[int(c)] for c in digits if c.isdigit())
    return " ".join(_EN_UNDER_100[int(c)] for c in digits if c.isdigit())


def _number_str_to_words(raw_num: str, lang_idx: int, *, before_noun: bool = False) -> str:
    clean = raw_num.replace(",", "").strip()
    if not clean:
        return raw_num
    if "." in clean:
        int_s, frac_s = clean.split(".", 1)
        int_val = int(int_s or "0")
        frac_trimmed = frac_s.rstrip("0")
        if not frac_trimmed:
            return _number_str_to_words(str(int_val), lang_idx, before_noun=before_noun)
        if lang_idx == 2:
            if int_val == 0 and frac_trimmed == "5" and before_noun:
                return "అర"
            head = int_to_telugu(int_val)
            tail = " ".join(_TE_UNITS[int(d)] for d in frac_trimmed if d.isdigit())
            return f"{head} పాయింట్ {tail}".strip()
        if lang_idx == 1:
            if int_val == 0 and frac_trimmed == "5" and before_noun:
                return "आधा"
            head = int_to_hindi(int_val)
            tail = " ".join(_HI_0_TO_99[int(d)] for d in frac_trimmed if d.isdigit())
            return f"{head} दशमलव {tail}".strip()
        if lang_idx == 0:
            if int_val == 0 and frac_trimmed == "5" and before_noun:
                return "half"
            head = _int_to_en_indian(int_val)
            tail = " ".join(_EN_UNDER_100[int(d)] for d in frac_trimmed if d.isdigit())
            return f"{head} point {tail}".strip()
        return clean

    val = int(clean)
    if lang_idx == 2:
        return int_to_telugu(val, before_noun=before_noun)
    if lang_idx == 1:
        return int_to_hindi(val)
    return _int_to_en_indian(val)


_EN_UNDER_100: List[str] = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
]
_EN_TENS: Dict[int, str] = {
    20: "twenty", 30: "thirty", 40: "forty", 50: "fifty", 60: "sixty",
    70: "seventy", 80: "eighty", 90: "ninety",
}


def _en_under_thousand(n: int) -> str:
    if n < 20:
        return _EN_UNDER_100[n]
    if n < 100:
        tens, unit = divmod(n, 10)
        return _EN_TENS[tens * 10] if unit == 0 else f"{_EN_TENS[tens * 10]} {_EN_UNDER_100[unit]}"
    hundreds, rem = divmod(n, 100)
    if rem == 0:
        return f"{_EN_UNDER_100[hundreds]} hundred"
    return f"{_EN_UNDER_100[hundreds]} hundred and {_en_under_thousand(rem)}"


def _int_to_en_indian(n: int) -> str:
    if n < 0:
        return f"minus {_int_to_en_indian(-n)}"
    if n > 999_999_999:
        return " ".join(_EN_UNDER_100[int(ch)] for ch in str(n))
    if n < 1_000:
        return _en_under_thousand(n)
    parts: List[str] = []
    crore, rem = divmod(n, 10_000_000)
    if crore:
        parts.append(f"{_en_under_thousand(crore)} crore")
    lakh, rem = divmod(rem, 100_000)
    if lakh:
        parts.append(f"{_en_under_thousand(lakh)} lakh")
    thousand, rem = divmod(rem, 1_000)
    if thousand:
        parts.append(f"{_en_under_thousand(thousand)} thousand")
    if rem:
        parts.append(_en_under_thousand(rem))
    return " ".join(parts)


def _format_currency_phrase(sign: str, raw_num: str, lang_idx: int, te_possessive: bool = False) -> str:
    clean = raw_num.replace(",", "").strip()
    int_s, _, frac_s = clean.partition(".")
    rupees = int(int_s or "0")
    paise_str = (frac_s + "00")[:2]
    paise = int(paise_str) if frac_s else 0
    minus = ("మైనస్ " if lang_idx == 2 else ("माइनस " if lang_idx == 1 else "minus ")) if sign == "-" else ""

    if lang_idx == 2:
        if rupees == 0 and paise > 0:
            p_unit = "పైసా" if paise == 1 else "పైసలు"
            return f"{minus}{int_to_telugu(paise, before_noun=True)} {p_unit}"
        r_unit = "రూపాయల" if te_possessive or paise > 0 else ("రూపాయి" if rupees == 1 else "రూపాయలు")
        base = f"{minus}{int_to_telugu(rupees, before_noun=True)} {r_unit}"
        if paise > 0:
            p_unit = "పైసా" if paise == 1 else "పైసలు"
            base = f"{base} {int_to_telugu(paise, before_noun=True)} {p_unit}"
        return base

    if lang_idx == 1:
        if rupees == 0 and paise > 0:
            p_unit = "पैसा" if paise == 1 else "पैसे"
            return f"{minus}{int_to_hindi(paise)} {p_unit}"
        r_unit = "रुपया" if rupees == 1 else "रुपये"
        base = f"{minus}{int_to_hindi(rupees)} {r_unit}"
        if paise > 0:
            p_unit = "पैसा" if paise == 1 else "पैसे"
            base = f"{base} {int_to_hindi(paise)} {p_unit}"
        return base

    # Indian English
    if rupees == 0 and paise > 0:
        return f"{minus}{_int_to_en_indian(paise)} {'paisa' if paise == 1 else 'paise'}"
    r_num = _int_to_en_indian(rupees)
    r_unit = "rupee" if rupees == 1 and paise == 0 else "rupees"
    base = f"{minus}{r_num} {r_unit}"
    if paise > 0:
        base = f"{base} and {_int_to_en_indian(paise)} {'paisa' if paise == 1 else 'paise'}"
    return base


def _replace_dates_and_times(text: str, lang_idx: int) -> str:
    def _iso_repl(m: re.Match[str]) -> str:
        year, mo, day = m.group(1), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12:
            m_tuple = _MONTHS[_MONTH_NUMS[mo]]
            return f"{day} {m_tuple[lang_idx]} {year}"
        return m.group(0)

    out = _ISO_DATE_RE.sub(_iso_repl, text)

    for abbr, names in _MONTHS.items():
        if lang_idx > 0:
            out = re.sub(rf"\b{abbr}\b", names[lang_idx], out, flags=re.IGNORECASE)

    def _time_repl(m: re.Match[str]) -> str:
        hr = int(m.group(1))
        mn = int(m.group(2))
        ampm = (m.group(3) or "").upper()
        if lang_idx == 0:
            return m.group(0)
        hr_24 = hr
        if ampm == "PM" and hr < 12:
            hr_24 += 12
        elif ampm == "AM" and hr == 12:
            hr_24 = 0

        if lang_idx == 2:
            period = ""
            if ampm:
                period = "రాత్రి " if (hr_24 >= 20 or hr_24 < 4) else ("ఉదయం " if hr_24 < 12 else ("మధ్యాహ్నం " if hr_24 < 16 else "సాయంత్రం "))
            return f"{period}{hr} గంటలు" if mn == 0 else f"{period}{hr} గంటల {mn} నిమిషాలు"

        period_hi = ""
        if ampm:
            period_hi = "रात " if (hr_24 >= 20 or hr_24 < 4) else ("सुबह " if hr_24 < 12 else ("दोपहर " if hr_24 < 17 else "शाम "))
        return f"{period_hi}{hr} बजे" if mn == 0 else f"{period_hi}{hr} बजकर {mn} मिनट"

    return _TIME_RE.sub(_time_repl, out)


def normalize_spoken_speech(text: str, language: str = "en-IN") -> str:
    """
    Convert currency marks, Indian lakh/crore numerals, quantities, dates/times,
    payment acronyms, mixed Latin tokens, and punctuation into natural native speech.
    """
    lang = (language or "").lower()
    lang_idx = 2 if lang.startswith("te") else (1 if lang.startswith("hi") else 0)

    out = (text or "").replace("…", ", ").replace("...", ", ")
    out = re.sub(r"[*_`#✓]+", "", out)
    out = re.sub(r"\((?:Demo|Simulated)\)", "", out, flags=re.IGNORECASE)

    # 1. Dates and times before punctuation & digit normalization
    out = _replace_dates_and_times(out, lang_idx)

    # 2. Protect phone numbers / 10+ digit IDs from lakh/crore expansion
    out = _PHONE_OR_LONG_RE.sub(lambda m: _digits_to_words(m.group(0), lang_idx), out)

    # 3. Currency (₹9,200 / Rs. 500 / 850 రూపాయల / 850 रुपये)
    out = _PREFIX_RUPEE_RE.sub(lambda m: _format_currency_phrase(m.group(1) or "", m.group(2), lang_idx), out)
    out = _SUFFIX_RUPEE_RE.sub(
        lambda m: _format_currency_phrase("", m.group(1), lang_idx, te_possessive=m.group(2) == "రూపాయల"),
        out,
    )

    # 4. Units & quantities (5 kg, 0.5 kg, 3 bag, 2 బస్తాలు, 5 किलो, ...)
    for pat, en_u, hi_u, te_u in _UNIT_DEFS:
        def _unit_repl(m: re.Match[str], _en=en_u, _hi=hi_u, _te=te_u) -> str:
            raw_q = m.group(1).replace(",", "")
            try:
                is_singular = float(raw_q) == 1.0 or raw_q == "0.5"
            except ValueError:
                is_singular = raw_q in ("1", "0.5")
            forms = _te if lang_idx == 2 else (_hi if lang_idx == 1 else _en)
            unit_word = forms[0] if is_singular else forms[1]
            if lang_idx > 0:
                q_word = _number_str_to_words(raw_q, lang_idx, before_noun=True)
                return f"{q_word} {unit_word}"
            return f"{_number_str_to_words(raw_q, 0, before_noun=True)} {unit_word}"

        out = pat.sub(_unit_repl, out)

    # 5. Standalone Rs. without digits & symbols
    if lang_idx == 2:
        out = re.sub(r"\bRs\.?\b", "రూపాయలు", out, flags=re.IGNORECASE)
        out = out.replace(" & ", " మరియు ").replace("%", " శాతం")
    elif lang_idx == 1:
        out = re.sub(r"\bRs\.?\b", "रुपये", out, flags=re.IGNORECASE)
        out = out.replace(" & ", " और ").replace("%", " प्रतिशत")
    else:
        out = re.sub(r"\bRs\.?\b", "rupees", out, flags=re.IGNORECASE)
        out = out.replace(" & ", " and ").replace("%", " percent")
        out = re.sub(r"\bUPI\b", "U P I", out)

    # 6. Mixed Latin acronyms, payment apps, catalog items, & customer names in Hindi/Telugu
    if lang_idx > 0:
        item_map = _ITEM_TRANSLATIONS["te" if lang_idx == 2 else "hi"]
        for src in sorted(item_map.keys(), key=len, reverse=True):
            out = re.sub(rf"(?<!\w){re.escape(src)}(?!\w)", item_map[src], out, flags=re.IGNORECASE)
        term_map = _TE_TERM_MAP if lang_idx == 2 else _HI_TERM_MAP
        for src in sorted(term_map.keys(), key=len, reverse=True):
            out = re.sub(rf"\b{re.escape(src)}\b", term_map[src], out, flags=re.IGNORECASE)
        # Replace "slash" between two words cleanly (handles Telugu/Devanagari vowel signs)
        slash_word = " లేదా " if lang_idx == 2 else " या "
        out = re.sub(r"(?<=[^\s/\d.,!?()\-])\s*/\s*(?=[^\s/\d.,!?()\-])", slash_word, out)

    # 7. Strip grouping commas & convert remaining numbers into Indic words (or Indian lakhs for EN)
    out = _FORMATTED_NUM_RE.sub(lambda m: m.group(1).replace(",", ""), out)
    if lang_idx > 0:
        out = _BARE_NUM_RE.sub(lambda m: _number_str_to_words(m.group(1), lang_idx), out)
    else:
        out = _BARE_NUM_RE.sub(lambda m: _number_str_to_words(m.group(1), 0), out)

    # 8. Smooth prosody punctuation (remove glued em-dashes, dots, brackets)
    out = re.sub(r"\s*[·•|—–;]\s*", ", ", out)
    out = out.replace("(", ", ").replace(")", ", ")
    out = re.sub(r"\s*,\s*(?:,\s*)+", ", ", out)
    out = re.sub(r"\s*,\s*", ", ", out)
    return re.sub(r"\s{2,}", " ", out).strip(" ,")
