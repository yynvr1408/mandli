from __future__ import annotations

from decimal import Decimal
from typing import List

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import assert_shop_exists, assert_shop_ownership
from app.models.entities import GroupOrder, Item, Supplier, SupplierQuote, utc_now
from app.repositories import ledger_repo
from app.schemas.group_buying import (
    GroupBuyingOpportunityOut,
    GroupBuyingOverviewOut,
    SimulatedShopParticipation,
    SimulatedWholesalerQuoteOut,
)
from app.services.ledger_service import decimal_to_str

SIMULATED_DISCLAIMER = (
    "SIMULATED COOPERATIVE DATA: All 20 nearby shops, 2 wholesalers, and wholesale slabs are simulated "
    "for prototype demonstration. No real purchase order is ever placed automatically."
)


def get_group_buying_overview(db: Session, shop_id: str) -> GroupBuyingOverviewOut:
    assert_shop_exists(db, shop_id)

    quotes = list(
        db.scalars(select(SupplierQuote).where(SupplierQuote.shop_id == shop_id))
    )
    suppliers = {s.id: s for s in ledger_repo.list_suppliers(db, shop_id)}
    quotes_out: List[SimulatedWholesalerQuoteOut] = []
    for q in quotes:
        sup = suppliers.get(q.supplier_id)
        sup_name = sup.name if sup else "Simulated Wholesaler"
        quotes_out.append(
            SimulatedWholesalerQuoteOut(
                id=q.id,
                wholesaler_name=f"{sup_name} (Simulated)",
                item_name=q.item_name,
                unit=q.unit,
                quantity_slab=q.quantity_slab,
                individual_price_paise=q.individual_price_paise,
                group_price_paise=q.price_paise,
                savings_per_unit_paise=max(0, q.individual_price_paise - q.price_paise),
                is_simulated=True,
            )
        )

    orders = list(
        db.scalars(
            select(GroupOrder)
            .where(GroupOrder.shop_id == shop_id)
            .order_by(GroupOrder.estimated_savings_paise.desc())
        )
    )
    items_by_id = {it.id: it for it in ledger_repo.list_items(db, shop_id)}

    opps_out: List[GroupBuyingOpportunityOut] = []
    for order in orders:
        item: Item | None = items_by_id.get(order.item_id) if order.item_id else None
        participants = [SimulatedShopParticipation(**p) for p in (order.participating_shops_json or [])]
        all_approved = all(p.approval_status == "approved" for p in participants) if participants else False
        indiv_total = int(
            (Decimal(str(order.requested_quantity)) * Decimal(order.individual_price_paise)).to_integral_value()
        )
        group_total = int(
            (Decimal(str(order.requested_quantity)) * Decimal(order.quoted_price_paise)).to_integral_value()
        )
        # Match supplier name from quotes
        matching_quote = next((q for q in quotes if q.item_name == order.item_name), None)
        wholesaler_name = (
            f"{suppliers[matching_quote.supplier_id].name} (Simulated)"
            if matching_quote and matching_quote.supplier_id in suppliers
            else "Sri Balaji Wholesale Mart (Simulated)"
        )
        opps_out.append(
            GroupBuyingOpportunityOut(
                id=order.id,
                item_name=order.item_name,
                unit=order.unit,
                your_current_stock=decimal_to_str(item.stock_quantity) if item else "0",
                your_reorder_level=decimal_to_str(item.reorder_level) if item else "5",
                your_requested_quantity=decimal_to_str(order.requested_quantity),
                pooled_quantity=decimal_to_str(order.pooled_quantity),
                individual_unit_price_paise=order.individual_price_paise,
                group_unit_price_paise=order.quoted_price_paise,
                individual_total_paise=indiv_total,
                group_total_paise=group_total,
                estimated_savings_paise=max(0, indiv_total - group_total),
                wholesaler_name=wholesaler_name,
                participating_shops=participants,
                all_shops_approved=all_approved,
                status=order.status,
                is_simulated=True,
                disclaimer=SIMULATED_DISCLAIMER,
                created_at=ledger_repo.ensure_utc(order.created_at) or utc_now(),
            )
        )

    sim_wholesalers = len([s for s in suppliers.values() if s.is_simulated]) or 2
    return GroupBuyingOverviewOut(
        shop_id=shop_id,
        simulated_shops_count=20,
        simulated_wholesalers_count=sim_wholesalers,
        is_simulated=True,
        disclaimer=SIMULATED_DISCLAIMER,
        wholesaler_quotes=quotes_out,
        opportunities=opps_out,
    )


def toggle_your_shop_approval(
    db: Session, shop_id: str, group_order_id: str, approve: bool
) -> GroupBuyingOverviewOut:
    """Toggle simulated participation consent for your demo shop (never places a real order)."""
    assert_shop_exists(db, shop_id)
    order = db.get(GroupOrder, group_order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "GROUP_ORDER_NOT_FOUND", "message": "Simulated group opportunity not found."},
        )
    assert_shop_ownership(order.shop_id, shop_id)

    updated = []
    for entry in (order.participating_shops_json or []):
        copy = dict(entry)
        if copy.get("shop_code") == "SHOP-00":
            copy["approval_status"] = "approved" if approve else "pending"
        updated.append(copy)
    order.participating_shops_json = updated
    order.status = "simulated_approved_by_you" if approve else "simulated_draft"
    db.commit()
    return get_group_buying_overview(db, shop_id)
