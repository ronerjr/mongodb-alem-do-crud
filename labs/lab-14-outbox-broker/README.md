# Lab 14 — Outbox com broker real (RabbitMQ)

**Capítulos relacionados:** 19 (Change streams vs. lógica na aplicação vs. fila) e 20 (Transação síncrona vs. processamento assíncrono). Estende o lab-11, que usava uma coleção no lugar da fila.

## Objetivo

Repetir o padrão de outbox do lab-11 com um broker de verdade, e provar três coisas: o evento nunca existe sem o pedido, o broker pode entregar a mesma mensagem mais de uma vez, e um consumidor idempotente produz um único efeito por pedido mesmo assim.

## Pré-requisitos

- Cluster de laboratórios no ar (`labs/_infra`).
- Docker. As dependências (`mongodb`, `amqplib`) são instaladas num container Node.js.

## Como executar

```bash
labs/lab-14-outbox-broker/rodar.sh
```

O script roda seis fases em sequência. Cada uma é um processo separado, para que as quedas sejam reais entre uma etapa e outra:

1. `criar`: 500 tentativas de pedido, com transação. Todas as falhas simuladas (10% das tentativas) acontecem depois das escritas, e a transação desfaz as duas.
2. `publicar`: envia os eventos ao RabbitMQ com confirmação do broker. Simula uma queda antes de marcar 1 em cada 23 como publicado.
3. `publicar`: segunda passagem, que reenvia os eventos ainda sem marca.
4. `consumir`: o consumidor processa mensagens até cair depois de processar a 101ª, sem confirmá-la. Por causa do `prefetch` de 10, outras mensagens já tinham sido entregues e processadas sem confirmação; nesta rodada, a fase aplicou 110.
5. `consumir`: novo consumidor recebe o que o broker reentregou.
6. `conferir`: compara pedidos, efeitos, mensagens processadas e fila.

## Resultado medido

Medido com MongoDB 9.0.8 em 2026-12-16, no commit `bb46121`.

MongoDB 9.0.8 (replica set de três nós), RabbitMQ 3.13, fila durável com mensagens persistentes e confirmação do publicador.

| Fase | Resultado |
|------|-----------|
| `criar` | 500 tentativas, 50 falhas, 450 pedidos, 450 eventos |
| `publicar` (1ª) | 450 enviados, 20 sem marca, fila com 450 mensagens |
| `publicar` (2ª) | 20 reenviados, fila com 470 mensagens |
| `consumir` (queda) | 110 entregas, 110 aplicadas, 0 ignoradas |
| `consumir` (retomada) | 369 entregas, 340 aplicadas, 29 ignoradas como duplicadas (10 reentregas) |
| `conferir` | 450 pedidos, 450 eventos marcados, 450 processados, 450 efeitos, fila vazia |

Resultado final: **CONSISTENTE**. Há um efeito por pedido e nenhuma mensagem pendente.

## O que observar

- **O broker entrega mais de uma vez.** A fila recebeu 470 mensagens para 450 eventos, porque a segunda passagem reenviou 20 eventos que não tinham sido marcados. A entrega duplicada veio de uma queda do publicador, não de erro de lógica.
- **Queda do consumidor também gera reentrega.** A mensagem 101 foi processada e não confirmada. Como o consumidor tem `prefetch` de 10, as mensagens que já estavam em voo também foram processadas sem confirmação: nesta rodada, a primeira fase aplicou 110 mensagens. O broker devolveu as não confirmadas à fila, e o consumidor novo ignorou as que já tinham efeito, pelo índice único em `processados.eventoId`.
- **Sem a idempotência, o efeito seria duplicado.** A conferência só fecha porque `efeitos` tem índice único em `pedidoId` e o consumidor registra o evento antes de aplicar. Remova o índice e rode de novo para ver a diferença.
- **A fila não substitui o outbox.** O publicador que cai entre enviar e marcar precisa de nova tentativa. Quem garante que o evento existe é a transação que grava pedido e outbox juntos.

## Limitações

- **Um broker, um nó.** Não há cluster do RabbitMQ, nem partição de rede, nem perda de disco.
- **Quedas simuladas.** As quedas são saídas de processo e fechamento de conexão, não falhas de rede no meio do envio.
- **Ordem não é testada.** O lab não verifica a ordem das mensagens por pedido. Em produção, isso depende de chave de partição, e o broker precisa suportá-la.
- **Consumidor único.** Não há paralelismo entre consumidores nem balanceamento.

## Limpeza

```bash
docker compose -f labs/lab-14-outbox-broker/docker-compose.yml down -v
```
