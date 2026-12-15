# Lab 12 — Chave de shard: distribuição de escrita e roteamento de consulta

**Capítulo relacionado:** 22 (Sharding vs. arquivamento vs. banco analítico).

## Objetivo

Comparar três chaves de shard com o mesmo volume de pedidos e observar dois efeitos: como a escrita se distribui entre os shards e quantos shards uma consulta por loja precisa consultar. A escolha da chave afeta os dois, e eles puxam em direções diferentes.

## Pré-requisitos

- Docker e Docker Compose
- Cerca de 3 GB de memória livre para os quatro containers
- Portas 27020 livre (o `mongos`)

## Como executar

Suba o cluster (config server, dois shards e `mongos`). O script inicia os replica sets, registra os shards e ajusta o chunk para 1 MB:

```bash
labs/lab-12-sharding-chave/subir.sh
```

Rode a comparação para cada chave:

```bash
MODO=monotonica labs/lab-12-sharding-chave/rodar.sh scripts/distribuicao.js
MODO=composta   labs/lab-12-sharding-chave/rodar.sh scripts/distribuicao.js
MODO=hash       labs/lab-12-sharding-chave/rodar.sh scripts/distribuicao.js
```

Cada execução recria a coleção, insere 60.000 pedidos em 6 lotes e espera 20 segundos depois de cada lote, para dar tempo ao auto-split e ao balanceador. Leva cerca de três minutos por modo.

Os três modos:

| `MODO` | Chave de shard | O que se espera |
|--------|----------------|-----------------|
| `monotonica` | `{ criadoEm: 1 }` | Escrita sempre no fim da faixa, um shard concentra as inserções |
| `composta` | `{ tenantId: 1, criadoEm: 1 }` | Consulta por loja em um shard só |
| `hash` | `{ _id: "hashed" }` | Escrita espalhada, consulta por loja vai para todos |

## Resultado medido

Medido com MongoDB 9.0.8. A data da primeira execução não ficou registrada; a segunda execução, em 2026-12-09, está no trecho Repetição, no commit `91cd0e9`.

MongoDB 9.0.8, dois shards com um nó cada, config server com um nó, `mongos` único. Chunk de 1 MB.

**Escrita, participação do shard mais carregado a cada lote (maior fatia):**

| Lote | monotônica | composta | hash |
|------|-----------|----------|------|
| 1 | 100% | 100% | 50% |
| 3 | 100% | 100% | 50% |
| 4 | 79% | 79% | 50% |
| 6 | 74% | 78% | 50% |

**Consulta `find({ tenantId: "loja-7" }).sort({ criadoEm: -1 }).limit(20)`:**

| Modo | Shards consultados | Plano |
|------|--------------------|-------|
| `monotonica` | 2 (sh1, sh2) | `SHARD_MERGE`, consulta em todos |
| `composta` | 1 | direcionada |
| `hash` | 2 (sh1, sh2) | `SHARD_MERGE`, consulta em todos |

Ao final, os três modos conferem 60.000 documentos.

**Repetição:** uma segunda execução completa, do zero, reproduziu os mesmos números: maior fatia de 74% (monotônica), 78% (composta) e 50% (hash) no último lote, e consulta da `loja-7` direcionada a um shard só na chave composta.

## O que observar

- **Roteamento é o efeito mais claro.** A chave composta com `tenantId` na frente manda a consulta da loja para um shard só. A chave por `criadoEm` e a por hash obrigam a consulta a passar por todos.
- **Hash distribui a escrita desde o começo.** Com `_id` hasheado, cada lote caiu metade em cada shard. O preço é a consulta por loja espalhada.
- **Chave monotônica concentra escrita.** Enquanto os dados estão no mesmo chunk, todas as inserções vão para um shard. Só depois que o balanceador move o chunk, a carga se divide.
- **A chave composta não resolveu a concentração neste teste.** Ela segue a ordem do `tenantId` primeiro, mas as lojas chegaram em ordem circular, e os chunks ainda eram poucos. Veja a limitação abaixo.

## Limitações

- **Volume pequeno.** Com 60.000 pedidos e chunk de 1 MB, o balanceador criou só 2 chunks. A concentração de escrita nos modos monotônico e composto reflete esse número, não o comportamento de um cluster grande. O resultado de roteamento não depende desse volume e é o mais firme.
- **Um nó por componente.** Não há failover nem réplicas de shard. O lab mede distribuição, não disponibilidade.
- **Dados sintéticos.** As lojas recebem pedidos em ordem circular (loja-0, loja-1, ...). Dados reais chegam em rajadas por loja, o que mudaria a concentração de escrita.
- **Chunk de 1 MB** só serve ao lab, para forçar divisão com pouco dado. Em produção, o padrão é 128 MB.

## Limpeza

```bash
docker compose -f labs/lab-12-sharding-chave/docker-compose.yml down -v
```
