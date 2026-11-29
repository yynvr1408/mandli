from __future__ import annotations

import base64
import logging
import re
from collections import OrderedDict
from typing import Any, Dict, Tuple

import httpx

from app.core.config import get_settings
from app.services.speech_normalizer import normalize_spoken_speech

logger = logging.getLogger("mandli.voice_gateway")

# In-memory LRU audio cache so repeated confirmations/readbacks serve in <1ms
_TTS_AUDIO_CACHE: "OrderedDict[Tuple[str, str, str, str], str]" = OrderedDict()
_TTS_CACHE_MAX = 128


def _normalize_spoken_currency(text: str, language: str) -> str:
    """Delegate currency, Indian numeral-to-words, date/time, and phonetic cleanup."""
    return normalize_spoken_speech(text, language)


def _lang_to_iso2(locale: str) -> str:
    prefix = (locale or "en-IN").split("-")[0].strip().lower()
    supported = {
        "en", "hi", "te", "ta", "kn", "ml", "mr", "gu", "bn", "pa",
        "or", "as", "ur", "ne", "sd", "ks", "sa", "mai", "kok", "doi",
    }
    return prefix if prefix in supported else "en"


_DEFAULT_ELEVENLABS_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"
_INDIAN_VOICE_CACHE: Dict[str, Dict[str, str]] = {}
_INDIAN_VOICE_NAME_HINTS = (
    "aakash",
    "ravi",
    "neerja",
    "priya",
    "ananya",
    "vikram",
    "krishna",
    "moses",
    "monika",
    "arjun",
    "kiran",
    "meera",
    "rohan",
    "kavya",
    "ishaan",
    "asha",
    "nisha",
    "tarun",
    "shreya",
    "india",
)


def _score_elevenlabs_voice(voice: Dict[str, Any], iso_lang: str) -> int:
    """Rank account ElevenLabs voices, favoring Indian-accent and exact-locale speakers."""
    labels = voice.get("labels") if isinstance(voice.get("labels"), dict) else {}
    accent = str(labels.get("accent") or "").lower()
    lang_label = str(labels.get("language") or "").lower()
    desc = " ".join(
        str(x or "")
        for x in (
            labels.get("description"),
            labels.get("use_case"),
            voice.get("description"),
        )
    ).lower()
    name = str(voice.get("name") or "").lower()

    verified_langs = voice.get("verified_languages") if isinstance(voice.get("verified_languages"), list) else []
    verified_match = False
    verified_indian = False
    for entry in verified_langs:
        if not isinstance(entry, dict):
            continue
        v_lang = str(entry.get("language") or "").lower()
        v_locale = str(entry.get("locale") or "").lower()
        v_accent = str(entry.get("accent") or "").lower()
        if v_lang == iso_lang:
            verified_match = True
        if "indian" in v_accent or v_locale.endswith("-in"):
            verified_indian = True

    score = 0
    if "indian" in accent or "india" in accent or verified_indian or "indian" in desc:
        score += 100
    if verified_match or lang_label.startswith(iso_lang):
        score += 80
    elif iso_lang == "te" and "telugu" in f"{name} {desc} {lang_label}":
        score += 80
    elif iso_lang == "hi" and "hindi" in f"{name} {desc} {lang_label}":
        score += 80
    if any(hint in name for hint in _INDIAN_VOICE_NAME_HINTS):
        score += 25
    if any(tag in desc for tag in ("warm", "conversational", "natural", "friendly", "helpful")):
        score += 10
    return score


def _resolve_elevenlabs_voice_id(api_key: str, iso_lang: str, settings: Any) -> str:
    """Resolve an Indian-accent voice ID from overrides or account /v1/voices metadata."""
    if iso_lang == "te" and getattr(settings, "elevenlabs_voice_id_te", "").strip():
        return settings.elevenlabs_voice_id_te.strip()
    if iso_lang == "hi" and getattr(settings, "elevenlabs_voice_id_hi", "").strip():
        return settings.elevenlabs_voice_id_hi.strip()

    configured = (getattr(settings, "elevenlabs_voice_id", "") or "").strip()
    if configured and configured != _DEFAULT_ELEVENLABS_VOICE_ID:
        return configured

    fallback = configured or _DEFAULT_ELEVENLABS_VOICE_ID
    cache_key = api_key[-8:] if len(api_key) >= 8 else api_key
    cached_by_lang = _INDIAN_VOICE_CACHE.get(cache_key)
    if cached_by_lang is not None and iso_lang in cached_by_lang:
        return cached_by_lang[iso_lang]

    try:
        with httpx.Client(timeout=4.0) as client:
            if not hasattr(client, "get"):
                return fallback
            resp = client.get(
                "https://api.elevenlabs.io/v1/voices",
                headers={"xi-api-key": api_key},
            )
        if resp.status_code != 200:
            return fallback
        data = resp.json()
        voices = data.get("voices") if isinstance(data, dict) else None
        if not isinstance(voices, list):
            return fallback

        best_id = fallback
        best_score = 89  # Require genuine Indian-accent or locale signal before overriding Rachel
        for voice in voices:
            if not isinstance(voice, dict):
                continue
            vid = str(voice.get("voice_id") or "").strip()
            if not vid:
                continue
            score = _score_elevenlabs_voice(voice, iso_lang)
            if score > best_score:
                best_score = score
                best_id = vid

        _INDIAN_VOICE_CACHE.setdefault(cache_key, {})[iso_lang] = best_id
        return best_id
    except Exception:
        return fallback


