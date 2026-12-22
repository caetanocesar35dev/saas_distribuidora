"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { companyApi, storeApi } from "@/lib/api/client";
import type {
  CloseCommandTabBody,
  CommandItem,
  CommandTab,
  CreateLateSaleBody,
  CreateSaleBody,
  MessageResponse,
  Paginated,
  Quote,
  QuotesQuery,
  Sale,
  SaleChannel,
  SalesPage,
  SalesQuery,
  SaveQuoteBody,
  TabStatus,
} from "@/lib/api/types";
import { bottleKeys } from "./bottles";
import { cashKeys } from "./cash";
import { catalogKeys } from "./catalog";

export const salesKeys = {
  all: (storeId: string) => ["store", storeId, "sales"] as const,
  tabs: (storeId: string) => ["store", storeId, "command-tabs"] as const,
  quotes: (storeId: string) => ["store", storeId, "quotes"] as const,
};

/** Uma venda mexe em estoque, caixa, fiado, vasilhames e painéis: recarrega tudo isso. */
function useRefreshAfterSale(storeId: string) {
  const client = useQueryClient();
  /**
   * `skipTabDetail`: ao cancelar a comanda, o detalhe dela deixa de existir. Recarregá-lo daria
   * 404, a tela viraria "não encontrada" e o redirecionamento da própria tela nunca aconteceria.
   */
  return async (options: { skipTabDetail?: boolean } = {}) => {
    await Promise.all([
      client.invalidateQueries({ queryKey: salesKeys.all(storeId) }),
      // Venda que veio de orçamento (ou cancelada) muda a situação dele.
      client.invalidateQueries({ queryKey: salesKeys.quotes(storeId) }),
      client.invalidateQueries({
        queryKey: salesKeys.tabs(storeId),
        predicate: (query) => !(options.skipTabDetail && query.queryKey[3] === "detail"),
      }),
      client.invalidateQueries({ queryKey: catalogKeys.storeProducts(storeId) }),
      client.invalidateQueries({ queryKey: cashKeys.all(storeId) }),
      client.invalidateQueries({ queryKey: bottleKeys.all(storeId) }),
      client.invalidateQueries({ queryKey: ["dashboard"] }),
      client.invalidateQueries({ queryKey: ["customers"] }),
    ]);
  };
}

// ---- Vendas ----------------------------------------------------------------------------------

export function useCreateSale(storeId: string) {
  const refresh = useRefreshAfterSale(storeId);
  return useMutation({
    mutationFn: (body: CreateSaleBody) => storeApi(storeId).post<Sale>("/sales", body),
    // Falha (ex.: estoque insuficiente) é tratada na tela do PDV, que mantém o carrinho.
    meta: { silent: true },
    onSettled: () => refresh(),
  });
}

/** Venda antiga lançada depois (só gerente e dono). */
export function useCreateLateSale(storeId: string) {
  const refresh = useRefreshAfterSale(storeId);
  return useMutation({
    mutationFn: (body: CreateLateSaleBody) => storeApi(storeId).post<Sale>("/sales/late", body),
    meta: { silent: true },
    onSettled: () => refresh(),
  });
}

export function useSales(storeId: string, query: SalesQuery) {
  return useQuery({
    queryKey: [...salesKeys.all(storeId), "list", query],
    queryFn: () => storeApi(storeId).get<SalesPage>("/sales", { ...query }),
    placeholderData: keepPreviousData,
  });
}

export function useSale(storeId: string, id: string) {
  return useQuery({
    queryKey: [...salesKeys.all(storeId), "detail", id],
    queryFn: () => storeApi(storeId).get<Sale>(`/sales/${id}`),
  });
}

/** Cancelar devolve estoque, estorna caixa ou fiado e desfaz os vasilhames. Exige caixa aberto. */
export function useCancelSale(storeId: string) {
  const refresh = useRefreshAfterSale(storeId);
  return useMutation({
    mutationFn: (id: string) => storeApi(storeId).post<Sale>(`/sales/${id}/cancel`),
    onSuccess: () => refresh(),
  });
}

// ---- Orçamentos ------------------------------------------------------------------------------

export function useQuotes(storeId: string, query: QuotesQuery) {
  return useQuery({
    queryKey: [...salesKeys.quotes(storeId), "list", query],
    queryFn: () => storeApi(storeId).get<Paginated<Quote>>("/quotes", { ...query }),
    placeholderData: keepPreviousData,
  });
}

export function useQuote(storeId: string, id: string | null) {
  return useQuery({
    queryKey: [...salesKeys.quotes(storeId), "detail", id],
    queryFn: () => storeApi(storeId).get<Quote>(`/quotes/${id}`),
    enabled: !!id,
  });
}

function useQuoteMutation<T>(storeId: string, fn: (vars: T) => Promise<Quote>, silent = false) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    ...(silent ? { meta: { silent: true } } : {}),
    onSuccess: (quote) => {
      client.setQueryData([...salesKeys.quotes(storeId), "detail", quote.id], quote);
      return client.invalidateQueries({ queryKey: salesKeys.quotes(storeId) });
    },
  });
}

/** Falha (produto pausado, desconto alto...) aparece na própria tela, que mantém o carrinho. */
export function useCreateQuote(storeId: string) {
  return useQuoteMutation(
    storeId,
    (body: SaveQuoteBody) => storeApi(storeId).post<Quote>("/quotes", body),
    true,
  );
}

export function useUpdateQuote(storeId: string) {
  return useQuoteMutation(
    storeId,
    ({ id, body }: { id: string; body: SaveQuoteBody }) =>
      storeApi(storeId).put<Quote>(`/quotes/${id}`, body),
    true,
  );
}

