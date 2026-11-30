from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.business_config import BusinessConfigError, BusinessConfigLoader
from app.core.security import DEFAULT_SHOP_ID


def _get_customer(client: TestClient, name: str) -> dict:
    resp = client.get(f"/api/v1/customers?shop_id={DEFAULT_SHOP_ID}")
    assert resp.status_code == 200
    for c in resp.json():
        if c["name"].lower() == name.lower():
            return c
    raise AssertionError(f"Customer {name!r} not found")


def _get_item(client: TestClient, name: str) -> dict:
    resp = client.get(f"/api/v1/items?shop_id={DEFAULT_SHOP_ID}")
    assert resp.status_code == 200
    for it in resp.json():
        if it["name"].lower() == name.lower():
            return it
    raise AssertionError(f"Item {name!r} not found")


def test_01_credit_sale_confirmation_workflow(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]

    # Step 1: Interpret
    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t1",
            "utterance": "Ramesh took 850 rupees of groceries on credit.",
            "language": "en-IN",
        },
    )
    assert r1.status_code == 200
    data1 = r1.json()
    assert data1["state"] == "awaiting_confirmation"
    assert data1["command"]["intent"] == "credit_sale"
    assert data1["command"]["customer"] == "Ramesh"
    assert data1["command"]["total_amount_paise"] == 85000

    # Balance MUST NOT change before confirmation
    mid = _get_customer(client, "Ramesh")["outstanding_paise"]
    assert mid == before

    # Step 2: Confirm
    r2 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t1",
            "operation_id": str(uuid.uuid4()),
            "command_hash": data1["command_hash"],
            "decision": "confirm",
        },
    )
    assert r2.status_code == 200
    assert r2.json()["state"] == "committed"

    after = _get_customer(client, "Ramesh")["outstanding_paise"]
    assert after == before + 85000


def test_02_and_03_purchase_and_voice_correction_revision(client: TestClient) -> None:
    rice_before = Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"])

    # Test 2: Purchase
    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t23",
            "utterance": "Add 3 bags of rice at 900 each.",
            "language": "en-IN",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["state"] == "awaiting_confirmation"
    assert d1["command"]["intent"] == "purchase"
    assert Decimal(str(d1["command"]["quantity"])) == Decimal("3")
    assert d1["command"]["unit_price_paise"] == 90000
    assert d1["command"]["total_amount_paise"] == 270000

    # Stock unchanged prior to confirmation
    assert Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"]) == rice_before

    c1 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t23",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d1["command_hash"],
            "decision": "confirm",
        },
    )
    assert c1.status_code == 200
    orig_tx_id = c1.json()["transaction"]["id"]
    assert Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"]) == rice_before + Decimal("3")

    # Test 3: Correction ("Actually it was four bags.")
    r2 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t23",
            "utterance": "Actually it was four bags.",
            "language": "en-IN",
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["state"] == "awaiting_confirmation"
    assert d2["command"]["intent"] == "correction"
    assert Decimal(str(d2["command"]["quantity"])) == Decimal("4")
    assert d2["command"]["total_amount_paise"] == 360000

    c2 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t23",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d2["command_hash"],
            "decision": "confirm",
        },
    )
    assert c2.status_code == 200
    rev_tx = c2.json()["transaction"]
    assert rev_tx["total_amount_paise"] == 360000
    assert Decimal(rev_tx["items"][0]["quantity"]) == Decimal("4")

    # Stock net increase must be +4 (not 3 + 4 = 7!)
    assert Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"]) == rice_before + Decimal("4")

    # Original transaction must remain preserved with its original ₹2,700 value + revision history
    orig_res = client.get(f"/api/v1/transactions/{orig_tx_id}?shop_id={DEFAULT_SHOP_ID}")
    assert orig_res.status_code == 200
    orig_data = orig_res.json()
    assert orig_data["status"] == "reversed"
    assert orig_data["total_amount_paise"] == 270000
    assert len(orig_data["revisions"]) == 1
    assert orig_data["revisions"][0]["previous_values"]["total_amount_paise"] == 270000
    assert orig_data["revisions"][0]["revised_values"]["total_amount_paise"] == 360000


def test_04_sale_reduces_stock_only_after_confirmation(client: TestClient) -> None:
    rice_before = Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"])

    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t4",
            "utterance": "Sold 5 kilograms of rice for 300 rupees.",
            "language": "en-IN",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["command"]["intent"] == "sale"
    assert Decimal(str(d1["command"]["quantity"])) == Decimal("5")
    assert d1["command"]["unit"] == "kg"
    assert d1["command"]["total_amount_paise"] == 30000
    assert Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"]) == rice_before

    c1 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t4",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d1["command_hash"],
            "decision": "confirm",
        },
    )
    assert c1.status_code == 200
    assert Decimal(_get_item(client, "Sona Masoori Rice")["stock_quantity"]) == rice_before - Decimal("5")


def test_05_hindi_credit_sale(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]
    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t5",
            "utterance": "रमेश ने 850 रुपये का सामान उधार लिया।",
            "language": "hi-IN",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["state"] == "awaiting_confirmation"
    assert d1["language"] == "hi-IN"
    assert d1["command"]["intent"] == "credit_sale"
    assert d1["command"]["customer"] == "Ramesh"
    assert d1["command"]["total_amount_paise"] == 85000

    c1 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t5",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d1["command_hash"],
            "decision": "confirm",
        },
    )
    assert c1.status_code == 200
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before + 85000


def test_06_telugu_credit_sale(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]
    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t6",
            "utterance": "రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను.",
            "language": "te-IN",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["state"] == "awaiting_confirmation"
    assert d1["language"] == "te-IN"
    assert d1["command"]["intent"] == "credit_sale"
    assert d1["command"]["customer"] == "Ramesh"
    assert d1["command"]["total_amount_paise"] == 85000

    c1 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t6",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d1["command_hash"],
            "decision": "confirm",
        },
    )
    assert c1.status_code == 200
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before + 85000


