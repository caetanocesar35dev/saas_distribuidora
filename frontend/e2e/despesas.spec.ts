import { expect, test } from "@playwright/test";
import { backend, seedCompany } from "./api";
import { goToStore, openStore, trackPageErrors } from "./helpers";
import { accessTokenOf, STATE } from "./session";

interface Row {
  id: string;
  name: string;
}
interface Line {
  id: string;
  name: string;
}
interface Payment {
  id: string;
  employeeName: string;
}

const stamp = () => Date.now() % 1_000_000;
/** Nome de pessoa só aceita letras: transforma o número em letras. */
const letters = (n: number) =>
  String(n)
    .split("")
    .map((d) => "abcdefghij"[Number(d)])
    .join("");
const month = () => new Date().toISOString().slice(0, 7);

test.describe("despesas, funcionários e diárias", () => {
  test("o dono lança uma conta da loja, muda o valor, encerra, exclui e reativa", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const name = `Conta e2e ${stamp()}`;
    const { token, companyId } = await seedCompany();

    const storeId = await openStore(page);
    try {
      await page.getByRole("link", { name: "Despesas", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Despesas", level: 1 })).toBeVisible();
      await expect(page.getByText("Lucro depois das despesas")).toBeVisible();

      await page.getByRole("button", { name: "Lançar despesa" }).click();
      let dialog = page.getByRole("dialog");
      await dialog.getByLabel("Nome").fill(name);
      await dialog.getByLabel("Valor por mês").fill("123,45");
      await dialog.getByRole("button", { name: "Salvar" }).click();
      const line = page.getByRole("listitem").filter({ hasText: name });
      await expect(line).toContainText("123,45");
      await expect(line).toContainText("valor deste mês");

      // repete no mês seguinte
      await page.getByRole("button", { name: "Próximo mês" }).click();
      await expect(line).toContainText("repetido de");
      await page.getByRole("button", { name: "Mês anterior" }).click();

      await page.getByRole("button", { name: `Mudar o valor de ${name}` }).click();
      dialog = page.getByRole("dialog");
      await dialog.getByLabel("Valor por mês").fill("200");
      await dialog.getByRole("button", { name: "Salvar" }).click();
      await expect(line).toContainText("200,00");

      await page.getByRole("button", { name: `Encerrar ${name}` }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Encerrar", exact: true })
        .click();
      await expect(line).toContainText("encerrada neste mês");

      await page.getByRole("button", { name: `Excluir ${name}` }).click();
      await page.getByRole("button", { name: "Excluir de todos os meses" }).click();
      await expect(page.getByText("Despesa excluída.")).toBeVisible();
      await page.getByText("Mostrar as excluídas").first().click();
      const deleted = page.getByRole("listitem").filter({ hasText: name });
      await deleted.getByRole("button", { name: "Reativar" }).click();
      await expect(page.getByText("Despesa reativada.")).toBeVisible();
      await expect(page.getByRole("button", { name: `Mudar o valor de ${name}` })).toBeVisible();

      // o Início mostra o resultado do mês
      await goToStore(page, storeId);
      await expect(page.getByText("Este mês, depois das despesas")).toBeVisible();
    } finally {
      const result = await backend<{ billLines: Line[] }>(
        "GET",
        `/companies/${companyId}/stores/${storeId}/result?month=${month()}`,
        { token },
      );
      for (const l of result.billLines.filter((b) => b.name === name))
        await backend("DELETE", `/companies/${companyId}/expenses/${l.id}`, { token });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test("o dono cadastra quem não tem acesso e anota salário e FGTS em %", async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const name = `Faxineira ${letters(stamp())}`;
    const { token, companyId, stores } = await seedCompany();
    const storeName = stores[0].storeName;
    try {
      await page.goto(`/empresa/${companyId}/equipe`);
      await page.getByRole("button", { name: "Cadastrar funcionário sem acesso" }).click();
      const form = page.getByRole("dialog");
      await form.getByLabel("Nome").fill(name);
      await form.getByLabel("Função (opcional)").fill("Faxineira");
      await form.getByLabel("Onde trabalha").click();
      await page.getByRole("option", { name: storeName, exact: true }).click();
      await form.getByRole("button", { name: "Salvar" }).click();
      const row = page.getByRole("listitem").filter({ hasText: name });
      await expect(row).toContainText(`${storeName} · Recebe por mês`);

      await row.getByRole("button", { name: "Salário e custos" }).click();
      const costs = page.getByRole("dialog", { name: `Salário e custos de ${name}` });
      await costs.getByRole("button", { name: "Lançar salário" }).click();
      const salary = page.getByRole("dialog", { name: "Lançar salário" });
      await salary.getByLabel("Valor por mês").fill("1000");
      await salary.getByRole("button", { name: "Salvar" }).click();
      await expect(costs).toContainText(`Pesa na loja ${storeName}.`);

      await costs.getByRole("button", { name: "Adicionar custo" }).click();
      const cost = page.getByRole("dialog", { name: "Adicionar custo" });
      await cost.getByLabel("Nome").fill("FGTS");
      // a porcentagem conhecida já vem sugerida
      await expect(cost.getByLabel("Porcentagem do salário")).toHaveValue("8");
      await cost.getByRole("button", { name: "Salvar" }).click();
      await expect(costs).toContainText("8% do salário");
      await expect(costs).toContainText(/Total do mês: R\$\s1\.080,00/);
      await page.keyboard.press("Escape");

      // aparece no painel da empresa e na loja
      await page.goto(`/empresa/${companyId}`);
      await expect(page.getByRole("heading", { name: "Lucro depois das despesas" })).toBeVisible();
      await expect(page.getByRole("row", { name: /Total da empresa/ })).toBeVisible();
    } finally {
      const list = await backend<Row[]>("GET", `/companies/${companyId}/employees`, { token });
      for (const e of list.filter((x) => x.name === name)) {
        const view = await backend<{ lines: Line[] }>(
          "GET",
          `/companies/${companyId}/employees/${e.id}/costs`,
          { token },
        );
        for (const l of view.lines)
          await backend("DELETE", `/companies/${companyId}/expenses/${l.id}`, { token });
        await backend("DELETE", `/companies/${companyId}/employees/${e.id}`, { token });
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test("o gerente só vê as diárias: cadastra o diarista, paga com o caixa e cancela", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: STATE.gerente });
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const name = `Ajudante ${letters(stamp())}`;
    const token = accessTokenOf("gerente");
    const storeId = await openStore(page);
    try {
      // dinheiro no caixa para a sangria caber
      await backend("POST", `/stores/${storeId}/cash-register/movements`, {
        token,
        body: { type: "IN", amount: 100, description: "e2e diária" },
      });
      await expect(page.getByRole("link", { name: "Despesas", exact: true })).toHaveCount(0);
      await page.getByRole("link", { name: "Diárias", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Diárias", level: 1 })).toBeVisible();
      await expect(page.getByText("Contas da loja")).toHaveCount(0);
      await expect(page.getByText("Lucro depois das despesas")).toHaveCount(0);

      await page.getByRole("button", { name: "Diaristas" }).click();
      let dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Cadastrar diarista" }).click();
      await dialog.getByLabel("Nome").fill(name);
      await dialog.getByLabel("Valor combinado da diária (opcional)").fill("75");
      await dialog.getByRole("button", { name: "Salvar" }).click();
      await expect(dialog.getByText(name)).toBeVisible();
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Lançar diária" }).click();
      dialog = page.getByRole("dialog");
      await dialog.getByLabel("Quem trabalhou").click();
      await page.getByRole("option", { name: new RegExp(name) }).click();
      await expect(dialog.getByLabel("Valor pago")).toHaveValue("75,00");
      await dialog.getByText("Paguei com dinheiro do caixa").click();
      await dialog.getByRole("button", { name: "Lançar diária" }).click();
      const row = page.getByRole("listitem").filter({ hasText: name });
      await expect(row).toContainText("75,00");
      await expect(row).toContainText("Saiu do caixa");

      // o caixa mostra a saída sem o nome da pessoa
      await goToStore(page, storeId, "/caixa");
      await expect(page.getByText("Pagamento de diária").first()).toBeVisible();

      await goToStore(page, storeId, "/despesas");
      await row.getByRole("button", { name: /Cancelar a diária de/ }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar a diária" }).click();
      await expect(page.getByText("Diária cancelada.")).toBeVisible();
      await expect(row).toHaveCount(0);
      await page.getByText("Mostrar as canceladas").click();
      await expect(row.getByRole("button", { name: "Reativar" })).toBeVisible();
    } finally {
      const payments = await backend<Payment[]>("GET", `/stores/${storeId}/daily-payments`, {
        token,
      });
      for (const p of payments.filter((x) => x.employeeName === name))
        await backend("DELETE", `/stores/${storeId}/daily-payments/${p.id}`, { token });
      const workers = await backend<Row[]>("GET", `/stores/${storeId}/daily-workers`, { token });
      for (const w of workers.filter((x) => x.name === name))
        await backend("DELETE", `/stores/${storeId}/daily-workers/${w.id}`, { token });
      await backend("POST", `/stores/${storeId}/cash-register/movements`, {
        token,
        body: { type: "OUT", amount: 100, description: "e2e diária" },
      });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test("o atendente não vê o item nem abre a página", async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE.funcionario });
    const page = await context.newPage();
    // a primeira loja a que o atendente tem acesso
    const [{ stores }] = await backend<{ stores: { storeName: string }[] }[]>(
      "GET",
      "/me/memberships",
      { token: accessTokenOf("funcionario") },
    );
    const storeId = await openStore(page, stores[0].storeName);
    await expect(page.getByRole("link", { name: "Diárias", exact: true })).toHaveCount(0);
    await goToStore(page, storeId, "/despesas");
    await expect(page.getByText("Você não tem permissão para ver esta página")).toBeVisible();
    await context.close();
  });
});
