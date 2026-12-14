"use client";

import { useState } from "react";
import { CopyButton } from "@/components/app/copy-button";
import { FormField } from "@/components/app/form";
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
import { useConfirmPasswordReset, useRequestPasswordReset } from "@/lib/api/hooks/platform-admin";
import type { PasswordResetPending, PasswordResetResult, PlatformUser } from "@/lib/api/types";
import { formatTime } from "@/lib/format";

/**
 * Redefinir a senha de quem esqueceu a senha e perdeu o acesso ao e-mail (decidido pelo usuário,
 * 2026-12-14). Três passos: confirmar o pedido (manda o código ao e-mail de quem pede), digitar o
 * código e, no fim, a senha provisória para passar à pessoa.
 */
export function PasswordResetDialog({
  user,
  onClose,
}: {
  user: PlatformUser | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {user && <ResetFlow key={user.id} user={user} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ResetFlow({ user, onClose }: { user: PlatformUser; onClose: () => void }) {
  const [pending, setPending] = useState<PasswordResetPending | null>(null);
  const [result, setResult] = useState<PasswordResetResult | null>(null);
  if (result) return <DoneStep user={user} result={result} onClose={onClose} />;
  if (pending)
    return <CodeStep pending={pending} onBack={() => setPending(null)} onDone={setResult} />;
  return <RequestStep user={user} onSent={setPending} onClose={onClose} />;
}

function RequestStep({
  user,
  onSent,
  onClose,
}: {
  user: PlatformUser;
  onSent: (pending: PasswordResetPending) => void;
  onClose: () => void;
}) {
  const request = useRequestPasswordReset();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        request.mutate(user.id, { onSuccess: onSent });
      }}
    >
      <DialogHeader>
        <DialogTitle>Redefinir a senha de {user.name}?</DialogTitle>
        <DialogDescription>
          Use só para quem esqueceu a senha e também perdeu o acesso ao e-mail ({user.email}). Quem
          ainda recebe e-mails deve usar &quot;Esqueci a senha&quot; na tela de entrar.
        </DialogDescription>
      </DialogHeader>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Confirme antes que é mesmo a pessoa (por exemplo, pelo WhatsApp do cadastro).</li>
        <li>A senha vira uma senha provisória e as sessões abertas dela são encerradas.</li>
        <li>Ao entrar, ela é obrigada a criar uma senha nova.</li>
      </ul>
      {request.isError && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage(request.error)}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={request.isPending}>
          {request.isPending ? "Enviando..." : "Enviar o código para o meu e-mail"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function CodeStep({
  pending,
  onBack,
  onDone,
}: {
  pending: PasswordResetPending;
  onBack: () => void;
  onDone: (result: PasswordResetResult) => void;
}) {
  const confirm = useConfirmPasswordReset();
  const [code, setCode] = useState("");

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        confirm.mutate({ id: pending.id, code }, { onSuccess: onDone, onError: () => setCode("") });
      }}
    >
      <DialogHeader>
        <DialogTitle>Digite o código</DialogTitle>
        <DialogDescription>
          Mandamos um código de 6 números para {pending.sentTo}, para {pending.description}. Vale
          até {formatTime(pending.expiresAt)}.
        </DialogDescription>
      </DialogHeader>
      <FormField
        label="Código"
        htmlFor="reset-code"
        error={confirm.isError ? errorMessage(confirm.error) : undefined}
        hint="Não chegou? Confira o spam."
      >
        <Input
          id="reset-code"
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
          {confirm.isPending ? "Confirmando..." : "Redefinir a senha"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function DoneStep({
  user,
  result,
  onClose,
}: {
  user: PlatformUser;
  result: PasswordResetResult;
  onClose: () => void;
}) {
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Senha redefinida</DialogTitle>
        <DialogDescription>
          Passe para {user.name} o e-mail e a senha provisória abaixo. Ao entrar, o sistema pede uma
          senha nova.
        </DialogDescription>
      </DialogHeader>
      <dl className="space-y-2 rounded-lg bg-muted px-4 py-3 text-sm">
        <div>
          <dt className="text-muted-foreground">E-mail</dt>
          <dd className="font-medium break-all">{result.email}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Senha provisória</dt>
          <dd className="font-mono text-base font-semibold">{result.password}</dd>
        </div>
      </dl>
      <DialogFooter>
        <CopyButton text={result.password} label="Senha" />
        <Button type="button" onClick={onClose}>
          Fechar
        </Button>
      </DialogFooter>
    </div>
  );
}