def test_07_repayment_decreases_balance(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]
    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t7",
            "utterance": "Ramesh paid 500.",
            "language": "en-IN",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["command"]["intent"] == "repayment"
    assert d1["command"]["customer"] == "Ramesh"
    assert d1["command"]["total_amount_paise"] == 50000

    c1 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t7",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d1["command_hash"],
            "decision": "confirm",
        },
    )
    assert c1.status_code == 200
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before - 50000


def test_08_customer_ranking_and_tie_breaker(client: TestClient) -> None:
    # Seeded shop already has Suresh Reddy (₹950, 14 days ago) and Anil Kumar (₹950, 8 days ago)
    r = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t8",
            "utterance": "Who owes me the most?",
            "language": "en-IN",
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert data["state"] == "query_answered"
    records = data["query_result"]["records"]
    assert len(records) >= 4
    # Highest outstanding first
    assert records[0]["outstanding_paise"] >= records[1]["outstanding_paise"]
    # Verify tie-breaker between Suresh Reddy and Anil Kumar (both ₹950)
    tied = [rec for rec in records if rec["outstanding_paise"] == 95000]
    assert len(tied) == 2
    assert tied[0]["name"] == "Suresh Reddy"
    assert tied[1]["name"] == "Anil Kumar"


def test_09_rejection_cancels_without_saving(client: TestClient) -> None:
    before_bal = _get_customer(client, "Ramesh")["outstanding_paise"]
    before_txs = len(client.get(f"/api/v1/transactions?shop_id={DEFAULT_SHOP_ID}").json())

    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t9",
            "utterance": "Ramesh took 400 rupees on credit.",
            "language": "en-IN",
        },
    )
    assert r1.json()["state"] == "awaiting_confirmation"

    r2 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t9",
            "utterance": "No.",
            "language": "en-IN",
        },
    )
    assert r2.status_code == 200
    assert r2.json()["state"] == "cancelled"
    assert "Nothing was saved" in r2.json()["response_text"]
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before_bal
    assert len(client.get(f"/api/v1/transactions?shop_id={DEFAULT_SHOP_ID}").json()) == before_txs


def test_10_missing_amount_asks_clarification_then_resolves(client: TestClient) -> None:
    before_bal = _get_customer(client, "Ramesh")["outstanding_paise"]

    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t10",
            "utterance": "Ramesh bought groceries on credit.",
            "language": "en-IN",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["state"] == "clarifying"
    assert "amount" in d1["command"]["missing_fields"]
    assert d1["clarification_question"] == "What is the amount?"
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before_bal

    # User provides amount in next turn -> moves to awaiting_confirmation
    r2 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t10",
            "utterance": "850 rupees",
            "language": "en-IN",
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["state"] == "awaiting_confirmation"
    assert d2["command"]["customer"] == "Ramesh"
    assert d2["command"]["total_amount_paise"] == 85000


def test_11_and_12_idempotency_and_payload_conflict(client: TestClient) -> None:
    op_id = str(uuid.uuid4())
    payload = {
        "operation_id": op_id,
        "shop_id": DEFAULT_SHOP_ID,
        "type": "expense",
        "total_amount_paise": 25000,
        "notes": "Transportation",
    }

    r1 = client.post("/api/v1/transactions", json=payload)
    assert r1.status_code == 200
    assert r1.json()["idempotent_replay"] is False
    tx_id = r1.json()["transaction"]["id"]

    # Test 11: Same operation_id & same payload -> returns original result
    r2 = client.post("/api/v1/transactions", json=payload)
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["transaction"]["id"] == tx_id

    # Test 12: Same operation_id & different payload -> HTTP 409 OPERATION_ID_REUSED
    modified_payload = {**payload, "total_amount_paise": 99900}
    r3 = client.post("/api/v1/transactions", json=modified_payload)
    assert r3.status_code == 409
    assert r3.json()["detail"]["code"] == "OPERATION_ID_REUSED"


def test_13_financial_precision_fractional_rupees(client: TestClient) -> None:
    # 1.5 kg at ₹45.50 each -> exact 6825 paise (no binary float drift)
    r = client.post(
        "/api/v1/transactions",
        json={
            "operation_id": str(uuid.uuid4()),
            "shop_id": DEFAULT_SHOP_ID,
            "type": "sale",
            "items": [
                {
                    "item_name": "Refined Sugar",
                    "quantity": "1.5",
                    "unit": "kg",
                    "unit_price_paise": 4550,
                }
            ],
        },
    )
    assert r.status_code == 200
    tx = r.json()["transaction"]
    assert tx["total_amount_paise"] == 6825
    assert isinstance(tx["total_amount_paise"], int)


def test_14_revision_history_and_balance_consistency(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]
    r_create = client.post(
        "/api/v1/transactions",
        json={
            "operation_id": str(uuid.uuid4()),
            "shop_id": DEFAULT_SHOP_ID,
            "type": "credit_sale",
            "customer_name": "Ramesh",
            "total_amount_paise": 50000,
        },
    )
    assert r_create.status_code == 200
    tx_id = r_create.json()["transaction"]["id"]
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before + 50000

    r_rev = client.post(
        f"/api/v1/transactions/{tx_id}/revise",
        json={
            "operation_id": str(uuid.uuid4()),
            "shop_id": DEFAULT_SHOP_ID,
            "new_total_amount_paise": 75000,
            "reason": "Corrected credit bill amount",
        },
    )
    assert r_rev.status_code == 200
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before + 75000

    revs = client.get(f"/api/v1/revisions?shop_id={DEFAULT_SHOP_ID}").json()
    assert any(rev["transaction_id"] == tx_id for rev in revs)


