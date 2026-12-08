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

Os comandos abaixo chamam `mongosh` dentro do container `mongo`. **Atenção:** desde o MongoDB 6.0, a imagem oficial não traz mais o antigo shell `mongo`, substituído pelo `mongosh`. Não confirmamos nesta revisão que o `mongosh` está presente na imagem `mongo:7`. Antes de seguir, rode `docker compose exec mongo which mongosh`. Se não aparecer, use um container separado com o `mongosh` instalado, apontado para `mongo:27017`, ou instale o cliente no container. Este ponto ainda não foi validado em todas as versões.

## Passo a passo

### 1. Suba o banco

```bash
docker compose up -d
docker compose exec mongo mongosh --eval "db.adminCommand({ ping: 1 })"
```

### 2. Gere os dados

```bash
docker compose exec mongo mongosh --quiet /scripts/seed.js
```

O script cria 1.000.000 de pedidos fictícios distribuídos em 200 tenants e 5 status. Leva alguns minutos. Ele apaga a coleção `aurora_lab01.pedidos` antes de inserir.

### 3. Rode as medições

```bash
docker compose exec mongo mongosh --quiet /scripts/explain.js
```

O script executa a mesma consulta em quatro cenários e imprime, para cada um, o plano vencedor, os documentos examinados, as chaves de índice lidas e o tempo.

## O que observar

| Cenário | Índice | Esperado |
|---------|--------|----------|
| A. Sem índice além de `_id` | nenhum | `COLLSCAN`, examina ~1.000.000 documentos e ordena em memória |
| B. Índice composto `{ tenantId, status, criadoEm }` | ESR: igualdade, igualdade, ordenação | `IXSCAN` + `FETCH`, examina ~20 documentos |
| C. Mesma consulta, mas sem `status` | o mesmo índice | prefixo `tenantId` ajuda, mas `SORT` em memória reaparece |
| D. Índice `{ tenantId, criadoEm }` criado para o cenário C | índice ajustado | ordenação volta a ser pelo índice |

Os números exatos variam conforme a máquina. O que deve se repetir é a ordem de grandeza e o tipo de estágio.

## Perguntas para discutir

- Por que a ordem dos campos no índice importa tanto? Relacione com a regra **ESR** (Equality, Sort, Range).
- Se você adicionar um índice para cada consulta existente, qual o custo nas escritas? Meça com um `insertMany` antes e depois.
- Em que momento um `SORT` em memória vira erro? Consulte o limite de memória para ordenação e o que acontece quando ele é excedido na sua versão.

## Limitações deste laboratório

- Um nó só, sem sharding. O comportamento de índices é o mesmo, mas a distribuição de consultas não.
- Os números absolutos dependem de disco, memória e versão. Compare cenários entre si, não com números publicados.
- Ainda não validado em todas as versões. Teste com a versão exata que você usa em produção.

## Limpeza

```bash
docker compose down -v
```
