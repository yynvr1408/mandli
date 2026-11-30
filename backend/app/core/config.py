from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_config_dir() -> str:
    """Resolve the repository config/business_types directory robustly."""
    here = Path(__file__).resolve()
    candidates = [
        here.parents[3] / "config" / "business_types",
        here.parents[2] / "config" / "business_types",
        Path("/app/config/business_types"),
    ]
    for path in candidates:
        if path.exists():
            return str(path)
    return str(candidates[0])


def _is_real_secret(val: str) -> bool:
    clean = (val or "").strip()
    if not clean:
        return False
    placeholders = {"your_api_key_here", "changeme", "placeholder", "none", "null"}
    return clean.lower() not in placeholders


def _resolve_env_files() -> tuple[str, ...] | None:
    """Resolve .env from either current directory, backend/, or repository root."""
    here = Path(__file__).resolve()
    candidates = [here.parents[3] / ".env", here.parents[2] / ".env", Path(".env")]
    found: list[str] = []
    for path in candidates:
        if path.exists():
            resolved = str(path.resolve())
            if resolved not in found:
                found.append(resolved)
    return tuple(found) if found else None


class Settings(BaseSettings):
    """Application settings loaded safely without requiring a .env file."""

    model_config = SettingsConfigDict(
        env_file=_resolve_env_files(),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Mandli Voice Business OS"
    app_version: str = "0.9.5"
    api_prefix: str = "/api/v1"

    database_url: str = Field(default="sqlite:///./data/mandli.db")
    business_config_dir: str = Field(default_factory=_default_config_dir)

    # Legacy generic overrides kept silently for backwards compatibility
    llm_provider: str = Field(default="none")
    llm_api_key: str = Field(default="")
    llm_model: str = Field(default="")

    # Fast Counter AI (Speed-first: Whisper Turbo STT + Qwen 3.8 27B counter extraction)
    groq_api_key: str = Field(default="")
    groq_stt_model: str = Field(default="whisper-large-v3-turbo")
    groq_llm_model: str = Field(default="qwen/qwen3.8-27b")

    # Deep Multilingual AI (23-language translation & backup extraction)
    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-3.5-flash-lite")

    # Unified Single ElevenLabs Key (Fast Flash v2.5 EN/HI + v3 Telugu + Scribe Indic STT)
    elevenlabs_api_key: str = Field(default="")
    elevenlabs_voice_id: str = Field(default="21m00Tcm4TlvDq8ikWAM")
    elevenlabs_voice_id_hi: str = Field(default="")
    elevenlabs_voice_id_te: str = Field(default="")
    elevenlabs_tts_model: str = Field(default="eleven_flash_v2_5")
    elevenlabs_telugu_model: str = Field(default="eleven_v3")

    voice_api_rate_limit_per_min: int = Field(default=30)

    # Demo-only behavior is explicit so deployments can turn off seeded sessions and OTP previews.
    demo_mode: bool = Field(default=True)
    upi_webhook_secret: str = Field(default="")

    auto_seed_demo: bool = Field(default=True)
    cors_origins: str = Field(
        default="http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000"
    )
    cors_origin_regex: str = Field(default=r"^https://.*\.netlify\.app$")

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def database_backend(self) -> str:
        raw = (self.database_url or "").strip().lower()
        if raw.startswith("postgres://") or raw.startswith("postgresql"):
            return "postgresql"
        return "sqlite"

    @property
    def fast_llm_chain(self) -> List[tuple[str, str, str]]:
        """Priority chain for real-time counter commands: Groq first (speed), Gemini backup."""
        chain: List[tuple[str, str, str]] = []
        override_provider = (self.llm_provider or "none").strip().lower()
        if override_provider not in ("", "none", "local", "deterministic") and _is_real_secret(self.llm_api_key):
            chain.append((override_provider, self.llm_api_key.strip(), self.llm_model.strip()))
        if _is_real_secret(self.groq_api_key) and all(p != "groq" for p, _, _ in chain):
            chain.append(("groq", self.groq_api_key.strip(), self.groq_llm_model.strip()))
        if _is_real_secret(self.gemini_api_key) and all(p != "gemini" for p, _, _ in chain):
            chain.append(("gemini", self.gemini_api_key.strip(), self.gemini_model.strip()))
        return chain

    @property
    def translation_llm_chain(self) -> List[tuple[str, str, str]]:
        """Priority chain for 23-language translation: Gemini first (Indic depth), Groq backup."""
        chain: List[tuple[str, str, str]] = []
        if _is_real_secret(self.gemini_api_key):
            chain.append(("gemini", self.gemini_api_key.strip(), self.gemini_model.strip()))
        if _is_real_secret(self.groq_api_key):
            chain.append(("groq", self.groq_api_key.strip(), self.groq_llm_model.strip()))
        override_provider = (self.llm_provider or "none").strip().lower()
        if (
            override_provider not in ("", "none", "local", "deterministic")
            and _is_real_secret(self.llm_api_key)
            and all(p != override_provider for p, _, _ in chain)
        ):
            chain.append((override_provider, self.llm_api_key.strip(), self.llm_model.strip()))
        return chain

    @property
    def resolved_llm_config(self) -> tuple[str, str, str]:
        """Primary provider (fast counter extraction priority) or ('none', '', '')."""
        chain = self.fast_llm_chain
        return chain[0] if chain else ("none", "", "")

    @property
    def has_valid_llm_key(self) -> bool:
        return len(self.fast_llm_chain) > 0

    @property
    def has_elevenlabs_key(self) -> bool:
        return _is_real_secret(self.elevenlabs_api_key)

    @property
    def has_elevenlabs_telugu(self) -> bool:
        model = (self.elevenlabs_telugu_model or "").strip().lower()
        return self.has_elevenlabs_key and model not in ("none", "disabled", "off", "false", "0")

    @property
    def has_cloud_stt_key(self) -> bool:
        return self.has_elevenlabs_key or _is_real_secret(self.groq_api_key)

    @property
    def active_extractor_mode(self) -> str:
        chain = self.fast_llm_chain
        if chain:
            names = "+".join(p for p, _, _ in chain)
            return f"hybrid:{names}+deterministic"
        return "deterministic_rule_parser"

    @property
    def llm_status_message(self) -> str:
        chain = self.fast_llm_chain
        parts = []
        if chain:
            parts.append(f"AI Priority ({' -> '.join(p for p, _, _ in chain)}) + deterministic validation")
        else:
            parts.append("API key not set — running local deterministic multilingual parser")
        if self.has_elevenlabs_key:
            parts.append("ElevenLabs Voice active")
        return " · ".join(parts) + "."


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    settings = Settings()
    if settings.database_url.startswith("sqlite:///"):
        raw_path = settings.database_url.replace("sqlite:///", "", 1)
        if not raw_path.startswith(":") and not raw_path.startswith("/"):
            os.makedirs(os.path.dirname(os.path.abspath(raw_path)), exist_ok=True)
        elif raw_path.startswith("/") and not raw_path.startswith("//"):
            parent = os.path.dirname(raw_path)
            if parent:
                os.makedirs(parent, exist_ok=True)
    return settings
