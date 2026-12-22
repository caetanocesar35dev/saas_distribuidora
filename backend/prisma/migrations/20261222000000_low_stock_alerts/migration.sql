-- AlterTable
ALTER TABLE "tb_memberships" ADD COLUMN     "lowStockEmail" BOOLEAN;

-- AlterTable
ALTER TABLE "tb_store_products" ADD COLUMN     "lowStockNotifiedAt" TIMESTAMP(3),
ADD COLUMN     "minStock" INTEGER;

-- AlterTable
ALTER TABLE "tb_stores" ADD COLUMN     "lowStockThreshold" INTEGER NOT NULL DEFAULT 20;

-- AlterTable
ALTER TABLE "th_membership_history" ADD COLUMN     "lowStockEmail" BOOLEAN;

-- AlterTable
ALTER TABLE "th_store_history" ADD COLUMN     "lowStockThreshold" INTEGER NOT NULL DEFAULT 20;

-- AlterTable
ALTER TABLE "th_store_product_history" ADD COLUMN     "lowStockNotifiedAt" TIMESTAMP(3),
ADD COLUMN     "minStock" INTEGER;

