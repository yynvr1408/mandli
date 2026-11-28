from __future__ import annotations

from typing import Any, Dict

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import assert_shop_exists
from app.models.entities import Transaction, utc_now
from app.services import ledger_service


def generate_business_summary_export(
    db: Session, shop_id: str, consent_granted: bool
) -> Dict[str, Any]:
    """Generate a consent-gated one-page business summary (explicitly NOT a credit score)."""
    if not consent_granted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "CONSENT_REQUIRED",
                "message": "Explicit shopkeeper consent is required before exporting the business summary.",
            },
        )
    shop = assert_shop_exists(db, shop_id)
    txs = list(
        db.scalars(
            select(Transaction).where(
                Transaction.shop_id == shop_id,
                Transaction.status == "committed",
                Transaction.type != "reversal",
            )
        )
    )

    revenue_paise = 0
    purchases_paise = 0
    expenses_paise = 0
    repayments_paise = 0
    real_tx_count = 0
    sim_tx_count = 0

    for tx in txs:
        if tx.is_simulated:
            sim_tx_count += 1
        else:
            real_tx_count += 1
        if tx.type in ("sale", "credit_sale"):
            revenue_paise += tx.total_amount_paise
        elif tx.type == "purchase":
            purchases_paise += tx.total_amount_paise
        elif tx.type == "expense":
            expenses_paise += tx.total_amount_paise
        elif tx.type == "repayment":
            repayments_paise += tx.total_amount_paise

    balances = ledger_service.get_customer_balances(db, shop_id)
    outstanding_credit_paise = sum(max(0, b.outstanding_paise) for b in balances)
    items = ledger_service.list_items_out(db, shop_id)
    low_stock_count = sum(1 for it in items if it.is_low_stock)

    return {
        "disclaimer": "Not a credit score. This operational summary is generated from Mandli ledger records and does not represent a credit bureau assessment, loan eligibility, or audited financial statement.",
        "not_a_credit_score": True,
        "consent_granted": True,
        "generated_at": utc_now().isoformat(),
        "shop": {
            "id": shop.id,
            "name": shop.name,
            "business_type": shop.business_type,
            "currency": shop.currency,
        },
        "financial_activity": {
            "total_revenue_paise": revenue_paise,
            "total_purchases_paise": purchases_paise,
            "total_expenses_paise": expenses_paise,
            "customer_credit_outstanding_paise": outstanding_credit_paise,
            "repayments_collected_paise": repayments_paise,
        },
        "activity_breakdown": {
            "active_customers_count": len(balances),
            "catalog_items_count": len(items),
            "low_stock_items_count": low_stock_count,
            "total_committed_transactions": len(txs),
            "user_recorded_transactions": real_tx_count,
            "simulated_demo_transactions": sim_tx_count,
        },
    }
