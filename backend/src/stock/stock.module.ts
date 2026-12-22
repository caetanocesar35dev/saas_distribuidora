import { Module } from '@nestjs/common';
import { StockController } from './stock.controller';
import { StockTransfersService } from './stock-transfers.service';

@Module({
  controllers: [StockController],
  providers: [StockTransfersService],
})
export class StockModule {}
