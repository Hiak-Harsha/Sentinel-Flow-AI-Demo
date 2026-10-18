import React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/design/components/Card";
import { Badge } from "@/design/components/Badge";
import { SeverityBadge, IncidentSeverity } from "@/design/components/SeverityBadge";
import { Layers } from "lucide-react";

interface IdentityAssessmentCardProps {
  assessment?: {
    fused_score?: number;
    threat_level?: string;
    supervised_prob?: number;
    unsupervised_score?: number;
    conformal_status?: string;
  };
  isControlledTarget?: boolean;
}

export function IdentityAssessmentCard({ assessment = {}, isControlledTarget = false }: IdentityAssessmentCardProps) {
  const threatLevel = assessment.threat_level || (isControlledTarget ? "HIGH" : "LOW");

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-[var(--border-subtle)] flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[var(--accent)]" />
          <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Detection Fusion Assessment
          </CardTitle>
        </div>
        <SeverityBadge severity={threatLevel as IncidentSeverity} size="sm" />
      </CardHeader>

      <CardContent className="pt-3 space-y-3 font-mono text-xs">
        <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)]">Fused Threat Score</span>
          <span className="font-bold text-[var(--text-primary)]">
            {assessment.fused_score != null ? `${assessment.fused_score.toFixed(2)} / 1.00` : "No data yet"}
          </span>
        </div>

        <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)]">Supervised Probability</span>
          <span className="text-[var(--text-primary)]">
            {assessment.supervised_prob != null ? assessment.supervised_prob.toFixed(2) : "No data yet"}
          </span>
        </div>

        <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)]">Unsupervised Anomaly Distance</span>
          <span className="text-[var(--text-primary)]">
            {assessment.unsupervised_score != null ? assessment.unsupervised_score.toFixed(2) : "No data yet"}
          </span>
        </div>

        <div className="flex justify-between py-1.5">
          <span className="text-[var(--text-muted)]">Conformal Classification</span>
          <Badge variant={assessment.conformal_status === "ATTACK" ? "danger" : "neutral"} size="sm">
            {assessment.conformal_status || "No data yet"}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
