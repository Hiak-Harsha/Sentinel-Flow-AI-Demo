"""Comprehensive Auth and Security Coverage Test Suite for Sentinel Flow.

Verifies:
1. All non-GET API routes enforce authentication or are explicitly in the PUBLIC_ROUTES allowlist.
2. Participant credentials (token, raw_token, access_token) are never exposed via GET /api/sessions/participants,
   GET /api/sessions/current, or /api/session.
3. Sequential/random device_id and participant_id cannot authenticate as credentials (401 Unauthorized).
4. Phase lock strictly enforces 423 outside EXERCISE_OPEN without auto-advance bypass.
5. Join requires exact active room code (rejecting SF-DEMO/DEMO bypasses) and non-empty alias.
"""

from __future__ import annotations

import os
from typing import Any
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.auth.security import create_access_token
from app.services.session_service import SessionService


PUBLIC_NON_GET_ROUTES = {
    # Public join & participant enrollment
    "/api/sessions/join",
    "/api/v1/sessions/join",
    # Operator passcode authentication
    "/api/identity/operator-login",
    "/api/v1/auth/operator-login",
    "/api/v1/api/identity/operator-login",
    # Public agent identity registration & validation
    "/api/identity/register",
    "/api/identity/validate",
    "/api/v1/api/identity/register",
    "/api/v1/api/identity/validate",
    # Token refresh & logout
    "/api/v1/auth/refresh",
    "/api/v1/auth/logout",
    # Academic ML model evaluation (public demo)
    "/api/academic-model/predict",
    "/api/v1/academic-model/predict",
    "/api/v1/models/predict",
    # Sensor telemetry sample probe
    "/api/v1/sensor/sample",
    # Synthetic lab honeypot targets
    "/lab-target/auth/login",
    "/lab-target/canary/{probe_type}",
    "/lab-target/sensor/port-probe",
    # Webhook receiver and reverse proxy targets
    "/api/webhook/target-event",
    "/proxy/{path:path}",
}


def _extract_all_endpoints(app):
    results = []
    for r in app.routes:
        if type(r).__name__ == "_IncludedRouter":
            pfx = r.include_context.prefix or ""
            for sub_r in r.original_router.routes:
                if type(sub_r).__name__ == "_IncludedRouter":
                    pfx2 = pfx + (sub_r.include_context.prefix or "")
                    for sub2 in sub_r.original_router.routes:
                        if hasattr(sub2, "path"):
                            results.append((pfx2 + sub2.path, getattr(sub2, "methods", set()), sub2))
                elif hasattr(sub_r, "path"):
                    results.append((pfx + sub_r.path, getattr(sub_r, "methods", set()), sub_r))
        elif hasattr(r, "path"):
            results.append((r.path, getattr(r, "methods", set()), r))
    return results


def test_non_get_routes_enforce_auth_or_are_in_public_allowlist():
    """Walk all application endpoints and verify every mutating non-GET route is either

    in PUBLIC_NON_GET_ROUTES or enforces role/actor dependency.
    """
    endpoints = _extract_all_endpoints(app)
    unprotected: list[str] = []

    for path, methods, route in endpoints:
        non_get = [m for m in methods if m not in ("GET", "HEAD", "OPTIONS")]
        if not non_get:
            continue

        if path in PUBLIC_NON_GET_ROUTES:
            continue

        # Check route dependencies or endpoint function parameters
        has_auth = False
        deps = getattr(route, "dependencies", []) or []
        for dep in deps:
            dep_name = getattr(dep.dependency, "__name__", "").lower()
            if any(k in dep_name for k in ("role", "auth", "actor", "operator", "verify")):
                has_auth = True
                break

        if not has_auth:
            endpoint_fn = getattr(route, "endpoint", None)
            if endpoint_fn:
                import inspect
                sig = inspect.signature(endpoint_fn)
                for param in sig.parameters.values():
                    default_str = str(param.default)
                    annotation_str = str(param.annotation)
                    if (
                        "require_role" in default_str
                        or "get_current_user" in default_str
                        or "verify_operator_token" in default_str
                        or "Actor" in annotation_str
                        or "UserContext" in annotation_str
                    ):
                        has_auth = True
                        break

        if not has_auth:
            unprotected.append(f"{non_get} {path}")

    assert not unprotected, (
        f"The following non-GET routes lack authentication dependencies and are outside PUBLIC_ROUTES:\n"
        + "\n".join(unprotected)
    )


