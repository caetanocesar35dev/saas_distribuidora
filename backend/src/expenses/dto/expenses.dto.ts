import { OmitType, PartialType, PickType } from '@nestjs/swagger';
import { EmployeePayType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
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
