"use client";

import { MailIcon, PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { PixKeyInfo } from "@/components/app/pix-key-info";
import { PlatformActionButton } from "@/components/app/platform-button";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import {
  useDeleteRepresentative,
  useInviteRepresentative,
  useRemoveRepresentativePortal,
  useRepresentatives,
  useRestoreRepresentative,
  useSaveRepresentative,
} from "@/lib/api/hooks/referrals";
import type { SalesRepresentative } from "@/lib/api/types";
import { formatDateTime, formatPhone, isValidPhone, maskPhone, onlyDigits } from "@/lib/format";
import { normalizeReferralCode } from "@/lib/referral";

function RepresentativeDialog({
  rep,
  onClose,
}: {
  rep: SalesRepresentative | null;
  onClose: () => void;
}) {
  const save = useSaveRepresentative();
  const [name, setName] = useState(rep?.name ?? "");
  const [phone, setPhone] = useState(rep ? maskPhone(rep.phone) : "");
  const [email, setEmail] = useState(rep?.email ?? "");
  const [pixKey, setPixKey] = useState(rep?.pixKey ?? "");
  const [code, setCode] = useState(rep?.code ?? "");
  const [notes, setNotes] = useState(rep?.notes ?? "");

  const valid = name.trim() !== "" && isValidPhone(phone) && pixKey.trim() !== "";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{rep ? "Editar representante" : "Novo representante"}</DialogTitle>
          <DialogDescription>
            Quem indica o sistema sem usá-lo. Você paga a comissão por Pix quando o indicado paga
            pela primeira vez (a 1ª mensalidade ou a compra do sistema). O valor da comissão é do
            plano, igual para todos, e fica em Comissões. Para ele acompanhar as indicações, libere
            o portal na coluna Portal.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            save.mutate(
              {
                id: rep?.id,
                body: {
                  name: name.trim(),
                  phone: onlyDigits(phone),
                  // com o portal, o e-mail é o login: não vai no PATCH (o backend recusaria a troca)
                  ...(rep?.portal ? {} : { email: email.trim() || null }),
                  pixKey: pixKey.trim(),
                  // Sem código, o sistema cria um a partir do nome.
                  ...(code.trim() ? { code: normalizeReferralCode(code) } : {}),
                  notes: notes.trim() || null,
                },
              },
              {
                onSuccess: (saved) => {
                  toast.success(
                    rep ? "Representante atualizado." : `Representante criado com o código ${saved.code}.`,
                  );
                  onClose();
                },
              },
            );
          }}
        >
          <FormField label="Nome" htmlFor="rep-name">
            <Input
              id="rep-name"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Telefone (WhatsApp)" htmlFor="rep-phone">
              <Input
                id="rep-phone"
                type="tel"
                inputMode="tel"
                placeholder="(81) 99999-0000"
                value={phone}
                onChange={(e) => setPhone(maskPhone(e.target.value))}
              />
            </FormField>
            <FormField
              label="E-mail (opcional)"
              htmlFor="rep-email"
              hint={
                rep?.portal
                  ? "É o login do portal. Para trocar, tire o acesso e convide o e-mail novo."
                  : undefined
              }
            >
              <Input
                id="rep-email"
                type="email"
                value={email}
                disabled={Boolean(rep?.portal)}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Chave Pix" htmlFor="rep-pix" hint="CPF, e-mail, celular ou chave aleatória.">
            <Input
              id="rep-pix"
              maxLength={140}
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
            />
          </FormField>
          <FormField
            label="Código de indicação"
            htmlFor="rep-code"
            hint={rep ? "Mudar não afeta quem já se cadastrou." : "Vazio = o sistema cria um."}
          >
            <Input
              id="rep-code"
              maxLength={20}
              autoCapitalize="characters"
              placeholder="Ex.: JOAO-REP"
              value={code}
              onChange={(e) => setCode(normalizeReferralCode(e.target.value))}
            />
          </FormField>
          <FormField label="Observações (opcional)" htmlFor="rep-notes">
            <Textarea
              id="rep-notes"
              maxLength={500}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valid || save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Libera o portal do representante: o e-mail vira o login dele. */
