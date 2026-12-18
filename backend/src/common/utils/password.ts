import { registerDecorator } from 'class-validator';

/**
 * Regra da senha nova (decidido pelo usuário, 2026-12-14): no mínimo 8 caracteres, com pelo menos uma
 * letra maiúscula, um número e um caractere especial. Vale onde a senha é criada ou trocada (cadastro,
 * criar/redefinir pelo link do e-mail, Minha conta e o primeiro administrador). **Não** vale no login
 * nem onde se confirma a senha atual: as contas de antes da regra continuam entrando.
 *
 * A mesma regra fica em `frontend/src/lib/password.ts`: mudou aqui, mude lá.
 */
export const PASSWORD_MIN = 8;
/** O bcrypt só usa os primeiros 72 bytes. */
export const PASSWORD_MAX = 72;

const RULES: { test: (password: string) => boolean; missing: string }[] = [
  {
    test: (p) => p.length >= PASSWORD_MIN,
    missing: `no mínimo ${PASSWORD_MIN} caracteres`,
  },
  { test: (p) => /\p{Lu}/u.test(p), missing: 'uma letra maiúscula' },
  { test: (p) => /\d/.test(p), missing: 'um número' },
  {
    // Qualquer coisa que não seja letra, número ou espaço: ! @ # $ % & * . - _ etc.
    test: (p) => /[^\p{L}\p{N}\s]/u.test(p),
    missing: 'um caractere especial (como ! @ # $ %)',
  },
];

/** O que falta na senha, numa frase só; null = a senha vale. */
export function passwordProblem(password: string): string | null {
  if (password.length > PASSWORD_MAX)
    return `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.`;
  const missing = RULES.filter((r) => !r.test(password)).map((r) => r.missing);
  if (missing.length === 0) return null;
  const list =
    missing.length === 1
      ? missing[0]
      : `${missing.slice(0, -1).join(', ')} e ${missing[missing.length - 1]}`;
  return `A senha precisa ter ${list}.`;
}

/** Validação da senha nova nos DTOs (a mensagem diz exatamente o que falta). */
export function IsNewPassword() {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isNewPassword',
      target: object.constructor,
      propertyName,
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && passwordProblem(value) === null,
        defaultMessage: (args) =>
          typeof args?.value === 'string'
            ? (passwordProblem(args.value) ?? '')
            : 'Informe a senha.',
      },
    });
}
