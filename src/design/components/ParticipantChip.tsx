import React from "react";
import { User, Server, AlertCircle } from "lucide-react";
import { useParticipantLookup, ExplicitParticipantInfo } from "@/features/participant/useParticipantLookup";

export interface ParticipantChipProps {
  identityId?: string | null;
  participant?: ExplicitParticipantInfo | null;
  showDevice?: boolean;
  className?: string;
  onClick?: () => void;
}

export const ParticipantChip: React.FC<ParticipantChipProps> = ({
  identityId,
  participant,
  showDevice = true,
  className = "",
  onClick,
}) => {
  const info = useParticipantLookup(identityId, participant);

  if (info.isParticipant) {
    return (
      <span
        onClick={onClick}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#16181c] border border-[rgba(255,255,255,0.08)] text-xs font-mono transition-colors ${
          onClick ? "cursor-pointer hover:border-[#d9a441]/50 hover:bg-[#1a1e22]" : ""
        } ${className}`}
        title={info.deviceId ? `Participant: ${info.alias} (${info.deviceId})` : `Participant: ${info.alias}`}
      >
        <User className="w-3 h-3 text-[#d9a441] shrink-0" />
        <span className="font-medium text-[#f0f2f5]">{info.alias}</span>
        {showDevice && info.shortDeviceId && (
          <span className="text-[10px] text-[#9aa0a6] bg-[#0e1012] px-1 py-0.2 rounded border border-[rgba(255,255,255,0.05)]">
            {info.shortDeviceId}
          </span>
        )}
        {info.isSuspended && (
          <span className="inline-flex items-center gap-0.5 text-[9px] text-[#e5534b] font-bold bg-[#2b1218] px-1 py-0.2 rounded border border-[#e5534b]/30">
            <AlertCircle className="w-2.5 h-2.5" />
            SUSPENDED
          </span>
        )}
      </span>
    );
  }

  // System target / Non-participant identity
  return (
    <span
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#14171a] border border-[rgba(255,255,255,0.06)] text-xs font-mono text-[#9aa0a6] transition-colors ${
        onClick ? "cursor-pointer hover:border-[rgba(255,255,255,0.2)] hover:text-[#f0f2f5]" : ""
      } ${className}`}
      title={`Target: ${info.id}`}
    >
      <Server className="w-3 h-3 text-[#7b9cc0] shrink-0" />
      <span className="truncate max-w-[150px]">{info.id}</span>
    </span>
  );
};
