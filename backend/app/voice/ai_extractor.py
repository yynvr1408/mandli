from __future__ import annotations

import json
import logging
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict

import httpx

from app.core.business_config import BusinessConfig
from app.core.config import get_settings
from app.schemas.voice import ConfidenceBreakdown, ExtractedCommand
from app.voice.rule_parser import parse_with_rules

logger = logging.getLogger("mandli.ai")


def _build_extraction_prompt(utterance: str, business_config: BusinessConfig, context: Dict[str, Any]) -> str:
    return (
        "You are an extraction parser for Mandli, an Indian voice business ledger. "
        "Extract ONLY structured JSON matching ExtractedCommand fields: "
        "intent (sale, purchase, credit_sale, repayment, expense, correction, confirm, reject, "
        "query_top_debtors, query_customer_balance, query_unpaid_customers, query_daily_sales, "
        "query_pending_credit, query_top_selling, query_daily_expenses, query_daily_collections, "
        "query_low_stock, query_item_stock, query_last_transaction, query_general, "
        "create_reminder, learn_alias, update_item_price, unknown), "
        "language, customer, supplier, item, quantity, unit, unit_price_paise (integer paise), "
        "total_amount_paise (integer paise), payment_method, notes, missing_fields. "
        "Important rule: If the merchant is asking ANY question, summary request, history lookup "
        "('what is the last sale transaction', 'yesterday sales', 'profit', 'how much is sugar'), greeting, "
        "help, or bare name/item check ('Ramesh', 'sugar'), classify as query_last_transaction or "
        "query_general (never misclassify a question as a new sale or expense). "
        "For query_last_transaction, put the optional transaction type filter in notes "
        "('sale', 'credit_sale', 'purchase', 'expense', 'repayment', or 'all'). "
        f"Business type: {business_config.display_name}. "
        f"Known customers: {context.get('customer_names', [])}. "
        f"Known items: {context.get('item_names', [])[:25]}. "
        f"Learned shop dialect aliases: {context.get('learned_item_aliases', {})}. "
        "Never guess missing values. Return valid JSON only.\n\n"
        f"Utterance: {utterance}"
    )


def _call_llm_provider(prompt: str, provider: str, api_key: str, model: str) -> Dict[str, Any]:
    timeout = httpx.Timeout(8.0)
    if provider == "openai":
        chosen_model = model or "gpt-4o-mini"
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={
                    "model": chosen_model,
                    "response_format": {"type": "json_object"},
                    "temperature": 0,
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            return json.loads(content)

    if provider == "groq":
        chosen_model = model or "qwen/qwen3.8-27b"
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={
                    "model": chosen_model,
                    "response_format": {"type": "json_object"},
                    "temperature": 0,
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            return json.loads(content)

    if provider == "gemini":
        chosen_model = model or "gemini-3.5-flash-lite"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{chosen_model}:generateContent?key={api_key}"
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0},
                },
            )
            resp.raise_for_status()
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)

    raise ValueError(f"Unsupported LLM provider: {provider}")


def extract(
    utterance: str,
    business_config: BusinessConfig,
    context: Dict[str, Any],
) -> ExtractedCommand:
    """
    Priority-aligned structured command extractor:
    1. Deterministic local multilingual rule parser runs first (0ms, works offline).
    2. For messy/colloquial speech, tries Fast Counter AI first (`groq` Qwen 3.8 27B)
       with automatic fallback to `gemini` (Gemini 3.5 Flash Lite) before returning rules.
    3. All monetary totals are recomputed deterministically in integer paise.
    """
    rule_cmd = parse_with_rules(utterance, business_config, context)
    settings = get_settings()
    chain = settings.fast_llm_chain

    if not chain:
        return rule_cmd

    if rule_cmd.intent not in ("unknown", "query_general") and (rule_cmd.confidence.intent or 0) >= 0.85:
        return rule_cmd

    prompt = _build_extraction_prompt(utterance, business_config, context)
    for provider, api_key, model in chain:
        try:
            raw_json = _call_llm_provider(prompt, provider, api_key, model)
            raw_json["raw_utterance"] = utterance
            raw_json["extractor_used"] = f"llm:{provider}"
            cmd = ExtractedCommand.model_validate(raw_json)

            if cmd.quantity is not None and cmd.unit_price_paise is not None:
                cmd.total_amount_paise = int(
                    (Decimal(str(cmd.quantity)) * Decimal(int(cmd.unit_price_paise))).quantize(
                        Decimal("1"), rounding=ROUND_HALF_UP
                    )
                )
            cmd.confidence = ConfidenceBreakdown(
                speech_recognition=context.get("speech_confidence"),
                intent=cmd.confidence.intent,
                entity_extraction=cmd.confidence.entity_extraction,
                source=f"llm:{provider}",
            )
            cmd.requires_confirmation = not cmd.intent.startswith("query_") and cmd.intent not in ("confirm", "reject")
            cmd.is_query = cmd.intent.startswith("query_")
            return cmd
        except Exception as exc:
            logger.warning("LLM extractor (%s) failed (%s); trying next fallback.", provider, type(exc).__name__)

    return rule_cmd
