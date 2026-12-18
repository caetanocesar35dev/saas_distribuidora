import { Module } from '@nestjs/common';
import {
  OrganizationPurchaseController,
  PlatformPurchasesController,
} from './purchases.controllers';
import { PurchasesService } from './purchases.service';

@Module({
  controllers: [OrganizationPurchaseController, PlatformPurchasesController],
  providers: [PurchasesService],
})
export class PurchasesModule {}
