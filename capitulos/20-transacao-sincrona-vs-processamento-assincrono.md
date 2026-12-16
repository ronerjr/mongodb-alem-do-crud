## Capítulo 20 — Transação síncrona vs. processamento assíncrono

> Toda operação de negócio tem um trecho que precisa acontecer agora e um trecho que pode acontecer depois. Confundir os dois é uma das causas mais comuns de checkout lento e de pagamento que trava por causa de um serviço de e-mail. A decisão não é técnica: é sobre quanto o usuário precisa esperar e quanto o negócio precisa garantir.

> 🧪 **Laboratórios relacionados:** [lab-07 — Consistência](../labs/lab-07-consistencia/README.md), [lab-11 — Outbox e idempotência](../labs/lab-11-outbox-idempotencia/README.md), [lab-14 — Outbox com broker real](../labs/lab-14-outbox-broker/README.md)

### O erro comum

Colocar tudo no mesmo fluxo síncrono: validar estoque, cobrar, gerar nota fiscal, enviar e-mail, atualizar o painel e notificar o parceiro. A requisição demora, qualquer passo lento vira timeout, e o usuário clica de novo, duplicando o pedido. O outro extremo também existe: tornar assíncrono até o que precisa de resposta imediata, e o usuário fica sem saber se o pedido foi aceito.

### Use transação síncrona quando

- O invariante precisa ser verdadeiro antes de responder ao usuário. Por exemplo, o estoque reservado e o pedido criado.
- A falha de qualquer passo precisa desfazer os outros, e o usuário deve saber do resultado.
- O trecho é curto, com poucas escritas no banco e nenhuma chamada externa lenta.

### Use processamento assíncrono quando

- O efeito pode acontecer depois sem prejudicar o usuário: e-mail, nota fiscal, atualização de painel, sincronização com parceiro.
- O efeito depende de sistemas externos com latência ou falha própria.
- Um atraso de segundos ou minutos não muda o resultado de negócio.

### Não use quando

- **Síncrono:** o trecho inclui chamadas externas, cálculos longos ou esperas de outro usuário. Nenhum desses deve estar dentro de uma transação.
- **Assíncrono:** o usuário precisa de uma confirmação que só existe depois do processamento. Nesse caso, responda com um estado "em processamento" e forneça um jeito de consultar o resultado.

### Troca de arquitetura

| Síncrono | Assíncrono |
|----------|------------|
| Resposta com resultado final | Resposta com estado intermediário |
| Falha desfaz tudo, com feedback imediato | Falha exige compensação ou retentativa |
| Latência soma todos os passos | Latência da requisição é só a parte crítica |
| Simples de entender e depurar | Exige rastreamento de estado e reprocessamento |
| Transação longa pressiona o banco | Transação curta, com efeitos fora do banco |

### Exemplo em código — separar o crítico do que pode esperar

No checkout, o estoque e o pedido precisam estar consistentes antes de responder. O e-mail e a nota fiscal não.

```javascript
async function finalizarCheckout(carrinho) {
  // Síncrono: consistência imediata
  const pedido = await reservarEstoqueECriarPedido(carrinho)

  // Assíncrono: depois da resposta, com registro para reprocessar
  await db.collection("tarefas").insertOne({
    tipo: "enviar-confirmacao",
    pedidoId: pedido._id,
    status: "pendente",
    criadoEm: new Date()
  })

  return { pedidoId: pedido._id, status: "aceito" }
}
```

A tarefa registrada no banco é o que permite reprocessar caso o envio falhe. Sem esse registro, o e-mail some e ninguém sabe.

### Exemplo em código — estado intermediário visível

Para operações que levam tempo, devolva um identificador e permita consulta de estado. O usuário sabe que a requisição foi aceita, mesmo sem resultado final.

```javascript
// id de exemplo de uma operação já aceita
const operacaoId = ObjectId("6650a1f0c3d2e4b5a6f70004")

// Resposta imediata ao cliente, dentro do handler da requisição
function responderAceite(operacao) {
  return { operacaoId: operacao._id, status: "processando" }
}

// Consulta posterior
db.operacoes.findOne({ _id: operacaoId }, { status: 1, resultado: 1 })
```

### Armadilhas

- **Chamada externa dentro de transação.** O banco segura recursos enquanto a rede demora. Esse é o caminho mais rápido para conflito em produção.
- **Tarefa assíncrona sem dono.** Se ninguém monitora a fila de pendentes, ela cresce até alguém perceber.
- **Usuário que clica de novo.** Sem chave de idempotência na requisição, o clique duplicado cria dois pedidos.

> **Caso contínuo — Aurora Marketplace.** No MVP, o checkout é síncrono e faz tudo em uma chamada. Na Tração, durante uma campanha, o serviço de e-mail fica lento e o checkout passa a dar timeout. A Aurora separa o que precisa ser síncrono, que é reserva de estoque e criação do pedido, do que pode ser assíncrono, que é o e-mail e a nota fiscal. O usuário recebe confirmação em menos de um segundo, e o e-mail chega em seguida.

### Para salvar

**"Pergunte o que o usuário precisa saber agora e o que o negócio precisa garantir agora. Só o que responde a essas duas perguntas fica no caminho síncrono."**
