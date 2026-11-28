from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    TypeDecorator,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def new_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ExactDecimal(TypeDecorator):
    """Exact decimal column stored as canonical text to prevent float rounding drift."""

    impl = String(32)
    cache_ok = True

    def process_bind_param(self, value: Any, dialect: Any) -> Optional[str]:
        if value is None:
            return None
        dec = Decimal(str(value)).normalize()
        # Avoid scientific notation (e.g., 1E+2)
        text = format(dec, "f")
        if "." in text:
            text = text.rstrip("0").rstrip(".") or "0"
        return text

    def process_result_value(self, value: Any, dialect: Any) -> Optional[Decimal]:
        if value is None:
            return None
        return Decimal(str(value))


class Shop(Base):
    __tablename__ = "shops"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    business_type: Mapped[str] = mapped_column(String(64), nullable=False, default="kirana")
    owner_id: Mapped[str] = mapped_column(String(64), nullable=False, default="owner-demo-001")
    default_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en-IN")
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class Customer(Base):
    __tablename__ = "customers"
    __table_args__ = (Index("ix_customers_shop_name", "shop_id", "name"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class Supplier(Base):
    __tablename__ = "suppliers"
    __table_args__ = (Index("ix_suppliers_shop_name", "shop_id", "name"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    contact: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class Item(Base):
    __tablename__ = "items"
    __table_args__ = (
        Index("ix_items_shop_name", "shop_id", "name"),
        CheckConstraint("default_price_paise >= 0", name="ck_items_price_non_neg"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="General")
    unit: Mapped[str] = mapped_column(String(24), nullable=False, default="pcs")
    stock_quantity: Mapped[Decimal] = mapped_column(ExactDecimal(), nullable=False, default=Decimal("0"))
    reorder_level: Mapped[Decimal] = mapped_column(ExactDecimal(), nullable=False, default=Decimal("5"))
    default_price_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        UniqueConstraint("shop_id", "operation_id", name="uq_transactions_shop_operation"),
        Index("ix_transactions_shop_created", "shop_id", "created_at"),
        CheckConstraint("total_amount_paise >= 0", name="ck_tx_amount_non_neg"),
        CheckConstraint(
            "type IN ('sale','purchase','credit_sale','repayment','expense','reversal','adjustment')",
            name="ck_tx_type_valid",
        ),
        CheckConstraint(
            "status IN ('pending_confirmation','confirmed','committed','cancelled','reversed')",
            name="ck_tx_status_valid",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    operation_id: Mapped[str] = mapped_column(String(128), nullable=False)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    type: Mapped[str] = mapped_column(String(32), nullable=False)
    customer_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    supplier_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("suppliers.id", ondelete="SET NULL"), nullable=True
    )
    parent_transaction_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="committed")
    total_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(32), nullable=False, default="cash")
    raw_utterance: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en-IN")
    source_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="manual")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    committed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    device_id: Mapped[str] = mapped_column(String(64), nullable=False, default="web-browser")

    items: Mapped[list["TransactionItem"]] = relationship(
        "TransactionItem", back_populates="transaction", cascade="all, delete-orphan"
    )
    revisions: Mapped[list["TransactionRevision"]] = relationship(
        "TransactionRevision",
        foreign_keys="TransactionRevision.transaction_id",
        back_populates="transaction",
        cascade="all, delete-orphan",
    )


class TransactionItem(Base):
    __tablename__ = "transaction_items"
    __table_args__ = (
        CheckConstraint("unit_price_paise >= 0", name="ck_tx_item_unit_price_non_neg"),
        CheckConstraint("total_amount_paise >= 0", name="ck_tx_item_total_non_neg"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    transaction_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("transactions.id", ondelete="CASCADE"), nullable=False
    )
    item_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("items.id", ondelete="SET NULL"), nullable=True
    )
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(ExactDecimal(), nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False, default="pcs")
    unit_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    total_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)

    transaction: Mapped[Transaction] = relationship("Transaction", back_populates="items")


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    __table_args__ = (Index("ix_inv_movements_shop_item", "shop_id", "item_id"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    item_id: Mapped[str] = mapped_column(String(64), ForeignKey("items.id", ondelete="CASCADE"), nullable=False)
    transaction_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True
    )
    movement_type: Mapped[str] = mapped_column(String(32), nullable=False)
    quantity_delta: Mapped[Decimal] = mapped_column(ExactDecimal(), nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class TransactionRevision(Base):
    __tablename__ = "transaction_revisions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    transaction_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("transactions.id", ondelete="CASCADE"), nullable=False
    )
    replacement_transaction_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    previous_values: Mapped[dict] = mapped_column(JSON, nullable=False)
    revised_values: Mapped[dict] = mapped_column(JSON, nullable=False)
    raw_utterance: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    confidence: Mapped[Optional[float]] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    created_by: Mapped[str] = mapped_column(String(64), nullable=False, default="owner-demo-001")

    transaction: Mapped[Transaction] = relationship(
        "Transaction", foreign_keys=[transaction_id], back_populates="revisions"
    )


class Reminder(Base):
    __tablename__ = "reminders"
    __table_args__ = (
        CheckConstraint("status IN ('draft','approved','cancelled')", name="ck_reminder_status_valid"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    customer_id: Mapped[str] = mapped_column(String(64), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False)
    draft_text: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en-IN")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft")
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class SupplierQuote(Base):
    __tablename__ = "supplier_quotes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False)
    item_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("items.id", ondelete="SET NULL"), nullable=True
    )
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    quantity_slab: Mapped[int] = mapped_column(Integer, nullable=False)
    individual_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class GroupOrder(Base):
    __tablename__ = "group_orders"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    item_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("items.id", ondelete="SET NULL"), nullable=True
    )
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    requested_quantity: Mapped[Decimal] = mapped_column(ExactDecimal(), nullable=False)
    pooled_quantity: Mapped[Decimal] = mapped_column(ExactDecimal(), nullable=False)
    individual_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    quoted_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_savings_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    participating_shops_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="simulated_draft")
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class SyncOperation(Base):
    __tablename__ = "sync_operations"
    __table_args__ = (
        UniqueConstraint("shop_id", "operation_id", name="uq_sync_shop_operation"),
        Index("ix_sync_shop_op", "shop_id", "operation_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    operation_id: Mapped[str] = mapped_column(String(128), nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, default="owner-demo-001")
    device_id: Mapped[str] = mapped_column(String(64), nullable=False, default="web-browser")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="committed")
    response_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    client_event_time: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    server_commit_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class VoiceContextSession(Base):
    __tablename__ = "voice_context_sessions"
    __table_args__ = (UniqueConstraint("shop_id", "session_id", name="uq_voice_shop_session"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, default="default")
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en-IN")
    pending_command_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    pending_command_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    clarifying_state_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    last_committed_tx_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class ShopDialectAlias(Base):
    """Per-shop self-learned dialect / local slang mappings from user corrections or voice teaching."""

    __tablename__ = "shop_dialect_aliases"
    __table_args__ = (
        UniqueConstraint("shop_id", "alias_phrase", name="uq_shop_dialect_alias"),
        Index("ix_dialect_shop", "shop_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    alias_phrase: Mapped[str] = mapped_column(String(160), nullable=False)
    target_type: Mapped[str] = mapped_column(String(24), nullable=False, default="item")
    canonical_value: Mapped[str] = mapped_column(String(160), nullable=False)
    usage_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    source: Mapped[str] = mapped_column(String(32), nullable=False, default="user_correction")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class PaymentAccount(Base):
    """Linked merchant UPI / Bank Soundbox webhook configuration (prototype sandbox)."""

    __tablename__ = "payment_accounts"
    __table_args__ = (UniqueConstraint("shop_id", name="uq_payment_account_shop"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(64), nullable=False, default="PhonePe Business")
    bank_name: Mapped[str] = mapped_column(String(120), nullable=False, default="State Bank of India")
    account_masked: Mapped[str] = mapped_column(String(32), nullable=False, default="•••• 4821")
    upi_id: Mapped[str] = mapped_column(String(120), nullable=False, default="srilakshmi.kirana@ybl")
    soundbox_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    soundbox_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en-IN")
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class IncomingPaymentEvent(Base):
    """Incoming UPI payment webhook notification (Smart Soundbox feed)."""

    __tablename__ = "incoming_payment_events"
    __table_args__ = (
        UniqueConstraint("shop_id", "utr_reference", name="uq_payment_utr_shop"),
        CheckConstraint("amount_paise > 0", name="ck_payment_amount_pos"),
        Index("ix_incoming_pay_shop", "shop_id", "received_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    utr_reference: Mapped[str] = mapped_column(String(64), nullable=False)
    provider: Mapped[str] = mapped_column(String(64), nullable=False, default="PhonePe")
    payer_name: Mapped[str] = mapped_column(String(160), nullable=False)
    payer_vpa: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    matched_customer_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending_review")
    linked_transaction_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True
    )
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class OtpChallenge(Base):
    """Short-lived rate-limited Phone + OTP verification challenge (salted HMAC-SHA256 hash only)."""

    __tablename__ = "otp_challenges"
    __table_args__ = (Index("ix_otp_phone_created", "phone_e164", "created_at"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    phone_e164: Mapped[str] = mapped_column(String(20), nullable=False)
    otp_salt: Mapped[str] = mapped_column(String(64), nullable=False)
    otp_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class ShopAuthSession(Base):
    """Verified shopkeeper session backed by hashed opaque token (stored in Keystore/Keychain on mobile)."""

    __tablename__ = "shop_auth_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    shop_id: Mapped[str] = mapped_column(String(64), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    phone_e164: Mapped[str] = mapped_column(String(20), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
