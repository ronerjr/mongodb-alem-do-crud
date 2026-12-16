# PARTE 4 — Confiabilidade e segurança desde o início

## Capítulo 9 — Transações e concorrência: o problema invisível até quebrar produção

> Em um sistema de um usuário, quase tudo funciona. O problema aparece quando dois processos leem o mesmo dado ao mesmo tempo e escrevem em sequência. A falha não gera erro: o saldo fica errado, o estoque fica negativo, e a primeira pista é um cliente reclamando.

> 🧪 **Laboratório relacionado:** [lab-05 — Concorrência](../labs/lab-05-concorrencia/README.md)

### O erro comum

Achar que um documento é sempre atômico e que, por isso, qualquer fluxo com várias escritas está seguro. Ou o caminho oposto: envolver tudo em uma transação "por precaução", inclusive chamadas HTTP e processamento longo, e transformar um lock curto em uma fila de espera. Nos dois casos, a concorrência é tratada por intuição, não por desenho.

### Use transação multi-documento quando ela é necessária

- Uma regra de negócio precisa que duas ou mais escritas em documentos diferentes aconteçam juntas ou não aconteçam. Por exemplo, debitar o estoque e criar o pedido.
- O invariante envolve mais de um documento e não cabe em um único documento embutido.
- O fluxo é curto, com poucas escritas e leituras rápidas, e pode ser repetido em caso de conflito.

### Não use quando

- Uma atualização em um único documento resolve. Escritas em um documento já são atômicas, e isso cobre a maioria dos casos.
- A transação espera outro serviço, uma resposta de gateway de pagamento ou um usuário. Segure a transação só pelo tempo das escritas.
- O fluxo muda milhares de documentos de uma vez. Transações grandes pressionam memória e aumentam a chance de conflito. Nesse caso, use processamento em lotes com idempotência.

### Troca de arquitetura

| Atomicidade em um documento | Transação multi-documento |
|-----------------------------|---------------------------|
| Sem custo extra | Custo de coordenação e de retentativa |
| Exige modelagem que agrupe o que muda junto | Permite modelar por entidade, com regra entre elas |
| Sem risco de conflito entre documentos | Conflito de escrita exige retentativa na aplicação |
| Funciona em qualquer topologia | Exige replica set ou cluster sharded |

Transação não substitui modelagem. Se o invariante cabe em um documento, modele assim. Se não cabe, a transação é a ferramenta, mas precisa de limite de tempo e de retentativa.

### Exemplo em código — transação com retentativa

O driver oficial oferece `withTransaction`, que repete o bloco quando há conflito transitório. O bloco precisa ser idempotente, porque pode executar mais de uma vez.

```javascript
// estoque de exemplo para o produto, no banco da loja (cria se não existir)
db.getSiblingDB("aurora").produtos.updateOne({ _id: "prod-123" }, { $set: { estoque: 5 } }, { upsert: true })

const sessao = db.getMongo().startSession()

sessao.withTransaction(() => {
  const produtos = sessao.getDatabase("aurora").produtos
  const pedidos = sessao.getDatabase("aurora").pedidos

  const resultado = produtos.updateOne(
    { _id: "prod-123", estoque: { $gte: 2 } },
    { $inc: { estoque: -2 } }
  )
  if (resultado.modifiedCount !== 1) {
    throw new Error("estoque insuficiente")
  }

  pedidos.insertOne({
    produtoId: "prod-123",
    quantidade: 2,
    criadoEm: new Date()
  })
}, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } })

sessao.endSession()
```

Repare que a condição `estoque: { $gte: 2 }` está no próprio filtro. A verificação e a escrita acontecem em um único comando atômico sobre o produto, e a transação só garante que o pedido e o estoque andem juntos.

### Exemplo em código — concorrência otimista sem transação

Para muitos casos, não é preciso transação. Um campo de versão no documento impede que uma escrita atrasada sobrescreva outra mais recente.

```javascript
// pedido de exemplo, com versão inicial (cria se não existir)
const pedidoId = ObjectId("6650a1f0c3d2e4b5a6f70003")
db.pedidos.updateOne({ _id: pedidoId }, { $setOnInsert: { status: "pago", versao: 1 } }, { upsert: true })

// Leitura guarda a versão atual
const pedido = db.pedidos.findOne({ _id: pedidoId })

// Escrita só acontece se ninguém alterou o documento desde a leitura
const resultado = db.pedidos.updateOne(
  { _id: pedidoId, versao: pedido.versao },
  { $set: { status: "enviado" }, $inc: { versao: 1 } }
)

if (resultado.modifiedCount === 0) {
  // Conflito: recarregar, reavaliar a regra de negócio e tentar de novo
}
```

Esse padrão é mais barato que transação e funciona bem para atualizações de status, edição de cadastro e controle de estoque com reserva por documento. Ele não resolve invariantes entre documentos diferentes.

### Armadilhas

- **Transação longa.** Cada transação segura recursos de escrita e de snapshot. Uma transação que demora segundos aumenta conflito para todas as outras. O limite padrão de vida de uma transação é de 60 segundos, mas o problema começa muito antes disso.
- **Escrita fora da transação.** Usar `db.collection` em vez da sessão dentro do bloco faz a escrita ficar de fora da transação, sem erro visível.
- **Retentativa sem idempotência.** Um pagamento ou envio de e-mail dentro do bloco será repetido. Efeitos externos ficam fora da transação, ou usam chave de idempotência.
- **Leitura inconsistente sem `readConcern`.** Leituras fora de transação podem ver estados intermediários de outros fluxos. Defina o nível necessário para cada caso (ver Capítulo 21).

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora evita transação: o pedido é um documento só, e o estoque é reservado com `updateOne` condicional. Na Tração, um lojista pede pedidos com vários itens de lojas diferentes, e o estoque precisa ser descontado de forma consistente. A Aurora usa transação curta, com apenas as escritas de estoque e do pedido dentro dela, e mantém o pagamento fora do bloco, com chave de idempotência.

### Para salvar

**"Transação é a última ferramenta de consistência, não a primeira. Mantenha-a curta, idempotente e longe de chamadas externas."**
