## Capítulo 19 — Change streams vs. lógica na aplicação vs. fila assíncrona

> Quando uma escrita precisa disparar outra ação, há três caminhos comuns: a própria aplicação chama o próximo passo, um change stream reage à alteração no banco, ou a escrita publica uma mensagem em uma fila. Cada um desloca a garantia de entrega para um lugar diferente. Escolher mal significa perder eventos ou duplicá-los sem perceber.

> 🧪 **Laboratórios relacionados:** [lab-06 — Change streams](../labs/lab-06-change-streams/README.md), [lab-11 — Outbox e idempotência](../labs/lab-11-outbox-idempotencia/README.md), [lab-14 — Outbox com broker real](../labs/lab-14-outbox-broker/README.md)

### O erro comum

Colocar a chamada ao próximo serviço logo depois do `insertOne`, sem nenhuma garantia de que as duas coisas aconteçam juntas. Se a aplicação cair entre as duas linhas, o pedido existe e a notificação não. O inverso também acontece: publicar o evento antes de gravar, e o consumidor processa algo que nunca foi persistido.

### Use lógica na aplicação quando

- A ação é local, síncrona e faz parte do mesmo fluxo de requisição.
- Falhar a ação deve falhar a requisição inteira, e o usuário precisa saber.
- Não há outro consumidor interessado na mudança.

### Use change streams quando

- Um processo separado precisa reagir a mudanças de dados, e não a uma ação específica da aplicação.
- Vários consumidores querem os mesmos eventos de mudança.
- Você aceita o acoplamento ao formato dos documentos, porque o consumidor lê o banco.

### Use fila assíncrona com padrão de outbox quando

- A ação envolve sistemas externos com latência e falha próprias, como e-mail, gateway de pagamento ou ERP.
- Você precisa de controle de reentrega, ordem por chave e tratamento de mensagens com erro.
- O evento precisa ser um contrato público, independente do formato interno do banco.

### Não use quando

- **Lógica na aplicação:** a ação pode demorar ou falhar independentemente da escrita, e o usuário não deve esperar por ela.
- **Change stream:** o consumidor é um sistema externo que não deve conhecer o schema do banco.
- **Fila:** o time não consegue operar a fila, nem tratar mensagens repetidas.

### Troca de arquitetura

| Lógica na aplicação | Change stream | Fila com outbox |
|---------------------|---------------|-----------------|
| Simples e local | Reage a qualquer mudança no banco | Desacopla o consumidor do schema |
| Perde a ação se a aplicação cair no meio | Não perde se o token for guardado | Não perde se o outbox for gravado na mesma transação |
| Falha na ação pode falhar a requisição | Falha no consumidor não afeta a escrita | Falha no consumidor não afeta a escrita |
| Acoplamento alto ao fluxo | Acoplamento ao formato dos documentos | Acoplamento ao contrato do evento |
| Sem infraestrutura extra | Exige replica set | Exige fila e consumidor |

### Exemplo em código — padrão de outbox

A escrita do pedido e o registro do evento acontecem na mesma transação. Um processo separado lê a coleção de outbox e publica na fila. Assim, ou os dois são gravados, ou nenhum.

```javascript
const sessao = db.getMongo().startSession()
sessao.withTransaction(() => {
  const banco = sessao.getDatabase("aurora")

  banco.pedidos.insertOne({
    _id: "pedido-9001",
    status: "pago",
    total: NumberDecimal("159.80"),
    criadoEm: new Date()
  })

  banco.outbox.insertOne({
    tipo: "pedido.pago",
    pedidoId: "pedido-9001",
    publicadoEm: null,
    criadoEm: new Date()
  })
})
sessao.endSession()
```

O publicador lê os registros com `publicadoEm: null`, envia para a fila e marca como publicados. Se ele cair depois de publicar e antes de marcar, a mensagem será enviada de novo, por isso o consumidor precisa ser idempotente.

### Armadilhas

- **Publicar antes de gravar.** Evento de algo que não existe é um bug que aparece só em produção.
- **Consumidor sem idempotência.** Reentrega é normal em qualquer fila com garantia de pelo menos uma entrega.
- **Outbox sem limpeza.** A coleção cresce sem limite se os registros publicados não forem arquivados ou removidos.
- **Change stream como fila de trabalho.** Ele não tem controle de tentativas por mensagem nem dead letter queue. Use-o para reação a dado, não para tarefas com retentativa complexa.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora precisa notificar o ERP de cada lojista quando um pedido é pago. Uma primeira versão chama o ERP direto no fluxo do checkout, e falhas do ERP derrubam pagamentos. A Aurora migra para o padrão de outbox: a escrita do pedido e o evento ficam na mesma transação, um publicador envia para a fila e um consumidor entrega ao ERP com retentativa e idempotência pelo identificador do pedido.

### Para salvar

**"Quem precisa saber do evento deve recebê-lo mesmo que o consumidor esteja fora. Grave o evento junto com o dado e trate a entrega como algo que pode se repetir."**
