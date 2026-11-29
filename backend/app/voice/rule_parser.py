from __future__ import annotations

import re
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple

from app.core.business_config import BusinessConfig
from app.schemas.voice import ConfidenceBreakdown, ExtractedCommand

# Multilingual customer name normalization map (Devanagari / Telugu -> English canonical)
NAME_NORMALIZATION = {
    "रमेश": "Ramesh",
    "రమేష్": "Ramesh",
    "ramesh": "Ramesh",
    "सुरेश": "Suresh",
    "సురేష్": "Suresh",
    "suresh": "Suresh",
    "लक्ष्मी": "Lakshmi",
    "లక్ష్మి": "Lakshmi",
    "lakshmi": "Lakshmi",
    "अनिल": "Anil",
    "అనిల్": "Anil",
    "anil": "Anil",
    "किरण": "Kiran",
    "కిరణ్": "Kiran",
    "kiran": "Kiran",
    "मीना": "Meena",
    "మీనా": "Meena",
    "meena": "Meena",
    "श्रीनिवास": "Srinivas",
    "శ్రీనివాస్": "Srinivas",
    "srinivas": "Srinivas",
    "वेंकटेश": "Venkatesh",
    "వెంకటేష్": "Venkatesh",
    "venkatesh": "Venkatesh",
    "प्रिया": "Priya",
    "ప్రియా": "Priya",
    "priya": "Priya",
    "महेश": "Mahesh",
    "మహేష్": "Mahesh",
    "mahesh": "Mahesh",
    "नवीन": "Naveen",
    "నవీన్": "Naveen",
    "naveen": "Naveen",
    "स्वाति": "Swathi",
    "స్వాతి": "Swathi",
    "swathi": "Swathi",
}

NUMBER_WORDS = {
    "zero": "0",
    "one": "1",
    "two": "2",
    "three": "3",
    "four": "4",
    "five": "5",
    "six": "6",
    "seven": "7",
    "eight": "8",
    "nine": "9",
    "ten": "10",
    "eleven": "11",
    "twelve": "12",
    "fifteen": "15",
    "twenty": "20",
    "twenty five": "25",
    "thirty": "30",
    "forty": "40",
    "fifty": "50",
    "hundred": "100",
    "half": "0.5",
    # Hindi
    "एक": "1",
    "दो": "2",
    "तीन": "3",
    "चार": "4",
    "पांच": "5",
    "पाँच": "5",
    "छह": "6",
    "छे": "6",
    "सात": "7",
    "आठ": "8",
    "नौ": "9",
    "दस": "10",
    "बीस": "20",
    "पचास": "50",
    "सौ": "100",
    "आधा": "0.5",
    "ek": "1",
    "do": "2",
    "teen": "3",
    "char": "4",
    "chaar": "4",
    "paanch": "5",
    "das": "10",
    # Telugu
    "ఒకటి": "1",
    "ఒక": "1",
    "రెండు": "2",
    "మూడు": "3",
    "నాలుగు": "4",
    "ఐదు": "5",
    "ఆరు": "6",
    "ఏడు": "7",
    "ఎనిమిది": "8",
    "తొమ్మిది": "9",
    "పది": "10",
    "ఇరవై": "20",
    "యాభై": "50",
    "వంద": "100",
    "అర": "0.5",
    "okati": "1",
    "rendu": "2",
    "moodu": "3",
    "nalugu": "4",
    "aidu": "5",
    "padi": "10",
}

CONFIRM_WORDS = {
    "yes", "yeah", "yep", "ok", "okay", "confirm", "confirmed", "save", "proceed",
    "haan", "han", "hanji", "thik hai", "theek hai", "sahi hai", "kar do",
    "हाँ", "हां", "ठीक है", "जी", "सही है",
    "అవును", "సరే", "చేయండి", "నిర్ధారించు", "avunu", "sare", "cheyyi", "ok cheyyi",
}

REJECT_WORDS = {
    "no", "nope", "nah", "cancel", "stop", "reject", "abort", "dont save", "don't save",
    "nahi", "nahin", "mat karo", "radd", "band karo",
    "नहीं", "नही", "मत करो", "रद्द", "कैंसल",
    "వద్దు", "కాదు", "రద్దు", "ఆపు", "vaddu", "kadu", "kaadu", "raddu",
}

