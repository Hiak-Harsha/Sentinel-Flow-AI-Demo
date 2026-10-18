import React, { useState } from "react";
import { Square, Ban, ExternalLink, Activity, ShieldCheck, ShieldAlert, Clock } from "lucide-react";
import { LiveIncident } from "./useLiveIncidents";
import { ParticipantChip } from "@/design/components/ParticipantChip";

export interface IncidentRowProps {
  incident: LiveIncident;
  onStop: (runId: string) => Promise<void>;
  onSuspend: (participantId: string, alias?: string) => Promise<void>;
  onOpenDetails?: (runId: string) => void;
}

export const IncidentRow: React.FC<IncidentRowProps> = ({
  incident,
  onStop,
  onSuspend,
  onOpenDetails,
}) => {
  const [stopping, setStopping] = useState(false);
  const [suspending, setSuspending] = useState(false);

  // Compute elapsed time
  const startEpoch =
    incident.started_at_epoch ||
    (incident.started_at ? new Date(incident.started_at).getTime() / 1000 : null);
  const elapsedSeconds = startEpoch
    ? Math.max(0, Math.floor(Date.now() / 1000 - startEpoch))
    : 0;

  const participantId =
    incident.participant_identity_id || incident.attacker_id || incident.participant_device_id || "";
  const participantAlias = incident.participant_alias || "Participant";
  const rps = incident.requests_per_second || 0;

  // Format detection status
  const renderDetectionStatus = () => {
    const status = incident.detection_status || "detecting";
    if (status === "detected") {
      const sec = incident.ttd_ms ? (incident.ttd_ms / 1000).toFixed(1) : "?";
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-[#2b1218] border border-[#e5534b]/40 text-[#e5534b]">
          <ShieldAlert className="w-3 h-3" />
          Detected after {sec} s
        </span>
      );
    }
    if (status === "below_detection_threshold") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-[#1a1e22] border border-[rgba(255,255,255,0.08)] text-[#9aa0a6]">
          <ShieldCheck className="w-3 h-3" />
          Below threshold
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono bg-[#231a0e] border border-[#d9a441]/30 text-[#d9a441]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#d9a441] animate-ping" />
        Detecting...
      </span>
    );
  };

  const handleStop = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setStopping(true);
    try {
      await onStop(incident.run_id);
    } finally {
      setStopping(false);
    }
  };

  const handleSuspend = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!participantId) return;
    setSuspending(true);
    try {
      await onSuspend(participantId, participantAlias);
    } finally {
      setSuspending(false);
    }
  };

  return (
    <div
      onClick={() => onOpenDetails && onOpenDetails(incident.run_id)}
      className="p-3 rounded-lg bg-[#14171a] border border-[rgba(255,255,255,0.07)] hover:border-[#d9a441]/40 transition-all space-y-2.5 cursor-pointer group"
    >
      {/* Header: Participant Attribution and Scenario */}
      <div className="flex items-center justify-between gap-2">
        <ParticipantChip
          identityId={participantId}
          participant={{
            id: participantId,
            alias: participantAlias,
            device_id: incident.participant_device_id,
          }}
        />
        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#d9a441]">
          {incident.scenario}
        </span>
      </div>

      {/* Metrics: Rate and Elapsed Time */}
      <div className="flex items-center justify-between text-xs font-mono text-[#9aa0a6]">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-[#7b9cc0]" />
          <span>{rps} req/s</span>
          {incident.total_requests !== undefined && (
            <span className="text-[#5f6368]">({incident.total_requests} reqs)</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-[#5f6368]" />
          <span>{elapsedSeconds}s elapsed</span>
        </div>
      </div>

      {/* Status & Actions */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[rgba(255,255,255,0.05)]">
        <div>{renderDetectionStatus()}</div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleStop}
            disabled={stopping}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2b1218] border border-[#e5534b]/40 text-[#e5534b] hover:bg-[#3d1620] hover:border-[#e5534b]/70 text-[11px] font-mono font-medium transition-colors disabled:opacity-50 cursor-pointer"
            title="Stop this attack run"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>{stopping ? "..." : "Stop"}</span>
          </button>

          {participantId && (
            <button
              type="button"
              onClick={handleSuspend}
              disabled={suspending}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1a1e22] border border-[rgba(255,255,255,0.1)] text-[#9aa0a6] hover:text-[#f0f2f5] hover:border-[#e5534b]/50 text-[11px] font-mono transition-colors disabled:opacity-50 cursor-pointer"
              title="Suspend this participant's attack capabilities"
            >
              <Ban className="w-3 h-3" />
              <span>{suspending ? "..." : "Suspend"}</span>
            </button>
          )}

          {onOpenDetails && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails(incident.run_id);
              }}
              className="p-1 rounded text-[#5f6368] hover:text-[#f0f2f5] hover:bg-[#1a1e22] transition-colors"
              title="Open Incident Details"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
