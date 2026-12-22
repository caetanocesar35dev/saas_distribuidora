import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RequestPurchaseDto } from './purchases.dto';

const PLAN_ID = '00000000-0000-4000-8000-000000000000';

const errorsOf = (body: object) =>
  validateSync(plainToInstance(RequestPurchaseDto, body)).flatMap((e) =>
    Object.values(e.constraints ?? {}),
  );

describe('RequestPurchaseDto ("Li e aceito" antes de pedir a compra)', () => {
  it('passa com o aceite dos termos', () => {
    expect(errorsOf({ planId: PLAN_ID, acceptTerms: true })).toEqual([]);
  });

  it('recusa sem o aceite, com false ou com texto no lugar de true', () => {
    for (const acceptTerms of [undefined, false, 'true', 1]) {
      expect(errorsOf({ planId: PLAN_ID, acceptTerms })).toEqual([
        'É preciso aceitar os termos de uso para pedir a compra.',
      ]);
    }
  });
});
