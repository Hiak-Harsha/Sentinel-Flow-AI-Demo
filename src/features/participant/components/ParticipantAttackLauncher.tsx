import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/design/components/Card";
import { Button } from "@/design/components/Button";
import { Tag } from "@/design/components/Tag";
import { Swords, Play, Lock } from "lucide-react";

export const SCENARIOS = [
  {
    id: "credential_stuffing",
    name: "Brute Force / Credential Stuffing",
    mitre: "T1110",
    description: "Rapid multi-account authentication attempts against login endpoints, generating auth.failure anomalies.",
    defaultRate: 8,
    defaultDuration: 10,
  },
  {
    id: "port_scan",
    name: "Port Discovery Scan",
    mitre: "T1046",
    description: "Multi-port service discovery scan across common web & database ports (21, 22, 80, 443, 3306, 5432).",
    defaultRate: 15,
    defaultDuration: 8,
  },
  {
    id: "burst_dos",
    name: "Volumetric Rate Burst / DoS",
    mitre: "T1499",
    description: "High-frequency HTTP load burst designed to push endpoint response latencies past normal baseline SLA.",
    defaultRate: 20,
    defaultDuration: 10,
  },
  {
    id: "canary_probe",
    name: "Canary Exploit Traps",
    mitre: "T1190",
    description: "Safe non-destructive canary traps (SQL syntax tests, traversal probes) to verify instant rule detection.",
    defaultRate: 5,
    defaultDuration: 5,
  },
];

interface ParticipantAttackLauncherProps {
  selectedScenario: string;
  onSelectScenario: (sc: string, defRate: number, defDur: number) => void;
  requestsPerSec: number;
  setRequestsPerSec: (val: number) => void;
  durationSeconds: number;
  setDurationSeconds: (val: number) => void;
  rateRange: [number, number];
  durationRange: [number, number];
  isLaunching: boolean;
  isPhaseOpen: boolean;
  currentPhase: string;
  quotaRemaining: number;
  isEmergencyStop: boolean;
  activeRun: any;
  onLaunch: () => void;
  alias: string;
}

export function ParticipantAttackLauncher({
  selectedScenario,
  onSelectScenario,
  requestsPerSec,
  setRequestsPerSec,
  durationSeconds,
  setDurationSeconds,
  rateRange,
  durationRange,
  isLaunching,
  isPhaseOpen,
  currentPhase,
  quotaRemaining,
  isEmergencyStop,
  activeRun,
  onLaunch,
  alias,
}: ParticipantAttackLauncherProps) {
  const isLaunchDisabled =
    isLaunching || !isPhaseOpen || quotaRemaining <= 0 || isEmergencyStop || Boolean(activeRun);

  const getButtonLabel = () => {
    if (!isPhaseOpen) return `LOCKED (${currentPhase.toUpperCase()})`;
    if (quotaRemaining <= 0) return "QUOTA EXHAUSTED";
    if (isEmergencyStop) return "EMERGENCY STOP ACTIVE";
    if (activeRun) return "SCENARIO IN PROGRESS";
    return "LAUNCH BOUNDED ATTACK";
  };

  return (
    <Card className="border-[rgba(255,255,255,0.08)] bg-[#111417]">
      <CardHeader className="pb-3 border-b border-[rgba(255,255,255,0.06)]">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm text-[#f0f2f5]">
            <Swords className="w-4 h-4 text-[#d9a441]" />
            <span>Attack Vector Selector</span>
          </CardTitle>
          {!isPhaseOpen && (
            <div className="flex items-center gap-1 text-[11px] font-mono text-[#e9c46a]">
              <Lock className="w-3.5 h-3.5" />
              <span>Phase Gated ({currentPhase})</span>
            </div>
          )}
        </div>
        <CardDescription className="text-xs text-[#9aa0a6]">
          Execute bounded scenarios under identity <span className="font-mono text-[#d9a441]">{alias}</span>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {/* Scenario Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {SCENARIOS.map((sc) => {
            const isSelected = selectedScenario === sc.id;
            return (
              <div
                key={sc.id}
                onClick={() => isPhaseOpen && onSelectScenario(sc.id, sc.defaultRate, sc.defaultDuration)}
                className={`p-3 rounded-xl border transition-all flex flex-col justify-between ${
                  !isPhaseOpen
                    ? "opacity-60 cursor-not-allowed bg-[#0e1012] border-[rgba(255,255,255,0.04)]"
                    : isSelected
                    ? "bg-[#1f1a12] border-[#d9a441] shadow-sm cursor-pointer"
                    : "bg-[#0e1012] border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.14)] cursor-pointer"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-[#f0f2f5]">{sc.name}</span>
                    <Tag variant={isSelected ? "amber" : "neutral"} size="sm">
                      {sc.mitre}
                    </Tag>
                  </div>
                  <p className="text-[11px] text-[#9aa0a6] leading-tight line-clamp-2">
                    {sc.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Sliders */}
        <div className="p-3.5 rounded-xl bg-[#0e1012] border border-[rgba(255,255,255,0.06)] space-y-3">
          <div className="flex justify-between items-center text-xs font-mono">
            <span className="text-[#9aa0a6]">RATE LIMIT:</span>
            <span className="text-[#f0f2f5] font-bold">{requestsPerSec} req / sec</span>
          </div>
          <input
            type="range"
            min={rateRange[0]}
            max={rateRange[1]}
            disabled={!isPhaseOpen}
            value={requestsPerSec}
            onChange={(e) => setRequestsPerSec(Number(e.target.value))}
            className="w-full accent-[#d9a441] cursor-pointer disabled:opacity-40"
          />

          <div className="flex justify-between items-center text-xs font-mono pt-1">
            <span className="text-[#9aa0a6]">DURATION CAP:</span>
            <span className="text-[#f0f2f5] font-bold">{durationSeconds} seconds</span>
          </div>
          <input
            type="range"
            min={durationRange[0]}
            max={durationRange[1]}
            disabled={!isPhaseOpen}
            value={durationSeconds}
            onChange={(e) => setDurationSeconds(Number(e.target.value))}
            className="w-full accent-[#d9a441] cursor-pointer disabled:opacity-40"
          />
        </div>

        {/* Launch Button */}
        <div>
          <Button
            variant="primary"
            size="lg"
            disabled={isLaunchDisabled}
            onClick={onLaunch}
            className="w-full justify-center text-xs font-bold font-mono uppercase tracking-wider py-3"
          >
            <Play className="w-4 h-4 mr-2" />
            {getButtonLabel()}
          </Button>
          {!isPhaseOpen && (
            <p className="text-[11px] text-center text-[#9aa0a6] mt-2 font-mono">
              Attacks are strictly restricted outside EXERCISE_OPEN.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
