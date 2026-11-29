from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.business_config import BusinessConfigLoader
from app.core.config import get_settings
from app.core.security import assert_shop_exists, sanitize_utterance
from app.models.entities import Transaction, VoiceContextSession, utc_now
from app.repositories import ledger_repo
from app.schemas.ledger import CommitTransactionRequest, ReviseTransactionRequest, TransactionItemInput
from app.schemas.voice import (
    ExtractedCommand,
    VoiceConfirmRequest,
    VoiceInterpretRequest,
    VoicePipelineResponse,
)
from app.services import dialect_service, ledger_service, query_service, reminder_service, response_engine
from app.services.idempotency import compute_payload_hash
from app.voice.ai_extractor import extract


def compute_command_hash(cmd: ExtractedCommand) -> str:
    """Bind user confirmation to the exact normalized structured command."""
    return compute_payload_hash(
        {
            "intent": cmd.intent,
            "customer": cmd.customer,
            "supplier": cmd.supplier,
            "item": cmd.item,
            "quantity": ledger_service.decimal_to_str(cmd.quantity) if cmd.quantity is not None else None,
            "unit": cmd.unit,
            "unit_price_paise": cmd.unit_price_paise,
            "total_amount_paise": cmd.total_amount_paise,
            "payment_method": cmd.payment_method,
            "notes": cmd.notes,
        }
    )


def _get_or_create_session(db: Session, shop_id: str, session_id: str, language: str) -> VoiceContextSession:
    session = db.scalar(
        select(VoiceContextSession).where(
            VoiceContextSession.shop_id == shop_id,
            VoiceContextSession.session_id == session_id,
        )
    )
    if session is None:
        session = VoiceContextSession(
            shop_id=shop_id,
            session_id=session_id,
            language=language,
            updated_at=utc_now(),
        )
        db.add(session)
        db.flush()
    return session


def _build_context(db: Session, shop_id: str, session: VoiceContextSession, req: VoiceInterpretRequest) -> Dict[str, Any]:
    customers = ledger_repo.list_customers(db, shop_id)
    items = ledger_repo.list_items(db, shop_id)
    alias_maps = dialect_service.get_alias_maps(db, shop_id)
    last_tx_meta: Optional[Dict[str, Any]] = None
    if session.last_committed_tx_id:
        last_tx = ledger_repo.get_transaction_detail(db, session.last_committed_tx_id)
        if last_tx:
            last_tx_meta = {
                "id": last_tx.id,
                "type": last_tx.type,
                "has_items": bool(last_tx.items),
            }
    return {
        "language": req.language,
        "speech_confidence": req.speech_confidence,
        "customer_names": [c.name for c in customers],
        "item_names": [it.name for it in items],
        "learned_item_aliases": alias_maps["items"],
        "learned_customer_aliases": alias_maps["customers"],
        "item_defaults": {
            it.name.lower(): {"unit": it.unit, "default_price_paise": it.default_price_paise}
            for it in items
        },
        "has_pending_confirmation": bool(session.pending_command_json),
        "clarifying_state": session.clarifying_state_json,
        "last_committed_tx": last_tx_meta,
    }


