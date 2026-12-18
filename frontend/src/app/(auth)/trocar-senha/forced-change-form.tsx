"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FormField } from "@/components/app/form";
import { PasswordInput } from "@/components/app/inputs";
import { PasswordRules } from "@/components/app/password-rules";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api/client";
import { useChangePassword } from "@/lib/api/hooks/account";
import type { Membership, Profile } from "@/lib/api/types";
import { newPasswordField, PLATFORM_RESET_PASSWORD } from "@/lib/password";
import { useLogout } from "@/lib/session/actions";
import { resolveHome } from "@/lib/session/last-selection";
import { sessionKeys } from "@/lib/session/queries";

const schema = z
  .object({
    newPassword: newPasswordField.refine((v) => v !== PLATFORM_RESET_PASSWORD, {
      message: "Crie uma senha diferente da que o suporte passou.",
    }),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "As senhas não são iguais.",
  });
type Values = z.infer<typeof schema>;

/**
 * Quem teve a senha redefinida pela plataforma (esqueceu a senha e perdeu o acesso ao e-mail) cai
 * aqui ao entrar: até criar uma senha nova, o backend não libera mais nada (decidido pelo usuário,
 * 2026-12-14). A senha atual é a provisória, com que a pessoa acabou de entrar.
 */
export function ForcedChangeForm() {
  const router = useRouter();
  const client = useQueryClient();
  const change = useChangePassword();
  const logout = useLogout();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });
  const newPassword = useWatch({ control, name: "newPassword" }) ?? "";

  function onSubmit(values: Values) {
    change.mutate(
      { currentPassword: PLATFORM_RESET_PASSWORD, newPassword: values.newPassword },
      {
        onSuccess: async ({ user }) => {
          client.clear();
          const [memberships, profile] = await Promise.all([
            client.fetchQuery({
              queryKey: sessionKeys.memberships,
              queryFn: () => api.get<Membership[]>("/me/memberships"),
            }),
            client.fetchQuery({
              queryKey: sessionKeys.me,
              queryFn: () => api.get<Profile>("/me"),
            }),
          ]);
          router.replace(resolveHome(memberships, user.platformRole, profile.isRepresentative));
        },
      },
    );
  }

  return (
    <form className="space-y-5" noValidate onSubmit={handleSubmit(onSubmit)}>
      <div>
        <h1 className="text-xl font-semibold">Crie uma senha nova</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A sua senha foi redefinida pelo suporte. Para continuar, crie uma senha só sua: a senha
          provisória deixa de valer.
        </p>
      </div>
      <FormField
        label="Nova senha"
        htmlFor="newPassword"
        error={errors.newPassword?.message}
        hint={<PasswordRules password={newPassword} />}
      >
        <PasswordInput
          id="newPassword"
          autoComplete="new-password"
          autoFocus
          aria-invalid={!!errors.newPassword}
          {...register("newPassword")}
        />
      </FormField>
      <FormField label="Repita a nova senha" htmlFor="confirm" error={errors.confirm?.message}>
        <PasswordInput
          id="confirm"
          autoComplete="new-password"
          aria-invalid={!!errors.confirm}
          {...register("confirm")}
        />
      </FormField>

      {change.isError && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage(change.error)}
        </p>
      )}

      <Button type="submit" className="w-full" size="lg" disabled={change.isPending}>
        {change.isPending ? "Salvando..." : "Salvar e entrar"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="w-full"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        Sair
      </Button>
    </form>
  );
}
