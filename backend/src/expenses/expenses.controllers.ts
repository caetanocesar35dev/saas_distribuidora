import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  CompanyAdmin,
  CompanyOwner,
  StoreRole,
  Tenant,
} from '../common/decorators/access.decorators';
import type {
  CompanyTenant,
  StoreTenant,
} from '../common/decorators/access.decorators';
import { DailyPaymentsService } from './daily-payments.service';
import {
  CreateBillDto,
  CreateDailyPaymentDto,
  CreateDailyWorkerDto,
  CreateEmployeeAdvanceDto,
  CreateEmployeeCostDto,
  CreateEmployeeDto,
  DeletedQuery,
  ListDailyPaymentsQuery,
  MemberEmployeeDto,
  MonthQuery,
  RenameExpenseDto,
  SaveFixedCostsDto,
  SetExpenseValueDto,
  UpdateDailyWorkerDto,
  UpdateEmployeeDto,
} from './dto/expenses.dto';
import { EmployeeAdvancesService } from './employee-advances.service';
import { EmployeesService } from './employees.service';
import { ExpensesService } from './expenses.service';
import { CompanyResultQuery } from '../dashboard/dashboard.dto';
import { ResultsService } from './results.service';

/** Funcionários sem acesso ao sistema: dono e gerente geral. Custos e salários: só o dono. */
@ApiTags('employees')
@ApiBearerAuth()
@CompanyAdmin()
@Controller('companies/:companyId')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly expenses: ExpensesService,
    private readonly results: ResultsService,
    private readonly advances_: EmployeeAdvancesService,
  ) {}

  @Get('employees')
  list(@Tenant() tenant: CompanyTenant, @Query() query: DeletedQuery) {
    return this.employees.list(tenant.companyId, query.deleted);
  }

  @Post('employees')
  create(@Tenant() tenant: CompanyTenant, @Body() dto: CreateEmployeeDto) {
    return this.employees.create(tenant, dto);
  }

  @Patch('employees/:id')
  update(
    @Tenant() tenant: CompanyTenant,
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.employees.update(tenant.companyId, id, dto);
  }

  @Delete('employees/:id')
  remove(@Tenant() tenant: CompanyTenant, @Param('id') id: string) {
    return this.employees.remove(tenant.companyId, id);
  }

  @HttpCode(200)
  @Post('employees/:id/restore')
  restore(@Tenant() tenant: CompanyTenant, @Param('id') id: string) {
    return this.employees.restore(tenant, id);
  }

  /** Função e forma de pagamento de quem tem acesso ao sistema. */
  @CompanyOwner()
  @Put('members/:membershipId/employee')
  saveMember(
    @Tenant() tenant: CompanyTenant,
    @Param('membershipId') membershipId: string,
    @Body() dto: MemberEmployeeDto,
  ) {
    return this.employees.saveMember(tenant.companyId, membershipId, dto);
  }

  @CompanyOwner()
  @Get('employees/:id/costs')
  costs(
    @Tenant() tenant: CompanyTenant,
    @Param('id') id: string,
    @Query() query: MonthQuery,
  ) {
    return this.results.forEmployee(tenant.companyId, id, query.month);
  }

  @CompanyOwner()
  @Get('employees/:id/costs/deleted')
  deletedCosts(@Tenant() tenant: CompanyTenant, @Param('id') id: string) {
    return this.expenses.listDeletedEmployeeCosts(tenant.companyId, id);
  }

  @CompanyOwner()
  @Post('employees/:id/costs')
  addCost(
    @Tenant() tenant: CompanyTenant,
    @Param('id') id: string,
    @Body() dto: CreateEmployeeCostDto,
  ) {
    return this.expenses.createEmployeeCost(tenant.companyId, id, dto);
  }

  /** Vales e empréstimos da pessoa em todas as lojas, com o saldo devedor. */
  @CompanyOwner()
  @Get('employees/:id/advances')
  advances(@Tenant() tenant: CompanyTenant, @Param('id') id: string) {
    return this.advances_.forEmployee(tenant.companyId, id);
  }

  /** Salário e custos fixos de uma vez (tela única). */
  @CompanyOwner()
  @Put('employees/:id/costs')
  saveFixedCosts(
    @Tenant() tenant: CompanyTenant,
    @Param('id') id: string,
    @Body() dto: SaveFixedCostsDto,
  ) {
    return this.expenses.saveFixedCosts(tenant.companyId, id, dto);
  }
}

/** Despesas e resultado do mês: só o dono. */
@ApiTags('expenses')
@ApiBearerAuth()
@CompanyOwner()
@Controller('companies/:companyId')
export class ExpensesController {
  constructor(
    private readonly expenses: ExpensesService,
    private readonly results: ResultsService,
  ) {}

  /** Um mês ou um intervalo de meses, e as lojas (decidido pelo usuário, 2026-12-22). */
  @Get('result')
  companyResult(
    @Tenant() tenant: CompanyTenant,
    @Query() query: CompanyResultQuery,
  ) {
    return this.results.forCompany(tenant.companyId, query);
  }

