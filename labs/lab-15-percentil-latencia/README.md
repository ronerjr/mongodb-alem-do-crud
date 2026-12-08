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

## Resultado medido nesta execução

MongoDB 9.0.8 (replica set de três nós), 3.000 requisições.

| Métrica (todas as requisições) | ms |
|-------------------------------|----|
| Média | 3,2 |
| p50 | 2 |
| p95 | 30 |
| p99 | 35 |

| Tipo de loja | Requisições | Média | p95 |
|--------------|-------------|-------|-----|
| Loja pequena | 2.849 | 1,6 ms | 3 ms |
| Loja grande | 151 | 33,7 ms | 41 ms |

Das 3.000 requisições, 151 passaram de três vezes a mediana, e todas eram da loja grande.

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