def _build_voice_settings(model_id: str) -> Dict[str, Any]:
    """Return model-safe ElevenLabs voice_settings with warm conversational cadence."""
    lowered = model_id.lower()
    if "v3" in lowered:
        # eleven_v3 expects discrete stability (0.0, 0.5, 1.0) and rejects speed/use_speaker_boost.
        return {"stability": 0.5, "similarity_boost": 0.75}
    return {"stability": 0.5, "similarity_boost": 0.75, "use_speaker_boost": True}


def synthesize_speech(text: str, language: str = "en-IN") -> Dict[str, Any]:
    """
    Low-latency ElevenLabs TTS gateway powered by ONE single ELEVENLABS_API_KEY:
    - Uses eleven_flash_v2_5 (optimize_streaming_latency=4, ~75ms) for fast Hindi/English counters.
    - Uses eleven_v3 automatically for Telugu & other regional Indic languages.
    - Caches generated audio clips in memory so repeated voice-outs respond in <1ms.
    """
    settings = get_settings()
    if not settings.has_elevenlabs_key:
        return {
            "available": False,
            "provider": "browser_speech_synthesis",
            "audio_base64": None,
            "mime_type": None,
            "cached": False,
            "notice": "ElevenLabs API key not set — falling back to browser speechSynthesis / text.",
        }

    is_telugu = (language or "").lower().startswith("te")
    model_id = settings.elevenlabs_tts_model.strip() or "eleven_flash_v2_5"
    if is_telugu:
        if settings.has_elevenlabs_telugu:
            model_id = settings.elevenlabs_telugu_model.strip() or "eleven_v3"
        else:
            return {
                "available": False,
                "provider": "browser_speech_synthesis",
                "audio_base64": None,
                "mime_type": None,
                "cached": False,
                "notice": "Using instant browser/text fallback for Telugu.",
            }

    api_key = settings.elevenlabs_api_key.strip()
    iso_lang = _lang_to_iso2(language)
    voice_id = _resolve_elevenlabs_voice_id(api_key, iso_lang, settings)

    normalized = _normalize_spoken_currency(text, language).strip()
    clean_text = normalized[:1400].rsplit(" ", 1)[0].strip() if len(normalized) > 1400 else normalized
    cache_key = (voice_id, model_id, language, clean_text)

    if cache_key in _TTS_AUDIO_CACHE:
        _TTS_AUDIO_CACHE.move_to_end(cache_key)
        return {
            "available": True,
            "provider": f"elevenlabs:{model_id}",
            "audio_base64": _TTS_AUDIO_CACHE[cache_key],
            "mime_type": "audio/mpeg",
            "cached": True,
            "notice": f"Served instantly from cache ({model_id}).",
        }

    is_fast_model = "flash" in model_id or "turbo" in model_id
    latency_qs = "?optimize_streaming_latency=4" if is_fast_model else ""
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}{latency_qs}"
    # eleven_v3 Indic synthesis (Telugu) takes ~6-12s and requires discrete stability (0.0 / 0.5 / 1.0)
    req_timeout = httpx.Timeout(12.0 if is_fast_model else 25.0, connect=6.0)
    headers = {
        "xi-api-key": api_key,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    payload: Dict[str, Any] = {
        "text": clean_text,
        "model_id": model_id,
        "language_code": iso_lang,
        "voice_settings": _build_voice_settings(model_id),
    }
    try:
        with httpx.Client(timeout=req_timeout) as client:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code == 400 and "language_code" in resp.text:
                logger.info("ElevenLabs %s rejected language_code=%s; retrying without it.", model_id, iso_lang)
                payload.pop("language_code", None)
                resp = client.post(url, headers=headers, json=payload)
            if resp.status_code == 400 and (
                "voice_settings" in resp.text or "use_speaker_boost" in resp.text
            ):
                logger.info("ElevenLabs %s rejected extended voice_settings; retrying minimal settings.", model_id)
                payload["voice_settings"] = {"stability": 0.5, "similarity_boost": 0.75}
                resp = client.post(url, headers=headers, json=payload)
            if resp.status_code >= 400:
                logger.warning("ElevenLabs TTS HTTP %s: %s", resp.status_code, resp.text[:300])
            resp.raise_for_status()
            encoded = base64.b64encode(resp.content).decode("ascii")
            _TTS_AUDIO_CACHE[cache_key] = encoded
            if len(_TTS_AUDIO_CACHE) > _TTS_CACHE_MAX:
                _TTS_AUDIO_CACHE.popitem(last=False)
            return {
                "available": True,
                "provider": f"elevenlabs:{model_id}",
                "audio_base64": encoded,
                "mime_type": "audio/mpeg",
                "cached": False,
                "notice": f"Generated with ElevenLabs ({model_id}).",
            }
    except Exception as exc:
        logger.warning("ElevenLabs TTS failed (%s); falling back to browser TTS.", type(exc).__name__)
        return {
            "available": False,
            "provider": "browser_speech_synthesis",
            "audio_base64": None,
            "mime_type": None,
            "cached": False,
            "notice": "ElevenLabs TTS unavailable right now — falling back to browser speechSynthesis / text.",
        }


def _try_groq_whisper(audio_bytes: bytes, filename: str, content_type: str, iso_lang: str, language: str, settings: Any) -> Dict[str, Any] | None:
    groq_key = (settings.groq_api_key or "").strip()
    if not groq_key or groq_key.lower() in ("your_api_key_here", "placeholder"):
        return None
    try:
        with httpx.Client(timeout=httpx.Timeout(8.0)) as client:
            resp = client.post(
                "https://api.groq.com/openai/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {groq_key}"},
                data={"model": settings.groq_stt_model or "whisper-large-v3-turbo", "language": iso_lang},
                files={"file": (filename or "recording.webm", audio_bytes, content_type or "audio/webm")},
            )
            resp.raise_for_status()
            payload = resp.json()
            transcript = (payload.get("text") or "").strip()
            return {
                "available": True,
                "provider": f"groq:{settings.groq_stt_model}",
                "transcript": transcript,
                "language": language,
                "notice": "Transcribed via fast Groq Whisper Turbo.",
            }
    except Exception as exc:
        logger.warning("Groq Whisper STT failed (%s).", type(exc).__name__)
        return None


