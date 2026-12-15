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

Medido com MongoDB 9.0.8. A data da primeira execução não ficou registrada; a segunda execução, em 2026-12-09, está na seção Repetição, no commit `91cd0e9`.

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

### Repetição

Uma segunda execução, com o comando padrão (que recria os 300 mil pedidos), deu:

| Métrica (todas as requisições) | ms |
|-------------------------------|----|
| Média | 2,7 |
| p50 | 1 |
| p95 | 3 |
| p99 | 32 |

| Tipo de loja | Requisições | Média | p95 |
|--------------|-------------|-------|-----|
| Loja pequena | 2.856 | 1,2 ms | 2 ms |
| Loja grande | 144 | 31,5 ms | 33 ms |

Nesta repetição, 144 requisições passaram de três vezes a mediana, todas da loja grande. A loja grande foi 4,8% das requisições, abaixo dos 5% da primeira execução.

**Ponto de atenção:** a fatia da loja grande fica perto de 5% das requisições, que é exatamente o limite do p95. Por isso o p95 de todas as requisições saltou de 30 ms (primeira execução) para 3 ms (repetição): na segunda, o p95 caiu na faixa das lojas pequenas. O p99 e a comparação por tipo de loja são estáveis entre as duas execuções. Para comparar percentis entre execuções, aumente a proporção de requisições na loja grande ou meça por tipo de loja.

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
