-- Comissão do representante em valor fixo por plano (decidido pelo usuário, 2026-11-27), no lugar do
-- percentual por representante: uma para quando o indicado assina e outra para quando ele compra o
-- sistema. A indicação guarda a compra que a confirmou.

-- AlterTable
ALTER TABLE "tb_plans" ADD COLUMN     "purchaseCommissionInCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "subscriptionCommissionInCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "tb_referrals" ADD COLUMN     "confirmedPurchaseId" TEXT;

-- AlterTable
ALTER TABLE "tb_sales_representatives" DROP COLUMN "commissionPercent";

-- AlterTable
ALTER TABLE "th_plan_history" ADD COLUMN     "purchaseCommissionInCents" INTEGER,
ADD COLUMN     "subscriptionCommissionInCents" INTEGER;

-- AlterTable
ALTER TABLE "th_referral_history" ADD COLUMN     "confirmedPurchaseId" TEXT;

-- AlterTable
ALTER TABLE "th_sales_representative_history" DROP COLUMN "commissionPercent";

-- AddForeignKey
ALTER TABLE "tb_referrals" ADD CONSTRAINT "tb_referrals_confirmedPurchaseId_fkey" FOREIGN KEY ("confirmedPurchaseId") REFERENCES "tb_plan_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Valores iniciais (decidido pelo usuário): meia mensalidade nas duas, que era a comissão padrão de
-- antes (50% do preço mensal). Depois do ALTER do histórico, para o trigger achar as colunas.
UPDATE "tb_plans"
SET "subscriptionCommissionInCents" = ROUND("priceInCents" * 0.5),
    "purchaseCommissionInCents" = ROUND("priceInCents" * 0.5),
    "modifierId" = 'system',
    "modifiedEndpoint" = 'migration:plan_commissions'
WHERE "priceInCents" > 0;
