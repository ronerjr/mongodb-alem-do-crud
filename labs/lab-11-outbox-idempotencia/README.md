# Lab 11 — Outbox e idempotência

**Capítulos relacionados:** 19 (Change streams vs. lógica na aplicação vs. fila) e 20 (Transação síncrona vs. processamento assíncrono).

## Objetivo

Garantir que o evento de um pedido nunca existe sem o pedido, e que uma mensagem reentregue não produz efeito duplicado.

## Como executar

As quatro fases rodam em ordem:

```bash
FASE=criar N=500 labs/_infra/run.sh labs/lab-11-outbox-idempotencia/scripts/outbox.js
FASE=publicar labs/_infra/run.sh labs/lab-11-outbox-idempotencia/scripts/outbox.js
FASE=consumir labs/_infra/run.sh labs/lab-11-outbox-idempotencia/scripts/outbox.js
FASE=conferir labs/_infra/run.sh labs/lab-11-outbox-idempotencia/scripts/outbox.js
```

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `bd117b9` (2026-12-08).

- Criação: 500 tentativas, 50 falhas simuladas depois das escritas. Resultado: 450 pedidos e 450 eventos. As falhas desfizeram pedido e evento juntos.
- Publicação: 450 eventos enviados à fila, com 20 reentregas (470 mensagens).
- Consumo: 450 efeitos aplicados e 20 repetições ignoradas.
- Conferência: 450 pedidos, 450 efeitos, nenhum efeito duplicado.

## O que observar

- A transação do pedido inclui a gravação do evento. Quando a transação falha, nenhum dos dois fica no banco.
- O publicador pode reenviar mensagens. O consumidor se protege com um índice único em `processados.eventoId`: a segunda tentativa falha com chave duplicada e é ignorada.
- Sem o índice único, cada reentrega geraria um novo efeito. O teste de conferência mostra o resultado correto apenas porque o índice está presente.

## Limitações

- As mensagens da fila são uma coleção, não um broker real. O padrão é o mesmo, mas a entrega e a retentativa de um broker têm regras próprias. O lab-14 repete o padrão com RabbitMQ.
- A falha simulada ocorre dentro do processo. Uma queda do processo no meio da publicação não foi testada.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-11-outbox-idempotencia/scripts/limpar.js
```