export function useRejectQuote(storeId: string) {
  return useQuoteMutation(storeId, ({ id, reason }: { id: string; reason?: string }) =>
    storeApi(storeId).post<Quote>(`/quotes/${id}/reject`, { reason: reason || undefined }),
  );
}

export function useReopenQuote(storeId: string) {
  return useQuoteMutation(storeId, ({ id, validUntil }: { id: string; validUntil?: string }) =>
    storeApi(storeId).post<Quote>(`/quotes/${id}/reopen`, { validUntil }),
  );
}

// ---- Origens da venda (balcão, iFood...) ----------------------------------------------------

export const saleChannelKeys = {
  all: (companyId: string) => ["company", companyId, "sale-channels"] as const,
};

/** Origens da empresa; a padrão vem primeiro. `deleted` lista só as excluídas. */
export function useSaleChannels(companyId: string, deleted = false) {
  return useQuery({
    queryKey: [...saleChannelKeys.all(companyId), { deleted }],
    queryFn: () =>
      companyApi(companyId).get<SaleChannel[]>("/sale-channels", {
        deleted: deleted || undefined,
      }),
    staleTime: 60_000,
  });
}

/** Renomear muda o nome nas vendas, no filtro e no painel: recarrega tudo isso. */
function useInvalidateChannels(companyId: string) {
  const client = useQueryClient();
  return async () => {
    await client.invalidateQueries({ queryKey: saleChannelKeys.all(companyId) });
    await client.invalidateQueries({ queryKey: ["store"] });
    await client.invalidateQueries({ queryKey: ["dashboard"] });
  };
}

export function useSaveSaleChannel(companyId: string) {
  const invalidate = useInvalidateChannels(companyId);
  return useMutation({
    mutationFn: ({ id, name }: { id?: string; name: string }) =>
      id
        ? companyApi(companyId).patch<SaleChannel>(`/sale-channels/${id}`, { name })
        : companyApi(companyId).post<SaleChannel>("/sale-channels", { name }),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

export function useSetDefaultSaleChannel(companyId: string) {
  const invalidate = useInvalidateChannels(companyId);
  return useMutation({
    mutationFn: (id: string) =>
      companyApi(companyId).post<SaleChannel>(`/sale-channels/${id}/default`),
    onSuccess: invalidate,
  });
}

export function useDeleteSaleChannel(companyId: string) {
  const invalidate = useInvalidateChannels(companyId);
  return useMutation({
    mutationFn: (id: string) =>
      companyApi(companyId).delete<MessageResponse>(`/sale-channels/${id}`),
    onSuccess: invalidate,
  });
}

export function useRestoreSaleChannel(companyId: string) {
  const invalidate = useInvalidateChannels(companyId);
  return useMutation({
    mutationFn: (id: string) =>
      companyApi(companyId).post<SaleChannel>(`/sale-channels/${id}/restore`),
    onSuccess: invalidate,
  });
}

// ---- Comandas --------------------------------------------------------------------------------

export function useCommandTabs(storeId: string, status: TabStatus = "OPEN") {
  return useQuery({
    queryKey: [...salesKeys.tabs(storeId), "list", status],
    queryFn: () => storeApi(storeId).get<CommandTab[]>("/command-tabs", { status }),
    refetchInterval: 30_000,
  });
}

export function useCommandTab(storeId: string, id: string) {
  return useQuery({
    queryKey: [...salesKeys.tabs(storeId), "detail", id],
    queryFn: () => storeApi(storeId).get<CommandTab>(`/command-tabs/${id}`),
  });
}

export function useCreateCommandTab(storeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; customerId?: string }) =>
      storeApi(storeId).post<CommandTab>("/command-tabs", body),
    onSuccess: () => client.invalidateQueries({ queryKey: salesKeys.tabs(storeId) }),
  });
}

/** O estoque baixa ao adicionar o item (o produto sai da loja) e o preço fica fixo naquele momento. */
export function useAddTabItem(storeId: string, tabId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { storeProductId: string; quantity: number; packs?: number }) =>
      storeApi(storeId).post<CommandItem>(`/command-tabs/${tabId}/items`, body),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: salesKeys.tabs(storeId) });
      await client.invalidateQueries({ queryKey: catalogKeys.storeProducts(storeId) });
    },
  });
}

/** Contador do item da comanda: `quantity` são as unidades avulsas e `packs` as embalagens. */
export function useUpdateTabItem(storeId: string, tabId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...body }: { itemId: string; quantity: number; packs: number }) =>
      storeApi(storeId).patch<CommandItem>(`/command-tabs/${tabId}/items/${itemId}`, body),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: salesKeys.tabs(storeId) });
      await client.invalidateQueries({ queryKey: catalogKeys.storeProducts(storeId) });
    },
  });
}

export function useRemoveTabItem(storeId: string, tabId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      storeApi(storeId).delete<MessageResponse>(`/command-tabs/${tabId}/items/${itemId}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: salesKeys.tabs(storeId) });
      await client.invalidateQueries({ queryKey: catalogKeys.storeProducts(storeId) });
    },
  });
}

export function useCloseCommandTab(storeId: string, tabId: string) {
  const refresh = useRefreshAfterSale(storeId);
  return useMutation({
    mutationFn: (body: CloseCommandTabBody) =>
      storeApi(storeId).post<Sale>(`/command-tabs/${tabId}/close`, body),
    meta: { silent: true },
    onSettled: () => refresh(),
  });
}

export function useCancelCommandTab(storeId: string, tabId: string) {
  const refresh = useRefreshAfterSale(storeId);
  return useMutation({
    mutationFn: () => storeApi(storeId).post<MessageResponse>(`/command-tabs/${tabId}/cancel`),
    onSuccess: () => refresh({ skipTabDetail: true }),
  });
}
