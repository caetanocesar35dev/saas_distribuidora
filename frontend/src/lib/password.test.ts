import { describe, expect, it } from "vitest";
import {
  newPasswordField,
  PASSWORD_RULES,
  passwordProblem,
  PLATFORM_RESET_PASSWORD,
} from "./password";

describe("regra da senha nova (a mesma do backend)", () => {
  it("vale com 8+ caracteres, maiúscula, número e caractere especial", () => {
    expect(passwordProblem("Senha@123")).toBeNull();
    expect(passwordProblem("Ácido#99x")).toBeNull();
    expect(passwordProblem("Abcdef1.")).toBeNull();
  });

  it("diz exatamente o que falta, com o mesmo texto do backend", () => {
    expect(passwordProblem("Senha123")).toBe(
      "A senha precisa ter um caractere especial (como ! @ # $ %).",
    );
    expect(passwordProblem("senha@123")).toBe("A senha precisa ter uma letra maiúscula.");
    expect(passwordProblem("123456")).toBe(
      "A senha precisa ter no mínimo 8 caracteres, uma letra maiúscula e um caractere especial (como ! @ # $ %).",
    );
    expect(passwordProblem("Senha 123")).toMatch(/caractere especial/); // espaço não conta
    expect(passwordProblem(`Aa1!${"x".repeat(69)}`)).toMatch(/no máximo 72/);
  });

  it("a lista embaixo do campo marca cada item", () => {
    const done = (p: string) => PASSWORD_RULES.filter((r) => r.test(p)).map((r) => r.label);
    expect(done("")).toEqual([]);
    expect(done("abc1")).toEqual(["Um número"]);
    expect(done("Senha@123")).toHaveLength(4);
  });

  it("o campo do formulário recusa com a mensagem do que falta", () => {
    expect(newPasswordField.safeParse("Senha@123").success).toBe(true);
    const weak = newPasswordField.safeParse("senha123");
    expect(weak.success).toBe(false);
    expect(weak.error?.issues[0].message).toBe(
      "A senha precisa ter uma letra maiúscula e um caractere especial (como ! @ # $ %).",
    );
  });

  it("a senha provisória da plataforma passa na regra (o backend também confere)", () => {
    expect(passwordProblem(PLATFORM_RESET_PASSWORD)).toBeNull();
  });
});
