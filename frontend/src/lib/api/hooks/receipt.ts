"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { companyApi } from "@/lib/api/client";
import type { Company, Store } from "@/lib/api/types";
import { loadPrintSettings, printReceipt } from "@/lib/print";
import { receiptStore, type Receipt, type ReceiptStore } from "@/lib/receipt";
import { useStore } from "@/lib/session/context";
import { adminKeys } from "./admin";

/**
 * Dados do topo do cupom (nome, CNPJ, endereço e telefone da loja). Qualquer papel pode ler. `null`
 * enquanto carrega.
 */
export function useReceiptStore(): ReceiptStore | null {
  const { companyId, storeId } = useStore();
  const store = useQuery({
    queryKey: [...adminKeys.stores(companyId), "detail", storeId],
    queryFn: () => companyApi(companyId).get<Store>(`/stores/${storeId}`),
    staleTime: 5 * 60_000,
  });
  const company = useQuery({
    queryKey: adminKeys.company(companyId),
    queryFn: () => companyApi(companyId).get<Company>(""),
    staleTime: 5 * 60_000,
  });
  return store.data && company.data ? receiptStore(store.data, company.data) : null;
}

/**
 * Imprime sozinho, uma vez por venda, quando este computador está configurado para isso. `key` = id
 * da venda; null = não imprime.
 */
export function useAutoPrint(
  key: string | null,
  build: (store: ReceiptStore) => Receipt,
  onPrinted?: () => void,
) {
  const store = useReceiptStore();
  const printed = useRef<string | null>(null);
  useEffect(() => {
    if (!key || !store || printed.current === key) return;
    printed.current = key;
    if (loadPrintSettings().autoPrint) printReceipt(build(store));
    onPrinted?.();
  }, [key, store, build, onPrinted]);
}
