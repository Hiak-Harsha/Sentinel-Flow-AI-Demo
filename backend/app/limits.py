"""Centralized single source of truth for runtime attack limits.

Defines RunLimits, hard ceilings, validation logic, and authorization serialization.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


# Hard safety ceilings enforced across the system (cannot be exceeded even by operator)
HARD_CEILING_MAX_DURATION = 120
HARD_CEILING_MAX_RATE = 100
HARD_CEILING_MAX_EFFECTS = 5000
HARD_CEILING_MAX_QUOTA = 200
HARD_CEILING_MAX_GLOBAL_CONCURRENCY = 30
HARD_CEILING_MAX_CONCURRENT_PER_PARTICIPANT = 5

HARD_MIN_DURATION = 1
HARD_MIN_RATE = 1


@dataclass
class RunLimits:
    min_duration_seconds: int = 5
    max_duration_seconds: int = 60
    min_requests_per_second: int = 1
    max_requests_per_second: int = 50
    max_effects_per_run: int = 2000
    max_concurrent_runs_per_participant: int = 1
    quota_per_participant: int = 20
    global_concurrency: int = 10

    def validate_and_clamp_operator_update(self, updates: dict[str, Any]) -> None:
        """Validate operator requested updates against hard safety ceilings."""
        if updates.get("max_duration_seconds") is not None:
            val = int(updates["max_duration_seconds"])
            if val > HARD_CEILING_MAX_DURATION:
                raise ValueError(f"max_duration_seconds cannot exceed {HARD_CEILING_MAX_DURATION}s")
            if val < self.min_duration_seconds:
                raise ValueError(f"max_duration_seconds cannot be less than min ({self.min_duration_seconds}s)")
            self.max_duration_seconds = val

        if updates.get("min_duration_seconds") is not None:
            val = int(updates["min_duration_seconds"])
            if val < HARD_MIN_DURATION:
                raise ValueError(f"min_duration_seconds cannot be less than {HARD_MIN_DURATION}s")
            self.min_duration_seconds = val

        if updates.get("max_requests_per_second") is not None:
            val = int(updates["max_requests_per_second"])
            if val > HARD_CEILING_MAX_RATE:
                raise ValueError(f"max_requests_per_second cannot exceed {HARD_CEILING_MAX_RATE} req/s")
            if val < self.min_requests_per_second:
                raise ValueError(f"max_requests_per_second cannot be less than min ({self.min_requests_per_second})")
            self.max_requests_per_second = val

        if updates.get("min_requests_per_second") is not None:
            val = int(updates["min_requests_per_second"])
            if val < HARD_MIN_RATE:
                raise ValueError(f"min_requests_per_second cannot be less than {HARD_MIN_RATE}")
            self.min_requests_per_second = val

        if updates.get("max_effects_per_run") is not None:
            val = int(updates["max_effects_per_run"])
            if val > HARD_CEILING_MAX_EFFECTS:
                raise ValueError(f"max_effects_per_run cannot exceed {HARD_CEILING_MAX_EFFECTS}")
            self.max_effects_per_run = val

        if updates.get("quota_per_participant") is not None:
            val = int(updates["quota_per_participant"])
            if val > HARD_CEILING_MAX_QUOTA:
                raise ValueError(f"quota_per_participant cannot exceed {HARD_CEILING_MAX_QUOTA}")
            self.quota_per_participant = val

        if updates.get("global_concurrency") is not None:
            val = int(updates["global_concurrency"])
            if val > HARD_CEILING_MAX_GLOBAL_CONCURRENCY:
                raise ValueError(f"global_concurrency cannot exceed {HARD_CEILING_MAX_GLOBAL_CONCURRENCY}")
            self.global_concurrency = val
        elif updates.get("global_concurrency_cap") is not None:
            val = int(updates["global_concurrency_cap"])
            if val > HARD_CEILING_MAX_GLOBAL_CONCURRENCY:
                raise ValueError(f"global_concurrency cannot exceed {HARD_CEILING_MAX_GLOBAL_CONCURRENCY}")
            self.global_concurrency = val

        if updates.get("max_concurrent_runs_per_participant") is not None:
            val = int(updates["max_concurrent_runs_per_participant"])
            if val > HARD_CEILING_MAX_CONCURRENT_PER_PARTICIPANT:
                raise ValueError(
                    f"max_concurrent_runs_per_participant cannot exceed {HARD_CEILING_MAX_CONCURRENT_PER_PARTICIPANT}"
                )
            self.max_concurrent_runs_per_participant = val

    def validate_run_parameters(
        self,
        duration_seconds: int,
        requests_per_second: int,
        effects_count: int | None = None,
    ) -> list[str]:
        """Validate participant run parameters against active limits; returns list of violations."""
        violations: list[str] = []
        if duration_seconds < self.min_duration_seconds or duration_seconds > self.max_duration_seconds:
            violations.append(
                f"duration_seconds={duration_seconds} is outside allowed range "
                f"[{self.min_duration_seconds}, {self.max_duration_seconds}]"
            )

        if requests_per_second < self.min_requests_per_second or requests_per_second > self.max_requests_per_second:
            violations.append(
                f"requests_per_second={requests_per_second} is outside allowed range "
                f"[{self.min_requests_per_second}, {self.max_requests_per_second}]"
            )

        calculated_effects = effects_count if effects_count is not None else (duration_seconds * requests_per_second)
        if calculated_effects > self.max_effects_per_run:
            violations.append(
                f"effects={calculated_effects} exceeds maximum allowed per run ({self.max_effects_per_run})"
            )

        return violations

    def to_authorization_dict(
        self,
        runs_used_by_you: int = 0,
        active_runs: int = 0,
    ) -> dict[str, Any]:
        """Format authorization object for GET /api/v1/sessions/current and /api/sessions/current."""
        return {
            "quota_per_participant": self.quota_per_participant,
            "runs_used_by_you": runs_used_by_you,
            "effects_per_run_max": self.max_effects_per_run,
            "duration_range": [self.min_duration_seconds, self.max_duration_seconds],
            "rate_range": [self.min_requests_per_second, self.max_requests_per_second],
            "global_concurrency": self.global_concurrency,
            "active_runs": active_runs,
            "max_concurrent_runs_per_participant": self.max_concurrent_runs_per_participant,
        }


# Process-wide active run limits instance
_ACTIVE_LIMITS: RunLimits = RunLimits()


def get_active_limits() -> RunLimits:
    global _ACTIVE_LIMITS
    return _ACTIVE_LIMITS


def set_active_limits(limits: RunLimits) -> None:
    global _ACTIVE_LIMITS
    _ACTIVE_LIMITS = limits
