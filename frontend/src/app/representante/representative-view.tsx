"use client";

import { KeyRoundIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, Money, PageHeader, QueryBoundary, StatCard } from "@/components/app/common";
import { WHATSAPP_BUTTON, WhatsAppIcon } from "@/components/app/contact-channels";
import { CopyButton } from "@/components/app/copy-button";
import { FormField } from "@/components/app/form";
import { PasswordInput } from "@/components/app/inputs";
import { Button } from "@/components/ui/button";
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
import { REPRESENTATIVE_MESSAGE, whatsappUrl } from "@/content/contact";
import { errorMessage } from "@/lib/api/client";
import { useRepresentativePortal, useUpdatePixKey } from "@/lib/api/hooks/referrals";
import type { RepresentativePortal } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { VIA_REPRESENTATIVE } from "@/lib/discovery";
import { referralLink, whatsappShareUrl } from "@/lib/referral";
import {
  commissionSituation,
  referralSituation,
  representativeMessage,
  type Situation,
} from "@/lib/representative";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<Situation["tone"], string> = {
  info: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  success: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warning: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  muted: "bg-muted text-muted-foreground",
};

function SituationCell({ situation }: { situation: Situation }) {
  return (
    <div>
      <span
        className={cn(
          "inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
          TONE_CLASS[situation.tone],
        )}
      >
        {situation.label}
      </span>
      {situation.detail && (
        <p className="mt-0.5 text-xs text-muted-foreground">{situation.detail}</p>
      )}
    </div>
  );
}

function ShareCard({ data }: { data: RepresentativePortal }) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const link = referralLink(origin, data.code, VIA_REPRESENTATIVE);
  const { discountPercent, discountMonths } = data.rules;

  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-semibold">Seu código</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Quem se cadastra com o seu código ganha {discountPercent}% de desconto nos {discountMonths}{" "}
        primeiros meses depois do teste grátis. Você ganha a comissão quando a distribuidora paga
        pela primeira vez: a 1ª mensalidade ou a compra do sistema.
      </p>
      <p className="mt-4 rounded-lg bg-muted px-4 py-3 text-center font-mono text-2xl font-semibold tracking-wider">
        {data.code}
      </p>
      <p className="mt-2 text-center text-xs break-all text-muted-foreground">{link}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button
          render={
            <a
              href={whatsappShareUrl(representativeMessage(link, data.code, data.rules))}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
          nativeButton={false}
          className={WHATSAPP_BUTTON}
        >
          <WhatsAppIcon /> Divulgar no WhatsApp
        </Button>
        <CopyButton text={link} label="Link" />
        <CopyButton text={data.code} label="Código" />
      </div>
    </section>
  );
}

function ReferralsTable({ data }: { data: RepresentativePortal }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-semibold">Distribuidoras que usaram o seu código</h2>
      {data.referrals.length === 0 ? (
        <EmptyState
          className="mt-4"
          title="Nenhuma distribuidora se cadastrou com o seu código ainda"
          description="Divulgue o link: quem se cadastra por ele aparece aqui na hora."
        />
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Distribuidora</TableHead>
                <TableHead>Cadastro</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">Comissão</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.referrals.map((r) => {
                const commission = commissionSituation(r);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.organizationName}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDate(r.createdAt)}</TableCell>
                    <TableCell>
                      <SituationCell situation={referralSituation(r)} />
                    </TableCell>
                    <TableCell className="text-right">
                      {r.commissionInCents ? (
                        <p className="font-medium">
                          <Money value={r.commissionInCents / 100} />
                        </p>
                      ) : null}
                      <div className="flex justify-end">
                        <SituationCell situation={commission} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

/** Troca da chave Pix: pede a senha da conta (se alguém entrar na conta, não troca sem ela). */
function PixKeyDialog({ current, onClose }: { current: string; onClose: () => void }) {
  const update = useUpdatePixKey();
  const [pixKey, setPixKey] = useState(current);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const valid = pixKey.trim() !== "" && pixKey.trim() !== current && password !== "";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Trocar a chave Pix</DialogTitle>
          <DialogDescription>
            As próximas comissões vão para a chave nova. Por segurança, confirme com a senha da sua
            conta: você recebe um e-mail avisando da troca.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            setError(null);
            update.mutate(
              { pixKey: pixKey.trim(), password },
              {
                onSuccess: () => {
                  toast.success("Chave Pix alterada.");
                  onClose();
                },
                onError: (err) => setError(errorMessage(err)),
              },
            );
          }}
        >
          <FormField
            label="Chave Pix nova"
            htmlFor="pix-key"
            hint="CPF, e-mail, celular ou chave aleatória."
          >
            <Input
              id="pix-key"
              maxLength={140}
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              autoFocus
            />
          </FormField>
          <FormField label="Sua senha" htmlFor="pix-password" error={error ?? undefined}>
            <PasswordInput
              id="pix-password"
              autoComplete="current-password"
              value={password}
              aria-invalid={error !== null}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valid || update.isPending}>
              {update.isPending ? "Salvando..." : "Trocar a chave"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentCard({ data }: { data: RepresentativePortal }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-semibold">Onde você recebe</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A equipe da plataforma paga cada comissão por Pix, depois que a distribuidora paga. Quando o
        Pix sai, a indicação aparece como Paga.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-muted px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Chave Pix</p>
          <p className="font-medium break-all">{data.pixKey}</p>
          {data.pixKeyChangedAt && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Trocada por você em {formatDateTime(data.pixKeyChangedAt)}
            </p>
          )}
        </div>
        <Button variant="outline" onClick={() => setEditing(true)}>
          <KeyRoundIcon /> Trocar chave Pix
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Nome e telefone ficam com a plataforma. Para mudar, ou se uma comissão não chegou, fale com
        o suporte:{" "}
        <a
          href={whatsappUrl(REPRESENTATIVE_MESSAGE)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          <WhatsAppIcon className="size-3.5" /> WhatsApp do suporte
        </a>
        .
      </p>
      {editing && <PixKeyDialog current={data.pixKey} onClose={() => setEditing(false)} />}
    </section>
  );
}

/** Portal do representante: o código para divulgar, as indicações, as comissões e a chave Pix. */
export function RepresentativeView() {
  const portal = useRepresentativePortal();

  return (
    <QueryBoundary query={portal}>
      {(data) => (
        <div>
          <PageHeader
            title={`Olá, ${data.name.split(/\s+/)[0]}`}
            description="Acompanhe as distribuidoras que se cadastraram com o seu código e as suas comissões."
            help="representante-portal"
          />
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label="Indicações"
                value={data.totals.referrals}
                hint="Cadastradas com o seu código"
              />
              <StatCard label="Pagaram" value={data.totals.confirmed} hint="Geraram comissão" />
              <StatCard
                label="A receber"
                value={<Money value={data.totals.toPayInCents / 100} />}
                hint="Comissões ainda sem Pix"
              />
              <StatCard
                label="Já recebido"
                value={<Money value={data.totals.paidInCents / 100} />}
                tone="success"
              />
            </div>
            <ShareCard data={data} />
            <ReferralsTable data={data} />
            <PaymentCard data={data} />
          </div>
        </div>
      )}
    </QueryBoundary>
  );
}
