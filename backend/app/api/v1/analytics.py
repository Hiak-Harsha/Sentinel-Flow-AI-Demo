"""Analytics summary, local model explainability, and per-identity timeseries."""

from __future__ import annotations

import logging
import statistics
import time
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request

logger = logging.getLogger("sentinel_flow.api.v1.analytics")

router = APIRouter(tags=["Analytics & Explainability"])


@router.get("/alerts/{alert_id}/explanation", summary="Local feature attribution explanation for an alert")
@router.get("/detection/alerts/{alert_id}/explanation", summary="Local feature attribution explanation for an alert (alias)")
async def get_alert_explanation(request: Request, alert_id: str) -> dict[str, Any]:
    """Return local SHAP/attribution factors for a specific alert or incident."""
    event_store = request.app.state.event_store
    det_engine = request.app.state.detection_engine
    feature_store = request.app.state.feature_store
    academic = getattr(request.app.state, "academic", None)

    # 1. Locate the alert across event_store and in-memory alert history
    target_alert: dict[str, Any] | None = None
    alerts = event_store.list_alerts(limit=500)
    for a in alerts:
        if a.get("alert_id") == alert_id or a.get("id") == alert_id:
            target_alert = a
            break

    if not target_alert and hasattr(det_engine, "alerts"):
        rec = det_engine.alerts._active_incidents.get(alert_id)
        if not rec:
            for h in det_engine.alerts._history:
                if h.incident_id == alert_id or getattr(h, "alert_id", None) == alert_id:
                    rec = h
                    break
        if rec:
            target_alert = rec.to_dict()

    if not target_alert:
        raise HTTPException(status_code=404, detail=f"Alert '{alert_id}' not found.")

    identity_id = target_alert.get("identity_id", "unknown")
    threat_score = float(target_alert.get("threat_score", 0.8))

    # 2. Extract feature vector snapshot
    evidence = target_alert.get("evidence", {})
    if not isinstance(evidence, dict):
        evidence = {}
    snapshot: dict[str, Any] = (
        evidence.get("evidence_snapshot")
        or target_alert.get("feature_snapshot")
        or evidence.get("features")
        or {}
    )

    if not snapshot and identity_id != "unknown":
        live_vec = feature_store.get_identity_features(identity_id)
        if live_vec:
            snapshot = live_vec.to_dict()

    # 3. Compute local explanations via SupervisedClassifier
    local_explanations: list[dict[str, Any]] = []
    if det_engine.supervised.is_ready and snapshot:
        local_explanations = det_engine.supervised._compute_local_explanations(
            snapshot,
            prob=threat_score,
            is_attack=True,
        )

    # Fallback to pre-recorded explanations if available
    if not local_explanations and isinstance(evidence.get("explanation"), list):
        for item in evidence["explanation"]:
            if isinstance(item, dict):
                local_explanations.append({
                    "feature": item.get("feature", "unknown"),
                    "label": item.get("label", item.get("feature", "unknown")),
                    "unit": item.get("unit", ""),
                    "observed_value": item.get("value", item.get("observed_value", 0.0)),
                    "baseline_median": item.get("baseline", item.get("baseline_median", 0.0)),
                    "relative_elevation": item.get("z_score", 0.0),
                    "contribution_score": item.get("contribution_score", 1.0),
                    "human_reason": item.get("reason", f"Elevated {item.get('feature')} detected"),
                })

    # 4. Global feature importance reference
    global_importances: list[dict[str, Any]] = []
    if det_engine.supervised.bundle and "feature_importance" in det_engine.supervised.bundle:
        global_importances = det_engine.supervised.bundle["feature_importance"]
    elif academic:
        global_importances = academic.get_status().get("feature_importance", [])

    return {
        "alert_id": alert_id,
        "identity_id": identity_id,
        "threat_score": threat_score,
        "severity": target_alert.get("severity", "HIGH"),
        "model_version": target_alert.get("model_version", "2.0.0"),
        "explanations": local_explanations,
        "global_feature_importance": global_importances,
        "calibrated": det_engine.supervised.is_ready,
        "has_data": len(local_explanations) > 0,
    }


