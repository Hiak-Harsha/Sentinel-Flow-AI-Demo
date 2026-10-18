import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/realtime/queryClient";
import { api } from "@/lib/api";
import { showToast } from "@/design/components/Toast";
import { ShieldCheck, Activity, ArrowRight } from "lucide-react";
import { HeroCard, Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/design/components/Card";
import { Button } from "@/design/components/Button";
import { Tag } from "@/design/components/Tag";
import { StatusDot } from "@/design/components/StatusDot";
import { ProvenanceBadge, ProvenanceType } from "@/design/components/ProvenanceBadge";
import { TimeSeriesChart } from "@/design/components/TimeSeriesChart";
import { useRealtimeEvent } from "@/realtime/useRealtime";
import { OverviewKpiRow } from "./components/OverviewKpiRow";
import { ExerciseWorkflowSteps } from "./components/ExerciseWorkflowSteps";
import { OverviewIncidentFeed } from "./components/OverviewIncidentFeed";

export default function OverviewPage() {
  const [provenanceFilter, setProvenanceFilter] = useState<ProvenanceType | "all">("all");
  const [advancingPhase, setAdvancingPhase] = useState(false);

  // Core Queries
  const { data: overview, refetch: refetchOverview } = useQuery({
    queryKey: queryKeys.telemetry,
    queryFn: () => api.getOverview().catch(() => null),
    refetchInterval: 3000,
  });

  const { data: sessionData, refetch: refetchSession } = useQuery({
    queryKey: queryKeys.session,
    queryFn: () => api.getSession().catch(() => null),
    refetchInterval: 3000,
  });

  const { data: alerts = [], refetch: refetchAlerts } = useQuery({
    queryKey: queryKeys.alerts,
    queryFn: () => api.getActiveAlerts().catch(() => []),
    refetchInterval: 2000,
  });

  const { data: timeseriesData } = useQuery({
    queryKey: queryKeys.telemetryTimeseries,
    queryFn: () => api.getTelemetryTimeseries().catch(() => ({ timeseries: [] })),
    refetchInterval: 4000,
  });

  const session = sessionData?.session;
  const currentPhase = session?.current_phase || "EXERCISE_OPEN";
  const joinCode = session?.join_code || "HAK-4921";
  const telemetry = overview?.telemetry || overview?.network_snapshot || {};
  const activeAlertsList = Array.isArray(alerts) ? alerts : [];

  const criticalCount = activeAlertsList.filter((a: any) => (a.severity || "").toUpperCase() === "CRITICAL").length;
  const elevatedCount = activeAlertsList.filter((a: any) => ["HIGH", "ELEVATED"].includes((a.severity || "").toUpperCase())).length;

  const requestsPerSec = telemetry.requests_per_sec ?? overview?.requests_per_sec ?? 0;

  // Chart data
  const chartPoints = useMemo(() => {
    const raw = timeseriesData?.timeseries || [];
    return raw.map((p: any) => ({
      time: p.time || (p.timestamp ? new Date(p.timestamp).toLocaleTimeString([], { hour12: false }) : "--"),
      requests: p.requests ?? p.requests_per_sec ?? 0,
      baseline: p.baseline ?? 0.8,
    }));
  }, [timeseriesData]);

  // Handle phase advance
  const handleAdvancePhase = async () => {
    const phaseOrder = ["LOBBY", "WARMUP", "EXERCISE_OPEN", "DEBRIEF"];
    const nextIdx = (phaseOrder.indexOf(currentPhase) + 1) % phaseOrder.length;
    const nextPhase = phaseOrder[nextIdx];

    setAdvancingPhase(true);
    try {
      await api.operator.setPhase(nextPhase);
      showToast.success("Phase Advanced", `Exercise moved to ${nextPhase}`);
      refetchSession();
    } catch (err: any) {
      showToast.error("Phase Transition Failed", err?.message);
    } finally {
      setAdvancingPhase(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. HeroCard (20px radius) */}
      <HeroCard>
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Tag variant="amber" size="sm">MISSION OPERATIONS</Tag>
              <Tag variant="neutral" size="sm">STRICTLY DEFENSIVE</Tag>
              <StatusDot status="live" label="DUAL-LAYER INFERENCE ACTIVE" />
            </div>

            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#f0f2f5]">
                Defensive Operations Center
              </h1>
              <p className="text-xs sm:text-sm text-[#9aa0a6] max-w-2xl mt-1 leading-relaxed">
                Real-time reverse proxy telemetry, 35 sliding-window streaming features, and calibrated LightGBM inference at &lt;10ms SLA.
              </p>
            </div>

            {/* Context meta pills */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono pt-1">
              <span className="px-2.5 py-1 rounded-md bg-[#090c10] border border-[rgba(255,255,255,0.08)] text-[#9aa0a6]">
                ROOM: <strong className="text-[#ffb454]">{joinCode}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#090c10] border border-[rgba(255,255,255,0.08)] text-[#9aa0a6]">
                TARGET: <strong className="text-[#f0f2f5]">prod-api-cluster</strong>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#090c10] border border-[rgba(255,255,255,0.08)] text-[#9aa0a6]">
                PHASE: <strong className={currentPhase === "EXERCISE_OPEN" ? "text-[#3ddc97]" : "text-[#e9c46a]"}>{currentPhase}</strong>
              </span>
            </div>
          </div>

          {/* Operator Phase Action Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Button
              variant="primary"
              size="md"
              loading={advancingPhase}
              icon={<ArrowRight className="w-4 h-4" />}
              onClick={handleAdvancePhase}
            >
              Advance Phase ({currentPhase})
            </Button>
          </div>
        </div>
      </HeroCard>

      {/* 2. KPI Cards Row */}
      <OverviewKpiRow
        requestsPerSec={typeof requestsPerSec === "number" ? requestsPerSec : 0}
        activeAlertsCount={activeAlertsList.length}
        criticalCount={criticalCount}
        elevatedCount={elevatedCount}
        pipelineLatencyMs={telemetry?.p95_latency_ms}
        brierScore={overview?.brier_score}
      />

      {/* 3. Guided 3-Step Workflow Cards */}
      <ExerciseWorkflowSteps currentPhase={currentPhase} />

      {/* 4. Real-time Telemetry Area Chart & Quick Threat Table */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left Column: Event Rate Chart (3 cols) */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#fe9a00]" />
                  <span>Real-time Ingestion vs. Baseline</span>
                </CardTitle>
                <CardDescription>Observed requests/sec compared against adaptive baseline SLA band</CardDescription>
              </div>
              <Tag variant="neutral" size="sm">LIVE FEED</Tag>
            </div>
          </CardHeader>
          <CardContent>
            {chartPoints.length > 0 ? (
              <TimeSeriesChart
                data={chartPoints}
                series={[
                  { key: "requests", name: "Observed Traffic (req/s)", color: "#fe9a00", fillOpacity: 0.25 },
                  { key: "baseline", name: "Adaptive Baseline Band", color: "#5aa9ff", fillOpacity: 0.1 },
                ]}
                height={260}
                yUnit="req/s"
              />
            ) : (
              <div className="h-[260px] flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-lg">
                No data yet (Awaiting incoming telemetry feed)
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Live Incident Feed (2 cols) */}
        <OverviewIncidentFeed alerts={activeAlertsList} />
      </div>
    </div>
  );
}
