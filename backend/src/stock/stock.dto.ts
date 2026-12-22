import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Produto transferido: unidades avulsas e embalagens (fardos), como na venda. */
export class TransferItemDto {
  @IsUUID()
  storeProductId: string;

  @IsInt()
  @Min(0, { message: 'A quantidade não pode ser negativa.' })
  @Max(100_000)
  quantity: number;

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'A quantidade de fardos não pode ser negativa.' })
  @Max(10_000)
  packs?: number;
}

/** Cascos vazios mandados sozinhos (os dos produtos cheios vão junto, sem precisar informar). */
export class TransferBottleDto {
  @IsUUID()
  bottleTypeId: string;

  @IsInt()
  @Min(1, { message: 'A quantidade de cascos deve ser maior que zero.' })
  @Max(100_000)
  quantity: number;
}

export class CreateStockTransferDto {
  /** Loja de destino, da mesma empresa (a origem é a loja da rota). */
  @IsUUID()
  toStoreId: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100, {
    message: 'Transfira no máximo 100 produtos de uma vez.',
  })
  @ValidateNested({ each: true })
  @Type(() => TransferItemDto)
  items?: TransferItemDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TransferBottleDto)
  bottles?: TransferBottleDto[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ListStockMovementsQuery extends PaginationQueryDto {
  /** Só as movimentações de um produto da loja. */
  @IsOptional()
  @IsUUID()
  storeProductId?: string;
}

export class LowStockThresholdDto {
  /** Estoque mínimo padrão da loja: produto com estoque igual ou menor está baixo. */
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  threshold: number;
}

export class LowStockEmailDto {
  @IsBoolean()
  enabled: boolean;
}
