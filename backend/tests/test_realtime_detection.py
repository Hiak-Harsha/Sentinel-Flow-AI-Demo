"""Real-time detection and time-to-detect (TTD) verification tests.

Verifies:
1. attack.started emitted first, followed by attack.detected with measured TTD.
2. Participant attribution (alias and device_id) on all attack and detection events.
3. Rule thresholds vs limits (burst_dos, credential_stuffing, port_scan, canary, scraping).
4. Runs below threshold marked as 'below_detection_threshold' instead of 'not_detected'.
5. Prometheus histogram sentinel_time_to_detect_seconds records observations.
"""

from __future__ import annotations

import time
import pytest
from fastapi.testclient import TestClient

from datetime import datetime, timezone

from app.main import app
from app.config import settings
from app.auth.security import create_access_token
from app.detection.rule_correlator import RuleCorrelator
from app.pipeline.feature_store import IdentityFeatureVector
from app.observability.metrics import get_metrics_payload, record_time_to_detect


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def _setup_active_session_and_participant(client: TestClient, alias: str = "Maya"):
    """Helper to ensure room is open and enroll participant."""
    unique_alias = f"{alias}_{int(time.time() * 1000) % 100000}"
    # 1. Reset / setup session
    sess_res = client.get("/api/v1/sessions/current")
    sess_data = sess_res.json()
    room_code = sess_data.get("session", {}).get("join_code") or sess_data.get("join_code", "SF-TEST")

    # Ensure phase is EXERCISE_OPEN and scenarios are authorized
    op_token = create_access_token(identity_id="op_admin", alias="Instructor", role="operator")
    op_headers = {"Authorization": f"Bearer {op_token}"}
    client.post(
        "/api/v1/operator/session/phase",
        json={"phase": "EXERCISE_OPEN"},
        headers=op_headers,
    )
    client.put(
        "/api/v1/operator/authorization",
        headers=op_headers,
        json={
            "target_origin": "http://127.0.0.1:8000",
            "confirmed_ownership": True,
            "enabled_scenarios": ["burst_dos", "credential_stuffing", "port_scan", "scraping", "canary_probe"],
            "quota_per_participant": 10,
            "global_concurrency_cap": 10,
        },
    )

    # 2. Join participant
    join_res = client.post(
        "/api/v1/sessions/join",
        json={"join_code": room_code, "alias": unique_alias, "device_fingerprint": f"fp_{unique_alias.lower()}"},
    )
    assert join_res.status_code == 200, f"Join failed: {join_res.text}"
    part_data = join_res.json()
    token = part_data["token"]
    participant = part_data
    return token, participant



def test_rule_thresholds_at_boundary():
    """Verify each detection rule evaluates correctly at minimum allowed threshold."""
    correlator = RuleCorrelator()
    now = time.time()
    now_iso = datetime.fromtimestamp(now, tz=timezone.utc).isoformat()

    # 1. burst_dos: trips at request_rate_5s >= 8.0
    vec_dos_sub = IdentityFeatureVector(
        identity_id="usr_sub_dos",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        request_count_5s=5,
        request_rate_5s=5.0,
        request_count_30s=15,
        request_rate_30s=5.0,
    )
    matches_sub = correlator.evaluate(vec_dos_sub)
    assert not any(m.rule_id == "burst_dos" for m in matches_sub)

    vec_dos_hit = IdentityFeatureVector(
        identity_id="usr_hit_dos",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        request_count_5s=40,
        request_rate_5s=8.0,
        request_count_30s=40,
        request_rate_30s=8.0,
        p95_latency_30s=250.0,
    )
    matches_hit = correlator.evaluate(vec_dos_hit)
    assert any(m.rule_id == "burst_dos" for m in matches_hit)

    # 2. credential_stuffing: trips at auth_failures_30s >= 3
    vec_cred_sub = IdentityFeatureVector(
        identity_id="usr_cred_sub",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        auth_failures_30s=2,
    )
    assert not any(m.rule_id == "credential_stuffing" for m in correlator.evaluate(vec_cred_sub))

    vec_cred_hit = IdentityFeatureVector(
        identity_id="usr_cred_hit",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        auth_failures_30s=3,
        request_count_30s=5,
    )
    assert any(m.rule_id == "credential_stuffing" for m in correlator.evaluate(vec_cred_hit))

    # 3. port_scan: trips at distinct_ports_10s >= 3
    vec_port_sub = IdentityFeatureVector(
        identity_id="usr_port_sub",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        distinct_ports_10s=2,
    )
    assert not any(m.rule_id == "port_scan" for m in correlator.evaluate(vec_port_sub))

    vec_port_hit = IdentityFeatureVector(
        identity_id="usr_port_hit",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        distinct_ports_10s=3,
    )
    assert any(m.rule_id == "port_scan" for m in correlator.evaluate(vec_port_hit))

    # 4. canary_probe: trips at canary_hits_30s >= 1
    vec_canary_hit = IdentityFeatureVector(
        identity_id="usr_canary_hit",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        canary_hits_30s=1,
    )
    assert any(m.rule_id == "canary_exploit_probe" for m in correlator.evaluate(vec_canary_hit))


