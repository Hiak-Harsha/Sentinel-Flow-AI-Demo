import React from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/design/components/Card";
import { Tag } from "@/design/components/Tag";
import { SeverityBadge } from "@/design/components/SeverityBadge";
import { ParticipantChip } from "@/design/components/ParticipantChip";
import { ShieldAlert } from "lucide-react";

interface OverviewIncidentFeedProps {
  alerts: any[];
}

export function OverviewIncidentFeed({ alerts }: OverviewIncidentFeedProps) {
  return (
    <Card className="lg:col-span-2 flex flex-col justify-between">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#f4526b]" />
            <span>Active Threat Stream</span>
          </CardTitle>
          <Tag variant="amber" size="sm">{alerts.length} ACTIVE</Tag>
        </div>
        <CardDescription className="text-xs">
          Latest MITRE ATT&CK detections requiring triage
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto space-y-2.5 pt-2 max-h-80">
        {alerts.length === 0 ? (
          <div className="text-center py-12 text-xs text-[#5f6368] font-mono">
            No active security incidents detected.
          </div>
        ) : (
          alerts.slice(0, 5).map((alert: any) => (
            <div
              key={alert.id || alert.incident_id}
              className="p-3 rounded-lg bg-[#090c10] border border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.14)] transition-all flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={alert.severity || "LOW"} size="sm" />
                  <span className="font-mono text-xs font-semibold text-[#f0f2f5] truncate">
                    {alert.rule || alert.title || alert.name || "T1110 Brute Force"}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#9aa0a6] truncate flex items-center gap-1.5">
                  <span>Target:</span>
                  <ParticipantChip identityId={alert.identity_id} participant={alert.participant} />
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs font-mono font-bold text-[#ffb454]">
                  {alert.score != null
                    ? `${(alert.score * 100).toFixed(0)}%`
                    : alert.threat_score != null
                    ? `${(alert.threat_score * 100).toFixed(0)}%`
                    : "--"}
                </span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
