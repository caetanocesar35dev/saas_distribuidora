-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('ENTRY', 'ADJUSTMENT', 'TRANSFER_OUT', 'TRANSFER_IN');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BottleMovementType" ADD VALUE 'TRANSFER_OUT';
ALTER TYPE "BottleMovementType" ADD VALUE 'TRANSFER_IN';

-- AlterTable
ALTER TABLE "tb_bottle_movements" ADD COLUMN     "transferId" TEXT;

-- AlterTable
ALTER TABLE "tb_suppliers" ADD COLUMN     "cnpj" TEXT,
ADD COLUMN     "contactName" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "phone" TEXT;

-- AlterTable
ALTER TABLE "th_bottle_movement_history" ADD COLUMN     "transferId" TEXT;

-- AlterTable
ALTER TABLE "th_supplier_history" ADD COLUMN     "cnpj" TEXT,
ADD COLUMN     "contactName" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "tb_stock_transfers" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fromStoreId" TEXT NOT NULL,
    "toStoreId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_stock_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_stock_movements" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "stockAfter" INTEGER NOT NULL,
    "costPrice" DOUBLE PRECISION NOT NULL,
    "reason" TEXT,
    "transferId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "th_stock_transfer_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fromStoreId" TEXT NOT NULL,
    "toStoreId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_stock_transfer_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateTable
CREATE TABLE "th_stock_movement_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "stockAfter" INTEGER NOT NULL,
    "costPrice" DOUBLE PRECISION NOT NULL,
    "reason" TEXT,
    "transferId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_stock_movement_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateIndex
CREATE INDEX "tb_stock_transfers_companyId_idx" ON "tb_stock_transfers"("companyId");

-- CreateIndex
CREATE INDEX "tb_stock_transfers_fromStoreId_createdAt_idx" ON "tb_stock_transfers"("fromStoreId", "createdAt");

-- CreateIndex
CREATE INDEX "tb_stock_transfers_toStoreId_createdAt_idx" ON "tb_stock_transfers"("toStoreId", "createdAt");

-- CreateIndex
CREATE INDEX "tb_stock_movements_storeId_createdAt_idx" ON "tb_stock_movements"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "tb_stock_movements_storeProductId_createdAt_idx" ON "tb_stock_movements"("storeProductId", "createdAt");

-- CreateIndex
CREATE INDEX "tb_stock_movements_transferId_idx" ON "tb_stock_movements"("transferId");

-- CreateIndex
CREATE INDEX "ix_th_stock_transfer_history_vigente" ON "th_stock_transfer_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "ix_th_stock_movement_history_vigente" ON "th_stock_movement_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "tb_bottle_movements_transferId_idx" ON "tb_bottle_movements"("transferId");

-- AddForeignKey
ALTER TABLE "tb_bottle_movements" ADD CONSTRAINT "tb_bottle_movements_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "tb_stock_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_stock_transfers" ADD CONSTRAINT "tb_stock_transfers_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "tb_companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_stock_transfers" ADD CONSTRAINT "tb_stock_transfers_fromStoreId_fkey" FOREIGN KEY ("fromStoreId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_stock_transfers" ADD CONSTRAINT "tb_stock_transfers_toStoreId_fkey" FOREIGN KEY ("toStoreId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_stock_movements" ADD CONSTRAINT "tb_stock_movements_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_stock_movements" ADD CONSTRAINT "tb_stock_movements_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "tb_store_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_stock_movements" ADD CONSTRAINT "tb_stock_movements_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "tb_stock_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Auditoria e soft delete das tabelas novas (mesmo padrão da migration auditoria_triggers).
CREATE TRIGGER tr_auditoria_tb_stock_transfers
AFTER INSERT OR UPDATE ON "tb_stock_transfers"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_stock_transfer_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_stock_transfers
BEFORE DELETE ON "tb_stock_transfers"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();

CREATE TRIGGER tr_auditoria_tb_stock_movements
AFTER INSERT OR UPDATE ON "tb_stock_movements"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_stock_movement_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_stock_movements
BEFORE DELETE ON "tb_stock_movements"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();
