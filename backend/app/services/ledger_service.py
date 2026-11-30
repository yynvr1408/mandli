from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.business_config import BusinessConfig, BusinessConfigLoader
from app.core.security import assert_shop_exists, assert_shop_ownership
from app.models.entities import (
    Customer,
    InventoryMovement,
    Item,
    Supplier,
    Transaction,
    TransactionItem,
    TransactionRevision,
    utc_now,
)
from app.repositories import ledger_repo
from app.schemas.ledger import (
    CommitTransactionRequest,
    CustomerBalanceOut,
    DailySummaryOut,
    ItemOut,
    ReconciliationReportOut,
    RevisionOut,
    ReviseTransactionRequest,
    TransactionItemOut,
    TransactionOut,
)
from app.services.idempotency import check_idempotency, compute_payload_hash, record_sync_operation


def decimal_to_str(value: Decimal) -> str:
    text = format(value.normalize(), "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".") or "0"
    return text


def compute_line_total_paise(quantity: Decimal, unit_price_paise: int) -> int:
    """Deterministic integer-paise calculation using exact Decimal arithmetic."""
    result = (Decimal(str(quantity)) * Decimal(int(unit_price_paise))).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    return int(result)


def compute_unit_price_paise(total_amount_paise: int, quantity: Decimal) -> int:
    if quantity <= Decimal("0"):
        return 0
    result = (Decimal(int(total_amount_paise)) / Decimal(str(quantity))).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    return int(result)


def _resolve_item_name(raw_name: str, config: Optional[BusinessConfig]) -> str:
    if not raw_name:
        return raw_name
    if config:
        alias = config.item_aliases.get(raw_name.strip().lower())
        if alias:
            return alias
    return raw_name.strip()


def serialize_transaction(tx: Transaction, db: Session) -> TransactionOut:
    customer_name = None
    supplier_name = None
    if tx.customer_id:
        customer = db.get(Customer, tx.customer_id)
        customer_name = customer.name if customer else None
    if tx.supplier_id:
        supplier = db.get(Supplier, tx.supplier_id)
        supplier_name = supplier.name if supplier else None

    items_out = [
        TransactionItemOut(
            id=ti.id,
            item_id=ti.item_id,
            item_name=ti.item_name,
            quantity=decimal_to_str(ti.quantity),
            unit=ti.unit,
            unit_price_paise=ti.unit_price_paise,
            total_amount_paise=ti.total_amount_paise,
        )
        for ti in tx.items
    ]
    revisions_out = [
        RevisionOut(
            id=rev.id,
            transaction_id=rev.transaction_id,
            replacement_transaction_id=rev.replacement_transaction_id,
            revision_number=rev.revision_number,
            previous_values=rev.previous_values,
            revised_values=rev.revised_values,
            raw_utterance=rev.raw_utterance,
            reason=rev.reason,
            confidence=rev.confidence,
            created_at=ledger_repo.ensure_utc(rev.created_at) or utc_now(),
            created_by=rev.created_by,
        )
        for rev in sorted(tx.revisions, key=lambda r: r.revision_number)
    ]
    return TransactionOut(
        id=tx.id,
        operation_id=tx.operation_id,
        shop_id=tx.shop_id,
        type=tx.type,
        customer_id=tx.customer_id,
        customer_name=customer_name,
        supplier_id=tx.supplier_id,
        supplier_name=supplier_name,
        parent_transaction_id=tx.parent_transaction_id,
        status=tx.status,
        total_amount_paise=tx.total_amount_paise,
        payment_method=tx.payment_method,
        raw_utterance=tx.raw_utterance,
        language=tx.language,
        source_mode=tx.source_mode,
        notes=tx.notes,
        is_simulated=tx.is_simulated,
        created_at=ledger_repo.ensure_utc(tx.created_at) or utc_now(),
        committed_at=ledger_repo.ensure_utc(tx.committed_at),
        device_id=tx.device_id,
        items=items_out,
        revisions=revisions_out,
    )


def _canonical_commit_payload(req: CommitTransactionRequest) -> Dict[str, Any]:
    return {
        "schema_version": req.schema_version,
        "shop_id": req.shop_id,
        "type": req.type,
        "customer_id": req.customer_id,
        "customer_name": (req.customer_name or "").strip().lower() or None,
        "supplier_id": req.supplier_id,
        "supplier_name": (req.supplier_name or "").strip().lower() or None,
        "total_amount_paise": req.total_amount_paise,
        "payment_method": req.payment_method,
        "notes": req.notes,
        "items": [
            {
                "item_id": item.item_id,
                "item_name": item.item_name.strip().lower(),
                "quantity": decimal_to_str(item.quantity),
                "unit": item.unit.strip().lower(),
                "unit_price_paise": item.unit_price_paise,
            }
            for item in req.items
        ],
    }


def _resolve_or_create_customer(
    db: Session, shop_id: str, customer_id: Optional[str], customer_name: Optional[str]
) -> Optional[Customer]:
    if customer_id:
        customer = db.get(Customer, customer_id)
        if not customer:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "CUSTOMER_NOT_FOUND", "message": "Customer not found."},
            )
        assert_shop_ownership(customer.shop_id, shop_id)
        return customer
    if customer_name and customer_name.strip():
        existing = ledger_repo.find_customer_by_name(db, shop_id, customer_name)
        if existing:
            return existing
        created = Customer(shop_id=shop_id, name=customer_name.strip(), is_simulated=False)
        db.add(created)
        db.flush()
        return created
    return None


