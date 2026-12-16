# Lab 02 — Embed vs. reference

**Capítulos relacionados:** 2 (modelo de documento) e 16 (matriz de decisão).

## Objetivo

Comparar, com números, as duas formas de modelar um pedido com itens: itens embutidos (embed) e itens em coleção própria (reference). Ver também o que acontece quando um array cresce sem limite.

## Como executar

```bash
labs/_infra/run.sh labs/lab-02-embed-vs-reference/scripts/medir.js
```

O script cria 50 mil pedidos em cada modelo, mede a leitura e faz duas demonstrações: crescimento de um array e limite de tamanho de documento.

## Resultado medido

Medido com MongoDB 9.0.8 em 2026-12-16, no commit `bb46121`.

| Medição | Resultado |
|---------|-----------|
| Ler um pedido com 8 itens, embed (1 consulta) | 1,01 ms |
| Ler um pedido com 8 itens, reference (2 consultas) | 1,43 ms |
| Histórico embutido: 1.000 eventos | documento de 49.958 bytes |
| Histórico embutido: 5.000 eventos | documento de 253.958 bytes |
| Mesmos 5.000 eventos na referência | cerca de 76 bytes por evento, em documentos separados |
| Documento de 17 MiB | recusado pelo driver antes do envio |

## O que observar

- A leitura embutida é mais rápida porque evita uma consulta a mais. A diferença é pequena com um índice bem escolhido; o ganho cresce quando a leitura do filho é a mais cara.
- O documento embutido cresce a cada evento e cada atualização reescreve mais dados. Na referência, cada evento é um documento pequeno e a escrita tem custo constante.
- O documento de 17 MiB não chega ao servidor: o cliente falha antes do envio, com um `RangeError` de Node.js, e não com uma resposta do servidor. A regra do servidor é a mesma de 16 MiB, mas este lab não a testa diretamente.

## Perguntas para discutir

- Qual é o teto de itens por pedido no seu produto? Esse teto é conhecido?
- Se os eventos do pedido forem lidos sempre junto com o pedido, a referência ainda compensa?
- Qual seria o custo de migrar os eventos de embed para reference depois de 1 milhão de pedidos?

## Limitações

- Os tamanhos de documento e o tempo de leitura dependem do hardware. Compare as duas formas entre si.
- O lab não mede concorrência; veja o lab-05.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-02-embed-vs-reference/scripts/limpar.js
```
