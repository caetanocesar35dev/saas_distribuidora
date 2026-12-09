import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { backend, seedCompany } from "./api";
import { goToStore, openStore, trackPageErrors } from "./helpers";
import { accessTokenOf, STATE } from "./session";

/** Conta as impressões em vez de abrir a janela do navegador (o cupom imprime num quadro escondido). */
async function countPrints(context: BrowserContext) {
  await context.addInitScript(() => {
    window.print = () => {
      const top = window.top as unknown as { __prints?: string[] };
      top.__prints = [...(top.__prints ?? []), document.body.innerText];
    };
  });
}
const prints = (page: Page) =>
  page.evaluate(() => (window as unknown as { __prints?: string[] }).__prints ?? []);

/** Faz uma venda em dinheiro pelo PDV, entregando R$ 100, e devolve o id. */
async function sell(page: Page, storeId: string): Promise<string> {
  await goToStore(page, storeId, "/pdv");
  await page.getByPlaceholder(/Passe o leitor/).fill("Refri");
  await page.locator("ul button", { hasText: "Refrigerante" }).first().click();
  await page.getByRole("button", { name: /Finalizar venda/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Dinheiro" }).click();
  await dialog.getByLabel("Valor recebido (para o troco)").fill("100");
  await dialog.getByRole("button", { name: "Concluir", exact: true }).click();
  await expect(page.getByText("Venda concluída")).toBeVisible();
  const href = await page.getByRole("link", { name: "Ver venda" }).getAttribute("href");
  return href!.split("/").pop()!;
}

test.describe("comprovante (não fiscal)", () => {
  test("atendente: imprime e manda a venda por WhatsApp; o papel não tem custo", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: STATE.funcionario });
    await countPrints(context);
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const { token } = await seedCompany();
    const storeId = await openStore(page, "Loja Centro");
    const saleId = await sell(page, storeId);
    try {
      // na hora: troco na tela e no papel
      const done = page.getByRole("dialog");
      await expect(done.getByText("Troco:")).toBeVisible();
      await done.getByRole("button", { name: "Imprimir" }).click();
      await expect.poll(async () => (await prints(page)).length).toBe(1);
      const [paper] = await prints(page);
      expect(paper).toContain("COMPROVANTE DE VENDA");
      expect(paper).toContain("NÃO É DOCUMENTO FISCAL");
      expect(paper).toContain("Troco");
      expect(paper).not.toMatch(/custo|lucro/i);
      await expect(done.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
        "href",
        /^https:\/\/wa\.me\/\?text=.*TOTAL/,
      );
      // a tela do sistema continua no lugar e o quadro de impressão não aparece
      await expect(done.getByText("Venda concluída")).toBeVisible();

      // segunda via, pelo histórico
      await goToStore(page, storeId, `/vendas/${saleId}`);
      await page.getByRole("button", { name: "Comprovante" }).click();
      const preview = page.frameLocator('iframe[title="Como o comprovante vai sair"]');
      await expect(preview.getByText("COMPROVANTE DE VENDA")).toBeVisible();
      await expect(preview.getByText("Troco")).toHaveCount(0);
    } finally {
      await backend("POST", `/stores/${storeId}/sales/${saleId}/cancel`, { token });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test("imprimir sozinho: liga neste computador e cada venda imprime uma vez", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    await countPrints(context);
    const page = await context.newPage();
    const token = accessTokenOf("dono");
    const storeId = await openStore(page, "Loja Centro");
    const ids: string[] = [];
    try {
      ids.push(await sell(page, storeId));
      expect(await prints(page)).toHaveLength(0);
      await page.getByRole("button", { name: "Configurar a impressão" }).click();
      const settings = page.getByRole("dialog", { name: "Impressão neste computador" });
      await settings.getByText("Imprimir sozinho ao concluir a venda").click();
      await settings.getByLabel("Largura da bobina").click();
      await page.getByRole("option", { name: "58 mm" }).click();
      await settings.getByRole("button", { name: "Pronto" }).click();

      ids.push(await sell(page, storeId));
      await expect.poll(async () => (await prints(page)).length).toBe(1);
      await page.waitForTimeout(800);
      expect(await prints(page)).toHaveLength(1);

      // a venda cancelada sai marcada na segunda via
      await backend("POST", `/stores/${storeId}/sales/${ids[1]}/cancel`, { token });
      await goToStore(page, storeId, `/vendas/${ids.pop()}`);
      await page.getByRole("button", { name: "Comprovante" }).click();
      await expect(
        page
          .frameLocator('iframe[title="Como o comprovante vai sair"]')
          .getByText("VENDA CANCELADA"),
      ).toBeVisible();
    } finally {
      for (const id of ids)
        await backend("POST", `/stores/${storeId}/sales/${id}/cancel`, { token });
    }
    await context.close();
  });

  test("caixas anteriores: comprovante do fechamento", async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    const page = await context.newPage();
    const token = accessTokenOf("dono");
    const storeId = await openStore(page, "Loja Centro");
    const history = await backend<{ data: { id: string }[] }>(
      "GET",
      `/stores/${storeId}/cash-register/history?limit=1`,
      { token },
    );
    test.skip(history.data.length === 0, "Nenhum caixa fechado nesta loja ainda.");
    await goToStore(page, storeId, `/caixa/${history.data[0].id}`);
    await page.getByRole("button", { name: "Comprovante" }).click();
    const preview = page.frameLocator('iframe[title="Como o comprovante vai sair"]');
    await expect(preview.getByText("FECHAMENTO DE CAIXA")).toBeVisible();
    await expect(preview.getByText("SALDO FINAL")).toBeVisible();
    await context.close();
  });

  test("pagamento de fiado: recibo com o que falta, e segunda via", async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    await countPrints(context);
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const { token, companyId } = await seedCompany();
    const storeId = await openStore(page, "Loja Centro");
    const products = await backend<{ data: { id: string; product: { name: string } }[] }>(
      "GET",
      `/stores/${storeId}/store-products?search=Refrigerante&limit=5`,
      { token },
    );
    const customer = await backend<{ id: string }>("POST", `/companies/${companyId}/customers`, {
      token,
      body: { name: `Cliente Recibo ${Date.now() % 1_000_000}`, phone: "81988887777" },
    });
    const sale = await backend<{ id: string; total: number }>("POST", `/stores/${storeId}/sales`, {
      token,
      body: {
        paymentMethod: "CREDIT_STORE",
        customerId: customer.id,
        items: [{ storeProductId: products.data[0].id, quantity: 2 }],
      },
    });
    const brl = (value: number) => value.toFixed(2).replace(".", ",");

    await goToStore(page, storeId, `/clientes/${customer.id}`);
    await page.getByRole("button", { name: "Receber pagamento" }).click();
    const pay = page.getByRole("dialog");
    await pay.getByLabel("Valor a abater").fill(brl(sale.total - 1));
    await pay.getByLabel("Valor entregue pelo cliente (opcional)").fill(brl(sale.total + 4));
    await pay.getByRole("button", { name: "Receber pagamento" }).click();
    await expect(pay.getByText("Devolva de troco:")).toContainText("5,00");
    await expect(pay.getByText("Ainda deve")).toContainText("1,00");
    await expect(pay.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/5581988887777\?text=/,
    );
    await pay.getByRole("button", { name: "Imprimir" }).click();
    await expect.poll(async () => (await prints(page)).length).toBe(1);
    expect((await prints(page))[0]).toContain("RECIBO DE PAGAMENTO");
    await pay.getByRole("button", { name: "Concluir" }).click();

    // a segunda via não diz quanto falta (a dívida já pode ter mudado)
    await page.getByRole("button", { name: "Comprovante" }).first().click();
    const preview = page.frameLocator('iframe[title="Como o comprovante vai sair"]');
    await expect(preview.getByText("VALOR PAGO")).toBeVisible();
    await expect(preview.getByText("Ainda deve")).toHaveCount(0);

    // quita o resto e apaga o cliente do teste
    await backend("POST", `/stores/${storeId}/customers/${customer.id}/payments`, {
      token,
      body: { amount: 1, paymentMethod: "PIX" },
    });
    await backend("DELETE", `/companies/${companyId}/customers/${customer.id}`, { token });
    expect(errors).toEqual([]);
    await context.close();
  });

  test("comanda: fechar abre a venda e imprime uma vez, sem repetir ao recarregar", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    await countPrints(context);
    await context.addInitScript(() => {
      localStorage.setItem("impressao-cupom", JSON.stringify({ width: 80, autoPrint: true }));
    });
    const page = await context.newPage();
    const { token } = await seedCompany();
    const storeId = await openStore(page, "Loja Centro");
    const products = await backend<{ data: { id: string }[] }>(
      "GET",
      `/stores/${storeId}/store-products?search=Refrigerante&limit=5`,
      { token },
    );
    const tab = await backend<{ id: string }>("POST", `/stores/${storeId}/command-tabs`, {
      token,
      body: { name: "Mesa Cupom" },
    });
    await backend("POST", `/stores/${storeId}/command-tabs/${tab.id}/items`, {
      token,
      body: { storeProductId: products.data[0].id, quantity: 1 },
    });
    await goToStore(page, storeId, `/comandas/${tab.id}`);
    await page.getByRole("button", { name: "Fechar comanda" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "PIX" }).click();
    await dialog.getByRole("button", { name: "Concluir", exact: true }).click();
    await page.waitForURL(/\/vendas\/[0-9a-f-]+$/);
    await expect.poll(async () => (await prints(page)).length).toBe(1);
    const saleId = page.url().split("/").pop()!;
    await page.reload();
    await expect(page.getByRole("button", { name: "Comprovante" })).toBeVisible();
    await page.waitForTimeout(800);
    expect(await prints(page)).toHaveLength(0);
    await backend("POST", `/stores/${storeId}/sales/${saleId}/cancel`, { token });
    await context.close();
  });
});
