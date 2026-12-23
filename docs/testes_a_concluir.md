# Testes a concluir

Só o que ainda **não foi marcado** em [testes.md](testes.md), copiado em 2026-12-02 (72 itens). As
seções têm o mesmo nome e número de lá. Marque aqui o que for testando.

Logins do seed, todos com a senha `Senha123!`: `dono@exemplo.com`, `gerente@exemplo.com`,
`funcionario@exemplo.com`, `admin@plataforma.com` e `representante@exemplo.com`.

| Seção | Faltam |
|---|---|
| 1. Cadastro e acesso | 1 |
| 2. Dono | 8 |
| 5. Comandas | 1 |
| 6. Vendas | 3 |
| 7. Clientes e fiado | 1 |
| 8. Estoque, produtos e vasilhames | 6 |
| 9. Permissões | 1 |
| 10. Assinatura e plataforma | 5 |
| 10a. Indicação e descontos | 19 |
| 10b. Página de apresentação e contato | 4 (2 só com o site no ar) |
| 10c. Funcionários, despesas e diárias | 16 |
| 10d. Painel e administradores da plataforma | 11 |
| 10e. Comprovante e impressora | 9 (2 só com a impressora) |
| 11. Geral | 4 |


## 2. Dono

- [ ] Painel da empresa por lojas (2026-12-22): em Lojas, no topo, desmarcar uma loja. O topo passa a
  dizer o nome da loja que ficou, a tabela Por loja, o fiado em aberto e o estoque baixo só mostram
  ela, e o quadro Lucro bruto e lucro líquido mostra "Total das lojas escolhidas", sem a linha Custos da
  empresa. "Todas as lojas" volta ao normal. Como gerente geral, o filtro também aparece (sem o quadro
  do lucro).
- [ ] Painel da empresa por período: no quadro de filtros, clicar em Mês passado (o botão fica marcado)
  e depois digitar De e Até à mão (o atalho desmarca). Os cartões ganham o nome do período, o gráfico
  mostra um dia por barra (em Este ano, com mais de 62 dias, um mês por barra), os mais vendidos, as
  categorias e as origens mudam junto, e o cartão Hoje continua sendo hoje. Conferir com o Histórico de
  vendas filtrado pelas mesmas datas e loja: o faturamento bate. Apagar uma data mostra "Escolha as
  duas datas.".
- [ ] Lucro bruto e líquido de vários meses: com De e Até em meses diferentes (ex.: 05/01 a 20/02), o
  quadro avisa que usa os meses inteiros (janeiro e fevereiro), "Despesas do período" soma as despesas
  de cada mês (uma conta de R$ 100 que repete dá R$ 200 em dois meses) e o Lucro líquido é o bruto menos
  as despesas. Mais de 24 meses mostra o aviso. Na loja (Despesas e Início), os cartões agora se chamam
  Lucro bruto e Lucro líquido.
- [ ] Imprimir relatório: com algumas lojas e um período escolhidos, clicar em Imprimir relatório. Sai uma
  página A4 com a empresa, o período (com as datas), as lojas, as vendas, o lucro bruto e o líquido, a
  tabela por loja, as origens, as categorias, os mais vendidos e "NÃO É DOCUMENTO FISCAL". Salvar como
  PDF também funciona. Como gerente geral, o relatório sai sem o lucro bruto e líquido. Desmarcar
  "Imprimir com o lucro bruto e o lucro líquido" e imprimir de novo: sai "Sem os valores de lucro" e
  nenhum lucro (nem o recebido e o vendido das tabelas), com o faturamento e o resto iguais.

## 6. Vendas

- [ ] Orçamentos (2026-12-22), como atendente: Menu › Orçamentos › Novo orçamento. Pôr 2 produtos (um
  em fardo), o nome e o telefone de quem pediu (sem cliente cadastrado), 7 dias de validade (já vem
  marcado), R$ 2 de desconto e uma observação, e salvar. Ele ganha o próximo número, aparece como
  "Aberto" e o estoque não muda. Em "Imprimir ou enviar": o papel tem o número, "Válido até", o total
  e "NÃO É DOCUMENTO FISCAL", sem custo; o WhatsApp abre na conversa do telefone digitado.
- [ ] Orçamento virando venda: no orçamento, "Transformar em venda" abre o PDV com os produtos, o
  cliente e o desconto. Antes, como gerente, suba o preço de um dos produtos: a venda sai com o preço
  do orçamento. Depois de concluir, o detalhe da venda mostra "Veio do orçamento nº ..." e o orçamento
  fica como "Virou venda", sem o botão de vender de novo. Cancelar a venda (gerente) devolve o
  orçamento a "Aberto".
