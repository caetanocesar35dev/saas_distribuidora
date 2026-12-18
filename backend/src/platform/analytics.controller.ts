import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import {
  CurrentUser,
  RequirePlatformRole,
} from '../common/decorators/access.decorators';
import type { AuthUser } from '../common/decorators/access.decorators';
import { DAY_MESSAGE, DAY_REGEX } from '../common/utils/month';
import { AnalyticsService } from './analytics.service';

/** Período: um mês (do 1º ao último dia), um intervalo, ou nada (tudo). */
export class AnalyticsQuery {
  @IsOptional()
  @Matches(DAY_REGEX, { message: DAY_MESSAGE })
  from?: string;

  @IsOptional()
  @Matches(DAY_REGEX, { message: DAY_MESSAGE })
  to?: string;
}

/** Dashboard da plataforma. O suporte vê tudo, menos dinheiro e comissões. */
@ApiTags('platform')
@ApiBearerAuth()
@RequirePlatformRole('SUPPORT', 'SUPERADMIN')
@Controller('platform/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  overview(@CurrentUser() user: AuthUser, @Query() query: AnalyticsQuery) {
    return this.analytics.overview(
      { from: query.from, to: query.to },
      user.platformRole === 'SUPERADMIN',
    );
  }
}
