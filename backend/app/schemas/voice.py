from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class ConfidenceBreakdown(BaseModel):
    speech_recognition: Optional[float] = Field(
        default=None, description="Provided by STT provider; null if unavailable."
    )
    intent: Optional[float] = Field(
        default=None, description="Intent extraction confidence; null if unavailable."
    )
    entity_extraction: Optional[float] = Field(
        default=None, description="Entity extraction confidence; null if unavailable."
    )
    source: str = "deterministic_rule_parser"


class ExtractedCommand(BaseModel):
    """Structured command produced by extract(utterance, business_config, context)."""

    intent: Literal[
        "sale",
        "purchase",
        "credit_sale",
        "repayment",
        "expense",
        "correction",
        "confirm",
        "reject",
        "query_top_debtors",
        "query_customer_balance",
        "query_unpaid_customers",
        "query_daily_sales",
        "query_pending_credit",
        "query_top_selling",
        "query_daily_expenses",
        "query_daily_collections",
        "query_low_stock",
        "query_item_stock",
        "query_last_transaction",
        "query_general",
        "create_reminder",
        "learn_alias",
        "update_item_price",
        "unknown",
    ]
    language: str = "en-IN"
    customer: Optional[str] = None
    supplier: Optional[str] = None
    item: Optional[str] = None
    alias_phrase: Optional[str] = None
    alias_target_type: Optional[Literal["item", "customer"]] = None
    quantity: Optional[Decimal] = None
    unit: Optional[str] = None
    unit_price_paise: Optional[int] = None
    total_amount_paise: Optional[int] = None
    payment_method: str = "cash"
    notes: Optional[str] = None
    confidence: ConfidenceBreakdown = Field(default_factory=ConfidenceBreakdown)
    missing_fields: List[str] = Field(default_factory=list)
    requires_confirmation: bool = True
    is_query: bool = False
    raw_utterance: str = ""
    extractor_used: str = "deterministic_rule_parser"


class VoiceInterpretRequest(BaseModel):
    shop_id: str = "demo-kirana-001"
    session_id: str = "default"
    utterance: str = Field(min_length=1, max_length=500)
    language: str = "en-IN"
    output_language: Optional[str] = None
    processing_mode: Literal["automatic", "online", "offline"] = "automatic"
    input_source: Literal["online_voice", "offline_voice", "external_dictation", "manual_entry"] = "manual_entry"
    speech_confidence: Optional[float] = None


class VoiceConfirmRequest(BaseModel):
    shop_id: str = "demo-kirana-001"
    session_id: str = "default"
    operation_id: str = Field(min_length=8, max_length=128)
    command_hash: str = Field(min_length=16, max_length=128)
    decision: Literal["confirm", "cancel"]
    device_id: str = "web-browser"
    client_event_time: Optional[datetime] = None
    edited_command: Optional[ExtractedCommand] = None


class VoicePipelineResponse(BaseModel):
    state: Literal[
        "clarifying",
        "awaiting_confirmation",
        "committed",
        "cancelled",
        "query_answered",
        "error",
    ]
    language: str
    command: Optional[ExtractedCommand] = None
    command_hash: Optional[str] = None
    clarification_question: Optional[str] = None
    readback_text: str
    response_text: str
    transaction: Optional[Dict[str, Any]] = None
    query_result: Optional[Any] = None
    reminder: Optional[Dict[str, Any]] = None
    idempotent_replay: bool = False
    extractor_mode: str = "deterministic_rule_parser"
    llm_notice: str = ""
