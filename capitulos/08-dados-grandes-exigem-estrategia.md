## Capítulo 8 — Dados grandes não exigem banco novo, exigem estratégia

> Quando a coleção cresce, a reação comum é trocar de banco. Quase sempre, o problema não é o banco e sim o que se guarda nele, por quanto tempo e em que formato. Antes de migrar, vale responder três perguntas: que dado é quente, que dado é frio e que dado nunca precisa ser lido de novo.

### O erro comum

Tratar todo dado como igualmente importante. Pedidos de dez anos ficam na mesma coleção que os de hoje, os índices crescem com eles e cada consulta do painel paga o custo do histórico inteiro. Quando a latência sobe, o time conclui que o MongoDB "não aguenta" e planeja uma migração para outro motor, sem ter medido o que realmente é lido com frequência.

### Use estratégias de ciclo de vida quando elas resolvem

- Os dados têm uma janela de uso clara: o pedido é consultado com intensidade nos primeiros meses e raramente depois.
- Os dados são eventos de série temporal: leituras de sensores, métricas, cliques, logs de aplicação.
- Parte do dado é derivada e pode ser pré-calculada: totais diários, relatórios mensais, rankings.
- O histórico precisa existir por motivo legal ou de auditoria, mas não precisa ser consultado em tempo real.

### Não use quando

- Você ainda não mediu o tamanho do working set nem a proporção entre dado quente e frio. Sem esse número, qualquer estratégia é palpite.
- O dado antigo precisa ser consultado com a mesma latência do dado recente, e a regra de negócio não aceita diferença. Nesse caso, o problema é capacidade, não ciclo de vida.
- A estratégia exige uma regra de arquivamento que ninguém vai manter. Política sem dono vira coleção esquecida.

### Troca de arquitetura

| Estratégia | O que se ganha | O que se perde |
|------------|----------------|----------------|
| TTL para expirar dados | Remoção automática e espaço recuperado | Dado apagado é dado perdido, sem volta |
| Coleção de arquivo (histórico separado) | Coleção quente pequena, índices menores | Consultas históricas exigem outra coleção ou outro caminho |
| Coleções de série temporal | Compressão e otimização para escrita sequencial | Modelo menos flexível para atualizações e consultas arbitrárias |
| Pré-agregação com `$merge` | Leitura de relatórios em milissegundos | Dado derivado pode ficar defasado, e precisa de reprocessamento |
| Sharding | Escala horizontal real | Operação mais complexa e troca de chave de fragmentação cara (possível desde a 5.0, com reshard) |

A ordem de decisão importa. Antes de fragmentar, reduza o que precisa ficar quente. Antes de comprar capacidade, meça se o dado antigo ainda está ocupando índice e memória sem ser lido.

### Exemplo em código — coleção de série temporal para eventos

Para eventos gerados em sequência, com timestamp e um identificador de origem, a coleção de série temporal (disponível desde a versão 5.0) organiza o armazenamento por bucket e comprime melhor que uma coleção comum.

```javascript
db.createCollection("eventosLoja", {
  timeseries: {
    timeField: "ocorridoEm",
    metaField: "tenantId",
    granularity: "minutes"
  },
  expireAfterSeconds: 60 * 60 * 24 * 365 // mantém um ano de eventos
})

db.eventosLoja.insertOne({
  tenantId: "loja-42",
  ocorridoEm: new Date(),
  tipo: "visualizacao_produto",
  produtoId: "prod-123"
})
```

O `metaField` guarda o que identifica a série, e o `timeField` é o eixo do tempo. Consultas que filtram por `tenantId` e por intervalo de datas se beneficiam diretamente dessa organização. A granularidade deve refletir a frequência real de escrita de cada origem.

### Exemplo em código — pré-agregação com `$merge`

Um painel que mostra vendas por dia não precisa percorrer todos os pedidos a cada carregamento. Um job diário calcula o resumo e grava em uma coleção própria.