def test_15_simulated_group_buying_labeled_and_safe(client: TestClient) -> None:
    r = client.get(f"/api/v1/group-buying?shop_id={DEFAULT_SHOP_ID}")
    assert r.status_code == 200
    gb = r.json()
    assert gb["is_simulated"] is True
    assert gb["simulated_shops_count"] == 20
    assert gb["simulated_wholesalers_count"] == 2
    assert len(gb["wholesaler_quotes"]) >= 2
    assert all(q["is_simulated"] is True for q in gb["wholesaler_quotes"])
    assert len(gb["opportunities"]) >= 1
    opp = gb["opportunities"][0]
    assert opp["is_simulated"] is True
    assert len(opp["participating_shops"]) == 20
    assert all(s["is_simulated"] is True for s in opp["participating_shops"])
    assert opp["estimated_savings_paise"] > 0


def test_16_reminder_safety_draft_and_approve_never_auto_sent(client: TestClient) -> None:
    ramesh = _get_customer(client, "Ramesh")
    c_resp = client.post(
        "/api/v1/reminders",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "customer_id": ramesh["id"],
            "language": "en-IN",
        },
    )
    assert c_resp.status_code == 201
    rem = c_resp.json()
    assert rem["status"] == "draft"
    assert rem["auto_send_enabled"] is False

    a_resp = client.post(f"/api/v1/reminders/{rem['id']}/approve?shop_id={DEFAULT_SHOP_ID}")
    assert a_resp.status_code == 200
    approved = a_resp.json()
    assert approved["status"] == "approved"
    assert approved["approved_at"] is not None
    assert approved["auto_send_enabled"] is False
    assert "never sends messages automatically" in approved["delivery_notice"].lower()


def test_17_offline_and_ai_capability_disclosure(client: TestClient) -> None:
    cap = client.get("/api/v1/voice/capabilities").json()
    assert cap["server_offline_stt_available"] is False
    assert "not available on this device" in cap["offline_disclosure"].lower()

    ai_status = client.get("/api/v1/ai/status").json()
    assert ai_status["llm_configured"] is False
    assert ai_status["active_extractor"] == "deterministic_rule_parser"
    assert "not set" in ai_status["notice"].lower()

    langs = client.get("/api/v1/languages").json()
    assert langs["total_languages"] == 23
    assert set(langs["active_prototype_locales"]) == {"en-IN", "hi-IN", "te-IN"}
    tamil = next(l for l in langs["languages"] if l["locale"] == "ta-IN")
    assert tamil["speech_recognition_offline"] == "offline_stt_unavailable"
    assert tamil["is_prototype_active"] is False


def test_18_full_financial_reconciliation_and_queries(client: TestClient) -> None:
    # Verify initial seeded reconciliation passes
    rec = client.get(f"/api/v1/ledger/reconcile?shop_id={DEFAULT_SHOP_ID}")
    assert rec.status_code == 200
    assert rec.json()["is_reconciled"] is True

    # Verify spoken DB queries work against real DB records
    for q in [
        "How much did I sell today?",
        "What is low on stock?",
        "Which item sold most this week?",
        "How much did I spend today?",
        "How much did I collect today?",
        "How much does Ramesh owe?",
    ]:
        res = client.post(
            "/api/v1/voice/interpret",
            json={"shop_id": DEFAULT_SHOP_ID, "session_id": "t18", "utterance": q, "language": "en-IN"},
        )
        assert res.status_code == 200
        assert res.json()["state"] == "query_answered"

    # Verify consent-gated summary export
    denied = client.post(
        "/api/v1/reports/export-summary",
        json={"shop_id": DEFAULT_SHOP_ID, "consent_granted": False},
    )
    assert denied.status_code == 400

    granted = client.post(
        "/api/v1/reports/export-summary",
        json={"shop_id": DEFAULT_SHOP_ID, "consent_granted": True},
    )
    assert granted.status_code == 200
    assert granted.json()["not_a_credit_score"] is True
    assert "Not a credit score" in granted.json()["disclaimer"]


def test_19_confirmation_binding_rejects_stale_hash_and_configs(client: TestClient, tmp_path: Path) -> None:
    r1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t19",
            "utterance": "I spent 250 rupees on transportation.",
            "language": "en-IN",
        },
    )
    assert r1.status_code == 200
    stale_hash = r1.json()["command_hash"]

    # Overwrite pending command in same session
    r2 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t19",
            "utterance": "I spent 500 rupees on electricity.",
            "language": "en-IN",
        },
    )
    assert r2.status_code == 200
    assert r2.json()["command_hash"] != stale_hash

    # Attempting to confirm using old hash must fail safely
    bad_confirm = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "t19",
            "operation_id": str(uuid.uuid4()),
            "command_hash": stale_hash,
            "decision": "confirm",
        },
    )
    assert bad_confirm.status_code == 200
    assert bad_confirm.json()["state"] == "error"

    # Verify business YAML config loader supports kirana & tailor and rejects invalid files
    loader = BusinessConfigLoader()
    types = {c.business_type for c in loader.list_business_types()}
    assert {"kirana", "tailor"}.issubset(types)

    bad_yaml = tmp_path / "broken.yaml"
    bad_yaml.write_text("business_type: broken\n", encoding="utf-8")
    try:
        BusinessConfigLoader.load_from_path(bad_yaml)
        raise AssertionError("Expected BusinessConfigError for incomplete YAML")
    except BusinessConfigError:
        pass


