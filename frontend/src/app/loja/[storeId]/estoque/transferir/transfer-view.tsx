"use client";

import { ArrowLeftIcon, ArrowRightLeftIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, ErrorState, LoadingRows, PageHeader } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { SelectField } from "@/components/app/inputs";
import { LinkButton } from "@/components/app/link-button";
import { ProductSearch } from "@/components/app/pos/product-search";
import { Stepper } from "@/components/app/pos/stepper";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useBottleStock } from "@/lib/api/hooks/bottles";
import { useCreateStockTransfer, useTransferDestinations } from "@/lib/api/hooks/stock";
import { formatInt, packLabel } from "@/lib/format";
import { useStore } from "@/lib/session/context";
import {
  addToTransfer,
  type EmptyBottleLine,
  fullBottlesOf,
  lineUnits,
  toTransferBody,
  transferProblems,
  transferSummary,
  type TransferLine,
} from "@/lib/stock-transfer";

/**
 * Transferência de estoque para outra loja da empresa (decidido pelo usuário, 2026-12-18): chega na
 * hora, o casco vai junto no produto com vasilhame, e dá para mandar cascos vazios. O custo no
 * destino vira a média; o preço de venda continua o do destino.
 */
export function TransferView() {
  const { storeId, storeName } = useStore();
  const router = useRouter();
  const destinations = useTransferDestinations(storeId);
  const bottleStock = useBottleStock(storeId);
  const create = useCreateStockTransfer(storeId);

  const [toStoreId, setToStoreId] = useState<string | undefined>();
  const [lines, setLines] = useState<TransferLine[]>([]);
  const [emptyBottles, setEmptyBottles] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const bottles: EmptyBottleLine[] = (bottleStock.data ?? []).map((b) => ({
    bottleTypeId: b.bottleTypeId,
    name: b.bottleTypeName,
    available: b.stock,
    quantity: emptyBottles[b.bottleTypeId] ?? 0,
  }));
  const problems = transferProblems(toStoreId, lines, bottles);
  const destinationName = destinations.data?.find((s) => s.id === toStoreId)?.name ?? "";
  const full = fullBottlesOf(lines);

  const setLine = (id: string, patch: Partial<TransferLine>) =>
    setLines((prev) =>
      prev
        .map((l) => (l.item.id === id ? { ...l, ...patch } : l))
        .filter((l) => l.units > 0 || l.packs > 0),
    );

  const header = (
    <PageHeader
      title="Transferir para outra loja"
      description={`Mande produtos e cascos de ${storeName} para outra loja da empresa. Chega na hora.`}
      help="estoque-transferir"
      actions={
        <LinkButton variant="outline" href={`/loja/${storeId}/estoque`}>
          <ArrowLeftIcon /> Voltar ao estoque
        </LinkButton>
      }
    />
  );

  if (destinations.isPending)
    return (
      <div>
        {header}
        <LoadingRows />
      </div>
    );
  if (destinations.isError)
    return (
      <div>
        {header}
        <ErrorState error={destinations.error} onRetry={() => void destinations.refetch()} />
      </div>
    );
  if (destinations.data.length === 0)
    return (
      <div>
        {header}
        <EmptyState
          title="Nenhuma loja para onde transferir"
          description="Para transferir, você precisa ser gerente ou dono nesta loja e também na loja de destino. O dono da empresa pode mudar o seu acesso em Equipe."
        />
      </div>
    );

  return (
    <div>
      {header}
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <section className="space-y-3">
          <h2 className="font-medium">Produtos</h2>
          <ProductSearch
            storeId={storeId}
            onPick={(item) => setLines((prev) => addToTransfer(prev, item, "unit"))}
            onPickPack={(item) => setLines((prev) => addToTransfer(prev, item, "pack"))}
          />
        </section>

        <aside className="space-y-4">
          <FormField label="Loja de destino" htmlFor="transfer-to">
            <SelectField
              id="transfer-to"
              value={toStoreId}
              onChange={setToStoreId}
              placeholder="Escolha a loja"
              options={destinations.data.map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>

          <div className="space-y-2">
            <h2 className="font-medium">Vai para a outra loja</h2>
            {lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Clique nos produtos ao lado para adicionar. O fardo soma a embalagem inteira.
              </p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {lines.map((line) => {
                  const packSize = line.item.product.packQuantity;
                  const units = lineUnits(line);
                  const over = units > line.item.stock;
                  return (
                    <li key={line.item.id} className="space-y-2 px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{line.item.product.name}</p>
                          <p
                            className={
                              over ? "text-xs text-destructive" : "text-xs text-muted-foreground"
                            }
                          >
                            {formatInt(units)} de {formatInt(line.item.stock)} em estoque
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Tirar ${line.item.product.name}`}
                          onClick={() => setLine(line.item.id, { units: 0, packs: 0 })}
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        {packSize > 1 && (
                          <Stepper
                            label={`${packLabel(line.item.product.packName)} (${packSize})`}
                            name={`${packLabel(line.item.product.packName)} de ${line.item.product.name}`}
                            value={line.packs}
                            min={0}
                            onChange={(packs) => setLine(line.item.id, { packs })}
                          />
                        )}
                        <Stepper
                          label="Unidades"
                          name={`unidades de ${line.item.product.name}`}
                          value={line.units}
                          min={0}
                          onChange={(units) => setLine(line.item.id, { units })}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {full.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Os cascos vão junto:{" "}
                {full.map((b) => `${formatInt(b.quantity)} de ${b.name}`).join(", ")}.
              </p>
            )}
          </div>

          {bottles.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-medium">Cascos vazios (opcional)</h2>
              <ul className="divide-y rounded-lg border">
                {bottles.map((b) => (
                  <li
                    key={b.bottleTypeId}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{b.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatInt(Math.max(b.available, 0))} na loja
                      </p>
                    </div>
                    <Stepper
                      name={`cascos vazios de ${b.name}`}
                      value={b.quantity}
                      min={0}
                      max={Math.max(b.available, 0)}
                      onChange={(quantity) =>
                        setEmptyBottles((prev) => ({ ...prev, [b.bottleTypeId]: quantity }))
                      }
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <FormField label="Observação (opcional)" htmlFor="transfer-note">
            <Textarea
              id="transfer-note"
              rows={2}
              maxLength={300}
              placeholder="Ex.: reposição para o fim de semana."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </FormField>

          {problems.length > 0 && (lines.length > 0 || toStoreId) && (
            <ul className="space-y-1 text-xs text-destructive" role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}

          <ActionButton
            minRole="MANAGER"
            className="w-full"
            disabled={problems.length > 0 || create.isPending}
            onClick={() => setConfirming(true)}
          >
            <ArrowRightLeftIcon /> Transferir
          </ActionButton>
        </aside>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Transferir para ${destinationName}?`}
        description={`${transferSummary(lines, bottles)} saem de ${storeName} e entram em ${destinationName} agora. Para corrigir depois, faça uma transferência de volta.`}
        confirmLabel="Transferir"
        pending={create.isPending}
        onConfirm={() =>
          toStoreId &&
          create.mutate(toTransferBody(toStoreId, lines, bottles, note), {
            onSuccess: () => {
              toast.success(`Transferência para ${destinationName} feita.`);
              router.push(`/loja/${storeId}/estoque`);
            },
            onSettled: () => setConfirming(false),
          })
        }
      />
    </div>
  );
}
