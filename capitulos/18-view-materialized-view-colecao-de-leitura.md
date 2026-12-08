## Capítulo 18 — View vs. materialized view vs. coleção de leitura

> Quando uma consulta de leitura fica cara, a tentação é reescrever a agregação ou adicionar um índice. Às vezes a resposta certa é mudar quando e onde o cálculo acontece. Views, views materializadas e coleções de leitura são três formas de fazer isso, com garantias de atualidade muito diferentes.

> 🧪 **Laboratório relacionado:** [lab-16 — View e view materializada](../labs/lab-16-views-leitura/README.md)

### O erro comum

Criar uma view sobre uma agregação pesada e esperar que ela seja rápida. Uma view comum não guarda resultado: cada leitura executa o pipeline inteiro. A equipe troca o nome da consulta e mantém o custo.

### Use view quando

- A consulta é simples, a abstração ajuda a expor um formato estável para outros consumidores, e o custo é baixo.
- Você quer esconder campos internos ou aplicar filtro de segurança sobre uma coleção.

### Use view materializada (coleção de leitura atualizada por job) quando

- O resultado é lido com muito mais frequência do que muda.
- Um atraso de minutos ou horas é aceitável.
- A agregação é pesada demais para rodar a cada requisição.

### Use coleção de leitura atualizada por evento quando

- A leitura precisa refletir mudanças em segundos, mas a consulta de origem envolve dados de vários domínios.
- Você consegue escutar as mudanças (change streams, eventos de aplicação) e aplicar a mudança de forma idempotente.

### Não use quando

- **View comum:** a consulta é pesada e a latência importa. Ela não ganha nada com a abstração.
- **View materializada:** o dado precisa estar atualizado no instante da leitura.
- **Coleção de leitura:** o time não tem como garantir idempotência e reprocessamento. Divergência silenciosa é o pior resultado.

### Troca de arquitetura

| View comum | View materializada (job) | Coleção de leitura por evento |
|------------|--------------------------|-------------------------------|
| Sempre atual | Atual até o próximo job | Atual com atraso de segundos |
| Custo a cada leitura | Custo no job | Custo na escrita |
| Sem armazenamento extra | Armazenamento do resultado | Armazenamento e lógica de atualização |
| Sem operação própria | Job para monitorar | Consumidor para monitorar e reprocessar |
| Simples de entender | Fácil de reconstruir | Exige idempotência e reprocessamento |

### Exemplo em código — view materializada com `$merge`

A forma mais simples de view materializada no MongoDB é um job que roda uma agregação e grava o resultado em uma coleção, com `$merge`. Esse padrão também aparece no capítulo 8.

```javascript
db.pedidos.aggregate([
  { $match: { status: { $in: ["pago", "enviado", "entregue"] } } },
  {
    $group: {
      _id: "$tenantId",
      receitaTotal: { $sum: "$total" },
      pedidos: { $sum: 1 }
    }
  },
  { $merge: { into: "painelLojista", on: "_id", whenMatched: "replace", whenNotMatched: "insert" } }
])
```

O painel lê de `painelLojista`, com um índice por `_id`, e não executa a agregação a cada carregamento. A atualidade é a frequência do job.

### Exemplo em código — coleção de leitura por evento

Para atualizar a leitura a cada pedido pago, um consumidor aplica a mudança sobre o documento do lojista. O incremento precisa ser idempotente, então o consumidor registra o identificador do evento já processado.

```javascript
// Versão com marcador gravado antes da aplicação.
// Pré-requisito: db.eventosProcessados tem índice único em _id (já garantido pelo próprio _id).
async function aoPedidoPago(evento) {
  try {
    await db.collection("eventosProcessados").insertOne({ _id: evento.id, em: new Date() })
  } catch (erro) {
    if (erro.code === 11000) return // outra réplica já registrou o evento
    throw erro
  }

  await db.collection("painelLojista").updateOne(
    { _id: evento.tenantId },
    { $inc: { receitaTotal: evento.total, pedidos: 1 } },
    { upsert: true }
  )
}
```

Essa versão evita a dupla contagem entre réplicas, porque só uma consegue inserir o marcador. Ela tem outra falha: se o processo cair depois de gravar o marcador e antes do `$inc`, o evento se perde. A solução completa é gravar o marcador e aplicar o incremento na mesma transação. Esse é o tipo de detalhe que separa um protótipo de um sistema confiável.

### Armadilhas

- **View esperada como cache.** Uma view comum não guarda nada. Se a leitura ficou lenta, a view não resolve.
- **Job sem monitoramento.** Um job que falha silenciosamente deixa o painel desatualizado sem aviso.
- **Reprocessamento sem limite.** Reconstruir a view inteira pode ser mais caro que a leitura que ela substitui.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o painel do lojista faz uma agregação sobre todos os pedidos do mês. A Aurora usa uma view materializada com job de quinze minutos, porque o lojista aceita esse atraso. Para o indicador de pedidos pagos no dia, que alimenta alertas, o time usa uma coleção de leitura atualizada por evento, com índice único para evitar dupla contagem.

### Para salvar

**"Uma view esconde a consulta. Uma view materializada guarda a resposta. Uma coleção de leitura é uma decisão de manter uma resposta correta enquanto o dado muda."**