def _resolve_or_create_supplier(
    db: Session, shop_id: str, supplier_id: Optional[str], supplier_name: Optional[str]
) -> Optional[Supplier]:
    if supplier_id:
        supplier = db.get(Supplier, supplier_id)
        if not supplier:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "SUPPLIER_NOT_FOUND", "message": "Supplier not found."},
            )
        assert_shop_ownership(supplier.shop_id, shop_id)
        return supplier
    if supplier_name and supplier_name.strip():
        existing = ledger_repo.find_supplier_by_name(db, shop_id, supplier_name)
        if existing:
            return existing
        created = Supplier(shop_id=shop_id, name=supplier_name.strip(), is_simulated=False)
        db.add(created)
        db.flush()
        return created
    return None


def _apply_item_and_movement(
    db: Session,
    *,
    shop_id: str,
    tx: Transaction,
    item_input_id: Optional[str],
    item_name: str,
    quantity: Decimal,
    unit: str,
    unit_price_paise: int,
    line_total_paise: int,
    config: Optional[BusinessConfig],
) -> None:
    resolved_name = _resolve_item_name(item_name, config)
    item: Optional[Item] = None
    if item_input_id:
        item = db.get(Item, item_input_id)
        if item:
            assert_shop_ownership(item.shop_id, shop_id)
    if item is None:
        item = ledger_repo.find_item_by_name(db, shop_id, resolved_name)
    if item is None and tx.type == "purchase":
        item = Item(
            shop_id=shop_id,
            name=resolved_name,
            category=config.product_categories[0] if config and config.product_categories else "General",
            unit=unit,
            stock_quantity=Decimal("0"),
            reorder_level=Decimal("5"),
            default_price_paise=unit_price_paise,
            is_simulated=False,
        )
        db.add(item)
        db.flush()

    tx_item = TransactionItem(
        transaction_id=tx.id,
        item_id=item.id if item else None,
        item_name=item.name if item else resolved_name,
        quantity=quantity,
        unit=unit,
        unit_price_paise=unit_price_paise,
        total_amount_paise=line_total_paise,
    )
    db.add(tx_item)

    if item is not None:
        delta = Decimal("0")
        if tx.type == "purchase":
            delta = quantity
        elif tx.type in ("sale", "credit_sale"):
            delta = -quantity
        if delta != Decimal("0"):
            item.stock_quantity = item.stock_quantity + delta
            db.add(
                InventoryMovement(
                    shop_id=shop_id,
                    item_id=item.id,
                    transaction_id=tx.id,
                    movement_type=tx.type,
                    quantity_delta=delta,
                    reason=f"{tx.type} transaction {tx.id}",
                    is_simulated=False,
                )
            )


