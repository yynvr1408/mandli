from __future__ import annotations

import base64
import logging
from typing import Any, Dict

import httpx

from app.core.config import get_settings

logger = logging.getLogger("mandli.voice_gateway")


def _lang_to_iso2(locale: str) -> str:
    prefix = (locale or "en-IN").split("-")[0].lower()
    if prefix in ("en", "hi", "te"):
        return prefix
    return "en"


def synthesize_speech(text: str, language: str = "en-IN") -> Dict[str, Any]:
    """
    Optional ElevenLabs TTS gateway.
    - Uses ElevenLabs Flash v2.5 / Multilingual v2 for Hindi and English when ELEVENLABS_API_KEY is set.
    - For Telugu, uses ELEVENLABS_TELUGU_MODEL (e.g. eleven_v3) only if explicitly configured,
      otherwise honestly signals browser/text fallback instead of mangling Telugu script.
    - Never fails if API keys are missing.
    """
    settings = get_settings()
    if not settings.has_elevenlabs_key:
        return {
            "available": False,
            "provider": "browser_speech_synthesis",
            "audio_base64": None,
            "mime_type": None,
            "notice": "ElevenLabs API key not set — falling back to browser speechSynthesis / text.",
        }

    is_telugu = (language or "").lower().startswith("te")
    model_id = settings.elevenlabs_tts_model.strip() or "eleven_flash_v2_5"
    if is_telugu:
        if settings.elevenlabs_telugu_model.strip():
            model_id = settings.elevenlabs_telugu_model.strip()
        else:
            return {
                "available": False,
                "provider": "browser_speech_synthesis",
                "audio_base64": None,
                "mime_type": None,
                "notice": "ElevenLabs Flash v2.5 supports Hindi & English; using browser/text fallback for Telugu (set ELEVENLABS_TELUGU_MODEL=eleven_v3 to enable cloud Telugu TTS).",
            }

    voice_id = settings.elevenlabs_voice_id.strip() or "21m00Tcm4TlvDq8ikWAM"
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    try:
        with httpx.Client(timeout=httpx.Timeout(12.0)) as client:
            resp = client.post(
                url,
                headers={
                    "xi-api-key": settings.elevenlabs_api_key.strip(),
                    "Content-Type": "application/json",
                    "Accept": "audio/mpeg",
                },
                json={
                    "text": text[:600],
                    "model_id": model_id,
                    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
                },
            )
            resp.raise_for_status()
            encoded = base64.b64encode(resp.content).decode("ascii")
            return {
                "available": True,
                "provider": f"elevenlabs:{model_id}",
                "audio_base64": encoded,
                "mime_type": "audio/mpeg",
                "notice": f"Generated with ElevenLabs ({model_id}).",
            }
    except Exception as exc:
        logger.warning("ElevenLabs TTS failed (%s); falling back to browser TTS.", type(exc).__name__)
        return {
            "available": False,
            "provider": "browser_speech_synthesis",
            "audio_base64": None,
            "mime_type": None,
            "notice": "ElevenLabs TTS unavailable right now — falling back to browser speechSynthesis / text.",
        }


def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language: str = "en-IN",
) -> Dict[str, Any]:
    """
    Optional Cloud STT gateway (ElevenLabs Scribe -> Groq Whisper -> Honest Browser Fallback).
    Supports Hindi, Telugu, and English when a valid key is configured.
    """
    settings = get_settings()
    iso_lang = _lang_to_iso2(language)

    if settings.has_elevenlabs_key:
        try:
            with httpx.Client(timeout=httpx.Timeout(15.0)) as client:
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
                    "notice": "Transcribed via ElevenLabs Scribe.",
                }
        except Exception as exc:
            logger.warning("ElevenLabs Scribe STT failed (%s).", type(exc).__name__)

    groq_key = settings.groq_api_key.strip()
    if groq_key and groq_key.lower() not in ("your_api_key_here", "placeholder"):
        try:
            with httpx.Client(timeout=httpx.Timeout(15.0)) as client:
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
                    "notice": "Transcribed via Groq Whisper.",
                }
        except Exception as exc:
            logger.warning("Groq Whisper STT failed (%s).", type(exc).__name__)

    return {
        "available": False,
        "provider": "browser_web_speech_or_text",
        "transcript": None,
        "language": language,
        "notice": "Cloud STT API key not set — use browser Web Speech API, Wispr Flow, or manual text input.",
    }
