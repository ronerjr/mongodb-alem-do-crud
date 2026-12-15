# Lab 04 — Busca: regex, índice de texto e tolerância a erro

**Capítulos relacionados:** 4 (Busca inteligente sem Elasticsearch) e 23 (Atlas Search vs. Elasticsearch).

## Objetivo

Comparar as formas de busca que cabem no MongoDB sem serviço adicional, e entender o que elas não fazem.

## Como executar

```bash
labs/_infra/run.sh labs/lab-04-busca/scripts/busca.js
```

O script cria 200 mil produtos em 100 lojas.

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `8be3b25` (2026-12-08).

| Consulta | Tempo | Resultados |
|----------|-------|------------|
| `regex /camiseta/i` sem índice | 178 ms | 20.000 |
| `regex /^camiseta/` com índice em `nome` | 93 ms | 20.000 |
| `$text` com `tenantId` (índice composto, `limit(20)` na consulta) | 22 ms | 20 |
| `$text` sem `tenantId` | erro | — |
| `$text` com "camisera" (erro de digitação) | 1 ms | 0 |
| regex `/camisera/i` | 130 ms | 0 |

## O que observar

- Regex sem âncora é varredura. Regex ancorada consegue usar índice, mas só se o índice existir.
- O índice de texto composto exige o campo de igualdade (`tenantId`) na consulta. Sem ele, o servidor recusa a consulta.
- Nenhuma das duas formas tolera erro de digitação. Essa capacidade vem do Atlas Search, que não roda em um `mongod` local.

## Fora do escopo local

Tolerância a erro, autocomplete e facetas dependem do Atlas Search. Para testar, crie um cluster no Atlas com o índice de busca definido. Este lab não automatiza essa parte.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-04-busca/scripts/limpar.js
```