def commit_transaction(
    db: Session,
    req: CommitTransactionRequest,
    *,
    is_simulated: bool = False,
) -> Dict[str, Any]:
    """Commit a deterministic financial transaction atomically with idempotency protection."""
    shop = assert_shop_exists(db, req.shop_id)
    payload_hash = compute_payload_hash(_canonical_commit_payload(req))
    replay = check_idempotency(db, shop_id=req.shop_id, operation_id=req.operation_id, payload_hash=payload_hash)
    if replay is not None:
        return replay

    try:
        config = BusinessConfigLoader().load(shop.business_type)
    except Exception:
        config = None

    if config and req.type not in config.supported_transactions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "UNSUPPORTED_TRANSACTION_TYPE",
                "message": f"Transaction type '{req.type}' is not enabled for {config.display_name}.",
            },
        )

    customer = _resolve_or_create_customer(db, req.shop_id, req.customer_id, req.customer_name)
    supplier = _resolve_or_create_supplier(db, req.shop_id, req.supplier_id, req.supplier_name)

    if req.type in ("credit_sale", "repayment") and customer is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "CUSTOMER_REQUIRED", "message": "Customer is required for credit sales and repayments."},
        )

    # Compute deterministic total in integer paise
    computed_items: List[Tuple[Optional[str], str, Decimal, str, int, int]] = []
    if req.items:
        if len(req.items) == 1 and req.items[0].unit_price_paise == 0 and req.total_amount_paise:
            single = req.items[0]
            derived_unit = compute_unit_price_paise(req.total_amount_paise, single.quantity)
            computed_items.append(
                (single.item_id, single.item_name, single.quantity, single.unit, derived_unit, req.total_amount_paise)
            )
            total_paise = req.total_amount_paise
        else:
            total_paise = 0
            for item in req.items:
                line_total = compute_line_total_paise(item.quantity, item.unit_price_paise)
                total_paise += line_total
                computed_items.append(
                    (item.item_id, item.item_name, item.quantity, item.unit, item.unit_price_paise, line_total)
                )
    else:
        if req.total_amount_paise is None or req.total_amount_paise <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "AMOUNT_REQUIRED", "message": "A positive amount is required."},
            )
        total_paise = int(req.total_amount_paise)

    payment_method = req.payment_method
    if req.type == "credit_sale":
        payment_method = "credit"

    now = utc_now()
    tx = Transaction(
        operation_id=req.operation_id,
        shop_id=req.shop_id,
        type=req.type,
        customer_id=customer.id if customer else None,
        supplier_id=supplier.id if supplier else None,
        status="committed",
        total_amount_paise=total_paise,
        payment_method=payment_method,
        raw_utterance=req.raw_utterance,
        language=req.language,
        source_mode=req.source_mode,
        notes=req.notes,
        is_simulated=is_simulated,
        created_at=now,
        committed_at=now,
        device_id=req.device_id,
    )
    db.add(tx)
    db.flush()

    for item_id, item_name, qty, unit, unit_price, line_total in computed_items:
        _apply_item_and_movement(
            db,
            shop_id=req.shop_id,
            tx=tx,
            item_input_id=item_id,
            item_name=item_name,
            quantity=qty,
            unit=unit,
            unit_price_paise=unit_price,
            line_total_paise=line_total,
            config=config,
        )

    db.flush()
    loaded_tx = ledger_repo.get_transaction_detail(db, tx.id) or tx
    serialized = serialize_transaction(loaded_tx, db).model_dump(mode="json")
    response_payload = {"transaction": serialized, "idempotent_replay": False}

    record_sync_operation(
        db,
        operation_id=req.operation_id,
        payload_hash=payload_hash,
        schema_version=req.schema_version,
        shop_id=req.shop_id,
        user_id=req.user_id,
        device_id=req.device_id,
        client_event_time=req.client_event_time,
        response_json=response_payload,
    )
    db.commit()
    return response_payload


