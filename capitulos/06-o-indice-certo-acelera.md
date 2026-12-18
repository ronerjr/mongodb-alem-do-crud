# PARTE 3 — Performance que não nasce de achismo

## Capítulo 6 — O índice certo acelera; o errado cobra juros

> Índice é a ferramenta de performance mais barata que existe, e também a mais mal usada. Cada índice acelera uma leitura e cobra em todas as escritas, em memória e em armazenamento. Índice bom é o que serve a uma consulta real e relevante. Índice criado "por precaução" é custo sem dono.

> 🧪 **Laboratório relacionado:** [lab-01 — Índices e `explain`](../labs/lab-01-indices-e-explain/README.md)

### O erro comum

Criar um índice para cada campo que aparece em um `find`, sem olhar a ordem dos campos, a seletividade ou a consulta que realmente roda em produção. O resultado é uma coleção com seis índices sobrepostos, em que a escrita fica lenta, a memória do cluster não comporta o working set e, ainda assim, a consulta principal percorre milhares de entradas de índice para devolver vinte documentos, porque a ordem dos campos não acompanha a consulta.

O erro inverso também existe: nunca criar índice, esperar que o hardware resolva e descobrir que a latência cresce linearmente com o volume.

### Use índice quando

- Uma consulta roda com frequência e filtra por campos específicos. Esse é o caso que justifica índice.
- A consulta ordena resultados e você precisa de paginação estável com `limit`. Um índice que segue a ordenação evita o `SORT` em memória.
- O filtro é seletivo: poucos documentos satisfazem a condição. Índice em campo com dois ou três valores possíveis, como `status` sozinho, quase nunca ajuda.
- A consulta pode ser respondida só pelo índice. Nesse caso, o índice cobre a consulta e o MongoDB nem precisa buscar o documento.

### Não use quando

- A coleção é pequena e a consulta é rara. Varredura completa de alguns milhares de documentos é barata, e o índice custa escrita em todo lugar.
- O campo tem baixa cardinalidade e a consulta não combina com outro campo seletivo.
- Você ainda não sabe quais consultas existem. Índice sem padrão de acesso é palpite, e o próximo produto vai quebrar o palpite.
- O índice só serve para uma consulta de relatório que roda uma vez por mês. Nesse caso, uma consulta analítica em outra carga costuma ser melhor (ver Capítulo 5).

### Regras que resolvem a maioria dos casos

**ESR — Equality, Sort, Range.** Ao montar um índice composto para uma consulta, coloque primeiro os campos de igualdade, depois os de ordenação, e por último os de intervalo. Essa ordem permite que o índice filtre, ordene e percorra o intervalo sem trabalho extra.

**Prefixo.** Um índice `{ a: 1, b: 1, c: 1 }` atende consultas por `a`, por `a` e `b`, e por `a`, `b` e `c`. Não atende bem consultas só por `b` ou só por `c`. A ordem dos campos é a decisão, não um detalhe.

**Sentido da ordenação.** Em índices compostos, o sentido de cada campo importa quando a consulta ordena por mais de um campo com sentidos diferentes. Para ordenação simples, o MongoDB percorre o índice nos dois sentidos.

### Troca de arquitetura

| Mais índices | Menos índices |
|--------------|---------------|
| Leituras rápidas nos padrões cobertos | Escritas mais rápidas e menos memória ocupada |
| Consultas que não cabem no índice continuam lentas | Consultas que precisariam de índice viram varredura |
| Cada índice aumenta o tempo de inserção e atualização | Mais CPU e I/O na leitura dos casos não atendidos |
| Ocupa RAM, e pode expulsar o working set útil | Working set cabe melhor na memória |
| Manutenção exige revisão periódica | Manutenção é mais simples, mas o risco de lentidão é silencioso |

O custo de um índice não está só no disco. Ele entra no caminho crítico de toda escrita, e ocupa memória que poderia guardar os dados quentes.

### Exemplo em código — índice que segue a regra ESR

Uma consulta de pedidos pagos de uma loja, ordenados do mais recente para o mais antigo, filtra por igualdade em `tenantId` e `status`, ordena por `criadoEm` e pagina com `limit`. O índice segue a ordem ESR.