STOP_NAME_TOKENS = {
    "i", "we", "you", "today", "yesterday", "tomorrow", "sold", "sell", "bought", "buy",
    "add", "added", "spent", "paid", "took", "taken", "received", "remind", "who", "how",
    "what", "which", "show", "check", "actually", "instead", "groceries", "rice", "sugar",
    "oil", "biscuits", "dal", "milk", "tea", "soap", "transportation", "transport", "rent",
    "electricity", "credit", "udhaar", "udhar", "appu", "baaki", "baki", "money", "cash",
    "rupees", "rupee", "rs", "inr", "the", "a", "an", "for", "on", "to", "from", "of", "at",
    "in", "is", "are", "me", "my", "please", "actually", "change", "make", "bags", "bag",
    "kg", "kilograms", "kilogram", "packets", "packet", "litres", "liters",
}


def detect_language(utterance: str, preferred_language: str = "en-IN") -> str:
    if re.search(r"[\u0900-\u097F]", utterance):
        return "hi-IN"
    if re.search(r"[\u0C00-\u0C7F]", utterance):
        return "te-IN"
    return preferred_language or "en-IN"


def _normalize_number_words(text: str) -> str:
    # Replace ASCII and Unicode number words carefully without breaking words
    result = text
    for word, digit in sorted(NUMBER_WORDS.items(), key=lambda kv: -len(kv[0])):
        if re.match(r"^[a-z\s]+$", word):
            result = re.sub(rf"\b{re.escape(word)}\b", digit, result, flags=re.IGNORECASE)
        else:
            result = re.sub(
                rf"(?<!\w){re.escape(word)}(?!\w)", digit, result, flags=re.UNICODE
            )
    return result


