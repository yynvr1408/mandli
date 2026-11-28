from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import assert_shop_exists, assert_shop_ownership
from app.models.entities import Customer, Reminder, utc_now
from app.repositories import ledger_repo
from app.schemas.ledger import ReminderOut
from app.services import ledger_service
from app.services.query_service import format_inr


def _build_draft_text(shop_name: str, customer_name: str, outstanding_paise: int, language: str) -> str:
    amount_str = format_inr(outstanding_paise)
    if language.startswith("hi"):
        return (
            f"नमस्ते {customer_name} जी, {shop_name} की तरफ से विनम्र अनुस्मारक: "
            f"आपका कुल उधार {amount_str} बाकी है। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!"
        )
    if language.startswith("te"):
        return (
            f"నమస్కారం {customer_name} గారు, {shop_name} నుండి వినయపూర్వక రిమైండర్: "
            f"మీ బాకీ మొత్తం {amount_str} ఉంది. వీలున్నప్పుడు చెల్లించగలరు. ధన్యవాదాలు!"
        )
    return (
        f"Namaste {customer_name}, friendly payment reminder from {shop_name}: "
        f"your pending balance is {amount_str}. Please settle at your convenience. Thank you!"
    )


def _to_out(rem: Reminder, customer_name: str, outstanding_paise: int) -> ReminderOut:
    return ReminderOut(
        id=rem.id,
        shop_id=rem.shop_id,
        customer_id=rem.customer_id,
        customer_name=customer_name,
        outstanding_paise=outstanding_paise,
        draft_text=rem.draft_text,
        language=rem.language,
        status=rem.status,
        is_simulated=rem.is_simulated,
        created_at=ledger_repo.ensure_utc(rem.created_at) or utc_now(),
        approved_at=ledger_repo.ensure_utc(rem.approved_at),
        auto_send_enabled=False,
        delivery_notice="Prepared draft only. Mandli never sends messages automatically.",
    )


def create_draft_reminder(
    db: Session,
    *,
    shop_id: str,
    customer_id: str,
    language: str = "en-IN",
    custom_text: str | None = None,
) -> ReminderOut:
    shop = assert_shop_exists(db, shop_id)
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CUSTOMER_NOT_FOUND", "message": "Customer not found."},
        )
    assert_shop_ownership(customer.shop_id, shop_id)

    balances = {b.id: b.outstanding_paise for b in ledger_service.get_customer_balances(db, shop_id)}
    outstanding = max(0, balances.get(customer.id, 0))
    text = (custom_text or "").strip() or _build_draft_text(shop.name, customer.name, outstanding, language)

    rem = Reminder(
        shop_id=shop_id,
        customer_id=customer.id,
        draft_text=text,
        language=language,
        status="draft",
        is_simulated=customer.is_simulated,
    )
    db.add(rem)
    db.commit()
    db.refresh(rem)
    return _to_out(rem, customer.name, outstanding)


def list_reminders_out(db: Session, shop_id: str) -> list[ReminderOut]:
    assert_shop_exists(db, shop_id)
    balances = {b.id: b for b in ledger_service.get_customer_balances(db, shop_id)}
    reminders = ledger_repo.list_reminders(db, shop_id)
    result = []
    for rem in reminders:
        cust = balances.get(rem.customer_id)
        name = cust.name if cust else "Customer"
        outstanding = max(0, cust.outstanding_paise) if cust else 0
        result.append(_to_out(rem, name, outstanding))
    return result


def update_reminder_status(db: Session, shop_id: str, reminder_id: str, new_status: str) -> ReminderOut:
    assert_shop_exists(db, shop_id)
    rem = db.get(Reminder, reminder_id)
    if rem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "REMINDER_NOT_FOUND", "message": "Reminder not found."},
        )
    assert_shop_ownership(rem.shop_id, shop_id)
    if new_status not in ("approved", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_STATUS", "message": "Status must be 'approved' or 'cancelled'."},
        )
    rem.status = new_status
    if new_status == "approved":
        rem.approved_at = utc_now()
    db.commit()
    db.refresh(rem)
    balances = {b.id: b for b in ledger_service.get_customer_balances(db, shop_id)}
    cust = balances.get(rem.customer_id)
    return _to_out(rem, cust.name if cust else "Customer", max(0, cust.outstanding_paise) if cust else 0)
