from __future__ import annotations

import re
import threading
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.entities import Shop

DEFAULT_SHOP_ID = "demo-kirana-001"
DEFAULT_OWNER_ID = "owner-demo-001"
SANDBOX_SHOP_RE = re.compile(r"^sandbox-[a-z0-9]{6,24}$")
_SANDBOX_SEED_LOCK = threading.Lock()


def sanitize_utterance(text: str, max_length: int = 500) -> str:
    """Trim and normalize user utterance while preserving Unicode Indian scripts."""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text or "")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length]
    return cleaned


def assert_shop_exists(db: Session, shop_id: str) -> Shop:
    """Enforce tenant existence; lazily provision isolated per-session sandbox clones when requested."""
    shop = db.get(Shop, shop_id)
    if shop is None and SANDBOX_SHOP_RE.match(shop_id or ""):
        with _SANDBOX_SEED_LOCK:
            db.expire_all()
            shop = db.get(Shop, shop_id)
            if shop is None:
                from app.services.seed_service import seed_demo_data

                shop = seed_demo_data(db, shop_id=shop_id, reset=False)
    if shop is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "SHOP_NOT_FOUND", "message": f"Shop '{shop_id}' was not found."},
        )
    return shop


def assert_shop_ownership(entity_shop_id: str, expected_shop_id: str) -> None:
    """Enforce strict shop-level tenant isolation on fetched resources."""
    if entity_shop_id != expected_shop_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "TENANT_ISOLATION_VIOLATION", "message": "Access denied for this shop resource."},
        )
