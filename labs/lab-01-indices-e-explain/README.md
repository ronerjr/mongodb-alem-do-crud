# Lab 01 — Índices e `explain` com 1 milhão de documentos

**Capítulos relacionados:** 6 (O índice certo acelera; o errado cobra juros) e 7 (Pare de adivinhar: use `explain("executionStats")`).

## Objetivo

Medir, e não supor, o efeito de um índice composto. No fim, você deve conseguir responder:

1. Esta consulta faz `COLLSCAN` ou `IXSCAN`?
2. Quantos documentos foram examinados para devolver os 20 resultados?
3. Por que o mesmo índice deixa de evitar a ordenação em memória quando a consulta muda?

## Pré-requisitos

- Docker e Docker Compose
- Porta 27017 livre
- Infraestrutura compartilhada dos laboratórios (veja [labs/_infra/README.md](../_infra/README.md))

## Passo a passo

Suba o cluster compartilhado (uma vez para todos os laboratórios):

```bash
docker compose -f labs/_infra/docker-compose.yml up -d
MONGO_URI="mongodb://mongo1:27017/?directConnection=true" labs/_infra/run.sh labs/_infra/scripts/init-rs.js
```

Gere os dados (1 milhão de pedidos; leva cerca de 20 segundos com 16 vCPUs):

```bash
labs/_infra/run.sh labs/lab-01-indices-e-explain/scripts/seed.js
```

Rode as medições:

```bash
labs/_infra/run.sh labs/lab-01-indices-e-explain/scripts/explain.js
```

## O que observar

| Cenário | Índice | Esperado |
|---------|--------|----------|
| A. Sem índice além de `_id` | nenhum | `COLLSCAN`, examina todos os documentos e ordena |
| B. Índice composto `{ tenantId, status, criadoEm }` | ESR: igualdade, igualdade, ordenação | `IXSCAN` + `FETCH`, examina ~20 documentos |
| C. Mesma consulta, mas sem `status` | o mesmo índice | prefixo `tenantId` ajuda, mas `SORT` em memória reaparece |
| D. Índice `{ tenantId, criadoEm }` criado para o cenário C | índice ajustado | ordenação volta a ser pelo índice |

### Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `8be3b25` (2026-12-08).

MongoDB 9.0.8, um replica set de três nós, cache de 0,5 GB por nó, 16 vCPUs. Os números absolutos variam com a máquina; compare a ordem de grandeza e o tipo de estágio.

| Cenário | Plano | Docs examinados | Chaves lidas | Tempo |
|---------|-------|-----------------|--------------|-------|
| A | `SORT > COLLSCAN` | 1.000.000 | 0 | 362 ms |
| B | `LIMIT > FETCH > IXSCAN` | 20 | 20 | 0 ms |
| C | `FETCH > SORT > IXSCAN` | 20 | 5.050 | 4 ms |
| D | `LIMIT > FETCH > IXSCAN` | 20 | 20 | 1 ms |

No cenário C, o servidor não examina mais documentos, mas lê 5.050 entradas de índice e ordena em memória. Esse é o custo que o plano esconde.

## Perguntas para discutir

- Por que a ordem dos campos no índice importa tanto? Relacione com a regra **ESR** (Equality, Sort, Range).
- Se você adicionar um índice para cada consulta existente, qual o custo nas escritas? Meça com um `insertMany` antes e depois.
- Em que momento um `SORT` em memória vira erro? Consulte o limite de memória para ordenação na documentação da sua versão.

## Limitações deste laboratório

- Um replica set de três nós, sem sharding. O comportamento de índices é o mesmo, mas a distribuição de consultas não.
- Os números absolutos dependem de disco, memória e versão. Compare cenários entre si, não com números publicados.

## Limpeza

Este comando remove o cluster compartilhado e os dados de todos os laboratórios:

```bash
docker compose -f labs/_infra/docker-compose.yml down -v
```
