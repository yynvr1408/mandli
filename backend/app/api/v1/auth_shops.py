from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from datetime import timedelta
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.business_config import BusinessConfigError, BusinessConfigLoader
from app.core.config import get_settings
from app.core.database import engine, get_db
from app.core.rate_limit import enforce_voice_rate_limit
from app.core.security import DEFAULT_OWNER_ID, DEFAULT_SHOP_ID, assert_shop_exists
from app.models.entities import OtpChallenge, Shop, ShopAuthSession, utc_now
from app.repositories.ledger_repo import ensure_utc
from app.services.seed_service import seed_demo_data

router = APIRouter(tags=["auth-and-shops"])


class SwitchBusinessTypeRequest(BaseModel):
    business_type: str
    default_language: str | None = None


class OtpRequestPayload(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    phone: str = Field(min_length=10, max_length=16)


class OtpVerifyPayload(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    challenge_id: str
    otp_code: str = Field(min_length=6, max_length=6)


def _normalize_indian_phone(raw_phone: str) -> str:
    digits = re.sub(r"\D", "", raw_phone or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not re.match(r"^[6-9]\d{9}$", digits):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_PHONE", "message": "Enter a valid 10-digit Indian mobile number."},
        )
    return f"+91{digits}"


def _hash_otp(salt: str, otp_code: str) -> str:
    return hmac.new(salt.encode("utf-8"), otp_code.encode("utf-8"), hashlib.sha256).hexdigest()


@router.post("/auth/request-otp")
def request_phone_otp(req: OtpRequestPayload, request: Request, db: Session = Depends(get_db)):
    """Create a rate-limited, salted-HMAC hashed 6-digit OTP challenge for Phone + OTP shop login."""
    assert_shop_exists(db, req.shop_id)
    enforce_voice_rate_limit(request, 10)
    phone_e164 = _normalize_indian_phone(req.phone)
    settings = get_settings()
    if not settings.demo_mode:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "OTP_DELIVERY_NOT_CONFIGURED",
                "message": "Phone verification cannot be started until an SMS provider is configured.",
            },
        )

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    salt = secrets.token_hex(16)
    challenge = OtpChallenge(
        shop_id=req.shop_id,
        phone_e164=phone_e164,
        otp_salt=salt,
        otp_hash=_hash_otp(salt, otp_code),
        expires_at=utc_now() + timedelta(minutes=5),
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)
    response = {
        "challenge_id": challenge.id,
        "phone_e164": phone_e164,
        "expires_in_seconds": 300,
    }
    if settings.demo_mode:
        response["demo_otp_preview"] = otp_code
    return response


@router.post("/auth/verify-otp")
def verify_phone_otp(req: OtpVerifyPayload, request: Request, db: Session = Depends(get_db)):
    """Verify 6-digit OTP with max-attempt lockout and issue an opaque hashed shopkeeper session token."""
    assert_shop_exists(db, req.shop_id)
    enforce_voice_rate_limit(request, 20)
    challenge = db.get(OtpChallenge, req.challenge_id)
    if challenge is None or challenge.shop_id != req.shop_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "OTP_CHALLENGE_NOT_FOUND", "message": "Verification request expired or not found."},
        )
    if challenge.verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "OTP_ALREADY_USED", "message": "This OTP has already been verified."},
        )
    if ensure_utc(challenge.expires_at) < utc_now():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "OTP_EXPIRED", "message": "OTP expired. Please request a new code."},
        )
    if challenge.attempts >= challenge.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "OTP_ATTEMPTS_EXCEEDED", "message": "Too many wrong attempts. Request a new OTP."},
        )

    expected = _hash_otp(challenge.otp_salt, req.otp_code.strip())
    if not hmac.compare_digest(expected, challenge.otp_hash):
        challenge.attempts += 1
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "INVALID_OTP",
                "message": f"Incorrect OTP. {max(0, challenge.max_attempts - challenge.attempts)} attempts left.",
            },
        )

    challenge.verified = True
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    auth_sess = ShopAuthSession(
        shop_id=req.shop_id,
        phone_e164=challenge.phone_e164,
        token_hash=token_hash,
        expires_at=utc_now() + timedelta(days=30),
    )
    db.add(auth_sess)
    db.commit()
    return {
        "authenticated": True,
        "shop_id": req.shop_id,
        "phone_e164": challenge.phone_e164,
        "session_token": raw_token,
        "token_storage": "keystore_or_keychain",
    }


@router.get("/health")
def health_check():
    settings = get_settings()
    db_ok = False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "app": settings.app_name,
        "version": settings.app_version,
        "database": engine.dialect.name,
        "database_connected": db_ok,
        "llm_configured": settings.has_valid_llm_key,
        "extractor_mode": settings.active_extractor_mode,
        "llm_notice": settings.llm_status_message,
    }


@router.get("/auth/session")
def get_demo_session(db: Session = Depends(get_db)):
    """Return active prototype demo shop session (no login gate blocks first-run demo)."""
    if not get_settings().demo_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "DEMO_SESSION_DISABLED", "message": "Demo sessions are disabled."},
        )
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
def list_shops(shop_id: str | None = Query(default=None), db: Session = Depends(get_db)):
    if shop_id:
        shops = [assert_shop_exists(db, shop_id)]
    else:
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
def reset_demo(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)) -> Dict[str, str]:
    """Safely restore the initial 30-day simulated demo dataset for the caller workspace."""
    if not get_settings().demo_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "DEMO_RESET_DISABLED", "message": "Demo reset is disabled."},
        )
    assert_shop_exists(db, shop_id)
    seed_demo_data(db, shop_id=shop_id, reset=True)
    return {"status": "reset_complete", "shop_id": shop_id}
