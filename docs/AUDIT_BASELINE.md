# Sentinel Flow v2: Audit Baseline (Phase 0)

**Date:** 17 October 2026  
**Environment:** Windows PowerShell, Python 3.14, Node v22 / Vite 7

---

## 1. Test & Build Baseline

### Backend Pytest Suite
- **Command:** `python -m pytest backend -q`
- **Result:** **107 Passed**, **2 Failed**, **1 Warning** (253.15s)
- **Failures:**
  1. `backend/tests/test_phase2_red_team_runs.py::test_participant_cannot_launch_when_phase_locked`
  2. `backend/tests/test_role_matrix.py::test_participant_cannot_launch_attacks_when_phase_locked`
- **Root Cause:** `backend/app/api/v1/red.py` auto-advances non-production session phase from `LOBBY`/`LOCKED` to `EXERCISE_OPEN` on participant launch with operator ID `"Auto-Demo"`. This directly bypasses instructor phase locking and breaks the RBAC invariant.

### TypeScript Type-Checking
- **Command:** `npx tsc --noEmit`
- **Result:** **28 TypeScript Errors** across 9 files:
  - `src/features/overview/OverviewPage.tsx`: TagVariant typing mismatch (`"neutral"`).
  - `src/features/participant/components/PersonalAssessment.tsx`: Missing `IncidentSeverity` export, invalid `pulse` and `min` props on design components.
  - `src/features/participant/ParticipantPage.tsx`: Invalid props on `StatusDot` and `Tag`.
  - `src/features/settings/components/ClassroomSessionControls.tsx`, `HostSensorToggle.tsx`, `TargetInventoryManager.tsx`: BadgeVariant (`"subtle"`), ButtonVariant (`"danger"`), and Dialog `isOpen` prop mismatch.
  - `src/lib/api.ts`: `import.meta.env` property resolution without Vite client types.
  - `src/pages/DesignSystemPreview.tsx`: StepStatus and KpiCardProps mismatches.
  - `src/routes/pageWrappers.tsx`: Missing props (`initialSelectedAlertId`, `onResolveAlert`, `onSelectDevice`, `isBusy`) and unresolved `.timeseries` / `.history` accessors.

### Frontend Production Bundle
- **Command:** `npm run build`
- **Result:** **Successful Build** (17.77s)
- **Bundle Footprint:**
  - `dist/assets/index-BHkJ5OfV.js`: 363.69 kB (gzip: 110.79 kB)
  - `dist/assets/charts-ByOrW4mF.js`: 361.29 kB (gzip: 106.13 kB)
  - `dist/assets/ui-B_DWQ-8Z.js`: 160.11 kB (gzip: 52.78 kB)
  - `dist/assets/pageWrappers-fs5ZKzwV.js`: 153.35 kB (gzip: 35.79 kB)
  - `dist/assets/motion-BUaiuGhK.js`: 123.96 kB (gzip: 40.67 kB)
  - `dist/assets/DesignSystemPreview-rb3etAqh.js`: 107.00 kB (gzip: 30.06 kB)
  - `dist/assets/index-HA3QfMap.css`: 173.23 kB (gzip: 46.29 kB)

---

## 2. Route & Navigation Audit

| Route | Role Access | State / Baseline Findings |
| :--- | :--- | :--- |
| `/` | Public | Loads landing page; fallback passcode `"SF-OPERATOR-2026"` present in form handler. |
| `/join` | Participant | Enrols participant; accepts empty room code, demo room codes (`SF-DEMO`), and exposes tokens in API responses. |
| `/overview` | Unprotected | **No `<RequireRole>` guard**; renders instructor overview even if unauthenticated. |
| `/alerts` | Unprotected | **No `<RequireRole>` guard**; alerts lack participant attribution (alias/device ID). |
| `/attack-console` | Unprotected | Accessible to anyone; lacks participant context. |
| `/models` | Unprotected | Renders model metrics. |
| `/analytics` | Unprotected | Renders metrics cards; contains hard-coded fallback values (`?? 0.85`, `?? 0.45`). |
| `/devices` | Unprotected | Renders identity drilldown; uses mock series for controlled target. |
| `/topology` | Unprotected | Uses legacy `pageWrappers.tsx` with partial synthetic state. |
| `/live` | Unprotected | Uses legacy `pageWrappers.tsx`. |
| `/history` | Unprotected | Uses legacy `pageWrappers.tsx`. |
| `/settings` | Unprotected | Classroom and session controls unauthenticated. |

---

## 3. ML Model & Statistical Calibration Verification

- **Script:** `scripts/train_model.py`
- **Dataset:** `backend/data/processed/lab_features.parquet`
  - Total Samples: 784 (272 Benign, 512 Attack across 24 runs)
  - Duplicate Rows: **0** across dataset
  - Cross-Validation: **GroupKFold by `run_id`** (5 folds)
- **Winning Algorithm:** Calibrated Random Forest (`CalibratedClassifierCV` + Platt Sigmoid)
  - **ROC-AUC:** 1.0000 [95% CI: 1.0000 - 1.0000]
  - **PR-AUC:** 1.0000 [95% CI: 1.0000 - 1.0000]
  - **F1 Score:** 100.0%
  - **Brier Score:** 0.0004
  - **ECE (Expected Calibration Error):** 0.0088
  - **Recall @ 1% FPR:** 100.0% (operating threshold: 0.1527)
  - **Inference Latency:** p50 = 40.54 ms, p95 = 51.56 ms
  - **Dataset Origin:** Offline benchmark on Sentinel-Live-Lab-Dataset (24 scenario runs).

---

## 4. Current Time-To-Detect (TTD) Baseline

Baseline measured by launching attack scenarios with default participant API payloads (`requests_per_second: 5`, `duration_seconds: 5`):

| Scenario | Default API Parameters | Alert Fired within 10s? | Measured Delay / Behavior |
| :--- | :--- | :---: | :--- |
| `burst_dos` | 5 req/s, 5s | **No** | Rule threshold in `rule_correlator.py` requires $\ge 8\text{ req/s}$ over a 5s window. The default 5 req/s never trips the rule. |
| `credential_stuffing` | 25 accounts | **Conditional** | If run at higher rate or manually triggered: trips anomaly at ~1.15s and T1110 rule at ~2.21s. With default throttled settings: 0 alerts in 10s. |
| `port_scan` | 10 ports, sequential | **No** | Probes ports with inter-request sleep; window rate and distinct port threshold not reached within initial window. |
| `canary_probe` | Single probe | **No** | Does not trip threshold within initial 10s window. |
| `scraping` | Default rate | **No** | Below anomaly score and rule thresholds. |

### Baseline Deficiencies Identified
1. **No TTD Metric:** Neither runs nor alerts track the elapsed time from first malicious request to alert creation.
2. **Self-Reported Telemetry:** Traffic is logged directly by the attack driver, not independently observed by the reverse proxy/sensor.
3. **No Attributed Operator Notification:** Alerts and notifications carry raw `identity_id` (e.g. `Device-04`), never the participant's name or alias.