@router.get("/identities/{identity_id}/series", summary="Real time-series requests and EWMA baseline band for an identity")
@router.get("/identity/{identity_id}/series", summary="Real time-series requests and EWMA baseline band for an identity (alias)")
async def get_identity_series(
    request: Request,
    identity_id: str,
    limit: int = Query(default=60, ge=1, le=300),
) -> dict[str, Any]:
    """Query genuine per-identity request rate series with detector baseline and +2σ band."""
    feature_store = request.app.state.feature_store
    det_engine = request.app.state.detection_engine

    history = feature_store.get_history(identity_id=identity_id, limit=limit)
    baseline = det_engine.unsupervised.get_identity_baseline(identity_id)

    g_mean = det_engine.unsupervised.means.get("request_rate_5s", 0.8) if det_engine.unsupervised.is_calibrated else 0.8
    g_std = det_engine.unsupervised.stds.get("request_rate_5s", 2.0) if det_engine.unsupervised.is_calibrated else 2.0
    mean, scale = baseline.get_moments("request_rate_5s", g_mean, g_std)
    upper_2sigma = mean + (2.0 * scale)

    series_points: list[dict[str, Any]] = []
    for h in history:
        ts = float(h.get("timestamp", time.time()))
        dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        iso_ts = dt.isoformat().replace("+00:00", "Z")
        time_str = dt.strftime("%H:%M:%S")
        feats = h.get("features", {})
        obs = float(feats.get("request_rate_5s", 0.0))

        series_points.append({
            "timestamp": iso_ts,
            "time": time_str,
            "observed": round(obs, 2),
            "request_rate": round(obs, 2),
            "baseline_mean": round(mean, 2),
            "upper_band": round(upper_2sigma, 2),
            "byte_volume_in": int(feats.get("byte_volume_in_5s", 0)),
            "auth_failures": int(feats.get("auth_failures_30s", 0)),
        })

    return {
        "identity_id": identity_id,
        "baseline_mean": round(mean, 2),
        "baseline_std": round(scale, 2),
        "upper_2sigma": round(upper_2sigma, 2),
        "baseline_maturity": baseline.baseline_maturity,
        "maturity_state": baseline.maturity_state,
        "series": series_points,
    }


