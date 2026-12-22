-- "Li e aceito" os termos ao pedir a compra do sistema: grava quando e qual versão (decidido pelo usuário, 2026-12-18).

-- AlterTable
ALTER TABLE "tb_plan_purchases" ADD COLUMN     "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "termsVersion" TEXT;

-- AlterTable
ALTER TABLE "th_plan_purchase_history" ADD COLUMN     "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "termsVersion" TEXT;