```javascript
// Consulta alvo
db.pedidos.find({ tenantId: "loja-42", status: "pago" })
  .sort({ criadoEm: -1 })
  .limit(20)

// Índice: igualdades primeiro, ordenação depois
db.pedidos.createIndex(
  { tenantId: 1, status: 1, criadoEm: -1 },
  { name: "tenant_status_criado" }
)

// Verificação: o plano deve mostrar IXSCAN, sem SORT em memória
db.pedidos.find({ tenantId: "loja-42", status: "pago" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .explain("executionStats")
```

Na saída do `explain`, o que importa é a proporção entre `totalDocsExamined` e `nReturned`. Com o índice correto, os documentos examinados ficam próximos dos 20 devolvidos. Se ficam na casa de milhares, o índice não está atendendo a consulta do jeito que você imagina.

### Exemplo em código — o índice errado que parece certo

Este é o caso típico: a consulta ainda é indexada, mas a ordem dos campos quebra a ordenação.

```javascript
// Índice com a ordenação antes da igualdade
db.pedidos.createIndex({ criadoEm: -1, tenantId: 1, status: 1 })

// A consulta usa o índice sem SORT em memória, porque criadoEm é o primeiro campo.
// Mas percorre pedidos de todas as lojas, em ordem de data, até achar vinte da loja-42 pagos.
db.pedidos.find({ tenantId: "loja-42", status: "pago" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .explain("executionStats")
// Esperado: IXSCAN com totalKeysExamined muito maior que 20, e nenhum estágio SORT no plano
```

Aqui o índice existe, a consulta usa algum índice, não há SORT, e mesmo assim a leitura é cara. Por isso, verificar o plano é obrigatório, não opcional, e a conta deve incluir as chaves examinadas, não só a ausência de SORT. O capítulo 7 mostra como medir.

### Exemplo em código — índice parcial para um subconjunto pequeno

Se a aplicação só consulta pedidos que ainda não foram entregues, um índice parcial mantém o índice pequeno e as escritas baratas nos pedidos já encerrados.

```javascript
db.pedidos.createIndex(
  { tenantId: 1, criadoEm: -1 },
  {
    name: "pedidos_abertos",
    partialFilterExpression: { status: { $in: ["pendente", "pago", "enviado"] } }
  }
)
```

A consulta só usa esse índice se o filtro da consulta implicar a expressão parcial. Por exemplo, `{ tenantId: "loja-42", status: "pago" }` usa o índice, mas `{ tenantId: "loja-42", status: "cancelado" }` não.

### Como achar índices que não servem para nada

Índice sem uso é custo puro. Antes de remover um, oculte-o com `hideIndex` e observe por um período representativo. Se nenhuma consulta piorar, remova.

```javascript
// Uso acumulado desde o último restart (ou reset das estatísticas)
db.pedidos.aggregate([{ $indexStats: {} }])

// Oculta sem remover: reversível (disponível desde a versão 4.4)
db.pedidos.hideIndex("tenant_status_criado")

// Se nada piorar no período de observação
db.pedidos.dropIndex("tenant_status_criado")
```

Atenção: as estatísticas de `$indexStats` são zeradas a cada reinício do processo. Um índice com contador zero depois de um deploy não prova que ele não é usado. Observe por um ciclo completo de carga antes de decidir.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora cria índices para as três consultas principais do painel do lojista: pedidos por loja, por status e por data. Na Tração, as campanhas de fim de ano multiplicam as escritas de pedidos. O time descobre que oito índices sobrepostos dobram o tempo de inserção nos picos. A revisão remove os índices redundantes e mantém um índice parcial para pedidos abertos, que é o único caminho quente do painel.

### Armadilhas

- **Índice parcial que a consulta não implica.** O índice parcial só é usado quando o filtro da consulta implica a expressão parcial, como mostrado acima. Se a consulta não repete a condição do índice parcial, o banco o ignora, e a consulta cai para outro plano. Confira com `explain`.
- **Ordenação antes da igualdade.** Um índice que coloca `criadoEm` na frente de `tenantId` e `status` entrega os resultados já ordenados, mas percorre entradas de todas as lojas até achar as da loja pedida. Em um teste com 20 mil pedidos, esse índice examinou 11.558 chaves para devolver 20 documentos; o índice na ordem ESR examinou 20.
- **Remover índice sem testar.** Antes de apagar, oculte o índice com `hideIndex` e meça as consultas. Remoção direta é irreversível para o plano que dependia dele.

### Para salvar

**"Índice é uma aposta sobre uma consulta. Escolha a ordem dos campos pela consulta real, confira o plano com `explain` e pague o custo de escrita só para o que importa."**
