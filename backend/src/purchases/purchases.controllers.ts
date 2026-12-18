import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AllowWhenReadOnly,
  BillingOwner,
  CurrentUser,
  RequirePlatformRole,
  Tenant,
} from '../common/decorators/access.decorators';
import type {
  AuthUser,
  OrgTenant,
} from '../common/decorators/access.decorators';
import { ListPurchasesQuery, RequestPurchaseDto } from './purchases.dto';
import { PurchasesService } from './purchases.service';

/**
 * Comprar o plano (pagamento único, para sempre): só o responsável pela assinatura. Liberado em
 * somente leitura, porque comprar regulariza a conta.
 */
@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations/:organizationId/purchase')
export class OrganizationPurchaseController {
  constructor(private readonly purchases: PurchasesService) {}

  @BillingOwner()
  @Get()
  get(@Tenant() tenant: OrgTenant) {
    return this.purchases.forOrganization(tenant.organizationId);
  }

  @BillingOwner()
  @AllowWhenReadOnly()
  @Post()
  request(
    @Tenant() tenant: OrgTenant,
    @CurrentUser() user: AuthUser,
    @Body() dto: RequestPurchaseDto,
  ) {
    return this.purchases.request(tenant.organizationId, user.id, dto.planId);
  }

  @BillingOwner()
  @AllowWhenReadOnly()
  @HttpCode(200)
  @Post(':id/cancel')
  cancel(@Tenant() tenant: OrgTenant, @Param('id') id: string) {
    return this.purchases.cancelMine(tenant.organizationId, id);
  }
}

// Rotas da plataforma: SUPPORT só lê; SUPERADMIN lê e confirma ou cancela.

@ApiTags('platform')
@ApiBearerAuth()
@RequirePlatformRole('SUPPORT', 'SUPERADMIN')
@Controller('platform/purchases')
export class PlatformPurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  @Get()
  list(@Query() query: ListPurchasesQuery) {
    return this.purchases.list(query);
  }

  @RequirePlatformRole('SUPERADMIN')
  @HttpCode(200)
  @Post(':id/confirm')
  confirm(@Param('id') id: string) {
    return this.purchases.confirm(id);
  }

  @RequirePlatformRole('SUPERADMIN')
  @HttpCode(200)
  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.purchases.cancel(id);
  }
}
