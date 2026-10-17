"""Comprehensive Tests for RunLimits Single Source of Truth and Participant Boundaries.

Verifies:
1. RunLimits defaults and operator ceiling validation.
2. Boundary enforcement (min, max, max+1) returning HTTP 422 with clear range explanations.
3. Successful launch of higher rate/duration (e.g. 30s, 40 req/s) without silent clamping.
4. Authorization serialization in GET /api/v1/sessions/current.
5. Per-participant concurrent run limit (1 active run max) returning 429.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.auth.security import create_access_token
from app.limits import (
    HARD_CEILING_MAX_DURATION,
    HARD_CEILING_MAX_RATE,
    RunLimits,
    get_active_limits,
    set_active_limits,
)


@pytest.fixture(autouse=True)
def reset_limits():
    """Ensure clean RunLimits and reset emergency stop before and after each test."""
    set_active_limits(RunLimits())
    from app.orchestrator.routes import get_run_manager
    try:
        rm = get_run_manager()
        rm.reset_emergency_stop()
    except Exception:
        pass
    yield
    set_active_limits(RunLimits())


def test_run_limits_defaults_and_operator_ceilings():
    limits = RunLimits()
    assert limits.min_duration_seconds == 5
    assert limits.max_duration_seconds == 60
    assert limits.min_requests_per_second == 1
    assert limits.max_requests_per_second == 50
    assert limits.max_effects_per_run == 2000
    assert limits.quota_per_participant == 20
    assert limits.global_concurrency == 10
    assert limits.max_concurrent_runs_per_participant == 1

    # Valid operator update within hard ceilings
    limits.validate_and_clamp_operator_update({
        "max_duration_seconds": 120,
        "max_requests_per_second": 100,
        "max_effects_per_run": 5000,
        "quota_per_participant": 200,
        "global_concurrency": 30,
    })
    assert limits.max_duration_seconds == 120
    assert limits.max_requests_per_second == 100

    # Exceeding hard ceilings raises ValueError
    with pytest.raises(ValueError, match="cannot exceed 120s"):
        limits.validate_and_clamp_operator_update({"max_duration_seconds": 130})

    with pytest.raises(ValueError, match="cannot exceed 100 req/s"):
        limits.validate_and_clamp_operator_update({"max_requests_per_second": 101})

    with pytest.raises(ValueError, match="cannot exceed 5000"):
        limits.validate_and_clamp_operator_update({"max_effects_per_run": 5001})


def test_authorization_object_in_session_current():
    with TestClient(app) as client:
        res = client.get("/api/v1/sessions/current")
        assert res.status_code == 200
        data = res.json()
        assert "authorization" in data
        auth = data["authorization"]
        assert auth["quota_per_participant"] == 20
        assert auth["effects_per_run_max"] == 2000
        assert auth["duration_range"] == [5, 60]
        assert auth["rate_range"] == [1, 50]
        assert auth["global_concurrency"] == 10
        assert "runs_used_by_you" in auth
        assert "active_runs" in auth


def test_participant_launch_at_higher_limits_no_clamp():
    """Verify participant can launch a 30s, 40 req/s run without silent clamping."""
    op_token = create_access_token(identity_id="op_admin", alias="Admin", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}

    with TestClient(app) as client:
        # Create session and open exercise
        client.post("/api/v1/sessions", headers=op_headers)
        client.post("/api/v1/operator/session/phase", headers=op_headers, json={"phase": "EXERCISE_OPEN"})

        # Record ownership consent
        client.put(
            "/api/v1/operator/authorization",
            headers=op_headers,
            json={
                "target_origin": "http://127.0.0.1:8000",
                "confirmed_ownership": True,
            },
        )

        # Join participant
        sess_curr = client.get("/api/v1/sessions/current").json()
        join_code = sess_curr["session"]["join_code"]
        join_res = client.post("/api/v1/sessions/join", json={"join_code": join_code, "alias": "SpeedDemon"})
        assert join_res.status_code == 200
        pt_headers = {"Authorization": f"Bearer {join_res.json()['access_token']}"}

        # Launch 30s, 40 req/s run
        launch_res = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={
                "scenario": "burst_dos",
                "duration_seconds": 30,
                "requests_per_second": 40,
            },
        )
        assert launch_res.status_code == 201, launch_res.text
        run_data = launch_res.json()
        assert run_data["status"] == "started"
        assert "run_id" in run_data


def test_participant_launch_boundary_violations_return_422():
    """Verify out-of-boundary parameters return HTTP 422 with allowed ranges in message."""
    op_token = create_access_token(identity_id="op_admin", alias="Admin", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}

    with TestClient(app) as client:
        client.post("/api/v1/sessions", headers=op_headers)
        client.post("/api/v1/operator/session/phase", headers=op_headers, json={"phase": "EXERCISE_OPEN"})
        client.put(
            "/api/v1/operator/authorization",
            headers=op_headers,
            json={"target_origin": "http://127.0.0.1:8000", "confirmed_ownership": True},
        )

        sess_curr = client.get("/api/v1/sessions/current").json()
        join_code = sess_curr["session"]["join_code"]
        join_res = client.post("/api/v1/sessions/join", json={"join_code": join_code, "alias": "BoundaryTester"})
        pt_headers = {"Authorization": f"Bearer {join_res.json()['access_token']}"}

        # 1. duration = 130s (exceeds default max 60 and ceiling 120)
        res_130 = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 130, "requests_per_second": 10},
        )
        assert res_130.status_code == 422
        assert "duration_seconds=130 is outside allowed range [5, 60]" in res_130.json()["detail"]

        # 2. duration = 4s (below min 5s)
        res_low_dur = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 4, "requests_per_second": 10},
        )
        assert res_low_dur.status_code == 422
        assert "duration_seconds=4 is outside allowed range [5, 60]" in res_low_dur.json()["detail"]

        # 3. rate = 51 req/s (exceeds default max 50)
        res_high_rate = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 10, "requests_per_second": 51},
        )
        assert res_high_rate.status_code == 422
        assert "requests_per_second=51 is outside allowed range [1, 50]" in res_high_rate.json()["detail"]

        # 4. rate = 0 (below min 1)
        res_zero_rate = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 10, "requests_per_second": 0},
        )
        assert res_zero_rate.status_code == 422
        assert "requests_per_second=0 is outside allowed range [1, 50]" in res_zero_rate.json()["detail"]

        # 5. effects exceed max (e.g. 50s * 50 req/s = 2500 effects > 2000 max)
        res_high_effects = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 50, "requests_per_second": 50},
        )
        assert res_high_effects.status_code == 422
        assert "exceeds maximum allowed per run (2000)" in res_high_effects.json()["detail"]


def test_concurrent_run_limit_per_participant():
    """Verify participant cannot have more than 1 concurrent active run (returns 429)."""
    op_token = create_access_token(identity_id="op_admin", alias="Admin", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}

    with TestClient(app) as client:
        client.post("/api/v1/sessions", headers=op_headers)
        client.post("/api/v1/operator/session/phase", headers=op_headers, json={"phase": "EXERCISE_OPEN"})
        client.put(
            "/api/v1/operator/authorization",
            headers=op_headers,
            json={"target_origin": "http://127.0.0.1:8000", "confirmed_ownership": True},
        )

        sess_curr = client.get("/api/v1/sessions/current").json()
        join_code = sess_curr["session"]["join_code"]
        join_res = client.post("/api/v1/sessions/join", json={"join_code": join_code, "alias": "MultiRunner"})
        pt_headers = {"Authorization": f"Bearer {join_res.json()['access_token']}"}

        # First run starts successfully
        run1 = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 10, "requests_per_second": 5},
        )
        assert run1.status_code == 201

        # Second concurrent launch attempt should receive 429
        run2 = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "burst_dos", "duration_seconds": 10, "requests_per_second": 5},
        )
        assert run2.status_code == 429
        assert "Participant concurrent run limit reached" in run2.json()["detail"]