def test_20_offline_sync_batch_reset_demo_and_tailor_switch(client: TestClient) -> None:
    # Offline batch sync idempotency
    op_id = str(uuid.uuid4())
    sync_payload = {
        "shop_id": DEFAULT_SHOP_ID,
        "operations": [
            {
                "operation_id": op_id,
                "shop_id": DEFAULT_SHOP_ID,
                "type": "sale",
                "total_amount_paise": 15000,
                "source_mode": "offline_local_queue",
                "raw_utterance": "Sold biscuits 150 rupees",
            }
        ],
    }
    s1 = client.post("/api/v1/sync/batch", json=sync_payload)
    assert s1.status_code == 200
    assert s1.json()["results"][0]["status"] == "synced"

    # Re-syncing same batch returns synced idempotently without duplicating
    s2 = client.post("/api/v1/sync/batch", json=sync_payload)
    assert s2.status_code == 200
    assert s2.json()["results"][0]["result"]["idempotent_replay"] is True

    # Switch shop config to tailor.yaml and test tailor domain command
    sw = client.patch(
        f"/api/v1/shops/{DEFAULT_SHOP_ID}/config",
        json={"business_type": "tailor"},
    )
    assert sw.status_code == 200
    assert sw.json()["business_type"] == "tailor"

    t_voice = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "tailor-s1",
            "utterance": "Sold 2 blouse for 700 rupees.",
            "language": "en-IN",
        },
    )
    assert t_voice.status_code == 200
    assert t_voice.json()["command"]["item"] == "Blouse Stitching"
    assert t_voice.json()["command"]["total_amount_paise"] == 70000

    # Reset demo data restores kirana shop safely
    rst = client.post("/api/v1/shops/reset-demo")
    assert rst.status_code == 200
    assert rst.json()["status"] == "reset_complete"
    rec = client.get(f"/api/v1/ledger/reconcile?shop_id={DEFAULT_SHOP_ID}")
    assert rec.status_code == 200
    assert rec.json()["is_reconciled"] is True


def test_21_dialect_self_learning_and_voice_price_teach(client: TestClient) -> None:
    # 1. Teach local dialect phrase by voice ("Remember sanna biyyam means Sona Masoori Rice.")
    t1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "dialect-s1",
            "utterance": "Remember sanna biyyam means Sona Masoori Rice.",
            "language": "en-IN",
        },
    )
    assert t1.status_code == 200
    d1 = t1.json()
    assert d1["state"] == "awaiting_confirmation"
    assert d1["command"]["intent"] == "learn_alias"
    assert d1["command"]["alias_phrase"] == "sanna biyyam"
    assert d1["command"]["item"] == "Sona Masoori Rice"

    c1 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "dialect-s1",
            "operation_id": str(uuid.uuid4()),
            "command_hash": d1["command_hash"],
            "decision": "confirm",
        },
    )
    assert c1.status_code == 200
    assert c1.json()["state"] == "committed"

    # 2. Immediately speak using the learned dialect phrase!
    t2 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "dialect-s1",
            "utterance": "Sold 2 kg sanna biyyam for 120 rupees.",
            "language": "en-IN",
        },
    )
    assert t2.status_code == 200
    assert t2.json()["command"]["item"] == "Sona Masoori Rice"
    assert t2.json()["command"]["total_amount_paise"] == 12000

    # 3. Verify auto-learning when confirming an edited command
    t3 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "dialect-s2",
            "utterance": "Sold 1 kg chakkiatta for 55 rupees.",
            "language": "en-IN",
        },
    )
    edited_cmd = dict(t3.json()["command"])
    edited_cmd["item"] = "Wheat Flour (Atta)"
    c3 = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "dialect-s2",
            "operation_id": str(uuid.uuid4()),
            "command_hash": t3.json()["command_hash"],
            "decision": "confirm",
            "edited_command": edited_cmd,
        },
    )
    assert c3.status_code == 200
    aliases = client.get(f"/api/v1/dialect-aliases?shop_id={DEFAULT_SHOP_ID}").json()
    assert any(a["alias_phrase"] == "sanna biyyam" for a in aliases)
    assert any(a["alias_phrase"] == "chakkiatta" and a["canonical_value"] == "Wheat Flour (Atta)" for a in aliases)

    # 4. Voice price update
    p1 = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "price-s1",
            "utterance": "Set rice price to 65 rupees.",
            "language": "en-IN",
        },
    )
    assert p1.status_code == 200
    assert p1.json()["command"]["intent"] == "update_item_price"
    assert p1.json()["command"]["total_amount_paise"] == 6500
    pc = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "price-s1",
            "operation_id": str(uuid.uuid4()),
            "command_hash": p1.json()["command_hash"],
            "decision": "confirm",
        },
    )
    assert pc.status_code == 200
    assert _get_item(client, "Sona Masoori Rice")["default_price_paise"] == 6500


def test_22_zero_key_tts_stt_gateway_and_spoken_briefing(client: TestClient) -> None:
    # TTS without ELEVENLABS_API_KEY must return HTTP 200 with honest fallback disclosure
    tts = client.post("/api/v1/voice/tts", json={"text": "Namaste Ramesh", "language": "hi-IN"})
    assert tts.status_code == 200
    assert tts.json()["available"] is False
    assert tts.json()["provider"] == "browser_speech_synthesis"

    # Transcribe without cloud STT keys must return HTTP 200 with fallback disclosure
    tr = client.post(
        "/api/v1/voice/transcribe",
        data={"language": "te-IN"},
        files={"file": ("sample.webm", b"fake-audio-bytes", "audio/webm")},
    )
    assert tr.status_code == 200
    assert tr.json()["available"] is False
    assert tr.json()["provider"] == "browser_web_speech_or_text"

    # Spoken Hisaab briefing works in EN, HI, TE
    for lang in ("en-IN", "hi-IN", "te-IN"):
        b = client.get(f"/api/v1/reports/spoken-briefing?shop_id={DEFAULT_SHOP_ID}&language={lang}")
        assert b.status_code == 200
        assert len(b.json()["briefing_text"]) > 20


