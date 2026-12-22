"use client";

import { ArrowLeftIcon, BanIcon, PencilIcon, RotateCcwIcon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Money, PageHeader, QueryBoundary, StatCard } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { HistoryButton } from "@/components/app/history-dialog";
import { ReceiptButton } from "@/components/app/receipt-actions";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useQuote, useRejectQuote, useReopenQuote } from "@/lib/api/hooks/sales";
import type { Quote } from "@/lib/api/types";
import {
  formatDate,
  formatDateTime,
  formatInt,
  formatItemQuantity,
  formatMoney,
  formatPhone,
  packLabel,
  SALE_STATUS_LABEL,
  todayString,
} from "@/lib/format";
import {
  DEFAULT_QUOTE_DAYS,
  dayFromToday,
  QUOTE_STATUS_LABEL,
  QUOTE_STATUS_VARIANT,
  quoteClientName,
  quoteClientPhone,
  quoteDayError,
  quotePriceChanges,
} from "@/lib/quotes";
import { quoteReceipt, type ReceiptStore } from "@/lib/receipt";
import { useStore } from "@/lib/session/context";

function QuoteBody({ quote }: { quote: Quote }) {
  const { storeId } = useStore();
  const changes = quote.expired && quote.status === "OPEN" ? quotePriceChanges(quote) : [];
  const client = quoteClientName(quote);
  const phone = quote.customer ? quote.customer.phone : quote.contactPhone;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total" value={<Money value={quote.total} />} />
        <StatCard
          label="Válido até"
          value={formatDate(quote.validUntil)}
          hint={
            quote.expired && quote.status === "OPEN"
              ? "Venceu: a venda sai com os preços de hoje."
              : undefined
          }
        />
        <StatCard label="Feito em" value={formatDateTime(quote.createdAt)} />
        <StatCard label="Atendente" value={quote.user?.name ?? "—"} />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Situação:</span>
        <Badge variant={QUOTE_STATUS_VARIANT[quote.displayStatus]}>
          {QUOTE_STATUS_LABEL[quote.displayStatus]}
        </Badge>
        <span className="text-muted-foreground">
          · Cliente:{" "}
          {quote.customer ? (
            <Link
              href={`/loja/${storeId}/clientes/${quote.customer.id}`}
              className="text-primary hover:underline"
            >
              {quote.customer.name}
            </Link>
          ) : (
            (client ?? "não informado")
          )}
          {phone && ` · ${formatPhone(phone)}`}
        </span>
      </div>

      {quote.status === "REJECTED" && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Recusado em {quote.rejectedAt ? formatDateTime(quote.rejectedAt) : "—"}
          {quote.rejectReason && `: ${quote.rejectReason}`}
        </p>
      )}
      {changes.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          Os preços mudaram desde o orçamento:{" "}
          {changes
            .map((c) => `${c.name} (de ${formatMoney(c.promised)} para ${formatMoney(c.current)})`)
            .join(", ")}
          . Reabra com nova validade para manter os preços do orçamento, ou a venda sai com os de
          hoje.
        </p>
      )}
      {quote.note && (
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <span className="font-medium">Observação:</span> {quote.note}
        </p>
      )}

      <section>
        <h2 className="mb-2 font-medium">Produtos</h2>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Qtd.</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quote.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <p className="font-medium">{item.storeProduct.product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.storeProduct.product.code}
                      {(!item.storeProduct.isActive || item.storeProduct.deletedAt) &&
                        " · não está mais à venda"}
                    </p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatInt(item.quantity)}
                    {item.packs > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {formatItemQuantity(
                          item.quantity,
                          item.packs,
                          item.packSize,
                          item.storeProduct.product.packName,
                        )}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={item.price} />
                    {item.packs > 0 && item.packPrice !== null && (
                      <p className="text-xs text-muted-foreground">
                        {packLabel(item.storeProduct.product.packName)}{" "}
                        <Money value={item.packPrice} />
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={item.total} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              {quote.discount > 0 && (
                <>
                  <TableRow>
                    <TableCell colSpan={3} className="text-right text-muted-foreground">
                      Produtos
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={quote.subtotal} />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell colSpan={3} className="text-right text-muted-foreground">
                      Desconto
                    </TableCell>
                    <TableCell className="text-right">
                      - <Money value={quote.discount} />
                    </TableCell>
                  </TableRow>
                </>
              )}
              <TableRow>
                <TableCell colSpan={3} className="text-right font-medium">
                  Total
                </TableCell>
                <TableCell className="text-right font-semibold">
                  <Money value={quote.total} />
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </section>

      {quote.sales.length > 0 && (
        <section>
          <h2 className="mb-2 font-medium">Vendas deste orçamento</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {quote.sales.map((sale) => (
              <li key={sale.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
                <Link
                  href={`/loja/${storeId}/vendas/${sale.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  Venda #{sale.id.slice(0, 8)}
                </Link>
                <span className="text-muted-foreground">{formatDateTime(sale.createdAt)}</span>
                {sale.status === "CANCELED" && (
                  <Badge variant="destructive">{SALE_STATUS_LABEL.CANCELED}</Badge>
                )}
                <Money value={sale.total} className="ml-auto" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function QuoteDetailView({ quoteId }: { quoteId: string }) {
  const router = useRouter();
  const { storeId } = useStore();
  const quote = useQuote(storeId, quoteId);
  const reject = useRejectQuote(storeId);
  const reopen = useReopenQuote(storeId);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reopening, setReopening] = useState(false);
  const [reopenDay, setReopenDay] = useState(dayFromToday(DEFAULT_QUOTE_DAYS));
  const reopenError = quoteDayError(reopenDay);

  const data = quote.data;
  const open = data?.status === "OPEN";
  const canReopen = data && (data.status === "REJECTED" || (open && data.expired));
  const build = (store: ReceiptStore) => quoteReceipt(data as Quote, store);

  return (
    <div>
      <Link
        href={`/loja/${storeId}/orcamentos`}
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeftIcon className="size-4" /> Orçamentos
      </Link>
      <PageHeader
        title={data ? `Orçamento nº ${data.number}` : "Orçamento"}
        help="orcamentos"
        actions={
          data && (
            <>
              {open && (
                <ActionButton
                  onClick={() => router.push(`/loja/${storeId}/pdv?orcamento=${quoteId}`)}
                >
                  <ShoppingCartIcon /> Transformar em venda
                </ActionButton>
              )}
              <ReceiptButton
                build={build}
                phone={quoteClientPhone(data)}
                label="Imprimir ou enviar"
                title="Orçamento"
              />
              {open && (
                <ActionButton
                  variant="outline"
                  onClick={() => router.push(`/loja/${storeId}/orcamentos/${quoteId}/editar`)}
                >
                  <PencilIcon /> Alterar
                </ActionButton>
              )}
              {canReopen && (
                <ActionButton
                  variant="outline"
                  onClick={() => {
                    setReopenDay(dayFromToday(DEFAULT_QUOTE_DAYS));
                    setReopening(true);
                  }}
                >
                  <RotateCcwIcon /> Reabrir
                </ActionButton>
              )}
              {open && (
                <ActionButton
                  variant="outline"
                  onClick={() => {
                    setReason("");
                    setRejecting(true);
                  }}
                >
                  <BanIcon /> Recusado
                </ActionButton>
              )}
              <HistoryButton
                target={{ scope: "store", scopeId: storeId, entity: "quotes", id: quoteId }}
                title="Histórico de alterações deste orçamento"
              />
            </>
          )
        }
      />
      <QueryBoundary query={quote}>{(q) => <QuoteBody quote={q} />}</QueryBoundary>

      <ConfirmDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title="Marcar como recusado?"
        description="Use quando o cliente não quis. Dá para reabrir depois, se ele mudar de ideia."
        confirmLabel="Marcar como recusado"
        destructive
        pending={reject.isPending}
        onConfirm={() =>
          reject.mutate(
            { id: quoteId, reason: reason.trim() },
            {
              onSuccess: () => {
                toast.success("Orçamento marcado como recusado.");
                setRejecting(false);
              },
            },
          )
        }
      >
        <FormField label="Motivo (opcional)" htmlFor="quote-reject-reason">
          <Input
            id="quote-reject-reason"
            maxLength={300}
            placeholder="Ex.: achou mais barato"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
      </ConfirmDialog>

      <ConfirmDialog
        open={reopening}
        onOpenChange={setReopening}
        title="Reabrir o orçamento?"
        description="Ele volta a Aberto com a nova validade e os mesmos preços. Para usar os preços de hoje, reabra e depois altere."
        confirmLabel="Reabrir"
        pending={reopen.isPending}
        confirmDisabled={!!reopenError}
        onConfirm={() =>
          reopen.mutate(
            { id: quoteId, validUntil: reopenDay },
            {
              onSuccess: () => {
                toast.success("Orçamento reaberto.");
                setReopening(false);
              },
            },
          )
        }
      >
        <FormField label="Válido até" htmlFor="quote-reopen-day" error={reopenError ?? undefined}>
          <Input
            id="quote-reopen-day"
            type="date"
            min={todayString()}
            value={reopenDay}
            aria-invalid={!!reopenError}
            onChange={(e) => setReopenDay(e.target.value)}
          />
        </FormField>
      </ConfirmDialog>
    </div>
  );
}
