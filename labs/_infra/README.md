# Infraestrutura compartilhada dos laboratórios

Um replica set de três nós, com MongoDB **9.0.8** (imagem `mongo:9.0.8`, linha 9.0 que é a LTS atual). Todos os laboratórios usam este cluster.

## Por que replica set e não um nó só

Transações, change streams, `readConcern` e troca de primário dependem de replica set. Um servidor isolado não reproduz esses comportamentos.

## Como subir

```bash
docker compose -f labs/_infra/docker-compose.yml up -d
MONGO_URI="mongodb://mongo1:27017/?directConnection=true" labs/_infra/run.sh labs/_infra/scripts/init-rs.js
```

Os nós ficam nas portas 27017, 27018 e 27019 do host. Os scripts devem ser executados pelo `run.sh`, que roda o `mongosh` dentro da rede do cluster. Assim, os nomes `mongo1`, `mongo2` e `mongo3` resolvem corretamente.

## Como executar um script

```bash
labs/_infra/run.sh labs/<lab>/scripts/<script>.js
```

O `run.sh` monta a pasta do script dentro do container e passa as variáveis de ambiente `MODO`, `N`, `RODADA`, `SEED`, `LIMITE`, `TEMPO_S`, `FASE`, `LOTE` e `N_BANCOS`, quando estiverem definidas.

## Recursos

O cluster usa cache de 0,5 GB por nó (`--wiredTigerCacheSizeGB 0.5`) para caber em máquinas de desenvolvimento. Isso torna os efeitos de memória mais visíveis do que em produção.

## Limpeza

```bash
docker compose -f labs/_infra/docker-compose.yml down -v
```

Os dados vivem dentro dos containers, então `down` já apaga tudo. Como alternativa, rode `down` e `up` para ter um cluster zerado.

## Observação de desempenho

Criar e remover muitos bancos é caro. Em um teste, 279 bancos de tenant deixaram o cluster sem resposta por vários minutos; reiniciar o cluster foi mais rápido que removê-los um a um. O lab-10 usa 40 bancos de exemplo por esse motivo.
