from __future__ import annotations

from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.business_config import BusinessConfigError, BusinessConfigLoader
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import DEFAULT_OWNER_ID, DEFAULT_SHOP_ID, assert_shop_exists
from app.models.entities import Shop
from app.services.seed_service import seed_demo_data

router = APIRouter(tags=["auth-and-shops"])


class SwitchBusinessTypeRequest(BaseModel):
    business_type: str
    default_language: str | None = None


@router.get("/health")
def health_check():
    settings = get_settings()
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "llm_configured": settings.has_valid_llm_key,
        "extractor_mode": settings.active_extractor_mode,
        "llm_notice": settings.llm_status_message,
    }


@router.get("/auth/session")
def get_demo_session(db: Session = Depends(get_db)):
    """Return active prototype demo shop session (no login gate blocks first-run demo)."""
    shop = db.get(Shop, DEFAULT_SHOP_ID)
    return {
        "authenticated": True,
        "mode": "prototype_demo_session",
        "user_id": DEFAULT_OWNER_ID,
        "role": "Owner",
        "shop_id": shop.id if shop else DEFAULT_SHOP_ID,
        "shop_name": shop.name if shop else "Demo Kirana Store",
    }


@router.get("/shops")
def list_shops(db: Session = Depends(get_db)):
    shops = list(db.scalars(select(Shop).order_by(Shop.created_at.asc())))
    loader = BusinessConfigLoader()
    configs = {c.business_type: c.model_dump() for c in loader.list_business_types()}
    return {
        "shops": [
            {
                "id": s.id,
                "name": s.name,
                "business_type": s.business_type,
                "default_language": s.default_language,
                "currency": s.currency,
                "config": configs.get(s.business_type),
            }
            for s in shops
        ],
        "available_business_types": list(configs.values()),
    }


@router.get("/shops/{shop_id}/config")
def get_shop_config(shop_id: str, db: Session = Depends(get_db)):
    shop = assert_shop_exists(db, shop_id)
    try:
        cfg = BusinessConfigLoader().load(shop.business_type)
    except BusinessConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_BUSINESS_CONFIG", "message": str(exc)},
        ) from exc
    return {
        "shop_id": shop.id,
        "shop_name": shop.name,
        "business_type": shop.business_type,
        "default_language": shop.default_language,
        "config": cfg.model_dump(),
    }


@router.patch("/shops/{shop_id}/config")
def update_shop_config(shop_id: str, req: SwitchBusinessTypeRequest, db: Session = Depends(get_db)):
    shop = assert_shop_exists(db, shop_id)
    try:
        cfg = BusinessConfigLoader().load(req.business_type)
    except BusinessConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_BUSINESS_CONFIG", "message": str(exc)},
        ) from exc
    shop.business_type = cfg.business_type
    if req.default_language:
        shop.default_language = req.default_language
    db.commit()
    return {
        "shop_id": shop.id,
        "business_type": shop.business_type,
        "default_language": shop.default_language,
        "config": cfg.model_dump(),
    }


@router.post("/shops/reset-demo")
def reset_demo(db: Session = Depends(get_db)) -> Dict[str, str]:
    """Safely restore the initial 30-day simulated demo dataset."""
    seed_demo_data(db, reset=True)
    return {"status": "reset_complete", "shop_id": DEFAULT_SHOP_ID}
