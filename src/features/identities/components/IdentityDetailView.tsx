import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/design/components/Card";
import { Badge } from "@/design/components/Badge";
import { SeverityBadge, IncidentSeverity } from "@/design/components/SeverityBadge";
import { TimeSeriesChart } from "@/design/components/TimeSeriesChart";
import { Button } from "@/design/components/Button";
import { Target, ExternalLink, Laptop, Fingerprint } from "lucide-react";
import { IdentityAssessmentCard } from "./IdentityAssessmentCard";

export interface IdentityDetailProps {
  identityId: string;
  alias?: string;
  isControlledTarget?: boolean;
  onToggleControlledTarget?: (id: string) => void;
  features?: Record<string, any>;
  baselineStats?: {
    ewma_rate_mean?: number;
    ewma_rate_std?: number;
    baseline_maturity?: number;
    maturity_state?: string;
  };
  assessment?: {
    fused_score?: number;
    threat_level?: string;
    supervised_prob?: number;
    unsupervised_score?: number;
    conformal_status?: string;
  };
  linkedAlerts?: Array<{
    alert_id?: string;
    id?: string;
    title?: string;
    severity?: string;
    status?: string;
    timestamp?: string;
  }>;
  className?: string;
}

export function IdentityDetailView({
  identityId,
  alias,
  isControlledTarget = false,
  onToggleControlledTarget,
  baselineStats = {},
  assessment = {},
  linkedAlerts = [],
  className = "",
}: IdentityDetailProps) {
  // Query genuine per-identity request rate series and EWMA baseline from backend
  const { data: seriesData, isLoading } = useQuery({
    queryKey: ["identity_series", identityId],
    queryFn: () => api.getIdentitySeries(identityId),
    refetchInterval: 3000,
  });

  const meanRate = seriesData?.baseline_mean ?? baselineStats.ewma_rate_mean;
  const stdRate = seriesData?.baseline_std ?? baselineStats.ewma_rate_std;
  const maturity = seriesData?.baseline_maturity ?? baselineStats.baseline_maturity;
  const maturityState = seriesData?.maturity_state ?? baselineStats.maturity_state ?? "COLD_START";
  const rawSeries = seriesData?.series || [];

  const chartData = useMemo(() => {
    return rawSeries.map((p: any) => ({
      time: p.time || (p.timestamp ? new Date(p.timestamp).toLocaleTimeString([], { hour12: false }) : "--"),
      observed: p.observed ?? p.request_rate ?? 0,
      baseline_mean: p.baseline_mean ?? meanRate ?? 0,
      upper_band: p.upper_band ?? (meanRate != null && stdRate != null ? meanRate + 2 * stdRate : 0),
    }));
  }, [rawSeries, meanRate, stdRate]);

  return (
    <div className={`space-y-5 ${className}`}>
      {/* Identity Top Bar */}
      <Card className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--border)]">
            <Laptop className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)]">{alias || identityId}</h2>
              {isControlledTarget && <Badge variant="danger" size="sm">Active Attack Target</Badge>}
            </div>
            <div className="text-xs font-mono text-[var(--text-muted)] mt-0.5">Device Identifier: {identityId}</div>
          </div>
        </div>

        {onToggleControlledTarget && (
          <Button
            variant={isControlledTarget ? "danger" : "secondary"}
            size="sm"
            onClick={() => onToggleControlledTarget(isControlledTarget ? "" : identityId)}
          >
            <Target className="w-3.5 h-3.5 mr-1.5" />
            {isControlledTarget ? "Clear As Attack Target" : "Set As Controlled Target"}
          </Button>
        )}
      </Card>

      {/* Feature Time Series vs Baseline Band */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
          <div>
            <CardTitle className="text-sm font-semibold tracking-wide uppercase text-[var(--text-secondary)]">
              Observed Traffic vs Adaptive EWMA Baseline Band
            </CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Tolerance envelope: Mean ({meanRate != null ? `${meanRate.toFixed(2)} req/s` : "No data yet"}) ± 2σ (
              {stdRate != null ? stdRate.toFixed(2) : "--"})
            </p>
          </div>
          <Badge variant={maturity && maturity >= 0.75 ? "success" : "neutral"} size="sm">
            {maturityState} {maturity != null ? `(${Math.round(maturity * 100)}%)` : ""}
          </Badge>
        </CardHeader>

        <CardContent className="pt-4">
          {isLoading ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-[var(--text-muted)]">
              Loading identity timeseries...
            </div>
          ) : chartData.length > 0 ? (
            <div className="h-[220px] w-full">
              <TimeSeriesChart
                data={chartData}
                xAxisKey="time"
                series={[
                  { key: "observed", name: "Observed Request Rate", color: isControlledTarget ? "#f43f5e" : "#fe9a00" },
                  { key: "upper_band", name: "Upper Normal Threshold (+2σ)", color: "#94a3b8" },
                  { key: "baseline_mean", name: "Learned Mean Baseline", color: "#64748b" },
                ]}
                height={220}
              />
            </div>
          ) : (
            <div className="h-[180px] flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-lg">
              No data yet (No telemetry recorded for this identity)
            </div>
          )}
        </CardContent>
      </Card>

      {/* Assessment History & Fingerprint */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <IdentityAssessmentCard assessment={assessment} isControlledTarget={isControlledTarget} />

        <Card>
          <CardHeader className="pb-3 border-b border-[var(--border-subtle)] flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Fingerprint className="w-4 h-4 text-[var(--accent)]" />
              <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Device Fingerprint
              </CardTitle>
            </div>
            <span className="text-[11px] text-[var(--accent)] font-mono">Enrolled</span>
          </CardHeader>
          <CardContent className="pt-3 space-y-2.5 text-xs font-mono">
            <div>
              <span className="text-[var(--text-muted)] text-[11px]">Identity ID:</span>
              <div className="p-1.5 rounded bg-[var(--surface-2)] text-[11px] text-[var(--text-primary)] truncate mt-0.5">
                {identityId}
              </div>
            </div>
            <div className="flex justify-between text-xs pt-1">
              <span className="text-[var(--text-muted)]">Telemetry Status:</span>
              <span className="text-[var(--text-primary)]">{rawSeries.length > 0 ? "Active Telemetry" : "Idle"}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Linked Incidents */}
      <Card>
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)]">
          <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Linked Security Incidents ({linkedAlerts.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {linkedAlerts.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              No security alerts currently linked to this identity.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {linkedAlerts.map((a) => {
                const aId = a.alert_id || a.id || "";
                return (
                  <div key={aId} className="p-3 hover:bg-[var(--surface-2)] transition-colors flex items-center justify-between text-xs font-mono">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={(a.severity || "HIGH") as IncidentSeverity} size="sm" />
                      <span className="font-sans font-semibold text-[var(--text-primary)]">
                        {a.title || `Incident ${aId.slice(0, 8)}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[var(--text-muted)]">{a.timestamp || "Recent"}</span>
                      <Link to={`/alerts/${encodeURIComponent(aId)}`} className="text-[var(--accent)] hover:underline inline-flex items-center gap-1 font-sans font-medium">
                        <span>View</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
