"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, LoadingRows, Money, PageHeader } from "@/components/app/common";
import { SelectField } from "@/components/app/inputs";
import { LinkButton } from "@/components/app/link-button";
import { Pagination } from "@/components/app/pagination";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDebounced } from "@/hooks/use-debounced";
import { useQuotes } from "@/lib/api/hooks/sales";
import type { QuoteDisplayStatus } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { QUOTE_STATUS_LABEL, QUOTE_STATUS_VARIANT, quoteClientName } from "@/lib/quotes";
import { useAccess, useStore } from "@/lib/session/context";

const ALL = "all";
const STATUSES: QuoteDisplayStatus[] = ["OPEN", "EXPIRED", "REJECTED", "CONVERTED"];

/** Lista dos orçamentos da loja, do mais novo para o mais antigo. */
export function QuotesView() {
  const { storeId } = useStore();
  const { readOnly } = useAccess();
  const [status, setStatus] = useState<string>(ALL);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [number, setNumber] = useState("");
  const [page, setPage] = useState(1);
  const debouncedNumber = useDebounced(number);
  const parsedNumber = Number.parseInt(debouncedNumber, 10);

  const quotes = useQuotes(storeId, {
    page,
    limit: 20,
    status: status === ALL ? undefined : (status as QuoteDisplayStatus),
    number: parsedNumber > 0 ? parsedNumber : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });

  function change<T>(setter: (v: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  return (
    <div>
      <PageHeader
        title="Orçamentos"
        description="Preços combinados com o cliente, com validade. Quando ele fechar, o orçamento vira venda sem digitar tudo de novo."
        help="orcamentos"
        actions={
          !readOnly && (
            <LinkButton href={`/loja/${storeId}/orcamentos/novo`}>
              <PlusIcon /> Novo orçamento
            </LinkButton>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <SelectField
          className="w-44"
          aria-label="Situação do orçamento"
          value={status}
          onChange={change(setStatus)}
          options={[
            { value: ALL, label: "Todas as situações" },
            ...STATUSES.map((s) => ({ value: s, label: QUOTE_STATUS_LABEL[s] })),
          ]}
        />
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          Feitos de
          <Input
            type="date"
            className="w-40"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => change(setStartDate)(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          até
          <Input
            type="date"
            className="w-40"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => change(setEndDate)(e.target.value)}
          />
        </label>
        <Input
          className="w-36"
          inputMode="numeric"
          placeholder="Nº do orçamento"
          aria-label="Buscar pelo número do orçamento"
          value={number}
          onChange={(e) => change(setNumber)(e.target.value.replace(/\D/g, ""))}
        />
      </div>

      {quotes.isPending ? (
        <LoadingRows />
      ) : quotes.isError ? (
        <ErrorState error={quotes.error} onRetry={() => void quotes.refetch()} />
      ) : quotes.data.data.length === 0 ? (
        <EmptyState
          title="Nenhum orçamento encontrado"
          description={
            status === ALL && !number && !startDate && !endDate
              ? "Toque em Novo orçamento para montar o primeiro."
              : "Mude os filtros."
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nº</TableHead>
                  <TableHead>Feito em</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Atendente</TableHead>
                  <TableHead>Válido até</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.data.data.map((quote) => (
                  <TableRow key={quote.id}>
                    <TableCell>
                      <Link
                        href={`/loja/${storeId}/orcamentos/${quote.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        nº {quote.number}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(quote.createdAt)}
                    </TableCell>
                    <TableCell>{quoteClientName(quote) ?? "—"}</TableCell>
                    <TableCell>{quote.user?.name ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(quote.validUntil)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={quote.total} />
                    </TableCell>
                    <TableCell>
                      <Badge variant={QUOTE_STATUS_VARIANT[quote.displayStatus]}>
                        {QUOTE_STATUS_LABEL[quote.displayStatus]}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination meta={quotes.data.meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
