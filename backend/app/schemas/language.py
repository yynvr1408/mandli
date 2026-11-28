from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel


class LanguageCapabilityOut(BaseModel):
    name: str
    native_name: str
    locale: str
    script: str
    direction: str = "ltr"
    ui_translation: str
    text_input: str
    speech_recognition_online: str
    speech_recognition_offline: str
    text_to_speech: str
    intent_extraction: str
    business_terminology: str
    transliteration: str
    evaluation_status: str
    is_prototype_active: bool = False
    limitations: Optional[str] = None


class LanguageRegistryResponse(BaseModel):
    total_languages: int
    active_prototype_locales: List[str]
    languages: List[LanguageCapabilityOut]
