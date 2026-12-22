import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PHONE_REGEX } from '../../common/utils/address';
import { SaleItemDto } from './sales.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const MONEY = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Orçamento (decisão do usuário, 2026-12-22). O preço NÃO vem da tela: é lido do banco na hora de
 * salvar. O cliente é opcional; quem não tem cadastro pode deixar só o nome e o telefone.
 */
export class SaveQuoteDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'O orçamento deve ter pelo menos um produto.' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items: SaleItemDto[];

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  contactName?: string;

  @IsOptional()
  @Transform(trim)
  @ValidateIf((_, value) => value !== '')
  @Matches(PHONE_REGEX, {
    message: 'Telefone inválido. Use DDD + número, ex.: (81) 99999-0000.',
  })
  contactPhone?: string;

  /** Último dia em que os preços valem (AAAA-MM-DD). Sem ele, hoje + 7 dias. */
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'A validade deve estar no formato AAAA-MM-DD.',
  })
  validUntil?: string;

  @IsOptional()
  @IsNumber(MONEY)
  @Min(0, { message: 'O desconto não pode ser negativo.' })
  discount?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectQuoteDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ReopenQuoteDto {
  /** Nova validade (AAAA-MM-DD). Sem ela, hoje + 7 dias. */
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'A validade deve estar no formato AAAA-MM-DD.',
  })
  validUntil?: string;
}

export const QUOTE_FILTERS = [
  'OPEN',
  'EXPIRED',
  'REJECTED',
  'CONVERTED',
] as const;

export class ListQuotesQuery extends PaginationQueryDto {
  /** OPEN = aberto e dentro da validade; EXPIRED = aberto e vencido. */
  @IsOptional()
  @IsIn(QUOTE_FILTERS)
  status?: (typeof QUOTE_FILTERS)[number];

  @IsOptional()
  @IsUUID()
  customerId?: string;

  /** Número do orçamento. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  number?: number;

  /** Dia inicial (AAAA-MM-DD) da criação, no fuso da aplicação. */
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'startDate deve estar no formato AAAA-MM-DD.',
  })
  startDate?: string;

  /** Dia final (AAAA-MM-DD), inclusive. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'endDate deve estar no formato AAAA-MM-DD.' })
  endDate?: string;
}
