"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { storeApi } from "@/lib/api/client";
import { catalogKeys } from "@/lib/api/hooks/catalog";
import type {
  LowStockSettings,
  Paginated,
  StockMovement,
  StockTransfer,
  StockTransferBody,
  StoreRef,
} from "@/lib/api/types";

export const stockKeys = {
  transfers: (storeId: string) => ["store", storeId, "stock-transfers"] as const,
  lowStockSettings: (storeId: string) => ["store", storeId, "low-stock-settings"] as const,
  /** Dentro da chave dos produtos da loja: entrada e ajuste já recarregam as movimentações. */
  movements: (storeId: string) => [...catalogKeys.storeProducts(storeId), "movements"] as const,
};

/** Lojas para onde quem está logado pode transferir a partir desta (gerente ou mais nelas). */
export function useTransferDestinations(storeId: string, enabled = true) {
  return useQuery({
    queryKey: [...stockKeys.transfers(storeId), "destinations"],
    queryFn: () => storeApi(storeId).get<StoreRef[]>("/stock-transfers/destinations"),
    enabled,
    staleTime: 60_000,
  });
}

export function useStockTransfers(storeId: string, page: number, enabled = true) {
  return useQuery({
    queryKey: [...stockKeys.transfers(storeId), "list", page],
    queryFn: () =>
      storeApi(storeId).get<Paginated<StockTransfer>>("/stock-transfers", { page, limit: 20 }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useStockMovements(
  storeId: string,
  params: { storeProductId?: string; page: number },
  enabled = true,
) {
  return useQuery({
    queryKey: [...stockKeys.movements(storeId), params],
    queryFn: () =>
      storeApi(storeId).get<Paginated<StockMovement>>("/stock-movements", {
        storeProductId: params.storeProductId,
        page: params.page,
        limit: 20,
      }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Transfere: muda o estoque (produtos e cascos) das duas lojas, então recarrega as duas. */
export function useCreateStockTransfer(storeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: StockTransferBody) =>
      storeApi(storeId).post<StockTransfer>("/stock-transfers", body),
    onSuccess: (_, body) =>
      client.invalidateQueries({
        predicate: (q) =>
          q.queryKey[0] === "store" &&
          (q.queryKey[1] === storeId || q.queryKey[1] === body.toStoreId),
      }),
  });
}

/** Configurações › Estoque baixo (gerente ou mais). */
export function useLowStockSettings(storeId: string, enabled = true) {
  return useQuery({
    queryKey: stockKeys.lowStockSettings(storeId),
    queryFn: () => storeApi(storeId).get<LowStockSettings>("/low-stock-settings"),
    enabled,
  });
}

/** Muda o mínimo da loja (só dono e gerente geral). Recarrega a lista de estoque baixo e o painel. */
export function useSaveLowStockThreshold(storeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (threshold: number) =>
      storeApi(storeId).put<LowStockSettings>("/low-stock-settings/threshold", { threshold }),
    onSuccess: (data) => {
      client.setQueryData(stockKeys.lowStockSettings(storeId), data);
      void client.invalidateQueries({ queryKey: catalogKeys.storeProducts(storeId) });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

/** Liga ou desliga o e-mail de estoque baixo para quem está logado. */
export function useSaveLowStockEmail(storeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) =>
      storeApi(storeId).put<LowStockSettings>("/low-stock-settings/email", { enabled }),
    onSuccess: (data) => client.setQueryData(stockKeys.lowStockSettings(storeId), data),
  });
}