def test_23_upi_soundbox_webhook_and_ledger_apply(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]

    ov = client.get(f"/api/v1/payments/overview?shop_id={DEFAULT_SHOP_ID}")
    assert ov.status_code == 200
    assert ov.json()["account"]["soundbox_enabled"] is True

    # Simulate incoming PhonePe webhook for Ramesh
    wh = client.post(
        "/api/v1/payments/upi-webhook",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "provider": "PhonePe",
            "payer_name": "Ramesh",
            "amount_paise": 35000,
            "utr_reference": "UTR9988776655",
            "is_simulated": True,
        },
    )
    assert wh.status_code == 200
    ev = wh.json()["event"]
    assert ev["matched_customer_name"] == "Ramesh"
    assert "₹350" in ev["announcement_text"]

    # Duplicate webhook with same UTR is idempotent
    wh_dup = client.post(
        "/api/v1/payments/upi-webhook",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "provider": "PhonePe",
            "payer_name": "Ramesh",
            "amount_paise": 35000,
            "utr_reference": "UTR9988776655",
            "is_simulated": True,
        },
    )
    assert wh_dup.status_code == 200
    assert wh_dup.json()["idempotent_replay"] is True

    # Apply incoming UPI payment to Ramesh's Udhaar balance
    app_res = client.post(
        f"/api/v1/payments/{ev['id']}/apply",
        json={"shop_id": DEFAULT_SHOP_ID, "apply_as": "repayment"},
    )
    assert app_res.status_code == 200
    assert app_res.json()["event"]["status"] == "recorded_repayment"
    assert app_res.json()["transaction"]["is_simulated"] is True
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before - 35000


def test_live_upi_webhook_requires_signature_and_keeps_real_ledger_provenance(
    client: TestClient, monkeypatch
) -> None:
    import hashlib
    import hmac
    import json
    from types import SimpleNamespace

    from app.api.v1 import payments as payments_api

    secret = "unit-test-provider-secret"
    monkeypatch.setattr(payments_api, "get_settings", lambda: SimpleNamespace(upi_webhook_secret=secret))
    payload = {
        "shop_id": DEFAULT_SHOP_ID,
        "provider": "PhonePe",
        "payer_name": "Test Payer",
        "amount_paise": 745000,
        "utr_reference": "UTR-LIVE-7450",
        "is_simulated": False,
    }

    unsigned = client.post("/api/v1/payments/upi-webhook", json=payload)
    assert unsigned.status_code == 401

    normalized = payments_api.UpiWebhookRequest.model_validate(payload).model_dump(mode="json")
    canonical_body = json.dumps(normalized, sort_keys=True, separators=(",", ":")).encode("utf-8")
    signature = hmac.new(secret.encode("utf-8"), canonical_body, hashlib.sha256).hexdigest()
    accepted = client.post(
        "/api/v1/payments/upi-webhook",
        json=payload,
        headers={"X-Mandli-Signature": f"sha256={signature}"},
    )
    assert accepted.status_code == 200
    event = accepted.json()["event"]
    assert event["is_simulated"] is False

    applied = client.post(
        f"/api/v1/payments/{event['id']}/apply",
        json={"shop_id": DEFAULT_SHOP_ID, "apply_as": "sale"},
    )
    assert applied.status_code == 200
    assert applied.json()["transaction"]["is_simulated"] is False


def test_24_multilingual_parity_hindi_telugu_repayment_and_queries(client: TestClient) -> None:
    before = _get_customer(client, "Ramesh")["outstanding_paise"]

    # Hindi repayment
    hi_rep = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "parity-hi",
            "utterance": "रमेश ने 500 रुपये चुकाए।",
            "language": "hi-IN",
        },
    )
    assert hi_rep.status_code == 200
    assert hi_rep.json()["command"]["intent"] == "repayment"
    assert hi_rep.json()["command"]["customer"] == "Ramesh"
    assert hi_rep.json()["command"]["total_amount_paise"] == 50000

    # Telugu repayment
    te_rep = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "parity-te",
            "utterance": "రమేష్ 500 రూపాయలు కట్టాడు.",
            "language": "te-IN",
        },
    )
    assert te_rep.status_code == 200
    assert te_rep.json()["command"]["intent"] == "repayment"
    assert te_rep.json()["command"]["customer"] == "Ramesh"
    assert te_rep.json()["command"]["total_amount_paise"] == 50000

    # Confirm Telugu repayment
    te_conf = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "parity-te",
            "operation_id": str(uuid.uuid4()),
            "command_hash": te_rep.json()["command_hash"],
            "decision": "confirm",
        },
    )
    assert te_conf.status_code == 200
    assert _get_customer(client, "Ramesh")["outstanding_paise"] == before - 50000

    # Hindi & Telugu spoken queries
    for q, lang in [
        ("सबसे ज्यादा उधार किसका है?", "hi-IN"),
        ("आज कितनी बिक्री हुई?", "hi-IN"),
        ("ఎవరు ఎక్కువ బాకీ ఉన్నారు?", "te-IN"),
        ("ఈరోజు అమ్మకాలు ఎంత?", "te-IN"),
    ]:
        res = client.post(
            "/api/v1/voice/interpret",
            json={"shop_id": DEFAULT_SHOP_ID, "session_id": "parity-q", "utterance": q, "language": lang},
        )
        assert res.status_code == 200
        assert res.json()["state"] == "query_answered"
        assert res.json()["language"] == lang


