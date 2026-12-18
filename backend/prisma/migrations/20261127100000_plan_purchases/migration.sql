-- Comprar o sistema em vez de assinar (decidido pelo usuário, 2026-11-27): preço único do plano e os
-- pedidos de compra. Os preços únicos de cada plano vêm do seed (syncPlans).

-- CreateEnum
CREATE TYPE "PlanPurchaseStatus" AS ENUM ('PENDING', 'PAID', 'CANCELED');

-- AlterTable
ALTER TABLE "tb_plans" ADD COLUMN     "purchasePriceInCents" INTEGER;

-- AlterTable
ALTER TABLE "th_plan_history" ADD COLUMN     "purchasePriceInCents" INTEGER;

-- CreateTable
CREATE TABLE "tb_plan_purchases" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "fromPlanId" TEXT,
    "amountInCents" INTEGER NOT NULL,
    "status" "PlanPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_plan_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "th_plan_purchase_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "fromPlanId" TEXT,
    "amountInCents" INTEGER NOT NULL,
    "status" "PlanPurchaseStatus" NOT NULL,
    "requestedById" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_plan_purchase_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateIndex
CREATE INDEX "tb_plan_purchases_organizationId_idx" ON "tb_plan_purchases"("organizationId");

-- CreateIndex
CREATE INDEX "tb_plan_purchases_status_idx" ON "tb_plan_purchases"("status");

-- CreateIndex
CREATE INDEX "ix_th_plan_purchase_history_vigente" ON "th_plan_purchase_history"("id", "historyEnd");

-- AddForeignKey
ALTER TABLE "tb_plan_purchases" ADD CONSTRAINT "tb_plan_purchases_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "tb_organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_plan_purchases" ADD CONSTRAINT "tb_plan_purchases_planId_fkey" FOREIGN KEY ("planId") REFERENCES "tb_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_plan_purchases" ADD CONSTRAINT "tb_plan_purchases_fromPlanId_fkey" FOREIGN KEY ("fromPlanId") REFERENCES "tb_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_plan_purchases" ADD CONSTRAINT "tb_plan_purchases_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "tb_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Auditoria e soft delete da tabela nova (mesmo padrão da migration auditoria_triggers).
CREATE TRIGGER tr_auditoria_tb_plan_purchases
AFTER INSERT OR UPDATE ON "tb_plan_purchases"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_plan_purchase_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_plan_purchases
BEFORE DELETE ON "tb_plan_purchases"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();

