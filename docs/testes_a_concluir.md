# Testes a concluir

Só o que ainda **não foi marcado** em [testes.md](testes.md), copiado em 2026-12-02 (72 itens). As
seções têm o mesmo nome e número de lá. Marque aqui o que for testando.

Logins do seed, todos com a senha `123456`: `dono@exemplo.com`, `gerente@exemplo.com`,
`funcionario@exemplo.com`, `admin@plataforma.com` e `representante@exemplo.com`.

| Seção | Faltam |
|---|---|
| 1. Cadastro e acesso | 1 |
| 2. Dono | 4 |
| 5. Comandas | 1 |
| 7. Clientes e fiado | 1 |
| 8. Estoque, produtos e vasilhames | 1 |
| 9. Permissões | 1 |
| 10. Assinatura e plataforma | 5 |
| 10a. Indicação e descontos | 15 |
| 10b. Página de apresentação e contato | 4 (2 só com o site no ar) |
| 10c. Funcionários, despesas e diárias | 16 |
| 10d. Painel e administradores da plataforma | 10 |
| 10e. Comprovante e impressora | 9 (2 só com a impressora) |
| 11. Geral | 4 |


## 7. Clientes e fiado

- [ ] Emprestar vasilhame; devolver na mesma loja (funciona) e em outra loja (recusado).


## 10a. Indicação e descontos

- [ ] Com o portal liberado, abrir Editar no representante: o e-mail fica travado (é o login).
  Convidar para o mesmo e-mail de outro representante: é recusado.
- [ ] Cancelar uma indicação (ícone de proibido, com motivo): os meses de desconto dela somem. Uma
  comissão já paga não pode ser cancelada.
- [ ] Conferir o painel de Indicações: totais, representantes, clientes que mais indicam e
  organizações com desconto a usar; filtros da lista (situação, origem, representante, comissão).

## 10b. Página de apresentação e contato

- [ ] Mandar o link do site no WhatsApp: aparece a imagem com o nome e "Sistema para distribuidora
  de bebidas" (só funciona com o site no ar, num domínio público).
- [ ] Com o site no ar: colar o endereço no Teste de pesquisa aprimorada do Google
  (search.google.com/test/rich-results) e ver a organização, o sistema e as perguntas frequentes
  reconhecidos, sem erro.


## 11. Geral

- [ ] Rodar `npm run mail:test -- seu@email.com` em `backend/` e conferir os 14 e-mails no Gmail e no
  celular (boas-vindas, senha alterada, indicação confirmada, portal do representante e chave Pix são novos;
  o convite e o acesso ao portal vêm nas duas versões).
- [ ] Convidar de novo a mesma pessoa antes de ela criar a senha (por exemplo, para outra loja): o
  segundo e-mail também traz "Criar minha senha e acessar", e o link funciona.
- [ ] Lembretes da assinatura (a rotina roda todo dia às 9h, horário de Brasília): como
  `admin@plataforma.com`, numa organização em teste com e-mail real, pôr o fim do teste para daqui a
  3 dias e esperar as 9h do dia seguinte, ou conferir o texto pelo `mail:test`. Chega "Seu período
  de teste termina em 3 dias" (e, com 1 dia, o de amanhã).
- [ ] Indicação: com um e-mail real no dono que indicou, pôr o indicado em Ativa na plataforma: chega
  "Você ganhou 2 meses com 20% de desconto".
