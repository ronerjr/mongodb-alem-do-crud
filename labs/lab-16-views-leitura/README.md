# Lab 16 — View, view materializada e coleção de leitura

**Capítulo relacionado:** 18 (View vs. materialized view vs. coleção de leitura).

## Objetivo

Servir o mesmo painel de receita por loja de três formas e comparar três coisas: latência de leitura, custo que a escrita paga para manter o resultado, e defasagem entre o pedido e o número mostrado.

## Como executar

```bash
labs/_infra/run.sh labs/lab-16-views-leitura/scripts/views.js
```

O script cria 100 mil pedidos em 50 lojas, monta as três formas e mede. Leva cerca de um minuto.

## Resultado medido

Medido com MongoDB 9.0.8. A data da primeira execução não ficou registrada; a segunda execução, em 2026-12-09, está na seção Repetição, no commit `91cd0e9`.

MongoDB 9.0.8 (replica set de três nós), 100.000 pedidos, 50 lojas.

**Leitura do painel de uma loja, 300 leituras (ms):**

| Forma | p50 | p95 |
|-------|-----|-----|
| View comum | 3,34 | 6,84 |
| View materializada | 0,41 | 0,59 |
| Coleção por evento | 0,33 | 0,46 |

O job da view materializada levou 52 ms para processar 100 mil pedidos.

**Custo de escrita, 2.000 pedidos com `insertOne`:**

| Operação | Tempo |
|----------|-------|
| Só o pedido | 2.245 ms |
| Pedido mais atualização do painel por evento | 4.297 ms |

**Defasagem logo após 500 pedidos novos para uma loja:**

| Fonte | Pedidos contados |
|-------|------------------|
| Contagem real | 2.080 |
| Coleção por evento | 2.040 |
| View materializada, antes do job | 1.500 |
| View materializada, depois do job | 2.080 |

### Repetição

Uma segunda execução, com o mesmo comando, manteve a ordem entre as formas:

| Forma | p50 | p95 |
|-------|-----|-----|
| View comum | 2,25 | 3,28 |
| View materializada | 0,40 | 0,51 |
| Coleção por evento | 0,30 | 0,39 |

Job da view materializada: 52 ms. Escrita com `insertOne`: 2.012 ms sem evento e 3.928 ms com atualização do painel. A defasagem se repetiu igual: 2.080 reais, 2.040 na coleção por evento, 1.500 na view materializada antes do job e 2.080 depois. Os valores absolutos de latência variaram entre execuções, mas a ordem entre as formas e a defasagem não mudaram.

A diferença de 40 na coleção por evento vem dos 40 pedidos da mesma loja que o teste de custo gravou sem passar pelo caminho do evento. É exatamente o risco dessa forma: uma escrita que esquece de atualizar o painel deixa a leitura errada, sem erro visível.

## O que observar

- **View comum lê como uma agregação.** Cada leitura percorre os pedidos. Ela não guarda nada, então não acelera a leitura.
- **View materializada lê como um documento.** Mas o resultado só muda quando o job roda. Entre execuções, o painel mostra o último número gravado.
- **Coleção por evento lê como documento e sempre acompanha a escrita.** A escrita paga uma atualização extra por pedido, e o consumidor precisa ser idempotente (ver lab-11 e lab-14).
- **A defasagem é a diferença entre as formas.** Os 500 pedidos novos aparecem na coleção por evento e não no painel materializado até o job rodar.

## Limitações

- **Uma máquina, um processo.** As latências são de leitura sequencial, sem concorrência.
- **Sem falha no meio.** O lab não simula queda do job nem do consumidor. Essas falhas são o que torna a coleção por evento mais difícil de manter, e ficam nos labs 11 e 14.
- **Pipeline simples.** Uma agregação mais cara daria uma diferença de latência maior entre a view comum e a materializada.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-16-views-leitura/scripts/limpar.js
```
