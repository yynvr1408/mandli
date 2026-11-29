from __future__ import annotations

import logging
from collections import OrderedDict
from typing import Any, Dict, List, Tuple

from app.core.config import get_settings
from app.voice.ai_extractor import _call_llm_provider
from app.voice.languages import get_language_registry

logger = logging.getLogger("mandli.translation")

_TRANSLATION_CACHE: "OrderedDict[Tuple[str, str], str]" = OrderedDict()
_MAX_CACHE = 512


def translate_dynamic_texts(texts: List[str], target_locale: str) -> Dict[str, Any]:
    """
    Translate dynamic shop strings (custom item names, notes, query answers, alerts)
    using Gemini 3.5 Flash Lite first (highest quality across all 22 Indian Scheduled Languages),
    with Groq Qwen 3.8 27B backup, and cached in memory for zero repeated latency/cost.
    """
    clean_texts = [t.strip() for t in texts if t and t.strip()][:40]
    if not clean_texts or target_locale.startswith("en"):
        return {
            "translations": {t: t for t in clean_texts},
            "provider": "identity",
            "target_locale": target_locale,
        }

    reg = get_language_registry()
    lang_info = next((l for l in reg.languages if l.locale == target_locale), None)
    lang_name = lang_info.name if lang_info else target_locale
    native_name = lang_info.native_name if lang_info else target_locale

    result: Dict[str, str] = {}
    uncached: List[str] = []
    for txt in clean_texts:
        key = (target_locale, txt)
        if key in _TRANSLATION_CACHE:
            _TRANSLATION_CACHE.move_to_end(key)
            result[txt] = _TRANSLATION_CACHE[key]
        else:
            uncached.append(txt)

    if not uncached:
        return {"translations": result, "provider": "cache", "target_locale": target_locale}

    settings = get_settings()
    chain = settings.translation_llm_chain
    if not chain:
        for txt in uncached:
            result[txt] = txt
        return {
            "translations": result,
            "provider": "static_fallback",
            "target_locale": target_locale,
        }

    numbered = {str(i): txt for i, txt in enumerate(uncached)}
    prompt = (
        f"You are translating an Indian Kirana shopkeeping ledger UI into {lang_name} ({native_name}, script: {lang_info.script if lang_info else 'native'}). "
        "Translate each value by MEANING into natural everyday local shopkeeper wording—DO NOT phonetically transliterate English words unless standard (like 'UPI'). "
        "Preserve numbers, ₹ amounts, person proper names, and product quantities cleanly. "
        "Return ONLY valid JSON object mapping each string index key to the translated string.\n\n"
        f"Input JSON:\n{numbered}"
    )

    for provider, api_key, model in chain:
        try:
            translated_map = _call_llm_provider(prompt, provider, api_key, model)
            for i, original in enumerate(uncached):
                val = str(translated_map.get(str(i), original) or original).strip()
                result[original] = val
                _TRANSLATION_CACHE[(target_locale, original)] = val
                if len(_TRANSLATION_CACHE) > _MAX_CACHE:
                    _TRANSLATION_CACHE.popitem(last=False)
            return {
                "translations": result,
                "provider": f"llm:{provider}",
                "target_locale": target_locale,
            }
        except Exception as exc:
            logger.warning("Translation (%s) failed (%s); trying backup.", provider, type(exc).__name__)

    for txt in uncached:
        result[txt] = txt
    return {"translations": result, "provider": "fallback", "target_locale": target_locale}