- [ ] Orçamento recusado e vencido: marcar como "Recusado" com um motivo; o botão de vender some e
  "Reabrir" (com nova data) volta a "Aberto". Num orçamento vencido (validade de hoje, conferido no dia
  seguinte), a situação é "Vencido", a tela avisa os preços que mudaram e a venda sai com os de hoje.
  Filtrar a lista por cada situação e pelo número.


## 7. Clientes e fiado

- [ ] Emprestar vasilhame; devolver na mesma loja (funciona) e em outra loja (recusado).


## 8. Estoque, produtos e vasilhames

- [ ] Transferência entre lojas (2026-12-18), como dono: em Estoque › "Transferir para outra loja",
  escolher a outra loja, pôr 10 unidades de um produto e 1 fardo de outro, 2 cascos vazios de Litrão e
  uma observação, e confirmar. As duas lojas mostram a transferência na aba Transferências ("Enviada
  para ..." / "Recebida de ...") e o estoque muda nas duas na hora. Custo: se o destino tinha 10 a
  R$ 5,00 e a origem manda 10 a R$ 4,00, o custo lá vira R$ 4,50, e o preço de venda do destino não
  muda. Produto que o destino não vendia aparece lá com o preço da origem. Em Vasilhames › Movimentações
  das duas lojas aparecem "Enviado para outra loja" e "Recebido de outra loja" (o casco das garrafas
  cheias e os vazios). Pedir mais do que tem no estoque é recusado e nada muda.
- [ ] Quem pode transferir: o gerente geral transfere entre quaisquer lojas; o gerente que é gerente
  numa loja só não vê o botão (ou só vê as lojas em que também é gerente); o atendente não vê o botão
  nem as abas Transferências e Movimentações.
- [ ] Movimentações do produto: dar entrada de 12, ajustar o estoque com o motivo "quebra" e cadastrar
  um produto numa loja com estoque. No menu do produto, "Movimentações" mostra cada uma com a
  quantidade, o estoque depois, o motivo e quem fez; a aba Movimentações do Estoque mostra as de todos
  os produtos, inclusive as transferências ("Para ..." / "De ...").
- [ ] Fornecedor completo: em Configurações › Fornecedores › "Novo fornecedor", digitar um CNPJ válido
  (a consulta preenche o nome e o telefone, se vazios), o contato e uma observação, e salvar; a lista
  mostra CNPJ, telefone e contato. CNPJ inválido é recusado ("CNPJ inválido."). Editar, apagar o
  contato e salvar: some da lista. Excluir e reativar continuam funcionando.
- [ ] Estoque baixo, mínimos (2026-12-22): como dono, em Configurações › Estoque baixo, mudar o
  "Estoque mínimo da loja" de 20 para 30 e salvar: a aba Estoque baixo do Estoque passa a mostrar
  os produtos com 30 ou menos, com a coluna Mínimo ("da loja"), e o Início mostra "mín. 30". Em
  Estoque › ⋮ de um produto › Estoque mínimo, pôr 5: a linha mostra "mín. 5" e a coluna Mínimo diz
  "do produto"; "Usar o mínimo da loja" volta ao da loja. Como gerente: o quadro mostra o mínimo da
  loja só para ler ("Só o dono e o gerente geral mudam"), mas o mínimo do produto ele muda. O gerente
  geral muda os dois. O atendente não vê Configurações nem a aba Estoque baixo.
- [ ] E-mail de estoque baixo, com o SMTP configurado e a conta de teste com um e-mail seu: vender um
  produto até ficar no mínimo chega "Estoque baixo: produto - loja" com o estoque e o mínimo (sem
  custo) e o botão "Ver o estoque". Vender mais dele não manda outro; dar entrada acima do mínimo e,
  depois de até 5 minutos, vender de novo até o mínimo manda outro. Uma venda que deixa dois produtos
  baixos manda um e-mail só, com os dois. Também avisa na comanda, no ajuste e na transferência (loja
  de origem). Como gerente, a chave "Receber e-mail de estoque baixo" começa desligada; ligada, o
  e-mail chega também para ele. O dono desliga a dele e deixa de receber. Na primeira vez que o
  backend sobe com a mudança, os produtos que já estavam baixos chegam num e-mail por loja.

## 10. Assinatura e plataforma

- [ ] E-mails da assinatura (2026-12-18), com o SMTP configurado e a conta de teste com um e-mail
  seu: como dono, trocar de plano em Assinatura › Planos: chega "Plano alterado para ..." com os
  limites, a mensalidade e "Se não foi você". Como `admin@plataforma.com`, pôr a organização em Ativa
  (vinda de Teste ou Vencida): chega "Pagamento confirmado" com o plano e o valor por mês; salvar Ativa
  de novo não manda outro. Pôr em Cancelada: chega "Assinatura cancelada" (somente leitura, o que
  continua liberado e como voltar). Trocar só o plano pela plataforma: chega "A nossa equipe alterou o
  plano". Confirmar uma compra em Compras: chega "Compra confirmada" com o valor e os 7 dias para
  desistir. O botão "Ver minha assinatura" abre a tela Assinatura da empresa.


## 10a. Indicação e descontos

- [ ] Com o portal liberado, abrir Editar no representante: o e-mail fica travado (é o login).
  Convidar para o mesmo e-mail de outro representante: é recusado.
- [ ] Cancelar uma indicação (ícone de proibido, com motivo): os meses de desconto dela somem. Uma
  comissão já paga não pode ser cancelada.
- [ ] Conferir o painel de Indicações: totais, representantes, clientes que mais indicam e
  organizações com desconto a usar; filtros da lista (situação, origem, representante, comissão).
- [ ] Desconto novo (2026-12-14): cadastrar uma conta com o código do dono. Na conta nova, o selo ao
  lado do sino mostra "-30%" e "1 mês com 30% de desconto". Pôr a conta nova em Ativa na plataforma:
  o dono ganha 1 mês com 30% (selo "-30%"). A mensagem do WhatsApp em Indique e ganhe e no portal do
  representante diz "30% de desconto na primeira mensalidade".

- [ ] Senha redefinida pela plataforma (2026-12-14): como `admin@plataforma.com` (ou um suporte), em
  Plataforma › Usuários, buscar uma conta de teste e clicar em Redefinir senha › Enviar o código para o meu
  e-mail. Digitar o código (em desenvolvimento ele aparece no log do backend): a tela mostra o e-mail e a
  senha `SenhaDistribuidora123!`, e a linha ganha o selo "Senha provisória". A conta recebe o e-mail "Sua
  senha foi redefinida pelo suporte", sem a senha.
- [ ] Entrar com a senha provisória: abre direto "Crie uma senha nova" e nenhuma outra tela abre (digitar
  `/selecionar` no endereço volta para ela). Tentar salvar `SenhaDistribuidora123!`: é recusada. Salvar uma
  senha forte: entra no sistema, e a senha provisória não entra mais.
- [ ] Na linha de `admin@plataforma.com` não aparece Redefinir senha; numa conta desativada também não.

## 10b. Página de apresentação e contato

- [ ] Mandar o link do site no WhatsApp: aparece a imagem com o nome e "Sistema para distribuidora
  de bebidas" (só funciona com o site no ar, num domínio público).
- [ ] Com o site no ar: colar o endereço no Teste de pesquisa aprimorada do Google
  (search.google.com/test/rich-results) e ver a organização, o sistema e as perguntas frequentes
  reconhecidos, sem erro.


## 10d. Painel e administradores da plataforma

- [ ] Imprimir o relatório do Painel da plataforma (2026-12-22): com Todo o período, clicar em Imprimir
  relatório. A página A4 traz "Relatório da plataforma", o período, os números, a tabela por dia ou mês
  com o total, situação, planos, estados e cidades, como conheceram, origem, representantes e quem está
  usando, sem nenhum valor de venda das distribuidoras. Escolher um intervalo e imprimir de novo: sai o
  período escolhido e "Cadastradas no período". Como Suporte, o papel sai com "Sem valores em dinheiro" e
  sem nenhum R$.

## 11. Geral

- [ ] Rodar `npm run mail:test -- seu@email.com` em `backend/` e conferir os 19 e-mails no Gmail e no
  celular (pagamento confirmado, compra confirmada, plano alterado e assinatura cancelada são novos;
  o convite e o acesso ao portal vêm nas duas versões).
- [ ] Convidar de novo a mesma pessoa antes de ela criar a senha (por exemplo, para outra loja): o
  segundo e-mail também traz "Criar minha senha e acessar", e o link funciona.
- [ ] Lembretes da assinatura (a rotina roda todo dia às 9h, horário de Brasília): como
  `admin@plataforma.com`, numa organização em teste com e-mail real, pôr o fim do teste para daqui a
  3 dias e esperar as 9h do dia seguinte, ou conferir o texto pelo `mail:test`. Chega "Seu período
  de teste termina em 3 dias" (e, com 1 dia, o de amanhã).
- [ ] Indicação: com um e-mail real no dono que indicou, pôr o indicado em Ativa na plataforma: chega
  "Você ganhou 1 mês com 30% de desconto".
