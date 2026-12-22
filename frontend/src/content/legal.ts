/**
 * Termos de uso e política de privacidade (LGPD), mostrados em /termos e /privacidade e aceitos
 * no cadastro.
 *
 * ⚠️ É um MODELO: preencha os dados de quem opera o sistema nas variáveis `LEGAL_*` do ambiente
 * (ver `.env.example`) e peça a revisão de um advogado antes de usar com clientes de verdade.
 *
 * Só para componentes do servidor (as páginas /termos e /privacidade): as variáveis não são
 * `NEXT_PUBLIC_`, então no navegador viriam vazias.
 *
 * Mudou o texto? Troque `TERMS_VERSION` aqui **e** em `backend/src/auth/terms.ts` (precisam ser
 * iguais: é a versão gravada no aceite de cada conta). Contas antigas não aceitam de novo
 * (decidido pelo usuário, 2026-12-16): a plataforma avisa da mudança por uma notificação.
 */
import { formatCnpj } from "@/lib/format";

export const TERMS_VERSION = "2026-12-16";
export const TERMS_UPDATED_AT = "16/12/2026";

/** Prazos que os termos prometem (decididos pelo usuário, 2026-12-16). */
export const LEGAL_DEADLINES = {
  /** Dias para desistir da compra do sistema com o valor inteiro de volta. */
  purchaseWithdrawalDays: 7,
  /** Dias de aviso antes de o preço da mensalidade mudar. */
  priceChangeNoticeDays: 30,
  /** Dias de aviso antes de o serviço deixar de existir. */
  shutdownNoticeDays: 90,
} as const;

export interface LegalOperator {
  name: string;
  cnpj: string;
  email: string;
  forum: string;
}

const env = (key: string, placeholder: string) => process.env[key]?.trim() || placeholder;

/**
 * Quem opera o sistema, lido do ambiente na hora de montar a página. Variável não preenchida
 * aparece entre colchetes, para ficar claro que falta.
 */
export function legalOperator(): LegalOperator {
  const cnpj = process.env.LEGAL_OPERATOR_CNPJ?.trim();
  return {
    name: env("LEGAL_OPERATOR_NAME", "[NOME DA EMPRESA RESPONSÁVEL PELO SISTEMA]"),
    cnpj: cnpj ? formatCnpj(cnpj) : "[CNPJ]",
    email: env("LEGAL_CONTACT_EMAIL", "[E-MAIL DE CONTATO E DO ENCARREGADO DE DADOS]"),
    forum: env("LEGAL_FORUM", "[CIDADE/UF]"),
  };
}

export interface LegalSection {
  /** Âncora para link direto (`/termos#compra`, usado no "Li e aceito" do pedido de compra). */
  id?: string;
  title: string;
  paragraphs: string[];
}

const { purchaseWithdrawalDays, priceChangeNoticeDays, shutdownNoticeDays } = LEGAL_DEADLINES;

