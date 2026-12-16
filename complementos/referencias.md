# Referências bibliográficas

Esta lista reúne as fontes usadas para checar as afirmações técnicas do guia, organizadas por capítulo. Cada item traz uma marca de situação:

- **[verificado]**: o conteúdo foi conferido nesta revisão, em documentação oficial ou fonte equivalente, na versão indicada.
- **[indicado]**: fonte de referência para aprofundar. Não foi consultada nesta revisão, e precisa ser conferida antes de citar um trecho específico.

A documentação do MongoDB muda entre versões. Sempre que um comportamento depender da versão, confirme na página da versão que você usa (o seletor de versões fica no topo de cada página da documentação).

---

## Documentação oficial do MongoDB

### Geral e versões

- [verificado] Release Notes do MongoDB 7.0: https://www.mongodb.com/docs/manual/release-notes/7.0/
- [verificado] Limites e thresholds (tamanho de documento, transações, sessões): https://www.mongodb.com/docs/manual/reference/limits/
- [verificado] Parâmetros de servidor (inclui `transactionLifetimeLimitSeconds`, padrão 60): https://www.mongodb.com/docs/manual/reference/parameters/
- [verificado] Padrões de read concern e write concern por versão: https://www.mongodb.com/docs/manual/reference/mongodb-defaults/
- [verificado] Opções de configuração do `mongod` (inclui `net.bindIp`, padrão `localhost`): https://www.mongodb.com/docs/manual/reference/configuration-options/

### Capítulo 1 e 2 — Documentos, validação e tamanho

- [verificado] Documentos e limite BSON de 16 MiB: https://www.mongodb.com/docs/manual/core/document/
- [verificado] Limites e thresholds (mesmo tema, com versões): https://www.mongodb.com/docs/manual/reference/limits/
- [indicado] Validação de schema: a visão geral foi conferida, mas a sintaxe `$jsonSchema`, `validationLevel` e `validationAction` precisa ser conferida na página de referência dessa opção: https://www.mongodb.com/docs/manual/core/schema-validation/

### Capítulo 3 — TTL e cache

- [verificado] Índices TTL, com o processo de remoção executado a cada 60 segundos e a remoção não imediata: https://www.mongodb.com/docs/manual/core/index-ttl/
- [verificado] Tutorial de expiração de dados: https://www.mongodb.com/docs/manual/tutorial/expire-data/

### Capítulo 4 — Busca

- [verificado] Índices de texto, incluindo a regra de igualdade nos campos que precedem o campo de texto em índice composto, e a recomendação de MongoDB Search para novos projetos: https://www.mongodb.com/docs/manual/core/indexes/index-types/index-text/
- [verificado] Restrições de índices de texto: https://www.mongodb.com/docs/manual/core/indexes/index-types/index-text/text-index-restrictions/
- [verificado] MongoDB Search (antigo Atlas Search), com os estágios `$search` e `$searchMeta`: https://www.mongodb.com/docs/atlas/atlas-search/

### Capítulo 5 — Vetores

- [verificado] Estágio `$vectorSearch`, com a exigência de que os campos de filtro estejam no índice vetorial: https://www.mongodb.com/docs/manual/reference/operator/aggregation/vectorSearch/

### Capítulos 6 e 7 — Índices, `explain` e profiler

- [verificado] `$indexStats` (contadores zerados a cada reinício do `mongod`): https://www.mongodb.com/docs/manual/reference/operator/aggregation/indexStats/
- [verificado] Medir o uso de índices: https://www.mongodb.com/docs/manual/tutorial/measure-index-use/
- [verificado] Remover índices desnecessários: https://www.mongodb.com/docs/manual/data-modeling/design-antipatterns/unnecessary-indexes/
- [verificado] Índices ocultos (`hideIndex`, a partir da versão 4.4): https://mongodb.com/docs/v4.4/reference/method/db.collection.hideindex
- [verificado] `cursor.explain()`, com os modos `queryPlanner` (padrão), `executionStats` e `allPlansExecution`: https://www.mongodb.com/docs/manual/reference/method/cursor.explain/
- [verificado] Database Profiler, com a coleção `system.profile`, os níveis 0, 1 e 2, e `slowms` (padrão 100 ms): https://www.mongodb.com/docs/manual/tutorial/manage-the-database-profiler/

### Capítulo 8 — Séries temporais e ciclo de vida

