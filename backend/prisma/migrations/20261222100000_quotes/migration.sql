-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('OPEN', 'REJECTED', 'CONVERTED');

-- AlterTable
ALTER TABLE "tb_sales" ADD COLUMN     "quoteId" TEXT;

-- AlterTable
ALTER TABLE "th_sale_history" ADD COLUMN     "quoteId" TEXT;

-- CreateTable
CREATE TABLE "tb_quotes" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "customerId" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "userId" TEXT,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'OPEN',
    "rejectedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_quote_items" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "packs" INTEGER NOT NULL DEFAULT 0,
    "packSize" INTEGER,
    "price" DOUBLE PRECISION NOT NULL,
    "packPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_quote_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "th_quote_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "customerId" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "userId" TEXT,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "discount" DOUBLE PRECISION NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "status" "QuoteStatus" NOT NULL,
    "rejectedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_quote_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateTable
CREATE TABLE "th_quote_item_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "packs" INTEGER NOT NULL,
    "packSize" INTEGER,
    "price" DOUBLE PRECISION NOT NULL,
    "packPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_quote_item_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateIndex
CREATE INDEX "tb_quotes_customerId_idx" ON "tb_quotes"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "tb_quotes_storeId_number_key" ON "tb_quotes"("storeId", "number");

-- CreateIndex
CREATE INDEX "tb_quote_items_quoteId_idx" ON "tb_quote_items"("quoteId");

-- CreateIndex
CREATE INDEX "ix_th_quote_history_vigente" ON "th_quote_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "ix_th_quote_item_history_vigente" ON "th_quote_item_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "tb_sales_quoteId_idx" ON "tb_sales"("quoteId");

-- AddForeignKey
ALTER TABLE "tb_sales" ADD CONSTRAINT "tb_sales_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "tb_quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_quotes" ADD CONSTRAINT "tb_quotes_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_quotes" ADD CONSTRAINT "tb_quotes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "tb_customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_quotes" ADD CONSTRAINT "tb_quotes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tb_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_quote_items" ADD CONSTRAINT "tb_quote_items_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "tb_quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_quote_items" ADD CONSTRAINT "tb_quote_items_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "tb_store_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Auditoria e soft delete das tabelas novas (mesmo padrão da migration auditoria_triggers).
CREATE TRIGGER tr_auditoria_tb_quotes
AFTER INSERT OR UPDATE ON "tb_quotes"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_quote_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_quotes
BEFORE DELETE ON "tb_quotes"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();

CREATE TRIGGER tr_auditoria_tb_quote_items
AFTER INSERT OR UPDATE ON "tb_quote_items"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_quote_item_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_quote_items
BEFORE DELETE ON "tb_quote_items"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();
