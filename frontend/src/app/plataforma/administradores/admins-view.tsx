"use client";

import { ShieldCheckIcon, UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader, QueryBoundary } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { PasswordInput, PersonNameInput, SelectField } from "@/components/app/inputs";
import { PlatformActionButton } from "@/components/app/platform-button";
import { Badge } from "@/components/ui/badge";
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
import { errorMessage } from "@/lib/api/client";
import {
  useConfirmAdminChange,
  usePlatformAdmins,
  useRequestAdminChange,
} from "@/lib/api/hooks/platform-admin";
import type {
  AdminChange,
  AdminChangePending,
  PlatformAdmin,
  PlatformRole,
} from "@/lib/api/types";
import { formatDate, formatTime, isValidPersonName } from "@/lib/format";
import { useMe } from "@/lib/session/queries";

const ROLE_NAME: Record<PlatformRole, string> = {
  SUPERADMIN: "Administrador",
  SUPPORT: "Suporte",
};

const ROLE_OPTIONS: { value: PlatformRole; label: string }[] = [
  { value: "SUPERADMIN", label: "Administrador (tudo)" },
  { value: "SUPPORT", label: "Suporte (só consulta)" },
];

/** O que o diálogo está fazendo. */
type Target =
  | { action: "GRANT" }
  | { action: "CHANGE_ROLE"; admin: PlatformAdmin }
  | { action: "REVOKE"; admin: PlatformAdmin };

/**
 * Administradores da plataforma (decidido pelo usuário, 2026-12-02): toda mudança pede o PIN do
 * servidor e um código mandado para o e-mail de quem pede. A conta principal é protegida.
 */