def test_25_single_elevenlabs_key_output_lang_and_phone_otp(client: TestClient, monkeypatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("ELEVENLABS_API_KEY", "sk_test_single_key")
    get_settings.cache_clear()
    try:
        caps = client.get("/api/v1/voice/capabilities").json()
        assert caps["elevenlabs_tts_available"] is True
        assert caps["elevenlabs_telugu_tts_available"] is True
        assert caps["cloud_stt_available"] is True
    finally:
        monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
        get_settings.cache_clear()

    # Output language override: Telugu input read back in English, English input read back in Hindi
    ov_en = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "lang-ov-1",
            "utterance": "రమేష్ 500 రూపాయలు కట్టాడు.",
            "language": "te-IN",
            "output_language": "en-IN",
        },
    )
    assert ov_en.status_code == 200
    assert ov_en.json()["language"] == "en-IN"
    assert "repayment" in ov_en.json()["readback_text"].lower()

    ov_hi = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "lang-ov-2",
            "utterance": "Ramesh paid 500 rupees.",
            "language": "en-IN",
            "output_language": "hi-IN",
        },
    )
    assert ov_hi.status_code == 200
    assert ov_hi.json()["language"] == "hi-IN"
    assert "भुगतान" in ov_hi.json()["readback_text"]

    # UPI overview & webhook immediate output language translation
    wh_te = client.post(
        "/api/v1/payments/upi-webhook",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "provider": "PhonePe",
            "payer_name": "Ramesh",
            "amount_paise": 20000,
            "language": "te-IN",
            "is_simulated": True,
        },
    )
    assert wh_te.status_code == 200
    assert "అందాయి" in wh_te.json()["event"]["announcement_text"]

    ov_te = client.get(f"/api/v1/payments/overview?shop_id={DEFAULT_SHOP_ID}&language=te-IN")
    assert ov_te.status_code == 200
    assert "అందాయి" in ov_te.json()["events"][0]["announcement_text"]

    # Phone + OTP authentication challenge & verification
    otp_req = client.post(
        "/api/v1/auth/request-otp",
        json={"shop_id": DEFAULT_SHOP_ID, "phone": "9848012345"},
    )
    assert otp_req.status_code == 200
    otp_data = otp_req.json()
    assert otp_data["phone_e164"] == "+919848012345"

    bad_verify = client.post(
        "/api/v1/auth/verify-otp",
        json={"shop_id": DEFAULT_SHOP_ID, "challenge_id": otp_data["challenge_id"], "otp_code": "000000"},
    )
    assert bad_verify.status_code == 400

    good_verify = client.post(
        "/api/v1/auth/verify-otp",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "challenge_id": otp_data["challenge_id"],
            "otp_code": otp_data["demo_otp_preview"],
        },
    )
    assert good_verify.status_code == 200
    assert good_verify.json()["authenticated"] is True
    assert len(good_verify.json()["session_token"]) > 16


def test_24_api_priority_alignment_and_translation_endpoint(client: TestClient) -> None:
    from app.core.config import Settings

    both_keys = Settings(
        groq_api_key="test-groq-key-123456",
        gemini_api_key="test-gemini-key-123456",
        elevenlabs_api_key="test-eleven-key-123456",
    )
    assert [p for p, _, _ in both_keys.fast_llm_chain] == ["groq", "gemini"]
    assert [p for p, _, _ in both_keys.translation_llm_chain] == ["gemini", "groq"]
    assert both_keys.has_elevenlabs_key is True
    assert both_keys.has_elevenlabs_telugu is True

    ai_status = client.get("/api/v1/ai/status")
    assert ai_status.status_code == 200
    payload = ai_status.json()
    assert "fast_counter_priority" in payload
    assert "translation_priority" in payload

    trans = client.post(
        "/api/v1/i18n/translate",
        json={"texts": ["Basmati Rice", "Paid on UPI"], "target_locale": "ta-IN"},
    )
    assert trans.status_code == 200
    assert trans.json()["target_locale"] == "ta-IN"
    assert "Basmati Rice" in trans.json()["translations"]


def test_26_neon_postgresql_normalization_and_health(client: TestClient) -> None:
    from app.core.config import Settings
    from app.core.database import create_app_engine, normalize_database_url

    pg_settings = Settings(database_url="postgres://user:pass@ep-demo-pooler.aws.neon.tech/neondb")
    assert pg_settings.database_backend == "postgresql"

    normalized_pg = normalize_database_url("postgres://user:pass@ep-demo-pooler.aws.neon.tech/neondb")
    assert normalized_pg == "postgresql+psycopg://user:pass@ep-demo-pooler.aws.neon.tech/neondb?sslmode=require"

    normalized_existing_ssl = normalize_database_url(
        "postgresql://user:pass@ep-demo.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    )
    assert normalized_existing_ssl.startswith("postgresql+psycopg://")
    assert normalized_existing_ssl.count("sslmode=") == 1

    pg_engine = create_app_engine("postgresql://user:pass@ep-demo-pooler.aws.neon.tech/neondb")
    assert pg_engine.dialect.name == "postgresql"
    assert pg_engine.pool._pre_ping is True
    pg_engine.dispose()

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    h = health.json()
    assert h["status"] == "ok"
    assert h["database"] == "sqlite"
    assert h["database_connected"] is True


def test_27_sandbox_isolation_and_language_registry(client: TestClient) -> None:
    # Verify two isolated judge sandboxes never collide on balances or transactions
    box_a = "sandbox-judgea01"
    box_b = "sandbox-judgeb02"

    shops_a = client.get(f"/api/v1/shops?shop_id={box_a}")
    assert shops_a.status_code == 200
    assert shops_a.json()["shops"][0]["id"] == box_a

    # Commit extra ₹500 credit sale only inside sandbox A
    interp_a = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": box_a,
            "session_id": "iso-a",
            "utterance": "Ramesh took 500 rupees of groceries on credit.",
            "language": "en-IN",
        },
    )
    assert interp_a.status_code == 200
    conf_a = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": box_a,
            "session_id": "iso-a",
            "operation_id": "iso-op-a-001",
            "command_hash": interp_a.json()["command_hash"],
            "decision": "confirm",
        },
    )
    assert conf_a.status_code == 200
    assert conf_a.json()["state"] == "committed"

    ramesh_a = next(c for c in client.get(f"/api/v1/customers?shop_id={box_a}").json() if c["name"] == "Ramesh")
    ramesh_b = next(c for c in client.get(f"/api/v1/customers?shop_id={box_b}").json() if c["name"] == "Ramesh")
    assert ramesh_a["outstanding_paise"] == ramesh_b["outstanding_paise"] + 50000

    # Non-sandbox unknown shop ID still fails closed with 404
    missing = client.get("/api/v1/customers?shop_id=arbitrary-unknown-shop")
    assert missing.status_code == 404

    # All 23 languages honestly report implemented UI translation while preserving voice capability limits
    langs = client.get("/api/v1/languages").json()
    assert langs["total_languages"] == 23
    assert all(l["ui_translation"] == "implemented" for l in langs["languages"])
    tamil = next(l for l in langs["languages"] if l["locale"] == "ta-IN")
    assert tamil["is_prototype_active"] is False
    assert tamil["speech_recognition_offline"] == "offline_stt_unavailable"