def revise_transaction(db: Session, tx_id: str, req: ReviseTransactionRequest) -> Dict[str, Any]:
    """
    Correct a committed transaction without overwriting financial history:
    1. Preserve original transaction row untouched (mark status='reversed').
    2. Create a reversal transaction and reversing inventory movements.
    3. Create a linked replacement transaction with updated deterministic math.
    4. Record a TransactionRevision audit record.
    """
    shop = assert_shop_exists(db, req.shop_id)
    payload_hash = compute_payload_hash(
        {
            "action": "revise",
            "tx_id": tx_id,
            "new_quantity": decimal_to_str(req.new_quantity) if req.new_quantity is not None else None,
            "new_unit_price_paise": req.new_unit_price_paise,
            "new_total_amount_paise": req.new_total_amount_paise,
            "new_customer_name": req.new_customer_name,
            "new_notes": req.new_notes,
            "reason": req.reason,
        }
    )
    replay = check_idempotency(db, shop_id=req.shop_id, operation_id=req.operation_id, payload_hash=payload_hash)
    if replay is not None:
        return replay

    original = ledger_repo.get_transaction_detail(db, tx_id)
    if original is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "TRANSACTION_NOT_FOUND", "message": "Transaction not found."},
        )
    assert_shop_ownership(original.shop_id, req.shop_id)
    if original.status != "committed" or original.type == "reversal":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "TRANSACTION_NOT_REVISABLE", "message": "Only active committed transactions can be revised."},
        )

    try:
        config = BusinessConfigLoader().load(shop.business_type)
    except Exception:
        config = None

    previous_snapshot = {
        "total_amount_paise": original.total_amount_paise,
        "customer_id": original.customer_id,
        "notes": original.notes,
        "items": [
            {
                "item_name": ti.item_name,
                "quantity": decimal_to_str(ti.quantity),
                "unit": ti.unit,
                "unit_price_paise": ti.unit_price_paise,
                "total_amount_paise": ti.total_amount_paise,
            }
            for ti in original.items
        ],
    }

    # Build revised line items & total deterministically
    revised_items: List[Tuple[Optional[str], str, Decimal, str, int, int]] = []
    if original.items:
        first_item = original.items[0]
        new_qty = req.new_quantity if req.new_quantity is not None else first_item.quantity
        new_unit_price = (
            req.new_unit_price_paise if req.new_unit_price_paise is not None else first_item.unit_price_paise
        )
        if req.new_total_amount_paise is not None and req.new_quantity is None and req.new_unit_price_paise is None:
            new_line_total = req.new_total_amount_paise
            new_unit_price = compute_unit_price_paise(new_line_total, new_qty)
        elif req.new_total_amount_paise is not None and req.new_unit_price_paise is None and first_item.unit_price_paise == 0:
            new_line_total = req.new_total_amount_paise
            new_unit_price = compute_unit_price_paise(new_line_total, new_qty)
        else:
            new_line_total = compute_line_total_paise(new_qty, new_unit_price)

        revised_items.append(
            (first_item.item_id, first_item.item_name, new_qty, first_item.unit, new_unit_price, new_line_total)
        )
        for extra in original.items[1:]:
            revised_items.append(
                (extra.item_id, extra.item_name, extra.quantity, extra.unit, extra.unit_price_paise, extra.total_amount_paise)
            )
        revised_total = sum(entry[5] for entry in revised_items)
    else:
        revised_total = (
            req.new_total_amount_paise if req.new_total_amount_paise is not None else original.total_amount_paise
        )

    customer_id = original.customer_id
    if req.new_customer_name:
        customer = _resolve_or_create_customer(db, req.shop_id, None, req.new_customer_name)
        customer_id = customer.id if customer else customer_id

    now = utc_now()
    # Mark original status='reversed' while preserving all original amounts/items untouched
    original.status = "reversed"

    # 1. Reversal transaction + stock reversal movements
    reversal_tx = Transaction(
        operation_id=f"{req.operation_id}-reversal",
        shop_id=req.shop_id,
        type="reversal",
        customer_id=original.customer_id,
        supplier_id=original.supplier_id,
        parent_transaction_id=original.id,
        status="committed",
        total_amount_paise=original.total_amount_paise,
        payment_method=original.payment_method,
        raw_utterance=req.raw_utterance,
        language=original.language,
        source_mode="revision",
        notes=f"Reversal of {original.id}: {req.reason}",
        is_simulated=False,
        created_at=now,
        committed_at=now,
        device_id=req.device_id,
    )
    db.add(reversal_tx)
    db.flush()

    for ti in original.items:
        if ti.item_id:
            item_row = db.get(Item, ti.item_id)
            if item_row:
                rev_delta = Decimal("0")
                if original.type == "purchase":
                    rev_delta = -ti.quantity
                elif original.type in ("sale", "credit_sale"):
                    rev_delta = ti.quantity
                if rev_delta != Decimal("0"):
                    item_row.stock_quantity = item_row.stock_quantity + rev_delta
                    db.add(
                        InventoryMovement(
                            shop_id=req.shop_id,
                            item_id=item_row.id,
                            transaction_id=reversal_tx.id,
                            movement_type="reversal",
                            quantity_delta=rev_delta,
                            reason=f"Reversal for {original.id}",
                            is_simulated=False,
                        )
                    )

    # 2. Replacement transaction with revised figures
    replacement_tx = Transaction(
        operation_id=f"{req.operation_id}-revised",
        shop_id=req.shop_id,
        type=original.type,
        customer_id=customer_id,
        supplier_id=original.supplier_id,
        parent_transaction_id=original.id,
        status="committed",
        total_amount_paise=revised_total,
        payment_method=original.payment_method,
        raw_utterance=req.raw_utterance or original.raw_utterance,
        language=original.language,
        source_mode="revision",
        notes=req.new_notes if req.new_notes is not None else original.notes,
        is_simulated=False,
        created_at=now,
        committed_at=now,
        device_id=req.device_id,
    )
    db.add(replacement_tx)
    db.flush()

    for item_id, item_name, qty, unit, unit_price, line_total in revised_items:
        _apply_item_and_movement(
            db,
            shop_id=req.shop_id,
            tx=replacement_tx,
            item_input_id=item_id,
            item_name=item_name,
            quantity=qty,
            unit=unit,
            unit_price_paise=unit_price,
            line_total_paise=line_total,
            config=config,
        )

    revised_snapshot = {
        "total_amount_paise": revised_total,
        "customer_id": customer_id,
        "notes": replacement_tx.notes,
        "items": [
            {
                "item_name": item_name,
                "quantity": decimal_to_str(qty),
                "unit": unit,
                "unit_price_paise": unit_price,
                "total_amount_paise": line_total,
            }
            for _, item_name, qty, unit, unit_price, line_total in revised_items
        ],
    }

    # Count all prior revisions across the original transaction
    existing_rev_count = len(original.revisions)
    revision = TransactionRevision(
        transaction_id=original.id,
        replacement_transaction_id=replacement_tx.id,
        revision_number=existing_rev_count + 1,
        previous_values=previous_snapshot,
        revised_values=revised_snapshot,
        raw_utterance=req.raw_utterance,
        reason=req.reason,
        confidence=req.confidence,
        created_by=req.user_id,
    )
    db.add(revision)
    db.flush()

    loaded_original = ledger_repo.get_transaction_detail(db, original.id) or original
    loaded_replacement = ledger_repo.get_transaction_detail(db, replacement_tx.id) or replacement_tx
    response_payload = {
        "original_transaction": serialize_transaction(loaded_original, db).model_dump(mode="json"),
        "revised_transaction": serialize_transaction(loaded_replacement, db).model_dump(mode="json"),
        "revision": {
            "id": revision.id,
            "revision_number": revision.revision_number,
            "previous_values": previous_snapshot,
            "revised_values": revised_snapshot,
            "reason": req.reason,
        },
        "idempotent_replay": False,
    }
    record_sync_operation(
        db,
        operation_id=req.operation_id,
        payload_hash=payload_hash,
        schema_version=1,
        shop_id=req.shop_id,
        user_id=req.user_id,
        device_id=req.device_id,
        client_event_time=None,
        response_json=response_payload,
    )
    db.commit()
    return response_payload


