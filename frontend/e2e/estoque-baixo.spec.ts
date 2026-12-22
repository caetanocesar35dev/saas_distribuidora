import { expect, test } from "@playwright/test";
import { STATE } from "./session";
import { goToStore, openStore, trackPageErrors } from "./helpers";

test.describe("estoque baixo: mínimo da loja, mínimo do produto e aviso por e-mail", () => {
  test.use({ storageState: STATE.dono });

  test("o dono muda o mínimo da loja e liga e desliga o e-mail em Configurações", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    const storeId = await openStore(page, "Loja Centro");
    await goToStore(page, storeId, "/configuracoes");

    const card = page.getByRole("region", { name: "Estoque baixo" });
    const threshold = card.getByLabel("Estoque mínimo da loja (unidades)");
    await threshold.fill("15");
    await card.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Estoque mínimo da loja salvo.")).toBeVisible();
    await expect(threshold).toHaveValue("15");

    const toggle = card.getByRole("switch");
    const wasOn = (await toggle.getAttribute("aria-checked")) === "true";
    await toggle.click();
    await expect(
      page.getByText(
        wasOn ? "Aviso de estoque baixo desligado." : "Aviso de estoque baixo ligado.",
      ),
    ).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", wasOn ? "true" : "false");

    // volta ao padrão para não mexer nos outros testes
    await threshold.fill("20");
    await card.getByRole("button", { name: "Salvar" }).click();
    await expect(threshold).toHaveValue("20");
    expect(errors).toEqual([]);
  });

  test("o mínimo próprio do produto aparece no Estoque e volta ao da loja", async ({ page }) => {
    const errors = trackPageErrors(page);
    const storeId = await openStore(page, "Loja Centro");
    await goToStore(page, storeId, "/estoque");

    const row = page
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name: "Mais ações" }) })
      .first();
    await row.getByRole("button", { name: "Mais ações" }).click();
    await page.getByRole("menuitem", { name: "Estoque mínimo" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Vale o mínimo da loja: 20")).toBeVisible();
    await dialog.getByLabel("Estoque mínimo deste produto (unidades)").fill("5");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Estoque mínimo salvo.")).toBeVisible();
    await expect(row.getByText("mín. 5")).toBeVisible();

    await row.getByRole("button", { name: "Mais ações" }).click();
    await page.getByRole("menuitem", { name: "Estoque mínimo" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Usar o mínimo da loja" }).click();
    await expect(page.getByText("O produto volta a usar o mínimo da loja.")).toBeVisible();
    await expect(row.getByText("mín. 5")).toHaveCount(0);

    await page.getByRole("tab", { name: "Estoque baixo" }).click();
    await expect(page.getByText(/Produtos com o estoque no mínimo ou abaixo/)).toBeVisible();
    expect(errors).toEqual([]);
  });
});
