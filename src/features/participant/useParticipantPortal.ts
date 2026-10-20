import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { showToast } from "@/design/components/Toast";
import { useAuthStore } from "@/auth/authStore";
import { useRealtimeEvent } from "@/realtime/useRealtime";

export interface ParticipantEnrolledState {
  joinCode: string;
  alias: string;
  deviceId: string;
  token: string;
}

export function useParticipantPortal() {
  const queryClient = useQueryClient();
  const [enrolled, setEnrolled] = useState<ParticipantEnrolledState | null>(null);

  const [selectedScenario, setSelectedScenario] = useState("credential_stuffing");
  const [requestsPerSec, setRequestsPerSec] = useState(10);
  const [durationSeconds, setDurationSeconds] = useState(10);
  const [isLaunching, setIsLaunching] = useState(false);
  const [activeRun, setActiveRun] = useState<any>(null);
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);

  const { data: sessionData, refetch: refetchSession } = useQuery({
    queryKey: ["session", "participant"],
    queryFn: () => api.getSession().catch(() => null),
    refetchInterval: 3000,
  });

  const { data: myRuns = [], refetch: refetchMyRuns } = useQuery({
    queryKey: ["myRuns", enrolled?.alias],
    queryFn: () => api.red.listRuns().catch(() => []),
    enabled: Boolean(enrolled),
    refetchInterval: 2000,
  });

  useEffect(() => {
    const token =
      sessionStorage.getItem("sf_participant_token") ||
      sessionStorage.getItem("sf_session_token");
    const deviceId =
      sessionStorage.getItem("sf_participant_device_id") ||
      sessionStorage.getItem("sf_device_fingerprint");
    const alias = sessionStorage.getItem("sf_participant_alias") || "Red-Operator";
    const role = sessionStorage.getItem("sf_role");
    const savedCode = sessionStorage.getItem("sf_join_code");

    if (token && deviceId && (role === "participant" || useAuthStore.getState().role === "participant")) {
      setEnrolled({ joinCode: savedCode || "ACTIVE", alias, deviceId, token });
    }
  }, []);

  useRealtimeEvent("session.phase_changed", (envelope) => {
    const newPhase = envelope.data?.phase || envelope.data?.session?.phase;
    const operator = envelope.data?.updated_by || "Operator";
    queryClient.invalidateQueries({ queryKey: ["session"] });
    queryClient.invalidateQueries({ queryKey: ["myRuns"] });
    setTerminalLogs((prev) => [
      `[${new Date().toLocaleTimeString()}] PHASE CHANGED -> ${newPhase || "UPDATED"} (by ${operator})`,
      ...prev.slice(0, 49),
    ]);
    showToast.info("Exercise Phase Updated", `Phase transitioned to ${newPhase}`);
  });

  useRealtimeEvent("attack.progress", (envelope) => {
    const data = envelope.data;
    if (data && (!data.participant_identity_id || data.participant_identity_id === enrolled?.deviceId || data.participant_identity_id === enrolled?.alias)) {
      if (activeRun && activeRun.run_id === data.run_id) {
        setActiveRun((prev: any) => ({ ...prev, ...data }));
      }
      setTerminalLogs((prev) => [
        `[${new Date().toLocaleTimeString()}] PROG ${data.progress_percent || 0}% — ${data.message || "Executing load burst..."}`,
        ...prev.slice(0, 49),
      ]);
    }
  });

  useRealtimeEvent("attack.finished", (envelope) => {
    const data = envelope.data;
    if (activeRun && (activeRun.run_id === data?.run_id || !data?.run_id)) {
      setActiveRun(null);
      setTerminalLogs((prev) => [
        `[${new Date().toLocaleTimeString()}] COMPLETE Scenario execution halted. Results compiled.`,
        ...prev.slice(0, 49),
      ]);
      refetchMyRuns();
      showToast.success("Scenario Completed", "Attack run execution finished.");
    }
  });

  useRealtimeEvent("emergency_stop.engaged", () => {
    setActiveRun(null);
    setTerminalLogs((prev) => [
      `[${new Date().toLocaleTimeString()}] EMERGENCY STOP TRIPPED BY OPERATOR. All runs killed.`,
      ...prev.slice(0, 49),
    ]);
  });

  useRealtimeEvent("emergency_stop.reset", () => {
    setTerminalLogs((prev) => [
      `[${new Date().toLocaleTimeString()}] EMERGENCY STOP RESET BY OPERATOR. Ready to resume.`,
      ...prev.slice(0, 49),
    ]);
  });

  const session = sessionData?.session;
  const currentPhase = session?.phase || session?.current_phase || "EXERCISE_OPEN";
  const authorization = sessionData?.authorization;
  const durationRange: [number, number] = authorization?.duration_range || [5, 60];
  const rateRange: [number, number] = authorization?.rate_range || [1, 50];
  const effectsMax: number = authorization?.effects_per_run_max || 2000;
  const quotaLimit = authorization?.quota_per_participant ?? 20;
  const myUsedRuns = authorization?.runs_used_by_you ?? myRuns.length;
  const quotaRemaining = Math.max(0, quotaLimit - myUsedRuns);
  const isPhaseOpen = currentPhase === "EXERCISE_OPEN";
  const isEmergencyStop = Boolean(sessionData?.circuit_breaker?.tripped);

  const handleJoin = async (joinCode: string, alias: string) => {
    try {
      const res = await api.joinSession(joinCode, alias);
      const token = res.access_token || res.token || res.session_token;
      if (!token) throw new Error("Server failed to issue participant credentials.");
      const enrolledData = {
        joinCode,
        alias: res.alias || alias,
        deviceId: res.device_id || `Device-${Math.random().toString(16).slice(2, 8)}`,
        token,
      };
      await useAuthStore.getState().setParticipantToken(token);
      sessionStorage.setItem("sf_participant_device_id", enrolledData.deviceId);
      sessionStorage.setItem("sf_participant_alias", enrolledData.alias);
      sessionStorage.setItem("sf_join_code", enrolledData.joinCode);
      setEnrolled(enrolledData);
      showToast.success("Enrolled in Arena", `Welcome ${enrolledData.alias}!`);
    } catch (err: any) {
      showToast.error("Join Denied", err?.message || "Invalid room code or session expired.");
    }
  };

  const handleLeave = () => {
    useAuthStore.getState().logoutParticipant();
    sessionStorage.removeItem("sf_participant_device_id");
    sessionStorage.removeItem("sf_participant_alias");
    sessionStorage.removeItem("sf_join_code");
    setEnrolled(null);
    setActiveRun(null);
    setTerminalLogs([]);
    showToast.info("Left Session", "Exited red team room.");
  };

  const handleLaunch = async () => {
    if (!enrolled) return;
    if (!isPhaseOpen) {
      showToast.error("Phase Locked", `Attacks are only permitted in EXERCISE_OPEN (current: ${currentPhase}).`);
      return;
    }
    if (quotaRemaining <= 0) {
      showToast.error("Quota Exceeded", `You have used all ${quotaLimit} allowed scenario runs.`);
      return;
    }
    if (isEmergencyStop) {
      showToast.error("Circuit Breaker Active", "The operator has engaged Emergency Stop.");
      return;
    }

    setIsLaunching(true);
    setTerminalLogs((prev) => [
      `[${new Date().toLocaleTimeString()}] INITIATING ${selectedScenario.toUpperCase()} target=http://127.0.0.1:8000`,
      ...prev,
    ]);

    try {
      const effectsCount = Math.min(requestsPerSec * durationSeconds, effectsMax);
      const res = await api.red.startRun(
        selectedScenario,
        null,
        effectsCount,
        durationSeconds,
        requestsPerSec
      );
      setActiveRun(res);
      showToast.success("Attack Launched", `Scenario ${selectedScenario} running under identity ${enrolled.alias}`);
      refetchMyRuns();
    } catch (err: any) {
      showToast.error("Launch Rejected", err?.message || "Failed to start attack scenario.");
      setTerminalLogs((prev) => [
        `[${new Date().toLocaleTimeString()}] ERROR ${err?.message || "Launch rejected by defense gate."}`,
        ...prev,
      ]);
    } finally {
      setIsLaunching(false);
    }
  };

  const handleStopRun = async (runId: string) => {
    try {
      await api.red.stopRun(runId);
      setActiveRun(null);
      showToast.info("Scenario Stopped", `Run ${runId} halted.`);
      refetchMyRuns();
    } catch (err: any) {
      showToast.error("Stop Error", err?.message);
    }
  };

  const handleSimulateActivity = async (action: string, isBurst: boolean = false) => {
    if (!enrolled) return;
    try {
      await api.recordActivity(enrolled.deviceId, action, isBurst);
      setTerminalLogs((prev) => [
        `[${new Date().toLocaleTimeString()}] SIMULATED ${isBurst ? "BURST " : ""}${action} (latency: ${isBurst ? "2.1ms" : "8.5ms"})`,
        ...prev.slice(0, 49),
      ]);
      showToast.success("Activity Recorded", `Sent ${action} to proxy.`);
      refetchSession();
    } catch (err: any) {
      showToast.error("Telemetry Error", err?.message || "Failed to record activity.");
    }
  };

  return {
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
  };
}
