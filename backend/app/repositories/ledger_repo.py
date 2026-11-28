from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.entities import (
    Customer,
    InventoryMovement,
    Item,
    Reminder,
    Shop,
    Supplier,
    SyncOperation,
    Transaction,
    TransactionRevision,
)


def get_shop(db: Session, shop_id: str) -> Optional[Shop]:
    return db.get(Shop, shop_id)


def list_customers(db: Session, shop_id: str) -> List[Customer]:
    stmt = select(Customer).where(Customer.shop_id == shop_id).order_by(Customer.name.asc())
    return list(db.scalars(stmt))


def find_customer_by_name(db: Session, shop_id: str, name: str) -> Optional[Customer]:
    clean = (name or "").strip().lower()
    if not clean:
        return None
    exact = db.scalar(
        select(Customer).where(Customer.shop_id == shop_id, func.lower(Customer.name) == clean)
    )
    if exact:
        return exact
    # Fallback: unique first-word or prefix match
    candidates = list(
        db.scalars(
            select(Customer).where(
                Customer.shop_id == shop_id,
                func.lower(Customer.name).like(f"{clean}%"),
            )
        )
    )
    if len(candidates) == 1:
        return candidates[0]
    return None


def list_suppliers(db: Session, shop_id: str) -> List[Supplier]:
    stmt = select(Supplier).where(Supplier.shop_id == shop_id).order_by(Supplier.name.asc())
    return list(db.scalars(stmt))


def find_supplier_by_name(db: Session, shop_id: str, name: str) -> Optional[Supplier]:
    clean = (name or "").strip().lower()
    if not clean:
        return None
    return db.scalar(
        select(Supplier).where(Customer.shop_id == shop_id if False else Supplier.shop_id == shop_id, func.lower(Supplier.name) == clean)
    )


def list_items(db: Session, shop_id: str) -> List[Item]:
    stmt = select(Item).where(Item.shop_id == shop_id).order_by(Item.name.asc())
    return list(db.scalars(stmt))


def find_item_by_name(db: Session, shop_id: str, name: str) -> Optional[Item]:
    clean = (name or "").strip().lower()
    if not clean:
        return None
    exact = db.scalar(select(Item).where(Item.shop_id == shop_id, func.lower(Item.name) == clean))
    if exact:
        return exact
    contains = list(
        db.scalars(
            select(Item).where(
                Item.shop_id == shop_id,
                func.lower(Item.name).contains(clean),
            )
        )
    )
    if len(contains) == 1:
        return contains[0]
    if contains:
        # Prefer shortest matching item name (e.g. "Rice" over "Rice Flour")
        return sorted(contains, key=lambda i: len(i.name))[0]
    return None


def list_transactions(
    db: Session,
    shop_id: str,
    limit: int = 100,
    include_cancelled: bool = True,
) -> List[Transaction]:
    stmt = (
        select(Transaction)
        .options(selectinload(Transaction.items), selectinload(Transaction.revisions))
        .where(Transaction.shop_id == shop_id)
    )
    if not include_cancelled:
        stmt = stmt.where(Transaction.status != "cancelled")
    stmt = stmt.order_by(Transaction.created_at.desc(), Transaction.id.desc()).limit(limit)
    return list(db.scalars(stmt))


def get_transaction_detail(db: Session, tx_id: str) -> Optional[Transaction]:
    stmt = (
        select(Transaction)
        .options(selectinload(Transaction.items), selectinload(Transaction.revisions))
        .where(Transaction.id == tx_id)
    )
    return db.scalar(stmt)


def get_sync_operation(db: Session, shop_id: str, operation_id: str) -> Optional[SyncOperation]:
    return db.scalar(
        select(SyncOperation).where(
            SyncOperation.shop_id == shop_id,
            SyncOperation.operation_id == operation_id,
        )
    )


def list_revisions_for_shop(db: Session, shop_id: str) -> List[TransactionRevision]:
    stmt = (
        select(TransactionRevision)
        .join(Transaction, TransactionRevision.transaction_id == Transaction.id)
        .where(Transaction.shop_id == shop_id)
        .order_by(TransactionRevision.created_at.desc())
    )
    return list(db.scalars(stmt))


def list_reminders(db: Session, shop_id: str) -> List[Reminder]:
    stmt = (
        select(Reminder)
        .where(Reminder.shop_id == shop_id)
        .order_by(Reminder.created_at.desc())
    )
    return list(db.scalars(stmt))


def sum_item_movements(db: Session, shop_id: str, item_id: str) -> Decimal:
    movements = list(
        db.scalars(
            select(InventoryMovement.quantity_delta).where(
                InventoryMovement.shop_id == shop_id,
                InventoryMovement.item_id == item_id,
            )
        )
    )
    return sum(movements, Decimal("0"))


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt
