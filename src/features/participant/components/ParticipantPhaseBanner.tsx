import React from "react";
import { Card } from "@/design/components/Card";
import { StatusDot } from "@/design/components/StatusDot";
import { Tag } from "@/design/components/Tag";
import { AlertTriangle, CheckCircle2, Clock, Shield, ShieldAlert, Users } from "lucide-react";

export type ExercisePhase = "LOBBY" | "BASELINE" | "EXERCISE_OPEN" | "DEBRIEF" | "CLOSED";

interface ParticipantPhaseBannerProps {
  phase: string;
  roomCode: string;
  alias: string;
  quotaRemaining: number;
  quotaLimit: number;
  isEmergencyStop: boolean;
  className?: string;
}

const PHASE_CONFIG: Record<
  string,
  {
    title: string;
    description: string;
    guidance: string;
    tagVariant: "neutral" | "amber" | "rose" | "emerald";
    statusType: "live" | "standby" | "alert";
    icon: React.ElementType;
  }
> = {
  LOBBY: {
    title: "Waiting in Lobby",
    description: "You are registered as an authorized red-team participant. The instructor has not yet opened the exercise.",
    guidance: "Attack launcher is locked. Awaiting operator activation to transition to Baseline or Exercise.",
    tagVariant: "neutral",
    statusType: "standby",
    icon: Users,
  },
  BASELINE: {
    title: "Baseline Calibration Active",
    description: "Defensive AI models are training against normal human request rates and EWMA latencies.",
    guidance: "Attack execution is locked. Please generate benign background traffic using the simulator below.",
    tagVariant: "amber",
    statusType: "live",
    icon: Clock,
  },
  EXERCISE_OPEN: {
    title: "Exercise Active — Bounded Attacks Authorized",
    description: "Cyber range attack vectors are unlocked. Launch bounded scenarios against authorized targets.",
    guidance: "All actions are tagged with your participant identity and tracked in real-time SOC alerts.",
    tagVariant: "emerald",
    statusType: "live",
    icon: ShieldAlert,
  },
  DEBRIEF: {
    title: "Exercise Concluded — Debrief & Assessment",
    description: "Scenario execution has concluded. Review your threat score, detected anomalies, and defensive response.",
    guidance: "Attack launcher is locked. Review your Personal Assessment report below.",
    tagVariant: "amber",
    statusType: "standby",
    icon: Shield,
  },
  CLOSED: {
    title: "Session Closed",
    description: "This classroom exercise has officially ended. All attack tokens have expired.",
    guidance: "Session finalized. Thank you for your participation.",
    tagVariant: "neutral",
    statusType: "standby",
    icon: CheckCircle2,
  },
};

export function ParticipantPhaseBanner({
  phase,
  roomCode,
  alias,
  quotaRemaining,
  quotaLimit,
  isEmergencyStop,
  className = "",
}: ParticipantPhaseBannerProps) {
  const normPhase = (phase || "EXERCISE_OPEN").toUpperCase();
  const config = PHASE_CONFIG[normPhase] || PHASE_CONFIG.EXERCISE_OPEN;
  const PhaseIcon = config.icon;

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Top Phase Header Card */}
      <Card className="p-4 border-[rgba(255,255,255,0.08)] bg-[#111417]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[rgba(255,255,255,0.06)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#181c20] border border-[rgba(255,255,255,0.08)] flex items-center justify-center text-[#d9a441]">
              <PhaseIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <StatusDot status={config.statusType} />
                <h2 className="text-sm font-bold text-[#f0f2f5]">{config.title}</h2>
                <Tag variant={config.tagVariant} size="sm">
                  {normPhase}
                </Tag>
              </div>
              <p className="text-xs text-[#9aa0a6] mt-0.5">{config.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto text-xs font-mono">
            <span className="text-[#9aa0a6]">ROOM:</span>
            <span className="text-[#d9a441] font-bold px-2 py-0.5 rounded bg-[#181c20] border border-[rgba(255,255,255,0.06)]">
              {roomCode}
            </span>
          </div>
        </div>

        {/* Sub-banner guidance */}
        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-[#9aa0a6] font-sans flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#d9a441]" />
            <span>{config.guidance}</span>
          </div>

          {isEmergencyStop ? (
            <div className="flex items-center gap-1 text-[#f4526b] font-mono text-[11px] font-bold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>EMERGENCY STOP ACTIVE</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#9aa0a6]">
              <span>QUOTA:</span>
              <span className="text-[#f0f2f5] font-semibold">
                {quotaRemaining} / {quotaLimit} remaining
              </span>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
