import type { Article } from "./types";

/** Artigos para o representante (indica o sistema sem usá-lo), no portal dele. */
export const representante: Article[] = [
  {
    id: "representante-portal",
    category: "representante",
    title: "Portal do representante",
    purpose:
      "Acompanhar as distribuidoras que se cadastraram com o seu código, as comissões a receber e as já pagas, e manter a sua chave Pix.",
    where: "Entre com o seu e-mail e senha: o portal abre sozinho (ou Menu do usuário › Portal do representante)",
    minRole: null,
    who: "Representantes com acesso liberado pela equipe da plataforma",
    audience: [],
    steps: [
      "O acesso é liberado pela equipe da plataforma: você recebe um e-mail com o link para criar a sua senha (vale 7 dias). Depois, entre pela tela de entrada com o seu e-mail e a senha.",
      "No alto aparecem os totais: quantas distribuidoras se cadastraram com o seu código, quantas já pagaram, quanto você tem a receber e quanto já recebeu.",
      "Em Seu código ficam o código e o link de cadastro. Use Divulgar no WhatsApp para mandar a mensagem pronta, ou copie o link e o código. Quem se cadastra pelo link já encontra Representante marcado em como conheceu o sistema e entra com o código preenchido e ganha 30% de desconto na primeira mensalidade depois do teste grátis.",
      "Em Distribuidoras que usaram o seu código aparece cada cadastro, com a situação: Em teste grátis (até quando), Teste acabou, ainda não pagou, Assinou ou Comprou o sistema (com o plano) e Cancelada.",
      "A comissão vale quando a distribuidora paga pela primeira vez: a 1ª mensalidade ou a compra do sistema. É uma só por distribuidora, com o valor do plano que ela escolheu. Ela aparece como A receber e, quando a plataforma manda o Pix, como Paga (com a data).",
      "Em Onde você recebe fica a sua chave Pix. Para trocar, clique em Trocar chave Pix, digite a chave nova e a sua senha. Você recebe um e-mail avisando da troca, e as próximas comissões vão para a chave nova.",
      "Por segurança, o portal mostra das distribuidoras só o nome e a situação: nada de CNPJ, contatos ou vendas.",
      "Nome e telefone ficam com a plataforma. Para mudar, ou se uma comissão não chegou, fale com o suporte pelo WhatsApp (o link fica no fim do portal). A sua senha se troca em Menu do usuário › Minha conta.",
    ],
    problems: [
      {
        message: "Senha incorreta.",
        fix: "Para trocar a chave Pix, digite a senha com que você entra no portal. Esqueceu? Saia e use Esqueci a senha na tela de entrada.",
      },
      {
        message: "Área restrita",
        fix: "O seu acesso ao portal não está liberado (ou foi encerrado). Fale com a equipe da plataforma.",
      },
      {
        message: "Recebi um e-mail dizendo que a minha chave Pix foi alterada, mas não fui eu.",
        fix: "Redefina a sua senha agora (botão do e-mail ou Esqueci a senha) e avise a plataforma pelo WhatsApp do suporte antes do próximo pagamento.",
      },
    ],
    related: ["acesso-entrar", "acesso-esqueci-senha", "acesso-minha-conta"],
    keywords: ["representante", "comissão", "pix", "chave pix", "código", "indicação", "portal", "receber"],
  },
];
