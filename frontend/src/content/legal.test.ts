import { afterEach, describe, expect, it, vi } from "vitest";
import { legalOperator, privacySections, termsSections } from "./legal";

describe("dados de quem opera o sistema (variáveis LEGAL_*)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sem variável, o campo aparece entre colchetes", () => {
    vi.stubEnv("LEGAL_OPERATOR_NAME", "");
    vi.stubEnv("LEGAL_OPERATOR_CNPJ", "");
    vi.stubEnv("LEGAL_CONTACT_EMAIL", "  ");
    vi.stubEnv("LEGAL_FORUM", "");
    expect(legalOperator()).toEqual({
      name: "[NOME DA EMPRESA RESPONSÁVEL PELO SISTEMA]",
      cnpj: "[CNPJ]",
      email: "[E-MAIL DE CONTATO E DO ENCARREGADO DE DADOS]",
      forum: "[CIDADE/UF]",
    });
  });

  it("usa os valores do ambiente nos textos, com o CNPJ formatado", () => {
    vi.stubEnv("LEGAL_OPERATOR_NAME", "Sistema Bebidas LTDA");
    vi.stubEnv("LEGAL_OPERATOR_CNPJ", "12abc34501de35");
    vi.stubEnv("LEGAL_CONTACT_EMAIL", "dpo@exemplo.com");
    vi.stubEnv("LEGAL_FORUM", "Recife/PE");
    expect(legalOperator().cnpj).toBe("12.ABC.345/01DE-35");

    const terms = termsSections()
      .flatMap((s) => s.paragraphs)
      .join(" ");
    expect(terms).toContain("Sistema Bebidas LTDA (CNPJ 12.ABC.345/01DE-35)");
    expect(terms).toContain("foro da comarca de Recife/PE");
    expect(terms).not.toContain("[");
    const privacy = privacySections()
      .flatMap((s) => s.paragraphs)
      .join(" ");
    expect(privacy).toContain("dpo@exemplo.com");
    expect(privacy).not.toContain("[");
  });
});

describe("prazos prometidos nos termos (decididos pelo usuário)", () => {
  const terms = termsSections()
    .flatMap((s) => s.paragraphs)
    .join(" ");

  it("desistência da compra em 7 dias, reajuste com 30 e encerramento com 90 dias de aviso", () => {
    expect(terms).toContain("desistir da compra em até 7 dias");
    expect(terms).toContain("pelo menos 30 dias de antecedência");
    expect(terms).toContain("pelo menos 90 dias de antecedência");
  });

  it("explica a compra do sistema e a senha provisória do suporte", () => {
    expect(termsSections().map((s) => s.title)).toContain("4. Compra do sistema (pagamento único)");
    expect(terms).toContain("senha por uma provisória");
  });
});
