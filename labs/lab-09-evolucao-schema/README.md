# Lab 09 — Evolução de schema: expandir, migrar, verificar

**Capítulos relacionados:** 28 (Evolução de schema sem downtime) e 27 (Custo de reversibilidade).

## Objetivo

Migrar um campo de número (`preco`) para `Decimal128` (`precoDecimal`) em lotes, de forma retomável e idempotente, enquanto a leitura aceita os dois formatos.

## Como executar

```bash
FASE=seed labs/_infra/run.sh labs/lab-09-evolucao-schema/scripts/migrar.js
FASE=migrar LOTE=3000 labs/_infra/run.sh labs/lab-09-evolucao-schema/scripts/migrar.js
FASE=verificar labs/_infra/run.sh labs/lab-09-evolucao-schema/scripts/migrar.js
FASE=migrar labs/_infra/run.sh labs/lab-09-evolucao-schema/scripts/migrar.js
```

A última linha roda a migração de novo: ela deve encontrar zero documentos pendentes.

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `459420f` (2026-12-08).

- Seed: 20.000 produtos no formato antigo.
- Migração: 20.000 documentos em 7 lotes de 3.000.
- Verificação: total 20.000, migrados 20.000, `COMPLETO`.
- Segunda execução da migração: 0 documentos.

## O que observar

- A leitura `lerPreco` aceita os dois formatos. Enquanto a migração roda, nenhum leitor quebra.
- O filtro `precoDecimal: { $exists: false }` faz a migração retomar de onde parou. Rodar de novo não duplica nem sobrescreve.
- O campo antigo `preco` só deve sair depois de um deploy que lê apenas `precoDecimal`. O script imprime o comando, mas não o executa.

## Tradeoff

| Migração em uma etapa | Expandir e contrair |
|-----------------------|---------------------|
| Mais simples | Mais fases e código temporário |
| Janela de erro | Sem janela de erro |
| Difícil de reverter | Cada fase pode ser revertida |

## Limpeza

```bash
labs/_infra/run.sh labs/lab-09-evolucao-schema/scripts/limpar.js
```
