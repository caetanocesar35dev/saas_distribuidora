"use client";

import { SaveIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { MoneyInput } from "@/components/app/inputs";
import { PlatformActionButton } from "@/components/app/platform-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePlatformPlans, useSavePlan } from "@/lib/api/hooks/platform";
import type { PlatformPlan } from "@/lib/api/types";
import {
  commissionChanges,
  commissionPlans,
  commissionShare,
  reaisToCents,
} from "@/lib/commissions";
import { usePlatform } from "@/lib/session/platform";

function ShareHint({ cents, base, of }: { cents: number; base: number | null; of: string }) {
  const share = commissionShare(cents, base);
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {share ? `${share} ${of}` : cents === 0 ? "Não paga comissão" : " "}
    </p>
  );
}

/** Uma linha por plano: os dois valores e o botão de salvar, que só acende quando algo mudou. */
function CommissionRow({ plan }: { plan: PlatformPlan }) {
  const { canWrite } = usePlatform();
  const save = useSavePlan();
  const [subscription, setSubscription] = useState<number | undefined>(
    plan.subscriptionCommissionInCents / 100,
  );
  const [purchase, setPurchase] = useState<number | undefined>(plan.purchaseCommissionInCents / 100);
  const subscriptionCents = reaisToCents(subscription);
  const purchaseCents = reaisToCents(purchase);
  const changes = commissionChanges(plan, subscriptionCents, purchaseCents);

  return (
    <TableRow>
      <TableCell className="font-medium">{plan.name}</TableCell>
      <TableCell className="text-right">
        <Money value={plan.priceInCents / 100} />
      </TableCell>
      <TableCell className="text-right">
        {plan.purchasePriceInCents ? (
          <Money value={plan.purchasePriceInCents / 100} />
        ) : (
          <span className="text-muted-foreground">Não vendido</span>
        )}
      </TableCell>
      <TableCell className="min-w-36">
        <MoneyInput
          id={`sub-${plan.id}`}
          value={subscription}
          onChange={setSubscription}
          disabled={!canWrite}
          aria-label={`Comissão quando assina o ${plan.name}`}
        />
        <ShareHint cents={subscriptionCents} base={plan.priceInCents} of="da mensalidade" />
      </TableCell>
      <TableCell className="min-w-36">
        <MoneyInput
          id={`pur-${plan.id}`}
          value={purchase}
          onChange={setPurchase}
          disabled={!canWrite}
          aria-label={`Comissão quando compra o ${plan.name}`}
        />
        <ShareHint cents={purchaseCents} base={plan.purchasePriceInCents} of="da compra" />
      </TableCell>
      <TableCell className="align-top">
        <PlatformActionButton
          size="sm"
          disabled={!changes || save.isPending}
          onClick={() =>
            changes &&
            save.mutate(
              { id: plan.id, body: changes },
              { onSuccess: () => toast.success(`Comissões do ${plan.name} salvas.`) },
            )
          }
        >
          <SaveIcon /> {save.isPending ? "Salvando..." : "Salvar"}
        </PlatformActionButton>
      </TableCell>
    </TableRow>
  );
}

export function CommissionsView() {
  const plans = usePlatformPlans();

  return (
    <div>
      <PageHeader
        title="Comissões"
        description="Quanto você paga ao representante por indicação: um valor fixo por plano, igual para todos os representantes."
        help="plataforma-comissoes"
      />
      <div className="mb-4 space-y-1 rounded-xl border bg-muted/40 p-4 text-sm">
        <p>
          O representante ganha <strong>uma comissão só por indicação</strong>, quando o indicado paga
          pela primeira vez: se ele <strong>assinar</strong>, vale a comissão de assinatura do plano
          que assinou; se ele <strong>comprar o sistema</strong>, a comissão de compra do plano
          comprado. Subir de plano depois não paga outra.
        </p>
        <p className="text-muted-foreground">
          Mudar um valor só vale para as indicações confirmadas depois; as já confirmadas guardam o
          valor da época. R$ 0 = o plano não paga comissão. O pagamento por Pix se marca em{" "}
          <Link href="/plataforma/indicacoes" className="text-primary hover:underline">
            Indicações
          </Link>
          .
        </p>
      </div>
      <QueryBoundary query={plans}>
        {(list) => {
          const rows = commissionPlans(list);
          return rows.length === 0 ? (
            <EmptyState
              title="Nenhum plano pago"
              description="Crie os planos em Planos: o plano gratuito, do teste, não paga comissão."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plano</TableHead>
                    <TableHead className="text-right">Mensalidade</TableHead>
                    <TableHead className="text-right">Preço para comprar</TableHead>
                    <TableHead>Comissão quando assina</TableHead>
                    <TableHead>Comissão quando compra</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((plan) => (
                    <CommissionRow
                      // remonta com os valores salvos quando o plano muda em outra tela
                      key={`${plan.id}:${plan.subscriptionCommissionInCents}:${plan.purchaseCommissionInCents}`}
                      plan={plan}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
