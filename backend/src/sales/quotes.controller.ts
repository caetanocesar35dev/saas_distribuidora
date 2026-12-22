import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Tenant } from '../common/decorators/access.decorators';
import type {
  AuthUser,
  StoreTenant,
} from '../common/decorators/access.decorators';
import {
  ListQuotesQuery,
  RejectQuoteDto,
  ReopenQuoteDto,
  SaveQuoteDto,
} from './dto/quotes.dto';
import { QuotesService } from './quotes.service';

/** Orçamentos da loja: qualquer pessoa da loja (inclusive o atendente) cria e consulta. */
@ApiTags('sales')
@ApiBearerAuth()
@Controller('stores/:storeId/quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get()
  list(@Tenant() tenant: StoreTenant, @Query() query: ListQuotesQuery) {
    return this.quotes.list(tenant.storeId, query);
  }

  @Get(':id')
  get(@Tenant() tenant: StoreTenant, @Param('id') id: string) {
    return this.quotes.get(tenant.storeId, id);
  }

  @Post()
  create(
    @Tenant() tenant: StoreTenant,
    @CurrentUser() user: AuthUser,
    @Body() dto: SaveQuoteDto,
  ) {
    return this.quotes.create(tenant.storeId, tenant.companyId, user.id, dto);
  }

  @Put(':id')
  update(
    @Tenant() tenant: StoreTenant,
    @Param('id') id: string,
    @Body() dto: SaveQuoteDto,
  ) {
    return this.quotes.update(tenant.storeId, tenant.companyId, id, dto);
  }

  @HttpCode(200)
  @Post(':id/reject')
  reject(
    @Tenant() tenant: StoreTenant,
    @Param('id') id: string,
    @Body() dto: RejectQuoteDto,
  ) {
    return this.quotes.reject(tenant.storeId, id, dto.reason);
  }

  @HttpCode(200)
  @Post(':id/reopen')
  reopen(
    @Tenant() tenant: StoreTenant,
    @Param('id') id: string,
    @Body() dto: ReopenQuoteDto,
  ) {
    return this.quotes.reopen(tenant.storeId, id, dto.validUntil);
  }
}
