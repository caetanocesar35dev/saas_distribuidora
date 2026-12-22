import { Module } from '@nestjs/common';
import { StockModule } from '../stock/stock.module';
import { CommandTabsService } from './command-tabs.service';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';
import {
  CommandTabsController,
  SaleChannelsController,
  SalesController,
} from './sales.controller';
import { SaleChannelsService } from './sale-channels.service';
import { SalesService } from './sales.service';

@Module({
  imports: [StockModule],
  controllers: [
    SalesController,
    CommandTabsController,
    SaleChannelsController,
    QuotesController,
  ],
  providers: [
    SalesService,
    CommandTabsService,
    SaleChannelsService,
    QuotesService,
  ],
  exports: [SalesService, CommandTabsService, SaleChannelsService],
})
export class SalesModule {}
