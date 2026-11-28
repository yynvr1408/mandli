from __future__ import annotations

from decimal import Decimal
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import DEFAULT_SHOP_ID, assert_shop_exists, assert_shop_ownership
from app.models.entities import Customer, InventoryMovement, Item, Transaction
from app.repositories import ledger_repo
from app.schemas.ledger import (
    CommitTransactionRequest,
    CustomerBalanceOut,
    CustomerCreateRequest,
    ItemCreateRequest,
    ItemOut,
    ItemStockAdjustmentRequest,
    ReconciliationReportOut,
    ReviseTransactionRequest,
    TransactionOut,
)
from app.services import ledger_service

router = APIRouter(tags=["ledger-and-inventory"])


@router.get("/customers", response_model=List[CustomerBalanceOut])
def get_customers(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return ledger_service.get_customer_balances(db, shop_id)


@router.post("/customers", response_model=CustomerBalanceOut, status_code=status.HTTP_201_CREATED)
def create_customer(req: CustomerCreateRequest, db: Session = Depends(get_db)):
    assert_shop_exists(db, req.shop_id)
    existing = ledger_repo.find_customer_by_name(db, req.shop_id, req.name)
    if existing:
        balances = {b.id: b for b in ledger_service.get_customer_balances(db, req.shop_id)}
        return balances[existing.id]
    customer = Customer(
        shop_id=req.shop_id,
        name=req.name.strip(),
        phone=req.phone,
        notes=req.notes,
        is_simulated=False,
    )
    db.add(customer)
    db.commit()
    balances = {b.id: b for b in ledger_service.get_customer_balances(db, req.shop_id)}
    return balances[customer.id]


@router.get("/customers/{customer_id}/transactions", response_model=List[TransactionOut])
def get_customer_transactions(
    customer_id: str, shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)
):
    assert_shop_exists(db, shop_id)
    cust = db.get(Customer, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail={"code": "CUSTOMER_NOT_FOUND", "message": "Customer not found."})
    assert_shop_ownership(cust.shop_id, shop_id)
    txs = [
        tx
        for tx in ledger_repo.list_transactions(db, shop_id, limit=200)
        if tx.customer_id == customer_id
    ]
    return [ledger_service.serialize_transaction(tx, db) for tx in txs]


@router.get("/suppliers")
def get_suppliers(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    assert_shop_exists(db, shop_id)
    suppliers = ledger_repo.list_suppliers(db, shop_id)
    return [
        {
            "id": s.id,
            "shop_id": s.shop_id,
            "name": s.name,
            "contact": s.contact,
            "is_simulated": s.is_simulated,
        }
        for s in suppliers
    ]


@router.get("/items", response_model=List[ItemOut])
def get_items(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return ledger_service.list_items_out(db, shop_id)


@router.post("/items", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
def create_item(req: ItemCreateRequest, db: Session = Depends(get_db)):
    assert_shop_exists(db, req.shop_id)
    item = Item(
        shop_id=req.shop_id,
        name=req.name.strip(),
        category=req.category,
        unit=req.unit,
        stock_quantity=req.stock_quantity,
        reorder_level=req.reorder_level,
        default_price_paise=req.default_price_paise,
        is_simulated=False,
    )
    db.add(item)
    db.flush()
    if req.stock_quantity != Decimal("0"):
        db.add(
            InventoryMovement(
                shop_id=req.shop_id,
                item_id=item.id,
                movement_type="opening",
                quantity_delta=req.stock_quantity,
                reason="Initial stock added",
                is_simulated=False,
            )
        )
    db.commit()
    return next(it for it in ledger_service.list_items_out(db, req.shop_id) if it.id == item.id)


@router.get("/inventory/low-stock", response_model=List[ItemOut])
def get_low_stock(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return [it for it in ledger_service.list_items_out(db, shop_id) if it.is_low_stock]


@router.post("/inventory/{item_id}/adjust", response_model=ItemOut)
def adjust_stock(item_id: str, req: ItemStockAdjustmentRequest, db: Session = Depends(get_db)):
    return ledger_service.adjust_item_stock(db, req.shop_id, item_id, req.quantity_delta, req.reason)


@router.get("/inventory/movements")
def list_movements(
    shop_id: str = Query(default=DEFAULT_SHOP_ID),
    limit: int = Query(default=100, le=500),
    db: Session = Depends(get_db),
):
    assert_shop_exists(db, shop_id)
    items = {it.id: it.name for it in ledger_repo.list_items(db, shop_id)}
    movements = list(
        db.scalars(
            select(InventoryMovement)
            .where(InventoryMovement.shop_id == shop_id)
            .order_by(InventoryMovement.created_at.desc())
            .limit(limit)
        )
    )
    return [
        {
            "id": m.id,
            "item_id": m.item_id,
            "item_name": items.get(m.item_id, "Item"),
            "transaction_id": m.transaction_id,
            "movement_type": m.movement_type,
            "quantity_delta": ledger_service.decimal_to_str(m.quantity_delta),
            "reason": m.reason,
            "is_simulated": m.is_simulated,
            "created_at": ledger_repo.ensure_utc(m.created_at),
        }
        for m in movements
    ]


@router.get("/transactions", response_model=List[TransactionOut])
def list_transactions(
    shop_id: str = Query(default=DEFAULT_SHOP_ID),
    limit: int = Query(default=100, le=500),
    db: Session = Depends(get_db),
):
    assert_shop_exists(db, shop_id)
    txs = ledger_repo.list_transactions(db, shop_id, limit=limit)
    return [ledger_service.serialize_transaction(tx, db) for tx in txs]


@router.get("/transactions/{tx_id}", response_model=TransactionOut)
def get_transaction(tx_id: str, shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    assert_shop_exists(db, shop_id)
    tx = ledger_repo.get_transaction_detail(db, tx_id)
    if not tx:
        raise HTTPException(status_code=404, detail={"code": "TRANSACTION_NOT_FOUND", "message": "Transaction not found."})
    assert_shop_ownership(tx.shop_id, shop_id)
    return ledger_service.serialize_transaction(tx, db)


@router.post("/transactions")
def create_transaction(req: CommitTransactionRequest, db: Session = Depends(get_db)):
    return ledger_service.commit_transaction(db, req)


@router.post("/transactions/{tx_id}/revise")
def revise_transaction(tx_id: str, req: ReviseTransactionRequest, db: Session = Depends(get_db)):
    return ledger_service.revise_transaction(db, tx_id, req)


@router.get("/revisions")
def get_revisions(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    assert_shop_exists(db, shop_id)
    revs = ledger_repo.list_revisions_for_shop(db, shop_id)
    return [
        {
            "id": r.id,
            "transaction_id": r.transaction_id,
            "replacement_transaction_id": r.replacement_transaction_id,
            "revision_number": r.revision_number,
            "previous_values": r.previous_values,
            "revised_values": r.revised_values,
            "raw_utterance": r.raw_utterance,
            "reason": r.reason,
            "confidence": r.confidence,
            "created_at": ledger_repo.ensure_utc(r.created_at),
            "created_by": r.created_by,
        }
        for r in revs
    ]


@router.get("/ledger/debtors", response_model=List[CustomerBalanceOut])
def get_ranked_debtors(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return ledger_service.get_ranked_debtors(db, shop_id)


@router.get("/ledger/reconcile", response_model=ReconciliationReportOut)
def reconcile_ledger(shop_id: str = Query(default=DEFAULT_SHOP_ID), db: Session = Depends(get_db)):
    return ledger_service.reconcile_shop_ledger(db, shop_id)
