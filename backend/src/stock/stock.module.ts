import { Module } from '@nestjs/common';
import { LowStockService } from './low-stock.service';
import { LowStockSettingsService } from './low-stock-settings.service';
import { StockController } from './stock.controller';
import { StockTransfersService } from './stock-transfers.service';

@Module({
  controllers: [StockController],
  providers: [StockTransfersService, LowStockService, LowStockSettingsService],
  exports: [LowStockService],
})
export class StockModule {}
