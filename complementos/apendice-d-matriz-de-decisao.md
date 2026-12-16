# Apêndice D — Matriz de decisão rápida

Uma linha por decisão que o livro discute. Use para encontrar o capítulo certo rapidamente, e depois leia o capítulo antes de decidir: a matriz resume, não substitui o raciocínio.

| Decisão | Pergunta que a orienta | Caminho quando a resposta é sim | Caminho quando a resposta é não | Capítulo | Laboratório |
|---------|------------------------|---------------------------------|---------------------------------|----------|-------------|
| Modelo do banco | O problema é um agregado lido inteiro, ou um conjunto de relações cruzadas? | Documento | Relacional | 0, 1, 5 | — |
| Embed ou reference | O filho é lido com o pai e tem teto de tamanho? | Embed | Reference | 2, 16 | lab-02 |
| Índice | Existe uma consulta real que o índice serve? | Criar o índice na ordem ESR (igualdade, ordenação, intervalo) e conferir com `explain` | Não criar; medir antes | 6, 7 | lab-01 |
| Medir antes de otimizar | Há uma medição de documentos examinados contra devolvidos? | Otimizar com o plano na mão | Medir antes de qualquer mudança | 7, 29 | lab-01, lab-15 |
| Redis | O cache do MongoDB com TTL resolve, com latência de milissegundos? | Cache no MongoDB | Redis, com o custo de operar mais um sistema | 3, 17 | lab-03, lab-13 |
| Busca | Um índice de texto basta? | Índice de texto do MongoDB | Atlas Search ou motor externo | 4, 23 | lab-04 |
| Dado grande | O dado antigo ainda é lido com frequência? | Arquivamento ou série temporal | Estratégia de ciclo de vida não resolve; avaliar capacidade | 8 | — |
| Transação | A operação precisa ser atômica entre documentos? | Transação, com custo medido | Escrita em um documento só, ou processo assíncrono | 9, 20 | lab-05 |
| Assíncrono | O passo pode acontecer depois sem prejudicar o usuário? | Outbox e processamento assíncrono | Transação síncrona | 19, 20 | lab-11, lab-14 |
| Consistência | A leitura precisa refletir a escrita mais recente? | Leitura no primário, com `majority` | Leitura em secundário, com consistência eventual | 21 | lab-07 |
| Change stream | Outro sistema precisa reagir a mudanças no banco? | Change stream com token guardado | Chamada direta, se a aplicação é a única interessada | 13, 19 | lab-06 |
| View ou materializar | A consulta é cara e o atraso de minutos é aceitável? | View materializada por job | View comum, se a consulta é barata | 18 | lab-16 |
| Sharding | O volume de escrita não cabe em um conjunto de réplicas, e há uma chave que distribui? | Sharding com uma chave que distribui bem (com tenant, quando houver) | Otimizar índices e ciclo de vida antes | 22, 26 | lab-12 |
| Multi-tenancy | Os tenants precisam de isolamento forte? | Banco por tenant, com custo medido | Filtro obrigatório na aplicação, com teste de vazamento | 24 | lab-10 |
| Identificador | Os IDs precisam ser ordenáveis ou gerados fora do banco? | ObjectId ou UUID ordenável, conforme o caso | ObjectId padrão | 25 | — |
| Backup | A restauração já foi testada em ambiente isolado? | Backup com restauração testada | Backup sem teste não é backup | 11 | lab-08 |
| Mudança de schema | A mudança pode acontecer em lotes e com leitura compatível? | Migração em lotes, retomável | Mudança em um deploy só, com janela de manutenção | 28 | lab-09 |
| Ambiente gerenciado | O serviço cobre a operação que o time não quer ter? | Serviço gerenciado, com os limites dele registrados | Autogerenciado, com equipe de operação | 30 | — |
| Custo | O custo por tenant ou por operação é conhecido? | Acompanhar custo por unidade de negócio | Decisão sem número de custo | 31 | — |
| Governança | A decisão tem dono e registro? | ADR com dono e data de revisão | Decisão sem registro, que ninguém consegue reverter | 32, 34 | — |
