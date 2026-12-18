import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { IsNewPassword, passwordProblem } from './password';

class Body {
  @IsNewPassword()
  password: unknown;
}

const errorsOf = (password: unknown) =>
  validateSync(plainToInstance(Body, { password })).flatMap((e) =>
    Object.values(e.constraints ?? {}),
  );

describe('regra da senha nova', () => {
  it('vale com 8+ caracteres, maiúscula, número e caractere especial', () => {
    expect(passwordProblem('Senha@123')).toBeNull();
    expect(passwordProblem('Ácido#99x')).toBeNull(); // maiúscula com acento conta
    expect(passwordProblem('Abcdef1.')).toBeNull(); // ponto é especial
  });

  it('diz exatamente o que falta', () => {
    expect(passwordProblem('Senha123')).toBe(
      'A senha precisa ter um caractere especial (como ! @ # $ %).',
    );
    expect(passwordProblem('senha@123')).toBe(
      'A senha precisa ter uma letra maiúscula.',
    );
    expect(passwordProblem('Senha@abc')).toBe('A senha precisa ter um número.');
    expect(passwordProblem('Se@1')).toBe(
      'A senha precisa ter no mínimo 8 caracteres.',
    );
    expect(passwordProblem('123456')).toBe(
      'A senha precisa ter no mínimo 8 caracteres, uma letra maiúscula e um caractere especial (como ! @ # $ %).',
    );
  });

  it('espaço não conta como caractere especial', () => {
    expect(passwordProblem('Senha 123')).toMatch(/caractere especial/);
  });

  it('mais de 72 caracteres é recusada (limite do bcrypt)', () => {
    expect(passwordProblem(`Aa1!${'x'.repeat(69)}`)).toMatch(/no máximo 72/);
  });

  it('no DTO, a mensagem é a do que falta', () => {
    expect(errorsOf('Senha@123')).toEqual([]);
    expect(errorsOf('senha123')).toEqual([
      'A senha precisa ter uma letra maiúscula e um caractere especial (como ! @ # $ %).',
    ]);
    expect(errorsOf(undefined)).toEqual(['Informe a senha.']);
    expect(errorsOf(12345678)).toEqual(['Informe a senha.']);
  });
});
