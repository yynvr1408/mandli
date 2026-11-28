from __future__ import annotations

from typing import List

from app.schemas.language import LanguageCapabilityOut, LanguageRegistryResponse

# All 22 Eighth Schedule languages of India + English (23 languages total).
# Only en-IN, hi-IN, and te-IN are validated as active prototype languages;
# all other languages explicitly advertise honest planned/unverified status.
LANGUAGE_REGISTRY: List[LanguageCapabilityOut] = [
    LanguageCapabilityOut(
        name="English",
        native_name="English (India)",
        locale="en-IN",
        script="Latin",
        ui_translation="implemented",
        text_input="implemented",
        speech_recognition_online="browser_web_speech_dependent",
        speech_recognition_offline="unavailable_in_web_prototype",
        text_to_speech="browser_speech_synthesis_dependent",
        intent_extraction="implemented",
        business_terminology="implemented",
        transliteration="implemented",
        evaluation_status="validated_prototype",
        is_prototype_active=True,
        limitations="Online voice depends on browser Web Speech API (best in Chrome/Edge). Manual text and external dictation always available.",
    ),
    LanguageCapabilityOut(
        name="Hindi",
        native_name="हिन्दी",
        locale="hi-IN",
        script="Devanagari",
        ui_translation="implemented",
        text_input="implemented",
        speech_recognition_online="browser_web_speech_dependent",
        speech_recognition_offline="unavailable_in_web_prototype",
        text_to_speech="browser_speech_synthesis_dependent",
        intent_extraction="implemented",
        business_terminology="implemented",
        transliteration="implemented",
        evaluation_status="validated_prototype",
        is_prototype_active=True,
        limitations="Supports Devanagari and Hinglish code-switching. Offline STT is not available in browser prototype.",
    ),
    LanguageCapabilityOut(
        name="Telugu",
        native_name="తెలుగు",
        locale="te-IN",
        script="Telugu",
        ui_translation="implemented",
        text_input="implemented",
        speech_recognition_online="browser_web_speech_dependent",
        speech_recognition_offline="unavailable_in_web_prototype",
        text_to_speech="browser_speech_synthesis_dependent",
        intent_extraction="implemented",
        business_terminology="implemented",
        transliteration="implemented",
        evaluation_status="validated_prototype",
        is_prototype_active=True,
        limitations="Supports Telugu script and Tenglish code-switching. Browser TTS falls back to visible text if te-IN voice is absent on OS.",
    ),
    # Remaining 20 scheduled Indian languages (honestly marked planned / unverified)
    *[
        LanguageCapabilityOut(
            name=name,
            native_name=native,
            locale=locale,
            script=script,
            direction="rtl" if locale in ("ks-IN", "sd-IN", "ur-IN") else "ltr",
            ui_translation="implemented",
            text_input="text_available",
            speech_recognition_online="online_stt_unavailable",
            speech_recognition_offline="offline_stt_unavailable",
            text_to_speech="tts_unverified",
            intent_extraction="planned",
            business_terminology="implemented",
            transliteration="planned",
            evaluation_status="ui_translated_voice_planned",
            is_prototype_active=False,
            limitations="Full 23-language UI & catalog translation implemented; live voice recognition & TTS remain planned/unverified in this prototype.",
        )
        for name, native, locale, script in [
            ("Assamese", "অসমীয়া", "as-IN", "Bengali-Assamese"),
            ("Bengali", "বাংলা", "bn-IN", "Bengali-Assamese"),
            ("Bodo", "बड़ो", "brx-IN", "Devanagari"),
            ("Dogri", "डोगरी", "doi-IN", "Devanagari"),
            ("Gujarati", "ગુજરાતી", "gu-IN", "Gujarati"),
            ("Kannada", "ಕನ್ನಡ", "kn-IN", "Kannada"),
            ("Kashmiri", "کٲشُر", "ks-IN", "Perso-Arabic"),
            ("Konkani", "कोंकणी", "kok-IN", "Devanagari"),
            ("Maithili", "मैथिली", "mai-IN", "Devanagari"),
            ("Malayalam", "മലയാളം", "ml-IN", "Malayalam"),
            ("Manipuri (Meitei)", "ꯃꯩꯇꯩꯂꯣꯟ", "mni-IN", "Meitei Mayek"),
            ("Marathi", "मराठी", "mr-IN", "Devanagari"),
            ("Nepali", "नेपाली", "ne-IN", "Devanagari"),
            ("Odia", "ଓଡ଼ିଆ", "or-IN", "Odia"),
            ("Punjabi", "ਪੰਜਾਬੀ", "pa-IN", "Gurmukhi"),
            ("Sanskrit", "संस्कृतम्", "sa-IN", "Devanagari"),
            ("Santali", "ᱥᱟᱱᱛᱟᱲᱤ", "sat-IN", "Ol Chiki"),
            ("Sindhi", "سنڌي", "sd-IN", "Perso-Arabic"),
            ("Tamil", "தமிழ்", "ta-IN", "Tamil"),
            ("Urdu", "اردو", "ur-IN", "Perso-Arabic"),
        ]
    ],
]


def get_language_registry() -> LanguageRegistryResponse:
    active = [lang.locale for lang in LANGUAGE_REGISTRY if lang.is_prototype_active]
    return LanguageRegistryResponse(
        total_languages=len(LANGUAGE_REGISTRY),
        active_prototype_locales=active,
        languages=LANGUAGE_REGISTRY,
    )
