import { expect, test } from "@playwright/test";
import { backend, seedCompany } from "./api";
import { accessTokenOf, STATE } from "./session";

interface PlanRow {
  id: string;
  name: string;
  priceInCents: number;
}
interface OrgRow {
  id: string;
  plan: { id: string };
}

test.describe("troca de plano pelo dono", () => {
  test.use({ storageState: STATE.dono });

  test("upgrade vale na hora; downgrade que não cabe fica apagado com o motivo", async ({
    page,
  }) => {
    const company = await seedCompany();
    const orgs = await backend<OrgRow[]>("GET", "/organizations/mine", { token: company.token });
    const originalPlanId = orgs.find((o) => o.id === company.organizationId)!.plan.id;
    const plans = await backend<PlanRow[]>("GET", "/plans");
    const basico = plans.find((p) => p.name === "Básico");
    test.skip(!basico, "Rode o seed para criar os planos (npm run db:seed:demo).");

    try {
      await page.goto(`/empresa/${company.companyId}/assinatura`);
      await expect(page.getByRole("heading", { name: "Planos", exact: true })).toBeVisible();
      // só a lista da troca de plano (a de "Comprar o sistema" tem os mesmos nomes)
      const plans = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Planos", exact: true }) });
      // o plano gratuito (o do teste) não é oferecido na troca
      await expect(plans.getByRole("listitem").filter({ hasText: /^Trial/ })).toHaveCount(0);

      // a empresa do seed tem 2 lojas: o Essencial (1 loja) não cabe
      const essencial = plans.getByRole("listitem").filter({ hasText: "Essencial" });
      await expect(essencial.getByRole("button")).toBeDisabled();
      await expect(essencial.getByText("Permite 1 loja(s) e você tem 2.")).toBeVisible();
      await expect(essencial.getByText("1 loja · até 7 funcionários")).toBeVisible();
      // o plano novo entre o Básico e o Profissional
      await expect(plans.getByRole("listitem").filter({ hasText: "Avançado" })).toContainText(
        "até 3 lojas · até 25 funcionários",
      );

      const card = plans.getByRole("listitem").filter({ hasText: "Básico" });
      await card.getByRole("button").click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Mudar de plano" }).click();
      await expect(page.getByText("Plano alterado para Básico.")).toBeVisible();
      await expect(card.getByText("Seu plano")).toBeVisible();
      // o uso do plano aparece em cima (o dono não conta como funcionário)
      await expect(page.getByText(/2 de 2 lojas · \d+ de 15 funcionários/)).toBeVisible();
    } finally {
      // volta ao plano de antes (pela plataforma, que pode pôr de volta no Trial)
      await backend("PATCH", `/platform/organizations/${company.organizationId}`, {
        token: accessTokenOf("admin"),
        body: { planId: originalPlanId },
      });
    }
  });

  test("comprar o sistema: o pedido aparece com o valor e o WhatsApp, e pode ser cancelado", async ({
    page,
  }) => {
    const company = await seedCompany();
    const plans = await backend<(PlanRow & { purchasePriceInCents: number | null })[]>(
      "GET",
      "/plans",
    );
    const basico = plans.find((p) => p.name === "Básico");
    test.skip(!basico?.purchasePriceInCents, "Rode o seed para pôr os preços únicos (npm run db:seed:demo).");

    await page.goto(`/empresa/${company.companyId}/assinatura`);
    const section = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Comprar o sistema (sem mensalidade)" }),
    });
    await expect(section).toBeVisible();
    // a empresa do seed tem 2 lojas: o Essencial (1 loja) não cabe na compra também
    await expect(
      section.getByRole("listitem").filter({ hasText: "Essencial" }).getByRole("button"),
    ).toBeDisabled();

    const card = section.getByRole("listitem").filter({ hasText: "Básico" });
    await expect(card).toContainText("pagamento único, para sempre");
    await card.getByRole("button", { name: "Quero comprar" }).click();
    const dialog = page.getByRole("alertdialog");
    // sem "Li e aceito" o pedido não sai
    await expect(dialog.getByRole("button", { name: "Fazer o pedido" })).toBeDisabled();
    await expect(dialog.getByRole("link", { name: "Termos de uso" })).toHaveAttribute(
      "href",
      "/termos#compra",
    );
    await dialog.getByRole("checkbox", { name: /Li e aceito os Termos de uso/ }).check();
    await dialog.getByRole("button", { name: "Fazer o pedido" }).click();
    await expect(page.getByText(/Pedido feito/).first()).toBeVisible();
    await expect(section.getByText("Pedido esperando pagamento:")).toBeVisible();
    await expect(section.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
      "href",
      /comprar%20o%20plano%20B%C3%A1sico/,
    );

    await section.getByRole("button", { name: "Cancelar pedido" }).click();
    await expect(page.getByText("Pedido cancelado.")).toBeVisible();
    await expect(section.getByText("Pedido esperando pagamento:")).toHaveCount(0);
  });
});

