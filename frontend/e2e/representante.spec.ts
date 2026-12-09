import { expect, test } from "@playwright/test";
import { backend, PASSWORD } from "./api";
import { trackPageErrors } from "./helpers";
import { accessTokenOf, EMAIL, STATE } from "./session";

interface PortalData {
  code: string;
  pixKey: string;
}
interface RepRow {
  id: string;
  code: string;
}

/** Representante de demonstração do seed (RAFAEL-REP, representante@exemplo.com). */
const DEMO_CODE = "RAFAEL-REP";

test.describe("portal do representante", () => {
  test("o representante entra e cai direto no portal", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/login");
    await page.fill("#email", EMAIL.representante);
    await page.fill("#password", PASSWORD);
    await page.click("button[type=submit]");
    await expect(page).toHaveURL(/\/representante$/, { timeout: 20_000 });
    await expect(page.getByText(DEMO_CODE, { exact: true })).toBeVisible();
    // o portal também fica no menu do usuário
    await page.getByRole("button", { name: "Menu do usuário" }).click();
    await expect(page.getByRole("menuitem", { name: "Portal do representante" })).toBeVisible();
    await context.close();
  });

  test("quem não é representante vê a área restrita", async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE.dono });
    const page = await context.newPage();
    await page.goto("/representante");
    await expect(page.getByRole("heading", { name: "Área restrita" })).toBeVisible();
    await context.close();
  });

  test("vê o código e as indicações, troca a chave Pix com a senha e a plataforma vê o aviso", async ({
    browser,
  }) => {
    const rep = await browser.newContext({ storageState: STATE.representante });
    const page = await rep.newPage();
    const errors = trackPageErrors(page);
    const adminToken = accessTokenOf("admin");
    const before = await backend<PortalData>("GET", "/representative", {
      token: accessTokenOf("representante"),
    });
    const reps = await backend<RepRow[]>("GET", "/platform/representatives", { token: adminToken });
    const demo = reps.find((r) => r.code === DEMO_CODE);
    test.skip(!demo, "Rode o seed para criar o representante de demonstração (npm run db:seed:demo).");

    try {
      await page.goto("/representante");
      await expect(page.getByRole("heading", { name: /^Olá, / })).toBeVisible();
      await expect(page.getByText(DEMO_CODE, { exact: true })).toBeVisible();
      // é um <a> com cara de botão (Base UI): o papel acessível é "button"
      await expect(page.getByRole("button", { name: /Divulgar no WhatsApp/ })).toHaveAttribute(
        "href",
        /^https:\/\/wa\.me\/\?text=.*RAFAEL-REP/,
      );
      await expect(
        page.getByRole("heading", { name: "Distribuidoras que usaram o seu código" }),
      ).toBeVisible();

      // ---- troca da chave: a senha errada fica no formulário; com a certa, grava
      const newKey = `e2e-${Date.now() % 1_000_000}@pix.com`;
      await page.getByRole("button", { name: "Trocar chave Pix" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Chave Pix nova").fill(newKey);
      await dialog.getByLabel("Sua senha").fill("senha-errada");
      await dialog.getByRole("button", { name: "Trocar a chave" }).click();
      await expect(dialog.getByText("Senha incorreta.")).toBeVisible();
      await dialog.getByLabel("Sua senha").fill(PASSWORD);
      await dialog.getByRole("button", { name: "Trocar a chave" }).click();
      await expect(page.getByText("Chave Pix alterada.")).toBeVisible();
      await expect(page.getByText(newKey)).toBeVisible();
      await expect(page.getByText(/Trocada por você em/)).toBeVisible();

      // ---- a plataforma vê o aviso antes de pagar
      const admin = await browser.newContext({ storageState: STATE.admin });
      const adminPage = await admin.newPage();
      await adminPage.goto("/plataforma/representantes");
      const row = adminPage.getByRole("row").filter({ hasText: DEMO_CODE });
      await expect(row.getByText(newKey)).toBeVisible();
      await expect(row.getByText(/Trocada pelo representante em/)).toBeVisible();
      await expect(row.getByText("Ativo")).toBeVisible();
      await admin.close();
    } finally {
      // volta a chave de antes pela plataforma (isso também apaga o aviso de troca)
      if (demo)
        await backend("PATCH", `/platform/representatives/${demo.id}`, {
          token: adminToken,
          body: { pixKey: before.pixKey },
        });
    }
    expect(errors).toEqual([]);
    await rep.close();
  });
});
