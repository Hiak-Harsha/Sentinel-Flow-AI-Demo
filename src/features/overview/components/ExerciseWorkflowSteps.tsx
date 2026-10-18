import React from "react";
import { StepCard } from "@/design/components/StepCard";
import { showToast } from "@/design/components/Toast";

interface ExerciseWorkflowStepsProps {
  currentPhase: string;
}

export function ExerciseWorkflowSteps({ currentPhase }: ExerciseWorkflowStepsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <StepCard
        stepNumber="01"
        title="Baseline Profiling"
        description="Streaming EWMA extracts per-identity mean and variance across 35 features."
        status="completed"
      />
      <StepCard
        stepNumber="02"
        title="Red Team Attack Execution"
        description="Connected participants execute bounded scenarios against the authorized target."
        status={currentPhase === "EXERCISE_OPEN" ? "active" : "pending"}
        actionLabel="Inspect Activity"
        onAction={() => showToast.info("Navigation", "Viewing red team activity matrix...")}
      />
      <StepCard
        stepNumber="03"
        title="Defensive Triage & Response"
        description="Operator reviews calibrated alerts, verifies hash chains, and applies mitigations."
        status="active"
        actionLabel="Open Workbench"
        onAction={() => window.location.assign("/alerts")}
      />
    </div>
  );
}
