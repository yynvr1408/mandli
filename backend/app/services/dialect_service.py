from __future__ import annotations

import re
from typing import Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import assert_shop_exists, assert_shop_ownership
from app.models.entities import ShopDialectAlias, utc_now

IGNORE_ALIAS_TOKENS = {
    "a", "an", "the", "of", "for", "on", "to", "from", "at", "in", "by", "with", "and",
    "kg", "kgs", "kilo", "gram", "bag", "bags", "packet", "packets", "litre", "litres",
    "rupee", "rupees", "rs", "inr", "sold", "sell", "add", "added", "bought", "buy",
    "took", "paid", "spent", "credit", "cash", "upi", "groceries", "items", "please",
    "actually", "it", "was", "make", "remember", "teach", "means", "is",
}


def list_aliases(db: Session, shop_id: str) -> List[ShopDialectAlias]:
    assert_shop_exists(db, shop_id)
    stmt = (
        select(ShopDialectAlias)
        .where(ShopDialectAlias.shop_id == shop_id)
        .order_by(ShopDialectAlias.usage_count.desc(), ShopDialectAlias.updated_at.desc())
    )
    return list(db.scalars(stmt))


def get_alias_maps(db: Session, shop_id: str) -> Dict[str, Dict[str, str]]:
    """Return learned item and customer alias dictionaries for the parser."""
    aliases = list_aliases(db, shop_id)
    item_map: Dict[str, str] = {}
    customer_map: Dict[str, str] = {}
    for entry in aliases:
        if entry.target_type == "customer":
            customer_map[entry.alias_phrase.lower()] = entry.canonical_value
        else:
            item_map[entry.alias_phrase.lower()] = entry.canonical_value
    return {"items": item_map, "customers": customer_map}


def learn_alias(
    db: Session,
    *,
    shop_id: str,
    alias_phrase: str,
    target_type: str,
    canonical_value: str,
    source: str = "user_correction",
) -> ShopDialectAlias:
    assert_shop_exists(db, shop_id)
    clean_alias = re.sub(r"\s+", " ", (alias_phrase or "").strip().lower())
    clean_target = (canonical_value or "").strip()
    if len(clean_alias) < 2 or clean_alias in IGNORE_ALIAS_TOKENS or clean_alias.isdigit():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_ALIAS", "message": "Alias phrase is too short or generic."},
        )
    if not clean_target:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_CANONICAL_VALUE", "message": "Canonical value is required."},
        )
    if target_type not in ("item", "customer"):
        target_type = "item"

    existing = db.scalar(
        select(ShopDialectAlias).where(
            ShopDialectAlias.shop_id == shop_id,
            ShopDialectAlias.alias_phrase == clean_alias,
        )
    )
    if existing is not None:
        existing.target_type = target_type
        existing.canonical_value = clean_target
        existing.usage_count += 1
        existing.source = source
        existing.updated_at = utc_now()
        db.commit()
        db.refresh(existing)
        return existing

    created = ShopDialectAlias(
        shop_id=shop_id,
        alias_phrase=clean_alias,
        target_type=target_type,
        canonical_value=clean_target,
        usage_count=1,
        source=source,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created


def auto_learn_from_edit(
    db: Session,
    *,
    shop_id: str,
    raw_utterance: str,
    original_item: Optional[str],
    edited_item: Optional[str],
    original_customer: Optional[str],
    edited_customer: Optional[str],
) -> Optional[ShopDialectAlias]:
    """
    When a shopkeeper corrects an unrecognized/misheard item or customer name in the
    confirmation card, extract the unfamiliar token from the utterance and learn it
    automatically for this shop.
    """
    if not raw_utterance:
        return None
    words = re.findall(r"[^\s.,!?]+", raw_utterance)
    candidates = [
        w.lower()
        for w in words
        if len(w) >= 3 and w.lower() not in IGNORE_ALIAS_TOKENS and not re.match(r"^\d+(\.\d+)?$", w)
    ]
    if not candidates:
        return None

    if edited_item and edited_item.strip() and edited_item != original_item:
        # Pick the first candidate token not already equal to canonical name words
        canon_words = set(edited_item.lower().split())
        for tok in candidates:
            if tok not in canon_words:
                return learn_alias(
                    db,
                    shop_id=shop_id,
                    alias_phrase=tok,
                    target_type="item",
                    canonical_value=edited_item.strip(),
                    source="user_correction",
                )

    if edited_customer and edited_customer.strip() and edited_customer != original_customer:
        canon_words = set(edited_customer.lower().split())
        for tok in candidates:
            if tok not in canon_words:
                return learn_alias(
                    db,
                    shop_id=shop_id,
                    alias_phrase=tok,
                    target_type="customer",
                    canonical_value=edited_customer.strip(),
                    source="user_correction",
                )
    return None


def delete_alias(db: Session, shop_id: str, alias_id: str) -> None:
    assert_shop_exists(db, shop_id)
    row = db.get(ShopDialectAlias, alias_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ALIAS_NOT_FOUND", "message": "Dialect alias not found."},
        )
    assert_shop_ownership(row.shop_id, shop_id)
    db.delete(row)
    db.commit()
