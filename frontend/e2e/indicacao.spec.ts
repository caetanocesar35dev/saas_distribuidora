import { expect, test } from "@playwright/test";
import { backend, seedCompany, setSubscription, signupByApi } from "./api";
import { trackPageErrors } from "./helpers";
import { accessTokenOf, STATE } from "./session";

interface Referral {
  code: string;
  remainingMonths: number;
}

test.describe("programa de indicação", () => {
  test("o link de indicação preenche o código no cadastro", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/cadastro?ref=distri-7k2");
    await expect(page.getByLabel("Código de indicação (opcional)")).toHaveValue("DISTRI-7K2");
    // o link de cliente não marca a resposta; o do representante já vem marcado e dá para trocar
    await expect(page.locator('input[name="discoverySource"]:checked')).toHaveCount(0);
    await page.goto("/cadastro?ref=rafael-rep&via=representante");
    await expect(page.getByRole("radio", { name: "Representante" })).toBeChecked();
    await page.getByText("Instagram", { exact: true }).click();
    await expect(page.getByRole("radio", { name: "Instagram" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Representante" })).not.toBeChecked();
    await context.close();
  });

  test("dono indica: indicação pendente até o indicado pagar, depois ganha o desconto", async ({
    browser,
  }) => {
    const owner = await browser.newContext({ storageState: STATE.dono });
    const page = await owner.newPage();
    const errors = trackPageErrors(page);
    const company = await seedCompany();

    // ---- Indique e ganhe: o código e o link para compartilhar
    await page.goto(`/loja/${company.stores[0].storeId}`);
    await page.getByRole("button", { name: "Menu do usuário" }).click();
    await page.getByRole("menuitem", { name: "Indique e ganhe" }).click();
    await expect(page.getByRole("heading", { name: "Indique e ganhe" })).toBeVisible();
    // é um <a> com cara de botão (Base UI): o papel acessível é "button"
    await expect(page.getByRole("button", { name: /Compartilhar no WhatsApp/ })).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/\?text=/,
    );

    const before = await backend<Referral>(
      "GET",
      `/organizations/${company.organizationId}/referral`,
      { token: company.token },
    );
    await expect(page.getByText(before.code, { exact: true })).toBeVisible();

    // ---- alguém se cadastra com o código: aparece como aguardando o pagamento
    const name = `Indicada ${Date.now() % 1_000_000}`;
    const referred = await signupByApi(name, before.code);
    await page.reload();
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row.getByText("Aguardando o 1º pagamento")).toBeVisible();

    // ---- a plataforma põe o indicado em "Ativa" (= pagou): a indicação é confirmada
    await setSubscription(referred.id, "ACTIVE");
    await page.reload();
    await expect(row.getByText("Confirmada")).toBeVisible();

    const after = await backend<Referral>(
      "GET",
      `/organizations/${company.organizationId}/referral`,
      { token: company.token },
    );
    expect(after.remainingMonths).toBe(Math.min(before.remainingMonths + 1, 12));

    // ---- o selo de desconto ao lado do sino
    await page.getByRole("button", { name: "Desconto na mensalidade" }).click();
    // quem já tinha meses de 20% (regra antiga) vê os dois: "... com 20% e 1 mês com 30% de desconto"
    await expect(page.getByText(/(mês|meses) com (20|30)%/).first()).toBeVisible();

    expect(errors).toEqual([]);
    await owner.close();
  });

  test("plataforma: representante, comissão pelo plano e Pix enviado", async ({ browser }) => {
    const admin = await browser.newContext({ storageState: STATE.admin });
    const page = await admin.newPage();
    const errors = trackPageErrors(page);
    const stamp = Date.now() % 1_000_000;
    const code = `E2E-${stamp}`;
    const repName = `Representante Teste ${stamp}`;

    // ---- cadastra o representante pela tela
    await page.goto("/plataforma/representantes");
    await page.getByRole("button", { name: "Novo representante" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome").fill(repName);
    await dialog.getByLabel("Telefone (WhatsApp)").fill("81988887777");
    await dialog.getByLabel("Chave Pix").fill("representante@pix.com");
    await dialog.getByLabel("Código de indicação").fill(code);
    // a comissão não é do representante: é o valor fixo do plano (Plataforma › Comissões)
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("row").filter({ hasText: repName })).toBeVisible();

    // ---- alguém se cadastra com o código dele e paga um plano pago (o Trial não paga comissão)
    const name = `Via Representante ${stamp}`;
    const referred = await signupByApi(name, code);
    const plans = await backend<{ id: string; name: string }[]>("GET", "/plans");
    const basico = plans.find((p) => p.name === "Básico");
    test.skip(!basico, "Rode o seed para criar os planos (npm run db:seed:demo).");
    await backend("PATCH", `/platform/organizations/${referred.id}`, {
      token: accessTokenOf("admin"),
      body: { subscriptionStatus: "ACTIVE", planId: basico!.id },
    });

    // ---- no painel: confirmada, comissão a pagar; marca o Pix
    await page.goto("/plataforma/indicacoes");
    await page.getByRole("textbox", { name: "Buscar indicações" }).fill(name);
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row.getByText("Confirmada")).toBeVisible();
    await expect(row.getByText(repName)).toBeVisible();
    await expect(row.getByText("A pagar")).toBeVisible();
    await row.getByRole("button", { name: "Pix enviado" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Pix enviado" }).click();
    await expect(page.getByText("Comissão marcada como paga.")).toBeVisible();
    await expect(row.getByText(/Pago em/)).toBeVisible();

    // ---- o detalhe da organização mostra quem indicou
    // o nome aparece duas vezes na linha (organização indicada e o link do detalhe)
    await row.getByRole("link", { name }).first().click();
    await expect(page.getByText(`${repName} (representante)`)).toBeVisible();

    // ---- limpa: o representante sai (o código deixa de valer)
    await page.goto("/plataforma/representantes");
    await page.getByRole("button", { name: `Excluir ${repName}` }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Excluir representante" })
      .click();
    await expect(page.getByText("Representante excluído.")).toBeVisible();

    expect(errors).toEqual([]);
    await admin.close();
  });
});
