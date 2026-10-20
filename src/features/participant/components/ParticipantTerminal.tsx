import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/design/components/Card";
import { Tag } from "@/design/components/Tag";
import { Button } from "@/design/components/Button";
import { Square, Terminal } from "lucide-react";

interface ParticipantTerminalProps {
  logs: string[];
  activeRun?: any;
  onStopRun?: (runId: string) => void;
  className?: string;
}

export function ParticipantTerminal({
  logs,
  activeRun,
  onStopRun,
  className = "",
}: ParticipantTerminalProps) {
  return (
    <div className={`space-y-3 ${className}`}>
      {/* Active Run Card if running */}
      {activeRun && (
        <Card className="border-[#d9a441]/40 bg-[#161a1e]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <Tag variant="amber" size="sm">ACTIVE SCENARIO</Tag>
              {onStopRun && (
                <Button
                  variant="destructive"
                  size="sm"
                  icon={<Square className="w-3.5 h-3.5" />}
                  onClick={() => onStopRun(activeRun.run_id)}
                >
                  Stop
                </Button>
              )}
            </div>
            <CardTitle className="text-sm mt-1 text-[#f0f2f5]">{activeRun.scenario}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-xs font-mono text-[#9aa0a6]">
              <span>Progress:</span>
              <span className="text-[#d9a441] font-bold">{activeRun.progress_percent || 0}%</span>
            </div>
            <div className="w-full bg-[#0e1012] h-2 rounded-full overflow-hidden border border-[rgba(255,255,255,0.06)]">
              <div
                className="h-full bg-[#d9a441] transition-all duration-200"
                style={{ width: `${activeRun.progress_percent || 10}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Terminal logs */}
      <Card className="h-72 flex flex-col border-[rgba(255,255,255,0.08)] bg-[#111417]">
        <div className="p-3 border-b border-[rgba(255,255,255,0.06)] bg-[#0e1012] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono text-[#9aa0a6]">
            <Terminal className="w-3.5 h-3.5 text-[#d9a441]" />
            <span>SESSION & ATTACK STREAM</span>
          </div>
          <span className="text-[10px] font-mono text-[#5f6368]">LIVE</span>
        </div>
        <div className="flex-1 p-3 bg-[#0a0c0e] font-mono text-[11px] text-[#9aa0a6] overflow-y-auto space-y-1">
          {logs.length === 0 ? (
            <div className="text-[#5f6368] italic py-8 text-center">
              Awaiting session activity or scenario execution...
            </div>
          ) : (
            logs.map((log, idx) => (
              <div key={idx} className="leading-tight">
                {log}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
