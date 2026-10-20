import React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/design/components/Card";
import { Tag } from "@/design/components/Tag";

interface ParticipantRunHistoryProps {
  runs: any[];
  alias: string;
  onStopRun: (runId: string) => void;
  className?: string;
}

export function ParticipantRunHistory({
  runs,
  alias,
  onStopRun,
  className = "",
}: ParticipantRunHistoryProps) {
  return (
    <Card className={`border-[rgba(255,255,255,0.08)] bg-[#111417] ${className}`}>
      <CardHeader className="pb-3 border-b border-[rgba(255,255,255,0.06)]">
        <CardTitle className="text-sm flex items-center justify-between text-[#f0f2f5]">
          <span>My Attack Run History (Caller-Isolated to {alias})</span>
          <Tag variant="neutral" size="sm">{runs.length} RUNS</Tag>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-3">
        {runs.length === 0 ? (
          <div className="text-center py-6 text-xs text-[#5f6368] font-mono">
            No runs executed in this session yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono text-left">
              <thead>
                <tr className="border-b border-[rgba(255,255,255,0.06)] text-[#5f6368]">
                  <th className="py-2">RUN ID</th>
                  <th className="py-2">SCENARIO</th>
                  <th className="py-2">TARGET</th>
                  <th className="py-2">STATUS</th>
                  <th className="py-2 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r: any) => (
                  <tr key={r.run_id} className="border-b border-[rgba(255,255,255,0.04)] hover:bg-[#161a1e]">
                    <td className="py-2.5 text-[#d9a441] font-semibold">{r.run_id}</td>
                    <td className="py-2.5 text-[#f0f2f5]">{r.scenario}</td>
                    <td className="py-2.5 text-[#9aa0a6]">{r.target_origin}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.status === "RUNNING"
                            ? "bg-[#2d2212] text-[#d9a441] border border-[#d9a441]/40"
                            : r.status === "COMPLETED"
                            ? "bg-[#11261b] text-[#3ddc97]"
                            : "bg-[#2b1218] text-[#f4526b]"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {r.status === "RUNNING" && (
                        <button
                          type="button"
                          onClick={() => onStopRun(r.run_id)}
                          className="text-xs text-[#f4526b] hover:underline cursor-pointer"
                        >
                          Halt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
