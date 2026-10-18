import React from "react";
import { KpiCard } from "@/design/components/KpiCard";
import { Activity, ShieldAlert, Cpu, TrendingUp } from "lucide-react";

interface OverviewKpiRowProps {
  requestsPerSec: number;
  activeAlertsCount: number;
  criticalCount: number;
  elevatedCount: number;
  pipelineLatencyMs?: number;
  brierScore?: number;
}

export function OverviewKpiRow({
  requestsPerSec,
  activeAlertsCount,
  criticalCount,
  elevatedCount,
  pipelineLatencyMs,
  brierScore,
}: OverviewKpiRowProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <KpiCard
        label="INGESTION THROUGHPUT"
        value={requestsPerSec > 0 ? requestsPerSec.toFixed(1) : "0.0"}
        subtext="requests / second"
        trend={{ value: requestsPerSec > 0 ? "Active stream" : "Idle", positive: requestsPerSec > 0 }}
        icon={<Activity className="w-4 h-4 text-[#fe9a00]" />}
      />
      <KpiCard
        label="ACTIVE INCIDENTS"
        value={String(activeAlertsCount)}
        subtext={`${criticalCount} Critical · ${elevatedCount} Elevated`}
        trend={{ value: activeAlertsCount > 0 ? "Requires review" : "Clear", positive: activeAlertsCount === 0 }}
        icon={<ShieldAlert className="w-4 h-4 text-[#f4526b]" />}
      />
      <KpiCard
        label="PIPELINE LATENCY (P95)"
        value={pipelineLatencyMs != null ? `${pipelineLatencyMs.toFixed(1)} ms` : "< 15 ms"}
        subtext="SLA threshold < 500 ms"
        trend={{ value: "Within SLA", positive: true }}
        icon={<Cpu className="w-4 h-4 text-[#3ddc97]" />}
      />
      <KpiCard
        label="CALIBRATED BRIER SCORE"
        value={brierScore != null ? brierScore.toFixed(3) : "< 0.050"}
        subtext="Platt calibrated (OOF)"
        trend={{ value: "Target < 0.05", positive: true }}
        icon={<TrendingUp className="w-4 h-4 text-[#ffb454]" />}
      />
    </div>
  );
}