def test_participant_tokens_never_exposed_via_api():
    """Verify participant credentials (token, raw_token, access_token) are never leaked in session listings."""
    op_token = create_access_token(identity_id="op_lead", alias="Lead Operator", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}

    with TestClient(app) as client:
        # Create session
        sess_res = client.post("/api/v1/sessions", headers=op_headers)
        assert sess_res.status_code == 200
        join_code = sess_res.json()["join_code"]

        # Join a participant
        join_res = client.post(
            "/api/v1/sessions/join",
            json={"join_code": join_code, "alias": "EchoRed"},
        )
        assert join_res.status_code == 200
        join_data = join_res.json()
        assert "access_token" in join_data

        # 1. Unauthenticated request to /api/sessions/participants is 401/403
        unauth_resp = client.get("/api/sessions/participants")
        assert unauth_resp.status_code in (401, 403)

        unauth_v1_resp = client.get("/api/v1/sessions/participants")
        assert unauth_v1_resp.status_code in (401, 403)

        # 2. Operator fetch of participants list must strip all tokens
        op_part_resp = client.get("/api/v1/sessions/participants", headers=op_headers)
        assert op_part_resp.status_code == 200
        participants = op_part_resp.json().get("participants", [])
        assert len(participants) >= 1
        for p in participants:
            assert "token" not in p, f"Leaked 'token' in participant: {p}"
            assert "raw_token" not in p, f"Leaked 'raw_token' in participant: {p}"
            assert "access_token" not in p, f"Leaked 'access_token' in participant: {p}"

        # 3. GET /api/sessions/current must also strip all participant tokens
        curr_resp = client.get("/api/sessions/current")
        assert curr_resp.status_code == 200
        curr_parts = curr_resp.json().get("participants", [])
        for p in curr_parts:
            assert "token" not in p, f"Leaked 'token' in /api/sessions/current: {p}"
            assert "raw_token" not in p, f"Leaked 'raw_token' in /api/sessions/current: {p}"
            assert "access_token" not in p, f"Leaked 'access_token' in /api/sessions/current: {p}"


def test_device_id_or_participant_id_rejected_as_credential():
    """Verify that presenting a sequential or random device_id or participant_id as Bearer token returns 401."""
    op_token = create_access_token(identity_id="op_lead", alias="Lead Operator", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}

    with TestClient(app) as client:
        sess_res = client.post("/api/v1/sessions", headers=op_headers)
        join_code = sess_res.json()["join_code"]

        join_res = client.post(
            "/api/v1/sessions/join",
            json={"join_code": join_code, "alias": "Infiltrator"},
        )
        assert join_res.status_code == 200
        p_data = join_res.json()
        device_id = p_data["device_id"]
        participant_id = p_data["id"]

        # Present device_id as credential -> 401
        dev_auth = {"Authorization": f"Bearer {device_id}"}
        who_dev = client.get("/api/identity/whoami", headers=dev_auth)
        assert who_dev.status_code == 401

        # Present participant UUID as credential -> 401
        pid_auth = {"Authorization": f"Bearer {participant_id}"}
        who_pid = client.get("/api/identity/whoami", headers=pid_auth)
        assert who_pid.status_code == 401

        # Sequential device ID attack attempt -> 401
        seq_auth = {"Authorization": "Bearer Device-01"}
        who_seq = client.get("/api/identity/whoami", headers=seq_auth)
        assert who_seq.status_code == 401


def test_phase_lock_strictly_enforced_no_auto_advance():
    """Verify launching attacks outside EXERCISE_OPEN returns 423 Locked and does not auto-advance."""
    op_token = create_access_token(identity_id="op_lead", alias="Lead Operator", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}

    with TestClient(app) as client:
        sess_res = client.post("/api/v1/sessions", headers=op_headers)
        join_code = sess_res.json()["join_code"]

        # Ensure phase is LOBBY
        phase_res = client.post("/api/v1/operator/session/phase", headers=op_headers, json={"phase": "LOBBY"})
        assert phase_res.status_code == 200
        assert phase_res.json()["session"]["phase"] == "LOBBY"

        # Join participant
        join_res = client.post(
            "/api/v1/sessions/join",
            json={"join_code": join_code, "alias": "GhostRider"},
        )
        assert join_res.status_code == 200
        pt_headers = {"Authorization": f"Bearer {join_res.json()['access_token']}"}

        # Attempt to launch run in LOBBY -> 423 Locked
        launch_res = client.post(
            "/api/v1/red/runs",
            headers=pt_headers,
            json={"scenario": "credential_stuffing", "duration_seconds": 10, "requests_per_second": 10},
        )
        assert launch_res.status_code == 423
        assert "LOCKED" in launch_res.text.upper() or "NOT OPEN" in launch_res.text.upper()

        # Phase must remain LOBBY (no auto-advance to EXERCISE_OPEN)
        curr = client.get("/api/sessions/current").json()
        assert curr["session"]["phase"] == "LOBBY"


def test_join_rejects_bypasses_and_empty_alias():
    """Verify room code join rejects empty alias and legacy fallback codes."""
    with TestClient(app) as client:
        # 1. Empty alias rejected
        res_empty = client.post("/api/v1/sessions/join", json={"join_code": "ANYCODE", "alias": ""})
        assert res_empty.status_code in (400, 422)

        res_ws = client.post("/api/v1/sessions/join", json={"join_code": "ANYCODE", "alias": "   "})
        assert res_ws.status_code in (400, 422)

        # 2. Legacy bypass codes rejected
        for bad_code in ["SF-DEMO", "DEMO", "SF-XXXX", "SF-LAB", "DEFAULT"]:
            res_bad = client.post("/api/v1/sessions/join", json={"join_code": bad_code, "alias": "Hacker"})
            # When active session has a different code, must be rejected
            curr_code = client.get("/api/sessions/current").json().get("session", {}).get("join_code", "")
            if bad_code != curr_code:
                assert res_bad.status_code in (400, 422)
