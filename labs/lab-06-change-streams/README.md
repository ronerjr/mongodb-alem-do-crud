# Lab 06 — Change streams com retomada

**Capítulos relacionados:** 13 (Recursos que desbloqueiam produtos) e 19 (Change streams vs. lógica na aplicação vs. fila).

## Objetivo

Mostrar que um consumidor de change stream, que cai no meio do processamento, consegue retomar do último token salvo sem perder eventos.

## Como executar

```bash
labs/lab-06-change-streams/rodar.sh
```

O roteiro é este:

1. O consumidor sobe primeiro e processa 120 eventos, depois cai (sai do processo).
2. O produtor insere 300 pedidos.
3. O consumidor é iniciado de novo, retoma do token salvo e processa o restante.
4. A conferência compara pedidos inseridos com pedidos processados.

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `459420f` (2026-12-08).

- Execução 1: 120 eventos processados.
- Execução 2: retomou do token e processou 180 eventos.
- Conferência: 300 pedidos inseridos, 300 processados, sem lacunas.

## O que observar

- O token é salvo depois de cada evento processado. Se o consumidor cair antes de salvar, o evento será reentregue, por isso o processamento é idempotente (`updateOne` com `upsert` pela chave do documento).
- Se o consumidor começar **depois** do produtor, eventos anteriores não são vistos. Esse é o motivo de o roteiro iniciar o consumidor primeiro. Uma primeira execução sem token começa do momento atual.
- Se o consumidor ficar parado por mais tempo que a janela do oplog, o token deixa de funcionar e é preciso recarregar o estado inteiro.

## Limitações

- Nó único de consumo, sem paralelismo.
- A janela do oplog neste cluster é pequena; em produção, dimensione-a para a maior parada tolerável.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-06-change-streams/scripts/limpar.js
```
