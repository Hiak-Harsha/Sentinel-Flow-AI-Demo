import React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/design/components/Card";
import { Badge } from "@/design/components/Badge";
import { Activity, Gauge, CheckSquare, Clock } from "lucide-react";

export function OperationalSummaryMetrics({ className = "" }: { className?: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["analytics_summary"],
    queryFn: () => api.getAnalyticsSummary().catch(() => null),
    refetchInterval: 4000,
  });

  const matrix = data?.confusion_matrix || {};
  const triage = data?.alert_triage || {};

  return (
    <Card className={className}>
      <CardHeader className="pb-3 border-b border-[var(--border-subtle)] flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-[var(--accent)]" />
          <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Detection Accuracy & Operational Benchmarks
          </CardTitle>
        </div>
        <Badge variant={data?.total_completed_runs ? "success" : "neutral"} size="sm">
          {data?.total_completed_runs ? `${data.runs_detected}/${data.total_completed_runs} Runs Detected` : "No runs yet"}
        </Badge>
      </CardHeader>

      <CardContent className="pt-4 space-y-4 text-xs">
        {/* KPI Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[11px] text-[var(--text-muted)] font-sans">Median TTD</span>
            <div className="text-lg font-bold text-[var(--accent)]">
              {data?.median_ttd_ms != null ? `${data.median_ttd_ms} ms` : "No data yet"}
            </div>
            <span className="text-[10px] text-[var(--text-muted)] font-sans">
              p95: {data?.p95_ttd_ms != null ? `${data.p95_ttd_ms} ms` : "--"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[11px] text-[var(--text-muted)] font-sans">Detection Rate</span>
            <div className="text-lg font-bold text-emerald-400">
              {data?.total_completed_runs ? `${Math.round(data.detection_rate * 100)}%` : "No data yet"}
            </div>
            <span className="text-[10px] text-[var(--text-muted)] font-sans">
              {data?.runs_detected ?? 0} of {data?.total_completed_runs ?? 0} attacks caught
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[11px] text-[var(--text-muted)] font-sans">Precision / Recall</span>
            <div className="text-lg font-bold text-[var(--text-primary)]">
              {matrix.precision != null && matrix.recall != null
                ? `${Math.round(matrix.precision * 100)}% / ${Math.round(matrix.recall * 100)}%`
                : "No data yet"}
            </div>
            <span className="text-[10px] text-[var(--text-muted)] font-sans">
              TP: {matrix.tp ?? 0} | FP: {matrix.fp ?? 0} | FN: {matrix.fn ?? 0}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[var(--surface-1)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[11px] text-[var(--text-muted)] font-sans">Median Triage Time</span>
            <div className="text-lg font-bold text-[var(--text-primary)]">
              {triage.median_triage_seconds != null ? `${triage.median_triage_seconds} s` : "No data yet"}
            </div>
            <span className="text-[10px] text-[var(--text-muted)] font-sans">
              {triage.triaged_count ?? 0} triaged alerts
            </span>
          </div>
        </div>

        {/* Live Scenario Breakdown */}
        {data?.scenarios && Object.keys(data.scenarios).length > 0 && (
          <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Scenario Detection Efficacy</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
              {Object.entries(data.scenarios).map(([scen, item]: [string, any]) => (
                <div key={scen} className="p-2 rounded bg-[var(--surface-2)] flex justify-between items-center text-[11px]">
                  <span className="text-[var(--text-secondary)] truncate uppercase">{scen.replace(/_/g, " ")}</span>
                  <span className="font-bold text-[var(--accent)]">
                    {item.detected}/{item.total} ({Math.round(item.detection_rate * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
