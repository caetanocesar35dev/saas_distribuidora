import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { StoreRole, Tenant } from '../common/decorators/access.decorators';
import type { StoreTenant } from '../common/decorators/access.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { LowStockSettingsService } from './low-stock-settings.service';
import {
  CreateStockTransferDto,
  ListStockMovementsQuery,
  LowStockEmailDto,
  LowStockThresholdDto,
} from './stock.dto';
import { StockTransfersService } from './stock-transfers.service';

/**
 * Transferência de estoque entre lojas e movimentações de estoque (decidido pelo usuário,
 * 2026-12-18) e as configurações do estoque baixo. Tudo de gerente para cima: mostra custo, e o
 * atendente não transfere nem recebe o aviso.
 */
@ApiTags('stock')
@ApiBearerAuth()
@StoreRole(Role.MANAGER)
@Controller('stores/:storeId')
export class StockController {
  constructor(
    private readonly transfers: StockTransfersService,
    private readonly lowStockSettings: LowStockSettingsService,
  ) {}

  /** Lojas para onde quem está logado pode transferir (gerente ou mais nelas). */
  @Get('stock-transfers/destinations')
  destinations(@Tenant() tenant: StoreTenant) {
    return this.transfers.destinations(tenant);
  }

  @Get('stock-transfers')
  list(@Tenant() tenant: StoreTenant, @Query() query: PaginationQueryDto) {
    return this.transfers.list(tenant.storeId, query);
  }

  @Get('stock-transfers/:id')
  get(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.transfers.get(tenant.storeId, id);
  }

  /** Transfere desta loja (origem) para `toStoreId`: chega na hora. */
  @Post('stock-transfers')
  create(@Tenant() tenant: StoreTenant, @Body() dto: CreateStockTransferDto) {
    return this.transfers.create(tenant, dto);
  }

  @Get('stock-movements')
  movements(
    @Tenant() tenant: StoreTenant,
    @Query() query: ListStockMovementsQuery,
  ) {
    return this.transfers.movements(tenant.storeId, query);
  }

  /** Mínimo da loja, se quem está logado pode mudá-lo e se recebe o e-mail. */
  @Get('low-stock-settings')
  lowStockSettingsGet(@Tenant() tenant: StoreTenant) {
    return this.lowStockSettings.get(tenant);
  }

  /** Só o dono e o gerente geral (403 para o gerente). */
  @Put('low-stock-settings/threshold')
  lowStockThreshold(
    @Tenant() tenant: StoreTenant,
    @Body() dto: LowStockThresholdDto,
  ) {
    return this.lowStockSettings.setThreshold(tenant, dto.threshold);
  }

  /** Liga ou desliga o e-mail de estoque baixo para quem está logado. */
  @Put('low-stock-settings/email')
  lowStockEmail(@Tenant() tenant: StoreTenant, @Body() dto: LowStockEmailDto) {
    return this.lowStockSettings.setEmail(tenant, dto.enabled);
  }
}
