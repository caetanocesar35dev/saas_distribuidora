import { z } from "zod";

/**
 * Regra da senha nova (decidido pelo usuário, 2026-12-14): no mínimo 8 caracteres, com pelo menos uma
 * letra maiúscula, um número e um caractere especial. Vale onde a senha é criada ou trocada; o login e a
 * confirmação da senha atual não conferem (as contas de antes continuam entrando).
 *
 * A mesma regra fica em `backend/src/common/utils/password.ts`: mudou aqui, mude lá.
 */
export const PASSWORD_MIN = 8;
/** O bcrypt só usa os primeiros 72 bytes. */
export const PASSWORD_MAX = 72;

export interface PasswordRule {
  /** Texto da lista que aparece embaixo do campo. */
  label: string;
  /** Como entra na frase do erro ("A senha precisa ter ..."). */
  missing: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    label: `${PASSWORD_MIN} caracteres ou mais`,
    missing: `no mínimo ${PASSWORD_MIN} caracteres`,
    test: (p) => p.length >= PASSWORD_MIN,
  },
  {
    label: "Uma letra maiúscula",
    missing: "uma letra maiúscula",
    test: (p) => /\p{Lu}/u.test(p),
  },
  { label: "Um número", missing: "um número", test: (p) => /\d/.test(p) },
  {
    // Qualquer coisa que não seja letra, número ou espaço: ! @ # $ % & * . - _ etc.
    label: "Um caractere especial (! @ # $ % ...)",
    missing: "um caractere especial (como ! @ # $ %)",
    test: (p) => /[^\p{L}\p{N}\s]/u.test(p),
  },
];

/** O que falta na senha, numa frase só (a mesma do backend); null = a senha vale. */
export function passwordProblem(password: string): string | null {
  if (password.length > PASSWORD_MAX)
    return `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.`;
  const missing = PASSWORD_RULES.filter((r) => !r.test(password)).map((r) => r.missing);
  if (missing.length === 0) return null;
  const list =
    missing.length === 1
      ? missing[0]
      : `${missing.slice(0, -1).join(", ")} e ${missing[missing.length - 1]}`;
  return `A senha precisa ter ${list}.`;
}

/** Campo de senha nova nos formulários (React Hook Form + Zod). */
export const newPasswordField = z.string().superRefine((value, ctx) => {
  const problem = passwordProblem(value);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

/**
 * Tela em que quem teve a senha redefinida pela plataforma cria uma nova (decidido pelo usuário,
 * 2026-12-14). Até lá, o backend só libera o perfil e a troca de senha.
 */
export const CHANGE_PASSWORD_PATH = "/trocar-senha";

/**
 * A senha provisória que a plataforma põe (a mesma do backend, `PLATFORM_RESET_PASSWORD` em
 * `password-resets.service.ts`). A tela da troca a manda como senha atual: a pessoa acabou de entrar
 * com ela e só precisa digitar a nova.
 */
export const PLATFORM_RESET_PASSWORD = "SenhaDistribuidora123!";