  @Get('stores/:targetStoreId/result')
  storeResult(
    @Tenant() tenant: CompanyTenant,
    @Param('targetStoreId') targetStoreId: string,
    @Query() query: MonthQuery,
  ) {
    return this.results.forStore(tenant.companyId, targetStoreId, query.month);
  }

  @Post('stores/:targetStoreId/bills')
  createBill(
    @Tenant() tenant: CompanyTenant,
    @Param('targetStoreId') targetStoreId: string,
    @Body() dto: CreateBillDto,
  ) {
    return this.expenses.createBill(tenant.companyId, targetStoreId, dto);
  }

  @Get('stores/:targetStoreId/bills/deleted')
  deletedBills(
    @Tenant() tenant: CompanyTenant,
    @Param('targetStoreId') targetStoreId: string,
  ) {
    return this.expenses.listDeletedBills(tenant.companyId, targetStoreId);
  }

  /** Muda o valor a partir de um mês (ou só nele). Valor 0 = para de contar. */
  @Put('expenses/:id/value')
  setValue(
    @Tenant() tenant: CompanyTenant,
    @Param('id') id: string,
    @Body() dto: SetExpenseValueDto,
  ) {
    return this.expenses.setValue(tenant.companyId, id, dto);
  }

  @Patch('expenses/:id')
  rename(
    @Tenant() tenant: CompanyTenant,
    @Param('id') id: string,
    @Body() dto: RenameExpenseDto,
  ) {
    return this.expenses.rename(tenant.companyId, id, dto.name);
  }

  @Delete('expenses/:id')
  remove(@Tenant() tenant: CompanyTenant, @Param('id') id: string) {
    return this.expenses.remove(tenant.companyId, id);
  }

  @HttpCode(200)
  @Post('expenses/:id/restore')
  restore(@Tenant() tenant: CompanyTenant, @Param('id') id: string) {
    return this.expenses.restore(tenant.companyId, id);
  }
}

/** Diárias e diaristas da loja: gerente ou dono. */
@ApiTags('daily-payments')
@ApiBearerAuth()
@StoreRole(Role.MANAGER)
@Controller('stores/:storeId')
export class DailyPaymentsController {
  constructor(
    private readonly payments: DailyPaymentsService,
    private readonly employees: EmployeesService,
  ) {}

  @Get('daily-workers')
  workers(@Tenant() tenant: StoreTenant, @Query() query: DeletedQuery) {
    return this.employees.listDailyWorkers(
      tenant.companyId,
      tenant.storeId,
      query.deleted,
    );
  }

  @Post('daily-workers')
  createWorker(
    @Tenant() tenant: StoreTenant,
    @Body() dto: CreateDailyWorkerDto,
  ) {
    return this.employees.createDailyWorker(tenant, tenant.storeId, dto);
  }

  @Patch('daily-workers/:id')
  updateWorker(
    @Tenant() tenant: StoreTenant,
    @Param('id') id: string,
    @Body() dto: UpdateDailyWorkerDto,
  ) {
    return this.employees.update(tenant.companyId, id, dto, tenant.storeId);
  }

  @Delete('daily-workers/:id')
  removeWorker(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.employees.remove(tenant.companyId, id, tenant.storeId);
  }

  @HttpCode(200)
  @Post('daily-workers/:id/restore')
  restoreWorker(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.employees.restore(tenant, id, tenant.storeId);
  }

  @Get('daily-payments')
  list(@Tenant() tenant: StoreTenant, @Query() query: ListDailyPaymentsQuery) {
    return this.payments.list(tenant.storeId, query);
  }

  @Post('daily-payments')
  create(@Tenant() tenant: StoreTenant, @Body() dto: CreateDailyPaymentDto) {
    return this.payments.create(tenant.companyId, tenant.storeId, dto);
  }

  @Delete('daily-payments/:id')
  remove(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.payments.remove(tenant.storeId, id);
  }

  @HttpCode(200)
  @Post('daily-payments/:id/restore')
  restore(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.payments.restore(tenant.storeId, id);
  }
}

/** Vales e empréstimos dos funcionários da loja: gerente ou dono (pedido do usuário, 2026-12-09). */
@ApiTags('employee-advances')
@ApiBearerAuth()
@StoreRole(Role.MANAGER)
@Controller('stores/:storeId')
export class EmployeeAdvancesController {
  constructor(private readonly advances: EmployeeAdvancesService) {}

  /** Quem trabalha na loja, com o saldo devedor. */
  @Get('advance-people')
  people(@Tenant() tenant: StoreTenant) {
    return this.advances.people(tenant.companyId, tenant.storeId);
  }

  @Get('advances')
  list(@Tenant() tenant: StoreTenant, @Query() query: ListDailyPaymentsQuery) {
    return this.advances.list(tenant.storeId, query);
  }

  @Post('advances')
  create(@Tenant() tenant: StoreTenant, @Body() dto: CreateEmployeeAdvanceDto) {
    return this.advances.create(tenant.companyId, tenant.storeId, dto);
  }

  @Delete('advances/:id')
  remove(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.advances.remove(tenant.storeId, id);
  }

  @HttpCode(200)
  @Post('advances/:id/restore')
  restore(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.advances.restore(tenant.storeId, id);
  }
}
