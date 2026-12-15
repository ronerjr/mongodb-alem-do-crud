# Infraestrutura compartilhada dos laboratórios

Um replica set de três nós, com MongoDB **9.0.8** (imagem `mongo:9.0.8`, linha 9.0 que é a LTS atual). A maioria dos laboratórios usa este cluster; o lab 12 tem o seu próprio.

> **Uso local apenas.** O cluster não tem autenticação, TLS nem controle de acesso, e as portas ficam abertas no host. Não reutilize esta configuração em produção nem a exponha em uma rede compartilhada. Para produção, veja o capítulo 10 (segurança) e o capítulo 30 (ambiente gerenciado).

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

## Registro de medições

Cada bloco de resultados diz com qual versão foi medido e quando. Ao registrar uma nova execução, escreva a data da execução, a versão do MongoDB e o hash do commit em que o código foi rodado, como nos READMEs dos labs. Números sem data perdem o sentido com o tempo: o p95 do lab-15 mudou de 30 para 3 ms só com a variação entre execuções.