def interpret_utterance(db: Session, req: VoiceInterpretRequest) -> VoicePipelineResponse:
    """
    Execute the pipeline up to CLARIFY / QUERY / READ BACK -> AWAITING_CONFIRMATION.
    Never commits a financial transaction without explicit confirmation.
    """
    shop = assert_shop_exists(db, req.shop_id)
    settings = get_settings()
    utterance = sanitize_utterance(req.utterance)
    config = BusinessConfigLoader().load(shop.business_type)
    session = _get_or_create_session(db, req.shop_id, req.session_id, req.language)
    context = _build_context(db, req.shop_id, session, req)

    cmd = extract(utterance, config, context)
    lang = (req.output_language or cmd.language or req.language or "en-IN").strip()
    cmd.language = lang

    # Handle spoken cancellation ("No.")
    if cmd.intent == "reject":
        session.pending_command_json = None
        session.pending_command_hash = None
        session.clarifying_state_json = None
        session.updated_at = utc_now()
        db.commit()
        msg = response_engine.build_cancellation_response(lang)
        return VoicePipelineResponse(
            state="cancelled",
            language=lang,
            command=cmd,
            readback_text=msg,
            response_text=msg,
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    # Handle spoken confirmation ("Yes.") when a command is awaiting confirmation
    if cmd.intent == "confirm" and session.pending_command_json and session.pending_command_hash:
        return confirm_pending_command(
            db,
            VoiceConfirmRequest(
                shop_id=req.shop_id,
                session_id=req.session_id,
                operation_id=str(uuid.uuid4()),
                command_hash=session.pending_command_hash,
                decision="confirm",
            ),
        )

    # Handle read-only spoken database queries
    if cmd.is_query:
        session.clarifying_state_json = None
        db.commit()
        q_res = query_service.answer_spoken_query(
            db,
            shop_id=req.shop_id,
            intent=cmd.intent,
            language=lang,
            customer_name=cmd.customer,
            item_name=cmd.item,
            utterance=utterance,
            notes=cmd.notes,
        )
        return VoicePipelineResponse(
            state="query_answered",
            language=lang,
            command=cmd,
            readback_text=q_res["response_text"],
            response_text=q_res["response_text"],
            query_result=q_res,
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    # Clarification required if fields are missing or intent is unknown
    if cmd.missing_fields or cmd.intent == "unknown":
        if cmd.intent != "unknown":
            session.clarifying_state_json = cmd.model_dump(mode="json")
        else:
            session.clarifying_state_json = None
        session.pending_command_json = None
        session.pending_command_hash = None
        session.updated_at = utc_now()
        db.commit()
        question = response_engine.build_clarification_question(cmd.missing_fields, cmd.intent, lang)
        return VoicePipelineResponse(
            state="clarifying",
            language=lang,
            command=cmd,
            clarification_question=question,
            readback_text=question,
            response_text=question,
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    # For correction, enrich preview total from last committed transaction if only quantity changed
    if cmd.intent == "correction":
        target_tx = _find_target_tx_for_correction(db, req.shop_id, session)
        if target_tx and target_tx.items:
            first_item = target_tx.items[0]
            if not cmd.item:
                cmd.item = first_item.item_name
            if not cmd.unit:
                cmd.unit = first_item.unit
            if cmd.quantity is not None and cmd.total_amount_paise is None:
                cmd.unit_price_paise = first_item.unit_price_paise
                cmd.total_amount_paise = ledger_service.compute_line_total_paise(
                    cmd.quantity, first_item.unit_price_paise
                )

    # Clear clarifying state, save bound pending command for explicit confirmation
    cmd_hash = compute_command_hash(cmd)
    session.clarifying_state_json = None
    session.pending_command_json = cmd.model_dump(mode="json")
    session.pending_command_hash = cmd_hash
    session.language = lang
    session.updated_at = utc_now()
    db.commit()

    readback = response_engine.build_readback(cmd, lang)
    return VoicePipelineResponse(
        state="awaiting_confirmation",
        language=lang,
        command=cmd,
        command_hash=cmd_hash,
        readback_text=readback,
        response_text=readback,
        extractor_mode=settings.active_extractor_mode,
        llm_notice=settings.llm_status_message,
    )


def confirm_pending_command(db: Session, req: VoiceConfirmRequest) -> VoicePipelineResponse:
    """
    Commit or cancel an operation ONLY when confirmation matches the exact structured command.
    If the user edited the command in the 'What I Understood' card, recompute deterministic math.
    """
    assert_shop_exists(db, req.shop_id)
    settings = get_settings()
    session = _get_or_create_session(db, req.shop_id, req.session_id, "en-IN")
    lang = session.language or "en-IN"

    if req.decision == "cancel":
        session.pending_command_json = None
        session.pending_command_hash = None
        session.clarifying_state_json = None
        session.updated_at = utc_now()
        db.commit()
        msg = response_engine.build_cancellation_response(lang)
        return VoicePipelineResponse(
            state="cancelled",
            language=lang,
            readback_text=msg,
            response_text=msg,
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    # Resolve active command (either exact match to pending hash or explicitly edited command)
    if req.edited_command is not None:
        cmd = req.edited_command
        # Recompute deterministic total if quantity & unit_price exist
        if cmd.quantity is not None and cmd.unit_price_paise is not None and cmd.unit_price_paise > 0:
            cmd.total_amount_paise = ledger_service.compute_line_total_paise(
                cmd.quantity, cmd.unit_price_paise
            )
        # Self-learn dialect alias when shopkeeper manually fixes item or customer name
        if session.pending_command_json:
            prev_cmd = ExtractedCommand.model_validate(session.pending_command_json)
            dialect_service.auto_learn_from_edit(
                db,
                shop_id=req.shop_id,
                raw_utterance=prev_cmd.raw_utterance,
                original_item=prev_cmd.item,
                edited_item=cmd.item,
                original_customer=prev_cmd.customer,
                edited_customer=cmd.customer,
            )
    else:
        if not session.pending_command_json or not session.pending_command_hash:
            msg = "No pending transaction awaiting confirmation."
            return VoicePipelineResponse(
                state="error",
                language=lang,
                readback_text=msg,
                response_text=msg,
                extractor_mode=settings.active_extractor_mode,
                llm_notice=settings.llm_status_message,
            )
        if req.command_hash != session.pending_command_hash:
            msg = "Confirmation does not match the current structured command. Please review and confirm again."
            return VoicePipelineResponse(
                state="error",
                language=lang,
                readback_text=msg,
                response_text=msg,
                extractor_mode=settings.active_extractor_mode,
                llm_notice=settings.llm_status_message,
            )
        cmd = ExtractedCommand.model_validate(session.pending_command_json)

    lang = cmd.language or lang

    # Execute reminder creation (draft only, never sent)
    if cmd.intent == "learn_alias":
        target = cmd.item or cmd.customer or ""
        t_type = cmd.alias_target_type or ("customer" if cmd.customer and not cmd.item else "item")
        dialect_service.learn_alias(
            db,
            shop_id=req.shop_id,
            alias_phrase=cmd.alias_phrase or "",
            target_type=t_type,
            canonical_value=target,
            source="voice_teach",
        )
        session.pending_command_json = None
        session.pending_command_hash = None
        session.updated_at = utc_now()
        db.commit()
        msg = response_engine.build_commit_response(
            intent="learn_alias",
            total_amount_paise=0,
            language=lang,
        ).replace("''", f"'{cmd.alias_phrase or ''}'")
        # Rebuild directly with exact cmd fields
        if lang.startswith("hi"):
            msg = f"सीख लिया! अब से '{cmd.alias_phrase}' का मतलब '{target}' समझा जाएगा।"
        elif lang.startswith("te"):
            msg = f"నేర్చుకున్నాను! ఇకపై '{cmd.alias_phrase}' అంటే '{target}' అని గుర్తుపెట్టుకుంటాను."
        else:
            msg = f"Learned! From now on, '{cmd.alias_phrase}' maps to '{target}'."
        return VoicePipelineResponse(
            state="committed",
            language=lang,
            command=cmd,
            readback_text=msg,
            response_text=msg,
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    if cmd.intent == "update_item_price":
        found_item = ledger_repo.find_item_by_name(db, req.shop_id, cmd.item or "")
        if found_item is None:
            msg = f"Item '{cmd.item}' was not found in your catalog."
            return VoicePipelineResponse(
                state="error",
                language=lang,
                readback_text=msg,
                response_text=msg,
                extractor_mode=settings.active_extractor_mode,
                llm_notice=settings.llm_status_message,
            )
        new_price = int(cmd.total_amount_paise or cmd.unit_price_paise or 0)
        found_item.default_price_paise = new_price
        session.pending_command_json = None
        session.pending_command_hash = None
        session.updated_at = utc_now()
        db.commit()
        msg = response_engine.build_commit_response(
            intent="update_item_price",
            total_amount_paise=new_price,
            language=lang,
            item_name=found_item.name,
        )
        return VoicePipelineResponse(
            state="committed",
            language=lang,
            command=cmd,
            readback_text=msg,
            response_text=msg,
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    if cmd.intent == "create_reminder":
        cust = ledger_repo.find_customer_by_name(db, req.shop_id, cmd.customer or "")
        if cust is None:
            msg = response_engine.pick_lang(
                lang,
                en=f"Customer '{cmd.customer}' was not found.",
                hi=f"ग्राहक '{cmd.customer}' खाते में नहीं मिला।",
                te=f"'{cmd.customer}' అనే కస్టమర్ మీ ఖాతాలో కనబడలేదు.",
            )
            return VoicePipelineResponse(
                state="error",
                language=lang,
                readback_text=msg,
                response_text=msg,
                extractor_mode=settings.active_extractor_mode,
                llm_notice=settings.llm_status_message,
            )
        rem = reminder_service.create_draft_reminder(
            db, shop_id=req.shop_id, customer_id=cust.id, language=lang
        )
        session.pending_command_json = None
        session.pending_command_hash = None
        db.commit()
        msg = response_engine.pick_lang(
            lang,
            en=f"Draft reminder created for {cust.name}. Approve it in Udhaar to copy or play voice.",
            hi=f"{cust.name} के लिए रिमाइंडर ड्राफ्ट बन गया है। उधार पेज से इसे मंज़ूरी दें।",
            te=f"{cust.name} కోసం రిమైండర్ డ్రాఫ్ట్ తయారైంది. బాకీ పేజీలో ఆమోదించండి.",
        )
        return VoicePipelineResponse(
            state="committed",
            language=lang,
            command=cmd,
            readback_text=msg,
            response_text=msg,
            reminder=rem.model_dump(mode="json"),
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    # Execute correction/revision on the last committed transaction
    if cmd.intent == "correction":
        target_tx = _find_target_tx_for_correction(db, req.shop_id, session)
        if target_tx is None:
            msg = response_engine.pick_lang(
                lang,
                en="No recent committed transaction found to revise.",
                hi="सुधार करने के लिए कोई पिछला लेनदेन नहीं मिला।",
                te="సవరించడానికి ఇటీవలి లావాదేవీ ఏదీ కనబడలేదు.",
            )
            return VoicePipelineResponse(
                state="error",
                language=lang,
                readback_text=msg,
                response_text=msg,
                extractor_mode=settings.active_extractor_mode,
                llm_notice=settings.llm_status_message,
            )
        rev_res = ledger_service.revise_transaction(
            db,
            target_tx.id,
            ReviseTransactionRequest(
                operation_id=req.operation_id,
                shop_id=req.shop_id,
                device_id=req.device_id,
                raw_utterance=cmd.raw_utterance,
                reason="Voice correction confirmed by shopkeeper",
                confidence=cmd.confidence.intent,
                new_quantity=cmd.quantity,
                new_unit_price_paise=cmd.unit_price_paise,
                new_total_amount_paise=cmd.total_amount_paise,
                new_customer_name=cmd.customer,
            ),
        )
        revised_tx = rev_res["revised_transaction"]
        session.last_committed_tx_id = revised_tx["id"]
        session.pending_command_json = None
        session.pending_command_hash = None
        db.commit()
        msg = response_engine.build_commit_response(
            intent="correction",
            total_amount_paise=revised_tx["total_amount_paise"],
            language=lang,
        )
        return VoicePipelineResponse(
            state="committed",
            language=lang,
            command=cmd,
            readback_text=msg,
            response_text=msg,
            transaction=revised_tx,
            idempotent_replay=bool(rev_res.get("idempotent_replay")),
            extractor_mode=settings.active_extractor_mode,
            llm_notice=settings.llm_status_message,
        )

    # Standard financial transaction commit (sale, purchase, credit_sale, repayment, expense)
    items_input = []
    if cmd.item and cmd.quantity is not None and cmd.quantity > Decimal("0"):
        items_input.append(
            TransactionItemInput(
                item_name=cmd.item,
                quantity=cmd.quantity,
                unit=cmd.unit or "pcs",
                unit_price_paise=cmd.unit_price_paise or 0,
            )
        )

    commit_res = ledger_service.commit_transaction(
        db,
        CommitTransactionRequest(
            operation_id=req.operation_id,
            shop_id=req.shop_id,
            device_id=req.device_id,
            client_event_time=req.client_event_time,
            type=cmd.intent,  # type: ignore[arg-type]
            customer_name=cmd.customer,
            supplier_name=cmd.supplier,
            total_amount_paise=cmd.total_amount_paise,
            payment_method=cmd.payment_method,
            raw_utterance=cmd.raw_utterance,
            language=lang,
            source_mode="voice",
            notes=cmd.notes,
            items=items_input,
        ),
    )

    tx_data = commit_res["transaction"]
    session.last_committed_tx_id = tx_data["id"]
    session.pending_command_json = None
    session.pending_command_hash = None
    session.updated_at = utc_now()
    db.commit()

    # Fetch updated customer balance / stock for informative readback
    new_balance_paise = None
    if tx_data.get("customer_id"):
        for bal in ledger_service.get_customer_balances(db, req.shop_id):
            if bal.id == tx_data["customer_id"]:
                new_balance_paise = bal.outstanding_paise
                break

    new_stock_str = None
    item_name = None
    item_unit = None
    if tx_data.get("items"):
        first_ti = tx_data["items"][0]
        item_name = first_ti.get("item_name")
        item_unit = first_ti.get("unit")
        if first_ti.get("item_id"):
            for it in ledger_service.list_items_out(db, req.shop_id):
                if it.id == first_ti["item_id"]:
                    new_stock_str = it.stock_quantity
                    break

    msg = response_engine.build_commit_response(
        intent=cmd.intent,
        total_amount_paise=tx_data["total_amount_paise"],
        language=lang,
        customer_name=tx_data.get("customer_name") or cmd.customer,
        new_balance_paise=new_balance_paise,
        item_name=item_name,
        new_stock_str=new_stock_str,
        unit=item_unit,
    )
    return VoicePipelineResponse(
        state="committed",
        language=lang,
        command=cmd,
        readback_text=msg,
        response_text=msg,
        transaction=tx_data,
        idempotent_replay=bool(commit_res.get("idempotent_replay")),
        extractor_mode=settings.active_extractor_mode,
        llm_notice=settings.llm_status_message,
    )


def _find_target_tx_for_correction(
    db: Session, shop_id: str, session: VoiceContextSession
) -> Optional[Transaction]:
    if session.last_committed_tx_id:
        tx = ledger_repo.get_transaction_detail(db, session.last_committed_tx_id)
        if tx and tx.shop_id == shop_id and tx.status == "committed":
            return tx
    return db.scalar(
        select(Transaction)
        .where(
            Transaction.shop_id == shop_id,
            Transaction.status == "committed",
            Transaction.type != "reversal",
            Transaction.is_simulated.is_(False),
        )
        .order_by(Transaction.created_at.desc(), Transaction.id.desc())
        .limit(1)
    ) or db.scalar(
        select(Transaction)
        .where(
            Transaction.shop_id == shop_id,
            Transaction.status == "committed",
            Transaction.type != "reversal",
        )
        .order_by(Transaction.created_at.desc(), Transaction.id.desc())
        .limit(1)
    )
