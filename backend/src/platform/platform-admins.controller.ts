import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  RequirePlatformRole,
} from '../common/decorators/access.decorators';
import type { AuthUser } from '../common/decorators/access.decorators';
import {
  ConfirmAdminChangeDto,
  RequestAdminChangeDto,
  RequestPasswordResetDto,
} from './dto/admins.dto';
import { PasswordResetsService } from './password-resets.service';
import { PlatformAdminsService } from './platform-admins.service';

const HOUR = 3_600_000;

/**
 * Administradores da plataforma. Mudar exige o PIN (1º passo, que manda o código por e-mail) e o
 * código (2º passo). Só SUPERADMIN muda; o suporte só vê a lista.
 */
@ApiTags('platform')
@ApiBearerAuth()
@RequirePlatformRole('SUPPORT', 'SUPERADMIN')
@Controller('platform/admins')
export class PlatformAdminsController {
  constructor(private readonly admins: PlatformAdminsService) {}

  @Get()
  list() {
    return this.admins.list();
  }

  @RequirePlatformRole('SUPERADMIN')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(200)
  @Post('changes')
  request(@CurrentUser() actor: AuthUser, @Body() dto: RequestAdminChangeDto) {
    return this.admins.request(actor, dto);
  }

  @RequirePlatformRole('SUPERADMIN')
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(200)
  @Post('changes/:id/confirm')
  confirm(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: ConfirmAdminChangeDto,
  ) {
    return this.admins.confirm(actor, id, dto.code);
  }
}

/**
 * Redefinir a senha de um usuário que perdeu o acesso ao e-mail (decidido pelo usuário, 2026-12-14).
 * Administrador e suporte podem; confirma com o código mandado ao e-mail de quem pede (sem PIN).
 */
@ApiTags('platform')
@ApiBearerAuth()
@RequirePlatformRole('SUPPORT', 'SUPERADMIN')
@Controller('platform/password-resets')
export class PlatformPasswordResetsController {
  constructor(private readonly resets: PasswordResetsService) {}

  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(200)
  @Post()
  request(
    @CurrentUser() actor: AuthUser,
    @Body() dto: RequestPasswordResetDto,
  ) {
    return this.resets.request(actor, dto.userId);
  }

  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(200)
  @Post(':id/confirm')
  confirm(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: ConfirmAdminChangeDto,
  ) {
    return this.resets.confirm(actor, id, dto.code);
  }
}