@router.get("/analytics/summary", summary="Aggregated operational and detection accuracy metrics")
async def get_analytics_summary(request: Request) -> dict[str, Any]:
    """Aggregate genuine computed operational metrics, TTD, confusion matrix, and triage times."""
    run_mgr = request.app.state.run_manager
    event_store = request.app.state.event_store
    pipeline = request.app.state.feature_pipeline
    feature_store = request.app.state.feature_store
    sessions = request.app.state.sessions

    runs = run_mgr.list_runs()
    completed_runs = [r for r in runs if r.get("status") in ("COMPLETED", "STOPPED")]
    detected_runs = [
        r for r in completed_runs
        if r.get("detection_status") == "detected" or r.get("first_alert_at") is not None
    ]
    undetected_runs = [
        r for r in completed_runs
        if r.get("detection_status") == "undetected" and not r.get("first_alert_at")
    ]

    ttd_values = [float(r["ttd_ms"]) for r in completed_runs if r.get("ttd_ms") is not None]
    ttd_values.sort()
    median_ttd = round(statistics.median(ttd_values), 1) if ttd_values else None
    p95_ttd = round(ttd_values[int(0.95 * len(ttd_values))], 1) if ttd_values else None

    # Scenario breakdown
    scenarios: dict[str, dict[str, Any]] = {}
    for r in completed_runs:
        scen = r.get("scenario", "unknown")
        if scen not in scenarios:
            scenarios[scen] = {"total": 0, "detected": 0, "ttds": []}
        scenarios[scen]["total"] += 1
        if r.get("detection_status") == "detected" or r.get("first_alert_at") is not None:
            scenarios[scen]["detected"] += 1
        if r.get("ttd_ms") is not None:
            scenarios[scen]["ttds"].append(float(r["ttd_ms"]))

    scenario_summary = {
        scen: {
            "total": sdata["total"],
            "detected": sdata["detected"],
            "detection_rate": round(sdata["detected"] / sdata["total"], 3) if sdata["total"] > 0 else 0.0,
            "median_ttd_ms": round(statistics.median(sdata["ttds"]), 1) if sdata["ttds"] else None,
        }
        for scen, sdata in scenarios.items()
    }

    # Alert triage and confusion matrix
    alerts = event_store.list_alerts(limit=500)
    tp_alerts = [a for a in alerts if a.get("disposition") in ("TRUE_POSITIVE", "RESOLVED")]
    fp_alerts = [a for a in alerts if a.get("disposition") == "FALSE_POSITIVE"]
    triaged_alerts = [a for a in alerts if a.get("disposition") not in ("NEW", None, "")]

    triage_times: list[float] = []
    for a in triaged_alerts:
        c_at = a.get("created_at")
        u_at = a.get("updated_at")
        if c_at and u_at:
            try:
                c_dt = datetime.fromisoformat(c_at.replace("Z", "+00:00"))
                u_dt = datetime.fromisoformat(u_at.replace("Z", "+00:00"))
                diff = (u_dt - c_dt).total_seconds()
                if diff >= 0:
                    triage_times.append(diff)
            except Exception:
                pass

    median_triage = round(statistics.median(triage_times), 1) if triage_times else None
    mean_triage = round(statistics.mean(triage_times), 1) if triage_times else None

    # Confusion matrix
    tp_count = max(len(detected_runs), len(tp_alerts))
    fp_count = len(fp_alerts)
    fn_count = len(undetected_runs)

    active_identities = len(feature_store._identities)
    attack_identities = len({
        r.get("participant_identity_id") or r.get("participant_device_id")
        for r in runs
        if r.get("participant_identity_id") or r.get("participant_device_id")
    })
    tn_count = max(0, active_identities - attack_identities - fp_count)

    precision = round(tp_count / (tp_count + fp_count), 3) if (tp_count + fp_count) > 0 else None
    recall = round(tp_count / (tp_count + fn_count), 3) if (tp_count + fn_count) > 0 else None

    # False-positive rate per hour
    session = sessions.get_current_session()
    created_epoch = session.get("created_at_epoch") if session else None
    elapsed_hours = max(1.0 / 60.0, (time.time() - created_epoch) / 3600.0) if created_epoch else 1.0
    fpr_per_hour = round(fp_count / elapsed_hours, 2)

    net_snap = pipeline.compute_network_snapshot()
    current_rps = round(float(net_snap.get("requests_per_sec", 0.0)), 2)

    return {
        "median_ttd_ms": median_ttd,
        "p95_ttd_ms": p95_ttd,
        "total_completed_runs": len(completed_runs),
        "runs_detected": len(detected_runs),
        "detection_rate": round(len(detected_runs) / len(completed_runs), 3) if completed_runs else 0.0,
        "scenarios": scenario_summary,
        "confusion_matrix": {
            "tp": tp_count,
            "fp": fp_count,
            "fn": fn_count,
            "tn": tn_count,
            "precision": precision,
            "recall": recall,
        },
        "false_positive_rate_per_hour": fpr_per_hour,
        "alert_triage": {
            "total_alerts": len(alerts),
            "triaged_count": len(triaged_alerts),
            "median_triage_seconds": median_triage,
            "mean_triage_seconds": mean_triage,
        },
        "current_requests_per_sec": current_rps,
        "active_identities_count": active_identities,
    }
