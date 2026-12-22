import { PartialType } from '@nestjs/swagger';
import { BottleMovementType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Matches,
  MaxLength,
  Min,
  NotEquals,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PHONE_MESSAGE, PHONE_REGEX } from '../../common/utils/address';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Movimentações manuais; as de cliente nascem de venda, empréstimo ou devolução. */
export const MANUAL_MOVEMENT_TYPES = [
  'SUPPLIER_SEND',
  'SUPPLIER_RECEIVE',
  'MANUAL_ADJUSTMENT',
] as const;
export type ManualMovementType = (typeof MANUAL_MOVEMENT_TYPES)[number];

export class ManualBottleMovementDto {
  @IsUUID()
  bottleTypeId: string;

  @IsIn(MANUAL_MOVEMENT_TYPES)
  type: ManualMovementType;

  /** Envio e recebimento: quantidade positiva. Ajuste: positivo soma, negativo subtrai. */
  @IsInt()
  @NotEquals(0, { message: 'A quantidade não pode ser zero.' })
  @Min(-1_000_000)
  @Max(1_000_000)
  quantity: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  description?: string;

  /** Fornecedor do envio ou recebimento (opcional). Recusado no ajuste manual. */
  @IsOptional()
  @IsUUID()
  supplierId?: string;
}

export class ListBottleMovementsQuery extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsEnum(BottleMovementType)
  type?: BottleMovementType;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsUUID()
  bottleTypeId?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

/** Devolução ou empréstimo avulso de vasilhame por um cliente. */
export class CustomerBottleDto {
  @IsUUID()
  bottleTypeId: string;

  @IsInt()
  @Min(1, { message: 'A quantidade deve ser maior que zero.' })
  @Max(1_000_000)
  quantity: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  description?: string;
}

/**
 * Preço próprio do casco nesta loja (decidido pelo usuário, 2026-11-24). `null` volta a valer o preço
 * da empresa.
 */
export class CreateSupplierDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'O nome do fornecedor é obrigatório.' })
  @MaxLength(80)
  name: string;

  /** Cadastro completo (decidido pelo usuário, 2026-12-18): tudo opcional; texto vazio apaga. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(18)
  cnpj?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  @ValidateIf((o: CreateSupplierDto) => o.phone !== '')
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  contactName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {}

export class ListSuppliersQuery {
  /** true lista só os fornecedores excluídos (para reativar). */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  deleted?: boolean;
}

export class SetStoreBottlePriceDto {
  @ValidateIf((o: SetStoreBottlePriceDto) => o.price !== null)
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0.01, { message: 'O preço do casco deve ser maior que zero.' })
  @Max(100_000)
  price: number | null;
}
