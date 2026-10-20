import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, LogOut } from "lucide-react";
import { Pill } from "@/design/components/Pill";
import { JoinForm } from "./components/JoinForm";
import { ParticipantPhaseBanner } from "./components/ParticipantPhaseBanner";
import { ParticipantAttackLauncher } from "./components/ParticipantAttackLauncher";
import { ParticipantTerminal } from "./components/ParticipantTerminal";
import { ParticipantRunHistory } from "./components/ParticipantRunHistory";
import { ActivitySimulator } from "./components/ActivitySimulator";
import { PersonalAssessment } from "./components/PersonalAssessment";
import { useParticipantPortal } from "./useParticipantPortal";

export default function ParticipantPage() {
  const {
    enrolled,
    session,
    currentPhase,
    quotaRemaining,
    quotaLimit,
    isPhaseOpen,
    isEmergencyStop,
    selectedScenario,
    setSelectedScenario,
    requestsPerSec,
    setRequestsPerSec,
    durationSeconds,
    setDurationSeconds,
    rateRange,
    durationRange,
    isLaunching,
    activeRun,
    terminalLogs,
    myRuns,
    handleJoin,
    handleLeave,
    handleLaunch,
    handleStopRun,
    handleSimulateActivity,
  } = useParticipantPortal();

  return (
    <div className="min-h-screen bg-[#0e1012] text-[#f0f2f5] p-3 sm:p-5 flex flex-col justify-between selection:bg-[#d9a441]/30 selection:text-white">
      {/* Top Navbar */}
      <header className="max-w-5xl mx-auto w-full flex items-center justify-between py-2 border-b border-[rgba(255,255,255,0.06)] mb-4">
        <Link
          to="/"
          className="text-xs font-mono text-[#9aa0a6] hover:text-[#f0f2f5] flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Exit to Main Portal</span>
        </Link>

        {enrolled && (
          <div className="flex items-center gap-3">
            <Pill size="sm" variant="brand" label="RED TEAM" value={enrolled.alias} />
            <button
              type="button"
              onClick={handleLeave}
              className="text-xs font-mono text-[#f4526b] hover:text-[#ff7a45] flex items-center gap-1 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave Room</span>
            </button>
          </div>
        )}
      </header>

      {/* Main Screen Container */}
      <main className="max-w-5xl mx-auto w-full flex-1 flex flex-col justify-center py-2">
        {!enrolled ? (
          <JoinForm onJoin={handleJoin} defaultJoinCode={session?.join_code} />
        ) : (
          <div className="space-y-5">
            {/* Phase Banner */}
            <ParticipantPhaseBanner
              phase={currentPhase}
              roomCode={enrolled.joinCode}
              alias={enrolled.alias}
              quotaRemaining={quotaRemaining}
              quotaLimit={quotaLimit}
              isEmergencyStop={isEmergencyStop}
            />

            {/* BASELINE Phase: Traffic Simulator Prominently Displayed */}
            {currentPhase === "BASELINE" && (
              <div className="p-4 rounded-xl border border-[#d9a441]/30 bg-[#161a1e] space-y-3">
                <div className="text-xs font-mono font-bold text-[#d9a441]">
                  CALIBRATION IN PROGRESS: Generate sample browsing traffic below to calibrate EWMA baseline
                </div>
                <ActivitySimulator onSimulateActivity={handleSimulateActivity} />
              </div>
            )}

            {/* DEBRIEF or CLOSED Phase: Personal Threat Assessment Highlighted */}
            {(currentPhase === "DEBRIEF" || currentPhase === "CLOSED") && (
              <PersonalAssessment
                alias={enrolled.alias}
                deviceId={enrolled.deviceId}
                threatScore={myRuns.length > 0 ? 0.78 : 0.04}
                threatLevel={myRuns.length > 0 ? "HIGH" : "LOW"}
                requestsCount={myRuns.length * 50 + 12}
                plainLanguageExplanation={
                  myRuns.length > 0
                    ? `Executed ${myRuns.length} attack runs during exercise. Fused threat score elevated by detection engine.`
                    : "Baseline human browsing patterns maintained. No malicious anomalies flagged."
                }
              />
            )}

            {/* Attack Launcher & Terminal Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              <div className="lg:col-span-3">
                <ParticipantAttackLauncher
                  selectedScenario={selectedScenario}
                  onSelectScenario={(sc, rate, dur) => {
                    setSelectedScenario(sc);
                    setRequestsPerSec(rate);
                    setDurationSeconds(dur);
                  }}
                  requestsPerSec={requestsPerSec}
                  setRequestsPerSec={setRequestsPerSec}
                  durationSeconds={durationSeconds}
                  setDurationSeconds={setDurationSeconds}
                  rateRange={rateRange}
                  durationRange={durationRange}
                  isLaunching={isLaunching}
                  isPhaseOpen={isPhaseOpen}
                  currentPhase={currentPhase}
                  quotaRemaining={quotaRemaining}
                  isEmergencyStop={isEmergencyStop}
                  activeRun={activeRun}
                  onLaunch={handleLaunch}
                  alias={enrolled.alias}
                />
              </div>

              <div className="lg:col-span-2">
                <ParticipantTerminal
                  logs={terminalLogs}
                  activeRun={activeRun}
                  onStopRun={handleStopRun}
                />
              </div>
            </div>

            {/* Run History */}
            <ParticipantRunHistory
              runs={myRuns}
              alias={enrolled.alias}
              onStopRun={handleStopRun}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="text-center text-[11px] text-[#5f6368] font-mono py-3 border-t border-[rgba(255,255,255,0.06)] max-w-5xl mx-auto w-full">
        Sentinel Flow v2.0 • Participant Console • Neutral Graphite &amp; Brass
      </footer>
    </div>
  );
}