```javascript
// janela de exemplo: o dia anterior até hoje
const hoje = new Date()
const ontem = new Date(hoje.getTime() - 24 * 60 * 60 * 1000)

db.pedidos.aggregate([
  {
    $match: {
      status: { $in: ["pago", "enviado", "entregue"] },
      criadoEm: { $gte: ontem, $lt: hoje }
    }
  },
  {
    $group: {
      _id: { tenantId: "$tenantId", dia: { $dateTrunc: { date: "$criadoEm", unit: "day" } } },
      receita: { $sum: "$total" },
      pedidos: { $sum: 1 }
    }
  },
  {
    $merge: {
      into: "resumoDiario",
      on: "_id",
      whenMatched: "replace",
      whenNotMatched: "insert"
    }
  }
])
```

Três cuidados. Primeiro, a consulta de origem precisa de índice em `criadoEm` e `status`, ou o job vira uma varredura diária. Segundo, `ontem` e `hoje` são limites calculados pela aplicação, para que o job seja idempotente quando rodar de novo. Terceiro, o resumo pode ficar defasado por uma janela pequena, e isso precisa ser aceito pelo produto.

### Exemplo em código — arquivar sem apagar

Quando o dado precisa existir mas não precisa estar na coleção quente, copie para uma coleção de arquivo e só depois remova da origem. A ordem da operação é o que protege o dado.

```javascript
const limite = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000)

// 1. Copia pedidos antigos para o arquivo (idempotente com $merge)
db.pedidos.aggregate([
  { $match: { criadoEm: { $lt: limite } } },
  { $merge: { into: "pedidosArquivo", on: "_id", whenMatched: "keepExisting", whenNotMatched: "insert" } }
])

// 2. Confere a contagem antes de apagar
const origem = db.pedidos.countDocuments({ criadoEm: { $lt: limite } })
const arquivo = db.pedidosArquivo.countDocuments({ criadoEm: { $lt: limite } })
print(`origem=${origem} arquivo=${arquivo}`)

// 3. Só remove da origem se a contagem bater, em lotes
// (a remoção real deve rodar como job com lotes e pausas, não em um comando único)
```

A comparação de contagem não substitui a verificação de conteúdo, mas pega a maioria dos erros de cópia. Para volumes grandes, faça a remoção em lotes com pausas, para não competir com o tráfego transacional. O checklist de migração em `templates/checklist-migration.md` cobre esse processo completo.

### Quando considerar sharding

Sharding resolve crescimento horizontal, não desorganização. Antes de fragmentar, confirme três coisas: o dado quente não cabe mais em um conjunto de réplicas bem dimensionado, a estratégia de ciclo de vida já foi aplicada e existe uma chave de fragmentação que distribui escrita e leitura sem concentrar tudo em um fragmento. Uma chave ruim, como data crescente, concentra escritas no último fragmento e cria um ponto quente permanente. O capítulo 22 trata a decisão de sharding com mais profundidade.

> **Caso contínuo — Aurora Marketplace.** No MVP, a coleção de pedidos da Aurora cabe no cluster sem esforço. Na Tração, o histórico cresce junto com as campanhas de fim de ano, e a latência do painel sobe mesmo para consultas de hoje, porque os índices incluem anos de dados que ninguém lê. A Aurora não troca de banco. Ela cria um job de resumo diário, arquiva pedidos com mais de dois anos em uma coleção própria e mantém a coleção quente pequena. O sharding fica para depois, quando as medições mostrarem que a estratégia não basta.

### Armadilhas

- **Expirar antes de arquivar.** Um índice de TTL apaga o documento sem volta. Antes de ligar a expiração, confirme que existe cópia no arquivo ou no analítico, e que a restauração foi testada.
- **Pré-agregação que falha em silêncio.** Se o job diário quebra, o painel continua mostrando o último resumo como se fosse atual. Monitore a idade do dado derivado, e não só o sucesso do job.
- **Série temporal para dado que muda.** Uma coleção de série temporal é pensada para inserções. Atualizar eventos individuais com frequência anula o ganho de compressão e de escrita.

### Para salvar

**"Dado antigo ocupando índice e memória é custo de arquitetura. Antes de trocar de banco, descubra o que realmente precisa ser quente."**
