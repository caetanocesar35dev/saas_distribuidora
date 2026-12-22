import { expect, test } from "@playwright/test";
import { accessTokenOf, STATE } from "./session";
import { refillStock } from "./api";
import { goToStore, openStore, trackPageErrors } from "./helpers";

test.describe("transferência de estoque entre lojas e fornecedor completo", () => {
  test.use({ storageState: STATE.dono });

  test("transfere da Loja Centro para outra loja e aparece nas duas", async ({ page }) => {
    const errors = trackPageErrors(page);
    const storeId = await openStore(page, "Loja Centro");
    await refillStock(accessTokenOf("dono"), storeId);
    await goToStore(page, storeId, "/estoque");

    await page.getByRole("button", { name: "Transferir para outra loja" }).click();
    await page.waitForURL(/\/estoque\/transferir/);

    await page.getByRole("combobox", { name: /Loja de destino/ }).click();
    // a outra loja do dono (no seed, a Loja Norte; no banco local pode ser outra)
    const option = page.getByRole("option").first();
    const destino = (await option.textContent())!.trim();
    await option.click();

    // Produto SEM vasilhame (do seed): com casco, cada execução tiraria um casco da Loja Centro e
    // quebraria o teste de empréstimo de vasilhame.
    await page.getByLabel("Buscar produto por nome ou código de barras").fill("Cerveja Lata");
    await page.getByRole("button", { name: "Adicionar 1 unidade de Cerveja Lata 350ml" }).click();
    await expect(page.getByText(/de .* em estoque/).first()).toBeVisible();

    await page.getByLabel("Observação (opcional)").fill("reposição do teste");
    await page.getByRole("button", { name: "Transferir", exact: true }).click();
    await expect(
      page.getByRole("alertdialog").getByText(`entram em ${destino} agora`, { exact: false }),
    ).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Transferir" }).click();
    await expect(page.getByText(`Transferência para ${destino} feita.`)).toBeVisible();
    await page.waitForURL(/\/estoque$/);

    await page.getByRole("tab", { name: "Transferências" }).click();
    await expect(page.getByText(`Enviada para ${destino}`).first()).toBeVisible();
    await expect(page.getByText("reposição do teste").first()).toBeVisible();

    await page.getByRole("tab", { name: "Movimentações" }).click();
    await expect(page.getByText(`Para ${destino}`).first()).toBeVisible();

    const norte = await openStore(page, destino);
    await goToStore(page, norte, "/estoque");
    await page.getByRole("tab", { name: "Transferências" }).click();
    await expect(page.getByText("Recebida de Loja Centro").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("cadastro completo do fornecedor em Configurações", async ({ page }) => {
    const storeId = await openStore(page, "Loja Centro");
    await goToStore(page, storeId, "/configuracoes");
    const nome = `Fornecedor E2E ${Date.now() % 100000}`;

    await page.getByRole("button", { name: "Novo fornecedor" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome").fill(nome);
    await dialog.getByLabel("Telefone ou WhatsApp (opcional)").fill("8133334444");
    await dialog.getByLabel("Contato (opcional)").fill("Carlos");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Fornecedor cadastrado.")).toBeVisible();
    await expect(page.getByText(/Contato: Carlos/).first()).toBeVisible();

    await page.getByRole("button", { name: `Editar ${nome}` }).click();
    await expect(page.getByRole("dialog").getByLabel("Contato (opcional)")).toHaveValue("Carlos");
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  });
});