def get_customer_balances(db: Session, shop_id: str) -> List[CustomerBalanceOut]:
    """Compute exact customer balances and FIFO oldest unpaid timestamps deterministically."""
    assert_shop_exists(db, shop_id)
    customers = ledger_repo.list_customers(db, shop_id)
    txs = list(
        db.scalars(
            select(Transaction)
            .where(
                Transaction.shop_id == shop_id,
                Transaction.status == "committed",
                Transaction.type.in_(["credit_sale", "repayment"]),
                Transaction.customer_id.isnot(None),
            )
            .order_by(Transaction.created_at.asc(), Transaction.id.asc())
        )
    )

    credits_by_cust: Dict[str, List[Tuple[int, datetime]]] = defaultdict(list)
    repaid_by_cust: Dict[str, int] = defaultdict(int)

    for tx in txs:
        if tx.customer_id is None:
            continue
        if tx.type == "credit_sale":
            ts = ledger_repo.ensure_utc(tx.committed_at or tx.created_at) or utc_now()
            credits_by_cust[tx.customer_id].append((tx.total_amount_paise, ts))
        elif tx.type == "repayment":
            repaid_by_cust[tx.customer_id] += tx.total_amount_paise

    results: List[CustomerBalanceOut] = []
    for cust in customers:
        credit_list = credits_by_cust.get(cust.id, [])
        total_credit = sum(amt for amt, _ in credit_list)
        total_repaid = repaid_by_cust.get(cust.id, 0)
        outstanding = total_credit - total_repaid

        # FIFO settle credits to determine oldest unpaid credit timestamp
        oldest_unpaid: Optional[datetime] = None
        if outstanding > 0:
            remaining_payment = total_repaid
            for amt, ts in credit_list:
                if remaining_payment >= amt:
                    remaining_payment -= amt
                else:
                    oldest_unpaid = ts
                    break

        results.append(
            CustomerBalanceOut(
                id=cust.id,
                shop_id=cust.shop_id,
                name=cust.name,
                phone=cust.phone,
                notes=cust.notes,
                is_simulated=cust.is_simulated,
                total_credit_paise=total_credit,
                total_repaid_paise=total_repaid,
                outstanding_paise=outstanding,
                oldest_unpaid_at=oldest_unpaid,
                created_at=ledger_repo.ensure_utc(cust.created_at) or utc_now(),
            )
        )
    return results


