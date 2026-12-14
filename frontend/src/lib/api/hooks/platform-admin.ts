"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { PeriodRange } from "@/lib/analytics-period";
import { platformKeys } from "@/lib/api/hooks/platform";
import type {
  AdminChange,
  AdminChangePending,
  AdminChangeResult,
  PasswordResetPending,
  PasswordResetResult,
  PlatformAdmins,
  PlatformAnalytics,
} from "@/lib/api/types";

const ADMINS_KEY = ["platform", "admins"] as const;

// ---- Administradores -------------------------------------------------------------------------

export function usePlatformAdmins() {
  return useQuery({
    queryKey: ADMINS_KEY,
    queryFn: () => api.get<PlatformAdmins>("/platform/admins"),
  });
}

/** 1º passo: PIN e mudança; o código chega no e-mail de quem pede. O erro aparece no formulário. */
export function useRequestAdminChange() {
  return useMutation({
    mutationFn: ({ change, pin }: { change: AdminChange; pin: string }) =>
      api.post<AdminChangePending>("/platform/admins/changes", {
        ...change,
        pin,
      }),
    meta: { silent: true },
  });
}

/** 2º passo: o código executa exatamente a mudança pedida. */
export function useConfirmAdminChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, code }: { id: string; code: string }) =>
      api.post<AdminChangeResult>(`/platform/admins/changes/${id}/confirm`, {
        code,
      }),
    meta: { silent: true },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ADMINS_KEY });
      await client.invalidateQueries({ queryKey: platformKeys.users });
    },
  });
}

// ---- Redefinir a senha de um usuário ---------------------------------------------------------

/** 1º passo: o código chega no e-mail de quem pede (administrador ou suporte). */
export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (userId: string) =>
      api.post<PasswordResetPending>("/platform/password-resets", { userId }),
    meta: { silent: true },
  });
}

/** 2º passo: com o código, a senha vira a provisória e a pessoa troca ao entrar. */
export function useConfirmPasswordReset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, code }: { id: string; code: string }) =>
      api.post<PasswordResetResult>(`/platform/password-resets/${id}/confirm`, { code }),
    meta: { silent: true },
    onSuccess: () => client.invalidateQueries({ queryKey: platformKeys.users }),
  });
}

// ---- Painel ----------------------------------------------------------------------------------

export function usePlatformAnalytics(range: PeriodRange, enabled = true) {
  return useQuery({
    queryKey: ["platform", "analytics", range],
    queryFn: () => api.get<PlatformAnalytics>("/platform/analytics", { ...range }),
    placeholderData: keepPreviousData,
    enabled,
  });
}
