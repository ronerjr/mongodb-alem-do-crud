# Lab 13 — Cache local, TTL no MongoDB e Redis

**Capítulo relacionado:** 17 (Cache local vs. TTL collection vs. Redis). Usa também os conceitos do lab-03.

## Objetivo

Medir as três opções de cache do capítulo 17 para a mesma leitura (um produto), e separar o que é latência do que é throughput e o que é precisão de expiração.

## Pré-requisitos

- Cluster de laboratórios no ar: `docker compose -f labs/_infra/docker-compose.yml up -d` e `init-rs.js` (veja [labs/_infra](../_infra/README.md)).
- Docker. Não é preciso instalar Node.js nem Redis no host.

## Como executar

```bash
labs/lab-13-cache-redis/rodar.sh
```

O script sobe o Redis, instala as dependências num container Node.js e roda o benchmark. Leva cerca de um minuto.

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `bd117b9` (2026-12-08).

MongoDB 9.0.8 (replica set de três nós), Redis 7, Node.js 22, um processo cliente. Catálogo de 1.000 produtos.

**Latência sequencial, 3.000 leituras por cenário (ms):**

| Cenário | p50 | p95 | p99 |
|---------|-----|-----|-----|
| MongoDB sem cache (catálogo) | 0,244 | 0,406 | 0,699 |
| Cache TTL no MongoDB | 0,235 | 0,388 | 0,583 |
| Redis | 0,082 | 0,143 | 0,259 |
| Cache local (Map) | 0,000 | 0,001 | 0,001 |

**Throughput com 50 clientes em paralelo, 200 leituras cada:**

| Cenário | Leituras/s |
|---------|-----------|
| MongoDB sem cache (catálogo) | 3.540 |
| Redis | 85.470 |

**Precisão da expiração no Redis:** uma chave com `PX 1000` sumiu após 1.009 ms.

## O que observar

- **Cache TTL no MongoDB não ganhou do catálogo.** As duas leituras são buscas por `_id` em uma coleção pequena e quente, então o cache não economiza trabalho. O cache TTL só compensa quando a origem é cara, como uma agregação ou uma chamada externa. Este lab não mede esse caso.
- **Redis é mais rápido em latência e em throughput.** A diferença está no caminho da leitura e no custo por operação do servidor. O ganho é real, mas tem um custo operacional: outro sistema para manter, monitorar e invalidar.
- **Cache local é o mais rápido e o menos compartilhado.** Cada processo tem a sua cópia, e a invalidação entre instâncias não existe neste modelo. Por isso serve para dados que mudam pouco.
- **Expiração no Redis é precisa; no MongoDB, não.** O Redis removeu a chave no segundo indicado. O TTL do MongoDB depende do processo de remoção em background, e o lab-03 mediu esse atraso.

## Limitações

- **Um processo cliente.** O throughput mede também o custo do cliente Node.js, que é um processo só. Use o número para comparar os cenários entre si, não como capacidade absoluta.
- **Mesma máquina.** Redis, MongoDB e cliente dividem CPU e memória. Em rede real, a latência de rede entra em todas as leituras.
- **Origem barata.** A leitura do catálogo é uma busca indexada. Um caso mais honesto para o TTL no MongoDB seria uma agregação cara, que não está medida aqui.
- **Sem invalidação.** O lab não mede a consistência entre uma escrita e o cache. Esse é o principal custo de cache, e fica para o capítulo 17 (seção de invalidação por versão).

## Limpeza

```bash
docker compose -f labs/lab-13-cache-redis/docker-compose.yml down -v
```
