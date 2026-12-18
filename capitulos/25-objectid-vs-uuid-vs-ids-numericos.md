## Capítulo 25 — ObjectId vs. UUID vs. IDs numéricos

> O identificador parece detalhe, mas ele entra em todo índice, em toda referência e em todo log. Trocar um tipo de ID depois que o sistema cresce exige migração de todas as referências. A escolha é pequena, a reversão é cara.

### O erro comum

Usar um ID numérico sequencial porque "é o que o banco relacional fazia", e criar um contador que vira gargalo de escrita e um ponto de contenção entre instâncias. Ou usar UUID aleatório em uma chave clusterizada grande, e ver o índice inflar e as páginas se fragmentarem a cada inserção.

### Use ObjectId quando

- A aplicação roda em várias instâncias e precisa gerar IDs sem coordenação.
- Você quer um identificador de 12 bytes que já traz um carimbo de tempo de criação.
- O padrão do ecossistema MongoDB, drivers e ferramentas já assume esse formato.

### Use UUID quando

- O identificador precisa ser gerado fora do banco, em clientes ou em outros sistemas, e ser único globalmente.
- Há integração com sistemas externos que já usam UUID como padrão.
- O identificador vai aparecer em URLs públicas e não deve revelar ordem de criação.

Ao usar UUID no MongoDB, use o subtipo binário padrão (UUID, subtipo 4), não string. A string ocupa mais espaço e não é comparada com a mesma eficiência. UUIDs ordenáveis por tempo, como a versão 7 definida na RFC 9562, podem reduzir a fragmentação do índice, porque as novas inserções tendem a cair no fim dele. Testamos isso nesta revisão, no MongoDB 9.0.8, com 5.000 UUIDs gerados a cada 2 ms e gravados como binário subtipo 4: os v7 ficaram na ordem de geração em todos os pares do índice `_id`, e os v4 em cerca de metade dos pares, como esperado para valores aleatórios. Isso confirma a localidade no índice, mas não diz se a biblioteca do seu driver gera UUIDv7. Confirme isso na biblioteca que você usa e meça o tamanho e a fragmentação do índice antes de adotar.

### Use IDs numéricos quando

- Há uma exigência externa de sequência numérica, como número de nota fiscal ou de pedido exibido ao cliente.
- O volume de escrita é baixo e a sequência não é gerada em um ponto de contenção.

Se você precisa de sequência, guarde o número como campo, não como `_id`, e gere com um contador atômico em uma coleção dedicada. Mesmo assim, o contador é um ponto de contenção, e deve ser usado só onde a exigência de negócio pede.

### Não use quando

- **ObjectId:** o identificador precisa ser conhecido antes da gravação por um sistema que não é o MongoDB, sem conversão.
- **UUID aleatório (v4) como chave clusterizada grande:** o índice fragmenta e cresce. Prefira UUID ordenável ou ObjectId.
- **ID numérico global:** a aplicação escala para várias instâncias e precisa de geração sem coordenação. O contador vira o gargalo.

### Troca de arquitetura

| ObjectId | UUID (subtipo 4) | UUID ordenável | ID numérico sequencial |
|----------|------------------|----------------|------------------------|
| 12 bytes, com tempo embutido | 16 bytes, aleatório | 16 bytes, ordenado por tempo | Pequeno, sequencial |
| Gerado pelo driver, sem coordenação | Gerado em qualquer lugar | Gerado em qualquer lugar | Exige contador centralizado |
| Índice compacto e localizado | Índice fragmenta com inserções aleatórias | Índice mais localizado, se o formato for realmente ordenável | Índice compacto e localizado |
| Não revela ordem exata | Não revela ordem | Revela ordem aproximada | Revela ordem e volume |
| Padrão do ecossistema | Comum em integrações | Menos suportado por ferramentas antigas | Comum em sistemas legados |

### Exemplo em código — geração de ID com tipo explícito

```javascript
// ObjectId gerado pelo banco
await db.collection("pedidos").insertOne({ tenantId: "loja-42", total: NumberDecimal("159.80") })

// UUID binário (subtipo 4) gerado pela aplicação
const { UUID } = require("bson")
await db.collection("pedidos").insertOne({ _id: new UUID(), tenantId: "loja-42", total: NumberDecimal("159.80") })
```

Misturar tipos de ID na mesma coleção é um erro de consulta esperando para acontecer. Uma consulta por `_id` com string onde o tipo é binário não retorna nada e não dá erro. Defina o tipo por coleção e valide no schema.

### Exemplo em código — número de pedido sequencial fora do `_id`

Quando o número do pedido precisa ser sequencial e exibido ao cliente, use um contador atômico em uma coleção separada, e guarde o resultado como campo.

```javascript
const contador = db.contadores.findOneAndUpdate(
  { _id: "pedidoNumero" },
  { $inc: { valor: 1 } },
  { upsert: true, returnDocument: "after" }
)

db.pedidos.insertOne({
  _id: new UUID(),
  numero: contador.valor,
  tenantId: "loja-42",
  criadoEm: new Date()
})
```

O `findOneAndUpdate` é atômico, então duas instâncias não recebem o mesmo número. O custo é o contador ser lido e escrito em toda criação de pedido, o que pode se tornar gargalo em volume alto.

### Armadilhas

- **Tipo misturado.** String e ObjectId parecem iguais no código e não são iguais no banco.
- **UUID v4 como chave de índice grande.** O índice cresce e a escrita fica mais lenta com o tempo.
- **Número sequencial como `_id`.** Depois de sharding ou de merge de bancos, a sequência deixa de ser única.
- **Expor ID interno em URL.** O ID revela volume e ordem. Use um identificador público separado quando isso importar.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa ObjectId para tudo. Na Tração, uma integração com o ERP de um lojista exige UUID para pedidos, e a Aurora adota UUID binário ordenável em uma nova coleção, mantendo ObjectId nas antigas. O número de pedido exibido ao cliente vem de um contador separado, e a Aurora documenta no ADR que o `_id` não é o número.

### Para salvar

**"O ID entra em todo índice e em todo log. Escolha o tipo pensando em quem vai gerá-lo, quem vai ler e quanto vai crescer."**
