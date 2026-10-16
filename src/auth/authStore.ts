/**
 * Sentinel Flow Authentication & Session Store.
 * Single source of truth for user role, identity, and access tokens.
 * Role is strictly derived from the server via GET /api/identity/whoami.
 */

import { create } from "zustand";
import { api, getActiveAuthToken } from "@/lib/api";

export type UserRole = "anonymous" | "participant" | "operator" | "analyst" | "admin";

export interface AuthState {
  role: UserRole;
  identityId: string | null;
  alias: string | null;
  authenticated: boolean;
  operatorToken: string | null;
  participantToken: string | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  initialize: () => Promise<void>;
  refreshWhoami: () => Promise<void>;
  setOperatorToken: (token: string | null) => Promise<void>;
  setParticipantToken: (token: string | null) => Promise<void>;
  logoutOperator: () => void;
  logoutParticipant: () => void;
  logoutAll: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  role: "anonymous",
  identityId: null,
  alias: null,
  authenticated: false,
  operatorToken:
    typeof sessionStorage !== "undefined" ? sessionStorage.getItem("sf_operator_token") : null,
  participantToken:
    typeof sessionStorage !== "undefined" ? sessionStorage.getItem("sf_participant_token") : null,
  isLoading: true,
  error: null,

  initialize: async () => {
    set({ isLoading: true, error: null });
    await get().refreshWhoami();
  },

  refreshWhoami: async () => {
    try {
      const activeToken = getActiveAuthToken();
      if (!activeToken) {
        set({
          role: "anonymous",
          identityId: null,
          alias: null,
          authenticated: false,
          isLoading: false,
          error: null,
        });
        return;
      }

      const res = await api.whoami();
      if (res && res.authenticated) {
        set({
          role: res.role as UserRole,
          identityId: res.identity_id || null,
          alias: res.alias || null,
          authenticated: true,
          isLoading: false,
          error: null,
        });
      } else {
        set({
          role: "anonymous",
          identityId: null,
          alias: null,
          authenticated: false,
          isLoading: false,
          error: null,
        });
      }
    } catch (err: any) {
      set({
        role: "anonymous",
        identityId: null,
        alias: null,
        authenticated: false,
        isLoading: false,
        error: err?.message || "Failed to resolve session identity",
      });
    }
  },

  setOperatorToken: async (token: string | null) => {
    if (typeof sessionStorage !== "undefined") {
      if (token) {
        sessionStorage.setItem("sf_operator_token", token);
        sessionStorage.setItem("sf_role", "operator");
      } else {
        sessionStorage.removeItem("sf_operator_token");
        if (sessionStorage.getItem("sf_role") === "operator") {
          sessionStorage.removeItem("sf_role");
        }
      }
    }
    set({ operatorToken: token });
    await get().refreshWhoami();
  },

  setParticipantToken: async (token: string | null) => {
    if (typeof sessionStorage !== "undefined") {
      if (token) {
        sessionStorage.setItem("sf_participant_token", token);
        sessionStorage.setItem("sf_role", "participant");
      } else {
        sessionStorage.removeItem("sf_participant_token");
        if (sessionStorage.getItem("sf_role") === "participant") {
          sessionStorage.removeItem("sf_role");
        }
      }
    }
    set({ participantToken: token });
    await get().refreshWhoami();
  },

  logoutOperator: () => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("sf_operator_token");
      sessionStorage.removeItem("sf_user");
      if (sessionStorage.getItem("sf_role") === "operator") {
        sessionStorage.removeItem("sf_role");
      }
    }
    set({ operatorToken: null });
    get().refreshWhoami();
  },

  logoutParticipant: () => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("sf_participant_token");
      sessionStorage.removeItem("sf_device_id");
      sessionStorage.removeItem("sf_alias");
      if (sessionStorage.getItem("sf_role") === "participant") {
        sessionStorage.removeItem("sf_role");
      }
    }
    set({ participantToken: null });
    get().refreshWhoami();
  },

  logoutAll: () => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.clear();
    }
    set({
      operatorToken: null,
      participantToken: null,
      role: "anonymous",
      identityId: null,
      alias: null,
      authenticated: false,
      isLoading: false,
      error: null,
    });
  },
}));