- [verificado] Granularidade de coleções de série temporal (introduzidas na versão 5.0): https://www.mongodb.com/docs/manual/core/timeseries/timeseries-granularity/
- [verificado] Remoção automática de séries temporais com TTL: https://www.mongodb.com/docs/v7.0/core/timeseries/timeseries-automatic-removal/
- [verificado] Operador `$percentile`, introduzido na versão 7.0: https://www.mongodb.com/docs/manual/reference/operator/aggregation/percentile/
- [verificado] Expressão `$dateTrunc`, introduzida na versão 5.0, com ancoragem de intervalos em 2000-01-01 (relevante para `binSize` diferente de uma unidade simples): https://www.mongodb.com/docs/manual/reference/operator/aggregation/dateTrunc/

### Capítulos 9 e 20 — Transações

- [verificado] Transações e considerações de produção, incluindo o limite de vida da transação: https://www.mongodb.com/docs/manual/core/transactions-production-consideration/
- [verificado] Transações (visão geral): https://www.mongodb.com/docs/manual/core/transactions/

### Capítulo 10 — Segurança

- [verificado] Criação de usuários e papéis por banco (`db.createUser`): https://www.mongodb.com/docs/manual/reference/method/db.createuser/
- [verificado] Visão geral de segurança (autenticação, autorização, TLS e auditoria): https://www.mongodb.com/docs/manual/security/
- [verificado] Queryable Encryption, com os tipos de consulta suportados (igualdade, intervalo, prefixo, sufixo e substring): https://www.mongodb.com/docs/manual/core/queryable-encryption/reference/supported-operations/

### Capítulo 11 — Backup e restauração

- [verificado] `mongodump` (inclui `--oplog`, exclusivo de replica set, e incompatível com `--db`, `--collection` e `--query`): https://www.mongodb.com/docs/database-tools/mongodump/
- [verificado] `mongorestore` (inclui `--dryRun`, que executa sem importar dados): https://www.mongodb.com/docs/database-tools/mongorestore/
- [verificado] Backup e restauração com as ferramentas do MongoDB: https://www.mongodb.com/docs/manual/tutorial/backup-and-restore-tools/

### Capítulo 12 — Operação, conexões e cache

- [verificado] Pools de conexão no driver Node.js (`maxPoolSize` padrão 100, `waitQueueTimeoutMS` padrão 0): https://www.mongodb.com/docs/drivers/node/current/connect/connection-options/connection-pools/
- [verificado] Motor WiredTiger e tamanho padrão do cache (maior entre 50% de (RAM − 1 GB) e 0,256 GB): https://www.mongodb.com/docs/manual/core/wiredtiger/
- [verificado] `serverStatus`, campos `connections.current`, `available`, `totalCreated` e `rejected` (este a partir da 6.3): https://www.mongodb.com/docs/manual/reference/command/serverstatus/

### Capítulo 13 e 19 — Change streams

- [verificado] Change streams (requer replica set ou cluster sharded, e retomada depende do oplog): https://www.mongodb.com/docs/manual/changestreams/
- [verificado] `db.collection.watch()`: https://www.mongodb.com/docs/manual/reference/method/db.collection.watch/

### Capítulo 21 — Consistência

- [verificado] `readConcern` `local`: https://www.mongodb.com/docs/manual/reference/read-concern-local/
- [verificado] `writeConcern` (padrão implícito `majority` a partir da versão 5.0): https://www.mongodb.com/docs/manual/reference/write-concern/
- [verificado] `$merge` com `whenMatched: "keepExisting"` e `whenNotMatched: "insert"` (usado na recomendação de não sobrescrever dados): https://www.mongodb.com/docs/manual/reference/operator/aggregation/merge/
- [verificado] Padrões por versão de read e write concern: https://www.mongodb.com/docs/manual/reference/mongodb-defaults/

### Capítulo 22, 24 e 25 — Sharding, multi-tenancy e identificadores

- [verificado] Sharding (visão geral, com nota sobre sharding por hash para chaves que crescem de forma monotônica). A escolha da chave está na página 'Choose a Shard Key', linkada a partir dela: https://www.mongodb.com/docs/manual/sharding/
- [verificado] Tipos BSON, incluindo UUID (subtipo 4) e `Decimal128`: https://www.mongodb.com/docs/manual/reference/bson-types/
- [verificado] RFC 9562 (maio de 2024), que define o UUID versão 7 como baseado em tempo Unix: https://www.rfc-editor.org/rfc/rfc9562 . Teste local no MongoDB 9.0.8 (nesta revisão): UUIDv7 gravado como binário subtipo 4 manteve a ordem de inserção no índice `_id`. Não confirmamos se as bibliotecas dos drivers geram UUIDv7.

