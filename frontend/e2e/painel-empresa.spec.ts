import { expect, test, type Page } from "@playwright/test";
import { seedCompany } from "./api";
import { trackPageErrors } from "./helpers";
import { STATE } from "./session";

/** O que foi mandado imprimir (o relatório imprime num quadro escondido). */
const prints = (page: Page) =>
  page.evaluate(() => (window as unknown as { __prints?: string[] }).__prints ?? []);

test("painel da empresa: o dono filtra lojas e datas e imprime o relatório", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: STATE.dono });
  await context.addInitScript(() => {
    window.print = () => {
      const top = window.top as unknown as { __prints?: string[] };
      top.__prints = [...(top.__prints ?? []), document.body.innerText];
    };
  });
  const page = await context.newPage();
  const errors = trackPageErrors(page);
  const { companyId, companyName, stores } = await seedCompany();
  // Fica só uma loja (a Loja Centro do seed, se existir); as outras saem da escolha.
  const keep = stores.find((s) => s.storeName === "Loja Centro") ?? stores[0];
  const others = stores.filter((s) => s.storeId !== keep.storeId);
  test.skip(others.length === 0, "a empresa do seed precisa de mais de uma loja");

  await page.goto(`/empresa/${companyId}`);
  await expect(page.getByRole("heading", { name: "Painel da empresa" })).toBeVisible();
  await expect(page.getByText(`${companyName} · todas as lojas juntas`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lucro bruto e lucro líquido" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Total da empresa/ })).toBeVisible();
  // começa em Este mês
  await expect(page.getByRole("button", { name: "Este mês" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // ---- uma loja só: desmarca as outras
  const storesButton = page.getByRole("button", { name: "Lojas", exact: true });
  await expect(storesButton).toHaveText("Todas as lojas");
  await storesButton.click();
  for (const other of others)
    await page.getByRole("menuitemcheckbox", { name: other.storeName, exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText(`${companyName} · ${keep.storeName}`)).toBeVisible();
  await expect(storesButton).toHaveText(keep.storeName);
  await expect(page.getByRole("row", { name: /Total das lojas escolhidas/ })).toBeVisible();
  const byStore = page.locator("section").filter({ hasText: "Por loja" }).last();
  await expect(byStore.getByRole("link", { name: keep.storeName, exact: true })).toBeVisible();
  for (const other of others)
    await expect(byStore.getByRole("link", { name: other.storeName, exact: true })).toHaveCount(0);

  // ---- atalho: Mês passado
  await page.getByRole("button", { name: "Mês passado" }).click();
  await expect(page.getByRole("button", { name: "Mês passado" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("heading", { name: "Mês passado", exact: true })).toBeVisible();

  // ---- datas soltas: o lucro usa os meses inteiros
  const from = page.getByLabel("De", { exact: true });
  const to = page.getByLabel("Até", { exact: true });
  await from.fill("2026-01-05");
  await to.fill("2026-02-20");
  await expect(
    page.getByRole("heading", { name: "De 05/01/2026 a 20/02/2026", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Faturamento e lucro recebido por dia/ }),
  ).toBeVisible();
  await expect(page.getByText(/usa os meses inteiros: de jan\/2026 a fev\/2026/)).toBeVisible();
  await expect(page.getByText("Despesas do período")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mês passado" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // ---- imprimir: sai o relatório com o mesmo filtro
  await page.getByRole("button", { name: "Imprimir relatório" }).click();
  await expect.poll(async () => (await prints(page)).length).toBe(1);
  const [paper] = await prints(page);
  expect(paper).toContain("Relatório da empresa");
  expect(paper).toContain("De 05/01/2026 a 20/02/2026");
  expect(paper).toContain(keep.storeName);
  expect(paper).toContain("Lucro bruto e lucro líquido");
  expect(paper).toContain("NÃO É DOCUMENTO FISCAL");

  // ---- sem os valores de lucro: a caixa desmarcada tira todo lucro do papel
  await page
    .getByRole("checkbox", { name: "Imprimir com o lucro bruto e o lucro líquido" })
    .click();
  await page.getByRole("button", { name: "Imprimir relatório" }).click();
  await expect.poll(async () => (await prints(page)).length).toBe(2);
  const noProfit = (await prints(page))[1];
  expect(noProfit).toContain("Sem os valores de lucro");
  expect(noProfit).toContain("Faturamento");
  expect(noProfit).not.toMatch(/lucro (bruto|líquido|recebido|vendido)/i);

  // ---- data apagada: avisa e não mostra números
  await from.fill("");
  await expect(page.getByText("Escolha as duas datas.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimir relatório" })).toBeDisabled();
  await page.getByRole("button", { name: "Este mês" }).click();

  // ---- todas as lojas de novo
  await storesButton.click();
  await page.getByRole("menuitem", { name: "Todas as lojas" }).click();
  await expect(page.getByText(`${companyName} · todas as lojas juntas`)).toBeVisible();

  expect(errors).toEqual([]);
  await context.close();
});
