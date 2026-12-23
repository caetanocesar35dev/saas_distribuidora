import { expect, test } from "@playwright/test";
import { trackPageErrors } from "./helpers";
import { STATE } from "./session";

test.describe("painel e administradores da plataforma", () => {
  test.use({ storageState: STATE.admin });

  test("painel: números, gráficos, filtro por mês e intervalo, e estados", async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.goto("/plataforma");
    await page.waitForURL(/\/plataforma\/painel/);
    await expect(page.getByRole("heading", { name: "Painel", level: 1 })).toBeVisible();
    await expect(page.getByText("Receita mensal estimada")).toBeVisible();
    for (const title of [
      "Cadastros e primeiros pagamentos",
      "Cancelamentos",
      "Como conheceram o sistema",
      "Situação das distribuidoras",
      "Onde estão as distribuidoras",
      "De onde vieram os cadastros",
      "Representantes",
      "Quem está usando",
    ])
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();

    const pick = async (option: string) => {
      await page.getByLabel("Período").click();
      await page.getByRole("option", { name: option, exact: true }).click();
    };
    await pick("Últimos 3 meses");
    await expect(page.getByLabel("Período")).toContainText("3 meses");
    await expect(page.getByText(/Distribuidoras que se cadastraram de/)).toBeVisible();

    // um mês: as setas andam e o mês que vem não dá para escolher
    await pick("Um mês");
    await expect(page.getByRole("button", { name: "Próximo mês" })).toBeDisabled();
    await page.getByRole("button", { name: "Mês anterior" }).click();
    await expect(page.getByText("Cadastradas no período")).toBeVisible();
    await expect(page.getByText(/Distribuidoras que se cadastraram em /)).toBeVisible();

    // intervalo: pede uma data e recusa o invertido
    await pick("Intervalo de datas");
    await expect(page.getByText("Escolha pelo menos uma das datas.")).toBeVisible();
    await page.getByLabel("De", { exact: true }).fill("2026-11-10");
    await page.getByLabel("Até", { exact: true }).fill("2026-11-01");
    await expect(page.getByText("A data inicial não pode ser depois da final.")).toBeVisible();
    await page.getByLabel("Até", { exact: true }).fill("2026-11-20");
    await expect(page.getByText("de 10/11/2026 a 20/11/2026")).toBeVisible();
    await expect(page.getByText("Cadastradas no período")).toBeVisible();

    await pick("Todo o período");
    await expect(page.getByText("Todas as distribuidoras, desde o começo.")).toBeVisible();

    // clicar num estado mostra as cidades dele
    const state = page.locator("button[aria-pressed]").first();
    const name = (await state.textContent())!;
    await state.click();
    await expect(page.getByRole("heading", { name: `Cidades de ${name}` })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("administradores: a conta principal é protegida e mudar exige o PIN", async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.goto("/plataforma/administradores");
    await expect(page.getByRole("heading", { name: "Administradores", level: 1 })).toBeVisible();
    const main = page.getByRole("listitem").filter({ hasText: "Conta principal" });
    await expect(main).toBeVisible();
    await expect(main.getByRole("button", { name: "Tirar acesso" })).toHaveCount(0);

    const add = page.getByRole("button", { name: "Adicionar" });
    // sem PLATFORM_ADMIN_PIN no .env do backend, a tela explica e não deixa mudar
    if (await page.getByText("PLATFORM_ADMIN_PIN").isVisible()) {
      await expect(add).toBeDisabled();
    } else {
      await add.click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Nome").fill("Sócio de Teste");
      await dialog.getByLabel("E-mail").fill("socio.e2e@exemplo.com");
      await dialog.getByLabel("PIN", { exact: true }).fill("12");
      await expect(dialog.getByRole("button", { name: "Enviar o código" })).toBeDisabled();
    }
    expect(errors).toEqual([]);
  });

  test("em Usuários, não dá para desativar um administrador", async ({ page }) => {
    await page.goto("/plataforma/usuarios");
    await page.getByLabel("Buscar usuários").fill("admin@plataforma.com");
    const row = page.getByRole("row", { name: /admin@plataforma.com/ });
    await expect(row).toBeVisible();
    await expect(row.getByText("Administrador", { exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "Desativar" })).toHaveCount(0);
    // a senha de quem é da plataforma também não é redefinida por aqui
    await expect(row.getByRole("button", { name: "Redefinir senha" })).toHaveCount(0);
  });

  test("em Usuários, redefinir a senha explica o passo a passo antes de mandar o código", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await page.goto("/plataforma/usuarios");
    await page.getByLabel("Buscar usuários").fill("funcionario@exemplo.com");
    const row = page.getByRole("row", { name: /funcionario@exemplo.com/ });
    await row.getByRole("button", { name: "Redefinir senha" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Redefinir a senha de/)).toBeVisible();
    await expect(dialog.getByText(/perdeu o acesso ao e-mail/)).toBeVisible();
    await expect(dialog.getByText(/obrigada a criar uma senha nova/)).toBeVisible();
    // Não manda o código: ele iria por e-mail de verdade (o fluxo inteiro é testado no backend).
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test("painel: imprime o relatório com o período escolhido", async ({ browser }) => {
  const context = await browser.newContext({ storageState: STATE.admin });
  await context.addInitScript(() => {
    window.print = () => {
      const top = window.top as unknown as { __prints?: string[] };
      top.__prints = [...(top.__prints ?? []), document.body.innerText];
    };
  });
  const page = await context.newPage();
  const errors = trackPageErrors(page);
  const prints = () =>
    page.evaluate(() => (window as unknown as { __prints?: string[] }).__prints ?? []);
  await page.goto("/plataforma/painel");
  const print = page.getByRole("button", { name: "Imprimir relatório" });
  await expect(print).toBeEnabled();
  await print.click();
  await expect.poll(async () => (await prints()).length).toBe(1);
  let printed = (await prints())[0];
  expect(printed).toContain("Relatório da plataforma");
  expect(printed).toContain("Todo o período");
  expect(printed).toContain("Receita mensal estimada");
  expect(printed).toContain("Representantes");

  await page.getByLabel("Período").click();
  await page.getByRole("option", { name: "Intervalo de datas", exact: true }).click();
  // sem datas, não dá para imprimir
  await expect(print).toBeDisabled();
  await page.getByLabel("De", { exact: true }).fill("2026-11-10");
  await page.getByLabel("Até", { exact: true }).fill("2026-11-20");
  await expect(page.getByText("de 10/11/2026 a 20/11/2026")).toBeVisible();
  await expect(print).toBeEnabled();
  await print.click();
  await expect.poll(async () => (await prints()).length).toBe(2);
  printed = (await prints())[1];
  expect(printed).toContain("De 10/11/2026 a 20/11/2026");
  expect(printed).toContain("Cadastradas no período");
  expect(errors).toEqual([]);
  await context.close();
});

test("quem não é da plataforma não abre o painel", async ({ browser }) => {
  const context = await browser.newContext({ storageState: STATE.dono });
  const page = await context.newPage();
  await page.goto("/plataforma/painel");
  await expect(page.getByRole("heading", { name: "Área restrita" })).toBeVisible();
  await context.close();
});
