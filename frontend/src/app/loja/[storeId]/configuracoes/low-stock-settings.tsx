"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ErrorState, LoadingRows } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { IntInput } from "@/components/app/inputs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  useLowStockSettings,
  useSaveLowStockEmail,
  useSaveLowStockThreshold,
} from "@/lib/api/hooks/stock";
import type { LowStockSettings } from "@/lib/api/types";
import { formatInt } from "@/lib/format";

/**
 * Configurações › Estoque baixo (decisão do usuário, 2026-12-18): o mínimo padrão da loja (só dono e
 * gerente geral mudam) e a chave do e-mail para quem está logado. O mínimo de cada produto fica no
 * Estoque.
 */
export function LowStockSettingsPanel({ storeId }: { storeId: string }) {
  const settings = useLowStockSettings(storeId);
  if (settings.isPending) return <LoadingRows rows={2} />;
  if (settings.isError)
    return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  return (
    <div className="space-y-5">
      <ThresholdForm key={settings.data.threshold} storeId={storeId} settings={settings.data} />
      <EmailToggle storeId={storeId} settings={settings.data} />
    </div>
  );
}

function ThresholdForm({ storeId, settings }: { storeId: string; settings: LowStockSettings }) {
  const save = useSaveLowStockThreshold(storeId);
  const [value, setValue] = useState<number | undefined>(settings.threshold);

  if (!settings.canEditThreshold) {
    return (
      <div className="text-sm">
        <p>
          Estoque mínimo da loja:{" "}
          <span className="font-medium tabular-nums">{formatInt(settings.threshold)}</span>{" "}
          unidades.
        </p>
        <p className="text-muted-foreground">Só o dono e o gerente geral mudam este número.</p>
      </div>
    );
  }
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value === undefined) return;
        save.mutate(value, { onSuccess: () => toast.success("Estoque mínimo da loja salvo.") });
      }}
    >
      <FormField
        label="Estoque mínimo da loja (unidades)"
        htmlFor="low-stock-threshold"
        hint="Produto com o estoque neste número ou abaixo fica baixo, salvo se tiver um mínimo próprio."
        className="min-w-56 flex-1"
      >
        <IntInput
          id="low-stock-threshold"
          value={value}
          onChange={setValue}
          max={1_000_000}
          aria-invalid={value === undefined}
        />
      </FormField>
      <Button
        type="submit"
        disabled={value === undefined || value === settings.threshold || save.isPending}
        className="mb-6"
      >
        {save.isPending ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}

function EmailToggle({ storeId, settings }: { storeId: string; settings: LowStockSettings }) {
  const save = useSaveLowStockEmail(storeId);
  return (
    <label className="flex items-start gap-3 text-sm">
      <Switch
        className="mt-0.5"
        checked={settings.receiveEmail}
        disabled={save.isPending}
        onCheckedChange={(checked) =>
          save.mutate(checked, {
            onSuccess: () =>
              toast.success(
                checked ? "Aviso de estoque baixo ligado." : "Aviso de estoque baixo desligado.",
              ),
          })
        }
      />
      <span>
        <span className="font-medium">Receber e-mail de estoque baixo</span>
        <span className="block text-muted-foreground">
          Um e-mail quando um produto chega ao mínimo, uma vez só até ser reposto. Vale para você,
          nas lojas em que é dono ou gerente.
        </span>
      </span>
    </label>
  );
}
