import { showToast } from "@/design/components/Toast";

export interface AttackStartedEventData {
  scenario?: string;
  run_id?: string;
  requests_per_second?: number;
  participant?: {
    alias?: string;
    device_id?: string;
  };
}

export interface AttackDetectedEventData {
  scenario?: string;
  run_id?: string;
  ttd_ms?: number;
  alert_id?: string;
  participant?: {
    alias?: string;
    device_id?: string;
  };
}

export const incidentToast = {
  started: (data: AttackStartedEventData) => {
    const alias = data.participant?.alias || "Participant";
    const devId = data.participant?.device_id ? ` (${data.participant.device_id.slice(-6)})` : "";
    const rps = data.requests_per_second ? ` at ${data.requests_per_second} req/s` : "";
    showToast.warning(
      "Attack Started",
      `${alias}${devId} launched ${data.scenario || "attack"}${rps}`
    );
  },

  detected: (data: AttackDetectedEventData) => {
    const alias = data.participant?.alias || "Participant";
    const devId = data.participant?.device_id ? ` (${data.participant.device_id.slice(-6)})` : "";
    const ttdSec = data.ttd_ms ? (data.ttd_ms / 1000).toFixed(1) : "?";
    showToast.error(
      "Intrusion Detected",
      `Detected: ${data.scenario || "attack"} from ${alias}${devId}, ${ttdSec} s after first request`
    );
  },

  stopped: (scenario: string, runId: string) => {
    showToast.info("Run Halted", `Stopped attack run ${scenario} (${runId.slice(0, 8)})`);
  },

  suspended: (alias: string) => {
    showToast.error("Participant Suspended", `${alias}'s intrusion tools have been disabled.`);
  },

  resumed: (alias: string) => {
    showToast.success("Participant Restored", `${alias}'s access privileges have been restored.`);
  },
};
