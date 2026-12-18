-- Funcionários (com ou sem acesso ao sistema), despesas do mês e diárias, para o lucro depois das
-- despesas (decidido pelo usuário, 2026-12-02). Só tabelas novas: nenhuma coluna existente muda.

-- CreateEnum
CREATE TYPE "EmployeePayType" AS ENUM ('MONTHLY', 'DAILY');

-- CreateEnum
CREATE TYPE "ExpenseKind" AS ENUM ('BILL', 'SALARY', 'EMPLOYEE_COST');

-- CreateTable
CREATE TABLE "tb_employees" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jobTitle" TEXT,
    "payType" "EmployeePayType" NOT NULL DEFAULT 'MONTHLY',
    "dailyRate" DOUBLE PRECISION,
    "membershipId" TEXT,
    "storeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_expenses" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "ExpenseKind" NOT NULL,
    "name" TEXT NOT NULL,
    "storeId" TEXT,
    "employeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_expense_values" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "percent" DOUBLE PRECISION,
    "storeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_expense_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_daily_payments" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "cashMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "tb_daily_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "th_employee_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jobTitle" TEXT,
    "payType" "EmployeePayType" NOT NULL,
    "dailyRate" DOUBLE PRECISION,
    "membershipId" TEXT,
    "storeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_employee_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateTable
CREATE TABLE "th_expense_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "ExpenseKind" NOT NULL,
    "name" TEXT NOT NULL,
    "storeId" TEXT,
    "employeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_expense_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateTable
CREATE TABLE "th_expense_value_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "percent" DOUBLE PRECISION,
    "storeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifierId" TEXT,
    "modifiedEndpoint" TEXT,
    "deletedAt" TIMESTAMP(3),
    "historyStart" TIMESTAMP(3) NOT NULL,
    "historyEnd" TIMESTAMP(3),

    CONSTRAINT "th_expense_value_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateTable
CREATE TABLE "th_daily_payment_history" (
    "historyId" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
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

    CONSTRAINT "th_daily_payment_history_pkey" PRIMARY KEY ("historyId")
);

-- CreateIndex
CREATE UNIQUE INDEX "tb_employees_membershipId_key" ON "tb_employees"("membershipId");

-- CreateIndex
CREATE INDEX "tb_employees_companyId_idx" ON "tb_employees"("companyId");

-- CreateIndex
CREATE INDEX "tb_employees_storeId_idx" ON "tb_employees"("storeId");

-- CreateIndex
CREATE INDEX "tb_expenses_companyId_idx" ON "tb_expenses"("companyId");

-- CreateIndex
CREATE INDEX "tb_expenses_storeId_idx" ON "tb_expenses"("storeId");

-- CreateIndex
CREATE INDEX "tb_expenses_employeeId_idx" ON "tb_expenses"("employeeId");

-- CreateIndex
CREATE INDEX "tb_expense_values_storeId_idx" ON "tb_expense_values"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "tb_expense_values_expenseId_month_key" ON "tb_expense_values"("expenseId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "tb_daily_payments_cashMovementId_key" ON "tb_daily_payments"("cashMovementId");

-- CreateIndex
CREATE INDEX "tb_daily_payments_storeId_day_idx" ON "tb_daily_payments"("storeId", "day");

-- CreateIndex
CREATE INDEX "tb_daily_payments_employeeId_idx" ON "tb_daily_payments"("employeeId");

-- CreateIndex
CREATE INDEX "ix_th_employee_history_vigente" ON "th_employee_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "ix_th_expense_history_vigente" ON "th_expense_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "ix_th_expense_value_history_vigente" ON "th_expense_value_history"("id", "historyEnd");

-- CreateIndex
CREATE INDEX "ix_th_daily_payment_history_vigente" ON "th_daily_payment_history"("id", "historyEnd");

-- AddForeignKey
ALTER TABLE "tb_employees" ADD CONSTRAINT "tb_employees_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "tb_companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_employees" ADD CONSTRAINT "tb_employees_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "tb_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_employees" ADD CONSTRAINT "tb_employees_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_expenses" ADD CONSTRAINT "tb_expenses_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "tb_companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_expenses" ADD CONSTRAINT "tb_expenses_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_expenses" ADD CONSTRAINT "tb_expenses_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "tb_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_expense_values" ADD CONSTRAINT "tb_expense_values_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "tb_expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_expense_values" ADD CONSTRAINT "tb_expense_values_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_daily_payments" ADD CONSTRAINT "tb_daily_payments_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "tb_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_daily_payments" ADD CONSTRAINT "tb_daily_payments_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "tb_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_daily_payments" ADD CONSTRAINT "tb_daily_payments_cashMovementId_fkey" FOREIGN KEY ("cashMovementId") REFERENCES "tb_cash_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Auditoria e soft delete das tabelas novas (mesmo padrão da migration auditoria_triggers).
CREATE TRIGGER tr_auditoria_tb_employees
AFTER INSERT OR UPDATE ON "tb_employees"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_employee_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_employees
BEFORE DELETE ON "tb_employees"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();

CREATE TRIGGER tr_auditoria_tb_expenses
AFTER INSERT OR UPDATE ON "tb_expenses"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_expense_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_expenses
BEFORE DELETE ON "tb_expenses"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();

CREATE TRIGGER tr_auditoria_tb_expense_values
AFTER INSERT OR UPDATE ON "tb_expense_values"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_expense_value_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_expense_values
BEFORE DELETE ON "tb_expense_values"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();

CREATE TRIGGER tr_auditoria_tb_daily_payments
AFTER INSERT OR UPDATE ON "tb_daily_payments"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_daily_payment_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_daily_payments
BEFORE DELETE ON "tb_daily_payments"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();
