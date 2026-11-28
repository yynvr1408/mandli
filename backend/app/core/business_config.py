from __future__ import annotations

from pathlib import Path
from typing import Dict, List

import yaml
from pydantic import BaseModel, Field, ValidationError

from app.core.config import get_settings


class BusinessTerminology(BaseModel):
    credit_label: str = "Udhaar / Credit"
    customer_label: str = "Customer"
    inventory_label: str = "Shop Stock"
    pending_orders_supported: bool = False


class BusinessConfig(BaseModel):
    """Validated schema for YAML business type configurations."""

    business_type: str
    display_name: str
    default_language: str = "en-IN"
    credit_supported: bool = True
    inventory_behavior: str = "movement_based"
    supported_transactions: List[str] = Field(min_length=1)
    supported_workflows: List[str] = Field(default_factory=list)
    units: List[str] = Field(min_length=1)
    unit_aliases: Dict[str, str] = Field(default_factory=dict)
    product_categories: List[str] = Field(default_factory=list)
    item_aliases: Dict[str, str] = Field(default_factory=dict)
    required_fields: Dict[str, List[str]] = Field(default_factory=dict)
    service_types: List[str] = Field(default_factory=list)
    terminology: BusinessTerminology = Field(default_factory=BusinessTerminology)


class BusinessConfigError(ValueError):
    """Raised when a business YAML configuration is missing or invalid."""


class BusinessConfigLoader:
    """Loads and validates domain configurations from YAML files."""

    def __init__(self, config_dir: str | Path | None = None) -> None:
        self.config_dir = Path(config_dir or get_settings().business_config_dir)

    def list_business_types(self) -> List[BusinessConfig]:
        if not self.config_dir.exists():
            raise BusinessConfigError(f"Business config directory not found: {self.config_dir}")
        configs: List[BusinessConfig] = []
        for path in sorted(self.config_dir.glob("*.yaml")):
            configs.append(self.load_from_path(path))
        return configs

    def load(self, business_type: str) -> BusinessConfig:
        safe_name = business_type.strip().lower()
        if not safe_name.replace("_", "").replace("-", "").isalnum():
            raise BusinessConfigError(f"Invalid business_type identifier: {business_type!r}")
        path = self.config_dir / f"{safe_name}.yaml"
        if not path.exists():
            raise BusinessConfigError(f"Business configuration not found for type '{business_type}'")
        return self.load_from_path(path)

    @staticmethod
    def load_from_path(path: Path) -> BusinessConfig:
        try:
            raw = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            raise BusinessConfigError(f"Invalid YAML in {path.name}: {exc}") from exc
        if not isinstance(raw, dict):
            raise BusinessConfigError(f"Configuration file {path.name} must contain a mapping object")
        try:
            return BusinessConfig.model_validate(raw)
        except ValidationError as exc:
            raise BusinessConfigError(f"Invalid business config in {path.name}: {exc}") from exc
