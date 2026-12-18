import { Module } from '@nestjs/common';
import {
  OrganizationReferralController,
  PlatformReferralsController,
  PlatformRepresentativesController,
  RepresentativePortalController,
} from './referrals.controllers';
import { ReferralsService } from './referrals.service';
import { RepresentativePortalService } from './representative-portal.service';

@Module({
  controllers: [
    OrganizationReferralController,
    PlatformRepresentativesController,
    PlatformReferralsController,
    RepresentativePortalController,
  ],
  providers: [ReferralsService, RepresentativePortalService],
})
export class ReferralsModule {}
