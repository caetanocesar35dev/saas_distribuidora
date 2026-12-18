import { PlatformRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  PERSON_NAME_MESSAGE,
  PERSON_NAME_REGEX,
} from '../../common/utils/person-name';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export const ADMIN_ACTIONS = ['GRANT', 'CHANGE_ROLE', 'REVOKE'] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

type Dto = RequestAdminChangeDto;

/**
 * Pedido de mudança nos administradores, com o PIN. O e-mail se chama `adminEmail` (e não `email`)
 * porque o throttler usa `body.email` na chave: com esse nome, dava para escapar do limite.
 */
export class RequestAdminChangeDto {
  /** GRANT = dar acesso; CHANGE_ROLE = trocar o papel; REVOKE = tirar o acesso. */
  @IsIn(ADMIN_ACTIONS)
  action: AdminAction;

  @IsString()
  @IsNotEmpty({ message: 'Informe o PIN.' })
  @MaxLength(12)
  pin: string;

  @ValidateIf((dto: Dto) => dto.action === 'GRANT')
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'E-mail inválido.' })
  @MaxLength(160)
  adminEmail?: string;

  @ValidateIf((dto: Dto) => dto.action === 'GRANT')
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome.' })
  @MaxLength(120)
  @Matches(PERSON_NAME_REGEX, { message: PERSON_NAME_MESSAGE })
  name?: string;

  @ValidateIf((dto: Dto) => dto.action !== 'GRANT')
  @IsUUID()
  userId?: string;

  @ValidateIf((dto: Dto) => dto.action !== 'REVOKE')
  @IsEnum(PlatformRole)
  role?: PlatformRole;
}

/** A plataforma pede para redefinir a senha de um usuário (manda o código ao administrador). */
export class RequestPasswordResetDto {
  @IsUUID('all', { message: 'Usuário inválido.' })
  userId: string;
}

export class ConfirmAdminChangeDto {
  @Transform(trim)
  @Matches(/^\d{6}$/, { message: 'O código tem 6 números.' })
  code: string;
}