def _rupees_to_paise(num_str: str) -> int:
    dec = (Decimal(num_str) * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(dec)


def _extract_customer(
    utterance: str,
    known_customers: List[str],
    intent: str,
    learned_customer_aliases: Optional[Dict[str, str]] = None,
) -> Optional[str]:
    lower = utterance.lower()

    # 0. Learned shop-specific customer dialect aliases
    if learned_customer_aliases:
        for alias, canonical in sorted(learned_customer_aliases.items(), key=lambda kv: -len(kv[0])):
            if re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", lower):
                return _match_known_customer(canonical, known_customers) or canonical

    # 1. Explicit transliteration / known customer dictionary match
    for token, canonical in NAME_NORMALIZATION.items():
        if re.match(r"^[a-z]+$", token):
            if re.search(rf"\b{re.escape(token)}\b", lower):
                return _match_known_customer(canonical, known_customers) or canonical
        else:
            if token in utterance:
                return _match_known_customer(canonical, known_customers) or canonical

    # 2. Match against shop's existing customer names (full name or unique first name)
    for cname in sorted(known_customers, key=len, reverse=True):
        c_low = cname.lower()
        if re.search(rf"\b{re.escape(c_low)}\b", lower):
            return cname
        first = c_low.split()[0]
        if len(first) >= 3 and re.search(rf"\b{re.escape(first)}\b", lower):
            return cname

    # 3. Positional capitalized-name / prepositional patterns for unseen customer names
    patterns = [
        r"\b(?:from|to|for)\s+([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)",
        r"^([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\s+(?:took|bought|paid|gave|owes|returned)\b",
        r"\bdoes\s+([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\s+owe\b",
        r"([A-Za-z]+)\s+(?:ne|ko|ki|ka|ke|gaaru|garu)\b",
    ]
    for pat in patterns:
        match = re.search(pat, utterance)
        if match:
            candidate = match.group(1).strip()
            if candidate.lower() not in STOP_NAME_TOKENS:
                return candidate.title()

    # For credit/repayment/reminder, check first standalone capitalized word not in stop tokens
    if intent in ("credit_sale", "repayment", "create_reminder", "query_customer_balance"):
        for word in re.findall(r"\b[A-Z][a-z]{2,}\b", utterance):
            if word.lower() not in STOP_NAME_TOKENS:
                return word
    return None


def _match_known_customer(candidate: str, known_customers: List[str]) -> Optional[str]:
    low = candidate.lower()
    for cname in known_customers:
        if cname.lower() == low:
            return cname
    for cname in known_customers:
        if cname.lower().startswith(low):
            return cname
    return None


def _extract_item_and_unit(
    utterance: str,
    config: BusinessConfig,
    known_items: List[str],
    learned_item_aliases: Optional[Dict[str, str]] = None,
) -> Tuple[Optional[str], Optional[str]]:
    lower = utterance.lower()

    # 0. Check shop's learned dialect aliases first (personalization priority)
    matched_item: Optional[str] = None
    if learned_item_aliases:
        for alias, target in sorted(learned_item_aliases.items(), key=lambda kv: -len(kv[0])):
            if re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", lower):
                matched_item = target
                break

    # 1. Check known shop items (longest match first)
    if not matched_item:
        for item_name in sorted(known_items, key=len, reverse=True):
            if item_name.lower() in lower:
                matched_item = item_name
                break

    # Check business config item aliases (supports EN, HI, TE, Hinglish, Tenglish)
    if not matched_item:
        for alias, target in sorted(config.item_aliases.items(), key=lambda kv: -len(kv[0])):
            if re.match(r"^[a-z\s]+$", alias):
                if re.search(rf"\b{re.escape(alias)}\b", lower):
                    matched_item = target
                    break
            else:
                if alias in utterance:
                    matched_item = target
                    break

    # Extract unit via config unit_aliases
    matched_unit: Optional[str] = None
    for u_alias, canonical_unit in sorted(config.unit_aliases.items(), key=lambda kv: -len(kv[0])):
        if re.match(r"^[a-z]+$", u_alias):
            if re.search(rf"\b{re.escape(u_alias)}\b", lower):
                matched_unit = canonical_unit
                break
        else:
            if u_alias in utterance:
                matched_unit = canonical_unit
                break

    return matched_item, matched_unit


def _extract_quantity_and_amounts(
    normalized_text: str,
    config: BusinessConfig,
) -> Tuple[Optional[Decimal], Optional[str], Optional[int], Optional[int]]:
    """
    Distinguish quantities (paired with units or 'each' multiplier) from rupee amounts.
    Returns: (quantity, unit, unit_price_paise, total_amount_paise)
    """
    lower = normalized_text.lower()
    quantity: Optional[Decimal] = None
    unit: Optional[str] = None
    unit_price_paise: Optional[int] = None
    total_amount_paise: Optional[int] = None

    # 1. Quantity followed by a known unit alias: e.g., "3 bags", "5 kilograms", "1.5 kg"
    unit_pattern_alts = "|".join(re.escape(u) for u in sorted(config.unit_aliases.keys(), key=len, reverse=True))
    qty_match = re.search(
        rf"(\d+(?:\.\d+)?)\s*({unit_pattern_alts})(?=\s|$|[.,!?])",
        normalized_text,
        flags=re.IGNORECASE | re.UNICODE,
    )
    used_spans: List[Tuple[int, int]] = []
    if qty_match:
        quantity = Decimal(qty_match.group(1))
        raw_unit = qty_match.group(2).lower()
        unit = config.unit_aliases.get(raw_unit, config.unit_aliases.get(qty_match.group(2), raw_unit))
        used_spans.append(qty_match.span(1))

    # 2. Unit price phrases: "at 900 each", "@ 900", "900 per kg", "900 each"
    unit_price_patterns = [
        r"(?:at|@)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|each|per\b)?",
        r"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?)?\s*(?:each|per\s+\w+|prati|ఒక్కొక్కటి)",
    ]
    for pat in unit_price_patterns:
        up_match = re.search(pat, lower, flags=re.UNICODE)
        if up_match and up_match.span(1) not in used_spans:
            # Make sure we didn't match the quantity number itself
            if not any(s[0] <= up_match.start(1) < s[1] for s in used_spans):
                unit_price_paise = _rupees_to_paise(up_match.group(1))
                used_spans.append(up_match.span(1))
                break

    # 3. Total currency amounts: "₹850", "850 rupees", "for 300", "paid 500", "850 रुपये", "850 రూపాయల"
    amount_patterns = [
        r"₹\s*(\d+(?:\.\d+)?)",
        r"(?:rs\.?|inr)\s*(\d+(?:\.\d+)?)",
        r"(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|रुपये|रुपए|रुपया|రూపాయలు|రూపాయల|రూపాయ)",
        r"(?:for|worth|of|paid|spent|took|received|amount|total|ki|ka|ku|లో|కు)\s+(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)",
    ]
    for pat in amount_patterns:
        for am_match in re.finditer(pat, lower, flags=re.UNICODE):
            span = am_match.span(1)
            if not any(s[0] <= span[0] < s[1] for s in used_spans):
                total_amount_paise = _rupees_to_paise(am_match.group(1))
                used_spans.append(span)
                break
        if total_amount_paise is not None:
            break

    # 4. Fallback: bare number if no quantity/amount yet (e.g. "Ramesh paid 500", or clarification "850")
    if total_amount_paise is None and unit_price_paise is None:
        all_nums = list(re.finditer(r"\b(\d+(?:\.\d+)?)\b", normalized_text))
        for nm in all_nums:
            span = nm.span(1)
            if not any(s[0] <= span[0] < s[1] for s in used_spans):
                # If no unit yet and sentence is a pure correction like "actually 4"
                total_amount_paise = _rupees_to_paise(nm.group(1))
                break

    # Deterministic calculation: if quantity & unit_price exist, total = qty * unit_price
    if quantity is not None and unit_price_paise is not None:
        computed_total = (quantity * Decimal(unit_price_paise)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        total_amount_paise = int(computed_total)
    elif quantity is not None and total_amount_paise is not None and unit_price_paise is None and quantity > 0:
        unit_price_paise = int((Decimal(total_amount_paise) / quantity).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

    return quantity, unit, unit_price_paise, total_amount_paise


def parse_with_rules(
    utterance: str,
    business_config: BusinessConfig,
    context: Dict[str, Any],
) -> ExtractedCommand:
    """Deterministic multilingual rule-based parser supporting EN, HI, TE, and code-switching."""
    raw = (utterance or "").strip()
    cleaned_lower = re.sub(r"[.!?,।]+$", "", raw.lower()).strip()
    preferred_lang = str(context.get("language") or business_config.default_language or "en-IN")
    detected_lang = detect_language(raw, preferred_lang)

    known_customers: List[str] = list(context.get("customer_names") or [])
    known_items: List[str] = list(context.get("item_names") or [])
    learned_items: Dict[str, str] = dict(context.get("learned_item_aliases") or {})
    learned_customers: Dict[str, str] = dict(context.get("learned_customer_aliases") or {})
    item_defaults: Dict[str, Dict[str, Any]] = dict(context.get("item_defaults") or {})
    has_pending_confirm = bool(context.get("has_pending_confirmation"))
    clarifying = context.get("clarifying_state")

    # 1. Explicit confirm / reject utterances (especially when confirmation is pending)
    if cleaned_lower in REJECT_WORDS or (
        has_pending_confirm and any(re.search(rf"(?<!\w){re.escape(w)}(?!\w)", cleaned_lower) for w in ["no", "cancel", "nahi", "नहीं", "వద్దు", "కాదు"])
        and len(cleaned_lower.split()) <= 3
    ):
        return ExtractedCommand(
            intent="reject",
            language=detected_lang,
            requires_confirmation=False,
            confidence=ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=0.98,
                entity_extraction=1.0,
                source="deterministic_rule_parser",
            ),
            raw_utterance=raw,
        )

    if has_pending_confirm and (
        cleaned_lower in CONFIRM_WORDS
        or any(re.search(rf"(?<!\w){re.escape(w)}(?!\w)", cleaned_lower) for w in ["yes", "confirm", "haan", "हाँ", "అవును", "సరే"])
        and len(cleaned_lower.split()) <= 3
    ):
        return ExtractedCommand(
            intent="confirm",
            language=detected_lang,
            requires_confirmation=False,
            confidence=ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=0.98,
                entity_extraction=1.0,
                source="deterministic_rule_parser",
            ),
            raw_utterance=raw,
        )

    normalized_text = _normalize_number_words(raw)
    norm_lower = normalized_text.lower()

    # 2. If completing an in-progress clarification (e.g., user answered "850 rupees" or "Ramesh")
    if isinstance(clarifying, dict) and clarifying.get("intent"):
        # Check if the new utterance is itself a completely new query or reject
        if not any(k in norm_lower for k in ("who owes", "how much", "low stock", "which item", "sold today")):
            prev = ExtractedCommand.model_validate(clarifying)
            qty, unit, u_price, tot = _extract_quantity_and_amounts(normalized_text, business_config)
            new_cust = _extract_customer(raw, known_customers, prev.intent, learned_customers)
            new_item, new_unit = _extract_item_and_unit(raw, business_config, known_items, learned_items)

            if prev.customer is None and new_cust:
                prev.customer = new_cust
            if prev.item is None and new_item:
                prev.item = new_item
            if prev.quantity is None and qty is not None:
                prev.quantity = qty
            if prev.unit is None and (unit or new_unit):
                prev.unit = unit or new_unit
            if prev.total_amount_paise is None and tot is not None:
                prev.total_amount_paise = tot
            if prev.unit_price_paise is None and u_price is not None:
                prev.unit_price_paise = u_price
            if prev.quantity is not None and prev.unit_price_paise is not None:
                prev.total_amount_paise = int(
                    (prev.quantity * Decimal(prev.unit_price_paise)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
                )
            prev.missing_fields = _compute_missing_fields(prev)
            prev.language = detected_lang
            prev.raw_utterance = f"{prev.raw_utterance} -> {raw}".strip()
            return prev

    # 3a. Voice teaching: dialect alias ("Remember sanna biyyam means Sona Masoori Rice")
    teach_match = re.search(
        r"(?:remember|teach(?:\s+mandli)?|learn)\s+(?:that\s+)?(.+?)\s+(?:means|is|=|antey|matlab)\s+(.+?)[.!?,।]*$",
        raw,
        flags=re.IGNORECASE | re.UNICODE,
    )
    if teach_match:
        alias_phrase = teach_match.group(1).strip().strip("'\"")
        raw_target = teach_match.group(2).strip().strip("'\"")
        resolved_item, _ = _extract_item_and_unit(raw_target, business_config, known_items, learned_items)
        resolved_cust = _extract_customer(raw_target, known_customers, "credit_sale", learned_customers)
        target_type = "customer" if (resolved_cust and not resolved_item) else "item"
        canonical_val = resolved_item or resolved_cust or raw_target
        return ExtractedCommand(
            intent="learn_alias",
            language=detected_lang,
            item=canonical_val if target_type == "item" else None,
            customer=canonical_val if target_type == "customer" else None,
            alias_phrase=alias_phrase,
            alias_target_type=target_type,
            requires_confirmation=True,
            confidence=ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=0.95,
                entity_extraction=0.92,
                source="deterministic_rule_parser",
            ),
            raw_utterance=raw,
        )

    # 3b. Voice price update ("Set rice price to 65 rupees")
    price_match = re.search(
        r"(?:set|update|change)\s+(.+?)\s+price\s+(?:to|at)\s+(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)",
        norm_lower,
        flags=re.IGNORECASE,
    )
    if price_match:
        item_phrase = price_match.group(1).strip()
        price_paise = _rupees_to_paise(price_match.group(2))
        matched_item, matched_unit = _extract_item_and_unit(item_phrase, business_config, known_items, learned_items)
        missing = ["item"] if not matched_item else []
        return ExtractedCommand(
            intent="update_item_price",
            language=detected_lang,
            item=matched_item or item_phrase,
            unit=matched_unit,
            unit_price_paise=price_paise,
            total_amount_paise=price_paise,
            missing_fields=missing,
            requires_confirmation=True,
            confidence=ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=0.94,
                entity_extraction=0.92 if matched_item else 0.5,
                source="deterministic_rule_parser",
            ),
            raw_utterance=raw,
        )

    # 3. Correction / Revision intent ("Actually it was four bags.")
    if any(
        kw in norm_lower
        for kw in [
            "actually", "instead", "make it", "change it", "correction", "correct last",
            "it was", "दरअसल", "गलती से", "बदलकर", "అసలు", "నిజానికి", "మార్చు",
        ]
    ):
        qty, unit, u_price, tot = _extract_quantity_and_amounts(normalized_text, business_config)
        item, item_unit = _extract_item_and_unit(raw, business_config, known_items)
        cust = _extract_customer(raw, known_customers, "correction")
        last_tx = context.get("last_committed_tx") or {}
        if qty is None and tot is not None and last_tx.get("has_items"):
            # e.g. "Actually it was 4" where unit was in previous tx
            qty = Decimal(tot) / Decimal("100")
            tot = None
        return ExtractedCommand(
            intent="correction",
            language=detected_lang,
            customer=cust,
            item=item,
            quantity=qty,
            unit=unit or item_unit,
            unit_price_paise=u_price,
            total_amount_paise=tot,
            requires_confirmation=True,
            confidence=ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=0.92,
                entity_extraction=0.90,
                source="deterministic_rule_parser",
            ),
            raw_utterance=raw,
        )

    # 4. Spoken database queries
    query_cmd = _detect_query_intent(raw, norm_lower, detected_lang, business_config, known_customers, known_items, context)
    if query_cmd is not None:
        return query_cmd

    # 5. Reminder creation intent
    if any(kw in norm_lower for kw in ["remind", "reminder", "रिमाइंडर", "याद दिला", "రిమైండర్", "గుర్తు"]):
        cust = _extract_customer(raw, known_customers, "create_reminder")
        missing = ["customer"] if not cust else []
        return ExtractedCommand(
            intent="create_reminder",
            language=detected_lang,
            customer=cust,
            notes=raw,
            missing_fields=missing,
            requires_confirmation=True,
            confidence=ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=0.93,
                entity_extraction=0.90 if cust else 0.5,
                source="deterministic_rule_parser",
            ),
            raw_utterance=raw,
        )

    # 6. Business mutating intents: credit_sale, repayment, purchase, expense, sale
    intent = _classify_transaction_intent(norm_lower, raw)
    cust = _extract_customer(raw, known_customers, intent, learned_customers)
    item, item_unit = _extract_item_and_unit(raw, business_config, known_items, learned_items)
    qty, qty_unit, u_price, tot = _extract_quantity_and_amounts(normalized_text, business_config)
    final_unit = qty_unit or item_unit

    # If intent could not be determined cleanly as a financial action and the user simply typed/said
    # a bare customer name, bare item name, greeting, or short info request without amounts/actions,
    # treat it intelligently as a read-only general lookup rather than throwing an error.
    if intent == "unknown" and tot is None and qty is None:
        if cust or item or _is_greeting_or_help(norm_lower):
            return ExtractedCommand(
                intent="query_general",
                language=detected_lang,
                customer=cust,
                item=item,
                notes=raw,
                requires_confirmation=False,
                is_query=True,
                confidence=ConfidenceBreakdown(
                    speech_recognition=context.get("speech_confidence"),
                    intent=0.65,
                    entity_extraction=0.80 if (cust or item) else 0.50,
                    source="deterministic_rule_parser",
                ),
                raw_utterance=raw,
            )

    # Fallback: if purchase/sale mentioned an item & quantity without price, check catalog default price
    if item and qty is not None and tot is None and u_price is None:
        meta = item_defaults.get(item.lower())
        if meta and meta.get("default_price_paise"):
            u_price = int(meta["default_price_paise"])
            tot = int((qty * Decimal(u_price)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            if not final_unit:
                final_unit = meta.get("unit")

    # Fill item unit from catalog if missing
    if item and not final_unit and item.lower() in item_defaults:
        final_unit = item_defaults[item.lower()].get("unit")

    # Payment method
    pay_method = "credit" if intent == "credit_sale" else ("upi" if "upi" in norm_lower or "phonepe" in norm_lower or "gpay" in norm_lower else "cash")

    # Expense notes extraction (ignore trailing punctuation like "." or "।")
    notes = None
    if intent == "expense":
        m_exp = re.search(r"(?:on|for)\s+([a-zA-Z\s]+?)[.!?,।\s]*$", norm_lower)
        notes = m_exp.group(1).strip() if m_exp else re.sub(r"[.!?,।]+$", "", raw).strip()

    cmd = ExtractedCommand(
        intent=intent,
        language=detected_lang,
        customer=cust,
        item=item,
        quantity=qty,
        unit=final_unit,
        unit_price_paise=u_price,
        total_amount_paise=tot,
        payment_method=pay_method,
        notes=notes,
        requires_confirmation=True,
        confidence=ConfidenceBreakdown(
            speech_recognition=context.get("speech_confidence"),
            intent=0.93 if intent != "unknown" else 0.35,
            entity_extraction=0.90 if tot is not None else 0.60,
            source="deterministic_rule_parser",
        ),
        raw_utterance=raw,
    )
    cmd.missing_fields = _compute_missing_fields(cmd)
    return cmd


def _is_greeting_or_help(norm_lower: str) -> bool:
    greetings = {
        "hi", "hello", "hey", "namaste", "namaskaram", "good morning", "good evening",
        "help", "what can you do", "menu", "guide", "नमस्ते", "मदद", "నమస్కారం", "సహాయం",
    }
    clean = re.sub(r"[?.!,]+", "", norm_lower).strip()
    return clean in greetings or clean.startswith("help ")


def _looks_like_question_or_lookup(norm_lower: str, raw: str) -> bool:
    stripped = raw.strip()
    if stripped.endswith("?") or stripped.endswith("？"):
        return True
    question_prefixes = (
        "what ", "what's ", "whats ", "which ", "when ", "where ", "who ", "whose ",
        "how ", "did ", "does ", "do we", "do i", "have we", "have i", "is there",
        "are there", "can you", "could you", "tell me", "show me", "give me", "list ",
        "check ", "find ", "explain ", "summarize ", "what is", "was there",
        "क्या ", "कौन ", "किसने ", "किसका ", "कब ", "कितना ", "कितनी ", "बताओ ", "बताइए ", "दिखाओ ",
        "ఏమిటి", "ఏది", "ఎవరు", "ఎప్పుడు", "ఎంత", "చెప్పు", "చూపించు", "తెలుసుకోవాలి",
    )
    if norm_lower.startswith(question_prefixes):
        return True
    lookup_phrases = (
        "last transaction", "latest transaction", "recent transaction", "last sale",
        "latest sale", "last purchase", "latest purchase", "last expense", "last payment",
        "last entry", "latest entry", "previous transaction", "previous sale",
        "yesterday", "last week", "profit", "net cash", "summary", "how is business",
        "how is my shop", "price of", "rate of", "cost of",
        "पिछला ", "पिछली ", "आखिरी ", "कल की ", "कल का ", "मुनाफा", "हिसाब बताओ",
        "చివరి ", "ఆఖరి ", "నిన్నటి ", "లాభం", "సారాంశం",
    )
    return any(p in norm_lower for p in lookup_phrases)


def _detect_query_intent(
    raw: str,
    norm_lower: str,
    detected_lang: str,
    config: BusinessConfig,
    known_customers: List[str],
    known_items: List[str],
    context: Dict[str, Any],
) -> Optional[ExtractedCommand]:
    q_intent: Optional[str] = None
    cust: Optional[str] = None
    item: Optional[str] = None
    notes: Optional[str] = None
    confidence_val = 0.95

    learned_items = context.get("learned_item_aliases") or {}
    learned_customers = context.get("learned_customer_aliases") or {}

    if any(p in norm_lower for p in ["who owes me the most", "owes the most", "highest balance", "most pending", "sabse jyada udhaar", "सबसे ज्यादा उधार", "ఎవరు ఎక్కువ బాకీ", "అత్యధిక బాకీ"]):
        q_intent = "query_top_debtors"
    elif any(p in norm_lower for p in ["not paid", "hasn't paid", "havent paid", "who owes", "unpaid customers", "pending customers", "बाकी ग्राहक", "బాకీ ఉన్న కస్టమర్లు", "ఎవరు బాకీ"]):
        q_intent = "query_unpaid_customers"
    elif any(p in norm_lower for p in ["owe", "balance", "udhaar", "बाकी", "బాకీ"]) and any(p in norm_lower for p in ["how much does", "kitna", "कितना", "ఎంత", "check"]):
        cust = _extract_customer(raw, known_customers, "query_customer_balance", learned_customers)
        if cust:
            q_intent = "query_customer_balance"
        else:
            q_intent = "query_pending_credit"
    elif any(p in norm_lower for p in ["money is pending", "pending from customers", "total pending", "total udhaar", "कुल उधार", "మొత్తం బాకీ"]):
        q_intent = "query_pending_credit"
    elif any(p in norm_lower for p in ["sell today", "sold today", "today's sales", "today sales", "today sale", "आज कितनी बिक्री", "आज की बिक्री", "ఈరోజు అమ్మకాలు", "ఈరోజు ఎంత అమ్మా"]):
        q_intent = "query_daily_sales"
    elif any(p in norm_lower for p in ["spend today", "spent today", "today's expenses", "today expense", "आज का खर्च", "ఈరోజు ఖర్చు"]):
        q_intent = "query_daily_expenses"
    elif any(p in norm_lower for p in ["collect today", "collected today", "today's collection", "आज कितना मिला", "ఈరోజు వసూలు"]):
        q_intent = "query_daily_collections"
    elif any(p in norm_lower for p in ["sold most", "most this week", "top selling", "best selling", "highest selling", "सबसे ज्यादा बिका", "ఎక్కువ అమ్ముడైన"]):
        q_intent = "query_top_selling"
    elif any(p in norm_lower for p in ["running low", "low on stock", "low stock", "kam stock", "कम स्टॉक", "తక్కువ స్టాక్", "ఏ సరుకులు తక్కువ"]):
        q_intent = "query_low_stock"
    elif any(p in norm_lower for p in ["available", "how many", "in stock", "kitna stock", "స్టాక్ ఎంత", "ఎన్ని ఉన్నాయ"]):
        item, _ = _extract_item_and_unit(raw, config, known_items, learned_items)
        if item:
            q_intent = "query_item_stock"
    elif any(
        p in norm_lower
        for p in [
            "last ", "latest ", "recent ", "previous ", "आखिरी", "पिछला", "पिछली",
            "తాజా", "చివరి", "ఆఖరి",
        ]
    ) and any(
        t in norm_lower
        for t in [
            "transaction", "entry", "sale", "sold", "purchase", "bought", "expense",
            "repayment", "payment", "udhaar", "credit", "bill", "order",
            "सौदा", "लेनदेन", "बिक्री", "खरीद", "खर्च", "उधार",
            "అమ్మకం", "కొనుగోలు", "ఖర్చు", "నమోదు", "లావాదేవీ", "బాకీ",
        ]
    ):
        q_intent = "query_last_transaction"
        cust = _extract_customer(raw, known_customers, "query_last_transaction", learned_customers)
        item, _ = _extract_item_and_unit(raw, config, known_items, learned_items)
        if any(w in norm_lower for w in ["credit", "udhaar", "udhar", "उधार", "అప్పు", "బాకీ"]):
            notes = "credit_sale"
        elif any(w in norm_lower for w in ["repayment", "paid", "वसूली", "చెల్లింపు"]):
            notes = "repayment"
        elif any(w in norm_lower for w in ["purchase", "bought", "खरीद", "కొనుగోలు"]):
            notes = "purchase"
        elif any(w in norm_lower for w in ["expense", "spent", "खर्च", "ఖర్చు"]):
            notes = "expense"
        elif any(w in norm_lower for w in ["sale", "sold", "बिक्री", "అమ్మకం"]):
            notes = "sale"
        else:
            notes = "all"

    # Generic / context-light question catch-all: avoid misclassifying questions into mutations!
    if q_intent is None and (_looks_like_question_or_lookup(norm_lower, raw) or _is_greeting_or_help(norm_lower)):
        q_intent = "query_general"
        cust = _extract_customer(raw, known_customers, "query_general", learned_customers)
        item, _ = _extract_item_and_unit(raw, config, known_items, learned_items)
        notes = raw
        confidence_val = 0.65

    if q_intent is None:
        return None

    return ExtractedCommand(
        intent=q_intent,  # type: ignore[arg-type]
        language=detected_lang,
        customer=cust,
        item=item,
        notes=notes,
        requires_confirmation=False,
        is_query=True,
        confidence=ConfidenceBreakdown(
            speech_recognition=context.get("speech_confidence"),
            intent=confidence_val,
            entity_extraction=0.92 if q_intent != "query_general" else 0.72,
            source="deterministic_rule_parser",
        ),
        raw_utterance=raw,
    )


def _classify_transaction_intent(norm_lower: str, raw: str) -> str:
    # Credit sale indicators
    if any(
        kw in norm_lower
        for kw in [
            "on credit", "credit", "udhaar", "udhar", "khata", "baaki", "baki",
            "उधार", "खाते में", "అప్పు", "అరువు", "బాకీ", "appu", "aruvu",
        ]
    ):
        # Distinguish repayment ("paid back udhaar") vs taking on credit
        if any(p in norm_lower for p in ["paid", "repaid", "settled", "returned", "received from", "दिया", "चुकाया", "चुकाए", "किया वापस", "కట్టాడు", "చెల్లించాడు", "చెల్లించారు"]):
            return "repayment"
        return "credit_sale"

    # Repayment indicators
    if any(
        kw in norm_lower
        for kw in [
            "paid", "repaid", "repayment", "received from", "gave me", "settled",
            "चुकाया", "चुकाए", "दिया", "दिए", "जमा", "वापस", "కట్టాడు", "చెల్లించాడు", "చెల్లించారు", "ఇచ్చాడు", "kattadu", "ichadu",
        ]
    ) and not any(exp in norm_lower for exp in ["spent", "expense", "rent", "transport", "electricity", "खर्च", "ఖర్చు"]):
        # Check if "paid <amount> for transport/electricity" -> expense
        if any(exp in norm_lower for exp in ["for transport", "for electricity", "for shop", "for petrol", "for ice", "for rent", "on transport"]):
            return "expense"
        return "repayment"

    # Expense indicators
    if any(
        kw in norm_lower
        for kw in [
            "spent", "expense", "expenses", "transportation", "transport", "rent",
            "electricity", "bill", "salary", "kharcha", "खर्च", "ఖర్చు", "kharchu",
        ]
    ):
        return "expense"

    # Purchase / stock add indicators
    if any(
        kw in norm_lower
        for kw in [
            "add ", "added ", "purchase", "purchased", "bought stock", "restock", "stock in",
            "खरीदा", "मंगवाया", "जोड़ो", "కొన్నాను", "తెచ్చాను", "యాడ్", "konnanu",
        ]
    ):
        return "purchase"

    # Sale indicators
    if any(
        kw in norm_lower
        for kw in [
            "sold", "sell", "sale", "becha", "bechi", "बेचा", "बेची", "బిక్రీ",
            "అమ్మాను", "అమ్మకం", "ammanu",
        ]
    ):
        return "sale"

    # Default fallback if "bought" with customer name -> credit or sale
    if "bought" in norm_lower:
        return "credit_sale" if "credit" in norm_lower else "sale"

    return "unknown"


def _compute_missing_fields(cmd: ExtractedCommand) -> List[str]:
    missing: List[str] = []
    if cmd.intent in ("credit_sale", "repayment"):
        if not cmd.customer:
            missing.append("customer")
        if cmd.total_amount_paise is None or cmd.total_amount_paise <= 0:
            missing.append("amount")
    elif cmd.intent in ("sale", "expense"):
        if cmd.total_amount_paise is None or cmd.total_amount_paise <= 0:
            missing.append("amount")
    elif cmd.intent == "purchase":
        if not cmd.item:
            missing.append("item")
        if cmd.quantity is None or cmd.quantity <= 0:
            missing.append("quantity")
        if cmd.total_amount_paise is None or cmd.total_amount_paise <= 0:
            missing.append("amount")
    elif cmd.intent == "unknown":
        missing.append("intent")
    return missing
