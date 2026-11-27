"use client";

import { PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { IntInput, MoneyInput } from "@/components/app/inputs";
import { PlatformActionButton } from "@/components/app/platform-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useDeletedPlans,
  useDeletePlan,
  usePlatformPlans,
  useRestorePlan,
  useSavePlan,
} from "@/lib/api/hooks/platform";
import type { PlatformPlan } from "@/lib/api/types";
import { formatDateTime, formatInt } from "@/lib/format";

const limit = (value: number | null) => (value === null ? "Ilimitado" : formatInt(value));

function PlanDialog({ plan, onClose }: { plan: PlatformPlan | null; onClose: () => void }) {
  const save = useSavePlan();
  const [name, setName] = useState(plan?.name ?? "");
  const [price, setPrice] = useState<number | undefined>(plan ? plan.priceInCents / 100 : 0);
  const [stores, setStores] = useState<number | undefined>(plan?.maxStores ?? undefined);
  const [employees, setEmployees] = useState<number | undefined>(plan?.maxEmployees ?? undefined);
  const [purchase, setPurchase] = useState<number | undefined>(
    plan?.purchasePriceInCents ? plan.purchasePriceInCents / 100 : undefined,
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plan ? "Editar plano" : "Novo plano"}</DialogTitle>
          <DialogDescription>
            Limites vazios significam ilimitado. A mudança vale para quem já usa o plano.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (price === undefined) return;
            save.mutate(
              {
                id: plan?.id,
                body: {
                  name: name.trim(),
                  priceInCents: Math.round(price * 100),
                  maxStores: stores ?? null,
                  maxEmployees: employees ?? null,
                  purchasePriceInCents: purchase ? Math.round(purchase * 100) : null,
                },
              },
              {
                onSuccess: () => {
                  toast.success(plan ? "Plano atualizado." : "Plano criado.");
                  onClose();
                },
              },
            );
          }}
        >
          <FormField label="Nome do plano" htmlFor="plan-name">
            <Input
              id="plan-name"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </FormField>
          <FormField label="Preço por mês" htmlFor="plan-price" hint="Zero = grátis.">
            <MoneyInput id="plan-price" value={price} onChange={setPrice} />
          </FormField>
          <FormField
            label="Preço para comprar (opcional)"
            htmlFor="plan-purchase"
            hint="Pagamento único, para sempre, sem mensalidade. Vazio = o plano não é vendido assim. Quem já comprou paga a diferença para subir."
          >
            <MoneyInput id="plan-purchase" value={purchase} onChange={setPurchase} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Máx. de lojas" htmlFor="plan-stores">
              <IntInput
                id="plan-stores"
                min={1}
                value={stores}
                onChange={setStores}
                placeholder="Ilimitado"
              />
            </FormField>
            <FormField
              label="Máx. de funcionários"
              htmlFor="plan-employees"
              hint="O responsável pela assinatura não conta."
            >
              <IntInput
                id="plan-employees"
                min={1}
                value={employees}
                onChange={setEmployees}
                placeholder="Ilimitado"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={name.trim() === "" || price === undefined || save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Planos excluídos, para ver os limites que tinham e reativar (só SUPERADMIN reativa). */
function DeletedPlans() {
  const [open, setOpen] = useState(false);
  const deleted = useDeletedPlans(open);
  const restore = useRestorePlan();

  return (
    <section className="mt-6 space-y-3">
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={open} onCheckedChange={setOpen} />
        Mostrar os planos excluídos
      </label>
      {open && (
        <QueryBoundary query={deleted}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState title="Nenhum plano excluído" />
            ) : (
              <div className="overflow-x-auto rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plano</TableHead>
                      <TableHead className="text-right">Preço/mês</TableHead>
                      <TableHead className="text-right">Lojas</TableHead>
                      <TableHead className="text-right">Funcionários</TableHead>
                      <TableHead>Excluído em</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.map((plan) => (
                      <TableRow key={plan.id}>
                        <TableCell className="font-medium">{plan.name}</TableCell>
                        <TableCell className="text-right">
                          <Money value={plan.priceInCents / 100} />
                        </TableCell>
                        <TableCell className="text-right">{limit(plan.maxStores)}</TableCell>
                        <TableCell className="text-right">
                          {limit(plan.maxEmployees)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {plan.deletedAt ? formatDateTime(plan.deletedAt) : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <PlatformActionButton
                              variant="outline"
                              size="sm"
                              disabled={restore.isPending}
                              onClick={() =>
                                restore.mutate(plan.id, {
                                  onSuccess: (restored) =>
                                    toast.success(`O plano ${restored.name} voltou a valer.`),
                                })
                              }
                            >
                              <RotateCcwIcon /> Reativar
                            </PlatformActionButton>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          }
        </QueryBoundary>
      )}
    </section>
  );
}

export function PlansView() {
  const plans = usePlatformPlans();
  const remove = useDeletePlan();
  const [dialog, setDialog] = useState<{ plan: PlatformPlan | null } | null>(null);
  const [deleting, setDeleting] = useState<PlatformPlan | null>(null);

  return (
    <div>
      <PageHeader
        title="Planos"
        description="Os planos que aparecem no cadastro, com seus limites."
        help="plataforma-planos"
        actions={
          <PlatformActionButton onClick={() => setDialog({ plan: null })}>
            <PlusIcon /> Novo plano
          </PlatformActionButton>
        }
      />
      <QueryBoundary query={plans}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState title="Nenhum plano cadastrado" />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plano</TableHead>
                    <TableHead className="text-right">Preço/mês</TableHead>
                    <TableHead className="text-right">Lojas</TableHead>
                    <TableHead className="text-right">Funcionários</TableHead>
                    <TableHead className="text-right">Para comprar</TableHead>
                    <TableHead className="text-right">Em uso por</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((plan) => (
                    <TableRow key={plan.id}>
                      <TableCell className="font-medium">{plan.name}</TableCell>
                      <TableCell className="text-right">
                        <Money value={plan.priceInCents / 100} />
                      </TableCell>
                      <TableCell className="text-right">{limit(plan.maxStores)}</TableCell>
                      <TableCell className="text-right">{limit(plan.maxEmployees)}</TableCell>
                      <TableCell className="text-right">
                        {plan.purchasePriceInCents ? (
                          <Money value={plan.purchasePriceInCents / 100} />
                        ) : (
                          "Não vendido"
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {plan.organizations ?? 0}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <PlatformActionButton
                            variant="outline"
                            size="sm"
                            onClick={() => setDialog({ plan })}
                          >
                            <PencilIcon /> Editar
                          </PlatformActionButton>
                          <PlatformActionButton
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Excluir ${plan.name}`}
                            onClick={() => setDeleting(plan)}
                          >
                            <Trash2Icon />
                          </PlatformActionButton>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        }
      </QueryBoundary>
      <DeletedPlans />

      {dialog && (
        <PlanDialog key={dialog.plan?.id ?? "new"} plan={dialog.plan} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Excluir o plano ${deleting?.name ?? ""}?`}
        description="Só é possível excluir um plano que nenhuma organização usa. Ele fica guardado e pode ser reativado em Mostrar os planos excluídos."
        confirmLabel="Excluir plano"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success("Plano excluído.");
              setDeleting(null);
            },
          })
        }
      />
    </div>
  );
}
