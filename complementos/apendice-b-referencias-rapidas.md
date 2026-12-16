# Apêndice B — Referências rápidas

Consulta rápida de operadores, estágios, tipos de índice e comandos do `mongosh` usados no guia. Para a lista completa e a sintaxe exata de cada versão, consulte a documentação oficial.

## Convenção dos exemplos de código

Os blocos têm dois estilos, e o estilo indica o ambiente:

- **`mongosh`:** `db.pedidos.find(...)`, `db.createIndex(...)`, `use admin`. Rodam no shell e nos laboratórios.
- **Driver Node.js:** dentro de funções `async`, com `await` e `db.collection("pedidos")`. É a forma de acessar uma coleção pelo driver. No `mongosh`, a mesma coleção é `db.getCollection("pedidos")` ou `db.pedidos`.

Os capítulos 12, 14, 15, 17, 18, 20, 23, 24, 25, 29, 30 e 34 usam o segundo estilo.

## Operadores de consulta

| Operador | Uso | Exemplo |
|----------|-----|---------|
| `$eq`, `$ne` | Igualdade e diferença | `{ status: { $ne: "cancelado" } }` |
| `$in`, `$nin` | Pertence ou não a uma lista | `{ status: { $in: ["pago", "enviado"] } }` |
| `$gt`, `$gte`, `$lt`, `$lte` | Intervalo | `{ criadoEm: { $gte: ontem } }` |
| `$and`, `$or`, `$nor` | Combinação lógica | `{ $or: [{ a: 1 }, { b: 2 }] }` |
| `$exists` | Campo presente ou ausente | `{ canalOrigem: { $exists: false } }` |
| `$elemMatch` | Elemento de array que satisfaz várias condições | `{ itens: { $elemMatch: { qtd: { $gt: 1 } } } }` |
| `$regex` | Expressão regular (evite sem índice ou âncora) | `{ nome: /^camiseta/i }` |
| `$text` | Busca textual com índice de texto | `{ $text: { $search: "camiseta" } }` |

## Operadores de atualização

| Operador | Efeito |
|----------|--------|
| `$set` | Define o valor de um campo |
| `$unset` | Remove um campo |
| `$inc` | Incrementa um número, de forma atômica |
| `$push` | Adiciona elemento a um array (use `$each` e `$slice` com cuidado) |
| `$addToSet` | Adiciona elemento a um array sem duplicar |
| `$setOnInsert` | Define valor apenas quando o upsert insere |
| `$currentDate` | Define a data atual do servidor |

## Estágios de agregação

| Estágio | Função |
|---------|--------|
| `$match` | Filtra documentos (coloque no início para usar índice) |
| `$project` | Seleciona ou transforma campos |
| `$group` | Agrupa e calcula acumuladores (`$sum`, `$avg`, `$percentile`) |
| `$sort` e `$limit` | Ordena e limita (o índice atende `$sort` quando segue a ordem) |
| `$lookup` | Junção com outra coleção (use com moderação) |
| `$unwind` | Desdobra um array em documentos |
| `$facet` | Executa vários sub-pipelines sobre o mesmo conjunto |
| `$merge` | Grava o resultado em uma coleção (view materializada) |
| `$search` e `$searchMeta` | Busca do Atlas Search, documentos e metadados |
| `$vectorSearch` | Busca por similaridade vetorial, no Atlas |
| `$indexStats` | Estatísticas de uso de cada índice |

## Tipos de índice

| Tipo | Quando usar |
|------|-------------|
| Simples | Consulta por um campo |
| Composto | Consulta por vários campos, com ordem pela regra ESR (capítulo 6) |
| Multichave | Campo que é array (criado automaticamente sobre o array) |
| Único | Garantir que um valor não se repete |
| Parcial | Indexar só um subconjunto de documentos (capítulo 6) |
| TTL | Expirar documentos após um tempo (capítulos 3 e 8) |
| Texto | Busca textual nativa (capítulo 4) |
| Hash | Distribuição uniforme, útil em sharding |
| Wildcard | Campos variáveis em documentos com atributos dinâmicos |
| Geoespacial | Consultas por localização (`2dsphere`) |
| Vetorial | Busca por similaridade, no Atlas (capítulo 5) |

## Comandos úteis do `mongosh`

```mongosh
show dbs                          // lista os bancos
use aurora                        // troca de banco
db.pedidos.getIndexes()           // lista índices da coleção
db.pedidos.stats()                // tamanho de dados e índices
db.pedidos.explain("executionStats").find({ tenantId: "loja-42" })
rs.status()                       // estado do replica set
rs.printSecondaryReplicationInfo() // atraso dos secundários
sh.status()                       // estado do cluster sharded
db.serverStatus()                 // métricas gerais do servidor
db.currentOp({ active: true })    // operações em andamento
db.setProfilingLevel(1, { slowms: 100 })
db.system.profile.find().sort({ ts: -1 }).limit(10)
db.pedidos.hideIndex("nome_do_indice") // oculta sem remover
```

## Tipos BSON que importam

| Tipo | Uso |
|------|-----|
| `ObjectId` | Identificador padrão |
| `UUID` (subtipo 4) | Identificador binário, gerado fora do banco |
| `Decimal128` | Valores monetários (`NumberDecimal`) |
| `Date` | Datas e horários, sempre em UTC no armazenamento |
| `Binary` | Dado binário, inclusive campos cifrados |