/** Termos de uso com os dados do operador lidos do ambiente. */
export function termsSections(op = legalOperator()): LegalSection[] {
  return [
    {
      title: "1. O que é o serviço",
      paragraphs: [
        `O Minha Distribuidora Online é oferecido por ${op.name} (CNPJ ${op.cnpj}) para distribuidoras de bebidas controlarem vendas (PDV), estoque, caixa, comandas, vasilhames, vendas a prazo (fiado) e despesas, em uma ou mais lojas.`,
        "Ao criar uma conta, você declara que leu e aceita estes termos e a Política de Privacidade, que é maior de 18 anos e que tem poderes para representar a distribuidora cadastrada.",
      ],
    },
    {
      title: "2. Conta e acesso",
      paragraphs: [
        "Você é responsável pelos dados informados no cadastro (nome, e-mail, celular, CNPJ, razão social) e por mantê-los corretos.",
        "A senha é pessoal. Quem tem a conta de dono convida a equipe e define o papel de cada pessoa (dono, gerente ou atendente) em cada loja, e responde pelo uso que a equipe faz do sistema.",
        "Avise-nos imediatamente se suspeitar de uso indevido da sua conta. Você pode encerrar as sessões de todos os aparelhos em Minha conta.",
        "Se você esquecer a senha e também perder o acesso ao seu e-mail, o nosso suporte pode, depois de confirmar que o pedido é seu, trocar a sua senha por uma provisória. Ela precisa ser trocada no primeiro acesso, e você recebe um aviso por e-mail.",
      ],
    },
    {
      title: "3. Teste grátis e assinatura",
      paragraphs: [
        "A conta começa com 14 dias de teste grátis, sem cartão. Depois, o uso depende do pagamento da assinatura do plano escolhido.",
        "Se o teste acabar ou a mensalidade ficar em atraso por mais de 5 dias, o sistema não é bloqueado: passa a funcionar somente para consulta. Continua sendo possível ver todos os dados, fechar o caixa já aberto e pagar a assinatura. O acesso completo volta assim que o pagamento for confirmado.",
        "Os valores e limites de cada plano (quantidade de lojas e de funcionários, com ou sem acesso ao sistema) são os informados no momento da contratação. O responsável pela assinatura pode trocar de plano quando quiser: a troca vale na hora e o novo valor, a partir da próxima cobrança. Só é possível ir para um plano menor se as lojas e os funcionários cadastrados couberem nele.",
        `O preço da mensalidade pode mudar. Avisaremos por e-mail e no sistema com pelo menos ${priceChangeNoticeDays} dias de antecedência, e quem não concordar pode cancelar antes de o novo preço valer, sem multa. Quem comprou o sistema (item 4) não paga nada a mais.`,
        "Cancelar a assinatura interrompe as próximas cobranças. A mensalidade já paga não é devolvida: o teste grátis serve para conhecer o sistema antes de pagar.",
        "Cada assinatura é de uma só empresa (um CNPJ), com as lojas dela; outra empresa precisa da própria assinatura. Não é permitido dividir uma assinatura entre negócios de titulares diferentes, sem relação societária entre si. Constatado o compartilhamento, podemos exigir que cada negócio tenha a própria assinatura ou cancelar a conta, avisando o responsável pela assinatura.",
      ],
    },
    {
      id: "compra",
      title: "4. Compra do sistema (pagamento único)",
      paragraphs: [
        "Alguns planos podem ser comprados com um pagamento único, em vez da mensalidade. A compra dá o direito de usar o sistema no plano comprado por prazo indeterminado, sem mensalidade, enquanto o serviço for oferecido (item 8).",
        "Mensalidades já pagas não são descontadas do valor da compra.",
        "Para subir de plano depois de comprar, você paga a diferença entre os preços únicos dos dois planos, pelos valores do dia. Não existe troca para um plano menor nem devolução de diferença.",
        `Você pode desistir da compra em até ${purchaseWithdrawalDays} dias da confirmação do pagamento e receber o valor inteiro de volta. A compra é desfeita e a conta volta a seguir as regras da assinatura (item 3). Depois desse prazo, a compra não é reembolsada.`,
        "Os limites de lojas e de funcionários do plano comprado continuam valendo.",
      ],
    },
    {
      title: "5. Programa de indicação",
      paragraphs: [
        "Quem se cadastra com um código de indicação ganha desconto na primeira mensalidade depois do teste, no percentual informado no cadastro. Quem indicou só recebe a recompensa (desconto ou comissão) quando o indicado paga pela primeira vez (a primeira mensalidade ou a compra do sistema). O código só pode ser informado no cadastro.",
        "Quando o código é de um representante, ele acompanha no portal dele o nome da distribuidora que usou o código, a data do cadastro e a situação da indicação (em teste, pagou ou cancelada), sem nenhum outro dado. As regras da comissão dos representantes são combinadas com cada um deles.",
        "Podemos cancelar indicações feitas com contas duplicadas ou de forma fraudulenta, junto com os descontos e comissões ainda não usados ou pagos.",
      ],
    },
    {
      title: "6. Dados de clientes e funcionários da distribuidora",
      paragraphs: [
        "Os dados que você cadastra sobre os clientes da distribuidora (nome, telefone, endereço, compras, dívidas e limite de crédito) e sobre as pessoas que trabalham nela (nome, função, salário, encargos, diárias, vales e empréstimos) são de sua responsabilidade. Em relação a eles, a distribuidora é a controladora e nós somos operadores: tratamos esses dados só para prestar o serviço, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).",
        "Cadastre apenas os dados necessários e tenha base legal para tratá-los (por exemplo, para registrar uma venda a prazo combinada com o cliente).",
        "Os comprovantes enviados pelo WhatsApp são mandados por você: o sistema só abre o WhatsApp com o texto pronto.",
      ],
    },
    {
      title: "7. Uso adequado e responsabilidade",
      paragraphs: [
        "Não é permitido usar o sistema para fins ilegais, tentar acessar dados de outras empresas, contornar limites de acesso, revender ou ceder o acesso a terceiros ou sobrecarregar o serviço.",
        "O sistema não emite nota fiscal e não é documento fiscal. Ele não substitui as obrigações fiscais, trabalhistas e contábeis da distribuidora: as contas de despesas, salários e resultado servem só para acompanhar o negócio.",
        "Trabalhamos para manter o serviço disponível e os dados seguros, mas podem ocorrer interrupções para manutenção ou por falhas de terceiros (internet, hospedagem).",
        "Não respondemos por prejuízos causados por dados informados de forma incorreta, uso indevido das contas da sua equipe ou falta de conexão com a internet no local de uso.",
      ],
    },
    {
      title: "8. Encerramento",
      paragraphs: [
        "Você pode cancelar a assinatura quando quiser. Os registros financeiros e o histórico de alterações são mantidos pelo prazo exigido em lei, conforme a Política de Privacidade.",
        "Podemos suspender contas que violem estes termos, avisando o responsável pela assinatura.",
        `Se um dia o serviço deixar de ser oferecido, avisaremos por e-mail e no sistema com pelo menos ${shutdownNoticeDays} dias de antecedência. Nesse período, a distribuidora pode pedir uma cópia dos dados dela. O encerramento do serviço não gera devolução de mensalidades nem do valor da compra.`,
      ],
    },
    {
      title: "9. Alterações e foro",
      paragraphs: [
        "Estes termos podem mudar. Avisaremos no sistema antes de a nova versão valer, com a data a partir da qual ela vale. Continuar usando o sistema depois dessa data significa aceitar a nova versão; quem não concordar pode cancelar a assinatura.",
        `Fica eleito o foro da comarca de ${op.forum} para resolver questões sobre estes termos. Dúvidas: ${op.email}.`,
      ],
    },
  ];
}