export function AdminsView() {
  const admins = usePlatformAdmins();
  const me = useMe();
  const [target, setTarget] = useState<Target | null>(null);
  const pinConfigured = admins.data?.pinConfigured ?? true;

  return (
    <div>
      <PageHeader
        title="Administradores"
        description="Quem entra na área da plataforma. Cada mudança pede o PIN e um código por e-mail."
        help="plataforma-administradores"
        actions={
          <PlatformActionButton
            disabled={!pinConfigured}
            onClick={() => setTarget({ action: "GRANT" })}
          >
            <UserPlusIcon /> Adicionar
          </PlatformActionButton>
        }
      />

      {!pinConfigured && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          Para mudar os administradores, defina <code>PLATFORM_ADMIN_PIN</code> no arquivo{" "}
          <code>.env</code> do backend (de 6 a 12 números) e reinicie o sistema.
        </p>
      )}

      <QueryBoundary query={admins}>
        {({ admins: list }) => (
          <ul className="divide-y rounded-xl border bg-card">
            {list.map((admin) => {
              const isSelf = admin.id === me.data?.id;
              return (
                <li key={admin.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <div className="min-w-56 flex-1">
                    <p className="font-medium">
                      {admin.name}
                      {isSelf && <span className="ml-2 text-xs text-muted-foreground">(você)</span>}
                      <Badge
                        variant={admin.platformRole === "SUPERADMIN" ? "default" : "secondary"}
                        className="ml-2"
                      >
                        {ROLE_NAME[admin.platformRole]}
                      </Badge>
                      {admin.isPrimary && (
                        <Badge
                          variant="outline"
                          className="ml-2"
                          title="Ninguém troca o papel nem tira o acesso desta conta"
                        >
                          <ShieldCheckIcon /> Conta principal
                        </Badge>
                      )}
                      {admin.invited && (
                        <Badge variant="outline" className="ml-2">
                          Ainda não entrou
                        </Badge>
                      )}
                      {!admin.isActive && (
                        <Badge variant="destructive" className="ml-2">
                          Conta desativada
                        </Badge>
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {admin.email} · conta criada em {formatDate(admin.createdAt)}
                    </p>
                  </div>
                  {!admin.isPrimary && !isSelf && (
                    <>
                      <PlatformActionButton
                        variant="outline"
                        size="sm"
                        disabled={!pinConfigured}
                        onClick={() => setTarget({ action: "CHANGE_ROLE", admin })}
                      >
                        Trocar o papel
                      </PlatformActionButton>
                      <PlatformActionButton
                        variant="destructive"
                        size="sm"
                        disabled={!pinConfigured}
                        onClick={() => setTarget({ action: "REVOKE", admin })}
                      >
                        Tirar acesso
                      </PlatformActionButton>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </QueryBoundary>

      <Dialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          {target && <ChangeFlow target={target} onClose={() => setTarget(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const TITLE: Record<Target["action"], string> = {
  GRANT: "Adicionar à plataforma",
  CHANGE_ROLE: "Trocar o papel",
  REVOKE: "Tirar o acesso",
};

/** 1º passo: dados e PIN. 2º passo: código do e-mail. */
function ChangeFlow({ target, onClose }: { target: Target; onClose: () => void }) {
  const [pending, setPending] = useState<AdminChangePending | null>(null);
  return pending ? (
    <CodeStep pending={pending} onBack={() => setPending(null)} onClose={onClose} />
  ) : (
    <PinStep target={target} onSent={setPending} onClose={onClose} />
  );
}

function PinStep({
  target,
  onSent,
  onClose,
}: {
  target: Target;
  onSent: (pending: AdminChangePending) => void;
  onClose: () => void;
}) {
  const request = useRequestAdminChange();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PlatformRole>(
    target.action === "CHANGE_ROLE" && target.admin.platformRole === "SUPERADMIN"
      ? "SUPPORT"
      : "SUPERADMIN",
  );
  const [pin, setPin] = useState("");

  const valid =
    /^\d{6,12}$/.test(pin) &&
    (target.action !== "GRANT" || (isValidPersonName(name) && /\S+@\S+\.\S+/.test(email)));

  function change(): AdminChange {
    if (target.action === "GRANT")
      return {
        action: "GRANT",
        adminEmail: email.trim().toLowerCase(),
        name: name.trim(),
        role,
      };
    if (target.action === "CHANGE_ROLE")
      return { action: "CHANGE_ROLE", userId: target.admin.id, role };
    return { action: "REVOKE", userId: target.admin.id };
  }

  return (
    <form
      className="space-y-4"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        request.mutate(
          { change: change(), pin },
          { onSuccess: onSent, onError: () => setPin("") },
        );
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {TITLE[target.action]}
          {target.action !== "GRANT" && ` de ${target.admin.name}`}
        </DialogTitle>
        <DialogDescription>
          {target.action === "REVOKE"
            ? "A pessoa sai da área da plataforma na hora e as sessões dela são encerradas. A conta continua existindo."
            : "Depois do PIN, mandamos um código para o seu e-mail para confirmar."}
        </DialogDescription>
      </DialogHeader>

      {target.action === "GRANT" && (
        <>
          <FormField label="Nome" htmlFor="admin-name">
            <PersonNameInput
              id="admin-name"
              autoFocus
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
          <FormField
            label="E-mail"
            htmlFor="admin-email"
            hint="Se já tem conta no sistema, usa a mesma. Senão, recebe o link para criar a senha."
          >
            <Input
              id="admin-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
        </>
      )}
      {target.action !== "REVOKE" && (
        <FormField label="Papel" htmlFor="admin-role">
          <SelectField<PlatformRole>
            id="admin-role"
            value={role}
            onChange={setRole}
            options={ROLE_OPTIONS}
          />
        </FormField>
      )}
      <FormField
        label="PIN"
        htmlFor="admin-pin"
        error={request.isError ? errorMessage(request.error) : undefined}
      >
        <PasswordInput
          id="admin-pin"
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          aria-invalid={request.isError}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
      </FormField>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid || request.isPending}>
          {request.isPending ? "Enviando..." : "Enviar o código"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function CodeStep({
  pending,
  onBack,
  onClose,
}: {
  pending: AdminChangePending;
  onBack: () => void;
  onClose: () => void;
}) {
  const confirm = useConfirmAdminChange();
  const [code, setCode] = useState("");

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        confirm.mutate(
          { id: pending.id, code },
          {
            onSuccess: (result) => {
              toast.success(
                result.passwordSetupSent
                  ? `${result.message} Mandamos o link para criar a senha.`
                  : result.message,
              );
              onClose();
            },
            onError: () => setCode(""),
          },
        );
      }}
    >
      <DialogHeader>
        <DialogTitle>Digite o código</DialogTitle>
        <DialogDescription>
          Mandamos um código de 6 números para {pending.sentTo}, para {pending.description}. Vale até{" "}
          {formatTime(pending.expiresAt)}.
        </DialogDescription>
      </DialogHeader>
      <FormField
        label="Código"
        htmlFor="admin-code"
        error={confirm.isError ? errorMessage(confirm.error) : undefined}
        hint="Não chegou? Confira o spam."
      >
        <Input
          id="admin-code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="text-center text-lg tracking-[0.4em] tabular-nums"
          aria-invalid={confirm.isError}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Voltar
        </Button>
        <Button type="submit" disabled={code.length !== 6 || confirm.isPending}>
          {confirm.isPending ? "Confirmando..." : "Confirmar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
