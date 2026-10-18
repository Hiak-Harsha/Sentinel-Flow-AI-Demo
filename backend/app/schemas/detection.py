"""Pydantic models for detection engine, alerts, and evidence chain verification."""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class AlertDispositionRequest(BaseModel):
    disposition: str = Field(description="Alert status: OPEN, ACKNOWLEDGED, INVESTIGATING, RESOLVED, FALSE_POSITIVE")
    notes: str = Field(default="", description="Analyst investigation notes")
    analyst_notes: str | None = None

    @property
    def effective_notes(self) -> str:
        return self.analyst_notes if self.analyst_notes is not None else self.notes


class ParticipantSummary(BaseModel):
    id: str | None = None
    alias: str | None = None
    device_id: str | None = None


class AlertScores(BaseModel):
    rule: float = 0.0
    ml: float = 0.0
    flow: float = 0.0
    fused: float = 0.0


class AlertEvent(BaseModel):
    alert_id: str
    run_id: str | None = None
    title: str
    severity: str  # CRITICAL, HIGH, ELEVATED, LOW
    technique_ids: list[str] = Field(default_factory=list)
    identity_id: str
    participant: ParticipantSummary | dict[str, Any] | None = None
    scenario: str | None = None
    rule_ids: list[str] = Field(default_factory=list)
    scores: AlertScores | dict[str, float] = Field(
        default_factory=lambda: {"rule": 0.0, "ml": 0.0, "flow": 0.0, "fused": 0.0}
    )
    evidence: list[dict[str, Any]] = Field(default_factory=list)
    first_seen: str
    raised_at: str
    ttd_ms: float | None = None
    status: str = "OPEN"

    @property
    def id(self) -> str:
        return self.alert_id

    @property
    def name(self) -> str:
        return self.title

    def to_dict(self) -> dict[str, Any]:
        d = self.model_dump()
        d["id"] = self.alert_id
        d["name"] = self.title
        d["rule_id"] = self.rule_ids[0] if self.rule_ids else "ANOMALY"
        fused = self.scores.get("fused", 0.8) if isinstance(self.scores, dict) else getattr(self.scores, "fused", 0.8)
        d["threat_score"] = fused
        return d


# Backward compatibility alias
AlertModel = AlertEvent


class DetectionStatusResponse(BaseModel):
    threat_level: str
    active_detections: int
    baseline_stats: dict[str, Any] = Field(default_factory=dict)
    rules_registered: int = 7
    engine_ready: bool = True
    average_baseline_maturity: float = 0.0
    tracked_identities: int = 0


class ChainVerifyResponse(BaseModel):
    valid: bool
    chain_valid: bool
    total_events: int = 0
    chain_tail_hash: str | None = None
    latest_integrity_hash: str | None = None
    verified_at: str | None = None
    failed_at_index: int | None = None
    corrupted_at_index: int | None = None
    event_id: str | None = None
    reason: str | None = None
