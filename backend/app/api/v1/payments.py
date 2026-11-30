from __future__ import annotations

import hashlib
import hmac
import json
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import DEFAULT_SHOP_ID
from app.services import payment_service

router = APIRouter(tags=["upi-payments-soundbox"])


class PaymentAccountUpdateRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    provider: str = "All UPI Apps"
    bank_name: str = ""
    account_masked: str = ""
    upi_id: str = "srilakshmi.kirana@ybl"
    soundbox_enabled: bool = True
    soundbox_language: str = "en-IN"


class UpiWebhookRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    provider: str = "PhonePe"
    payer_name: str = Field(min_length=1, max_length=160)
    payer_vpa: Optional[str] = None
    amount_paise: int = Field(gt=0)
    utr_reference: Optional[str] = None
    language: Optional[str] = None
    is_simulated: bool = False


class ApplyPaymentRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    apply_as: str = Field(pattern="^(sale|repayment|dismiss)$")
    customer_id: Optional[str] = None


@router.get("/payments/overview")
def get_payments_overview(
    shop_id: str = Query(default=DEFAULT_SHOP_ID),
    language: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return payment_service.list_payment_overview(db, shop_id, language_override=language)


@router.put("/payments/account")
def update_payment_account(req: PaymentAccountUpdateRequest, db: Session = Depends(get_db)):
    acct = payment_service.update_payment_account(
        db,
        req.shop_id,
        provider=req.provider,
        bank_name=req.bank_name,
        account_masked=req.account_masked,
        upi_id=req.upi_id,
        soundbox_enabled=req.soundbox_enabled,
        soundbox_language=req.soundbox_language,
    )
    return {
        "id": acct.id,
        "shop_id": acct.shop_id,
        "provider": acct.provider,
        "bank_name": acct.bank_name,
        "account_masked": acct.account_masked,
        "upi_id": acct.upi_id,
        "soundbox_enabled": acct.soundbox_enabled,
        "soundbox_language": acct.soundbox_language,
        "is_simulated": acct.is_simulated,
    }


@router.post("/payments/upi-webhook")
def receive_upi_webhook(
    req: UpiWebhookRequest,
    db: Session = Depends(get_db),
    signature: Optional[str] = Header(default=None, alias="X-Mandli-Signature"),
):
    if not req.is_simulated:
        secret = get_settings().upi_webhook_secret.strip()
        if not secret:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={"code": "UPI_WEBHOOK_NOT_CONFIGURED", "message": "Verified live UPI webhooks are not configured."},
            )
        if not signature:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "UPI_SIGNATURE_REQUIRED", "message": "A valid webhook signature is required."},
            )
        canonical_body = json.dumps(
            req.model_dump(mode="json"), sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
        expected = hmac.new(secret.encode("utf-8"), canonical_body, hashlib.sha256).hexdigest()
        supplied = signature.removeprefix("sha256=").strip().lower()
        if not hmac.compare_digest(expected, supplied):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "UPI_SIGNATURE_INVALID", "message": "Webhook signature validation failed."},
            )
    return payment_service.receive_upi_webhook(
        db,
        shop_id=req.shop_id,
        provider=req.provider,
        payer_name=req.payer_name,
        payer_vpa=req.payer_vpa,
        amount_paise=req.amount_paise,
        utr_reference=req.utr_reference,
        language_override=req.language,
        is_simulated=req.is_simulated,
    )


@router.post("/payments/{event_id}/apply")
def apply_payment(event_id: str, req: ApplyPaymentRequest, db: Session = Depends(get_db)):
    return payment_service.apply_payment_event(
        db,
        shop_id=req.shop_id,
        event_id=event_id,
        apply_as=req.apply_as,
        customer_id=req.customer_id,
    )
