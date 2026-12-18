-- Planos limitados por lojas e funcionários (decidido pelo usuário, 2026-11-27), no lugar de
-- empresas e lojas por empresa: a assinatura passa a ter uma só empresa. Os valores novos de cada
-- plano vêm do seed (syncPlans); aqui o limite de lojas por empresa vira o limite de lojas.

-- AlterTable
ALTER TABLE "tb_plans" ADD COLUMN     "maxEmployees" INTEGER,
ADD COLUMN     "maxStores" INTEGER;

-- AlterTable
ALTER TABLE "th_plan_history" ADD COLUMN     "maxEmployees" INTEGER,
ADD COLUMN     "maxStores" INTEGER;

-- O histórico guarda o mesmo valor com o nome novo (é a mesma coluna renomeada).
UPDATE "th_plan_history" SET "maxStores" = "maxStoresPerCompany";

UPDATE "tb_plans"
SET "maxStores" = "maxStoresPerCompany",
    "modifierId" = 'system',
    "modifiedEndpoint" = 'migration:plan_store_employee_limits';

-- AlterTable
ALTER TABLE "tb_plans" DROP COLUMN "maxCompanies",
DROP COLUMN "maxStoresPerCompany";

-- AlterTable
ALTER TABLE "th_plan_history" DROP COLUMN "maxCompanies",
DROP COLUMN "maxStoresPerCompany";
