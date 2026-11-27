import { PlanPurchaseStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

/** Pedido de compra do plano (pagamento único, para sempre). */
export class RequestPurchaseDto {
  @IsUUID()
  planId: string;
}

export class ListPurchasesQuery extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PlanPurchaseStatus)
  status?: PlanPurchaseStatus;
}
