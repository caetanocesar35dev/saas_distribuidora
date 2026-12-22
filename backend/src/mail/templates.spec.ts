import {
  escapeHtml,
  inviteEmail,
  lowStockEmail,
  passwordChangedEmail,
  passwordResetEmail,
  paymentConfirmedEmail,
  planChangedEmail,
  referralRewardEmail,
  subscriptionCanceledEmail,
  subscriptionReminderEmail,
  welcomeEmail,
} from './templates';

describe('templates de e-mail', () => {
  const url = 'http://localhost:3000/redefinir-senha?token=a.b&x=1';

  it('redefinição de senha: assunto, botão com o link e validade de 30 minutos', () => {
    const email = passwordResetEmail('Maria', url);
    expect(email.subject).toBe(
      'Redefinição de senha - Minha Distribuidora Online',
    );
    expect(email.text).toContain('Olá, Maria.');
    expect(email.text).toContain(`Criar nova senha: ${url}`);
    expect(email.text).toContain('30 minutos');
    // no HTML, o & do link vira &amp; (atributo válido) e aparece no botão e no endereço de reserva
    expect(email.html).toContain(
      'href="http://localhost:3000/redefinir-senha?token=a.b&amp;x=1"',
    );
    expect(email.html.match(/href="/g)).toHaveLength(2);
    expect(email.html).toContain('Criar nova senha');
  });

  it('convite: empresa e quem convidou no assunto e no texto, validade de 7 dias', () => {
    const email = inviteEmail('João', 'Bebidas Centro', 'Ana Dona', url);
    expect(email.subject).toBe(
      'Convite para Bebidas Centro - Minha Distribuidora Online',
    );
    expect(email.text).toContain(
      'Ana Dona convidou você para usar o sistema de Bebidas Centro',
    );
    expect(email.text).toContain('7 dias');
    expect(email.html).toContain('Criar minha senha e acessar');
  });

  it('convite para quem já tem conta: entrar com a senha de sempre, sem falar em criar senha', () => {
    const email = inviteEmail(
      'João',
      'Bebidas Centro',
      'Ana Dona',
      'http://localhost:3000/login',
      true,
    );
    expect(email.text).toContain('Você já tem conta');
    expect(email.text).toContain('Esqueci a senha');
    expect(email.html).toContain('Entrar no sistema');
    expect(email.text).not.toContain('crie a sua senha');
    expect(email.html).not.toContain('Criar minha senha');
  });

  it('lembrete de assinatura: usa o assunto e o texto do job, com o botão para o sistema', () => {
    const email = subscriptionReminderEmail(
      'Carlos',
      'Seu período de teste termina amanhã',
      'Assine um plano.',
      'http://localhost:3000/login',
    );
    expect(email.subject).toBe('Seu período de teste termina amanhã');
    expect(email.text).toContain('Assine um plano.');
    expect(email.text).toContain(
      'Acessar o sistema: http://localhost:3000/login',
    );
  });

  it('boas-vindas: empresa no assunto, fim do teste e primeiros passos', () => {
    const email = welcomeEmail('Maria', 'Bebidas Centro', '13/11/2026', url);
    expect(email.subject).toContain('Bebidas Centro');
    expect(email.text).toContain('até 13/11/2026');
    expect(email.text).toContain('Para começar');
    // sem data de teste (conta antiga), a frase do teste some
    expect(welcomeEmail('Maria', 'X', null, url).text).not.toContain(
      'de graça',
    );
  });

  it('senha alterada: aviso de segurança com o link para redefinir', () => {
    const email = passwordChangedEmail('Maria', url);
    expect(email.subject).toBe(
      'Sua senha foi alterada - Minha Distribuidora Online',
    );
    expect(email.text).toContain(`Não fui eu: redefinir a senha: ${url}`);
  });

  it('indicação: meses e porcentagem no assunto, singular para 1 mês', () => {
    expect(referralRewardEmail('Ana', 'Bar do Zé', 2, 20, url).subject).toBe(
      'Você ganhou 2 meses com 20% de desconto - Minha Distribuidora Online',
    );
    const one = referralRewardEmail('Ana', 'Bar do Zé', 1, 20, url);
    expect(one.subject).toContain('1 mês com 20%');
    expect(one.text).toContain('Bar do Zé se cadastrou');
  });

  describe('assinatura: pagamento, plano e cancelamento', () => {
    const subscriptionUrl = 'http://localhost:3000/empresa/abc/assinatura';

    it('mensalidade paga: plano e valor por mês, botão para a assinatura, sem nota fiscal', () => {
      const email = paymentConfirmedEmail(
        'Ana',
        {
          organizationName: 'Bebidas Centro',
          planName: 'Básico',
          amount: 'R$ 179,00',
          kind: 'subscription',
        },
        subscriptionUrl,
      );
      expect(email.subject).toBe(
        'Pagamento confirmado - Minha Distribuidora Online',
      );
      expect(email.text).toContain('assinatura de Bebidas Centro');
      expect(email.text).toContain('Plano: Básico, R$ 179,00 por mês.');
      expect(email.text).toContain(`Ver minha assinatura: ${subscriptionUrl}`);
      expect(email.text).toContain('não é nota fiscal');
    });

    it('compra: pagamento único e o prazo de desistência; sem prazo, não fala em desistir', () => {
      const info = {
        organizationName: 'Bebidas Centro',
        planName: 'Avançado',
        amount: 'R$ 8.964,00',
        kind: 'purchase' as const,
      };
      const email = paymentConfirmedEmail(
        'Ana',
        { ...info, withdrawalDays: 7 },
        subscriptionUrl,
      );
      expect(email.subject).toBe(
        'Compra confirmada - Minha Distribuidora Online',
      );
      expect(email.text).toContain('Valor pago: R$ 8.964,00, pagamento único.');
      expect(email.text).toContain('não paga mais mensalidade');
      expect(email.text).toContain('desistir em até 7 dias');
      expect(
        paymentConfirmedEmail('Ana', info, subscriptionUrl).text,
      ).not.toContain('desistir');
    });

    it('plano alterado: limites no singular e sem limite; aviso de segurança quando foi o dono', () => {
      const base = {
        organizationName: 'Bebidas Centro',
        fromPlanName: 'Básico',
        toPlanName: 'Essencial',
        maxStores: 1,
        maxEmployees: 7,
        monthlyPrice: 'R$ 99,00',
        changedBy: 'owner' as const,
      };
      const byOwner = planChangedEmail('Ana', base, subscriptionUrl);
      expect(byOwner.subject).toBe(
        'Plano alterado para Essencial - Minha Distribuidora Online',
      );
      expect(byOwner.text).toContain('até 1 loja e até 7 funcionários');
      expect(byOwner.text).toContain(
        'R$ 99,00 por mês, vale a partir da próxima mensalidade',
      );
      expect(byOwner.text).toContain('Se não foi você');

      const byPlatform = planChangedEmail(
        'Ana',
        {
          ...base,
          maxStores: null,
          maxEmployees: null,
          monthlyPrice: null,
          changedBy: 'platform',
        },
        subscriptionUrl,
      );
      expect(byPlatform.text).toContain('A nossa equipe alterou o plano');
      expect(byPlatform.text).toContain(
        'lojas sem limite e funcionários sem limite',
      );
      expect(byPlatform.text).toContain('continua sem mensalidade');
    });

    it('cancelada: somente leitura, o que continua liberado e como voltar; escapa o nome no HTML', () => {
      const email = subscriptionCanceledEmail(
        'Ana',
        'Bar & Cia',
        subscriptionUrl,
      );
      expect(email.subject).toBe(
        'Assinatura cancelada - Minha Distribuidora Online',
      );
      expect(email.text).toContain('somente leitura');
      expect(email.text).toContain('receber fiado ficam bloqueados');
      expect(email.text).toContain('assinar de novo');
      expect(email.html).toContain('Bar &amp; Cia');
    });
  });

  it('estoque baixo: um produto ou vários, com estoque e mínimo em tabela, sem custo', () => {
    const one = lowStockEmail(
      'Ana',
      'Loja Centro',
      [{ name: 'Skol lata', stock: 18, minStock: 48 }],
      url,
    );
    expect(one.subject).toBe('Estoque baixo: Skol lata - Loja Centro');
    expect(one.text).toContain('- Skol lata | Em estoque: 18 | Mínimo: 48');
    expect(one.text).toContain('Configurações › Estoque baixo');

    const many = lowStockEmail(
      'Ana',
      'Bar & Cia',
      [
        { name: '<Whisky>', stock: 2, minStock: 3 },
        { name: 'Gelo', stock: 1200, minStock: 1500 },
      ],
      url,
    );
    expect(many.subject).toBe('Estoque baixo: 2 produtos - Bar & Cia');
    expect(many.text).toContain('Gelo | Em estoque: 1.200 | Mínimo: 1.500');
    expect(many.html).toContain('&lt;Whisky&gt;');
    expect(many.html).not.toContain('<Whisky>');
    expect(many.html).toContain('<table');
    expect(many.text).not.toMatch(/custo/i);
  });

  it('escapa o texto variável no HTML (nome, empresa) e não no texto puro', () => {
    const email = inviteEmail('<b>Zé</b>', 'Bar & Cia "Top"', 'Ana', url);
    expect(email.html).not.toContain('<b>Zé</b>');
    expect(email.html).toContain('&lt;b&gt;Zé&lt;/b&gt;');
    expect(email.html).toContain('Bar &amp; Cia &quot;Top&quot;');
    expect(email.text).toContain('Olá, <b>Zé</b>.');
    expect(escapeHtml(`<a href='x'>&`)).toBe('&lt;a href=&#39;x&#39;&gt;&amp;');
  });
});
