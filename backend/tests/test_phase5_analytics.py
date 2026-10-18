"""Tests for Phase 5 Analytics, Explanations, Identity Timeseries, and Summaries."""

from __future__ import annotations

import time
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline.feature_store import IdentityFeatureVector


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_analytics_summary_endpoint(client: TestClient):
    """Verify GET /api/v1/analytics/summary returns genuine aggregated operational metrics."""
    resp = client.get("/api/v1/analytics/summary")
    assert resp.status_code == 200
    data = resp.json()

    assert "total_completed_runs" in data
    assert "runs_detected" in data
    assert "detection_rate" in data
    assert "scenarios" in data
    assert "confusion_matrix" in data
    assert "alert_triage" in data
    assert "current_requests_per_sec" in data
    assert "active_identities_count" in data

    cm = data["confusion_matrix"]
    assert "tp" in cm
    assert "fp" in cm
    assert "fn" in cm
    assert "tn" in cm


def test_identity_series_endpoint(client: TestClient):
    """Verify GET /api/v1/identities/{id}/series returns genuine series without fake fallback data."""
    # 1. Non-existent identity returns empty series and cold-start priors
    resp = client.get("/api/v1/identities/id_test_empty/series")
    assert resp.status_code == 200
    empty_data = resp.json()
    assert empty_data["identity_id"] == "id_test_empty"
    assert empty_data["series"] == []
    assert empty_data["baseline_maturity"] == 0.0
    assert empty_data["maturity_state"] == "COLD_START"
    assert "baseline_mean" in empty_data
    assert "upper_2sigma" in empty_data

    # 2. Ingest genuine feature vectors into feature_store
    fstore = app.state.feature_store
    vec = IdentityFeatureVector(
        identity_id="id_test_active",
        timestamp_epoch=time.time(),
        timestamp_iso="2026-10-18T09:30:00Z",
        request_rate_5s=14.5,
        byte_volume_in_5s=4500,
        byte_volume_out_5s=8200,
        auth_failures_30s=3,
    )
    fstore.put_identity_features(vec)

    # 3. Query identity series again
    resp2 = client.get("/api/v1/identities/id_test_active/series")
    assert resp2.status_code == 200
    active_data = resp2.json()
    assert active_data["identity_id"] == "id_test_active"
    assert len(active_data["series"]) >= 1

    point = active_data["series"][-1]
    assert point["observed"] == 14.5
    assert point["request_rate"] == 14.5
    assert "baseline_mean" in point
    assert "upper_band" in point
    assert "timestamp" in point
    assert "time" in point


def test_alert_explanation_endpoint(client: TestClient):
    """Verify GET /api/v1/alerts/{id}/explanation returns local and global explanations."""
    # 1. Nonexistent alert returns 404
    resp404 = client.get("/api/v1/alerts/nonexistent_alert_id/explanation")
    assert resp404.status_code == 404

    # 2. Save a real alert into event store with evidence
    event_store = app.state.event_store
    alert_id = f"test_alert_{int(time.time())}"
    event_store.save_alert({
        "alert_id": alert_id,
        "session_id": "test_session",
        "rule_id": "T1110",
        "name": "Brute Force Attack Detected",
        "severity": "HIGH",
        "identity_id": "participant_expl_test",
        "threat_score": 0.92,
        "evidence": {
            "evidence_snapshot": {
                "request_rate_5s": 45.0,
                "auth_failures_30s": 15,
                "byte_volume_in_5s": 12000,
            },
            "explanation": [
                {
                    "feature": "auth_failures_30s",
                    "value": 15,
                    "baseline": 0,
                    "z_score": 5.2,
                    "reason": "15 auth failures in 30s exceeds baseline",
                }
            ],
        },
    })

    # 3. Query explanation for newly created alert
    resp = client.get(f"/api/v1/alerts/{alert_id}/explanation")
    assert resp.status_code == 200
    data = resp.json()
    assert data["alert_id"] == alert_id
    assert data["identity_id"] == "participant_expl_test"
    assert data["threat_score"] == 0.92
    assert isinstance(data["explanations"], list)
    assert isinstance(data["global_feature_importance"], list)


def test_unified_telemetry_timeseries_contract(client: TestClient):
    """Verify /api/v1/telemetry/timeseries returns unified schema with threat level and rate."""
    # Ingest one sample to ensure non-empty timeseries
    fstore = app.state.feature_store
    vec = IdentityFeatureVector(
        identity_id="telemetry_test_dev",
        timestamp_epoch=time.time(),
        timestamp_iso="2026-10-18T09:35:00Z",
        request_rate_5s=5.0,
        byte_volume_in_5s=1000,
        byte_volume_out_5s=2000,
    )
    fstore.put_identity_features(vec)

    # Query v1 route
    resp_v1 = client.get("/api/v1/telemetry/timeseries?limit=10")
    assert resp_v1.status_code == 200
    data_v1 = resp_v1.json()
    assert "timeseries" in data_v1
    assert "source" in data_v1
    assert len(data_v1["timeseries"]) > 0

    point = data_v1["timeseries"][-1]
    assert "timestamp" in point
    assert "time" in point
    assert "requests_per_sec" in point
    assert "requests" in point
    assert "baseline" in point
    assert "threat_level" in point

    # Query legacy route
    resp_leg = client.get("/api/telemetry/timeseries?limit=10")
    assert resp_leg.status_code == 200
    data_leg = resp_leg.json()
    assert "timeseries" in data_leg
    assert len(data_leg["timeseries"]) > 0
