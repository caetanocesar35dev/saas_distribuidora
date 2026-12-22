import { Module } from '@nestjs/common';
import { CashRegisterModule } from '../cash-register/cash-register.module';
import { StockModule } from '../stock/stock.module';
import { CashAutoCloseJob } from './cash-auto-close.job';
import { LowStockJob } from './low-stock.job';
import { RefreshTokenCleanupJob } from './refresh-token-cleanup.job';
import { SubscriptionRemindersJob } from './subscription-reminders.job';

@Module({
  imports: [CashRegisterModule, StockModule],
  providers: [
    SubscriptionRemindersJob,
    RefreshTokenCleanupJob,
    CashAutoCloseJob,
    LowStockJob,
  ],
})
export class JobsModule {}
