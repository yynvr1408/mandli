from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import DEFAULT_SHOP_ID
from app.schemas.group_buying import GroupBuyingOverviewOut
from app.schemas.ledger import CommitTransactionRequest, DailySummaryOut, ReminderCreateRequest, ReminderOut
from app.services import export_service, group_buying_service, ledger_service, query_service, reminder_service

router = APIRouter(tags=["reminders-reports-group-sync"])


class GroupApprovalRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    approve: bool = True


class ExportRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    consent_granted: bool = False


class SyncBatchRequest(BaseModel):
    shop_id: str = DEFAULT_SHOP_ID
    operations: List[CommitTransactionRequest] = Field(default_factory=list)


@router.get("/reminders", response_model=List[ReminderOut])
def list_reminders(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return reminder_service.list_reminders_out(db, shop_id)


@router.post("/reminders", response_model=ReminderOut, status_code=status.HTTP_201_CREATED)
def create_reminder(req: ReminderCreateRequest, db: Session = Depends(get_db)):
    return reminder_service.create_draft_reminder(
        db,
        shop_id=req.shop_id,
        customer_id=req.customer_id,
        language=req.language,
        custom_text=req.custom_text,
    )


@router.post("/reminders/{reminder_id}/approve", response_model=ReminderOut)
def approve_reminder(
    reminder_id: str, shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)
):
    return reminder_service.update_reminder_status(db, shop_id, reminder_id, "approved")


@router.post("/reminders/{reminder_id}/cancel", response_model=ReminderOut)
def cancel_reminder(
    reminder_id: str, shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)
):
    return reminder_service.update_reminder_status(db, shop_id, reminder_id, "cancelled")


@router.get("/reports/daily-summary", response_model=DailySummaryOut)
def get_daily_summary(
    shop_id: str = Query(default=DEFAULT_SHOP_ID),
    date: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return ledger_service.get_daily_summary(db, shop_id, target_date=date)


@router.get("/reports/spoken-briefing")
def get_spoken_briefing(
    shop_id: str = Query(default=DEFAULT_SHOP_ID),
    language: str = Query(default="en-IN"),
    db: Session = Depends(get_db),
):
    return query_service.build_spoken_briefing(db, shop_id, language)


@router.post("/reports/export-summary")
def export_business_summary(req: ExportRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    return export_service.generate_business_summary_export(db, req.shop_id, req.consent_granted)


@router.get("/group-buying", response_model=GroupBuyingOverviewOut)
def get_group_buying(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return group_buying_service.get_group_buying_overview(db, shop_id)


@router.post("/group-buying/{group_order_id}/approval", response_model=GroupBuyingOverviewOut)
def set_group_approval(group_order_id: str, req: GroupApprovalRequest, db: Session = Depends(get_db)):
    return group_buying_service.toggle_your_shop_approval(db, req.shop_id, group_order_id, req.approve)


@router.post("/sync/batch")
def sync_pending_operations(req: SyncBatchRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Process offline queued mutating operations idempotently."""
    results = []
    for op in req.operations:
        op_with_shop = op.model_copy(update={"shop_id": req.shop_id})
        try:
            res = ledger_service.commit_transaction(db, op_with_shop)
            results.append({"operation_id": op.operation_id, "status": "synced", "result": res})
        except HTTPException as exc:
            results.append(
                {
                    "operation_id": op.operation_id,
                    "status": "conflict" if exc.status_code == 409 else "failed",
                    "error": exc.detail,
                }
            )
    return {"shop_id": req.shop_id, "processed": len(results), "results": results}
