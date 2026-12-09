"use client";

import { useQuery } from "@tanstack/react-query";
import { api, publicApi } from "@/lib/api/client";
import type { Membership, Profile } from "@/lib/api/types";

export const sessionKeys = {
  me: ["me"] as const,
  memberships: ["memberships"] as const,
};

export function useMe() {
  return useQuery({
    queryKey: sessionKeys.me,
    queryFn: () => api.get<Profile>("/me"),
    staleTime: 60_000,
  });
}

/**
 * Empresas e lojas do usuário, com o papel em cada loja e o estado da assinatura. Nada avisa a tela
 * quando a assinatura volta ao normal (em somente leitura os botões ficam apagados e nenhuma
 * gravação é tentada), então, enquanto alguma conta estiver bloqueada, confere a cada 15 segundos e
 * sempre ao voltar para a aba; com tudo liberado, a cada 5 minutos.
 */
export function useMemberships() {
  return useQuery({
    queryKey: sessionKeys.memberships,
    queryFn: () => api.get<Membership[]>("/me/memberships"),
    staleTime: (query) => (hasReadOnly(query.state.data) ? 0 : 30_000),
    refetchInterval: (query) => (hasReadOnly(query.state.data) ? READ_ONLY_POLL_MS : 5 * 60_000),
    refetchOnWindowFocus: true,
  });
}

/** De quanto em quanto tempo a tela confere se a assinatura bloqueada voltou ao normal. */
export const READ_ONLY_POLL_MS = 15_000;

export function hasReadOnly(memberships: Membership[] | undefined): boolean {
  return memberships?.some((m) => m.subscription.accessMode === "READ_ONLY") ?? false;
}

/** Para páginas abertas também sem login (Dúvidas): um 401 aqui só significa "visitante". */
export function useOptionalMe() {
  return useQuery({
    queryKey: ["me", "optional"],
    queryFn: async () => {
      try {
        return await publicApi.get<Profile>("/me");
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
  });
}
