"use client";

import { PrinterIcon, ReceiptTextIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import { WHATSAPP_BUTTON, WhatsAppIcon } from "@/components/app/contact-channels";
import { FormField } from "@/components/app/form";
import { SelectField } from "@/components/app/inputs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useReceiptStore } from "@/lib/api/hooks/receipt";
import {
  loadPrintSettings,
  printReceipt,
  savePrintSettings,
  type PrintSettings,
} from "@/lib/print";
import { receiptHtml, receiptWhatsappUrl, type Receipt, type ReceiptStore } from "@/lib/receipt";
import { cn } from "@/lib/utils";

/** Preferências de impressão deste computador. */
function PrintSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Impressão neste computador</DialogTitle>
          <DialogDescription>
            Vale só neste navegador, porque cada computador tem a sua impressora.
          </DialogDescription>
        </DialogHeader>
        {open && <PrintSettingsForm onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function PrintSettingsForm({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<PrintSettings>(loadPrintSettings);
  const change = (patch: Partial<PrintSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    savePrintSettings(next);
  };
  return (
    <div className="space-y-4">
      <FormField label="Largura da bobina" htmlFor="print-width">
        <SelectField<"58" | "80">
          id="print-width"
          value={String(settings.width) as "58" | "80"}
          onChange={(v) => change({ width: v === "58" ? 58 : 80 })}
          options={[
            { value: "80", label: "80 mm (a mais comum)" },
            { value: "58", label: "58 mm" },
          ]}
        />
      </FormField>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={settings.autoPrint}
          onCheckedChange={(autoPrint) => change({ autoPrint })}
        />
        <span>
          Imprimir sozinho ao concluir a venda
          <span className="block text-xs text-muted-foreground">
            No PDV e ao fechar uma comanda.
          </span>
        </span>
      </label>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={settings.fitPage}
          onCheckedChange={(fitPage) => change({ fitPage })}
        />
        <span>
          Página do tamanho do cupom
          <span className="block text-xs text-muted-foreground">
            Desmarque se o cupom sair cortado ou em branco: aí vale o papel configurado na
            impressora.
          </span>
        </span>
      </label>
      <DialogFooter>
        <Button onClick={onClose}>Pronto</Button>
      </DialogFooter>
    </div>
  );
}

/** Imprimir, mandar por WhatsApp e as preferências deste computador. */
export function ReceiptButtons({
  build,
  phone,
}: {
  /** Monta o comprovante com os dados da loja. */
  build: (store: ReceiptStore) => Receipt;
  /** Telefone do cliente: o WhatsApp abre direto na conversa dele. */
  phone?: string | null;
}) {
  const store = useReceiptStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const receipt = store ? build(store) : null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={!receipt}
        onClick={() => receipt && printReceipt(receipt)}
      >
        <PrinterIcon /> Imprimir
      </Button>
      {receipt && (
        <a
          href={receiptWhatsappUrl(receipt, phone)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants(), WHATSAPP_BUTTON)}
        >
          <WhatsAppIcon /> WhatsApp
        </a>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Configurar a impressão"
        title="Configurar a impressão"
        onClick={() => setSettingsOpen(true)}
      >
        <SettingsIcon />
      </Button>
      <PrintSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

/** Botão "Comprovante": mostra como vai sair no papel e as opções de imprimir e WhatsApp. */
export function ReceiptButton({
  build,
  phone,
  label = "Comprovante",
  title = "Comprovante",
  size = "default",
}: {
  build: (store: ReceiptStore) => Receipt;
  phone?: string | null;
  label?: string;
  /** Título da janela (ex.: "Orçamento"). */
  title?: string;
  size?: "default" | "sm" | "xs";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size={size} onClick={() => setOpen(true)}>
        <ReceiptTextIcon /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Não é documento fiscal.</DialogDescription>
          </DialogHeader>
          {open && (
            <>
              <ReceiptPreview build={build} />
              <ReceiptButtons build={build} phone={phone} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReceiptPreview({ build }: { build: (store: ReceiptStore) => Receipt }) {
  const store = useReceiptStore();
  const [height, setHeight] = useState(200);
  const { width } = loadPrintSettings();
  if (!store) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  return (
    <div className="flex justify-center rounded-lg bg-muted p-3">
      <iframe
        title="Como o comprovante vai sair"
        // Página sem scripts, montada com todo o texto escapado.
        sandbox="allow-same-origin"
        srcDoc={receiptHtml(build(store), width)}
        className="max-w-full bg-white shadow"
        style={{ width: `${width}mm`, height }}
        onLoad={(e) => {
          const body = e.currentTarget.contentDocument?.body;
          if (body) setHeight(Math.min(520, body.scrollHeight + 8));
        }}
      />
    </div>
  );
}
