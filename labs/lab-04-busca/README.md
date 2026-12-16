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

Medido com MongoDB 9.0.8 em 2026-12-16, no commit `bb46121`.

| Consulta | Tempo | Resultados |
|----------|-------|------------|
| `regex /camiseta/i` sem índice | 328 ms | 20.000 |
| `regex /^camiseta/` com índice em `nome` | 161 ms | 20.000 |
| `$text` com `tenantId` (índice composto, `limit(20)` na consulta) | 18 ms | 20 |
| `$text` sem `tenantId` | erro | — |
| `$text` com "camisera" (erro de digitação) | 2 ms | 0 |
| regex `/camisera/i` | 133 ms | 0 |

## O que observar

- Regex sem âncora é varredura. Regex ancorada consegue usar índice, mas só se o índice existir.
- O índice de texto composto exige o campo de igualdade (`tenantId`) na consulta. Sem ele, o servidor recusa a consulta.
- Nenhuma das duas formas tolera erro de digitação. Essa capacidade vem do MongoDB Search (antigo Atlas Search), que não roda em um `mongod` comum.

## Fora do escopo local

Tolerância a erro, autocomplete e facetas dependem do MongoDB Search. Para testar, use um cluster no Atlas com o índice de busca definido, ou a imagem local `mongodb/mongodb-atlas-local`, que oferece o serviço em um container. Este lab não automatiza essa parte; os exemplos do capítulo 4 são testados com a imagem local fora deste lab.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-04-busca/scripts/limpar.js
```
