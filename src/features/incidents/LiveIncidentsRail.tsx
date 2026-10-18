import React from "react";
import { X, ShieldAlert, Radio, AlertTriangle } from "lucide-react";
import { useLiveIncidents } from "./useLiveIncidents";
import { IncidentRow } from "./IncidentRow";
import { useNavigate } from "react-router-dom";

export interface LiveIncidentsRailProps {
  open: boolean;
  onClose: () => void;
}

export const LiveIncidentsRail: React.FC<LiveIncidentsRailProps> = ({ open, onClose }) => {
  const { incidents, activeCount, stopIncident, suspendParticipant } = useLiveIncidents();
  const navigate = useNavigate();

  if (!open) return null;

  const handleOpenDetails = (runId: string) => {
    navigate(`/attack-console?run_id=${encodeURIComponent(runId)}`);
  };

  return (
    <aside
      className="fixed inset-y-0 right-0 z-50 w-80 md:w-96 bg-[#0e1012] border-l border-[rgba(255,255,255,0.08)] shadow-2xl flex flex-col font-sans select-none animate-in slide-in-from-right duration-200"
      aria-label="Live Incidents Rail"
    >
      {/* Header */}
      <div className="h-14 px-4 border-b border-[rgba(255,255,255,0.08)] bg-[#14171a] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Radio className="w-4 h-4 text-[#d9a441]" />
            {activeCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#e5534b] animate-ping" />
            )}
          </div>
          <h2 className="text-xs font-mono font-bold tracking-wider uppercase text-[#f0f2f5]">
            Live Incidents
          </h2>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
              activeCount > 0
                ? "bg-[#2b1218] border border-[#e5534b]/40 text-[#e5534b]"
                : "bg-[#1a1e22] text-[#5f6368]"
            }`}
          >
            {activeCount} ACTIVE
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-[#9aa0a6] hover:text-[#f0f2f5] hover:bg-[#1a1e22] transition-colors focus:outline-none focus:ring-1 focus:ring-[#d9a441]"
          aria-label="Close rail"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body: Active incidents list or zero state */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {activeCount === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
            <div className="w-10 h-10 rounded-full bg-[#14171a] border border-[rgba(255,255,255,0.06)] flex items-center justify-center text-[#5f6368]">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-mono font-semibold text-[#9aa0a6]">No Active Incidents</p>
              <p className="text-[11px] text-[#5f6368] max-w-[220px]">
                When participants initiate attack scenarios in the classroom arena, live telemetry streams here.
              </p>
            </div>
          </div>
        ) : (
          incidents.map((incident) => (
            <IncidentRow
              key={incident.run_id}
              incident={incident}
              onStop={stopIncident}
              onSuspend={suspendParticipant}
              onOpenDetails={handleOpenDetails}
            />
          ))
        )}
      </div>

      {/* Footer / Context Notice */}
      <div className="p-3 border-t border-[rgba(255,255,255,0.08)] bg-[#14171a] text-[11px] font-mono text-[#5f6368] flex items-center justify-between shrink-0">
        <span className="flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-[#d9a441]" />
          <span>Operator Console</span>
        </span>
        <button
          type="button"
          onClick={() => navigate("/attack-console")}
          className="text-[#d9a441] hover:underline"
        >
          View Arena &rarr;
        </button>
      </div>
    </aside>
  );
};
