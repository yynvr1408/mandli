from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import assert_shop_exists, assert_shop_ownership
from app.models.entities import IncomingPaymentEvent, PaymentAccount, utc_now
from app.repositories import ledger_repo
from app.schemas.ledger import CommitTransactionRequest
from app.services import ledger_service
from app.services.query_service import format_inr


def get_or_create_payment_account(db: Session, shop_id: str) -> PaymentAccount:
    assert_shop_exists(db, shop_id)
    acct = db.scalar(select(PaymentAccount).where(PaymentAccount.shop_id == shop_id))
    if acct is None:
        acct = PaymentAccount(shop_id=shop_id, is_simulated=True)
        db.add(acct)
        db.commit()
        db.refresh(acct)
    return acct


def update_payment_account(
    db: Session,
    shop_id: str,
    *,
    provider: str,
    bank_name: str,
    account_masked: str,
    upi_id: str,
    soundbox_enabled: bool,
    soundbox_language: str,
) -> PaymentAccount:
    acct = get_or_create_payment_account(db, shop_id)
    acct.provider = provider.strip()
    acct.bank_name = bank_name.strip()
    acct.account_masked = account_masked.strip()
    acct.upi_id = upi_id.strip()
    acct.soundbox_enabled = soundbox_enabled
    acct.soundbox_language = soundbox_language
    acct.updated_at = utc_now()
    db.commit()
    db.refresh(acct)
    return acct


def build_soundbox_announcement(
    *,
    amount_paise: int,
    payer_name: str,
    provider: str,
    language: str,
    outstanding_paise: Optional[int] = None,
) -> str:
    amt = format_inr(amount_paise)
    if language.startswith("hi"):
        base = f"{provider} पर {payer_name} से {amt} प्राप्त हुए।"
        if outstanding_paise and outstanding_paise > 0:
            base += f" इनका {format_inr(outstanding_paise)} उधार बाकी है, खाते में जोड़ें?"
        return base
    if language.startswith("te"):
        base = f"{provider} ద్వారా {payer_name} నుండి {amt} అందాయి."
        if outstanding_paise and outstanding_paise > 0:
            base += f" వీరి వద్ద {format_inr(outstanding_paise)} బాకీ ఉంది, ఖాతాలో జమ చేయాలా?"
        return base
    base = f"Received {amt} from {payer_name} on {provider}."
    if outstanding_paise and outstanding_paise > 0:
        base += f" They owe {format_inr(outstanding_paise)} on Udhaar—apply to their balance?"
    return base


