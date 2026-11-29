from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import enforce_voice_rate_limit
from app.core.security import DEFAULT_SHOP_ID
from app.schemas.language import LanguageRegistryResponse
from app.schemas.voice import VoiceConfirmRequest, VoiceInterpretRequest, VoicePipelineResponse
from app.services import dialect_service, translation_service, voice_gateway
from app.voice import pipeline
from app.voice.languages import get_language_registry

router = APIRouter(tags=["voice-ai-languages"])


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    language: str = "en-IN"


class DialectAliasRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    alias_phrase: str = Field(min_length=2, max_length=160)
    target_type: str = "item"
    canonical_value: str = Field(min_length=1, max_length=160)


class TranslateRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=40)
    target_locale: str = "en-IN"


@router.post("/voice/interpret", response_model=VoicePipelineResponse)
def interpret_voice(req: VoiceInterpretRequest, db: Session = Depends(get_db)):
    return pipeline.interpret_utterance(db, req)


@router.post("/voice/confirm", response_model=VoicePipelineResponse)
def confirm_voice(req: VoiceConfirmRequest, db: Session = Depends(get_db)):
    return pipeline.confirm_pending_command(db, req)


@router.post("/voice/tts")
def text_to_speech(req: TtsRequest, request: Request):
    settings = get_settings()
    enforce_voice_rate_limit(request, settings.voice_api_rate_limit_per_min)
    return voice_gateway.synthesize_speech(req.text, req.language)


@router.post("/voice/transcribe")
async def transcribe_audio(
    request: Request,
    file: UploadFile = File(...),
    language: str = Form(default="en-IN"),
):
    settings = get_settings()
    enforce_voice_rate_limit(request, settings.voice_api_rate_limit_per_min)
    audio_bytes = await file.read()
    if len(audio_bytes) > 10 * 1024 * 1024:
        return {
            "available": False,
            "provider": "rejected_too_large",
            "transcript": None,
            "notice": "Audio clip exceeded 10 MB limit.",
        }
    return voice_gateway.transcribe_audio_bytes(
        audio_bytes=audio_bytes,
        filename=file.filename or "recording.webm",
        content_type=file.content_type or "audio/webm",
        language=language,
    )


@router.get("/voice/capabilities")
def get_voice_capabilities():
    settings = get_settings()
    return {
        "server_offline_stt_available": False,
        "cloud_stt_available": settings.has_cloud_stt_key,
        "elevenlabs_tts_available": settings.has_elevenlabs_key,
        "elevenlabs_telugu_tts_available": settings.has_elevenlabs_telugu,
        "browser_web_speech_note": "Online speech recognition uses ElevenLabs Scribe / Groq Whisper when configured, or browser Web Speech API otherwise.",
        "offline_disclosure": (
            "Offline speech recognition is not available on this device. "
            "You can still enter your instruction manually or use an installed offline dictation service."
        ),
        "external_dictation_supported": ["Wispr Flow", "Android Keyboard Dictation", "iOS Keyboard Dictation"],
        "future_on_device_interfaces": ["whisper.cpp", "Vosk", "sherpa-onnx"],
        "active_voice_languages": ["en-IN", "hi-IN", "te-IN"],
    }


@router.get("/voice/samples")
def get_voice_demo_samples():
    """Representative sample commands across English, Hindi, Telugu, and code-switching."""
    return {
        "samples": [
            {"language": "en-IN", "label": "Credit Sale (EN)", "utterance": "Ramesh took 850 rupees of groceries on credit."},
            {"language": "en-IN", "label": "Purchase (EN)", "utterance": "Add 3 bags of rice at 900 each."},
            {"language": "en-IN", "label": "Correction (EN)", "utterance": "Actually it was four bags."},
            {"language": "en-IN", "label": "Sale (EN)", "utterance": "Sold 5 kilograms of rice for 300 rupees."},
            {"language": "en-IN", "label": "Repayment (EN)", "utterance": "Ramesh paid 500 rupees."},
            {"language": "en-IN", "label": "Expense (EN)", "utterance": "I spent 250 rupees on transportation."},
            {"language": "hi-IN", "label": "Credit Sale (HI)", "utterance": "रमेश ने 850 रुपये का सामान उधार लिया।"},
            {"language": "te-IN", "label": "Credit Sale (TE)", "utterance": "రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను."},
            {"language": "en-IN", "label": "Last Sale Query", "utterance": "What is the last transaction sale that we did?"},
            {"language": "en-IN", "label": "Top Debtors Query", "utterance": "Who owes me the most?"},
            {"language": "en-IN", "label": "Low Stock Query", "utterance": "What is low on stock?"},
            {"language": "en-IN", "label": "Today's Sales Query", "utterance": "How much did I sell today?"},
            {"language": "en-IN", "label": "Teach Dialect", "utterance": "Remember sanna biyyam means Sona Masoori Rice."},
            {"language": "en-IN", "label": "Clarification Demo", "utterance": "Ramesh bought groceries on credit."},
        ]
    }


@router.get("/dialect-aliases")
def list_dialect_aliases(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    rows = dialect_service.list_aliases(db, shop_id)
    return [
        {
            "id": r.id,
            "shop_id": r.shop_id,
            "alias_phrase": r.alias_phrase,
            "target_type": r.target_type,
            "canonical_value": r.canonical_value,
            "usage_count": r.usage_count,
            "source": r.source,
            "updated_at": r.updated_at,
        }
        for r in rows
    ]


@router.post("/dialect-aliases")
def add_dialect_alias(req: DialectAliasRequest, db: Session = Depends(get_db)):
    row = dialect_service.learn_alias(
        db,
        shop_id=req.shop_id,
        alias_phrase=req.alias_phrase,
        target_type=req.target_type,
        canonical_value=req.canonical_value,
        source="manual_teach",
    )
    return {
        "id": row.id,
        "shop_id": row.shop_id,
        "alias_phrase": row.alias_phrase,
        "target_type": row.target_type,
        "canonical_value": row.canonical_value,
        "usage_count": row.usage_count,
        "source": row.source,
    }


@router.delete("/dialect-aliases/{alias_id}")
def remove_dialect_alias(
    alias_id: str,
    shop_id: str = Query(default=DEFAULT_SHOP_ID),
    db: Session = Depends(get_db),
):
    dialect_service.delete_alias(db, shop_id, alias_id)
    return {"status": "deleted", "id": alias_id}


@router.get("/ai/status")
def get_ai_status():
    settings = get_settings()
    provider, _, _ = settings.resolved_llm_config
    fast_providers = [p for p, _, _ in settings.fast_llm_chain]
    trans_providers = [p for p, _, _ in settings.translation_llm_chain]
    return {
        "llm_provider": provider,
        "llm_configured": settings.has_valid_llm_key,
        "elevenlabs_configured": settings.has_elevenlabs_key,
        "cloud_stt_configured": settings.has_cloud_stt_key,
        "active_extractor": settings.active_extractor_mode,
        "fast_counter_priority": fast_providers,
        "translation_priority": trans_providers,
        "notice": settings.llm_status_message,
        "deterministic_financial_guard": True,
    }


@router.post("/i18n/translate")
def translate_texts(req: TranslateRequest, request: Request):
    settings = get_settings()
    enforce_voice_rate_limit(request, settings.voice_api_rate_limit_per_min)
    return translation_service.translate_dynamic_texts(req.texts, req.target_locale)


@router.get("/languages", response_model=LanguageRegistryResponse)
def list_languages():
    return get_language_registry()
