import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/realtime/queryClient";
import { api } from "@/lib/api";

export interface ParticipantAttribution {
  id: string;
  alias: string;
  deviceId: string | null;
  shortDeviceId: string | null;
  isParticipant: boolean;
  isSuspended: boolean;
  status: string;
}

export interface ExplicitParticipantInfo {
  id?: string | null;
  alias?: string | null;
  device_id?: string | null;
  status?: string | null;
}

/**
 * Resolves an identity ID (or partial participant info) to a rich participant attribution.
 * Resolves against current enrolled participants in the active session.
 */
export function useParticipantLookup(
  identityId?: string | null,
  explicit?: ExplicitParticipantInfo | null
): ParticipantAttribution {
  const { data: participants = [] } = useQuery<any[]>({
    queryKey: queryKeys.participants,
    queryFn: () => api.getParticipants().catch(() => []),
    staleTime: 1000 * 30, // 30 seconds
  });

  return useMemo(() => {
    // 1. If explicit participant info with alias is provided, use it
    if (explicit && (explicit.alias || explicit.device_id)) {
      const alias = explicit.alias || "Participant";
      const deviceId = explicit.device_id || null;
      const shortDeviceId = deviceId ? (deviceId.length > 8 ? deviceId.slice(-6) : deviceId) : null;
      const status = explicit.status || "ACTIVE";
      return {
        id: explicit.id || identityId || alias,
        alias,
        deviceId,
        shortDeviceId,
        isParticipant: true,
        isSuspended: status === "SUSPENDED",
        status,
      };
    }

    const cleanId = (identityId || "").trim();
    if (!cleanId) {
      return {
        id: "target",
        alias: "Target",
        deviceId: null,
        shortDeviceId: null,
        isParticipant: false,
        isSuspended: false,
        status: "UNKNOWN",
      };
    }

    // 2. Search enrolled participants
    const match = participants.find((p) => {
      if (!p) return false;
      const pId = String(p.id || "").toLowerCase();
      const pDev = String(p.device_id || "").toLowerCase();
      const pAlias = String(p.alias || "").toLowerCase();
      const target = cleanId.toLowerCase();
      return pId === target || pDev === target || pAlias === target;
    });

    if (match) {
      const alias = match.alias || "Participant";
      const deviceId = match.device_id || null;
      const shortDeviceId = deviceId ? (deviceId.length > 8 ? deviceId.slice(-6) : deviceId) : null;
      const status = match.status || "ACTIVE";
      return {
        id: match.id || cleanId,
        alias,
        deviceId,
        shortDeviceId,
        isParticipant: true,
        isSuspended: status === "SUSPENDED",
        status,
      };
    }

    // 3. Fallback: Unrecognized or system service identity
    return {
      id: cleanId,
      alias: cleanId,
      deviceId: null,
      shortDeviceId: null,
      isParticipant: false,
      isSuspended: false,
      status: "UNKNOWN",
    };
  }, [identityId, explicit, participants]);
}
