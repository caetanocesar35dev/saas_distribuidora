import { OmitType, PartialType, PickType } from '@nestjs/swagger';
import { EmployeeAdvanceKind, EmployeePayType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DAY_MESSAGE,
  DAY_REGEX,
  MONTH_MESSAGE,
  MONTH_REGEX,
} from '../../common/utils/month';
import {
  PERSON_NAME_MESSAGE,
  PERSON_NAME_REGEX,
} from '../../common/utils/person-name';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
/** Texto opcional: vazio apaga (null). */
const trimOrNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;
const MONEY = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

// ---- Consultas -------------------------------------------------------------------------------

export class MonthQuery {
  /** Mês "AAAA-MM". Sem ele, o mês atual. */
  @IsOptional()
  @Matches(MONTH_REGEX, { message: MONTH_MESSAGE })
  month?: string;
}

export class DeletedQuery {
  /** true = só os excluídos (para reativar). */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  deleted?: boolean;
}

export class ListDailyPaymentsQuery extends MonthQuery {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  deleted?: boolean;
}

// ---- Funcionários ----------------------------------------------------------------------------

/** Funcionário sem acesso ao sistema (faxineira, entregador...). */
export class CreateEmployeeDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome.' })
  @MaxLength(120)
  @Matches(PERSON_NAME_REGEX, { message: PERSON_NAME_MESSAGE })
  name: string;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(60)
  jobTitle?: string | null;

  @IsEnum(EmployeePayType)
  payType: EmployeePayType;

  /** Valor combinado da diária (opcional). */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsNumber(MONEY)
  @Min(0.01, { message: 'O valor da diária deve ser maior que zero.' })
  @Max(1_000_000)
  dailyRate?: number | null;

  /** Loja em que trabalha; null = mais de uma (o custo mensal é da empresa). */
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all', { message: 'Escolha a loja.' })
  storeId: string | null;
}

export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) {}

/** Função e forma de pagamento de quem tem acesso ao sistema (o nome e as lojas vêm da equipe). */
export class MemberEmployeeDto extends PartialType(
  PickType(CreateEmployeeDto, ['jobTitle', 'payType', 'dailyRate'] as const),
) {}

/** Diarista cadastrado pelo gerente: sempre sem acesso, por diária e na loja dele. */
export class CreateDailyWorkerDto extends OmitType(CreateEmployeeDto, [
  'payType',
  'storeId',
] as const) {}

export class UpdateDailyWorkerDto extends PartialType(CreateDailyWorkerDto) {}

// ---- Despesas --------------------------------------------------------------------------------

/** Valor a partir do mês: R$ ou (só custo de funcionário) % do salário. */
export class SetExpenseValueDto {
  @Matches(MONTH_REGEX, { message: MONTH_MESSAGE })
  month: string;

  @ValidateIf((dto: SetExpenseValueDto) => (dto.percent ?? null) === null)
  @IsNumber(MONEY, { message: 'Informe o valor.' })
  @Min(0, { message: 'O valor não pode ser negativo.' })
  @Max(100_000_000)
  amount?: number;

  @IsOptional()
  @IsNumber(MONEY)
  @Min(0.01, { message: 'A porcentagem deve ser maior que zero.' })
  @Max(1000)
  percent?: number;

  /** Vale só neste mês (os outros não mudam). */
  @IsOptional()
  @IsBoolean()
  onlyThisMonth?: boolean;
}

export class CreateBillDto extends SetExpenseValueDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome da despesa.' })
  @MaxLength(60)
  name: string;
}

export class CreateEmployeeCostDto extends SetExpenseValueDto {
  @IsIn(['SALARY', 'EMPLOYEE_COST'])
  kind: 'SALARY' | 'EMPLOYEE_COST';

  /** Ignorado no salário (sempre "Salário"). */
  @ValidateIf((dto: CreateEmployeeCostDto) => dto.kind !== 'SALARY')
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome do custo.' })
  @MaxLength(60)
  name?: string;
}