def get_ranked_debtors(db: Session, shop_id: str) -> List[CustomerBalanceOut]:
    """Rank customers owing money: highest outstanding first, oldest unpaid transaction breaks ties."""
    balances = get_customer_balances(db, shop_id)
    debtors = [b for b in balances if b.outstanding_paise > 0]
    far_future = datetime.max.replace(tzinfo=timezone.utc)
    debtors.sort(key=lambda b: (-b.outstanding_paise, b.oldest_unpaid_at or far_future, b.name.lower()))
    return debtors


def list_items_out(db: Session, shop_id: str) -> List[ItemOut]:
    assert_shop_exists(db, shop_id)
    items = ledger_repo.list_items(db, shop_id)
    return [
        ItemOut(
            id=it.id,
            shop_id=it.shop_id,
            name=it.name,
            category=it.category,
            unit=it.unit,
            stock_quantity=decimal_to_str(it.stock_quantity),
            reorder_level=decimal_to_str(it.reorder_level),
            default_price_paise=it.default_price_paise,
            is_low_stock=it.stock_quantity <= it.reorder_level,
            is_simulated=it.is_simulated,
        )
        for it in items
    ]


def adjust_item_stock(
    db: Session, shop_id: str, item_id: str, quantity_delta: Decimal, reason: str
) -> ItemOut:
    assert_shop_exists(db, shop_id)
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ITEM_NOT_FOUND", "message": "Item not found."},
        )
    assert_shop_ownership(item.shop_id, shop_id)
    item.stock_quantity = item.stock_quantity + quantity_delta
    db.add(
        InventoryMovement(
            shop_id=shop_id,
            item_id=item.id,
            transaction_id=None,
            movement_type="adjustment",
            quantity_delta=quantity_delta,
            reason=reason,
            is_simulated=False,
        )
    )
    db.commit()
    return ItemOut(
        id=item.id,
        shop_id=item.shop_id,
        name=item.name,
        category=item.category,
        unit=item.unit,
        stock_quantity=decimal_to_str(item.stock_quantity),
        reorder_level=decimal_to_str(item.reorder_level),
        default_price_paise=item.default_price_paise,
        is_low_stock=item.stock_quantity <= item.reorder_level,
        is_simulated=item.is_simulated,
    )