/** Política de privacidade com os dados do operador lidos do ambiente. */
export function privacySections(op = legalOperator()): LegalSection[] {
  return [
    {
      title: "1. Quem somos",
      paragraphs: [
        `${op.name} (CNPJ ${op.cnpj}) é a controladora dos dados das contas de acesso ao sistema e operadora dos dados que cada distribuidora cadastra sobre os próprios clientes e funcionários. Contato do encarregado de dados (LGPD): ${op.email}.`,
      ],
    },
    {
      title: "2. Quais dados tratamos",
      paragraphs: [
        "Conta de acesso: nome, e-mail, celular (WhatsApp), senha (guardada só em forma criptografada, que nem nós conseguimos ler), papel em cada loja e data e versão do aceite destes termos.",
        "Distribuidora e lojas: CNPJ, razão social, nome fantasia, endereço e telefone das lojas.",
        "Clientes da distribuidora: nome, telefone, endereço, limite de crédito, compras, dívidas de fiado e vasilhames emprestados, cadastrados pela própria distribuidora.",
        "Pessoas que trabalham na distribuidora, com ou sem acesso ao sistema: nome, função, como recebem, salário, encargos, diárias, vales e empréstimos, anotados pela própria distribuidora para calcular o resultado do mês. Salários e encargos são vistos só pelos donos da empresa; as diárias e os vales, também pelo gerente da loja.",
        "Operação: vendas, caixa, estoque, despesas e o histórico de alterações (quem mudou o quê e quando), usado para auditoria.",
        "Uso do sistema: para dar suporte e saber se o sistema está sendo útil, vemos de cada distribuidora a situação da conta, o plano, a cidade e o estado, a data da última venda e quantas vendas foram registradas em 30 dias. Não vemos valores de venda, lucro, produtos nem os clientes da distribuidora.",
        "Enquetes: guardamos o voto de cada pessoa, para ela poder mudar até o prazo. A nossa equipe vê só os totais de cada opção, nunca quem votou em quê.",
        "Indicação: como você conheceu o sistema (a resposta do cadastro), o código usado no cadastro e quem indicou. De representantes que indicam o sistema sem usá-lo: nome, telefone, e-mail e chave Pix, usados só para pagar a comissão combinada; quem usa o portal do representante também tem e-mail e senha de acesso, e o registro de quando trocou a chave Pix (por segurança).",
        "Dados técnicos: endereço IP, navegador e data de cada acesso (para segurança e para limitar tentativas de login) e cookies de sessão.",
      ],
    },
    {
      title: "3. Quem da nossa equipe vê",
      paragraphs: [
        "Os administradores e o suporte da plataforma veem os dados da conta (nome, e-mail e celular de quem usa o sistema, a empresa, as lojas, o plano e a situação da assinatura) para atender, cobrar e prevenir fraudes. O suporte pode trocar a senha de uma conta a pedido do titular (item 2 dos Termos de uso).",
      ],
    },
    {
      title: "4. Para que usamos",
      paragraphs: [
        "Para prestar o serviço contratado (execução de contrato), cumprir obrigações legais, garantir a segurança das contas e prevenir fraudes (legítimo interesse), enviar e-mails do próprio sistema (redefinição de senha, convites, avisos sobre o teste e a assinatura) e mostrar avisos e enquetes dentro do sistema.",
        "O celular é usado para o suporte e para assuntos da assinatura.",
        "Não vendemos dados e não os usamos para publicidade de terceiros.",
      ],
    },
    {
      title: "5. Com quem compartilhamos",
      paragraphs: [
        "Com fornecedores necessários para o serviço funcionar: hospedagem e banco de dados, envio de e-mails e, quando houver, o processador de pagamentos da assinatura (os dados do cartão são digitados direto no processador e nunca passam pelo nosso sistema).",
        "Alguns desses fornecedores, como o de envio de e-mails, podem guardar dados fora do Brasil. Só usamos fornecedores que oferecem proteção adequada aos dados, como pede a LGPD (art. 33).",
        "Ao digitar um CNPJ no cadastro ou nas lojas, o seu navegador consulta um serviço público de CNPJ (publica.cnpj.ws) para preencher razão social, nome fantasia e endereço. Só o CNPJ é enviado.",
        "Ao digitar o CEP no cadastro de um cliente ou de uma loja, o seu navegador consulta um serviço público de CEP (viacep.com.br) para preencher rua, bairro, cidade e UF. Só o CEP é enviado, sem o nome nem outros dados do cliente.",
        "Quando você manda um comprovante pelo WhatsApp, o sistema só abre o WhatsApp com o texto pronto. O envio é feito por você, e a mensagem passa a seguir as regras do WhatsApp.",
        "Com o representante que indicou a sua distribuidora, se você se cadastrou com o código dele: só o nome da distribuidora, a data do cadastro e a situação da indicação, para ele acompanhar a comissão. Ele não vê CNPJ, contatos, lojas nem vendas.",
        "Com autoridades, quando exigido por lei ou ordem judicial.",
      ],
    },
    {
      title: "6. Cookies e dados no navegador",
      paragraphs: [
        "Usamos apenas cookies essenciais para manter você conectado com segurança. Eles não podem ser lidos por scripts da página e não são usados para rastreamento ou publicidade. O navegador também guarda preferências locais, como a última loja aberta e as configurações da impressora de comprovantes.",
      ],
    },
    {
      title: "7. Por quanto tempo guardamos",
      paragraphs: [
        "Enquanto a conta estiver ativa. Registros financeiros, de vendas e o histórico de alterações são mantidos pelo prazo exigido pela legislação fiscal e para defesa em processos (em geral, 5 anos). Depois disso, os dados são eliminados ou anonimizados.",
        "Os registros de acesso (IP e data) são guardados por pelo menos 6 meses, como exige o Marco Civil da Internet (Lei 12.965/2014).",
        "Por segurança e auditoria, um registro excluído no sistema é marcado como excluído e deixa de aparecer, mas continua guardado até o fim desse prazo.",
      ],
    },
    {
      title: "8. Seus direitos",
      paragraphs: [
        "Você pode pedir confirmação de que tratamos seus dados, acesso, correção, anonimização ou eliminação do que for desnecessário, portabilidade, informação sobre compartilhamentos e revogação do consentimento, nos termos do art. 18 da LGPD.",
        `Pedidos sobre dados de clientes ou funcionários de uma distribuidora devem ser feitos primeiro à própria distribuidora, que é a controladora; nós a apoiamos no atendimento. Para os demais, escreva para ${op.email}.`,
      ],
    },
    {
      title: "9. Segurança",
      paragraphs: [
        "Senhas criptografadas, conexão segura (HTTPS), sessões que expiram, cada empresa enxergando só os próprios dados e cada pessoa só o que o seu papel permite, além do registro de todas as alterações.",
        "Se houver um incidente de segurança que possa causar risco relevante, avisaremos os afetados e a Autoridade Nacional de Proteção de Dados (ANPD), como manda a lei.",
      ],
    },
    {
      title: "10. Alterações",
      paragraphs: [
        "Esta política pode ser atualizada. A data da versão em vigor fica no topo da página, e mudanças importantes serão avisadas no sistema.",
      ],
    },
  ];
}