/** Um custo fixo da tela única: com `id`, muda o valor de um que já existe; sem, cria pelo nome. */
export class FixedCostItemDto {
  @IsOptional()
  @IsUUID('all', { message: 'Custo inválido.' })
  id?: string;

  /** Só no custo novo (o que já existe não muda de nome aqui). */
  @ValidateIf((dto: FixedCostItemDto) => !dto.id)
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome do custo.' })
  @MaxLength(60)
  name?: string;

  @ValidateIf((dto: FixedCostItemDto) => (dto.percent ?? null) === null)
  @IsNumber(MONEY, { message: 'Informe o valor do custo.' })
  @Min(0.01, { message: 'O valor do custo deve ser maior que zero.' })
  @Max(100_000_000)
  amount?: number;

  @IsOptional()
  @IsNumber(MONEY)
  @Min(0.01, { message: 'A porcentagem deve ser maior que zero.' })
  @Max(1000)
  percent?: number;
}

/**
 * Salário e custos fixos de um funcionário, de uma vez (pedido do usuário, 2026-12-09): tudo vale do
 * mês em diante e grava junto. Manda só o que mudou.
 */
export class SaveFixedCostsDto {
  @Matches(MONTH_REGEX, { message: MONTH_MESSAGE })
  month: string;

  /** Ausente = não mexe; null = o salário acaba neste mês. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsNumber(MONEY, { message: 'Informe o salário.' })
  @Min(0.01, { message: 'O salário deve ser maior que zero.' })
  @Max(100_000_000)
  salary?: number | null;

  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => FixedCostItemDto)
  costs: FixedCostItemDto[];

  /** Custos que deixam de contar do mês em diante. */
  @IsArray()
  @ArrayMaxSize(40)
  @IsUUID('all', { each: true, message: 'Custo inválido.' })
  ended: string[];
}

// ---- Vales e empréstimos ---------------------------------------------------------------------

/** Vale, empréstimo, desconto no salário ou devolução (pedido do usuário, 2026-12-09). */
export class CreateEmployeeAdvanceDto {
  /** Funcionário já cadastrado; sem ele, `membershipId` (quem tem acesso e nada anotado ainda). */
  @ValidateIf((dto: CreateEmployeeAdvanceDto) => !dto.membershipId)
  @IsUUID('all', { message: 'Escolha o funcionário.' })
  employeeId?: string;

  @ValidateIf((dto: CreateEmployeeAdvanceDto) => !dto.employeeId)
  @IsUUID('all', { message: 'Escolha o funcionário.' })
  membershipId?: string;

  @IsEnum(EmployeeAdvanceKind, { message: 'Escolha o tipo.' })
  kind: EmployeeAdvanceKind;

  @Matches(DAY_REGEX, { message: DAY_MESSAGE })
  day: string;

  @IsNumber(MONEY, { message: 'Informe o valor.' })
  @Min(0.01, { message: 'O valor deve ser maior que zero.' })
  @Max(1_000_000)
  amount: number;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(200)
  note?: string | null;

  /** O dinheiro passou pela gaveta: o vale sai do caixa e a devolução entra. */
  @IsOptional()
  @IsBoolean()
  cash?: boolean;
}

export class RenameExpenseDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome da despesa.' })
  @MaxLength(60)
  name: string;
}

// ---- Diárias ---------------------------------------------------------------------------------

export class CreateDailyPaymentDto {
  @IsUUID()
  employeeId: string;

  @Matches(DAY_REGEX, { message: DAY_MESSAGE })
  day: string;

  @IsNumber(MONEY, { message: 'Informe o valor pago.' })
  @Min(0.01, { message: 'O valor pago deve ser maior que zero.' })
  @Max(1_000_000)
  amount: number;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(200)
  note?: string | null;

  /** Pago com o dinheiro da gaveta: lança a sangria no caixa. */
  @IsOptional()
  @IsBoolean()
  paidFromCash?: boolean;
}