def get_daily_summary(db: Session, shop_id: str, target_date: Optional[str] = None) -> DailySummaryOut:
    assert_shop_exists(db, shop_id)
    day_str = target_date or utc_now().date().isoformat()
    txs = list(
        db.scalars(
            select(Transaction)
            .options(selectinload(Transaction.items))
            .where(Transaction.shop_id == shop_id, Transaction.status == "committed")
        )
    )

    cash_sales = 0
    credit_given = 0
    total_purchases = 0
    total_expenses = 0
    repayments = 0
    sim_count = 0
    real_count = 0
    item_sales_qty: Dict[str, Dict[str, Any]] = {}

    for tx in txs:
        tx_date = (ledger_repo.ensure_utc(tx.committed_at or tx.created_at) or utc_now()).date().isoformat()
        if tx_date != day_str or tx.type == "reversal":
            continue
        if tx.is_simulated:
            sim_count += 1
        else:
            real_count += 1

        if tx.type == "sale":
            cash_sales += tx.total_amount_paise
        elif tx.type == "credit_sale":
            credit_given += tx.total_amount_paise
        elif tx.type == "purchase":
            total_purchases += tx.total_amount_paise
        elif tx.type == "expense":
            total_expenses += tx.total_amount_paise
        elif tx.type == "repayment":
            repayments += tx.total_amount_paise

        if tx.type in ("sale", "credit_sale"):
            for ti in tx.items:
                key = ti.item_name
                if key not in item_sales_qty:
                    item_sales_qty[key] = {
                        "item_name": ti.item_name,
                        "unit": ti.unit,
                        "quantity": Decimal("0"),
                        "revenue_paise": 0,
                    }
                item_sales_qty[key]["quantity"] += ti.quantity
                item_sales_qty[key]["revenue_paise"] += ti.total_amount_paise

    best_selling = sorted(
        [
            {
                "item_name": v["item_name"],
                "unit": v["unit"],
                "quantity": decimal_to_str(v["quantity"]),
                "revenue_paise": v["revenue_paise"],
            }
            for v in item_sales_qty.values()
        ],
        key=lambda x: -x["revenue_paise"],
    )[:5]

    balances = get_customer_balances(db, shop_id)
    outstanding_total = sum(max(0, b.outstanding_paise) for b in balances)
    low_stock = [it for it in list_items_out(db, shop_id) if it.is_low_stock]

    return DailySummaryOut(
        shop_id=shop_id,
        date=day_str,
        total_sales_paise=cash_sales + credit_given,
        cash_sales_paise=cash_sales,
        credit_given_paise=credit_given,
        total_purchases_paise=total_purchases,
        total_expenses_paise=total_expenses,
        cash_collected_paise=cash_sales + repayments,
        outstanding_credit_paise=outstanding_total,
        best_selling_items=best_selling,
        low_stock_items=low_stock,
        simulated_count=sim_count,
        real_count=real_count,
    )


def reconcile_shop_ledger(db: Session, shop_id: str) -> ReconciliationReportOut:
    """Verify mathematical invariants across customer balances, inventory movements, items, and daily summary."""
    assert_shop_exists(db, shop_id)

    # 1. Customer balances check
    customer_discrepancies: List[Dict[str, Any]] = []
    balances = get_customer_balances(db, shop_id)
    for b in balances:
        if b.total_credit_paise - b.total_repaid_paise != b.outstanding_paise:
            customer_discrepancies.append({"customer_id": b.id, "name": b.name})

    # 2. Movement-based stock check
    inventory_discrepancies: List[Dict[str, Any]] = []
    for item in ledger_repo.list_items(db, shop_id):
        movement_sum = ledger_repo.sum_item_movements(db, shop_id, item.id)
        if movement_sum != item.stock_quantity:
            inventory_discrepancies.append(
                {
                    "item_id": item.id,
                    "name": item.name,
                    "stored_stock": decimal_to_str(item.stock_quantity),
                    "movement_sum": decimal_to_str(movement_sum),
                }
            )

    # 3. Transaction item sum check
    tx_item_discrepancies: List[Dict[str, Any]] = []
    txs = list(
        db.scalars(
            select(Transaction)
            .options(selectinload(Transaction.items))
            .where(Transaction.shop_id == shop_id, Transaction.status == "committed")
        )
    )
    for tx in txs:
        if tx.items:
            line_sum = sum(ti.total_amount_paise for ti in tx.items)
            if line_sum != tx.total_amount_paise:
                tx_item_discrepancies.append(
                    {
                        "transaction_id": tx.id,
                        "transaction_total_paise": tx.total_amount_paise,
                        "line_items_sum_paise": line_sum,
                    }
                )

    # 4. Daily summary check
    today_summary = get_daily_summary(db, shop_id)
    today_str = today_summary.date
    raw_sales = sum(
        tx.total_amount_paise
        for tx in txs
        if tx.type in ("sale", "credit_sale")
        and (ledger_repo.ensure_utc(tx.committed_at or tx.created_at) or utc_now()).date().isoformat() == today_str
    )
    summary_matches = raw_sales == today_summary.total_sales_paise

    is_ok = (
        not customer_discrepancies
        and not inventory_discrepancies
        and not tx_item_discrepancies
        and summary_matches
    )
    return ReconciliationReportOut(
        shop_id=shop_id,
        is_reconciled=is_ok,
        customer_discrepancies=customer_discrepancies,
        inventory_discrepancies=inventory_discrepancies,
        transaction_item_discrepancies=tx_item_discrepancies,
        summary_check={
            "date": today_str,
            "raw_sales_paise": raw_sales,
            "summary_total_sales_paise": today_summary.total_sales_paise,
            "matches": summary_matches,
        },
    )
