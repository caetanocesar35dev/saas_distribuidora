"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type {
  OrganizationPurchase,
  Paginated,
  PlanPurchase,
  PlatformPurchase,
  PlatformPurchasesQuery,
  RequestPurchaseBody,
} from "@/lib/api/types";

/**
 * Comprar o plano de uma vez, sem mensalidade e para sempre (decidido pelo usuário, 2026-11-27).
 * Enquanto o pagamento pela internet não existe, o dono faz o pedido e a plataforma confirma.
 */
export const purchaseKeys = {
  organization: (organizationId: string) => ["organization", organizationId, "purchase"] as const,
  platform: ["platform", "purchases"] as const,
};

/** O plano comprado, o pedido esperando pagamento e as compras pagas (só o responsável). */
export function useOrganizationPurchase(organizationId: string, enabled = true) {
  return useQuery({
    queryKey: purchaseKeys.organization(organizationId),
    queryFn: () => api.get<OrganizationPurchase>(`/organizations/${organizationId}/purchase`),
    enabled,
  });
}

export function useRequestPurchase(organizationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: RequestPurchaseBody) =>
      api.post<PlanPurchase>(`/organizations/${organizationId}/purchase`, body),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: purchaseKeys.organization(organizationId) }),
  });
}

export function useCancelMyPurchase(organizationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<PlanPurchase>(`/organizations/${organizationId}/purchase/${id}/cancel`),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: purchaseKeys.organization(organizationId) }),
  });
}

// ---- Plataforma ------------------------------------------------------------------------------

export function usePlatformPurchases(query: PlatformPurchasesQuery) {
  return useQuery({
    queryKey: [...purchaseKeys.platform, query],
    queryFn: () => api.get<Paginated<PlatformPurchase>>("/platform/purchases", { ...query }),
    placeholderData: keepPreviousData,
  });
}

function usePlatformPurchaseAction(action: "confirm" | "cancel") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<PlanPurchase>(`/platform/purchases/${id}/${action}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: purchaseKeys.platform });
      // Confirmar muda o plano e a situação da organização.
      await client.invalidateQueries({ queryKey: ["platform", "organizations"] });
    },
  });
}

/** Pagamento recebido: a organização passa a ter o plano para sempre (isenta vitalícia). */
export const useConfirmPurchase = () => usePlatformPurchaseAction("confirm");
export const useCancelPlatformPurchase = () => usePlatformPurchaseAction("cancel");
