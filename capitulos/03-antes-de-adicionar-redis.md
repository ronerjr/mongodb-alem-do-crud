# PARTE 2 — Menos infraestrutura, mais inteligência

## Capítulo 3 — Antes de adicionar Redis, veja se você realmente precisa dele

> Cache é a primeira peça de infraestrutura que quase todo time adiciona, e muitas vezes a última que deveria. Antes de colocar mais um serviço para operar, vale checar se o MongoDB já resolve o problema com uma coleção, um índice de TTL e um pouco de disciplina.

> 🧪 **Laboratório relacionado:** [lab-03 — TTL e cache](../labs/lab-03-ttl-cache/README.md)

### O erro comum

Adicionar Redis assim que a primeira consulta fica lenta, sem medir se o gargalo era cache, índice ou modelagem. O resultado é um segundo sistema de dados com regras próprias de invalidação, monitoramento separado e uma pergunta que ninguém responde: "qual dos dois é a fonte da verdade?".

### Use MongoDB como cache quando ele resolve

- O dado é derivado e pode ser recalculado. Um cache de catálogo, um resumo de painel, uma resposta de API externa.
- A carga é moderada e a latência de alguns milissegundos é aceitável para a leitura.
- O time quer evitar mais uma peça de infraestrutura e já opera MongoDB com confiança.
- A expiração pode ser aproximada. Um dado que sai do cache alguns segundos ou minutos depois do esperado não causa dano.

### Não use MongoDB como cache quando ele não resolve

- Você precisa de expiração precisa, em segundos exatos. O TTL do MongoDB remove documentos em background, sem garantia de horário.
- A carga de leitura é de milhões de operações por segundo, com latência de microssegundos.
- Você precisa de pub/sub, estruturas como listas, conjuntos ordenados ou contadores atômicos por chave.
- O cache precisa sobreviver a falhas de nó sem gerar carga extra no banco de origem. Um cache com miss em massa pode derrubar o banco que ele deveria proteger.

### Troca de arquitetura

| TTL collection no MongoDB | Redis dedicado |
|---------------------------|----------------|
| Sem nova peça de infraestrutura | Mais um sistema para provisionar, monitorar e pagar |
| Latência de milissegundos | Latência de microssegundos |
| Remoção aproximada, em background | Expiração por chave com precisão maior |
| Consistência com o banco de origem é trivial quando é o mesmo banco | Invalidação exige disciplina entre dois sistemas |
| Escala com o cluster MongoDB | Escala com cluster próprio, com outras características |
| Não tem estruturas de dados especializadas | Listas, sets, sorted sets, pub/sub |

A troca real não é de performance. É de quantos sistemas você precisa entender no plantão de madrugada.

### Exemplo em código — cache com TTL collection

A coleção guarda a resposta pronta e um campo `expiraEm`. Um índice de TTL com `expireAfterSeconds: 0` pede ao MongoDB que remova o documento quando a data passar.

```javascript
// Índice de TTL: documentos são removidos depois de expiraEm, em background
db.cacheCatalogo.createIndex(
  { expiraEm: 1 },
  { expireAfterSeconds: 0, name: "ttl_expiraEm" }
)

// Escrita: upsert com validade de 10 minutos
db.cacheCatalogo.updateOne(
  { _id: "produto:123" },
  {
    $set: {
      payload: { nome: "Camiseta preta M", preco: NumberDecimal("69.90") },
      expiraEm: new Date(Date.now() + 10 * 60 * 1000)
    }
  },
  { upsert: true }
)

// Leitura: nunca confie só na existência do documento
db.cacheCatalogo.findOne({
  _id: "produto:123",
  expiraEm: { $gt: new Date() }
})
```

O ponto mais importante está na última consulta. O TTL do MongoDB não remove o documento no instante exato da expiração. A remoção acontece em um processo periódico, por isso a leitura precisa filtrar por `expiraEm` explicitamente. Sem esse filtro, a aplicação pode servir dados vencidos por mais tempo que o esperado.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa uma coleção com TTL para o cache de catálogo. Na Tração, o cache passa a competir com pedidos pelo mesmo cluster, e o time mede a pressão: latência de leitura do catálogo sobe nos picos de campanha. A decisão de migrar para Redis só acontece depois de medir, e só para a parte do catálogo que é realmente quente.

### Armadilhas

- **Leitura sem filtro de validade.** Ler o cache só pelo `_id` devolve dado vencido enquanto o TTL ainda não removeu o documento. O filtro por `expiraEm` no exemplo acima é obrigatório.
- **Expiração em massa.** Se muitas chaves foram gravadas no mesmo instante com a mesma validade, todas expiram juntas, e a origem recebe a carga inteira de uma vez. Espalhe a validade com uma pequena variação aleatória.
- **Cache sem dono.** Sem uma regra clara de invalidação, o cache vira uma segunda fonte da verdade, que é exatamente o problema descrito no erro comum.

### Para salvar

**"Cache é uma decisão de latência e de operação. Antes de criar um segundo sistema de dados, prove que o primeiro não resolve."**
