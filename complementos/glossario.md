# Glossário

Termos usados no guia, em ordem alfabética. Quando um termo tem um capítulo central, ele aparece entre parênteses.

**ACID.** Propriedades de transação: atomicidade, consistência, isolamento e durabilidade. No MongoDB, documentos individuais são atômicos; transações multi-documento seguem ACID dentro de um replica set ou cluster sharded (cap. 9).

**ADR (Architecture Decision Record).** Registro curto de uma decisão, com contexto, alternativas e consequências (caps. 32 e 34).

**MongoDB Search (antes Atlas Search).** Busca textual e facetada gerenciada pelo Atlas, que usa um índice separado do banco. O nome atual do produto é MongoDB Search; o nome antigo, Atlas Search, ainda é o mais usado por quem conhece a ferramenta desde antes e aparece em muitas páginas da documentação e nos capítulos 4 e 23. Os estágios `$search` e `$searchMeta` mantêm os nomes. Não encontramos data nem anúncio oficial da mudança.

**Balanceador.** Processo do cluster sharded que move chunks entre shards para equilibrar os dados (cap. 22 e lab-12).

**Change stream.** Fluxo de alterações de uma coleção, com token de retomada. Exige replica set ou cluster sharded (cap. 13 e cap. 19).

**Chave de shard.** Campo ou conjunto de campos que decide em qual shard cada documento fica. Trocá-la depois é caro (cap. 22 e cap. 27).

**Chunk.** Faixa de valores da chave de shard que o balanceador move entre shards (cap. 22 e lab-12).

**Coleção de série temporal.** Coleção otimizada para eventos com timestamp, a partir da versão 5.0 (cap. 8).

**Config server.** Replica set que guarda os metadados de um cluster sharded (lab-12).

**Cursor.** Resultado de uma consulta lido em lotes. Consultas grandes devem ser paginadas, não carregadas inteiras.

**Consistência eventual.** Leitura que pode devolver um estado anterior à última escrita, por causa de replicação ou de índice assíncrono (cap. 21).

**Decimal128.** Tipo BSON decimal, usado para valores monetários (cap. 2 e cap. 25).

**Embed (embutir).** Guardar um dado filho dentro do documento pai (cap. 2 e cap. 16).

**ESR (Equality, Sort, Range).** Regra para ordenar os campos de um índice composto: igualdade primeiro, depois ordenação, depois intervalo (cap. 6).

**executionStats.** Modo do `explain` que executa a consulta e mede documentos e chaves lidos (cap. 7).

**Expandir e contrair.** Padrão de migração de schema: o código aceita os dois formatos, os dados migram e o formato antigo é removido em outro deploy (cap. 28).

**hideIndex.** Oculta um índice sem removê-lo, para medir o efeito da remoção antes de confirmá-la. Disponível desde a versão 4.4 (cap. 6).

**Idempotência.** Propriedade de uma operação que pode ser repetida sem efeito extra. É a base para tratar reentregas de mensagens (caps. 11, 19 e 20).

**Índice parcial.** Índice que cobre só os documentos que satisfazem uma condição (cap. 6).

**Índice TTL.** Índice que remove documentos depois de um tempo. A remoção não é imediata (cap. 3 e cap. 8).

**Mongos.** Roteador de um cluster sharded. A aplicação conecta nele, não nos shards (lab-12).

**Multi-tenancy.** Vários clientes (tenants) no mesmo sistema. Pode ser coleção compartilhada, banco por tenant ou cluster por tenant (cap. 24).

**Oplog.** Registro das alterações do primário, usado pela replicação e pelo `mongodump --oplog` (caps. 11 e 13).

**Outbox.** Padrão em que o evento é gravado no banco na mesma transação do dado, e um processo separado o publica (caps. 19 e 20).

**Percentil.** Valor abaixo do qual está uma fração das medições. O p95 mostra a cauda que a média esconde (cap. 29).

**Profiler.** Registro de operações lentas, guardado em `system.profile` (cap. 7 e cap. 12).

**readConcern.** Garantia da leitura: o que ela pode ver (cap. 21).

**readPreference.** Onde a leitura acontece: primário, secundário ou outro (cap. 12 e cap. 21).

**Reference.** Guardar o dado filho em coleção própria e ligá-lo por identificador (cap. 2 e cap. 16).

**Replica set.** Conjunto de nós com um primário e secundários. Transações, change streams e trocas de primário dependem dele (cap. 12 e lab-07).

**Resume token.** Marca de posição de um change stream, usada para retomar depois de uma queda (cap. 13 e lab-06).

**RFC (Request for Comments).** Proposta para discussão entre times, antes da decisão (cap. 34).

**RPO e RTO.** Quanto dado se aceita perder (RPO) e quanto tempo se aceita ficar fora do ar (RTO) (cap. 11).

**Shard.** Um conjunto de réplicas que guarda uma parte dos dados de uma coleção sharded (cap. 22).

**SLI e SLO.** Indicador de nível de serviço (o que se mede) e objetivo de nível de serviço (o valor aceito) (cap. 29).

**Transação.** Conjunto de operações que se confirmam ou se desfazem juntas (cap. 9).

**TTL.** Ver índice TTL.

**UUID.** Identificador de 128 bits. Usar o subtipo 4 do binário do MongoDB (cap. 25).

**View.** Consulta salva com nome. Não guarda resultado; cada leitura executa o pipeline (cap. 18).

**View materializada.** Resultado de uma agregação gravado em uma coleção, atualizado por job (cap. 18 e lab-16).

**Working set.** Parte dos dados que é acessada com frequência e precisa caber na memória (cap. 33).

**WiredTiger.** Motor de armazenamento padrão do MongoDB, com cache em memória (cap. 12).

**writeConcern.** Quantos membros precisam confirmar uma escrita antes da resposta. Desde a versão 5.0, o padrão implícito é `majority` (cap. 21).
