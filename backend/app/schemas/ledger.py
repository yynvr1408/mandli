from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class TransactionItemInput(BaseModel):
    item_id: Optional[str] = None
    item_name: str
    quantity: Decimal = Field(gt=Decimal("0"))
    unit: str = "pcs"
    unit_price_paise: int = Field(ge=0)


class CommitTransactionRequest(BaseModel):
    operation_id: str = Field(min_length=8, max_length=128)
    schema_version: int = 1
    shop_id: str = "demo-kirana-001"
    user_id: str = "owner-demo-001"
    device_id: str = "web-browser"
    client_event_time: Optional[datetime] = None
    type: Literal["sale", "purchase", "credit_sale", "repayment", "expense", "adjustment"]
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    supplier_id: Optional[str] = None
    supplier_name: Optional[str] = None
    total_amount_paise: Optional[int] = Field(default=None, ge=0)
    payment_method: str = "cash"
    raw_utterance: Optional[str] = None
    language: str = "en-IN"
    source_mode: str = "manual"
    notes: Optional[str] = None
    items: List[TransactionItemInput] = Field(default_factory=list)


class ReviseTransactionRequest(BaseModel):
    operation_id: str = Field(min_length=8, max_length=128)
    shop_id: str = "demo-kirana-001"
    user_id: str = "owner-demo-001"
    device_id: str = "web-browser"
    raw_utterance: Optional[str] = None
    reason: str = "User correction"
    confidence: Optional[float] = None
    new_quantity: Optional[Decimal] = Field(default=None, gt=Decimal("0"))
    new_unit_price_paise: Optional[int] = Field(default=None, ge=0)
    new_total_amount_paise: Optional[int] = Field(default=None, ge=0)
    new_customer_name: Optional[str] = None
    new_notes: Optional[str] = None


class TransactionItemOut(BaseModel):
    id: str
    item_id: Optional[str]
    item_name: str
    quantity: str
    unit: str
    unit_price_paise: int
    total_amount_paise: int


class RevisionOut(BaseModel):
    id: str
    transaction_id: str
    replacement_transaction_id: Optional[str]
    revision_number: int
    previous_values: Dict[str, Any]
    revised_values: Dict[str, Any]
    raw_utterance: Optional[str]
    reason: str
    confidence: Optional[float]
    created_at: datetime
    created_by: str


class TransactionOut(BaseModel):
    id: str
    operation_id: str
    shop_id: str
    type: str
    customer_id: Optional[str]
    customer_name: Optional[str] = None
    supplier_id: Optional[str]
    supplier_name: Optional[str] = None
    parent_transaction_id: Optional[str]
    status: str
    total_amount_paise: int
    payment_method: str
    raw_utterance: Optional[str]
    language: str
    source_mode: str
    notes: Optional[str]
    is_simulated: bool
    created_at: datetime
    committed_at: Optional[datetime]
    device_id: str
    items: List[TransactionItemOut] = Field(default_factory=list)
    revisions: List[RevisionOut] = Field(default_factory=list)


class CustomerBalanceOut(BaseModel):
    id: str
    shop_id: str
    name: str
    phone: Optional[str]
    notes: Optional[str]
    is_simulated: bool
    total_credit_paise: int
    total_repaid_paise: int
    outstanding_paise: int
    oldest_unpaid_at: Optional[datetime]
    created_at: datetime


class CustomerCreateRequest(BaseModel):
    shop_id: str = "demo-kirana-001"
    name: str = Field(min_length=1, max_length=160)
    phone: Optional[str] = None
    notes: Optional[str] = None


class ItemOut(BaseModel):
    id: str
    shop_id: str
    name: str
    category: str
    unit: str
    stock_quantity: str
    reorder_level: str
    default_price_paise: int
    is_low_stock: bool
    is_simulated: bool


class ItemStockAdjustmentRequest(BaseModel):
    shop_id: str = "demo-kirana-001"
    quantity_delta: Decimal
    reason: str = "Manual stock adjustment"


class ItemCreateRequest(BaseModel):
    shop_id: str = "demo-kirana-001"
    name: str = Field(min_length=1, max_length=160)
    category: str = "General"
    unit: str = "pcs"
    stock_quantity: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    reorder_level: Decimal = Field(default=Decimal("5"), ge=Decimal("0"))
    default_price_paise: int = Field(default=0, ge=0)


class ReminderCreateRequest(BaseModel):
    shop_id: str = "demo-kirana-001"
    customer_id: str
    language: str = "en-IN"
    custom_text: Optional[str] = None


class ReminderOut(BaseModel):
    id: str
    shop_id: str
    customer_id: str
    customer_name: str
    outstanding_paise: int
    draft_text: str
    language: str
    status: str
    is_simulated: bool
    created_at: datetime
    approved_at: Optional[datetime]
    auto_send_enabled: bool = False
    delivery_notice: str = "Prepared draft only. Mandli never sends messages automatically."


class DailySummaryOut(BaseModel):
    shop_id: str
    date: str
    total_sales_paise: int
    cash_sales_paise: int
    credit_given_paise: int
    total_purchases_paise: int
    total_expenses_paise: int
    cash_collected_paise: int
    outstanding_credit_paise: int
    best_selling_items: List[Dict[str, Any]]
    low_stock_items: List[ItemOut]
    simulated_count: int
    real_count: int


class ReconciliationReportOut(BaseModel):
    shop_id: str
    is_reconciled: bool
    customer_discrepancies: List[Dict[str, Any]]
    inventory_discrepancies: List[Dict[str, Any]]
    transaction_item_discrepancies: List[Dict[str, Any]]
    summary_check: Dict[str, Any]
