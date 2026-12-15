# Lab 05 — Concorrência: atualização perdida, `$inc`, versão e transação

**Capítulos relacionados:** 9 (Transações e concorrência) e 21 (Consistência forte vs. eventual).

## Objetivo

Mostrar que quatro formas de incrementar um contador têm resultados diferentes quando vários processos escrevem ao mesmo tempo.

## Como executar

```bash
labs/lab-05-concorrencia/rodar.sh lost 4 300      # modo, workers, N
labs/lab-05-concorrencia/rodar.sh inc 4 300
labs/lab-05-concorrencia/rodar.sh versao 4 300
labs/lab-05-concorrencia/rodar.sh tx 4 300
```

O script zera o contador, roda 4 processos em paralelo, cada um somando 300 vezes, e compara o valor final com o esperado (1.200).

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `459420f` (2026-12-08).

| Modo | Valor final | Conflitos de versão | Tempo (ms) |
|------|-------------|---------------------|-----------|
| `lost` (ler, calcular, escrever) | 352 de 1.200 | não se aplica | 946 |
| `inc` (`$inc`) | 1.200 | não se aplica | 758 |
| `versao` (condição por versão + nova tentativa) | 1.200 | 791 | 2.882 |
| `tx` (transação com `withTransaction`) | 1.200 | não se aplica | 3.075 |

## O que observar

- O modo `lost` perde 70% das atualizações. Não há erro: o servidor aceita todas as escritas, mas a aplicação sobrescreve o valor de outro processo.
- `$inc` é a forma mais simples e a mais rápida para um contador. Ela só serve quando a regra é uma soma simples, sem condição.
- Com versão, o conflito vira retentativa na aplicação. O custo aparece em tempo e em código.
- A transação resolve o caso, mas tem o custo de coordenação. Em invariantes entre documentos, ela é a ferramenta certa; para um contador, é mais cara que `$inc`.

## Perguntas para discutir

- Em um estoque com reserva, qual modo você usaria? Por quê?
- O que acontece com o modo `versao` com 20 processos concorrentes?
- Se o `$inc` puder ficar negativo, qual condição você adicionaria, e em qual modo?

## Limpeza

```bash
labs/_infra/run.sh labs/lab-05-concorrencia/scripts/limpar.js
```