function InviteDialog({ rep, onClose }: { rep: SalesRepresentative; onClose: () => void }) {
  const invite = useInviteRepresentative();
  const [email, setEmail] = useState(rep.email ?? "");
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Liberar o portal para {rep.name}</DialogTitle>
          <DialogDescription>
            No portal ele vê as distribuidoras que usaram o código {rep.code}, as comissões a
            receber e as já pagas, e troca a chave Pix. Não vê nada além do nome e da situação de
            cada distribuidora.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            invite.mutate(
              { id: rep.id, email: email.trim() },
              {
                onSuccess: (result) => {
                  toast.success(inviteToast(result.portal?.email ?? email, result.passwordSetupSent));
                  onClose();
                },
              },
            );
          }}
        >
          <FormField
            label="E-mail do representante"
            htmlFor="invite-email"
            hint="Vira o login dele. Ele recebe um e-mail para criar a senha (o link vale 7 dias)."
          >
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valid || invite.isPending}>
              {invite.isPending ? "Enviando..." : "Enviar convite"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function inviteToast(email: string, passwordSetupSent: boolean) {
  return passwordSetupSent
    ? `Convite enviado para ${email}: ele cria a senha pelo link do e-mail.`
    : `${email} já usa o sistema: avisamos por e-mail para entrar com a senha de sempre.`;
}

/** Situação do portal na linha do representante, com as ações. */
function PortalCell({
  rep,
  onInvite,
  onRemove,
}: {
  rep: SalesRepresentative;
  onInvite: () => void;
  onRemove: () => void;
}) {
  const resend = useInviteRepresentative();
  if (!rep.portal) {
    return (
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">Sem acesso</p>
        <PlatformActionButton variant="outline" size="sm" onClick={onInvite}>
          <MailIcon /> Convidar
        </PlatformActionButton>
      </div>
    );
  }
  const { email, status } = rep.portal;
  return (
    <div className="space-y-1">
      <Badge variant={status === "ACTIVE" ? "default" : "secondary"}>
        {status === "ACTIVE" ? "Ativo" : "Convite enviado"}
      </Badge>
      <p className="max-w-44 truncate text-xs text-muted-foreground" title={email}>
        {email}
      </p>
      <div className="flex flex-wrap gap-1">
        {status === "INVITED" && (
          <PlatformActionButton
            variant="ghost"
            size="sm"
            disabled={resend.isPending}
            onClick={() =>
              resend.mutate(
                { id: rep.id, email },
                { onSuccess: (r) => toast.success(inviteToast(email, r.passwordSetupSent)) },
              )
            }
          >
            Reenviar
          </PlatformActionButton>
        )}
        <PlatformActionButton variant="ghost" size="sm" onClick={onRemove}>
          Tirar acesso
        </PlatformActionButton>
      </div>
    </div>
  );
}

/** Representantes excluídos: o código deixa de valer no cadastro; dá para reativar. */
function DeletedRepresentatives() {
  const [open, setOpen] = useState(false);
  const deleted = useRepresentatives(true, open);
  const restore = useRestoreRepresentative();

  return (
    <section className="mt-6 space-y-3">
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={open} onCheckedChange={setOpen} />
        Mostrar os representantes excluídos
      </label>
      {open && (
        <QueryBoundary query={deleted}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState title="Nenhum representante excluído" />
            ) : (
              <div className="overflow-x-auto rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Representante</TableHead>
                      <TableHead>Código</TableHead>
                      <TableHead className="text-right">Indicações</TableHead>
                      <TableHead className="text-right">A pagar</TableHead>
                      <TableHead>Excluído em</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.map((rep) => (
                      <TableRow key={rep.id}>
                        <TableCell className="font-medium">{rep.name}</TableCell>
                        <TableCell className="font-mono">{rep.code}</TableCell>
                        <TableCell className="text-right tabular-nums">{rep.referrals}</TableCell>
                        <TableCell className="text-right">
                          <Money value={rep.toPayInCents / 100} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {rep.deletedAt ? formatDateTime(rep.deletedAt) : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <PlatformActionButton
                              variant="outline"
                              size="sm"
                              disabled={restore.isPending}
                              onClick={() =>
                                restore.mutate(rep.id, {
                                  onSuccess: (r) =>
                                    toast.success(`O código ${r.code} voltou a valer.`),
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

export function RepresentativesView() {
  const reps = useRepresentatives();
  const remove = useDeleteRepresentative();
  const removePortal = useRemoveRepresentativePortal();
  const [dialog, setDialog] = useState<{ rep: SalesRepresentative | null } | null>(null);
  const [deleting, setDeleting] = useState<SalesRepresentative | null>(null);
  const [inviting, setInviting] = useState<SalesRepresentative | null>(null);
  const [closingPortal, setClosingPortal] = useState<SalesRepresentative | null>(null);

  return (
    <div>
      <PageHeader
        title="Representantes"
        description="Quem indica o sistema sem usá-lo, com o contato e a chave Pix para pagar a comissão."
        help="plataforma-indicacoes"
        actions={
          <PlatformActionButton onClick={() => setDialog({ rep: null })}>
            <PlusIcon /> Novo representante
          </PlatformActionButton>
        }
      />
      <QueryBoundary query={reps}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title="Nenhum representante cadastrado"
              description="Cadastre quem vai indicar o sistema: cada um ganha um código para passar aos interessados."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Representante</TableHead>
                    <TableHead>Chave Pix</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead>Portal</TableHead>
                    <TableHead className="text-right">Indicações</TableHead>
                    <TableHead className="text-right">A pagar</TableHead>
                    <TableHead className="text-right">Já pago</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((rep) => (
                    <TableRow key={rep.id}>
                      <TableCell>
                        <p className="font-medium">{rep.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatPhone(rep.phone)}
                          {rep.email ? ` · ${rep.email}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-56">
                        <PixKeyInfo pixKey={rep.pixKey} changedAt={rep.pixKeyChangedAt} />
                      </TableCell>
                      <TableCell className="font-mono">{rep.code}</TableCell>
                      <TableCell>
                        <PortalCell
                          rep={rep}
                          onInvite={() => setInviting(rep)}
                          onRemove={() => setClosingPortal(rep)}
                        />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <Link
                          href={`/plataforma/indicacoes?representante=${rep.id}`}
                          className="text-primary hover:underline"
                        >
                          {rep.confirmed} de {rep.referrals}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={rep.toPayInCents / 100} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={rep.paidInCents / 100} />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <PlatformActionButton
                            variant="outline"
                            size="sm"
                            onClick={() => setDialog({ rep })}
                          >
                            <PencilIcon /> Editar
                          </PlatformActionButton>
                          <PlatformActionButton
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Excluir ${rep.name}`}
                            onClick={() => setDeleting(rep)}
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
      <p className="mt-2 text-xs text-muted-foreground">
        Indicações: confirmadas (o indicado já pagou) de cadastradas. A comissão de cada indicação
        se marca como paga em Indicações. Quanto cada plano paga de comissão fica em{" "}
        <Link href="/plataforma/comissoes" className="text-primary hover:underline">
          Comissões
        </Link>
        .
      </p>
      <DeletedRepresentatives />

      {dialog && (
        <RepresentativeDialog
          key={dialog.rep?.id ?? "new"}
          rep={dialog.rep}
          onClose={() => setDialog(null)}
        />
      )}
      {inviting && (
        <InviteDialog key={inviting.id} rep={inviting} onClose={() => setInviting(null)} />
      )}
      <ConfirmDialog
        open={closingPortal !== null}
        onOpenChange={(open) => !open && setClosingPortal(null)}
        title={`Tirar o acesso de ${closingPortal?.name ?? ""} ao portal?`}
        description="O portal fecha na hora, mesmo que ele esteja com ele aberto. A conta de login continua existindo, e você pode convidar de novo quando quiser. O código e as indicações não mudam."
        confirmLabel="Tirar acesso"
        destructive
        pending={removePortal.isPending}
        onConfirm={() =>
          closingPortal &&
          removePortal.mutate(closingPortal.id, {
            onSuccess: () => {
              toast.success("Acesso ao portal encerrado.");
              setClosingPortal(null);
            },
          })
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Excluir ${deleting?.name ?? ""}?`}
        description="O código dele deixa de valer no cadastro. As indicações e comissões continuam em Indicações, e dá para reativar em Mostrar os representantes excluídos."
        confirmLabel="Excluir representante"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success("Representante excluído.");
              setDeleting(null);
            },
          })
        }
      />
    </div>
  );
}
