# Lab 15 — Média esconde a cauda: percentil de latência

**Capítulo relacionado:** 29 (De sinal qualitativo a métrica).

## Objetivo

Mostrar com um painel real que a média de latência parece aceitável enquanto uma parte das requisições é lenta, e que o percentil revela essa parte. Também mostrar como calcular o percentil no próprio MongoDB com `$percentile`.

## Como executar

```bash
labs/_infra/run.sh labs/lab-15-percentil-latencia/scripts/percentil.js
```

O script cria 300 mil pedidos: metade de uma loja grande e o resto em 149 lojas pequenas. Depois faz 3.000 consultas de painel, 95% em lojas pequenas e 5% na loja grande, e grava cada duração na coleção `metricas`.

Para repetir a medição sem recriar os dados, use `SEED=nao`.

## Resultado medido

Medido com MongoDB 9.0.8 em 2026-12-15, no commit `cb8f361`. Três mil requisições, com o mesmo comando.

| Métrica (todas as requisições) | ms |
|-------------------------------|----|
| Média | 4,1 |
| p50 | 2 |
| p95 | 37 |
| p99 | 42 |

| Tipo de loja | Requisições | Média | p95 |
|--------------|-------------|-------|-----|
| Loja pequena | 2.839 | 2,1 ms | 3 ms |
| Loja grande | 161 | 39,8 ms | 44 ms |

Das 3.000 requisições, 161 passaram de três vezes a mediana, e todas eram da loja grande.

### Variação entre execuções

Em três execuções com o mesmo comando, o p95 de todas as requisições ficou em 30, 3 e 37 ms. A loja grande responde por cerca de 5% das requisições, exatamente o limite do p95. Quando ela fica um pouco acima de 5%, o p95 cai na faixa da loja grande; quando fica abaixo, cai na faixa das lojas pequenas. Por isso o p95 de todas as requisições é instável neste cenário. O p99 ficou entre 32 e 42 ms, e a comparação por tipo de loja se mantém. Para comparar execuções, leia o p95 por tipo de loja ou aumente a fatia da loja grande.
## O que observar

- **A média fica perto da experiência típica.** Ela é dominada pelas lojas pequenas, que são maioria. A loja grande aparece pouco, mas pesa no p99.
- **O p95 e o p99 mostram a cauda.** Um lojista grande com painel lento aparece aí, e não na média.
- **Separar por tipo de loja explica a cauda.** A lentidão vem do volume da loja, não de um erro aleatório. Isso leva a uma decisão concreta (índice ou agregação pré-calculada), e não a uma mudança no banco inteiro.
- **`$percentile` funciona no próprio banco** a partir da versão 7.0, sobre a coleção de métricas. Em produção, o sistema de observabilidade costuma fazer o mesmo cálculo.

## Limitações

- **Um processo, uma máquina.** A latência inclui o cliente e a fila de conexões, e as medições variam entre execuções.
- **Métrica gravada por requisição.** Em volume alto, isso tem custo de escrita. O capítulo 29 sugere agregar por janela.
- **Percentil aproximado.** Com `method: "approximate"`, o valor é uma estimativa. Para uma decisão de SLO, compare com o cálculo exato sobre os dados brutos.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-15-percentil-latencia/scripts/limpar.js
```
