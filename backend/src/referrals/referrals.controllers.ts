import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  BillingOwner,
  CurrentRepresentative,
  CurrentUser,
  RepresentativeOnly,
  RequirePlatformRole,
  Tenant,
} from '../common/decorators/access.decorators';
import type {
  AuthUser,
  OrgTenant,
  RepresentativeContext,
} from '../common/decorators/access.decorators';
import {
  CancelReferralDto,
  CommissionPaidDto,
  CreateRepresentativeDto,
  InviteRepresentativeDto,
  ListReferralsQuery,
  ListRepresentativesQuery,
  UpdatePixKeyDto,
  UpdateRepresentativeDto,
} from './referrals.dto';
import { ReferralsService } from './referrals.service';
import { RepresentativePortalService } from './representative-portal.service';

/** "Indique e ganhe": só o responsável pela assinatura (é quem recebe o desconto). */
@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations/:organizationId/referral')
export class OrganizationReferralController {
  constructor(private readonly referrals: ReferralsService) {}

  @BillingOwner()
  @Get()
  get(@Tenant() tenant: OrgTenant) {
    return this.referrals.forOrganization(tenant.organizationId);
  }
}

// Rotas da plataforma: SUPPORT só lê; SUPERADMIN lê e escreve.

@ApiTags('platform')
@ApiBearerAuth()
@RequirePlatformRole('SUPPORT', 'SUPERADMIN')
@Controller('platform/representatives')
export class PlatformRepresentativesController {
  constructor(private readonly referrals: ReferralsService) {}

  /** `?deleted=true` lista os excluídos. */
  @Get()
  list(@Query() query: ListRepresentativesQuery) {
    return this.referrals.listRepresentatives(query.deleted ?? false);
  }

  @RequirePlatformRole('SUPERADMIN')
  @Post()
  create(@Body() dto: CreateRepresentativeDto) {
    return this.referrals.createRepresentative(dto);
  }

  @RequirePlatformRole('SUPERADMIN')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateRepresentativeDto) {
    return this.referrals.updateRepresentative(id, dto);
  }

  @RequirePlatformRole('SUPERADMIN')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.referrals.removeRepresentative(id);
  }

  @RequirePlatformRole('SUPERADMIN')
  @HttpCode(200)
  @Post(':id/restore')
  restore(@Param('id') id: string) {
    return this.referrals.restoreRepresentative(id);
  }

  /** Libera (ou reenvia) o acesso ao portal do representante para o e-mail informado. */
  @RequirePlatformRole('SUPERADMIN')
  @HttpCode(200)
  @Post(':id/portal')
  invitePortal(@Param('id') id: string, @Body() dto: InviteRepresentativeDto) {
    return this.referrals.invitePortal(id, dto.email);
  }

  @RequirePlatformRole('SUPERADMIN')
  @Delete(':id/portal')
  removePortal(@Param('id') id: string) {
    return this.referrals.removePortal(id);
  }
}

/** Portal do representante: só quem a plataforma ligou a um representante ativo. */
@ApiTags('representative')
@ApiBearerAuth()
@RepresentativeOnly()
@Controller('representative')
export class RepresentativePortalController {
  constructor(private readonly portal: RepresentativePortalService) {}

  /** Código, chave Pix, totais e as indicações feitas com o código. */
  @Get()
  overview(@CurrentRepresentative() rep: RepresentativeContext) {
    return this.portal.overview(rep.representativeId);
  }

  /** Troca a chave Pix (pede a senha da conta; avisa por e-mail). */
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @Put('pix-key')
  updatePixKey(
    @CurrentRepresentative() rep: RepresentativeContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePixKeyDto,
  ) {
    return this.portal.updatePixKey(rep.representativeId, user.id, dto);
  }
}

@ApiTags('platform')
@ApiBearerAuth()
@RequirePlatformRole('SUPPORT', 'SUPERADMIN')
@Controller('platform/referrals')
export class PlatformReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get()
  list(@Query() query: ListReferralsQuery) {
    return this.referrals.listReferrals(query);
  }

  /** Painel (antes de `:id`). */
  @Get('summary')
  summary() {
    return this.referrals.summary();
  }

  @RequirePlatformRole('SUPERADMIN')
  @HttpCode(200)
  @Post(':id/commission-paid')
  commissionPaid(@Param('id') id: string, @Body() dto: CommissionPaidDto) {
    return this.referrals.markCommissionPaid(id, dto.note);
  }

  @RequirePlatformRole('SUPERADMIN')
  @HttpCode(200)
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelReferralDto) {
    return this.referrals.cancelReferral(id, dto.reason);
  }
}
