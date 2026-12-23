import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsOptional, IsUUID, Matches } from 'class-validator';
import {
  DAY_MESSAGE,
  DAY_REGEX,
  MONTH_MESSAGE,
  MONTH_REGEX,
} from '../common/utils/month';

/** `?storeIds=a,b` ou `?storeIds=a&storeIds=b` → lista sem repetição (vazia = todas as lojas). */
export const toIdList = ({ value }: { value: unknown }) => {
  const parts = (Array.isArray(value) ? value : [value])
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : []))
    .map((v) => v.trim())
    .filter(Boolean);
  return parts.length > 0 ? [...new Set(parts)] : undefined;
};

/** Lojas escolhidas no relatório da empresa (sem nada = todas). */
export class StoreFilterQuery {
  @IsOptional()
  @Transform(toIdList)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true, message: 'Loja inválida.' })
  storeIds?: string[];
}

/**
 * Painel da empresa (decidido pelo usuário, 2026-12-22): intervalo de dias e lojas. Sem datas = do
 * dia 1º do mês até hoje.
 */
export class CompanyDashboardQuery extends StoreFilterQuery {
  @IsOptional()
  @Matches(DAY_REGEX, { message: DAY_MESSAGE })
  from?: string;

  @IsOptional()
  @Matches(DAY_REGEX, { message: DAY_MESSAGE })
  to?: string;
}

/**
 * Lucro bruto e líquido da empresa: um mês (`month`) ou um intervalo de meses (`from` a `to`,
 * inclusive), porque as despesas são lançadas por mês. Sem nada = o mês atual.
 */
export class CompanyResultQuery extends StoreFilterQuery {
  @IsOptional()
  @Matches(MONTH_REGEX, { message: MONTH_MESSAGE })
  month?: string;

  @IsOptional()
  @Matches(MONTH_REGEX, { message: MONTH_MESSAGE })
  from?: string;

  @IsOptional()
  @Matches(MONTH_REGEX, { message: MONTH_MESSAGE })
  to?: string;
}