def test_28_intelligent_last_sale_general_qa_and_tts_comma_normalization(client: TestClient) -> None:
    from app.services.voice_gateway import _normalize_spoken_currency

    # 1. TTS speech normalization converts commas/currency cleanly and speaks Hindi/Telugu numbers in native words
    assert "nine thousand two hundred rupees" in _normalize_spoken_currency("Last sale was ₹9,200.", "en-IN")
    assert "9,200" not in _normalize_spoken_currency("Last sale was ₹9,200.", "en-IN")
    assert "seven thousand four hundred and fifty rupees" in _normalize_spoken_currency("Total sale ₹7,450.", "en-IN")
    assert "one lakh twenty five thousand today" in _normalize_spoken_currency("Total sales 1,25,000 today.", "en-IN")
    assert "one lakh twenty five thousand rupees" in _normalize_spoken_currency("Total sales ₹1,25,000 today.", "en-IN")
    assert "nine nine one two three four five six seven eight" in _normalize_spoken_currency("Call 9912345678", "en-IN")
    assert "नौ हज़ार दो सौ रुपये" in _normalize_spoken_currency("कुल ₹9,200 है।", "hi-IN")
    assert "తొమ్మిది వేల రెండు వందల రూపాయలు" in _normalize_spoken_currency("మొత్తం ₹9,200 ఉంది.", "te-IN")

    # 2. Seed/commit a distinct ₹9,200 cash sale then ask "What is the last transaction sale that we did?"
    interp_sale = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "qa-sale-1",
            "utterance": "Sold 5 bags of rice for 9200 rupees.",
            "language": "en-IN",
        },
    )
    assert interp_sale.status_code == 200
    conf_sale = client.post(
        "/api/v1/voice/confirm",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "qa-sale-1",
            "operation_id": str(uuid.uuid4()),
            "command_hash": interp_sale.json()["command_hash"],
            "decision": "confirm",
        },
    )
    assert conf_sale.status_code == 200
    assert conf_sale.json()["state"] == "committed"

    qa_last = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "qa-1",
            "utterance": "What is the last transaction sale that we did?",
            "language": "en-IN",
        },
    )
    assert qa_last.status_code == 200
    ql = qa_last.json()
    assert ql["state"] == "query_answered"
    assert ql["command"]["intent"] in ("query_last_transaction", "query_general")
    assert "9,200" in ql["response_text"]
    assert ql["query_result"]["records"][0]["total_amount_paise"] == 920000

    # 3. Context-less / generic questions ("Yesterday", bare customer name "Ramesh", greeting)
    for prompt in ["How much did we sell yesterday?", "Ramesh", "Sugar price?", "Hello"]:
        r_gen = client.post(
            "/api/v1/voice/interpret",
            json={
                "shop_id": DEFAULT_SHOP_ID,
                "session_id": "qa-gen",
                "utterance": prompt,
                "language": "en-IN",
            },
        )
        assert r_gen.status_code == 200
        assert r_gen.json()["state"] == "query_answered"
        assert len(r_gen.json()["response_text"]) > 10


