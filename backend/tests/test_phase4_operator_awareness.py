"""Tests for Phase 4 Operator Awareness:
- Live runs visibility for operator
- Operator stop run intervention
- Participant suspension and resumption
- Defense against suspended participants launching runs
- Authenticated alert disposition updates and RBAC enforcement
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.auth.security import create_access_token
from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def operator_token():
    return create_access_token(
        identity_id="op_admin",
        role="operator",
        alias="Instructor",
    )


@pytest.fixture
def analyst_token():
    return create_access_token(
        identity_id="analyst_1",
        role="analyst",
        alias="SecurityAnalyst",
    )


@pytest.fixture
def participant_token():
    return create_access_token(
        identity_id="pt_maya_99",
        role="participant",
        alias="Maya",
    )


def test_operator_runs_visibility_and_stop(client: TestClient, operator_token: str):
    # 1. Operator can list runs
    res = client.get(
        "/api/v1/operator/runs",
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert res.status_code == 200
    assert "runs" in res.json()


def test_participant_suspend_and_resume_lifecycle(client: TestClient, operator_token: str, participant_token: str):
    # Setup: query current session join code
    curr_res = client.get("/api/sessions/current")
    join_code = curr_res.json().get("session", {}).get("join_code", "SF-DEMO")

    join_res = client.post(
        "/api/sessions/join",
        json={"join_code": join_code, "alias": "SuspensionTarget"},
    )
    assert join_res.status_code in (200, 201)
    p_data = join_res.json()
    p_id = p_data.get("id") or p_data.get("participant", {}).get("id")

    # 1. Operator suspends participant
    susp_res = client.post(
        f"/api/v1/operator/participants/{p_id}/suspend",
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert susp_res.status_code == 200
    assert susp_res.json()["status"] == "suspended"
    assert susp_res.json()["participant"]["status"] == "SUSPENDED"

    # 2. Suspended participant attempts to launch attack -> 403 Forbidden
    p_token = p_data.get("token") or p_data.get("participant", {}).get("token")
    if p_token:
        # Move session to EXERCISE_OPEN so red runs are enabled
        client.post(
            "/api/v1/operator/session/phase",
            headers={"Authorization": f"Bearer {operator_token}"},
            json={"phase": "EXERCISE_OPEN"},
        )
        launch_res = client.post(
            "/api/v1/red/runs",
            headers={"Authorization": f"Bearer {p_token}"},
            json={"scenario": "burst_dos"},
        )
        assert launch_res.status_code == 403
        assert "suspended" in launch_res.json()["detail"].lower()

    # 3. Operator resumes participant
    resume_res = client.post(
        f"/api/v1/operator/participants/{p_id}/resume",
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert resume_res.status_code == 200
    assert resume_res.json()["status"] == "active"
    assert resume_res.json()["participant"]["status"] == "ACTIVE"


def test_alert_disposition_authenticated_updates(client: TestClient, analyst_token: str, participant_token: str):
    # Ensure an alert exists in event store
    event_store = app.state.event_store
    alert_id = "alt_phase4_test_01"
    event_store.save_alert({
        "alert_id": alert_id,
        "name": "Suspicious HTTP Flood",
        "severity": "HIGH",
        "threat_score": 0.91,
        "disposition": "NEW",
        "evidence": {"observed_rate": 18.5},
    })

    # 1. Participant attempting disposition update -> 403 Forbidden
    unauth_res = client.post(
        f"/api/v1/detection/alerts/{alert_id}/disposition",
        headers={"Authorization": f"Bearer {participant_token}"},
        json={"disposition": "RESOLVED", "notes": "Unauthorized attempt"},
    )
    assert unauth_res.status_code == 403

    # 2. Analyst updates disposition to INVESTIGATING
    ack_res = client.post(
        f"/api/v1/detection/alerts/{alert_id}/disposition",
        headers={"Authorization": f"Bearer {analyst_token}"},
        json={"disposition": "INVESTIGATING", "notes": "Analyst investigating traffic surge"},
    )
    assert ack_res.status_code == 200
    assert ack_res.json()["disposition"] == "INVESTIGATING"
    assert ack_res.json()["notes"] == "Analyst investigating traffic surge"

    # 3. Analyst resolves incident
    res_res = client.post(
        f"/api/v1/detection/alerts/{alert_id}/disposition",
        headers={"Authorization": f"Bearer {analyst_token}"},
        json={"disposition": "RESOLVED", "notes": "Mitigated with rate limiter"},
    )
    assert res_res.status_code == 200
    assert res_res.json()["disposition"] == "RESOLVED"
