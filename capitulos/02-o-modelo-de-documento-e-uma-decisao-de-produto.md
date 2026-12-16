## Capítulo 2 — O modelo de documento é uma decisão de produto

> Embed ou reference não é detalhe de implementação. É a forma como o produto vai ler, escrever, evoluir e apagar dados. Quem decide isso só olhando a estrutura de dados costuma pagar caro depois.

> 🧪 **Laboratório relacionado:** [lab-02 — Embed vs. reference](../labs/lab-02-embed-vs-reference/README.md)

### O erro comum

Embutir tudo porque "é mais rápido ler de uma vez" e descobrir, meses depois, que um documento de cliente cresceu com milhares de entradas de histórico e estourou o limite de 16 MB por documento, ou que cada atualização reescreve um array inteiro. O erro inverso também acontece: referenciar tudo, como se estivesse modelando tabelas, e transformar uma leitura simples em uma cascata de consultas.

### Use embed (embutir) quando

- Os dados são lidos quase sempre junto com o pai, e raramente isolados.
- A cardinalidade é baixa e tem teto claro. Um pedido com poucos itens, um endereço de entrega, uma lista curta de tags.
- Os dados têm o mesmo ciclo de vida. Se o pai some, o filho também deve sumir.
- Você precisa de atomicidade natural. Uma atualização em um único documento é atômica sem transação multi-documento.
- O dado é um *snapshot* histórico. Por exemplo, o preço que o cliente pagou, e não o preço atual do produto.

### Use reference (referenciar) quando

- A cardinalidade é alta ou ilimitada. Histórico de eventos, logs de auditoria, mensagens de um chat.
- O dado é compartilhado por muitos pais e muda com frequência. Um produto que aparece em milhares de pedidos.
- Você precisa consultar o filho de forma independente, sem carregar o pai.
- O documento pai tenderia a crescer sem limite, como um array de comentários que nunca para.

### Não use embed quando

- Um array pode crescer sem limite. Esse é o sinal mais perigoso: arrays não limitados transformam escritas simples em reescritas caras e aproximam o documento do limite de 16 MB.
- O filho precisa ser atualizado em muitos lugares ao mesmo tempo. Você terá duplicação que ninguém sincroniza.

### Troca de arquitetura

| Embed | Reference |
|-------|-----------|
| Leitura de um agregado em uma operação | Leitura exige `$lookup` ou várias consultas |
| Atomicidade no documento | Atomicidade exige transação entre documentos |
| Duplicação e snapshots são naturais | Consistência fica em um lugar só, mas com custo de junção |
| Crescimento do documento pai é risco | Crescimento distribuído entre coleções, com mais índices |
| Mudar a estrutura exige migração de documentos | Mudar a estrutura de um filho é mais isolado |

Não existe a opção certa em abstrato. Existe a opção certa para o padrão de acesso que você consegue descrever hoje, e a menos cara de mudar amanhã.

### Exemplo em código — pedido com snapshot e produto referenciado

O pedido guarda nome e preço do item *no momento da compra*. O produto continua na coleção própria e pode mudar sem reescrever o histórico de vendas. Valores monetários usam `Decimal128`, nunca `double`.

```javascript
// Pedido: itens embutidos como snapshot, com limite claro (o carrinho tem teto de itens)
db.pedidos.insertOne({
  tenantId: "loja-42",
  status: "pago",
  criadoEm: new Date(),
  itens: [
    {
      produtoId: ObjectId("6650a1f0c3d2e4b5a6f70001"),
      nome: "Camiseta preta M",
      precoUnitario: NumberDecimal("79.90"),
      quantidade: 2
    }
  ],
  total: NumberDecimal("159.80")
})

// Produto: referenciado, pode mudar sem alterar pedidos antigos
db.produtos.updateOne(
  { _id: ObjectId("6650a1f0c3d2e4b5a6f70001") },
  { $set: { preco: NumberDecimal("69.90"), atualizadoEm: new Date() } }
)
```

Repare que o pedido não consulta o produto para mostrar o preço pago. Isso é o ponto: o histórico não pode mudar porque o catálogo mudou.

### Exemplo em código — o array que não pode crescer

Um anti-padrão comum é guardar todo o histórico de status dentro do pedido. Funciona nos testes e quebra em produção.

```javascript
// id de exemplo de um pedido já existente
const pedidoId = ObjectId("6650a1f0c3d2e4b5a6f70001")

// Anti-padrão: array sem limite, cresce a cada evento
db.pedidos.updateOne(
  { _id: pedidoId },
  { $push: { historico: { status: "enviado", em: new Date() } } }
)
```

A alternativa é uma coleção `eventosPedido` com `pedidoId` indexado. O custo é uma consulta a mais na leitura do histórico completo, mas as escritas não crescem o documento pai.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora embute os itens do pedido e referencia produtos. Na Tração, o histórico de status migra para uma coleção própria, porque alguns lojistas grandes passaram a gerar milhares de eventos por pedido em campanhas. A mudança foi planejada como migração de schema, não como reescrita.

### Armadilhas

- **Array sem teto.** Um array que cresce sem limite começa pequeno nos testes e vira reescrita cara em produção. Defina o teto no código e, se possível, na validação do schema (capítulo 1).
- **Referência sem índice.** Buscar os filhos por `pedidoId` sem índice nesse campo faz varredura da coleção inteira a cada leitura.
- **Snapshot esquecido.** Mostrar o preço de um pedido antigo lendo o preço atual do produto troca o histórico pelo catálogo de hoje.

### Para salvar

**"Embed quando o dado é parte do pai. Referencie quando ele tem vida própria. Se você não sabe o teto do array, você não pode embutir."**