def _try_elevenlabs_scribe(audio_bytes: bytes, filename: str, content_type: str, iso_lang: str, language: str, settings: Any) -> Dict[str, Any] | None:
    if not settings.has_elevenlabs_key:
        return None
    try:
        with httpx.Client(timeout=httpx.Timeout(10.0)) as client:
            resp = client.post(
                "https://api.elevenlabs.io/v1/speech-to-text",
                headers={"xi-api-key": settings.elevenlabs_api_key.strip()},
                data={"model_id": "scribe_v1", "language_code": iso_lang},
                files={"file": (filename or "recording.webm", audio_bytes, content_type or "audio/webm")},
            )
            resp.raise_for_status()
            payload = resp.json()
            transcript = (payload.get("text") or "").strip()
            return {
                "available": True,
                "provider": "elevenlabs:scribe_v1",
                "transcript": transcript,
                "language": language,
                "notice": "Transcribed via ElevenLabs Scribe Indic STT.",
            }
    except Exception as exc:
        logger.warning("ElevenLabs Scribe STT failed (%s).", type(exc).__name__)
        return None


def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language: str = "en-IN",
) -> Dict[str, Any]:
    """
    Priority-aligned Cloud STT gateway:
    - Fast path for English & Hindi: tries Groq whisper-large-v3-turbo first (ultra-low latency),
      then falls back to ElevenLabs scribe_v1.
    - Indic path for Telugu: tries ElevenLabs scribe_v1 first (stronger Telugu script recognition),
      then falls back to Groq whisper-large-v3-turbo.
    """
    settings = get_settings()
    iso_lang = _lang_to_iso2(language)

    if iso_lang == "te":
        res = _try_elevenlabs_scribe(audio_bytes, filename, content_type, iso_lang, language, settings)
        if res:
            return res
        res = _try_groq_whisper(audio_bytes, filename, content_type, iso_lang, language, settings)
        if res:
            return res
    else:
        res = _try_groq_whisper(audio_bytes, filename, content_type, iso_lang, language, settings)
        if res:
            return res
        res = _try_elevenlabs_scribe(audio_bytes, filename, content_type, iso_lang, language, settings)
        if res:
            return res

    return {
        "available": False,
        "provider": "browser_web_speech_or_text",
        "transcript": None,
        "language": language,
        "notice": "Cloud STT API key not set — use browser Web Speech API, Wispr Flow, or manual text input.",
    }
