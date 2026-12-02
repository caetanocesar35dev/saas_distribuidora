-- Portal do representante (pedido do usuário, 2026-11-27): o representante ganha uma conta de acesso
-- (convite pela plataforma) para ver as indicações dele e manter a chave Pix. `pixKeyChangedAt`
-- marca quando ele mesmo trocou a chave, para a plataforma conferir antes de pagar.

-- AlterTable
ALTER TABLE "tb_sales_representatives" ADD COLUMN     "pixKeyChangedAt" TIMESTAMP(3),
ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "th_sales_representative_history" ADD COLUMN     "pixKeyChangedAt" TIMESTAMP(3),
ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "tb_sales_representatives_userId_key" ON "tb_sales_representatives"("userId");

-- AddForeignKey
ALTER TABLE "tb_sales_representatives" ADD CONSTRAINT "tb_sales_representatives_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tb_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
