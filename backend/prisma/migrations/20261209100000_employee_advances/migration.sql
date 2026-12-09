-- CreateEnum
CREATE TYPE "EmployeeAdvanceKind" AS ENUM ('ADVANCE', 'LOAN', 'SALARY_DEDUCTION', 'CASH_RETURN');

-- CreateTable
CREATE TABLE "tb_employee_advances" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "kind" "EmployeeAdvanceKind" NOT NULL,
    "day" DATE NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "cashMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_employee_advances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "th_employee_advance_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "kind" "EmployeeAdvanceKind" NOT NULL,
    "day" DATE NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "cashMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_employee_advance_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateIndex
CREATE UNIQUE INDEX "tb_employee_advances_cashMovementId_key" ON "tb_employee_advances"("cashMovementId");

-- CreateIndex
CREATE INDEX "tb_employee_advances_storeId_day_idx" ON "tb_employee_advances"("storeId", "day");

-- CreateIndex
CREATE INDEX "tb_employee_advances_employeeId_idx" ON "tb_employee_advances"("employeeId");

-- CreateIndex
CREATE INDEX "ix_th_employee_advance_history_vigente" ON "th_employee_advance_history"("id", "historyEnd");

-- AddForeignKey
ALTER TABLE "tb_employee_advances" ADD CONSTRAINT "tb_employee_advances_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "tb_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_employee_advances" ADD CONSTRAINT "tb_employee_advances_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_employee_advances" ADD CONSTRAINT "tb_employee_advances_cashMovementId_fkey" FOREIGN KEY ("cashMovementId") REFERENCES "tb_cash_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Auditoria e bloqueio de DELETE (soft delete obrigatório)
CREATE TRIGGER tr_auditoria_tb_employee_advances
AFTER INSERT OR UPDATE ON "tb_employee_advances"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_employee_advance_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_employee_advances
BEFORE DELETE ON "tb_employee_advances"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();
