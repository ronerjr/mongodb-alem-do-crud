## Capítulo 12 — Operação contínua: cache, conexões e profiler

> Muitas quedas de performance não vêm de uma consulta ruim. Vêm de conexões demais, de um cache de memória que não cabe mais no servidor ou de um replica secundário atrasado que ninguém estava olhando. Operar bem é acompanhar esses sinais antes que virem incidente.

> 🧪 **Laboratório relacionado:** [lab-07 — Consistência](../labs/lab-07-consistencia/README.md)

### O erro comum

Dimensionar o cluster uma vez e nunca mais olhar para as métricas. Ou olhar só a latência média, que esconde os picos, e só descobrir o problema quando a aplicação começa a receber erros de timeout. Também é comum configurar um pool de conexões gigante em cada instância, achando que mais conexões significam mais capacidade.

### Use estes sinais quando for operar em produção

- **Conexões:** número de conexões ativas em relação ao limite, e a taxa de criação e descarte. Picos de conexões novas indicam pool mal configurado ou reinícios em cascata.
- **Cache do WiredTiger:** quanto do working set cabe em memória. Quando o cache não cabe, leituras viram I/O de disco e a latência sobe de forma abrupta.
- **Replicação:** atraso dos secundários em relação ao primário. Um secundário atrasado pode servir dado antigo quando a leitura é feita nele.
- **Operações lentas:** consultas acima de um limite, registradas pelo profiler ou pelo monitoramento gerenciado (ver Capítulo 7).
- **Fila e bloqueio:** operações esperando recurso, que aparecem em `currentOp` antes de virar erro.

### Não use quando

- Você mede apenas CPU. CPU baixa com latência alta costuma ser I/O ou espera por conexão.
- Você aumenta o pool da aplicação para resolver timeout. Isso empurra o gargalo para o banco.
- O monitoramento não tem dono. Alerta sem plantão é ruído.

### Troca de arquitetura

| Pool de conexões grande | Pool de conexões pequeno e medido |
|-------------------------|-----------------------------------|
| Absorve picos de tráfego por instante | Limita a pressão sobre o banco |
| Pode esgotar o limite de conexões do servidor | Pode gerar fila na aplicação se mal dimensionado |
| Mais memória por conexão, no servidor e no cliente | Menos recursos, mas exige medir o tempo de espera |
| Esconde problemas de lentidão por um tempo | Expõe lentidão mais cedo |

Número de conexões não é capacidade. A capacidade é o que o banco consegue atender com a latência que o produto aceita.

### Exemplo em código — pool de conexões no driver

Os drivers mantêm um pool por processo. O limite máximo precisa caber no total de conexões do cluster, somado a todas as instâncias da aplicação.

```javascript
// Node.js (driver oficial)
const { MongoClient } = require("mongodb")
const cliente = new MongoClient(uri, {
  maxPoolSize: 20,          // máximo por instância
  minPoolSize: 2,           // mantém algumas conexões quentes
  maxIdleTimeMS: 60000,     // libera conexões ociosas
  waitQueueTimeoutMS: 2000, // falha rápido se não houver conexão disponível
  serverSelectionTimeoutMS: 5000
})
```

Atenção aos padrões: no driver Node.js, `maxPoolSize` vem em 100 se você não definir, e `waitQueueTimeoutMS` vem em 0, ou seja, sem limite de espera. Sem definir esses valores, uma aplicação pode abrir conexões demais e deixar requisições esperando indefinidamente. Se você tem 30 instâncias com `maxPoolSize: 20`, o cluster pode receber até 600 conexões de aplicação. Confira esse total contra o limite do servidor antes de subir a réplica.

### Exemplo em código — operações em andamento

`currentOp` mostra o que o servidor está executando agora. Filtrar por operações que duram mais de alguns segundos ajuda a achar o culpado de uma lentidão em curso.

```javascript
db.currentOp({
  active: true,
  secs_running: { $gt: 5 }
})
```

Para interromper uma operação específica, use `db.killOp(opid)`, com cuidado: uma escrita interrompida no meio pode deixar o fluxo da aplicação em estado inconsistente. Prefira definir `maxTimeMS` nas consultas da aplicação, para que o próprio driver interrompa o que passar do limite.

```javascript
db.pedidos.find({ tenantId: "loja-42" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .maxTimeMS(2000) // falha em 2 segundos em vez de segurar recurso
```

### Exemplo em código — atraso de replicação

Em um replica set, o secundário precisa acompanhar o primário. O atraso aparece no status de replicação e precisa ser monitorado.

```javascript
// Atraso de cada secundário em relação ao primário
rs.printSecondaryReplicationInfo()

// Estado geral dos membros
rs.status().members.map(m => ({ nome: m.name, estado: m.stateStr, ultimaOperacao: m.optimeDate }))
```

Leituras com preferência por secundário podem retornar dados atrasados. Se o produto não aceita isso, mantenha a `readPreference` no primário, que é o padrão. O `readConcern` controla outra coisa, a garantia da leitura, e é tratado no Capítulo 21.

### Cache do WiredTiger

O WiredTiger, motor de armazenamento padrão, mantém em memória as páginas mais usadas. Por padrão, o cache é o maior valor entre 50% da RAM menos 1 GB e 256 MB. Ajustar esse valor sem medir costuma piorar a situação, porque tira memória do sistema operacional e de outros processos. A regra prática é observar a taxa de leitura de disco e a ocupação do cache antes de qualquer mudança.

### Armadilhas

- **Limite de conexões esquecido.** Cada instância da aplicação multiplica o pool. Um deploy com o dobro de instâncias pode derrubar o cluster sem nenhuma mudança de código.
- **Retentativa agressiva.** Se a aplicação retenta cada erro imediatamente, um pico de latência vira uma tempestade de requisições. Use backoff exponencial com limite.
- **Profiler em nível alto em produção.** O registro custa escrita e espaço. Mantenha o nível conservador e aumente só por janelas curtas.
- **Secundário ignorado.** Um secundário atrasado não aparece como erro, até o dia em que o failover acontece e ele assume com dado antigo.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora tem 40 instâncias de aplicação com pool de 50 conexões cada. Durante uma campanha, o cluster atinge o limite de conexões, e novas requisições falham com erro de seleção de servidor. O time reduz o pool para 20, ativa `waitQueueTimeoutMS` para falhar rápido, adiciona alerta de conexões acima de 70% do limite e revisa o número de instâncias antes de cada campanha.

### Para salvar

**"Operar é olhar para os sinais que antecedem o incidente: conexões, cache, replicação e operações lentas. Não espere o erro para começar a medir."**
