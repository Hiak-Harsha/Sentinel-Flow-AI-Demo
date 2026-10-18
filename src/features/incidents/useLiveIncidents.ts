import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/realtime/queryClient";
import { api } from "@/lib/api";
import { showToast } from "@/design/components/Toast";
import { incidentToast } from "./incidentToast";

export interface LiveIncident {
  run_id: string;
  scenario: string;
  status: string;
  started_at?: string;
  started_at_epoch?: number;
  first_request_at?: number;
  first_alert_at?: number;
  ttd_ms?: number | null;
  detection_status?: "detecting" | "detected" | "below_detection_threshold" | "not_detected";
  participant_identity_id?: string;
  attacker_id?: string;
  participant_alias?: string;
  participant_device_id?: string;
  requests_per_second?: number;
  total_requests?: number;
  target_origin?: string;
  first_alert_id?: string;
}

export function useLiveIncidents() {
  const queryClient = useQueryClient();
  const [, setTick] = useState(0);

  // Fetch initial active runs list
  const { data: runs = [], isLoading } = useQuery<LiveIncident[]>({
    queryKey: queryKeys.activeRuns,
    queryFn: async () => {
      try {
        const res = await api.operator.listRuns();
        const list = Array.isArray(res) ? res : [];
        return list.filter(
          (r: any) =>
            r &&
            (r.status === "RUNNING" ||
              r.status === "active" ||
              r.status === "launching" ||
              r.status === "running")
        );
      } catch {
        return [];
      }
    },
    staleTime: 1000 * 10,
  });

  // Re-render every second to update live elapsed time tickers if any run is active
  useEffect(() => {
    if (runs.length === 0) return;
    const interval = setInterval(() => {
      setTick((t) => (t + 1) % 1000000);
    }, 1000);
    return () => clearInterval(interval);
  }, [runs.length]);

  // Mutation: Stop Run
  const stopMutation = useMutation({
    mutationFn: async (runId: string) => {
      return api.operator.stopRun(runId);
    },
    onSuccess: (_, runId) => {
      const stoppedRun = runs.find((r) => r.run_id === runId);
      queryClient.setQueryData(queryKeys.activeRuns, (prev: LiveIncident[] = []) =>
        prev.filter((r) => r.run_id !== runId)
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.runs });
      queryClient.invalidateQueries({ queryKey: queryKeys.activeRuns });
      incidentToast.stopped(stoppedRun?.scenario || "scenario", runId);
    },
    onError: (err: any) => {
      showToast.error("Failed to stop run", err?.message || "Internal error");
    },
  });

  // Mutation: Suspend Participant
  const suspendMutation = useMutation({
    mutationFn: async ({ participantId, alias }: { participantId: string; alias?: string }) => {
      return api.operator.suspendParticipant(participantId);
    },
    onSuccess: (_, { alias }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.participants });
      incidentToast.suspended(alias || "Participant");
    },
    onError: (err: any) => {
      showToast.error("Failed to suspend participant", err?.message || "Internal error");
    },
  });

  // Mutation: Resume Participant
  const resumeMutation = useMutation({
    mutationFn: async ({ participantId, alias }: { participantId: string; alias?: string }) => {
      return api.operator.resumeParticipant(participantId);
    },
    onSuccess: (_, { alias }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.participants });
      incidentToast.resumed(alias || "Participant");
    },
    onError: (err: any) => {
      showToast.error("Failed to resume participant", err?.message || "Internal error");
    },
  });

  const stopIncident = useCallback(
    async (runId: string) => {
      await stopMutation.mutateAsync(runId);
    },
    [stopMutation]
  );

  const suspendParticipant = useCallback(
    async (participantId: string, alias?: string) => {
      await suspendMutation.mutateAsync({ participantId, alias });
    },
    [suspendMutation]
  );

  const resumeParticipant = useCallback(
    async (participantId: string, alias?: string) => {
      await resumeMutation.mutateAsync({ participantId, alias });
    },
    [resumeMutation]
  );

  return {
    incidents: runs,
    activeCount: runs.length,
    isLoading,
    stopIncident,
    suspendParticipant,
    resumeParticipant,
    isStopping: stopMutation.isPending,
    isSuspending: suspendMutation.isPending,
  };
}