### Capítulo 23 — Busca dedicada

- [indicado] MongoDB Search (antigo Atlas Search) e a comparação com outros motores: documentação do MongoDB Search, conferida apenas na visão geral (ver capítulo 4).

### Capítulo 30 — Ambiente gerenciado

- [verificado] Documentação do Atlas, com a seção de backup e restauração: https://www.mongodb.com/docs/atlas/ . Online Archive tem documentação própria: https://www.mongodb.com/docs/atlas/online-archive/overview/ (a existência da página foi conferida nesta revisão; o conteúdo, não).

### Ambiente de laboratório

- [indicado] Repositório oficial das imagens Docker do MongoDB. O repositório existe e o link responde; qual shell vem em cada imagem está no Dockerfile de cada versão, que deve ser conferido antes de depender dele: https://github.com/docker-library/mongo
- [verificado] Instalação do `mongosh`: https://www.mongodb.com/docs/mongodb-shell/install/

---

## Livros e textos de arquitetura

Estas obras embasam os temas de arquitetura. São indicações de leitura, não citações do guia. A existência, a edição e a data de cada uma foram conferidas nas páginas do editor ou em catálogos; o conteúdo dos livros não foi lido.

- [verificado] KLEPPMANN, Martin. *Designing Data-Intensive Applications*. O'Reilly, 1ª edição, 2017 (ISBN 978-1-4493-7332-0 em brochura; o ISBN da versão eletrônica varia entre fontes, então confira na página da O'Reilly antes de citar). Existe uma 2ª edição, de Kleppmann e Riccomini; este guia cita a 1ª. Relevante para os capítulos 9, 19, 20, 21 e 22 (replicação, transações, consistência e particionamento). Confirmado na página do O'Reilly: https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/
- [verificado] BRADSHAW, Shannon; BRAZIL, Eoin; CHODOROW, Kristina. *MongoDB: The Definitive Guide*. O'Reilly, 3ª edição, dezembro de 2019 (ISBN 9781491954454, da versão indicada pela O'Reilly; o colofão impresso traz outro ISBN, e a versão eletrônica tem ISBN próprio, então confirme o formato antes de citar). O livro descreve o MongoDB 4.2, então as versões posteriores não estão cobertas. Relevante para os capítulos 1 a 8 e 12: https://www.oreilly.com/library/view/mongodb-the-definitive/9781491954454
- [verificado] NEWMAN, Sam. *Building Microservices*. O'Reilly, 2ª edição, agosto de 2021, 612 páginas. Confirmado na página do O'Reilly: https://www.oreilly.com/library/view/building-microservices-2nd/9781492034018/ . Relevante para os capítulos 14 e 15.
- [verificado] NYGARD, Michael T. *Release It!* Pragmatic Bookshelf, 2ª edição, janeiro de 2018. Confirmado nos metadados do O'Reilly, que lista a Pragmatic Bookshelf como editora: https://www.oreilly.com/library/view/release-it-2nd/9781680504552 . Relevante para os capítulos 12 e 20 (pools, falhas em cascata e retentativas).
- [indicado] NYGARD, Michael T. "Documenting Architecture Decisions". Blog da Cognitect, 15 de novembro de 2011: https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions . Origem do formato ADR usado em `templates/adr-template.md`. A existência do texto nesse endereço foi confirmada, mas o texto integral não foi lido; o formato foi confirmado por fontes secundárias, então confira a fonte original antes de citar trechos.
- [verificado] Comunidade ADR (definição e propósito dos registros de decisão de arquitetura): https://adr.github.io/
- [verificado] GOOGLE. *Site Reliability Engineering*. O'Reilly, 2016. Título confirmado na página oficial, que também lista a 2ª edição. Disponível em https://sre.google/books/ . Relevante para o capítulo 29 (SLI, SLO e orçamento de erro).
- [indicado] Distinção entre "portas de uma via" (irreversíveis) e "portas de duas vias" (reversíveis), atribuída à carta anual aos acionistas da Amazon de 2015. A ideia foi confirmada por fontes secundárias, mas a carta original não foi conferida. Relevante para o capítulo 27.

---

## Como usar esta lista

1. Antes de publicar um capítulo, confira cada item marcado como [indicado] e troque-o por um link verificado, se possível.
2. Ao citar um comportamento, prefira a página da versão exata do MongoDB que o seu time usa.
3. Se uma afirmação do guia não tiver fonte verificada, ela deve ser tratada como hipótese até ser checada.
