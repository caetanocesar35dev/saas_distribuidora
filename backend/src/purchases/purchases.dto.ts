import { PlanPurchaseStatus } from '@prisma/client';
import { Equals, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

/** Pedido de compra do plano (pagamento único, para sempre). */
export class RequestPurchaseDto {
  @IsUUID()
  planId: string;

  /**
   * "Li e aceito" os termos de uso, que têm as regras da compra (decidido pelo usuário,
   * 2026-12-18): obrigatório. O pedido grava a data e a versão aceita.
   */
  @Equals(true, {
    message: 'É preciso aceitar os termos de uso para pedir a compra.',
  })
  acceptTerms: boolean;
}

export class ListPurchasesQuery extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PlanPurchaseStatus)
  status?: PlanPurchaseStatus;
}
