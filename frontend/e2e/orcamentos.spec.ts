import { expect, test } from "@playwright/test";
import { goToStore, openStore, trackPageErrors } from "./helpers";
import { STATE } from "./session";

test.describe("orçamentos", () => {
  // O atendente faz tudo: criar, recusar, reabrir e transformar em venda.
  test.use({ storageState: STATE.funcionario });

  test("cria um orçamento, recusa, reabre e transforma em venda", async ({ page }) => {
    const errors = trackPageErrors(page);
    const storeId = await openStore(page, "Loja Centro");
    const contato = `Orçamento E2E ${Date.now() % 100000}`;

    // ---- novo orçamento pelo menu
    await goToStore(page, storeId, "/orcamentos");
    await page.getByRole("link", { name: "Novo orçamento" }).click();
    // Produto sem vasilhame: a venda no fim não depende de casco nem de cliente.
    await page.getByLabel("Buscar produto por nome ou código de barras").fill("Cerveja Lata");
    const add = page.getByRole("button", { name: "Adicionar 1 unidade de Cerveja Lata 350ml" });
    await add.click();
    await add.click();
    const quote = page.getByRole("complementary", { name: "Orçamento" });
    await expect(quote.getByRole("textbox", { name: "Quantidade de Cerveja Lata 350ml" })).toHaveValue("2");
    await quote.getByLabel("Nome de quem pediu (opcional)").fill(contato);
    await quote.getByLabel("Telefone (opcional)").fill("81999990000");
    await expect(quote.getByLabel("Telefone (opcional)")).toHaveValue("(81) 99999-0000");
    await quote.getByLabel("Observação (opcional)").fill("Entrega no sábado");
    await quote.getByRole("button", { name: "Salvar orçamento" }).click();

    // ---- detalhe
    await expect(page.getByText(/Orçamento nº \d+ salvo\./)).toBeVisible();
    await expect(page.getByRole("heading", { name: /Orçamento nº \d+/ })).toBeVisible();
    await expect(page.getByText("Aberto", { exact: true })).toBeVisible();
    await expect(page.getByText(contato)).toBeVisible();

    // imprimir ou enviar: o papel diz que não é fiscal e mostra a validade
    await page.getByRole("button", { name: "Imprimir ou enviar" }).click();
    const preview = page.frameLocator('iframe[title="Como o comprovante vai sair"]');
    await expect(preview.getByText("ORÇAMENTO", { exact: true })).toBeVisible();
    await expect(preview.getByText(/Válido até/)).toBeVisible();
    await expect(preview.getByText("NÃO É DOCUMENTO FISCAL")).toBeVisible();
    await page.keyboard.press("Escape");

    // ---- recusar e reabrir
    await page.getByRole("button", { name: "Recusado" }).click();
    await page.getByLabel("Motivo (opcional)").fill("Vai pensar");
    await page.getByRole("button", { name: "Marcar como recusado" }).click();
    await expect(page.getByText("Orçamento marcado como recusado.")).toBeVisible();
    await expect(page.getByText(/Recusado em .*: Vai pensar/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Transformar em venda" })).toHaveCount(0);

    await page.getByRole("button", { name: "Reabrir" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Reabrir" }).click();
    await expect(page.getByText("Orçamento reaberto.")).toBeVisible();

    // ---- transformar em venda: o PDV abre com o carrinho do orçamento
    await page.getByRole("button", { name: "Transformar em venda" }).click();
    await expect(page.getByText(/Transformando em venda o/)).toBeVisible();
    const cart = page.getByRole("complementary", { name: "Carrinho" });
    await expect(cart.getByRole("textbox", { name: "Quantidade de Cerveja Lata 350ml" })).toHaveValue("2");
    await cart.getByRole("button", { name: /Finalizar venda/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Concluir", exact: true }).click();
    await expect(page.getByText("Venda concluída")).toBeVisible();
    await page.getByRole("link", { name: "Ver venda" }).click();
    await expect(page.getByText(/Veio do/)).toBeVisible();

    // ---- o orçamento ficou como "Virou venda" e não vira venda de novo
    await page.getByRole("link", { name: /orçamento nº \d+/ }).click();
    await expect(page.getByText("Virou venda", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Transformar em venda" })).toHaveCount(0);
    await expect(page.getByText("Vendas deste orçamento")).toBeVisible();

    // ---- na lista, filtrando por situação
    await goToStore(page, storeId, "/orcamentos");
    await page.getByLabel("Situação do orçamento").click();
    await page.getByRole("option", { name: "Virou venda" }).click();
    await expect(page.getByRole("row").filter({ hasText: contato })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
