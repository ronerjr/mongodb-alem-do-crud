## Capítulo 22 — Sharding vs. arquivamento vs. banco analítico

> Quando o volume cresce, há três respostas diferentes: distribuir os dados em vários fragmentos, tirar do caminho quente o que não é mais consultado em tempo real, ou mover a análise pesada para outro lugar. Cada uma resolve um problema diferente. Confundi-las gera um sharding caro para um relatório que deveria ter sido um job.

> 🧪 **Laboratório relacionado:** [lab-12 — Chave de shard](../labs/lab-12-sharding-chave/README.md)

### O erro comum

Fragmentar o cluster para acelerar um relatório mensal, ou manter relatórios analíticos pesados no cluster transacional e reclamar que a latência do checkout subiu. Sharding com chave ruim, como data crescente, concentra escrita em um fragmento e cria um gargalo permanente.

### Use sharding quando

- O dado quente ou o volume de escrita não cabem mais em um conjunto de réplicas bem dimensionado, mesmo depois de ajustar ciclo de vida e índices.
- Existe uma chave de fragmentação que distribui escrita e leitura, e as consultas críticas incluem essa chave.
- O time consegue operar um cluster fragmentado: balanceamento, backup por fragmento e mudanças de topologia.

### Use arquivamento quando

- Os dados antigos são raros de consultar e precisam existir por motivo legal ou de auditoria.
- A coleção quente ficou grande por causa do histórico, não por causa da carga atual.
- Você consegue mover o dado com um processo verificado (ver capítulo 8).

### Use banco analítico quando

- As consultas varrem grandes volumes para agregar, como relatórios, séries históricas e modelos.
- A análise não precisa de latência de checkout e pode esperar segundos ou minutos.
- O impacto das consultas no cluster transacional já é visível para os usuários.

### Não use quando

- **Sharding:** o problema é índice ruim ou dado antigo sem arquivamento. Fragmentar apenas espalha o problema.
- **Arquivamento:** o dado antigo ainda é consultado com frequência. Você moveria o custo para a aplicação.
- **Banco analítico:** a consulta é simples e rápida no cluster atual. Um segundo sistema tem custo de sincronização e operação.

### Troca de arquitetura

| Sharding | Arquivamento | Banco analítico |
|----------|--------------|-----------------|
| Escala horizontal real | Reduz o caminho quente | Isola a carga analítica |
| Troca de chave de fragmentação cara (reshard, desde a 5.0) | Exige processo de movimentação e verificação | Exige sincronização de dados |
| Operação mais complexa | Operação de job e de consulta histórica | Operação de pipeline e de segundo sistema |
| Consultas sem a chave passam por todos os fragmentos | Consulta histórica pode ser mais lenta | Dado pode estar atrasado |

### Exemplo em código — chave de fragmentação com e sem distribuição

Uma chave baseada apenas em data cria um fragmento quente, porque todas as escritas de hoje caem no mesmo intervalo. Uma chave composta com o tenant tende a espalhar a escrita entre tenants diferentes e mantém as consultas do lojista em um fragmento. Esse efeito depende de haver tenants suficientes e de o balanceador ter fatias para distribuir: no lab 12, com volume pequeno e lojas em ordem circular, a escrita continuou concentrada em um fragmento por boa parte da carga.

```javascript
// Ruim para escrita contínua: todas as inserções de hoje vão para o mesmo intervalo
sh.shardCollection("aurora.pedidosPorData", { criadoEm: 1 })

// Melhor para este padrão: tenant primeiro, depois data
// (cada coleção é fragmentada uma vez; aqui os dois exemplos usam nomes diferentes)
sh.shardCollection("aurora.pedidos", { tenantId: 1, criadoEm: 1 })
```

A chave composta ajuda as consultas do lojista, que incluem `tenantId`. Uma consulta global de todos os pedidos do dia passa por todos os fragmentos, e precisa ser avaliada antes de virar parte do caminho crítico.

### Exemplo em código — relatório fora do caminho transacional

Um relatório mensal de receita por categoria roda contra uma cópia dos dados, em horário de baixa carga, e grava o resultado em uma coleção pequena. O checkout não sente o custo.

```javascript
// mês corrente, como exemplo
const inicioDoMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
const inicioDoProximoMes = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)

db.pedidos.aggregate([
  { $match: { criadoEm: { $gte: inicioDoMes, $lt: inicioDoProximoMes }, status: "entregue" } },
  { $group: { _id: "$categoria", receita: { $sum: "$total" } } },
  { $merge: { into: "relatorioMensal", on: "_id", whenMatched: "replace", whenNotMatched: "insert" } }
], { allowDiskUse: true })
```

Em um cenário com cópia dedicada, como um nó de análise ou um cluster separado, o mesmo pipeline roda sem afetar o tráfego transacional. Quando o volume passa a exigir pipeline com muitos gigabytes, um banco analítico colunar costuma ser mais adequado.

### Armadilhas

- **Chave monotônica.** Chave que cresce com o tempo concentra escrita em um único fragmento.
- **Consulta sem chave de fragmentação.** Ela é enviada a todos os fragmentos, e o custo cresce com o número de fragmentos.
- **Arquivamento sem caminho de consulta.** Dado arquivado que ninguém consegue ler por falta de interface vira custo sem valor.
- **Segundo sistema sem dono.** Um banco analítico atrasado sem monitoramento gera decisões com dado antigo.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time de dados quer um painel de receita por categoria e região, com histórico de três anos. A Aurora primeiro arquiva pedidos com mais de dois anos (capítulo 8) e move o relatório para um nó de análise, com `allowDiskUse`. Só depois, com o volume de escrita de campanhas crescendo, a Aurora considera sharding, com chave `{ tenantId: 1, criadoEm: 1 }`, e registra a decisão em ADR, porque é difícil de reverter.

### Para salvar

**"Sharding distribui o que é quente. Arquivamento tira o que é frio. Banco analítico cuida do que é pesado de ler. Não troque uma pela outra."**
