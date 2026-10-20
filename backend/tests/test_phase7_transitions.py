"""Phase 7 Test Suite: Operator phase orchestration and participant view synchronization.

Verifies:
1. Full transition lifecycle: LOBBY -> BASELINE -> EXERCISE_OPEN -> DEBRIEF -> CLOSED.
2. Attack route authorization restrictions per phase (423 Locked outside EXERCISE_OPEN).
3. WebSocket delivery of session.phase_changed events on the public channel.
"""

from __future__ import annotations

import time
from typing import Generator
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.auth.security import create_access_token


@pytest.fixture(scope="module")
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as c:
        yield c


@pytest.fixture
def operator_token() -> str:
    return create_access_token(
        identity_id="op_lead_01",
        alias="SOC Lead",
        role="operator",
        extra_claims={"session_id": "session_phase7_test"},
    )


@pytest.fixture
def participant_token(client: TestClient) -> str:
    session_res = client.get("/api/sessions/current")
    join_code = session_res.json()["session"]["join_code"]
    res = client.post("/api/sessions/join", json={"join_code": join_code, "alias": "TransitionTester"})
    token = res.json().get("access_token") or res.json().get("token")
    if not token:
        token = create_access_token(
            identity_id=res.json().get("device_id", "pt_test_01"),
            alias="TransitionTester",
            role="participant",
        )
    return token


def _authorize_target(client: TestClient, operator_token: str) -> None:
    headers = {"Authorization": f"Bearer {operator_token}"}
    client.put(
        "/api/v1/operator/authorization",
        headers=headers,
        json={
            "target_origin": "http://127.0.0.1:8000",
            "confirmed_ownership": True,
            "enabled_scenarios": ["burst_dos", "credential_stuffing"],
            "quota_per_participant": 10,
            "global_concurrency_cap": 5,
        },
    )


def test_full_phase_transition_lifecycle(client: TestClient, operator_token: str, participant_token: str):
    """Test transitions through LOBBY -> BASELINE -> EXERCISE_OPEN -> DEBRIEF -> CLOSED."""
    op_headers = {"Authorization": f"Bearer {operator_token}"}
    part_headers = {"Authorization": f"Bearer {participant_token}"}

    phases = ["LOBBY", "BASELINE", "EXERCISE_OPEN", "DEBRIEF", "CLOSED"]
    for ph in phases:
        res = client.post("/api/v1/operator/session/phase", json={"phase": ph}, headers=op_headers)
        assert res.status_code == 200, f"Failed transitioning to {ph}: {res.text}"
        data = res.json()
        assert data["status"] == "success"
        assert data["session"]["phase"] == ph

        cur = client.get("/api/sessions/current")
        assert cur.json()["session"]["phase"] == ph

    # Rejection of invalid phase
    res_invalid = client.post("/api/v1/operator/session/phase", json={"phase": "INVALID_PHASE"}, headers=op_headers)
    assert res_invalid.status_code == 400
    assert "Invalid exercise phase" in res_invalid.json().get("detail", "")

    # Rejection of non-operator trying to transition phase
    res_forbidden = client.post("/api/v1/operator/session/phase", json={"phase": "LOBBY"}, headers=part_headers)
    assert res_forbidden.status_code == 403

    # Clean up: restore EXERCISE_OPEN for subsequent tests in suite
    client.post("/api/v1/operator/session/phase", json={"phase": "EXERCISE_OPEN"}, headers=op_headers)


def test_attack_authorization_phase_gating(client: TestClient, operator_token: str, participant_token: str):
    """Test attack routes are strictly locked (423 Locked) outside EXERCISE_OPEN."""
    op_headers = {"Authorization": f"Bearer {operator_token}"}
    part_headers = {"Authorization": f"Bearer {participant_token}"}
    _authorize_target(client, operator_token)

    attack_payload = {
        "scenario": "burst_dos",
        "duration_seconds": 5,
        "requests_per_second": 5,
    }

    # 1. In LOBBY -> 423
    client.post("/api/v1/operator/session/phase", json={"phase": "LOBBY"}, headers=op_headers)
    res_lobby = client.post("/api/v1/red/runs", json=attack_payload, headers=part_headers)
    assert res_lobby.status_code == 423
    assert "locked" in res_lobby.json().get("detail", "").lower()

    # 2. In BASELINE -> 423
    client.post("/api/v1/operator/session/phase", json={"phase": "BASELINE"}, headers=op_headers)
    res_base = client.post("/api/v1/red/runs", json=attack_payload, headers=part_headers)
    assert res_base.status_code == 423

    # 3. In DEBRIEF -> 423
    client.post("/api/v1/operator/session/phase", json={"phase": "DEBRIEF"}, headers=op_headers)
    res_debrief = client.post("/api/v1/red/runs", json=attack_payload, headers=part_headers)
    assert res_debrief.status_code == 423

    # 4. In CLOSED -> 423
    client.post("/api/v1/operator/session/phase", json={"phase": "CLOSED"}, headers=op_headers)
    res_closed = client.post("/api/v1/red/runs", json=attack_payload, headers=part_headers)
    assert res_closed.status_code == 423

    # 5. In EXERCISE_OPEN -> 201 Created
    client.post("/api/v1/operator/session/phase", json={"phase": "EXERCISE_OPEN"}, headers=op_headers)
    res_open = client.post("/api/v1/red/runs", json=attack_payload, headers=part_headers)
    assert res_open.status_code == 201
    run_id = res_open.json()["run_id"]
    client.post(f"/api/v1/red/runs/{run_id}/stop", headers=part_headers)


def test_websocket_broadcasts_session_phase_changed(client: TestClient, operator_token: str):
    """Test that session.phase_changed events are delivered to connected WebSocket clients."""
    op_headers = {"Authorization": f"Bearer {operator_token}"}

    ticket_res = client.post(
        "/api/v1/ws/ticket",
        json={"role": "operator", "passcode": settings.operator_passcode},
    )
    assert ticket_res.status_code == 200
    ticket = ticket_res.json()["ticket"]

    with client.websocket_connect(f"/ws?ticket={ticket}") as ws:
        # Drain initial connect message
        try:
            ws.receive_json()
        except Exception:
            pass

        # Operator changes phase to BASELINE
        client.post("/api/v1/operator/session/phase", json={"phase": "BASELINE"}, headers=op_headers)

        # Receive WebSocket message
        received = False
        deadline = time.time() + 4.0
        while time.time() < deadline:
            try:
                msg = ws.receive_json()
                if msg.get("type") == "session.phase_changed":
                    assert msg.get("data", {}).get("phase") == "BASELINE"
                    received = True
                    break
            except Exception:
                break
        assert received, "WebSocket did not receive session.phase_changed event within deadline"

        # Restore EXERCISE_OPEN
        client.post("/api/v1/operator/session/phase", json={"phase": "EXERCISE_OPEN"}, headers=op_headers)

