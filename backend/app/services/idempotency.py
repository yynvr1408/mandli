from __future__ import annotations

import hashlib
import json
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.entities import SyncOperation, utc_now
from app.repositories import ledger_repo


def _canonicalize(value: Any) -> Any:
    if isinstance(value, Decimal):
        text = format(value.normalize(), "f")
        if "." in text:
            text = text.rstrip("0").rstrip(".") or "0"
        return text
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, dict):
        return {str(k): _canonicalize(v) for k, v in sorted(value.items(), key=lambda item: str(item[0]))}
    if isinstance(value, list):
        return [_canonicalize(v) for v in value]
    return value


def compute_payload_hash(payload: Dict[str, Any]) -> str:
    """Compute SHA-256 over canonical JSON representation of an operation payload."""
    canonical = _canonicalize(payload)
    serialized = json.dumps(canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def check_idempotency(
    db: Session,
    shop_id: str,
    operation_id: str,
    payload_hash: str,
) -> Optional[Dict[str, Any]]:
    """
    Validate idempotency rules:
    - New operation_id -> return None (caller proceeds normally)
    - Same operation_id + same payload_hash -> return previously stored response
    - Same operation_id + different payload_hash -> raise HTTP 409 OPERATION_ID_REUSED
    """
    existing = ledger_repo.get_sync_operation(db, shop_id=shop_id, operation_id=operation_id)
    if existing is None:
        return None
    if existing.payload_hash != payload_hash:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "OPERATION_ID_REUSED",
                "message": "Operation ID already exists with a different payload.",
                "operation_id": operation_id,
            },
        )
    replay = dict(existing.response_json or {})
    replay["idempotent_replay"] = True
    return replay


def record_sync_operation(
    db: Session,
    *,
    operation_id: str,
    payload_hash: str,
    schema_version: int,
    shop_id: str,
    user_id: str,
    device_id: str,
    client_event_time: Optional[datetime],
    response_json: Dict[str, Any],
) -> SyncOperation:
    """Create a SyncOperation record inside the caller's active database transaction."""
    sync_op = SyncOperation(
        operation_id=operation_id,
        payload_hash=payload_hash,
        schema_version=schema_version,
        shop_id=shop_id,
        user_id=user_id,
        device_id=device_id,
        status="committed",
        response_json=response_json,
        client_event_time=client_event_time,
        server_commit_time=utc_now(),
    )
    db.add(sync_op)
    return sync_op