test.describe("compras na plataforma", () => {
  test.use({ storageState: STATE.admin });

  test("o pedido do dono aparece em Compras e o administrador cancela", async ({ page }) => {
    const company = await seedCompany();
    const plans = await backend<(PlanRow & { purchasePriceInCents: number | null })[]>(
      "GET",
      "/plans",
    );
    const basico = plans.find((p) => p.name === "Básico" && p.purchasePriceInCents);
    test.skip(!basico, "Rode o seed para pôr os preços únicos (npm run db:seed:demo).");
    // sem o aceite dos termos a API recusa o pedido
    await expect(
      backend("POST", `/organizations/${company.organizationId}/purchase`, {
        token: company.token,
        body: { planId: basico!.id },
      }),
    ).rejects.toThrow(/400/);
    await backend("POST", `/organizations/${company.organizationId}/purchase`, {
      token: company.token,
      body: { planId: basico!.id, acceptTerms: true },
    });

    await page.goto("/plataforma/compras");
    const row = page.getByRole("row").filter({ hasText: "Plano Básico" }).first();
    await expect(row).toContainText("Esperando pagamento");
    await expect(row).toContainText(/Aceitou os termos \(versão de/);
    await row.getByRole("button", { name: "Cancelar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar pedido" }).click();
    await expect(page.getByText("Pedido cancelado.")).toBeVisible();
  });

  test("Comissões: o administrador muda a comissão de um plano e ela fica salva", async ({
    page,
  }) => {
    const token = accessTokenOf("admin");
    const plans = await backend<
      (PlanRow & { subscriptionCommissionInCents: number; purchaseCommissionInCents: number })[]
    >("GET", "/platform/plans", { token });
    const basico = plans.find((p) => p.name === "Básico");
    test.skip(!basico, "Rode o seed para criar os planos (npm run db:seed:demo).");
    const original = basico!.subscriptionCommissionInCents;

    try {
      await page.goto("/plataforma/comissoes");
      // o plano gratuito (do teste) não paga comissão e não aparece
      await expect(page.getByRole("row").filter({ hasText: /^Trial/ })).toHaveCount(0);
      const row = page.getByRole("row").filter({ hasText: "Básico" });
      const save = row.getByRole("button", { name: "Salvar" });
      await expect(save).toBeDisabled(); // nada mudou ainda

      const input = row.getByLabel("Comissão quando assina o Básico");
      await input.fill("123,45");
      await expect(save).toBeEnabled();
      await save.click();
      await expect(page.getByText("Comissões do Básico salvas.")).toBeVisible();
      await expect(save).toBeDisabled();

      const after = await backend<{ id: string; subscriptionCommissionInCents: number }[]>(
        "GET",
        "/platform/plans",
        { token },
      );
      expect(after.find((p) => p.id === basico!.id)?.subscriptionCommissionInCents).toBe(12345);
      // a lista pública de planos nunca mostra a comissão
      const publicPlans = await backend<Record<string, unknown>[]>("GET", "/plans");
      expect(publicPlans[0]).not.toHaveProperty("subscriptionCommissionInCents");
    } finally {
      await backend("PATCH", `/platform/plans/${basico!.id}`, {
        token,
        body: { subscriptionCommissionInCents: original },
      });
    }
  });
});
