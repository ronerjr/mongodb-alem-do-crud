## Capítulo 23 — Atlas Search vs. Elasticsearch/OpenSearch

> O capítulo 4 mostrou como fazer busca sem motor externo e quando o Atlas Search entra. Este capítulo trata da escolha mais ampla: quando o Atlas Search basta, e quando um motor dedicado como Elasticsearch ou OpenSearch se justifica. A diferença não é só de funcionalidade. É de quem opera, de onde o dado vive e de quanto ele muda.

> 🧪 **Laboratório relacionado:** [lab-04 — Busca](../labs/lab-04-busca/README.md)

### O erro comum

Trazer um cluster de Elasticsearch porque "busca precisa de Elasticsearch", sem ter requisitos de relevância, facetas ou volume que o justifiquem. Você passa a manter sincronização entre o banco e o índice, dois conjuntos de backup e um time de operação de busca, para oferecer uma barra de pesquisa que filtra por nome.

### Use Atlas Search quando

- Os dados já estão no MongoDB e a sincronização com outro motor seria o maior custo do projeto.
- A busca precisa de tolerância a erro de digitação, autocomplete, facetas e filtros combinados com texto.
- O time quer manter um único provedor e aceita a dependência de Atlas.
- A busca faz parte do mesmo fluxo de consulta, com `$search` no pipeline de agregação.

### Use Elasticsearch ou OpenSearch quando

- A busca é uma plataforma própria, com muitos índices, analisadores customizados e pipelines de ingestão complexos.
- O volume de dados pesquisados é de outra ordem de grandeza, ou vem de fontes que não são o MongoDB.
- O time já opera o motor, com experiência, monitoramento e plantão próprios.
- Análise de logs e observabilidade fazem parte do mesmo ecossistema.

### Não use quando

- **Atlas Search:** o requisito é uma plataforma de busca compartilhada por várias fontes de dados, ou a equipe precisa controlar cada aspecto do motor.
- **Elasticsearch/OpenSearch:** a busca é um recurso pequeno do produto e o dado já está no MongoDB. O custo de sincronização costuma superar o ganho.
- **Qualquer um dos dois:** a busca é só um filtro por igualdade ou prefixo. Um índice comum resolve (ver capítulo 4).

### Troca de arquitetura

| Atlas Search | Elasticsearch / OpenSearch |
|--------------|----------------------------|
| Dado no mesmo lugar, sem sincronização | Sincronização entre o banco e o índice |
| Gerenciado junto com o cluster | Operação de um cluster de busca separado |
| Consulta em pipeline de agregação | Linguagem de consulta própria |
| Menor flexibilidade de analisadores | Controle amplo de analisadores e pipelines |
| Atualização do índice feita pelo próprio cluster | Atualização do índice por pipeline de ingestão que o time constrói e opera |
| Custo vinculado ao cluster Atlas | Custo de infraestrutura e de equipe de operação |

Note que as duas opções são eventualmente consistentes com o dado de origem. A diferença não está na atualidade, e sim em quanto custa manter o índice correto ao longo do tempo.

### Exemplo em código — Atlas Search com facetas

Uma busca de produtos com facetas por tamanho, filtrada por tenant. A definição do índice fica no Atlas, e a consulta usa o estágio `$searchMeta` para as contagens de faceta.

```javascript
// Requer MongoDB Search: no Atlas, ou na imagem local mongodb-atlas-local.
// Documentos da busca, com tolerância a erro de digitação
db.produtos.aggregate([
  {
    $search: {
      index: "busca_produtos_atlas",
      compound: {
        filter: [{ equals: { path: "tenantId", value: "loja-42" } }],
        must: [{ text: { query: "camiseta", path: ["nome", "descricao"], fuzzy: { maxEdits: 1 } } }]
      }
    }
  },
  { $limit: 20 },
  { $project: { nome: 1, tamanho: 1 } }
])

// Contagens das facetas, em uma consulta separada, com $searchMeta
db.produtos.aggregate([
  {
    $searchMeta: {
      index: "busca_produtos_atlas",
      facet: {
        operator: {
          compound: {
            filter: [{ equals: { path: "tenantId", value: "loja-42" } }],
            must: [{ text: { query: "camiseta", path: ["nome", "descricao"] } }]
          }
        },
        facets: { tamanhos: { type: "string", path: "tamanho" } }
      }
    }
  }
])
```

Documentos e facetas saem de estágios diferentes: `$search` para os resultados e `$searchMeta` para as contagens. As facetas dependem de o campo estar declarado como faceta no índice do Atlas.

### Exemplo em código — sincronização que precisa ser auditada

Se a escolha for Elasticsearch, a sincronização precisa de um mecanismo explícito. Um change stream alimenta o índice, e um job periódico compara contagens para detectar divergência.

```javascript
// Pressupõe `indice`, um cliente do motor externo já configurado; `db`, o banco do driver; e `registrarDivergencia`, que grava a divergência em log ou alerta.
// Consumidor: aplica cada mudança no índice externo
async function aplicarMudanca(evento) {
  if (evento.operationType === "delete") {
    await indice.delete({ index: "produtos", id: evento.documentKey._id })
  } else {
    const doc = evento.fullDocument
    await indice.index({ index: "produtos", id: doc._id, document: doc })
  }
}

// Auditoria: compara contagens por tenant e registra divergências
async function auditarIndice(tenantId) {
  const noBanco = await db.collection("produtos").countDocuments({ tenantId })
  const noIndice = (await indice.count({ index: "produtos", query: { term: { tenantId } } })).count
  if (noBanco !== noIndice) {
    registrarDivergencia({ tenantId, noBanco, noIndice })
  }
}
```

A auditoria por contagem não encontra diferenças de conteúdo, só de quantidade. Para divergência de conteúdo, compare amostras ou versões dos documentos. Sem auditoria, a divergência só aparece quando um cliente reclama que um produto não aparece na busca.

### Armadilhas

- **Escolher pelo nome.** Elasticsearch não é sinônimo de busca melhor. A necessidade de relevância decide.
- **Sincronização sem reprocessamento.** Um índice que perdeu eventos fica divergente sem sinal de erro.
- **Duas fontes de verdade para o mesmo dado.** O índice é derivado. Quem decide o que é verdade é o banco.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora migra a busca para Atlas Search (capítulo 4). Anos depois, a Aurora passa a oferecer um serviço de busca para lojistas externos, com fontes de dados diferentes do MongoDB e requisitos de analisadores próprios. Nesse ponto, a Aurora avalia OpenSearch para essa plataforma, mantendo o Atlas Search para a busca do próprio marketplace, e registra a decisão em ADR com os dois cenários.

### Para salvar

**"Busca é uma capacidade, não um produto. Escolha o motor pelo que o time precisa operar e pelo que o dado exige, não pelo que a palestra recomendou."**
