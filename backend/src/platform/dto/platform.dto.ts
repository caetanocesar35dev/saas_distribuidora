import { PartialType } from '@nestjs/swagger';
import { SubscriptionStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

// ---- Planos ------------------------------------------------------------------------------------

export class CreatePlanDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsInt()
  @Min(0)
  @Max(100_000_000)
  priceInCents: number;

  /** Lojas da organização. null = ilimitado. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxStores?: number | null;

  /** Funcionários (sem o responsável pela assinatura). null = ilimitado. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxEmployees?: number | null;

  /** Preço para comprar o plano de uma vez, para sempre. null = não é vendido assim. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  purchasePriceInCents?: number | null;

  /**
   * Comissão fixa do representante quando o indicado paga a 1ª mensalidade deste plano (0 = não
   * paga). Sem o campo na criação, fica 0. Editada em Plataforma › Comissões.
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  subscriptionCommissionInCents?: number;

  /** Comissão fixa do representante quando o indicado compra este plano (0 = não paga). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  purchaseCommissionInCents?: number;
}

export class UpdatePlanDto extends PartialType(CreatePlanDto) {}

// ---- Organizações ---------------------------------------------------------------------------------

export class ListOrganizationsQuery extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @IsOptional()
  @IsUUID()
  planId?: string;

  /** Nome da organização ou e-mail do responsável. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

/** Ajuste manual feito pela plataforma (cortesia, suporte, até a cobrança automática existir). */
export class UpdateOrganizationDto {
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  subscriptionStatus?: SubscriptionStatus;

  @IsOptional()
  @IsUUID()
  planId?: string;

  /** Estende (ou encurta) o período de teste. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Date)
  @IsDate()
  trialEndsAt?: Date | null;

  /** null limpa o atraso (cortesia). */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Date)
  @IsDate()
  pastDueSince?: Date | null;

  /** Conta isenta (EXEMPT): data limite da isenção. null = vitalícia. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Date)
  @IsDate()
  exemptUntil?: Date | null;

  /** Conta isenta: por que (ex.: "Parceiro", "Vitalícia paga em 22/11/2026"). Só a plataforma vê. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  exemptReason?: string | null;
}

// ---- Usuários ----------------------------------------------------------------------------------------

export class ListUsersQuery extends PaginationQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean;
}

export class SetUserActiveDto {
  @IsBoolean()
  isActive: boolean;
}