def receive_upi_webhook(
    db: Session,
    *,
    shop_id: str,
    provider: str,
    payer_name: str,
    payer_vpa: Optional[str],
    amount_paise: int,
    utr_reference: Optional[str] = None,
    language_override: Optional[str] = None,
    is_simulated: bool = True,
) -> Dict[str, Any]:
    """Process an incoming UPI credit webhook and generate a Smart Soundbox announcement."""
    if not is_simulated and not (utr_reference or "").strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "UTR_REQUIRED", "message": "A provider UTR is required for a verified live payment."},
        )
    acct = get_or_create_payment_account(db, shop_id)
    active_lang = (language_override or acct.soundbox_language or "en-IN").strip()
    utr = (utr_reference or "").strip() or f"UTR-{uuid.uuid4().hex[:10].upper()}"

    existing = db.scalar(
        select(IncomingPaymentEvent).where(
            IncomingPaymentEvent.shop_id == shop_id,
            IncomingPaymentEvent.utr_reference == utr,
        )
    )
    if existing is not None:
        return {
            "event": _serialize_event(existing, db, active_lang),
            "idempotent_replay": True,
        }

    matched_cust = ledger_repo.find_customer_by_name(db, shop_id, payer_name)
    ev = IncomingPaymentEvent(
        shop_id=shop_id,
        utr_reference=utr,
        provider=provider.strip() or acct.provider,
        payer_name=payer_name.strip(),
        payer_vpa=(payer_vpa or "").strip() or None,
        amount_paise=amount_paise,
        matched_customer_id=matched_cust.id if matched_cust else None,
        status="pending_review",
        is_simulated=is_simulated,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return {
        "event": _serialize_event(ev, db, active_lang),
        "idempotent_replay": False,
    }


def apply_payment_event(
    db: Session,
    *,
    shop_id: str,
    event_id: str,
    apply_as: str,
    customer_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Commit an incoming UPI payment to the ledger as a UPI Sale or Udhaar Repayment."""
    assert_shop_exists(db, shop_id)
    ev = db.get(IncomingPaymentEvent, event_id)
    if ev is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PAYMENT_EVENT_NOT_FOUND", "message": "Payment event not found."},
        )
    assert_shop_ownership(ev.shop_id, shop_id)

    if apply_as == "dismiss":
        ev.status = "dismissed"
        db.commit()
        acct = get_or_create_payment_account(db, shop_id)
        return {"event": _serialize_event(ev, db, acct.soundbox_language), "transaction": None}

    if ev.status in ("recorded_sale", "recorded_repayment") and ev.linked_transaction_id:
        acct = get_or_create_payment_account(db, shop_id)
        tx = ledger_repo.get_transaction_detail(db, ev.linked_transaction_id)
        return {
            "event": _serialize_event(ev, db, acct.soundbox_language),
            "transaction": ledger_service.serialize_transaction(tx, db).model_dump(mode="json") if tx else None,
        }

    tx_type = "repayment" if apply_as == "repayment" else "sale"
    target_cust_id = customer_id or ev.matched_customer_id

    commit_res = ledger_service.commit_transaction(
        db,
        CommitTransactionRequest(
            operation_id=f"upi-{ev.utr_reference}",
            shop_id=shop_id,
            type=tx_type,
            customer_id=target_cust_id if tx_type == "repayment" else None,
            customer_name=ev.payer_name if (tx_type == "repayment" and not target_cust_id) else None,
            total_amount_paise=ev.amount_paise,
            payment_method="upi",
            raw_utterance=f"UPI payment via {ev.provider} from {ev.payer_name} (UTR: {ev.utr_reference})",
            language="en-IN",
            source_mode="upi_soundbox",
            notes=f"{ev.provider} UTR {ev.utr_reference}",
        ),
        is_simulated=ev.is_simulated,
    )

    ev.status = "recorded_repayment" if tx_type == "repayment" else "recorded_sale"
    ev.linked_transaction_id = commit_res["transaction"]["id"]
    if target_cust_id:
        ev.matched_customer_id = target_cust_id
    db.commit()
    db.refresh(ev)

    acct = get_or_create_payment_account(db, shop_id)
    return {
        "event": _serialize_event(ev, db, acct.soundbox_language),
        "transaction": commit_res["transaction"],
    }


def list_payment_overview(
    db: Session,
    shop_id: str,
    *,
    language_override: Optional[str] = None,
) -> Dict[str, Any]:
    acct = get_or_create_payment_account(db, shop_id)
    active_lang = (language_override or acct.soundbox_language or "en-IN").strip()
    events = list(
        db.scalars(
            select(IncomingPaymentEvent)
            .where(IncomingPaymentEvent.shop_id == shop_id)
            .order_by(IncomingPaymentEvent.received_at.desc())
            .limit(30)
        )
    )
    return {
        "account": {
            "id": acct.id,
            "shop_id": acct.shop_id,
            "provider": acct.provider,
            "bank_name": acct.bank_name,
            "account_masked": acct.account_masked,
            "upi_id": acct.upi_id,
            "soundbox_enabled": acct.soundbox_enabled,
            "soundbox_language": acct.soundbox_language,
            "is_simulated": acct.is_simulated,
        },
        "events": [_serialize_event(ev, db, active_lang) for ev in events],
    }


def _serialize_event(ev: IncomingPaymentEvent, db: Session, soundbox_lang: str) -> Dict[str, Any]:
    balances = {b.id: b for b in ledger_service.get_customer_balances(db, ev.shop_id)}
    cust = balances.get(ev.matched_customer_id) if ev.matched_customer_id else None
    outstanding = max(0, cust.outstanding_paise) if cust else None
    return {
        "id": ev.id,
        "shop_id": ev.shop_id,
        "utr_reference": ev.utr_reference,
        "provider": ev.provider,
        "payer_name": ev.payer_name,
        "payer_vpa": ev.payer_vpa,
        "amount_paise": ev.amount_paise,
        "matched_customer_id": ev.matched_customer_id,
        "matched_customer_name": cust.name if cust else None,
        "matched_customer_outstanding_paise": outstanding,
        "status": ev.status,
        "linked_transaction_id": ev.linked_transaction_id,
        "is_simulated": ev.is_simulated,
        "announcement_text": build_soundbox_announcement(
            amount_paise=ev.amount_paise,
            payer_name=ev.payer_name,
            provider=ev.provider,
            language=soundbox_lang,
            outstanding_paise=outstanding,
        ),
        "received_at": ledger_repo.ensure_utc(ev.received_at),
    }
