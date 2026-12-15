# Lab 03 — TTL collection: remoção não é imediata

**Capítulos relacionados:** 3 (Antes de adicionar Redis) e 17 (cache local, TTL e Redis).

## Objetivo

Mostrar dois fatos sobre um cache com TTL no MongoDB:

1. A remoção do documento vencido **não acontece no instante** da expiração.
2. Por isso, a leitura precisa filtrar a validade (`expiraEm > agora`), não confiar na existência do documento.

## Como executar

```bash
labs/_infra/run.sh labs/lab-03-ttl-cache/scripts/ttl.js
```

O script leva até cerca de 2,5 minutos, porque espera o processo de remoção.

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `459420f` (2026-12-08).

- Logo após a inserção: 20 documentos fisicamente presentes, dos quais 10 válidos pela leitura correta.
- Após 25 segundos: 10 documentos físicos, todos válidos.

A documentação do MongoDB indica que o processo roda a cada 60 segundos. Nesta execução, a remoção ocorreu em 25 segundos. Não trate esse número como garantia: o intervalo é aproximado e pode variar conforme a carga.

## O que observar

- Entre o vencimento e a remoção, o documento continua existindo. Uma leitura sem filtro de validade devolveria dado vencido.
- A consulta correta tem o filtro explícito de validade. Ela devolve o mesmo resultado antes e depois da remoção.

## Tradeoff

| TTL no MongoDB | Redis |
|----------------|-------|
| Sem nova peça de infraestrutura | Mais um sistema para operar |
| Remoção aproximada | Expiração por chave, com precisão maior |
| Consistente com o banco de origem | Exige estratégia de invalidação |

Este lab não inclui Redis. A comparação de latência e de operação fica para o capítulo 17.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-03-ttl-cache/scripts/limpar.js
```
