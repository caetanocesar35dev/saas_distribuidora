import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import {
  RepresentativeContext,
  REPRESENTATIVE_KEY,
} from '../decorators/access.decorators';

/**
 * Rotas do portal do representante (`@RepresentativeOnly()`): o usuário logado precisa estar ligado
 * a um representante não excluído. Confere a cada requisição, então tirar o acesso ou excluir o
 * representante na plataforma bloqueia na hora, mesmo com a sessão aberta.
 */
@Injectable()
export class RepresentativeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const required = this.reflector.getAllAndOverride<boolean>(
      REPRESENTATIVE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;

    const request = context.switchToHttp().getRequest();
    const userId: string | undefined = request.user?.id;
    const rep = userId
      ? await this.prisma.salesRepresentative.findFirst({
          where: { userId },
          select: { id: true },
        })
      : null;
    if (!rep)
      throw new ForbiddenException('Acesso restrito aos representantes.');
    request.representative = {
      representativeId: rep.id,
    } satisfies RepresentativeContext;
    return true;
  }
}
