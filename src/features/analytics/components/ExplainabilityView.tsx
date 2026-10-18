import React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/design/components/Card";
import { Badge } from "@/design/components/Badge";
import { BarChart2, TrendingUp, CheckCircle, AlertCircle } from "lucide-react";

interface ExplainabilityViewProps {
  alertId?: string;
  className?: string;
}

export function ExplainabilityView({ alertId, className = "" }: ExplainabilityViewProps) {
  // 1. Fetch Global Model Status & Verified Feature Importances
  const { data: modelStatus, isLoading: isModelLoading } = useQuery({
    queryKey: ["academic_model_status"],
    queryFn: () => api.getAcademicModelStatus().catch(() => null),
  });

  // 2. Optional: Fetch Alert-Specific Local Attribution if alertId is provided
  const { data: alertExplanation, isLoading: isAlertLoading } = useQuery({
    queryKey: ["alert_explanation", alertId],
    queryFn: () => (alertId ? api.getAlertExplanation(alertId).catch(() => null) : null),
    enabled: Boolean(alertId),
  });

  const isModelReady = Boolean(modelStatus?.ready);
  const globalFeatures = Array.isArray(modelStatus?.feature_importance) ? modelStatus.feature_importance : [];
  const metrics = modelStatus?.metrics || {};
  const localExplanations = alertExplanation?.explanations || [];

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 ${className}`}>
      {/* SHAP / Feature Attribution Card */}
      <Card>
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)] flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-[var(--accent)]" />
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {alertId ? "Local Alert Attribution" : "Global Feature Importance"}
            </CardTitle>
          </div>
          <Badge variant={isModelReady ? "subtle" : "warning"} size="sm">
            {isModelReady ? (modelStatus?.version ? `Model v${modelStatus.version}` : "Calibrated") : "Uncalibrated"}
          </Badge>
        </CardHeader>
        <CardContent className="pt-4 space-y-3 font-mono text-xs">
          <p className="text-[11px] text-[var(--text-muted)] font-sans">
            {alertId
              ? "Local deviation and Shapley factor elevations for this specific security incident."
              : "Normalized feature importances from the production supervised classifier."}
          </p>

          {isModelLoading || isAlertLoading ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading model importances...</div>
          ) : alertId && localExplanations.length > 0 ? (
            <div className="space-y-3 pt-1">
              {localExplanations.map((f: any) => (
                <div key={f.feature} className="space-y-1">
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-[var(--text-primary)] font-semibold font-mono">{f.label || f.feature}</span>
                    <span className="font-mono font-bold text-[var(--accent)]">
                      {f.relative_elevation ? `+${f.relative_elevation}x` : `+${f.observed_value}`}
                    </span>
                  </div>
                  <div className="w-full bg-[var(--surface-3)] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-solid)]"
                      style={{ width: `${Math.min(100, Math.max(10, (f.contribution_score || 1) * 15))}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] font-sans truncate">{f.human_reason}</div>
                </div>
              ))}
            </div>
          ) : globalFeatures.length > 0 ? (
            <div className="space-y-3 pt-1">
              {globalFeatures.slice(0, 7).map((f: any) => {
                const featName = f.feature || f.name || "unknown";
                const label = f.label || featName;
                const importance = typeof f.importance === "number" ? f.importance : (f.weight ? parseFloat(f.weight) : 0);
                const pct = Math.min(100, Math.round(importance * 100));

                return (
                  <div key={featName} className="space-y-1">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-[var(--text-primary)] font-semibold font-mono">{label}</span>
                      <span className="font-mono font-bold text-[var(--accent)]">
                        {importance >= 0 ? `+${importance.toFixed(3)}` : importance.toFixed(3)}
                      </span>
                    </div>
                    <div className="w-full bg-[var(--surface-3)] h-1.5 rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--accent-solid)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-lg">
              No data yet (Model uncalibrated or no feature data available)
            </div>
          )}
        </CardContent>
      </Card>

      {/* EWMA Baseline Drift & Calibration Card */}
      <Card>
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)] flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--accent)]" />
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              EWMA Baseline Drift & Calibration
            </CardTitle>
          </div>
          <Badge variant={isModelReady ? "success" : "neutral"} size="sm">
            {isModelReady ? "Calibrated" : "No data yet"}
          </Badge>
        </CardHeader>
        <CardContent className="pt-4 space-y-4 font-sans text-xs">
          {isModelReady && metrics && Object.keys(metrics).length > 0 ? (
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
                <span className="text-[11px] text-[var(--text-muted)] font-sans">Brier Calibration Score</span>
                <div className="text-lg font-bold text-emerald-400">
                  {metrics.brier_score != null ? Number(metrics.brier_score).toFixed(3) : "No data yet"}
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">Target: &le; 0.020 (Isotonic / Platt)</span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
                <span className="text-[11px] text-[var(--text-muted)] font-sans">ECE (Calibration Error)</span>
                <div className="text-lg font-bold text-[var(--text-primary)]">
                  {metrics.expected_calibration_error != null
                    ? Number(metrics.expected_calibration_error).toFixed(3)
                    : "No data yet"}
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">Expected calibration error (10 bins)</span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
                <span className="text-[11px] text-[var(--text-muted)] font-sans">KS-Test Drift Metric</span>
                <div className="text-lg font-bold text-[var(--text-primary)]">
                  {metrics.ks_drift_p_value != null ? Number(metrics.ks_drift_p_value).toFixed(3) : "No data yet"}
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">p-value: (Null: No Drift)</span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
                <span className="text-[11px] text-[var(--text-muted)] font-sans">Conformal Interval</span>
                <div className="text-lg font-bold text-[var(--accent)]">
                  {metrics.conformal_quantile != null
                    ? `${(Number(metrics.conformal_quantile) * 100).toFixed(0)}%`
                    : "95%"}
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">Non-conformity coverage guarantee</span>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-lg">
              No data yet (Calibration metrics available after baseline fitting)
            </div>
          )}

          <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              {isModelReady ? (
                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              )}
              <span>Continuous Adaptation Invariant</span>
            </div>
            <p className="text-[var(--text-muted)] leading-relaxed">
              Exponentially Weighted Moving Average (&alpha; = 0.12) dynamically tracks running baseline moments every window. Adversarial injection bursts are isolated from rolling updates to prevent model poisoning.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