def test_29_hindi_telugu_pronunciation_numbers_units_names_and_elevenlabs_v3(
    client: TestClient, monkeypatch
) -> None:
    from app.core.config import get_settings
    from app.services import voice_gateway
    from app.services.voice_gateway import _normalize_spoken_currency

    # Telugu numbers, paise, singular/plural, units, dates/times, items, & names
    assert _normalize_spoken_currency("₹1", "te-IN") == "ఒక రూపాయి"
    assert _normalize_spoken_currency("₹1,25,000", "te-IN") == "ఒక లక్ష ఇరవై ఐదు వేల రూపాయలు"
    assert _normalize_spoken_currency("₹450.50", "te-IN") == "నాలుగు వందల యాభై రూపాయల యాభై పైసలు"
    te_item = _normalize_spoken_currency("0.5 kg Sona Masoori Rice · 1 bag Sugar", "te-IN")
    assert "అర కిలో సోనా మసూరి బియ్యం" in te_item
    assert "ఒక బస్తా చక్కెర" in te_item
    te_upi = _normalize_spoken_currency("PhonePe ద్వారా Ramesh నుండి ₹350 అందాయి—ఖాతాలో జమ చేయాలా?", "te-IN")
    assert "ఫోన్ పే" in te_upi
    assert "రమేష్" in te_upi
    assert "మూడు వందల యాభై రూపాయలు" in te_upi
    assert "—" not in te_upi
    te_dt = _normalize_spoken_currency("29 Nov, 10:30 PM", "te-IN")
    assert "ఇరవై తొమ్మిది నవంబర్" in te_dt
    assert "రాత్రి పది గంటల ముప్పై నిమిషాలు" in te_dt

    # Hindi irregular numbers (79, 89, 1,25,000), units, UPI/names, paise
    assert _normalize_spoken_currency("₹1", "hi-IN") == "एक रुपया"
    assert _normalize_spoken_currency("₹79 और ₹89", "hi-IN") == "उनासी रुपये और नवासी रुपये"
    assert _normalize_spoken_currency("₹1,25,000", "hi-IN") == "एक लाख पच्चीस हज़ार रुपये"
    assert _normalize_spoken_currency("₹450.50", "hi-IN") == "चार सौ पचास रुपये पचास पैसे"
    hi_mixed = _normalize_spoken_currency("UPI पर Ramesh से 3 bags Basmati Rice मिला", "hi-IN")
    assert "यूपीआई" in hi_mixed
    assert "U P I" not in hi_mixed
    assert "रमेश" in hi_mixed
    assert "तीन बोरियां बासमती चावल" in hi_mixed

    # Expense readbacks & spoken briefings localize reasons/items cleanly (no "for transport" leak)
    exp_te = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "exp-te-1",
            "utterance": "ఖర్చు 250 రూపాయలు",
            "language": "te-IN",
            "output_language": "te-IN",
        },
    )
    assert exp_te.status_code == 200
    assert " for " not in exp_te.json()["readback_text"]

    exp_en_to_hi = client.post(
        "/api/v1/voice/interpret",
        json={
            "shop_id": DEFAULT_SHOP_ID,
            "session_id": "exp-hi-2",
            "utterance": "Spent 250 rupees on transport.",
            "language": "en-IN",
            "output_language": "hi-IN",
        },
    )
    assert exp_en_to_hi.status_code == 200
    assert " for " not in exp_en_to_hi.json()["readback_text"]
    assert "यातायात" in exp_en_to_hi.json()["readback_text"]

    # Verify ElevenLabs HTTP payload uses discrete stability=0.5 & language_code="te" for eleven_v3
    recorded_payloads = []

    class _FakeResp:
        status_code = 200
        content = b"ID3-fake-mp3"
        text = ""

        def raise_for_status(self) -> None:
            return None

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            recorded_payloads.append({"url": url, "json": json})
            return _FakeResp()

    monkeypatch.setenv("ELEVENLABS_API_KEY", "sk_test_mock_key_999")
    get_settings.cache_clear()
    voice_gateway._TTS_AUDIO_CACHE.clear()
    try:
        with monkeypatch.context() as mp:
            mp.setattr(voice_gateway.httpx, "Client", _FakeClient)
            res_te = voice_gateway.synthesize_speech("మొత్తం ₹9,200 ఉంది.", "te-IN")
            res_hi = voice_gateway.synthesize_speech("कुल ₹9,200 है।", "hi-IN")
            assert res_te["available"] is True
            assert res_te["provider"] == "elevenlabs:eleven_v3"
            assert recorded_payloads[0]["json"]["language_code"] == "te"
            assert recorded_payloads[0]["json"]["voice_settings"]["stability"] == 0.5
            assert "తొమ్మిది వేల రెండు వందల రూపాయలు" in recorded_payloads[0]["json"]["text"]

            assert res_hi["available"] is True
            assert res_hi["provider"] == "elevenlabs:eleven_flash_v2_5"
            assert recorded_payloads[1]["json"]["language_code"] == "hi"
            assert recorded_payloads[1]["json"]["voice_settings"]["stability"] == 0.5
            assert "नौ हज़ार दो सौ रुपये" in recorded_payloads[1]["json"]["text"]
    finally:
        monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
        get_settings.cache_clear()


def test_30_indian_accent_elevenlabs_discovery_and_natural_vernacular(client, monkeypatch):
    from app.core.config import get_settings
    from app.services import reminder_service, voice_gateway

    recorded_posts = []

    class _MockResponse:
        def __init__(self, status_code=200, payload=None, content=b""):
            self.status_code = status_code
            self._payload = payload or {}
            self.content = content
            self.text = ""

        def json(self):
            return self._payload

        def raise_for_status(self):
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

    class _DiscoveryClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None):
            return _MockResponse(
                200,
                payload={
                    "voices": [
                        {
                            "voice_id": "21m00Tcm4TlvDq8ikWAM",
                            "name": "Rachel",
                            "labels": {"accent": "american"},
                        },
                        {
                            "voice_id": "ind_aakash_01",
                            "name": "Aakash - Warm",
                            "labels": {"accent": "indian", "description": "warm conversational"},
                            "verified_languages": [
                                {"language": "en", "locale": "en-IN", "accent": "indian"},
                                {"language": "hi", "locale": "hi-IN", "accent": "indian"},
                            ],
                        },
                        {
                            "voice_id": "ind_ananya_te",
                            "name": "Ananya - Telugu",
                            "labels": {"accent": "indian", "language": "te"},
                            "verified_languages": [
                                {"language": "te", "locale": "te-IN", "accent": "indian"},
                            ],
                        },
                    ]
                },
            )

        def post(self, url, headers=None, json=None):
            recorded_posts.append({"url": url, "json": json})
            return _MockResponse(200, content=b"ID3-ind")

    monkeypatch.setenv("ELEVENLABS_API_KEY", "sk_test_discovery_123")
    get_settings.cache_clear()
    voice_gateway._TTS_AUDIO_CACHE.clear()
    voice_gateway._INDIAN_VOICE_CACHE.clear()
    try:
        with monkeypatch.context() as mp:
            mp.setattr(voice_gateway.httpx, "Client", _DiscoveryClient)
            res_en = voice_gateway.synthesize_speech("Hello ₹500 received.", "en-IN")
            res_te = voice_gateway.synthesize_speech("₹500 వచ్చాయి.", "te-IN")
            assert res_en["available"] is True
            assert res_te["available"] is True
            assert "ind_aakash_01" in recorded_posts[0]["url"]
            assert recorded_posts[0]["json"]["voice_settings"].get("use_speaker_boost") is True
            assert "ind_ananya_te" in recorded_posts[1]["url"]
            assert "use_speaker_boost" not in recorded_posts[1]["json"]["voice_settings"]
    finally:
        monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
        voice_gateway._INDIAN_VOICE_CACHE.clear()
        get_settings.cache_clear()

    hi_rem = reminder_service._build_draft_text("Sri Lakshmi Kirana", "Ramesh", 85000, "hi-IN")
    te_rem = reminder_service._build_draft_text("Sri Lakshmi Kirana", "Ramesh", 85000, "te-IN")
    assert "अनुस्मारक" not in hi_rem and "याद दिलाना था" in hi_rem
    assert "వినయపూర్వక" not in te_rem and "చిన్న గుర్తు" in te_rem