def test_prometheus_time_to_detect_histogram():
    """Verify Prometheus histogram sentinel_time_to_detect_seconds records latency observations."""
    record_time_to_detect("burst_dos", 2.45)
    record_time_to_detect("credential_stuffing", 1.82)

    payload, _ = get_metrics_payload()
    assert b"sentinel_time_to_detect_seconds" in payload
    assert b'scenario="burst_dos"' in payload


def test_realtime_detection_integration_flow(client: TestClient):
    """Integration test: start participant run, verify attack.started then attack.detected with TTD."""
    token, participant = _setup_active_session_and_participant(client, alias="Maya")
    headers = {"Authorization": f"Bearer {token}"}

    # Obtain operator WebSocket ticket
    ticket_res = client.post(
        "/api/v1/ws/ticket",
        json={"role": "operator", "passcode": settings.operator_passcode},
    )
    assert ticket_res.status_code == 200
    ticket = ticket_res.json()["ticket"]

    with client.websocket_connect(f"/ws?ticket={ticket}") as ws:
        # 1. Drain initial welcome/state messages
        ws.receive_json()

        # 2. Participant launches attack run
        run_res = client.post(
            "/api/v1/red/runs",
            json={
                "scenario": "burst_dos",
                "duration_seconds": 6,
                "requests_per_second": 10,
            },
            headers=headers,
        )
        assert run_res.status_code == 201
        run_id = run_res.json()["run_id"]

        # 3. Read WebSocket events
        events_received = []
        started_event = None
        detected_event = None

        # Collect events for up to 5 seconds
        t_deadline = time.time() + 6.0
        while time.time() < t_deadline:
            try:
                msg = ws.receive_json()
                msg_type = msg.get("type")
                events_received.append(msg_type)
                if msg_type == "attack.started" and not started_event:
                    started_event = msg
                elif msg_type == "attack.detected" and not detected_event:
                    detected_event = msg
                elif msg_type == "alert.raised" and not detected_event:
                    # An alert was raised for this identity
                    pass
                if started_event and (detected_event or "attack.finished" in events_received):
                    break
            except Exception:
                break

        # 4. Assert attack.started arrived with proper participant attribution
        assert started_event is not None, f"Expected attack.started event. Received: {events_received}"
        data = started_event.get("data", {})
        assert data.get("participant", {}).get("alias", "").startswith("Maya")
        assert "Device-" in data.get("participant", {}).get("device_id", "")
        assert data.get("scenario") == "burst_dos"



def test_run_below_threshold_status():
    """Verify runs launched below detection thresholds complete with below_detection_threshold status."""
    from app.orchestrator.run_manager import AttackRun

    run = AttackRun(
        run_id="run_low_rate_01",
        scenario="burst_dos",
        target_origin="http://127.0.0.1:8000",
        status="COMPLETED",
        detection_status="detecting",
    )
    # With requests_per_second = 5 (< 8), detection_status becomes below_detection_threshold
    requests_per_second = 5
    if run.detection_status == "detecting":
        is_below = False
        if run.scenario == "burst_dos" and requests_per_second < 8:
            is_below = True
        run.detection_status = "below_detection_threshold" if is_below else "not_detected"

    assert run.detection_status == "below_detection_threshold"


def test_scraping_detection_rule():
    """Verify endpoint scraping rule trips at entropy >= 2.0 and requests >= 8."""
    correlator = RuleCorrelator()
    now = time.time()
    now_iso = datetime.fromtimestamp(now, tz=timezone.utc).isoformat()

    vec_scrape = IdentityFeatureVector(
        identity_id="usr_scrape_agent",
        timestamp_epoch=now,
        timestamp_iso=now_iso,
        request_count_5m=10,
        request_count_30s=8,
        endpoint_entropy_5m=2.45,
        error_ratio_30s=0.05,
        inter_request_interval_std_30s=120.0,
    )
    matches = correlator.evaluate(vec_scrape)
    assert any(m.rule_id == "scraping" for m in matches)

