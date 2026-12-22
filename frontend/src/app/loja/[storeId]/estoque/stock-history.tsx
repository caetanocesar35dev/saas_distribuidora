"use client";

import { ArrowDownLeftIcon, ArrowUpRightIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, LoadingRows, Money } from "@/components/app/common";
import { Pagination } from "@/components/app/pagination";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useStockMovements, useStockTransfers } from "@/lib/api/hooks/stock";
import type { StockMovement, StoreProduct } from "@/lib/api/types";
import { formatDateTime, formatInt, STOCK_MOVEMENT_LABEL } from "@/lib/format";
import { useStore } from "@/lib/session/context";

/** Quantidade com sinal: +10 entrou, −5 saiu. */
function Signed({ value }: { value: number }) {
  return (
    <span className={value < 0 ? "text-destructive tabular-nums" : "tabular-nums"}>
      {value > 0 ? "+" : value < 0 ? "−" : ""}
      {formatInt(Math.abs(value))}
    </span>
  );
}

/** Transferências enviadas e recebidas por esta loja, com os itens de cada uma. */
export function TransfersTable() {
  const { storeId } = useStore();
  const [page, setPage] = useState(1);
  const list = useStockTransfers(storeId, page);

  if (list.isPending) return <LoadingRows />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  if (list.data.data.length === 0)
    return (
      <EmptyState
        title="Nenhuma transferência ainda"
        description="As transferências feitas desta loja e para ela aparecem aqui."
      />
    );

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {list.data.data.map((t) => {
          const sent = t.fromStore.id === storeId;
          return (
            <li key={t.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {sent ? (
                    <Badge variant="outline">
                      <ArrowUpRightIcon /> Enviada para {t.toStore.name}
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      <ArrowDownLeftIcon /> Recebida de {t.fromStore.name}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(t.createdAt)}
                  {t.author && ` · ${t.author}`}
                </p>
              </div>
              {t.note && <p className="mt-2 text-sm text-muted-foreground">{t.note}</p>}
              <ul className="mt-2 space-y-0.5 text-sm">
                {t.items.map((item) => (
                  <li key={item.storeProductId} className="flex justify-between gap-2">
                    <span className="truncate">{item.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatInt(item.quantity)} un.
                      {item.costPrice !== undefined && (
                        <span className="text-muted-foreground">
                          {" "}
                          · custo <Money value={item.costPrice} />
                        </span>
                      )}
                    </span>
                  </li>
                ))}
                {t.bottles.map((b) => (
                  <li
                    key={`${b.bottleType.id}-${b.empty}`}
                    className="flex justify-between gap-2 text-muted-foreground"
                  >
                    <span className="truncate">
                      Cascos de {b.bottleType.name}{" "}
                      {b.empty ? "(vazios)" : "(junto com os produtos)"}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatInt(b.quantity)}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <Pagination meta={list.data.meta} onPageChange={setPage} />
    </div>
  );
}

function describe(m: StockMovement): string {
  if (m.type === "TRANSFER_OUT" && m.otherStore) return `Para ${m.otherStore.name}`;
  if (m.type === "TRANSFER_IN" && m.otherStore) return `De ${m.otherStore.name}`;
  return m.reason ?? "";
}

/** Entradas, ajustes (com o motivo) e transferências: da loja inteira ou de um produto. */
export function MovementsTable({ storeProductId }: { storeProductId?: string }) {
  const { storeId } = useStore();
  const [page, setPage] = useState(1);
  const list = useStockMovements(storeId, { storeProductId, page });

  if (list.isPending) return <LoadingRows />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  if (list.data.data.length === 0)
    return (
      <EmptyState
        title="Nenhuma movimentação ainda"
        description="Entradas de mercadoria, ajustes de inventário e transferências aparecem aqui. As vendas ficam no Histórico de vendas."
      />
    );

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Quando</TableHead>
              {!storeProductId && <TableHead>Produto</TableHead>}
              <TableHead>Tipo</TableHead>
              <TableHead className="text-right">Quantidade</TableHead>
              <TableHead className="text-right">Ficou</TableHead>
              <TableHead>Motivo / loja</TableHead>
              <TableHead>Quem</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data.data.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap">{formatDateTime(m.createdAt)}</TableCell>
                {!storeProductId && <TableCell>{m.product.name}</TableCell>}
                <TableCell className="whitespace-nowrap">{STOCK_MOVEMENT_LABEL[m.type]}</TableCell>
                <TableCell className="text-right">
                  <Signed value={m.quantity} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatInt(m.stockAfter)}</TableCell>
                <TableCell className="max-w-64 truncate" title={describe(m)}>
                  {describe(m)}
                </TableCell>
                <TableCell className="whitespace-nowrap">{m.author ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination meta={list.data.meta} onPageChange={setPage} />
    </div>
  );
}

export function MovementsDialog({ item, onClose }: { item: StoreProduct; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Movimentações de {item.product.name}</DialogTitle>
          <DialogDescription>
            Entradas, ajustes de inventário (com o motivo) e transferências desta loja. Estoque
            atual: {formatInt(item.stock)}.
          </DialogDescription>
        </DialogHeader>
        <MovementsTable storeProductId={item.id} />
      </DialogContent>
    </Dialog>
  );
}
