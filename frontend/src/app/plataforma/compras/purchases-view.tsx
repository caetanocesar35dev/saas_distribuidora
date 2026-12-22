"use client";

import { BanIcon, CheckIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, ErrorState, LoadingRows, PageHeader } from "@/components/app/common";
import { SelectField } from "@/components/app/inputs";
import { Pagination } from "@/components/app/pagination";
import { PlatformActionButton } from "@/components/app/platform-button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useCancelPlatformPurchase,
  useConfirmPurchase,
  usePlatformPurchases,
} from "@/lib/api/hooks/purchases";
import type { PlanPurchaseStatus, PlatformPurchase } from "@/lib/api/types";
import { formatCents, formatDate } from "@/lib/format";
import { purchaseTermsLabel } from "@/lib/purchase";

const ALL = "all";

export const PURCHASE_STATUS_LABEL: Record<PlanPurchaseStatus, string> = {
  PENDING: "Esperando pagamento",
  PAID: "Pago",
  CANCELED: "Cancelado",
};

function StatusBadge({ status }: { status: PlanPurchaseStatus }) {
  const variant = status === "PAID" ? "default" : status === "PENDING" ? "secondary" : "outline";
  return <Badge variant={variant}>{PURCHASE_STATUS_LABEL[status]}</Badge>;
}

/**
 * Pedidos de compra do plano (pagamento único, para sempre; decidido pelo usuário, 2026-11-27). O dono
 * pede em Assinatura e paga pelo WhatsApp; aqui o administrador confirma o pagamento (a organização
 * vira isenta vitalícia com o plano) ou cancela.
 */
export function PurchasesView() {
  const [status, setStatus] = useState<string>("PENDING");
  const [page, setPage] = useState(1);
  const list = usePlatformPurchases({
    page,
    limit: 20,
    status: status === ALL ? undefined : (status as PlanPurchaseStatus),
  });
  const confirm = useConfirmPurchase();
  const cancel = useCancelPlatformPurchase();
  const [confirming, setConfirming] = useState<PlatformPurchase | null>(null);
  const [canceling, setCanceling] = useState<PlatformPurchase | null>(null);

  return (
    <div>
      <PageHeader
        title="Compras"
        description="Pedidos para comprar o plano de uma vez, sem mensalidade."
        help="plataforma-compras"
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <SelectField
          className="w-56"
          aria-label="Situação do pedido"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: ALL, label: "Todos os pedidos" },
            ...(Object.entries(PURCHASE_STATUS_LABEL) as [PlanPurchaseStatus, string][]).map(
              ([value, label]) => ({ value, label }),
            ),
          ]}
        />
      </div>

      {list.isPending ? (
        <LoadingRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState title="Nenhum pedido encontrado" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organização</TableHead>
                  <TableHead>Pedido</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link
                        href={`/plataforma/organizacoes/${p.organization.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {p.organization.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {p.requestedBy.name} · {p.requestedBy.email}
                      </p>
                    </TableCell>
                    <TableCell>
                      {p.fromPlan ? `De ${p.fromPlan.name} para ${p.plan.name}` : `Plano ${p.plan.name}`}
                      <p className="text-xs text-muted-foreground">
                        {p.fromPlan ? "Diferença para subir" : "Primeira compra"} · pedido{" "}
                        {formatDate(p.createdAt)}
                      </p>
                      <p className="text-xs text-muted-foreground">{purchaseTermsLabel(p)}</p>
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCents(p.amountInCents)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                      <p className="mt-1 text-xs whitespace-nowrap text-muted-foreground">
                        {p.paidAt
                          ? `Pago ${formatDate(p.paidAt)}`
                          : p.canceledAt
                            ? `Cancelado ${formatDate(p.canceledAt)}`
                            : ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      {p.status === "PENDING" && (
                        <div className="flex justify-end gap-1">
                          <PlatformActionButton
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirming(p)}
                          >
                            <CheckIcon /> Pagamento recebido
                          </PlatformActionButton>
                          <PlatformActionButton
                            variant="ghost"
                            size="sm"
                            onClick={() => setCanceling(p)}
                          >
                            <BanIcon /> Cancelar
                          </PlatformActionButton>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination meta={list.data.meta} onPageChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="Confirmar o pagamento?"
        description={
          confirming
            ? `Confirme que ${confirming.organization.name} pagou ${formatCents(confirming.amountInCents)}. A organização passa a ter o plano ${confirming.plan.name} para sempre, sem mensalidade (situação Isenta, vitalícia).`
            : undefined
        }
        confirmLabel="Pagamento recebido"
        pending={confirm.isPending}
        onConfirm={() =>
          confirming &&
          confirm.mutate(confirming.id, {
            onSuccess: () => {
              toast.success("Pagamento confirmado. O plano já vale para a organização.");
              setConfirming(null);
            },
          })
        }
      />
      <ConfirmDialog
        open={canceling !== null}
        onOpenChange={(open) => !open && setCanceling(null)}
        title="Cancelar o pedido?"
        description="O pedido sai da lista de pendentes. A organização pode fazer outro em Assinatura."
        confirmLabel="Cancelar pedido"
        destructive
        pending={cancel.isPending}
        onConfirm={() =>
          canceling &&
          cancel.mutate(canceling.id, {
            onSuccess: () => {
              toast.success("Pedido cancelado.");
              setCanceling(null);
            },
          })
        }
      />
    </div>
  );
}
