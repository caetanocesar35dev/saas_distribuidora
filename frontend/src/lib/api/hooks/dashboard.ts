"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { companyApi, storeApi } from "@/lib/api/client";
import type { CompanyDashboardQuery, Dashboard, Onboarding } from "@/lib/api/types";

/** Os períodos (hoje, 7 dias, mês) são fixos e calculados no backend. */
export function useStoreDashboard(storeId: string, enabled = true) {
  return useQuery({
    queryKey: ["dashboard", "store", storeId],
    queryFn: () => storeApi(storeId).get<Dashboard>("/dashboard"),
    enabled,
    refetchInterval: 60_000,
  });
}

/** Painel da empresa com o período (dias) e as lojas escolhidas. */
export function useCompanyDashboard(
  companyId: string,
  filter: CompanyDashboardQuery,
  enabled = true,
) {
  const storeIds = filter.storeIds?.join(",");
  return useQuery({
    queryKey: ["dashboard", "company", companyId, filter.from, filter.to, storeIds ?? "all"],
    queryFn: () =>
      companyApi(companyId).get<Dashboard>("/dashboard", {
        from: filter.from,
        to: filter.to,
        storeIds,
      }),
    enabled,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}

/** "Primeiros passos" do Início (só o dono da loja). Recarrega ao voltar para a tela. */
export function useStoreOnboarding(storeId: string, enabled = true) {
  return useQuery({
    queryKey: ["dashboard", "onboarding", storeId],
    queryFn: () => storeApi(storeId).get<Onboarding>("/onboarding"),
    enabled,
    staleTime: 0,
  });
}
