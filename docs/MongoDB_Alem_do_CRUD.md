# MongoDB Além do CRUD

> Guia de decisão de arquitetura para quem usa MongoDB em produção: trade-offs de modelagem, índices, transações, consistência, escala, operação e custo. Não é um manual de sintaxe.

- **Autor:** Roner Damaso Junior
- **Versão de referência:** MongoDB 9.0.8. Os laboratórios foram executados nessa versão.
- **Licença:** CC BY-NC-SA 4.0. Ao reproduzir trechos, cite o autor e o título do livro.
- **Origem:** https://github.com/ronerjr/mongodb-alem-do-crud

---

## Sumário

- **PARTE 1 — Pensar MongoDB além dos documentos**
  - Capítulo 1 — MongoDB não é apenas um banco de documentos
  - Capítulo 2 — O modelo de documento é uma decisão de produto
- **PARTE 2 — Menos infraestrutura, mais inteligência**
  - Capítulo 3 — Antes de adicionar Redis, veja se você realmente precisa dele
  - Capítulo 4 — Busca inteligente sem Elasticsearch
  - Capítulo 5 — Documentos, vetores e relacional — mas não tudo ao mesmo tempo
- **PARTE 3 — Performance que não nasce de achismo**
  - Capítulo 6 — O índice certo acelera; o errado cobra juros
  - Capítulo 7 — Pare de adivinhar: use explain("executionStats")
  - Capítulo 8 — Dados grandes não exigem banco novo, exigem estratégia
- **PARTE 4 — Confiabilidade e segurança desde o início**
  - Capítulo 9 — Transações e concorrência: o problema invisível até quebrar produção
  - Capítulo 10 — Segurança não é apenas colocar senha no banco
  - Capítulo 11 — Backup que nunca foi restaurado não é backup
  - Capítulo 12 — Operação contínua: cache, conexões e profiler
- **PARTE 5 — MongoDB preparado para o futuro**
  - Capítulo 13 — Recursos que desbloqueiam novos produtos
- **PARTE 6 — O mapa de decisões de arquitetura**
  - Capítulo 14 — Monólito modular vs. microsserviços
  - Capítulo 15 — Banco compartilhado vs. banco por serviço
  - Capítulo 16 — Embed vs. reference: matriz de decisão
  - Capítulo 17 — Cache local vs. TTL collection vs. Redis
  - Capítulo 18 — View vs. materialized view vs. coleção de leitura
  - Capítulo 19 — Change streams vs. lógica na aplicação vs. fila assíncrona
  - Capítulo 20 — Transação síncrona vs. processamento assíncrono
  - Capítulo 21 — Consistência forte vs. consistência eventual
  - Capítulo 22 — Sharding vs. arquivamento vs. banco analítico
  - Capítulo 23 — Atlas Search vs. Elasticsearch/OpenSearch
  - Capítulo 24 — Multi-tenancy: filtro na aplicação vs. banco por tenant
  - Capítulo 25 — ObjectId vs. UUID vs. IDs numéricos
  - Capítulo 26 — Não faça ainda: o checklist do que evitar cedo demais
- **PARTE 7 — Decisões que sobrevivem à produção e ao time**
  - Capítulo 27 — Custo de reversibilidade
  - Capítulo 28 — Evolução de schema sem downtime
  - Capítulo 29 — De sinal qualitativo a métrica
  - Capítulo 30 — O que muda em ambiente gerenciado
  - Capítulo 31 — Custo é arquitetura: FinOps para decisões de banco
  - Capítulo 32 — Governança, ownership e ADRs
  - Capítulo 33 — Ambientes efêmeros e capacity planning
  - Capítulo 34 — Da decisão à RFC
- **Complementos**
  - Capítulo 0 — Relacional ou documento: como decidir
  - Mapa de leitura por perfil
  - Checklist final — antes de mudar a arquitetura
  - Apêndice A — Certificações e trilhas de evolução
  - Apêndice B — Referências rápidas
  - Apêndice C — Templates prontos
  - Apêndice D — Matriz de decisão rápida
  - Glossário
  - Índice remissivo
  - Referências bibliográficas

---
# PARTE 1 — Pensar MongoDB além dos documentos

## Capítulo 1 — MongoDB não é apenas um banco de documentos

> MongoDB é frequentemente escolhido pela promessa de "sem schema" e depois abandonado pela falta de um modelo de decisão. Este capítulo muda a pergunta: não "devo usar Mongo?", e sim "qual parte do meu problema o Mongo resolve melhor, e a que custo?".

### O erro comum

Tratar o MongoDB como um lugar onde se joga JSON sem pensar. A equipe começa rápido, cada serviço cria suas próprias coleções, os campos mudam de tipo sem aviso, e meses depois ninguém sabe qual formato é o oficial. Ou o caminho inverso: descartar o MongoDB no primeiro problema de join, sem ter medido se o problema era de modelagem.

### Use MongoDB quando

- O dado é naturalmente agregado: um pedido com seus itens, um perfil com preferências, um documento de configuração com seções aninhadas.
- Os atributos variam bastante entre registros e o conjunto de campos não cabe bem em colunas fixas, como catálogos de produtos de diferentes categorias.
- Você precisa de leituras e escritas de baixa latência sobre um agregado completo, sem montar vários joins.
- O time já tem familiaridade com documentos JSON e a aplicação trabalha com objetos.
- Você quer um banco que escala horizontalmente por sharding com uma chave bem escolhida, e não apenas por replicação.

### Não use quando

- O problema é essencialmente relacional e transacional entre muitas entidades, com relatórios ad hoc frequentes sobre muitas junções. Um banco relacional costuma ser mais barato de operar e de consultar.
- Você não consegue descrever os padrões de acesso. Sem saber quais consultas existirão, a modelagem vira aposta.
- O dado precisa de integridade referencial forte o tempo todo e você não quer implementar essa garantia na aplicação.
- A única motivação é "não quero pensar em schema". Isso adia o problema para a leitura, e a leitura fica mais cara.

### Troca de arquitetura

| O que se ganha | O que se perde |
|----------------|----------------|
| Modelagem próxima ao objeto da aplicação | Joins são possíveis via `$lookup`, mas caros se usados como padrão |
| Evolução de campos sem migração bloqueante | A consistência do formato passa a depender de disciplina ou de validação |
| Leitura de um agregado completo em uma operação | Duplicação de dados quando o modelo é desnormalizado |
| Sharding nativo com chave de fragmentação | A escolha da chave é difícil e cara de trocar depois |
| Ecossistema: change streams, agregação, busca e vetores | Mais recursos significam mais superfície para operar e entender |

O ponto central é que "flexível" não significa "sem regras". O que muda é onde a regra vive: no schema do banco, na aplicação ou em ambos.

### Exemplo em código — schema com validação

Um banco de documentos só continua flexível enquanto o time consegue confiar no formato. Uma validação mínima no servidor evita que um deploy novo grave `preco` como string por engano.

```javascript
db.createCollection("produtos", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["tenantId", "nome", "preco", "criadoEm"],
      properties: {
        tenantId: { bsonType: "string", minLength: 1 },
        nome: { bsonType: "string", minLength: 1 },
        preco: { bsonType: "decimal" },
        atributos: { bsonType: "object" },
        criadoEm: { bsonType: "date" }
      }
    }
  },
  validationLevel: "strict",
  validationAction: "error"
})
```

Com isso, os campos variáveis, como `atributos`, continuam livres dentro de um envelope com regras. Esse é o meio-termo que costuma funcionar em produção.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa MongoDB para o catálogo, porque cada categoria de lojista tem atributos diferentes (tamanho para roupas, voltagem para eletrônicos, validade para alimentos). Pedidos e pagamentos ficam em outro banco, com transações mais estritas. A decisão não foi "Mongo ou não Mongo", e sim "qual dado precisa de qual garantia".

### Armadilhas

- **Validação só na aplicação.** Quando o formato vive apenas no código, o primeiro deploy com erro grava dado inválido, e o banco não impede nada.
- **Schema "flexível" por omissão.** Um campo que muda de tipo sem aviso, como `preco` que passa de número para texto, vira bug de relatório meses depois.
- **MongoDB para tudo.** Levar transações entre muitas entidades para um banco de documentos sem contar o custo de implementar a integridade na aplicação.

### Para salvar

**"Document database não é sinônimo de schema livre. É um schema que você escolhe onde colocar."**

---

## Capítulo 2 — O modelo de documento é uma decisão de produto

> Embed ou reference não é detalhe de implementação. É a forma como o produto vai ler, escrever, evoluir e apagar dados. Quem decide isso só olhando a estrutura de dados costuma pagar caro depois.

> 🧪 **Laboratório relacionado:** lab-02 — Embed vs. reference

### O erro comum

Embutir tudo porque "é mais rápido ler de uma vez" e descobrir, meses depois, que um documento de cliente cresceu com milhares de entradas de histórico e estourou o limite de 16 MB por documento, ou que cada atualização reescreve um array inteiro. O erro inverso também acontece: referenciar tudo, como se estivesse modelando tabelas, e transformar uma leitura simples em uma cascata de consultas.

### Use embed (embutir) quando

- Os dados são lidos quase sempre junto com o pai, e raramente isolados.
- A cardinalidade é baixa e tem teto claro. Um pedido com poucos itens, um endereço de entrega, uma lista curta de tags.
- Os dados têm o mesmo ciclo de vida. Se o pai some, o filho também deve sumir.
- Você precisa de atomicidade natural. Uma atualização em um único documento é atômica sem transação multi-documento.
- O dado é um *snapshot* histórico. Por exemplo, o preço que o cliente pagou, e não o preço atual do produto.

### Use reference (referenciar) quando

- A cardinalidade é alta ou ilimitada. Histórico de eventos, logs de auditoria, mensagens de um chat.
- O dado é compartilhado por muitos pais e muda com frequência. Um produto que aparece em milhares de pedidos.
- Você precisa consultar o filho de forma independente, sem carregar o pai.
- O documento pai tenderia a crescer sem limite, como um array de comentários que nunca para.

### Não use embed quando

- Um array pode crescer sem limite. Esse é o sinal mais perigoso: arrays não limitados transformam escritas simples em reescritas caras e aproximam o documento do limite de 16 MB.
- O filho precisa ser atualizado em muitos lugares ao mesmo tempo. Você terá duplicação que ninguém sincroniza.

### Troca de arquitetura

| Embed | Reference |
|-------|-----------|
| Leitura de um agregado em uma operação | Leitura exige `$lookup` ou várias consultas |
| Atomicidade no documento | Atomicidade exige transação entre documentos |
| Duplicação e snapshots são naturais | Consistência fica em um lugar só, mas com custo de junção |
| Crescimento do documento pai é risco | Crescimento distribuído entre coleções, com mais índices |
| Mudar a estrutura exige migração de documentos | Mudar a estrutura de um filho é mais isolado |

Não existe a opção certa em abstrato. Existe a opção certa para o padrão de acesso que você consegue descrever hoje, e a menos cara de mudar amanhã.

### Exemplo em código — pedido com snapshot e produto referenciado

O pedido guarda nome e preço do item *no momento da compra*. O produto continua na coleção própria e pode mudar sem reescrever o histórico de vendas. Valores monetários usam `Decimal128`, nunca `double`.

```javascript
// Pedido: itens embutidos como snapshot, com limite claro (o carrinho tem teto de itens)
db.pedidos.insertOne({
  tenantId: "loja-42",
  status: "pago",
  criadoEm: new Date(),
  itens: [
    {
      produtoId: ObjectId("6650a1f0c3d2e4b5a6f70001"),
      nome: "Camiseta preta M",
      precoUnitario: NumberDecimal("79.90"),
      quantidade: 2
    }
  ],
  total: NumberDecimal("159.80")
})

// Produto: referenciado, pode mudar sem alterar pedidos antigos
db.produtos.updateOne(
  { _id: ObjectId("6650a1f0c3d2e4b5a6f70001") },
  { $set: { preco: NumberDecimal("69.90"), atualizadoEm: new Date() } }
)
```

Repare que o pedido não consulta o produto para mostrar o preço pago. Isso é o ponto: o histórico não pode mudar porque o catálogo mudou.

### Exemplo em código — o array que não pode crescer

Um anti-padrão comum é guardar todo o histórico de status dentro do pedido. Funciona nos testes e quebra em produção.

```javascript
// id de exemplo de um pedido já existente
const pedidoId = ObjectId("6650a1f0c3d2e4b5a6f70001")

// Anti-padrão: array sem limite, cresce a cada evento
db.pedidos.updateOne(
  { _id: pedidoId },
  { $push: { historico: { status: "enviado", em: new Date() } } }
)
```

A alternativa é uma coleção `eventosPedido` com `pedidoId` indexado. O custo é uma consulta a mais na leitura do histórico completo, mas as escritas não crescem o documento pai.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora embute os itens do pedido e referencia produtos. Na Tração, o histórico de status migra para uma coleção própria, porque alguns lojistas grandes passaram a gerar milhares de eventos por pedido em campanhas. A mudança foi planejada como migração de schema, não como reescrita.

### Armadilhas

- **Array sem teto.** Um array que cresce sem limite começa pequeno nos testes e vira reescrita cara em produção. Defina o teto no código e, se possível, na validação do schema (capítulo 1).
- **Referência sem índice.** Buscar os filhos por `pedidoId` sem índice nesse campo faz varredura da coleção inteira a cada leitura.
- **Snapshot esquecido.** Mostrar o preço de um pedido antigo lendo o preço atual do produto troca o histórico pelo catálogo de hoje.

### Para salvar

**"Embed quando o dado é parte do pai. Referencie quando ele tem vida própria. Se você não sabe o teto do array, você não pode embutir."**

---

# PARTE 2 — Menos infraestrutura, mais inteligência

## Capítulo 3 — Antes de adicionar Redis, veja se você realmente precisa dele

> Cache é a primeira peça de infraestrutura que quase todo time adiciona, e muitas vezes a última que deveria. Antes de colocar mais um serviço para operar, vale checar se o MongoDB já resolve o problema com uma coleção, um índice de TTL e um pouco de disciplina.

> 🧪 **Laboratório relacionado:** lab-03 — TTL e cache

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

---

## Capítulo 4 — Busca inteligente sem Elasticsearch

> Busca textual costuma ser o primeiro motivo para trazer um motor externo. Às vezes ele é necessário. Mas muitas buscas que parecem exigir Elasticsearch são, na verdade, problemas de índice, de normalização de texto e de expectativa de relevância.

> 🧪 **Laboratório relacionado:** lab-04 — Busca

### O erro comum

Usar `$regex` com `i` em campos grandes, achando que é busca. Ou o caminho oposto: adicionar um cluster de busca dedicado antes de ter clareza sobre o que o usuário precisa encontrar. Nos dois casos, o time troca um problema de consulta por um problema de operação.

### Use índice de texto do MongoDB quando ele basta

- A busca é sobre um conjunto de campos textuais curtos: nome do produto, título, descrição breve.
- Você precisa de relevância básica, com peso maior para o nome do que para a descrição.
- O volume de documentos pesquisados cabe com folga no cluster que já existe.
- A equipe quer evitar sincronização entre o banco e um motor externo.

### Use Atlas Search quando ele faz sentido

- Você precisa de busca com tolerância a erros de digitação, autocomplete, facetas e filtros combinados com texto.
- A busca é parte central do produto e precisa de análise de idioma e de sinônimos mantidos com governança.
- O time aceita a dependência de Atlas, e a consistência eventual entre o dado transacional e o índice de busca é aceitável.

### Não use quando

- A busca é apenas um filtro por igualdade ou por prefixo. Um índice comum resolve, e o `$regex` sem âncora nem índice é o pior dos dois mundos.
- Você ainda não sabe o que os usuários buscam. Sem consultas reais, a configuração de relevância é chute.
- Você exige que o resultado reflita a escrita no mesmo instante. Índices de busca são atualizados de forma assíncrona em relação à escrita.

### Troca de arquitetura

| Índice de texto nativo (`$text`) | Atlas Search |
|----------------------------------|--------------|
| Sem infraestrutura adicional | Serviço gerenciado com nós de busca dedicados |
| Limitado: um índice de texto por coleção | Índices múltiplos, analisadores e facetas |
| Sem tolerância a erros de digitação | Fuzzy match, autocomplete e sinônimos |
| Consistência imediata com a escrita | Consistência eventual com o índice de busca |
| Custo no mesmo cluster | Custo separado e visível |

### Exemplo em código — índice de texto com pesos e filtro por tenant

Para busca simples, o índice de texto com peso e um campo de igualdade na frente, como `tenantId`, costuma bastar. O filtro por tenant evita que uma busca de uma loja percorra o catálogo inteiro.

Uma regra que pega muita gente: em um índice composto com campo de texto, os campos que vêm antes do campo `text` precisam aparecer na consulta com igualdade. Sem o `tenantId: "loja-42"` no filtro, o `$text` não usa esse índice e a consulta falha. Além disso, a documentação atual recomenda, para novos projetos, os índices do MongoDB Search em vez do índice de texto clássico. O índice de texto continua válido para o que foi mostrado aqui, mas avalie o Atlas Search antes de começar.

```javascript
// tenantId como prefixo de igualdade; nome pesa mais que descrição
db.produtos.createIndex(
  { tenantId: 1, nome: "text", descricao: "text" },
  {
    weights: { nome: 10, descricao: 2 },
    default_language: "portuguese",
    name: "busca_produtos"
  }
)

db.produtos.find(
  { tenantId: "loja-42", $text: { $search: "camiseta preta" } },
  { nome: 1, score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } }).limit(20)
```

Dois detalhes que costumam surpreender. Primeiro, uma coleção aceita apenas um índice de texto. Por isso, a configuração de todos os campos pesquisáveis precisa caber nele. Segundo, o idioma padrão muda a forma como palavras são normalizadas, então `default_language` deve refletir o idioma do dado.

### Exemplo em código — Atlas Search com busca tolerante a erros

Quando a busca precisa tolerar erros de digitação, o caminho é o Atlas Search, usando um estágio `$search` no pipeline de agregação. A definição do índice fica no Atlas, não no `mongosh`.

```javascript
// Requer MongoDB Search: no Atlas, ou na imagem local mongodb-atlas-local.
db.produtos.aggregate([
  {
    $search: {
      index: "busca_produtos_atlas",
      compound: {
        filter: [{ equals: { path: "tenantId", value: "loja-42" } }],
        must: [
          {
            text: {
              query: "camisera preta",
              path: ["nome", "descricao"],
              fuzzy: { maxEdits: 1 }
            }
          }
        ]
      }
    }
  },
  { $limit: 20 },
  { $project: { nome: 1, score: { $meta: "searchScore" } } }
])
```

Observe que a consulta tem o erro de digitação de propósito ("camisera"). O `fuzzy` com uma edição permite encontrar "camiseta".

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora busca produtos com `$text` e um índice composto por tenant. Na Tração, o catálogo cresce e os lojistas pedem busca com erro de digitação e facetas por tamanho e cor. A Aurora migra apenas a busca para Atlas Search. Pedidos e pagamentos continuam fora dessa mudança.

### Armadilhas

- **Prefixo de igualdade esquecido.** Uma consulta com `$text` sem o `tenantId` do índice composto não usa o índice e falha, como mostrado acima. Teste a consulta com `explain` antes de publicar.
- **Idioma padrão errado.** O idioma do índice muda a normalização de palavras. Um índice em português configurado como inglês trata plurais e radicais de outra forma, e a relevância muda sem aviso.
- **Expectativa de leitura imediata.** No Atlas Search, um produto recém-criado pode demorar a aparecer nos resultados. Se a tela exige que a busca reflita a escrita do mesmo instante, a arquitetura precisa de outro caminho.

### Para salvar

**"Antes de trazer um motor de busca, prove que o índice de texto não basta. A pergunta certa é sobre a busca que o usuário precisa, não sobre a ferramenta."**

---

## Capítulo 5 — Documentos, vetores e relacional — mas não tudo ao mesmo tempo

> O MongoDB faz muita coisa bem, e isso cria a tentação de colocar tudo nele: transações financeiras, busca semântica, relatórios analíticos e cache. Cada uma dessas cargas tem um perfil diferente. Misturá-las no mesmo cluster sem critério é o caminho mais rápido para um incidente em horário de pico.

### O erro comum

Assumir que, porque o banco suporta vetores, agregação e transações, ele deve servir todas as cargas do produto. O resultado costuma ser um cluster em que a consulta analítica de um time derruba a latência de pedidos de outro, sem que ninguém tenha escolhido essa troca conscientemente.

### Use MongoDB quando ele é a escolha natural

- O agregado é um documento com estrutura variável, lido e escrito como uma unidade.
- As consultas são previsíveis e indexáveis, e o padrão de acesso é conhecido.
- A busca semântica por vetores é uma funcionalidade do produto e precisa filtrar por atributos do mesmo documento, como tenant ou categoria.
- O volume de dados e a latência esperada cabem em um cluster bem dimensionado.

### Use outra ferramenta quando ela é melhor

- O dado tem relações densas e consultas ad hoc com muitas junções. Um banco relacional costuma ser mais barato de operar e de explicar.
- A carga é analítica, com varreduras grandes para relatórios. Um armazém analítico ou um mecanismo colunar serve melhor.
- A transação envolve fluxo financeiro com garantias rígidas entre muitas entidades, e o time não quer gerenciar essas regras em aplicação.

### Não use quando

- Você não consegue separar as cargas do produto. Se tudo é "a mesma coisa", ainda não há modelo de decisão.
- O índice vetorial vai dividir recurso com o tráfego transacional sem medição. Busca vetorial é cara em memória e CPU.

### Troca de arquitetura

| Tudo no mesmo cluster | Separação por carga |
|-----------------------|---------------------|
| Menos sistemas para operar | Mais sistemas, cada um com responsabilidade clara |
| Concorrência de cargas no mesmo hardware | Isolamento de recursos e de falhas |
| Um incidente pode afetar tudo | Um incidente fica contido na carga afetada |
| Custo simples de entender no início | Custo distribuído, mais fácil de atribuir ao produto |
| Evolução rápida no começo | Evolução independente depois |

### Exemplo em código — busca vetorial com filtro por tenant

No Atlas, o estágio `$vectorSearch` procura documentos parecidos com um vetor de consulta. Os campos usados no filtro precisam estar declarados no índice vetorial, senão o filtro não é aplicado de forma eficiente.

```javascript
// Requer busca vetorial: no Atlas, ou na imagem local mongodb-atlas-local.
// vetor de exemplo; um embedding real tem centenas de dimensões
const queryVector = [0.12, -0.03, 0.91]

// Pipeline de busca semântica: o filtro por tenant reduz o espaço antes da comparação vetorial
db.produtos.aggregate([
  {
    $vectorSearch: {
      index: "vetor_produtos",
      path: "embedding",
      queryVector: queryVector, // vetor gerado pela aplicação a partir da consulta do usuário
      numCandidates: 200,
      limit: 10,
      filter: { tenantId: "loja-42" }
    }
  },
  {
    $project: {
      _id: 0,
      nome: 1,
      score: { $meta: "vectorSearchScore" }
    }
  }
])
```

O campo `numCandidates` controla o equilíbrio entre precisão e custo. Mais candidatos melhoram a recall, mas aumentam o trabalho de comparação. Esse valor deve ser medido com consultas reais, não copiado de exemplo.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora quer recomendar produtos parecidos com o que o comprador viu. Ela gera embeddings dos produtos e usa busca vetorial com filtro por tenant, no mesmo cluster do catálogo. Quando a busca começa a competir com pedidos nos picos, a Aurora separa as leituras vetoriais em um cluster dedicado de leitura, mantendo as escritas de pedidos isoladas.

### Armadilhas

- **Filtro não declarado no índice vetorial.** Um campo usado em `filter` precisa estar no índice vetorial. Sem isso, o filtro vira pós-processamento e a consulta perde resultados ou fica lenta.
- **`numCandidates` copiado de exemplo.** O valor depende do volume, da dimensão do vetor e da precisão desejada. Meça com consultas reais antes de fixar.
- **Análise no cluster transacional.** Uma consulta analítica que varre a coleção de pedidos compete com o checkout pela memória e pelo cache. Use outro nó ou outro sistema, como descrito acima.

### Para salvar

**"Um banco que faz tudo não precisa fazer tudo no mesmo lugar. Separe cargas quando elas começarem a disputar recurso e a falhar umas às outras."**

---

# PARTE 3 — Performance que não nasce de achismo

## Capítulo 6 — O índice certo acelera; o errado cobra juros

> Índice é a ferramenta de performance mais barata que existe, e também a mais mal usada. Cada índice acelera uma leitura e cobra em todas as escritas, em memória e em armazenamento. Índice bom é o que serve a uma consulta real e relevante. Índice criado "por precaução" é custo sem dono.

> 🧪 **Laboratório relacionado:** lab-01 — Índices e `explain`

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

---

## Capítulo 7 — Pare de adivinhar: use `explain("executionStats")`

> Quase todo problema de performance em MongoDB começa com uma frase: "acho que é o índice". O `explain` transforma essa frase em uma pergunta com resposta. Ele mostra o plano que o banco escolheu, quantos documentos e chaves de índice foram lidos e quanto tempo levou. Sem ele, qualquer otimização é superstição com boa intenção.

> 🧪 **Laboratório relacionado:** lab-01 — Índices e `explain`

### O erro comum

Olhar a consulta, achar que "deve estar usando o índice", criar mais um índice e fazer deploy. Ou medir só o tempo total pela aplicação, que mistura rede, serialização e fila de conexões, e concluir que o banco é o culpado sem saber se a consulta examinou cem documentos ou um milhão.

### Os três modos do `explain`

| Modo | O que faz | Quando usar |
|------|-----------|-------------|
| `queryPlanner` (padrão) | Mostra o plano escolhido, sem executar a consulta | Confirmar qual índice seria usado |
| `executionStats` | Executa a consulta e mede o que aconteceu | Diagnóstico de performance (o modo principal deste capítulo) |
| `allPlansExecution` | Executa os planos candidatos e mostra os resultados parciais de cada um | Entender por que o otimizador escolheu um plano em vez de outro |

Em produção, prefira medir em ambiente com volume e padrão de dados parecidos com o real. Um plano bom em dez mil documentos pode virar um desastre em cem milhões.

### O que ler na saída

Os campos que mais importam estão em `executionStats`:

- **`nReturned`**: documentos devolvidos ao cliente.
- **`totalKeysExamined`**: entradas de índice percorridas.
- **`totalDocsExamined`**: documentos buscados na coleção.
- **`executionTimeMillis`**: tempo de execução no servidor.

E no plano, os estágios:

- **`COLLSCAN`**: varredura completa da coleção. Aceitável em coleções pequenas, suspeito em todo o resto.
- **`IXSCAN`**: leitura de um índice.
- **`FETCH`**: busca do documento completo a partir de uma entrada de índice.
- **`SORT`**: ordenação em memória. Se aparece depois de um `IXSCAN` que já deveria entregar a ordem, o índice não atende a ordenação.
- **`PROJECTION_COVERED`**: consulta respondida só pelo índice, sem `FETCH`. Nesse caso, `totalDocsExamined` fica em zero.

A leitura correta é sempre a razão entre os números, não os números isolados. Se `nReturned` é 20, `totalKeysExamined` é 20 e `totalDocsExamined` é 20, a consulta está eficiente. Se `nReturned` é 20 e `totalDocsExamined` é 800.000, o banco leu quase tudo para entregar pouco.

### Exemplo em código — medir antes e depois

```javascript
// Medição da consulta de pedidos pagos de uma loja, paginando 20 por vez
db.pedidos.find({ tenantId: "loja-42", status: "pago" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .explain("executionStats")
```

Leia o resultado nesta ordem: primeiro o plano (`winningPlan`), depois `totalDocsExamined` comparado com `nReturned`, e só então o tempo. O tempo varia com cache, carga e disco. A proporção entre documentos examinados e devolvidos quase não varia, e por isso é o indicador mais confiável.

### Exemplo em código — o plano por trás da escolha

Quando duas consultas parecem usar o mesmo índice e uma é muito mais lenta, `allPlansExecution` mostra os planos candidatos e quanto trabalho cada um fez antes de ser descartado.

```javascript
db.pedidos.find({ tenantId: "loja-42" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .explain("allPlansExecution")
```

O campo `rejectedPlans` (presente em `queryPlanner`) mostra os planos que o otimizador descartou. Se o plano escolhido não é o que você esperava, esse campo explica o motivo. O otimizador guarda em cache o plano vencedor por formato de consulta, e uma mudança de dados pode fazer um plano antigo ficar ruim sem aviso. Por isso, quando uma consulta piora de repente, meça de novo antes de culpar o índice.

### Exemplo em código — agregação

O `explain` também funciona em pipelines de agregação. Em vez de `find`, a mesma leitura de plano se aplica ao `$match` e ao `$sort` iniciais, que são os estágios que mais se beneficiam de índice.

```javascript
db.pedidos.aggregate([
  { $match: { tenantId: "loja-42", status: "pago" } },
  { $sort: { criadoEm: -1 } },
  { $limit: 20 }
]).explain("executionStats")
```

Um erro frequente é pôr um `$group` ou um `$lookup` antes do `$match`. Nesse caso, o índice não consegue filtrar antes do trabalho pesado. Coloque o `$match` e o `$sort` que puderem usar índice no início do pipeline.

### Além do `explain`: o profiler

O `explain` analisa uma consulta que você já escolheu. Para descobrir quais consultas são lentas em produção, use o profiler, que registra operações acima de um limite de tempo na coleção `system.profile` do banco. Em produção, ative com limiar conservador, porque o registro tem custo.

```javascript
// Registra operações que levam mais de 100 ms
db.setProfilingLevel(1, { slowms: 100 })

// Consulta as operações mais lentas registradas
db.system.profile.find({ millis: { $gt: 100 } })
  .sort({ ts: -1 })
  .limit(10)
  .pretty()
```

Comece com o limiar de 100 ms. Se o volume de registros for grande demais, suba o limiar em vez de deixar o profiler ligado com nível alto. Em ambiente gerenciado, o Atlas oferece análise de consultas lentas sem precisar mexer nesse nível (ver Capítulo 30).

### Não use quando

- **Você ainda não tem a consulta real.** O `explain` analisa uma consulta concreta. Sem ela, qualquer conclusão sobre índice é suposição.
- **O problema está fora do banco.** `executionTimeMillis` mede só o servidor. Se a latência vem da rede, da serialização ou da fila de conexões, o `explain` não encontra a causa.

### Troca de arquitetura

| `explain` sob demanda | Profiler contínuo |
|-----------------------|-------------------|
| Mostra o plano de uma consulta escolhida | Registra as consultas lentas que acontecem em produção |
| Uma execução, sob medida | Padrão ao longo do tempo |
| Exige saber qual consulta investigar | Revela consultas que ninguém conhecia |
| Custo baixo, sem efeito no tráfego | Escrita extra em `system.profile`; o nível 2 registra tudo e pesa mais |

### Armadilhas de medição

- **Cache quente engana.** A primeira execução lê do disco, as seguintes lêem da memória. Meça mais de uma vez e compare o cenário frio e o quente, se importar.
- **Dados de teste diferentes da produção.** Uma consulta que usa índice com cinco mil documentos pode ignorá-lo com cinco milhões, ou o inverso. Meça com distribuição de valores parecida com a real.
- **Tempo de rede não é tempo de banco.** `executionTimeMillis` mede o servidor. Latência da aplicação e tamanho da resposta vêm de outro lugar.
- **Uma medição não é uma tendência.** Repita a medição em horários diferentes, principalmente em picos.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o painel de pedidos fica lento em uma loja específica. Antes de criar qualquer índice, o time roda `explain("executionStats")` na consulta do painel e vê 412 mil documentos examinados para 20 devolvidos. O plano mostra `COLLSCAN` porque a loja usa um filtro novo, por intervalo de datas, sem índice que o atenda. A correção é um índice que segue a regra ESR (ver Capítulo 6), e a medição depois mostra 20 documentos examinados. Sem o `explain`, o time teria criado o índice errado e medido a melhora pelo tempo de resposta, que estava oscilando.

### Para salvar

**"Não otimize sem o plano. Compare documentos examinados com documentos devolvidos, e só então olhe o tempo."**

---

## Capítulo 8 — Dados grandes não exigem banco novo, exigem estratégia

> Quando a coleção cresce, a reação comum é trocar de banco. Quase sempre, o problema não é o banco e sim o que se guarda nele, por quanto tempo e em que formato. Antes de migrar, vale responder três perguntas: que dado é quente, que dado é frio e que dado nunca precisa ser lido de novo.

### O erro comum

Tratar todo dado como igualmente importante. Pedidos de dez anos ficam na mesma coleção que os de hoje, os índices crescem com eles e cada consulta do painel paga o custo do histórico inteiro. Quando a latência sobe, o time conclui que o MongoDB "não aguenta" e planeja uma migração para outro motor, sem ter medido o que realmente é lido com frequência.

### Use estratégias de ciclo de vida quando elas resolvem

- Os dados têm uma janela de uso clara: o pedido é consultado com intensidade nos primeiros meses e raramente depois.
- Os dados são eventos de série temporal: leituras de sensores, métricas, cliques, logs de aplicação.
- Parte do dado é derivada e pode ser pré-calculada: totais diários, relatórios mensais, rankings.
- O histórico precisa existir por motivo legal ou de auditoria, mas não precisa ser consultado em tempo real.

### Não use quando

- Você ainda não mediu o tamanho do working set nem a proporção entre dado quente e frio. Sem esse número, qualquer estratégia é palpite.
- O dado antigo precisa ser consultado com a mesma latência do dado recente, e a regra de negócio não aceita diferença. Nesse caso, o problema é capacidade, não ciclo de vida.
- A estratégia exige uma regra de arquivamento que ninguém vai manter. Política sem dono vira coleção esquecida.

### Troca de arquitetura

| Estratégia | O que se ganha | O que se perde |
|------------|----------------|----------------|
| TTL para expirar dados | Remoção automática e espaço recuperado | Dado apagado é dado perdido, sem volta |
| Coleção de arquivo (histórico separado) | Coleção quente pequena, índices menores | Consultas históricas exigem outra coleção ou outro caminho |
| Coleções de série temporal | Compressão e otimização para escrita sequencial | Modelo menos flexível para atualizações e consultas arbitrárias |
| Pré-agregação com `$merge` | Leitura de relatórios em milissegundos | Dado derivado pode ficar defasado, e precisa de reprocessamento |
| Sharding | Escala horizontal real | Operação mais complexa e troca de chave de fragmentação cara (possível desde a 5.0, com reshard) |

A ordem de decisão importa. Antes de fragmentar, reduza o que precisa ficar quente. Antes de comprar capacidade, meça se o dado antigo ainda está ocupando índice e memória sem ser lido.

### Exemplo em código — coleção de série temporal para eventos

Para eventos gerados em sequência, com timestamp e um identificador de origem, a coleção de série temporal (disponível desde a versão 5.0) organiza o armazenamento por bucket e comprime melhor que uma coleção comum.

```javascript
db.createCollection("eventosLoja", {
  timeseries: {
    timeField: "ocorridoEm",
    metaField: "tenantId",
    granularity: "minutes"
  },
  expireAfterSeconds: 60 * 60 * 24 * 365 // mantém um ano de eventos
})

db.eventosLoja.insertOne({
  tenantId: "loja-42",
  ocorridoEm: new Date(),
  tipo: "visualizacao_produto",
  produtoId: "prod-123"
})
```

O `metaField` guarda o que identifica a série, e o `timeField` é o eixo do tempo. Consultas que filtram por `tenantId` e por intervalo de datas se beneficiam diretamente dessa organização. A granularidade deve refletir a frequência real de escrita de cada origem.

### Exemplo em código — pré-agregação com `$merge`

Um painel que mostra vendas por dia não precisa percorrer todos os pedidos a cada carregamento. Um job diário calcula o resumo e grava em uma coleção própria.

```javascript
// janela de exemplo: o dia anterior até hoje
const hoje = new Date()
const ontem = new Date(hoje.getTime() - 24 * 60 * 60 * 1000)

db.pedidos.aggregate([
  {
    $match: {
      status: { $in: ["pago", "enviado", "entregue"] },
      criadoEm: { $gte: ontem, $lt: hoje }
    }
  },
  {
    $group: {
      _id: { tenantId: "$tenantId", dia: { $dateTrunc: { date: "$criadoEm", unit: "day" } } },
      receita: { $sum: "$total" },
      pedidos: { $sum: 1 }
    }
  },
  {
    $merge: {
      into: "resumoDiario",
      on: "_id",
      whenMatched: "replace",
      whenNotMatched: "insert"
    }
  }
])
```

Três cuidados. Primeiro, a consulta de origem precisa de índice em `criadoEm` e `status`, ou o job vira uma varredura diária. Segundo, `ontem` e `hoje` são limites calculados pela aplicação, para que o job seja idempotente quando rodar de novo. Terceiro, o resumo pode ficar defasado por uma janela pequena, e isso precisa ser aceito pelo produto.

### Exemplo em código — arquivar sem apagar

Quando o dado precisa existir mas não precisa estar na coleção quente, copie para uma coleção de arquivo e só depois remova da origem. A ordem da operação é o que protege o dado.

```javascript
const limite = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000)

// 1. Copia pedidos antigos para o arquivo (idempotente com $merge)
db.pedidos.aggregate([
  { $match: { criadoEm: { $lt: limite } } },
  { $merge: { into: "pedidosArquivo", on: "_id", whenMatched: "keepExisting", whenNotMatched: "insert" } }
])

// 2. Confere a contagem antes de apagar
const origem = db.pedidos.countDocuments({ criadoEm: { $lt: limite } })
const arquivo = db.pedidosArquivo.countDocuments({ criadoEm: { $lt: limite } })
print(`origem=${origem} arquivo=${arquivo}`)

// 3. Só remove da origem se a contagem bater, em lotes
// (a remoção real deve rodar como job com lotes e pausas, não em um comando único)
```

A comparação de contagem não substitui a verificação de conteúdo, mas pega a maioria dos erros de cópia. Para volumes grandes, faça a remoção em lotes com pausas, para não competir com o tráfego transacional. O checklist de migração em `templates/checklist-migration.md` cobre esse processo completo.

### Quando considerar sharding

Sharding resolve crescimento horizontal, não desorganização. Antes de fragmentar, confirme três coisas: o dado quente não cabe mais em um conjunto de réplicas bem dimensionado, a estratégia de ciclo de vida já foi aplicada e existe uma chave de fragmentação que distribui escrita e leitura sem concentrar tudo em um fragmento. Uma chave ruim, como data crescente, concentra escritas no último fragmento e cria um ponto quente permanente. O capítulo 22 trata a decisão de sharding com mais profundidade.

> **Caso contínuo — Aurora Marketplace.** No MVP, a coleção de pedidos da Aurora cabe no cluster sem esforço. Na Tração, o histórico cresce junto com as campanhas de fim de ano, e a latência do painel sobe mesmo para consultas de hoje, porque os índices incluem anos de dados que ninguém lê. A Aurora não troca de banco. Ela cria um job de resumo diário, arquiva pedidos com mais de dois anos em uma coleção própria e mantém a coleção quente pequena. O sharding fica para depois, quando as medições mostrarem que a estratégia não basta.

### Armadilhas

- **Expirar antes de arquivar.** Um índice de TTL apaga o documento sem volta. Antes de ligar a expiração, confirme que existe cópia no arquivo ou no analítico, e que a restauração foi testada.
- **Pré-agregação que falha em silêncio.** Se o job diário quebra, o painel continua mostrando o último resumo como se fosse atual. Monitore a idade do dado derivado, e não só o sucesso do job.
- **Série temporal para dado que muda.** Uma coleção de série temporal é pensada para inserções. Atualizar eventos individuais com frequência anula o ganho de compressão e de escrita.

### Para salvar

**"Dado antigo ocupando índice e memória é custo de arquitetura. Antes de trocar de banco, descubra o que realmente precisa ser quente."**

---

# PARTE 4 — Confiabilidade e segurança desde o início

## Capítulo 9 — Transações e concorrência: o problema invisível até quebrar produção

> Em um sistema de um usuário, quase tudo funciona. O problema aparece quando dois processos leem o mesmo dado ao mesmo tempo e escrevem em sequência. A falha não gera erro: o saldo fica errado, o estoque fica negativo, e a primeira pista é um cliente reclamando.

> 🧪 **Laboratório relacionado:** lab-05 — Concorrência

### O erro comum

Achar que um documento é sempre atômico e que, por isso, qualquer fluxo com várias escritas está seguro. Ou o caminho oposto: envolver tudo em uma transação "por precaução", inclusive chamadas HTTP e processamento longo, e transformar um lock curto em uma fila de espera. Nos dois casos, a concorrência é tratada por intuição, não por desenho.

### Use transação multi-documento quando ela é necessária

- Uma regra de negócio precisa que duas ou mais escritas em documentos diferentes aconteçam juntas ou não aconteçam. Por exemplo, debitar o estoque e criar o pedido.
- O invariante envolve mais de um documento e não cabe em um único documento embutido.
- O fluxo é curto, com poucas escritas e leituras rápidas, e pode ser repetido em caso de conflito.

### Não use quando

- Uma atualização em um único documento resolve. Escritas em um documento já são atômicas, e isso cobre a maioria dos casos.
- A transação espera outro serviço, uma resposta de gateway de pagamento ou um usuário. Segure a transação só pelo tempo das escritas.
- O fluxo muda milhares de documentos de uma vez. Transações grandes pressionam memória e aumentam a chance de conflito. Nesse caso, use processamento em lotes com idempotência.

### Troca de arquitetura

| Atomicidade em um documento | Transação multi-documento |
|-----------------------------|---------------------------|
| Sem custo extra | Custo de coordenação e de retentativa |
| Exige modelagem que agrupe o que muda junto | Permite modelar por entidade, com regra entre elas |
| Sem risco de conflito entre documentos | Conflito de escrita exige retentativa na aplicação |
| Funciona em qualquer topologia | Exige replica set ou cluster sharded |

Transação não substitui modelagem. Se o invariante cabe em um documento, modele assim. Se não cabe, a transação é a ferramenta, mas precisa de limite de tempo e de retentativa.

### Exemplo em código — transação com retentativa

O driver oficial oferece `withTransaction`, que repete o bloco quando há conflito transitório. O bloco precisa ser idempotente, porque pode executar mais de uma vez.

```javascript
// estoque de exemplo para o produto, no banco da loja (cria se não existir)
db.getSiblingDB("aurora").produtos.updateOne({ _id: "prod-123" }, { $set: { estoque: 5 } }, { upsert: true })

const sessao = db.getMongo().startSession()

sessao.withTransaction(() => {
  const produtos = sessao.getDatabase("aurora").produtos
  const pedidos = sessao.getDatabase("aurora").pedidos

  const resultado = produtos.updateOne(
    { _id: "prod-123", estoque: { $gte: 2 } },
    { $inc: { estoque: -2 } }
  )
  if (resultado.modifiedCount !== 1) {
    throw new Error("estoque insuficiente")
  }

  pedidos.insertOne({
    produtoId: "prod-123",
    quantidade: 2,
    criadoEm: new Date()
  })
}, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } })

sessao.endSession()
```

Repare que a condição `estoque: { $gte: 2 }` está no próprio filtro. A verificação e a escrita acontecem em um único comando atômico sobre o produto, e a transação só garante que o pedido e o estoque andem juntos.

### Exemplo em código — concorrência otimista sem transação

Para muitos casos, não é preciso transação. Um campo de versão no documento impede que uma escrita atrasada sobrescreva outra mais recente.

```javascript
// pedido de exemplo, com versão inicial (cria se não existir)
const pedidoId = ObjectId("6650a1f0c3d2e4b5a6f70003")
db.pedidos.updateOne({ _id: pedidoId }, { $setOnInsert: { status: "pago", versao: 1 } }, { upsert: true })

// Leitura guarda a versão atual
const pedido = db.pedidos.findOne({ _id: pedidoId })

// Escrita só acontece se ninguém alterou o documento desde a leitura
const resultado = db.pedidos.updateOne(
  { _id: pedidoId, versao: pedido.versao },
  { $set: { status: "enviado" }, $inc: { versao: 1 } }
)

if (resultado.modifiedCount === 0) {
  // Conflito: recarregar, reavaliar a regra de negócio e tentar de novo
}
```

Esse padrão é mais barato que transação e funciona bem para atualizações de status, edição de cadastro e controle de estoque com reserva por documento. Ele não resolve invariantes entre documentos diferentes.

### Armadilhas

- **Transação longa.** Cada transação segura recursos de escrita e de snapshot. Uma transação que demora segundos aumenta conflito para todas as outras. O limite padrão de vida de uma transação é de 60 segundos, mas o problema começa muito antes disso.
- **Escrita fora da transação.** Usar `db.collection` em vez da sessão dentro do bloco faz a escrita ficar de fora da transação, sem erro visível.
- **Retentativa sem idempotência.** Um pagamento ou envio de e-mail dentro do bloco será repetido. Efeitos externos ficam fora da transação, ou usam chave de idempotência.
- **Leitura inconsistente sem `readConcern`.** Leituras fora de transação podem ver estados intermediários de outros fluxos. Defina o nível necessário para cada caso (ver Capítulo 21).

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora evita transação: o pedido é um documento só, e o estoque é reservado com `updateOne` condicional. Na Tração, um lojista pede pedidos com vários itens de lojas diferentes, e o estoque precisa ser descontado de forma consistente. A Aurora usa transação curta, com apenas as escritas de estoque e do pedido dentro dela, e mantém o pagamento fora do bloco, com chave de idempotência.

### Para salvar

**"Transação é a última ferramenta de consistência, não a primeira. Mantenha-a curta, idempotente e longe de chamadas externas."**

---

## Capítulo 10 — Segurança não é apenas colocar senha no banco

> Banco exposto é uma das falhas mais comuns em produção, e quase sempre tem a mesma origem: uma configuração que funcionou no ambiente de teste e foi copiada para produção sem revisão. Segurança de banco não é um recurso ligado no final do projeto. É uma série de decisões de topologia, identidade e dados que precisam estar presentes desde o primeiro dia.

### O erro comum

Habilitar autenticação, criar um usuário administrador e considerar o assunto encerrado. A aplicação usa esse mesmo usuário, com todos os privilégios, a partir de um servidor com porta aberta para a internet. Qualquer vazamento de variável de ambiente dá acesso total ao cluster.

### Use cada camada de proteção quando o cenário exigir

- **Identidade:** autenticação obrigatória, com usuários separados por aplicação e por pessoa.
- **Privilégio:** papéis mínimos. A aplicação de pedidos não precisa de permissão para administrar o cluster.
- **Rede:** o banco aceita conexões só das origens conhecidas, por firewall, VPC ou lista de IPs.
- **Transporte:** TLS entre aplicação, banco e membros do replica set.
- **Dados:** campos sensíveis protegidos, com criptografia em repouso e, quando necessário, criptografia no nível do campo.
- **Rastreio:** registro de quem fez o quê, principalmente em ações administrativas.

### Não use quando

- Você acha que proteger a aplicação basta. O banco é um alvo em si, e o acesso direto costuma contornar regras da aplicação.
- Você mantém credenciais em código, em arquivos versionados ou em mensagens de chat.
- A única proteção é "o banco está em uma rede interna". Redes internas também são comprometidas.

### Troca de arquitetura

| Mais controle | Menos controle |
|---------------|----------------|
| Papéis finos exigem mais manutenção e revisão | Um usuário único é simples e perigoso |
| TLS e certificados exigem gestão de validade | Tráfego em texto puro é mais fácil de depurar e mais fácil de interceptar |
| Criptografia no campo limita consultas e índices | Campos em claro permitem consulta livre e vazam em caso de acesso indevido |
| Auditoria consome armazenamento e atenção | Sem auditoria, incidente vira suposição |

### Exemplo em código — usuário de aplicação com papel mínimo

A aplicação de pedidos precisa ler e escrever apenas no banco da loja. Um usuário com `readWrite` restrito a esse banco cumpre a função sem acesso administrativo.

```javascript
// a senha nunca fica no código: em produção, vem do cofre de segredos; no laboratório, de uma variável de ambiente
const passwordFromSecretManager = process.env.SENHA_DE_TESTE

db.getSiblingDB("admin").createUser({
  user: "app-pedidos",
  pwd: passwordFromSecretManager, // vem do cofre de segredos, nunca do código
  roles: [{ role: "readWrite", db: "aurora" }]
})
```

Crie também um usuário administrativo separado, usado apenas por pessoas em operações de emergência, com autenticação forte e registro de uso. A conta da aplicação nunca deve ter papéis como `root` ou `userAdminAnyDatabase`.

### Exemplo em código — configuração de rede e autenticação

Em um arquivo de configuração do servidor, o ponto central é limitar as interfaces de escuta e exigir autenticação. Trechos típicos:

```yaml
net:
  port: 27017
  bindIp: 10.0.12.5        # interface interna, nunca 0.0.0.0 em produção
  tls:
    mode: requireTLS
    certificateKeyFile: /etc/ssl/mongodb.pem
    CAFile: /etc/ssl/ca.pem
security:
  authorization: enabled
```

A combinação de `bindIp` restrito, TLS obrigatório e autorização ativa é o mínimo para um servidor que atende uma aplicação. Em Atlas, boa parte disso vem configurada, mas a lista de IPs e os papéis continuam sendo responsabilidade do time (ver Capítulo 30).

### Dados sensíveis

Nem todo campo precisa do mesmo nível de proteção. Separe os dados em três grupos antes de definir a estratégia:

- **Dado comum:** protegido por rede, autenticação e criptografia em repouso.
- **Dado pessoal:** acessível apenas a papéis que precisam dele, com registro de acesso.
- **Dado sensível (documento, cartão, dado de saúde):** criptografado no nível do campo, com chaves gerenciadas fora do banco. Consultas por esse campo só funcionam com tecnologias específicas, como Queryable Encryption ou criptografia no cliente. Não guarde chaves no mesmo lugar que os dados.

Nunca armazene dados de cartão de crédito em claro. Se o fluxo de pagamento pode ser delegado a um provedor, delegue, e guarde apenas o identificador devolvido por ele.

### Armadilhas

- **Senha em connection string versionada.** Trate a string de conexão como segredo.
- **Porta 27017 aberta na internet.** Ferramentas de varredura encontram isso em minutos.
- **Usuário compartilhado entre serviços.** Quando um serviço vaza, todos ficam expostos e ninguém sabe quem fez o quê.
- **Desligar TLS para "testar".** Esse teste costuma virar produção.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa um único usuário para aplicação, jobs e suporte. Na Tração, um job de relatório com credenciais vazadas em um repositório expõe todos os dados de todos os lojistas. O time separa usuários por serviço, com papel mínimo, restringe a rede ao servidor de aplicação e move as senhas para um cofre de segredos. A rotação de credencial passa a ser um procedimento com ensaio, não um evento de pânico.

### Para salvar

**"Autenticação é a porta. Papel mínimo, rede restrita e rastreio são as paredes. Só a porta não protege a casa."**

---

## Capítulo 11 — Backup que nunca foi restaurado não é backup

> Backup é uma hipótese. Ele só vira fato quando uma restauração completa acontece em ambiente isolado, dentro de um tempo conhecido, e os dados restaurados passam em uma verificação. Muitos times descobrem que o backup não funciona no dia em que mais precisam dele.

> 🧪 **Laboratório relacionado:** lab-08 — Backup e restauração

### O erro comum

Configurar um job de `mongodump` que roda toda noite, verificar que o arquivo foi gerado e considerar o assunto resolvido. Nunca se testa a restauração, nunca se mede quanto tempo ela leva e nunca se confere se o arquivo está completo. Em um incidente, a equipe descobre que o dump está corrompido, que a retenção expirou ou que a restauração leva dez horas, quando o negócio aguenta duas.

### Use cada estratégia de backup quando ela couber

- **Dump lógico (`mongodump` / `mongorestore`):** dados pequenos a médios, migração entre versões, backup seletivo por coleção. Ruim para volumes grandes, porque é lento para gerar e restaurar.
- **Snapshot do sistema de arquivos:** volumes grandes, com suporte do armazenamento ou do provedor. Exige coordenação para garantir consistência, e a restauração depende da infraestrutura.
- **Backup contínuo com ponto no tempo (gerenciado):** quando o negócio precisa de RPO baixo, com restauração para qualquer instante dentro da janela de retenção. Normalmente disponível em Atlas.

### Não use quando

- Você só tem uma estratégia e nenhuma restauração testada. Uma estratégia sem teste não conta.
- O backup fica na mesma conta, na mesma região e com as mesmas credenciais do cluster de produção. Um incidente de segurança pode levar tudo junto.
- A retenção é menor que o tempo em que o problema pode ser descoberto. Um erro de lógica descoberto dois meses depois exige backup de dois meses atrás.

### Troca de arquitetura

| Dump lógico | Snapshot | Contínuo com ponto no tempo |
|-------------|----------|-----------------------------|
| Simples e portátil entre versões | Rápido para volumes grandes | Restauração em qualquer instante |
| Lento em volumes grandes | Depende da infraestrutura e de coordenação | Custo maior e dependência do provedor |
| Consistência precisa de `--oplog` ou snapshot lógico | Consistência depende de quiescência correta | Consistência garantida pelo mecanismo gerenciado |
| Restaurar exige espaço e tempo proporcionais ao dado | Restaurar exige infraestrutura compatível | Restaurar é uma operação do provedor |

RPO (quanto dado você aceita perder) e RTO (quanto tempo aceita ficar fora do ar) devem vir do negócio, não da ferramenta. Escolha a estratégia para cumprir esses números.

### Exemplo em código — dump consistente e comprimido

O `mongodump` com `--oplog` captura as alterações feitas durante o dump, o que dá consistência a um ponto no tempo em um replica set. Com `--archive` e `--gzip`, o resultado é um único arquivo.

```bash
mongodump \
  --uri "mongodb://backup-user@10.0.12.5:27017/?replicaSet=rs0&tls=true" \
  --oplog \
  --gzip \
  --archive=/backups/aurora-$(date +%Y%m%d-%H%M).archive.gz
```

Duas observações. O `--oplog` só funciona em replica set. E o usuário de backup deve ter apenas os papéis necessários para leitura, sem acesso de escrita.

### Exemplo em código — restauração em ambiente isolado

A restauração é a parte que precisa de ensaio. O comando abaixo restaura em um cluster de teste, não no de produção.

```bash
mongorestore \
  --uri "mongodb://restore-test@10.0.99.5:27017/?tls=true" \
  --gzip \
  --archive=/backups/aurora-20261201-0300.archive.gz \
  --oplogReplay
```

Rode sempre em um cluster de teste, nunca apontando para o de produção. A opção `--dryRun` executa a restauração sem importar dados e devolve um resumo; combine com `--verbose` para ver cada coleção que seria restaurada. Ela ajuda a detectar erros antes da restauração real, mas não substitui o teste completo. Depois da restauração, rode verificações: contagem por coleção comparada com a origem no momento do backup, uma consulta de negócio conhecida, e a validação de índices.

### Teste de restauração como rotina

Um teste de restauração útil tem quatro partes, que devem ser registradas em uma planilha ou ticket:

1. **Data e origem do backup testado.**
2. **Tempo total da restauração**, medido de ponta a ponta, incluindo a criação dos índices.
3. **Verificação de integridade**: contagens, amostras e uma consulta de negócio.
4. **Resultado**: o tempo atende o RTO? Se não, qual o gargalo?

Faça esse teste pelo menos uma vez por trimestre, e sempre depois de mudança de versão ou de volume significativo. O tempo de restauração não cresce só com o volume: índices, rede e disco entram na conta. Por isso, medir de novo é mais confiável do que estimar pela proporção de dados.

### Armadilhas

- **Backup sem índice restaurado.** Restaurar dados sem recriar índices pode deixar a aplicação lenta por horas.
- **Credencial de backup com privilégio excessivo.** Quem faz backup não precisa administrar o cluster.
- **Retenção sem cópia fora do cluster.** Um backup que falha junto com o banco não protege nada.
- **Ignorar erro silencioso.** Um `mongodump` que termina com aviso de coleção ignorada gera um backup incompleto sem falha aparente.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora faz `mongodump` diário e guarda os arquivos no mesmo bucket do servidor. Na Tração, um erro de deploy apaga um campo de todos os pedidos de uma semana. A equipe descobre que a retenção é de sete dias, que nenhuma restauração foi testada e que o tempo estimado é de seis horas. A Aurora passa a usar backup contínuo com ponto no tempo, copia os backups para outra região com credenciais separadas e agenda um teste de restauração mensal, com RTO medido.

### Para salvar

**"Backup não é o arquivo. É a restauração que você já fez, cronometrou e verificou."**

---

## Capítulo 12 — Operação contínua: cache, conexões e profiler

> Muitas quedas de performance não vêm de uma consulta ruim. Vêm de conexões demais, de um cache de memória que não cabe mais no servidor ou de um replica secundário atrasado que ninguém estava olhando. Operar bem é acompanhar esses sinais antes que virem incidente.

> 🧪 **Laboratório relacionado:** lab-07 — Consistência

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

---

# PARTE 5 — MongoDB preparado para o futuro

## Capítulo 13 — Recursos que desbloqueiam novos produtos

> Alguns recursos do MongoDB mudam o que o produto consegue fazer, não só como ele faz o que já faz. Change streams permitem reagir a cada alteração em tempo real. Busca vetorial abre recomendação por semelhança. Séries temporais tornam telemetria barata. Cada um tem custo e pré-requisito. Esta parte do guia serve para decidir quando vale adotar, não para encantar com a lista.

> 🧪 **Laboratório relacionado:** lab-06 — Change streams

### O erro comum

Adotar um recurso porque ele é novo ou porque apareceu em uma palestra, sem um produto que precise dele. O resultado é uma peça a mais para operar, com dono incerto e nenhuma métrica que mostre que valeu a pena. O erro inverso é reconstruir na aplicação, com polling e tabelas de controle, algo que o banco já sabe fazer.

### Use recursos avançados quando resolvem um problema que você já tem

- **Change streams:** a aplicação precisa reagir a mudanças de dados sem consultar a coleção em loop. Exemplos: atualizar um índice de busca, notificar outro serviço, invalidar um cache.
- **Busca vetorial:** a funcionalidade exige similaridade semântica e precisa filtrar pelos mesmos documentos do catálogo (ver Capítulo 5).
- **Séries temporais:** o volume é alto, com escrita sequencial e consulta por intervalo de tempo (ver Capítulo 8).
- **Criptografia no nível do campo:** há dado sensível que precisa ser consultável, ou que não pode ser lido nem por quem administra o banco.

### Não use quando

- O problema é de um único processo e não há outro consumidor. Uma fila em memória ou um evento local resolvem sem a complexidade de um stream.
- A reação precisa ser transacional com a escrita original, e o consumidor é outro sistema. Nesse caso, o padrão de outbox costuma ser mais seguro (ver Capítulo 19).
- O time não consegue operar o recurso. Recurso sem operação vira falha silenciosa.

### Troca de arquitetura

| Change streams | Polling na aplicação |
|----------------|----------------------|
| Reação quase imediata a cada alteração | Latência igual ao intervalo de consulta |
| Exige replica set ou cluster sharded | Funciona em qualquer topologia |
| Depende de retomada correta com token | Simples de implementar, difícil de escalar |
| Carga proporcional às mudanças | Carga proporcional à frequência do polling, mesmo sem mudanças |
| Pode perder eventos se o oplog estourar antes da retomada | Não perde eventos, mas pode repetir leituras |

### Exemplo em código — change stream com retomada

Um consumidor que reage a mudanças de pedidos precisa guardar o token de retomada, para continuar de onde parou depois de uma queda. Sem isso, reinícios geram lacunas.

```javascript
// stubs de exemplo: `processar` e `guardarToken` são do seu sistema,
// e `tokenGuardado` vem do armazenamento onde o token foi salvo
const processar = (evento) => print(`processado: ${evento.operationType}`)
const guardarToken = (token) => {}
const tokenGuardado = null

const fluxo = db.pedidos.watch(
  [
    { $match: { operationType: { $in: ["insert", "update"] } } }
  ],
  { fullDocument: "updateLookup" }
)

while (fluxo.hasNext()) {
  const evento = fluxo.next()
  // processa o evento de forma idempotente
  processar(evento)
  // guarda evento._id como token para retomar depois
  guardarToken(evento._id)
}

// Ao reiniciar, abra o stream a partir do último token guardado
// (o pipeline é o mesmo array de $match usado acima)
const fluxoRetomado = db.pedidos.watch(
  [{ $match: { operationType: { $in: ["insert", "update"] } } }],
  { fullDocument: "updateLookup", resumeAfter: tokenGuardado }
)
```

Três pontos de atenção. Primeiro, o consumidor precisa ser idempotente, porque um reinício pode reentregar eventos. Segundo, o `$match` no pipeline reduz o tráfego e o trabalho do consumidor. Terceiro, o oplog tem tamanho limitado: se o consumidor ficar parado por tempo maior que a janela do oplog, o token deixa de ser válido e o consumidor precisa de uma recarga completa.

### Exemplo em código — criptografia no nível do campo

Para um campo como CPF do comprador, a criptografia no cliente impede que administradores leiam o dado, mesmo com acesso ao banco. Os detalhes de configuração dependem do driver e do provedor de chaves, e não cabem neste capítulo. O princípio é este: a chave não fica no banco.

```javascript
// Conceito: o campo chega ao banco já cifrado pelo driver
// { nome: "Ana", cpf: <Binary cifrado> }
// A aplicação decifra com uma chave que vive fora do cluster
```

Consulta por campo cifrado exige um mecanismo específico, como Queryable Encryption, e tem limitações de tipo de consulta. Antes de adotar, confirme quais consultas o produto precisa e se elas são suportadas na versão que você usa.

### Armadilhas

- **Adotar sem o pré-requisito.** Change streams não funcionam em um servidor standalone. Verifique a topologia antes de planejar.
- **Consumidor não idempotente.** Reentrega é normal. Processar duas vezes o mesmo pagamento é um incidente.
- **Oplog pequeno.** Em volumes altos, a janela de retomada pode ser de horas. Dimensione e monitore.
- **Recurso novo sem plano de operação.** Quem vai olhar quando o consumidor atrasar?

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time de busca precisa atualizar o índice do Atlas Search quando um produto muda de preço. Antes, o job fazia varredura a cada cinco minutos. A Aurora troca o job por um change stream com `$match` em `update` de produtos, com token guardado a cada lote processado. A latência de atualização cai de minutos para segundos, e a Aurora mede o atraso do consumidor como métrica de operação.

### Para salvar

**"Um recurso novo só vale quando resolve um problema que você já mediu. Antes de adotar, descubra quem opera."**

---

# PARTE 6 — O mapa de decisões de arquitetura

## Capítulo 14 — Monólito modular vs. microsserviços

> Essa decisão parece sobre banco, mas quase sempre é sobre o time. Microsserviços resolvem problemas de organização e escala de equipes, e criam problemas de consistência, observabilidade e operação. Um monólito bem modularizado com MongoDB costuma ser a escolha certa por mais tempo do que os times imaginam.

### O erro comum

Dividir em serviços antes de existir fronteira de domínio clara, e acabar com serviços que compartilham o mesmo banco, se chamam em cadeia e não podem ser implantados separadamente. É um monólito distribuído: todo o custo de rede, sem nenhum dos ganhos de independência.

### Use monólito modular quando

- O time tem menos de algumas dezenas de pessoas e trabalha no mesmo produto.
- As fronteiras de domínio ainda estão mudando, o que é normal em produtos em descoberta.
- Transações entre entidades são frequentes e a consistência forte importa mais que a independência de deploy.
- A operação tem pouca capacidade de manter muitos componentes.

### Use microsserviços quando

- Há times autônomos com domínios estáveis e donos claros.
- Partes do sistema têm perfis de carga, requisitos de disponibilidade ou de tecnologia muito diferentes.
- O custo de coordenar deploys entre times já é maior que o custo de operar serviços separados.

### Não use quando

- A motivação é "escala" sem métrica. Um monólito bem feito escala horizontalmente muito além do que a maioria dos produtos precisa.
- Não há observabilidade, plantão e automação de deploy. Microsserviços sem isso multiplicam o incidente.
- O objetivo é usar uma tecnologia da moda. Ela não é critério.

### Troca de arquitetura

| Monólito modular | Microsserviços |
|------------------|----------------|
| Transação local entre módulos, com banco único | Consistência entre serviços por saga ou evento |
| Deploy único, mais simples de coordenar | Deploy independente, com versionamento de contratos |
| Depuração com uma única visão de logs | Rastreamento distribuído obrigatório |
| Fronteiras por convenção e revisão de código | Fronteiras por rede, mais rígidas e mais caras de mudar |
| Menos infraestrutura para operar | Cada serviço com pipeline, monitoramento e plantão |

A modularidade é o que você pode fazer hoje sem pagar o custo de distribuir. Dentro do monólito, cada módulo tem coleções próprias, interface explícita e nenhuma consulta direta às coleções de outro módulo.

### Exemplo em código — fronteira dentro do monólito

Um módulo de pedidos expõe funções e não deixa outros módulos consultarem diretamente a coleção de pedidos.

```javascript
// modulos/pedidos/index.js — interface pública do módulo
export async function buscarPedidosDoLojista(tenantId, { limite = 20 } = {}) {
  return db.collection("pedidos")
    .find({ tenantId })
    .sort({ criadoEm: -1 })
    .limit(limite)
    .toArray()
}
// Outros módulos chamam buscarPedidosDoLojista, nunca db.collection("pedidos")
```

Essa disciplina é barata e preserva a opção de extrair o módulo depois, quando houver motivo real.

> **Caso contínuo — Aurora Marketplace.** No MVP e na Tração, a Aurora é um monólito modular com módulos de catálogo, pedidos, pagamentos e busca, todos sobre o mesmo cluster MongoDB, com coleções próprias por módulo. A extração de um serviço só acontece quando o módulo de busca passa a ter carga, release e time independentes, e isso é tratado no capítulo 15.

### Armadilhas

- **Módulo que consulta a coleção de outro.** Dentro do monólito, a fronteira só vale se nenhum módulo lê ou escreve as coleções de outro. É o primeiro acordo que se quebra com pressa, e o custo aparece na extração.
- **Fronteira só no nome da pasta.** Módulos sem interface explícita viram acoplamento de código. Quando for preciso extrair um serviço, o acoplamento acumulado é o que custa.
- **Extração antes da hora.** Separar um módulo em serviço sem dono, sem métricas e sem plantão cria incidentes distribuídos, mais difíceis de diagnosticar que o problema original.

### Para salvar

**"Divida pela fronteira do domínio e pela necessidade do time, não pela vontade de escalar. Um módulo bem separado é o melhor ponto de partida para um serviço."**

---

## Capítulo 15 — Banco compartilhado vs. banco por serviço

> Quando um sistema é dividido em serviços, a pergunta seguinte é onde cada um guarda seus dados. Banco compartilhado parece atalho e costuma virar acoplamento invisível. Banco por serviço dá independência, mas transfere para a aplicação a consistência entre serviços. Não existe opção gratuita, existe a opção cujo custo o time consegue pagar.

> 🧪 **Laboratório relacionado:** lab-10 — Multi-tenancy

### O erro comum

Criar serviços separados que leem e escrevem nas mesmas coleções. Quando uma coleção muda de formato, todos os serviços quebram juntos, e ninguém sabe quem depende de quê. A independência prometida desaparece no primeiro deploy.

### Use banco compartilhado quando

- Os módulos são do mesmo time e do mesmo deploy, mesmo que estejam em pastas separadas.
- Há consultas que cruzam dados de vários domínios com frequência e precisam de consistência imediata.
- A operação é pequena e o custo de manter vários clusters não se justifica.

### Use banco por serviço quando

- Cada serviço tem time, ciclo de release e dono de dados próprios.
- Os dados de um serviço não devem ser alterados por outro, por regra de negócio ou de segurança.
- A falha de um serviço não pode derrubar o banco de outro.

### Não use quando

- Você cria banco por serviço só para seguir um diagrama. Sem dono de dados, o isolamento é teatro.
- Você compartilha banco entre serviços e diz que eles são independentes. Essa combinação é a pior das duas.

### Troca de arquitetura

| Banco compartilhado | Banco por serviço |
|---------------------|-------------------|
| Consultas cruzadas simples, com `$lookup` ou junções na aplicação | Cruzamento exige chamada entre serviços ou cópia de dados |
| Transação única entre domínios | Consistência entre serviços por evento ou saga |
| Mudança de schema afeta vários consumidores | Contrato entre serviços precisa ser versionado |
| Um cluster para operar | Vários clusters, ou bancos lógicos com isolamento de papéis |
| Custo menor no início | Custo de operação e de duplicação maior |

No MongoDB, há um meio-termo: bancos lógicos separados dentro do mesmo cluster, com usuários e papéis distintos por serviço. Ele isola acesso sem multiplicar a operação. Não isola recursos de hardware, então a carga ainda precisa ser planejada.

### Exemplo em código — isolamento por usuário e banco

```javascript
// a senha nunca fica no código: em produção, vem do cofre de segredos; no laboratório, de uma variável de ambiente
const passwordFromSecretManager = process.env.SENHA_DE_TESTE

const admin = db.getSiblingDB("admin")
admin.createUser({
  user: "svc-pagamentos",
  pwd: passwordFromSecretManager,
  roles: [{ role: "readWrite", db: "pagamentos" }]
})

admin.createUser({
  user: "svc-catalogo",
  pwd: passwordFromSecretManager,
  roles: [{ role: "readWrite", db: "catalogo" }]
})
```

Com isso, o serviço de catálogo não consegue ler nem escrever no banco de pagamentos, mesmo que a aplicação tenha um bug. O isolamento de acesso não depende de disciplina de código.

### Exemplo em código — cópia de dado por evento

Quando o serviço de pedidos precisa exibir o nome do produto, ele pode manter uma cópia local, atualizada por evento. A cópia é um snapshot de leitura, não uma fonte de verdade.

```javascript
// Serviço de pedidos: consumidor de eventos de produto
async function aoProdutoAtualizado(evento) {
  try {
    await db.collection("produtosLocais").updateOne(
      { _id: evento.produtoId, versao: { $lt: evento.versao } },
      { $set: { nome: evento.nome, versao: evento.versao } },
      { upsert: true }
    )
  } catch (erro) {
    // Evento atrasado: o documento já existe com versão mais nova,
    // então o upsert tenta inserir de novo e falha com chave duplicada.
    if (erro.code !== 11000) throw erro
  }
}
```

A condição `versao: { $lt }` impede que um evento atrasado sobrescreva uma atualização mais nova. Sem o tratamento do erro 11000, o evento atrasado derrubaria o consumidor, e isso é um erro difícil de achar depois.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o serviço de pagamentos sai do monólito e ganha banco próprio, com usuário dedicado. O catálogo mantém o cluster compartilhado com pedidos, mas com papéis separados. Pedidos guardam uma cópia de nome e preço do produto, atualizada por evento, e o histórico de compra nunca depende do catálogo atual.

### Armadilhas

- **Dois serviços, um usuário.** Usar a mesma credencial de banco em serviços diferentes anula o isolamento de acesso. O exemplo acima mostra um usuário por serviço, com papel restrito ao próprio banco.
- **Cópia de dado sem contrato.** Um serviço que copia dados de outro, sem contrato versionado e sem dono da cópia, vira uma segunda fonte da verdade que diverge em silêncio.
- **Cluster compartilhado sem limite.** Bancos lógicos separados ainda disputam memória, CPU e cache do mesmo cluster, como o capítulo 5 mostrou. Isolamento de acesso não é isolamento de recurso.

### Para salvar

**"Dado tem dono. Compartilhar banco sem compartilhar dono gera acoplamento. Separar banco sem separar dono gera custo sem ganho."**

---

## Capítulo 16 — Embed vs. reference: matriz de decisão

> O capítulo 2 explicou o raciocínio por trás de embed e reference. Este capítulo transforma o raciocínio em uma matriz que o time pode aplicar em revisão de modelo, com perguntas objetivas e uma decisão registrada.

> 🧪 **Laboratório relacionado:** lab-02 — Embed vs. reference

### O erro comum

Decidir embed ou reference pela aparência da estrutura, sem olhar a cardinalidade, o padrão de escrita e a vida útil do dado. O mesmo time que embute tudo em um sprint referencia tudo no seguinte, e o modelo vira uma colcha de retalhos que ninguém consegue explicar.

### Como usar a matriz

Responda as sete perguntas para cada relação entre duas entidades. Cada resposta aponta para embed (E) ou reference (R). A maioria das relações tem resposta clara. Quando houver empate, registre a decisão em um ADR, usando o template de `templates/adr-template.md`.

| # | Pergunta | Se sim | Se não |
|---|----------|--------|--------|
| 1 | O filho é sempre lido junto com o pai? | E | R |
| 2 | O número de filhos tem teto conhecido e baixo? | E | R |
| 3 | O filho tem o mesmo ciclo de vida do pai? | E | R |
| 4 | O filho é atualizado com frequência, independente do pai? | R | E |
| 5 | O mesmo filho aparece em muitos pais? | R | E |
| 6 | O pai tende a crescer sem limite por causa do filho? | R | E |
| 7 | Você precisa de atomicidade entre pai e filho em uma escrita? | E | R |

Se o filho precisa ser lido sozinho com frequência, a pergunta 1 pode ser não e a resposta é R, mesmo que as outras apontem para E. Consultas independentes têm peso.

### Não use quando

- **O padrão de acesso ainda não está descrito.** Sem saber quais consultas a relação vai receber, as sete perguntas viram palpite. Mapeie as consultas primeiro.
- **A resposta vem do hábito.** "Sempre embutimos" não é critério. Se as perguntas 4 ou 5 respondem sim, a relação pede reference, mesmo que as outras apontem para embed.

### Troca de arquitetura

| Embed | Reference |
|-------|-----------|
| Uma leitura traz tudo | Leitura exige junção ou consultas adicionais |
| Atomicidade natural no documento | Atomicidade exige transação entre documentos |
| Duplicação e snapshot são naturais | Consistência em um lugar, com custo de junção |
| Crescimento do pai é risco | Crescimento distribuído, com mais índices |
| Migração toca o documento inteiro | Migração toca só a coleção do filho |

### Exemplo em código — a mesma relação em duas formas

Relação entre um lojista e os cupons de desconto que ele cria. Cupons têm cardinalidade alta, vida própria e são consultados pelo código, não pelo lojista. A matriz aponta para R.

```javascript
// Lojista: sem cupons embutidos
db.lojistas.insertOne({ _id: "loja-42", nome: "Loja 42" })

// Cupom: referência ao lojista, consultável por código
db.cupons.createIndex({ codigo: 1 }, { unique: true })
db.cupons.insertOne({
  codigo: "NATAL10",
  lojistaId: "loja-42",
  percentual: 10,
  validoAte: new Date("2026-12-31")
})
```

Já o endereço de entrega de um pedido tem cardinalidade baixa, é lido junto com o pedido e é um snapshot. A matriz aponta para E.

```javascript
db.pedidos.insertOne({
  _id: "pedido-9001",
  lojistaId: "loja-42",
  entrega: { rua: "Rua A, 100", cidade: "São Paulo", cep: "01000-000" },
  criadoEm: new Date()
})
```

### Armadilhas

- **Embed de um filho compartilhado.** Atualizar uma categoria embutida em milhares de produtos é uma migração disfarçada de escrita.
- **Reference sem índice.** Referência sem índice no campo de ligação vira varredura a cada consulta.
- **Matriz usada como ritual.** Responder as perguntas sem olhar o padrão de acesso real gera respostas erradas com aparência de método.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora embute endereços e itens de pedido, e referencia produtos. Na Tração, os cupons, que antes ficavam dentro do lojista, passam a ser referenciados, porque o checkout consulta o cupom pelo código, independentemente do lojista. A decisão foi registrada em ADR, com a matriz anexada.

### Para salvar

**"Embed é uma decisão sobre o que o pai precisa carregar. Reference é uma decisão sobre o que o filho precisa viver sozinho."**

---

## Capítulo 17 — Cache local vs. TTL collection vs. Redis

> O capítulo 3 mostrou quando o MongoDB com TTL resolve o cache. Este capítulo coloca lado a lado as três opções que um time costuma considerar, para decidir com critérios e não por hábito.

> 🧪 **Laboratórios relacionados:** lab-03 — TTL e cache, lab-13 — Cache local, TTL e Redis

### O erro comum

Escolher a ferramenta pelo que a equipe conhece, não pelo tipo de dado e pela tolerância a desatualização. O cache local fica divergente entre instâncias, a TTL collection vira fonte de verdade sem ninguém perceber, e o Redis entra como segunda fonte de dados sem dono de invalidação.

### Use cache local (em memória do processo) quando

- O dado é pequeno, muda pouco e pode ficar divergente entre instâncias por alguns segundos ou minutos.
- A latência precisa ser de microssegundos e a leitura é muito frequente, como configuração de feature flags.
- Não há necessidade de compartilhar o cache entre processos.

### Use TTL collection (MongoDB) quando

- O dado é derivado e pode ser recalculado, com expiração aproximada aceitável.
- O volume de leitura é moderado e o cluster já tem folga.
- Você quer manter a operação em uma única tecnologia.

### Use Redis quando

- A carga de leitura é muito alta e o cache precisa absorver pico sem pressionar o banco de origem.
- Você precisa de estruturas específicas: contadores atômicos, listas, conjuntos ordenados, pub/sub.
- Há necessidade de expiração precisa, por chave, em segundos exatos.

### Não use quando

- **Cache local:** o dado precisa ser o mesmo em todas as instâncias, ou a invalidação precisa ser imediata.
- **TTL collection:** o cache precisa de latência muito baixa, ou a leitura é tão frequente que o cluster não aguenta.
- **Redis:** você não tem uma estratégia clara de invalidação, ou o cache é o único lugar onde o dado existe.

### Troca de arquitetura

| Cache local | TTL collection | Redis |
|-------------|----------------|-------|
| Menor latência | Latência de MongoDB | Latência muito baixa |
| Divergente entre instâncias | Consistente no cluster | Consistente no cluster Redis |
| Sem operação extra | Sem operação extra | Mais uma peça para operar |
| Perde tudo ao reiniciar | Persiste até a expiração | Persiste conforme configuração |
| Expiração por processo | Expiração aproximada | Expiração por chave, precisa |

### Exemplo em código — invalidação com versão

Para evitar que o cache sirva dado antigo depois de uma escrita, guarde uma versão junto com o dado e compare antes de usar. Vale para qualquer das três opções.

```javascript
// Leitura com cache: se a versão cacheada for antiga, busca de novo
async function obterProduto(id) {
  const cacheado = await cache.get(`produto:${id}`)
  const versaoAtual = await db.collection("produtos").findOne(
    { _id: id },
    { versao: 1 }
  )
  if (cacheado && cacheado.versao === versaoAtual.versao) {
    return cacheado
  }
  const produto = await db.collection("produtos").findOne({ _id: id })
  await cache.set(`produto:${id}`, produto, { ttl: 600 })
  return produto
}
```

O exemplo consulta o banco a cada leitura para comparar a versão, o que anula parte do ganho do cache. Use esse padrão quando a consistência importa mais que a economia de uma consulta. Para casos em que a desatualização de alguns segundos é aceitável, dispense a comparação e confie no TTL.

### Armadilhas

- **Cache sem TTL.** Dado obsoleto fica para sempre, e o time só descobre quando alguém reclama.
- **Miss em massa.** Quando o cache expira para muitas chaves ao mesmo tempo, todas as requisições vão para o banco de origem. Espalhe as expirações com um desvio aleatório.
- **Duas fontes de verdade.** Cache que vira a única cópia de um dado é banco de dados sem as garantias de um banco.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa cache local para a configuração de temas dos lojistas, que muda raramente. Na Tração, o catálogo usa TTL collection, como no capítulo 3. Quando o pico de leitura de produtos em campanhas passa a pressionar o cluster, o time mede e adiciona Redis só para os produtos mais acessados, com invalidação por evento de atualização.

### Para salvar

**"Escolha o cache pelo que acontece quando ele mente. Se a mentira é aceitável por segundos, o cache local basta. Se não é, invalide com dono."**

---

## Capítulo 18 — View vs. materialized view vs. coleção de leitura

> Quando uma consulta de leitura fica cara, a tentação é reescrever a agregação ou adicionar um índice. Às vezes a resposta certa é mudar quando e onde o cálculo acontece. Views, views materializadas e coleções de leitura são três formas de fazer isso, com garantias de atualidade muito diferentes.

> 🧪 **Laboratório relacionado:** lab-16 — View e view materializada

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

---

## Capítulo 19 — Change streams vs. lógica na aplicação vs. fila assíncrona

> Quando uma escrita precisa disparar outra ação, há três caminhos comuns: a própria aplicação chama o próximo passo, um change stream reage à alteração no banco, ou a escrita publica uma mensagem em uma fila. Cada um desloca a garantia de entrega para um lugar diferente. Escolher mal significa perder eventos ou duplicá-los sem perceber.

> 🧪 **Laboratórios relacionados:** lab-06 — Change streams, lab-11 — Outbox e idempotência, lab-14 — Outbox com broker real

### O erro comum

Colocar a chamada ao próximo serviço logo depois do `insertOne`, sem nenhuma garantia de que as duas coisas aconteçam juntas. Se a aplicação cair entre as duas linhas, o pedido existe e a notificação não. O inverso também acontece: publicar o evento antes de gravar, e o consumidor processa algo que nunca foi persistido.

### Use lógica na aplicação quando

- A ação é local, síncrona e faz parte do mesmo fluxo de requisição.
- Falhar a ação deve falhar a requisição inteira, e o usuário precisa saber.
- Não há outro consumidor interessado na mudança.

### Use change streams quando

- Um processo separado precisa reagir a mudanças de dados, e não a uma ação específica da aplicação.
- Vários consumidores querem os mesmos eventos de mudança.
- Você aceita o acoplamento ao formato dos documentos, porque o consumidor lê o banco.

### Use fila assíncrona com padrão de outbox quando

- A ação envolve sistemas externos com latência e falha próprias, como e-mail, gateway de pagamento ou ERP.
- Você precisa de controle de reentrega, ordem por chave e tratamento de mensagens com erro.
- O evento precisa ser um contrato público, independente do formato interno do banco.

### Não use quando

- **Lógica na aplicação:** a ação pode demorar ou falhar independentemente da escrita, e o usuário não deve esperar por ela.
- **Change stream:** o consumidor é um sistema externo que não deve conhecer o schema do banco.
- **Fila:** o time não consegue operar a fila, nem tratar mensagens repetidas.

### Troca de arquitetura

| Lógica na aplicação | Change stream | Fila com outbox |
|---------------------|---------------|-----------------|
| Simples e local | Reage a qualquer mudança no banco | Desacopla o consumidor do schema |
| Perde a ação se a aplicação cair no meio | Não perde se o token for guardado | Não perde se o outbox for gravado na mesma transação |
| Falha na ação pode falhar a requisição | Falha no consumidor não afeta a escrita | Falha no consumidor não afeta a escrita |
| Acoplamento alto ao fluxo | Acoplamento ao formato dos documentos | Acoplamento ao contrato do evento |
| Sem infraestrutura extra | Exige replica set | Exige fila e consumidor |

### Exemplo em código — padrão de outbox

A escrita do pedido e o registro do evento acontecem na mesma transação. Um processo separado lê a coleção de outbox e publica na fila. Assim, ou os dois são gravados, ou nenhum.

```javascript
const sessao = db.getMongo().startSession()
sessao.withTransaction(() => {
  const banco = sessao.getDatabase("aurora")

  banco.pedidos.insertOne({
    _id: "pedido-9001",
    status: "pago",
    total: NumberDecimal("159.80"),
    criadoEm: new Date()
  })

  banco.outbox.insertOne({
    tipo: "pedido.pago",
    pedidoId: "pedido-9001",
    publicadoEm: null,
    criadoEm: new Date()
  })
})
sessao.endSession()
```

O publicador lê os registros com `publicadoEm: null`, envia para a fila e marca como publicados. Se ele cair depois de publicar e antes de marcar, a mensagem será enviada de novo, por isso o consumidor precisa ser idempotente.

### Armadilhas

- **Publicar antes de gravar.** Evento de algo que não existe é um bug que aparece só em produção.
- **Consumidor sem idempotência.** Reentrega é normal em qualquer fila com garantia de pelo menos uma entrega.
- **Outbox sem limpeza.** A coleção cresce sem limite se os registros publicados não forem arquivados ou removidos.
- **Change stream como fila de trabalho.** Ele não tem controle de tentativas por mensagem nem dead letter queue. Use-o para reação a dado, não para tarefas com retentativa complexa.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora precisa notificar o ERP de cada lojista quando um pedido é pago. Uma primeira versão chama o ERP direto no fluxo do checkout, e falhas do ERP derrubam pagamentos. A Aurora migra para o padrão de outbox: a escrita do pedido e o evento ficam na mesma transação, um publicador envia para a fila e um consumidor entrega ao ERP com retentativa e idempotência pelo identificador do pedido.

### Para salvar

**"Quem precisa saber do evento deve recebê-lo mesmo que o consumidor esteja fora. Grave o evento junto com o dado e trate a entrega como algo que pode se repetir."**

---

## Capítulo 20 — Transação síncrona vs. processamento assíncrono

> Toda operação de negócio tem um trecho que precisa acontecer agora e um trecho que pode acontecer depois. Confundir os dois é uma das causas mais comuns de checkout lento e de pagamento que trava por causa de um serviço de e-mail. A decisão não é técnica: é sobre quanto o usuário precisa esperar e quanto o negócio precisa garantir.

> 🧪 **Laboratórios relacionados:** lab-07 — Consistência, lab-11 — Outbox e idempotência, lab-14 — Outbox com broker real

### O erro comum

Colocar tudo no mesmo fluxo síncrono: validar estoque, cobrar, gerar nota fiscal, enviar e-mail, atualizar o painel e notificar o parceiro. A requisição demora, qualquer passo lento vira timeout, e o usuário clica de novo, duplicando o pedido. O outro extremo também existe: tornar assíncrono até o que precisa de resposta imediata, e o usuário fica sem saber se o pedido foi aceito.

### Use transação síncrona quando

- O invariante precisa ser verdadeiro antes de responder ao usuário. Por exemplo, o estoque reservado e o pedido criado.
- A falha de qualquer passo precisa desfazer os outros, e o usuário deve saber do resultado.
- O trecho é curto, com poucas escritas no banco e nenhuma chamada externa lenta.

### Use processamento assíncrono quando

- O efeito pode acontecer depois sem prejudicar o usuário: e-mail, nota fiscal, atualização de painel, sincronização com parceiro.
- O efeito depende de sistemas externos com latência ou falha própria.
- Um atraso de segundos ou minutos não muda o resultado de negócio.

### Não use quando

- **Síncrono:** o trecho inclui chamadas externas, cálculos longos ou esperas de outro usuário. Nenhum desses deve estar dentro de uma transação.
- **Assíncrono:** o usuário precisa de uma confirmação que só existe depois do processamento. Nesse caso, responda com um estado "em processamento" e forneça um jeito de consultar o resultado.

### Troca de arquitetura

| Síncrono | Assíncrono |
|----------|------------|
| Resposta com resultado final | Resposta com estado intermediário |
| Falha desfaz tudo, com feedback imediato | Falha exige compensação ou retentativa |
| Latência soma todos os passos | Latência da requisição é só a parte crítica |
| Simples de entender e depurar | Exige rastreamento de estado e reprocessamento |
| Transação longa pressiona o banco | Transação curta, com efeitos fora do banco |

### Exemplo em código — separar o crítico do que pode esperar

No checkout, o estoque e o pedido precisam estar consistentes antes de responder. O e-mail e a nota fiscal não.

```javascript
async function finalizarCheckout(carrinho) {
  // Síncrono: consistência imediata
  const pedido = await reservarEstoqueECriarPedido(carrinho)

  // Assíncrono: depois da resposta, com registro para reprocessar
  await db.collection("tarefas").insertOne({
    tipo: "enviar-confirmacao",
    pedidoId: pedido._id,
    status: "pendente",
    criadoEm: new Date()
  })

  return { pedidoId: pedido._id, status: "aceito" }
}
```

A tarefa registrada no banco é o que permite reprocessar caso o envio falhe. Sem esse registro, o e-mail some e ninguém sabe.

### Exemplo em código — estado intermediário visível

Para operações que levam tempo, devolva um identificador e permita consulta de estado. O usuário sabe que a requisição foi aceita, mesmo sem resultado final.

```javascript
// id de exemplo de uma operação já aceita
const operacaoId = ObjectId("6650a1f0c3d2e4b5a6f70004")

// Resposta imediata ao cliente, dentro do handler da requisição
function responderAceite(operacao) {
  return { operacaoId: operacao._id, status: "processando" }
}

// Consulta posterior
db.operacoes.findOne({ _id: operacaoId }, { status: 1, resultado: 1 })
```

### Armadilhas

- **Chamada externa dentro de transação.** O banco segura recursos enquanto a rede demora. Esse é o caminho mais rápido para conflito em produção.
- **Tarefa assíncrona sem dono.** Se ninguém monitora a fila de pendentes, ela cresce até alguém perceber.
- **Usuário que clica de novo.** Sem chave de idempotência na requisição, o clique duplicado cria dois pedidos.

> **Caso contínuo — Aurora Marketplace.** No MVP, o checkout é síncrono e faz tudo em uma chamada. Na Tração, durante uma campanha, o serviço de e-mail fica lento e o checkout passa a dar timeout. A Aurora separa o que precisa ser síncrono, que é reserva de estoque e criação do pedido, do que pode ser assíncrono, que é o e-mail e a nota fiscal. O usuário recebe confirmação em menos de um segundo, e o e-mail chega em seguida.

### Para salvar

**"Pergunte o que o usuário precisa saber agora e o que o negócio precisa garantir agora. Só o que responde a essas duas perguntas fica no caminho síncrono."**

---

## Capítulo 21 — Consistência forte vs. consistência eventual

> Consistência não é uma propriedade do banco inteiro. Ela é escolhida por operação, com três controles: a preferência de leitura, o nível de leitura (`readConcern`) e o nível de escrita (`writeConcern`). Um produto pode ter leituras fortes para o saldo e leituras eventuais para o histórico, no mesmo cluster.

> 🧪 **Laboratórios relacionados:** lab-05 — Concorrência, lab-07 — Consistência

### O erro comum

Usar a configuração padrão em todo lugar e assumir que ela é forte, ou configurar tudo como forte "por segurança" e pagar latência em leituras que não precisavam. Os dois casos acontecem porque a decisão não foi tomada por operação, e sim globalmente.

### Use consistência forte quando

- Uma leitura precisa refletir a escrita mais recente, como saldo, estoque ou status de pagamento.
- O erro de ler um valor antigo causa dano financeiro, de estoque ou de segurança.
- A operação é de decisão: o resultado da leitura muda o que será escrito em seguida.

### Use consistência eventual quando

- A leitura alimenta uma tela informativa, como histórico, relatório ou contagem aproximada.
- Um atraso de segundos é aceitável para o usuário e para o negócio.
- Você quer distribuir leitura entre secundários para reduzir carga no primário.

### Não use quando

- **Forte em tudo:** o time paga latência e disponibilidade sem necessidade. Leituras de catálogo raramente precisam do primário.
- **Eventual em decisão:** leitura antiga para decidir uma escrita gera conflito silencioso. Esse caso exige leitura no primário ou verificação com condição na escrita.

### Troca de arquitetura

| Consistência forte (primário, `majority`) | Consistência eventual (secundários) |
|-------------------------------------------|-------------------------------------|
| A leitura reflete a escrita confirmada | A leitura pode devolver dado atrasado |
| Latência maior, com leitura concentrada no primário | Latência menor, com leitura distribuída |
| Depende do primário para leituras e escritas | Pode continuar lendo dos secundários durante uma eleição, se a preferência de leitura permitir |
| Raciocínio simples sobre o estado | Exige compensação e idempotência nas escritas |
| O custo é pago em cada operação | O custo aparece quando o atraso importa |

A escolha raramente é global. Ela é feita por operação, e a mesma aplicação costuma misturar os dois caminhos.

### Os três controles

| Controle | Valores comuns | Efeito |
|----------|----------------|--------|
| Preferência de leitura (`readPreference`) | `primary`, `primaryPreferred`, `secondaryPreferred` | Em qual membro a leitura acontece |
| Nível de leitura (`readConcern`) | `local`, `majority`, `snapshot`, `linearizable` | O que a leitura pode ver |
| Nível de escrita (`writeConcern`) | `w: 1`, `w: "majority"` | Quantos membros confirmam antes de responder |

A partir do MongoDB 5.0, o `writeConcern` implícito, quando nada é especificado, passou a ser `w: "majority"`. Há uma exceção para topologias com árbitro, descrita na documentação de padrões. Ainda assim, deixe a escrita crítica explícita no código, para não depender do padrão do servidor.

`readConcern: "majority"` garante que a leitura não devolve dado que poderia ser revertido por uma eleição. `linearizable` é o mais forte e o mais caro, e deve ser usado com parcimônia, para uma leitura de ponto que precisa da escrita mais recente. Leituras com preferência secundária podem ver dado atrasado, mesmo com `readConcern` alto, porque o secundário ainda pode estar atrás.

### Exemplo em código — saldo com leitura e escrita fortes

```javascript
// conta e valor de exemplo
const contaId = "conta-1"
const valor = 100

// Leitura do saldo no primário, com confirmação da maioria
const saldo = db.contas.find({ _id: contaId })
  .readPref("primary")
  .readConcern("majority")
  .toArray()[0]

// Débito só acontece se o saldo ainda for suficiente, com escrita confirmada pela maioria
db.contas.updateOne(
  { _id: contaId, saldo: { $gte: valor } },
  { $inc: { saldo: -valor } },
  { writeConcern: { w: "majority" } }
)
```

A condição `saldo: { $gte: valor }` no filtro da escrita é a proteção real. A leitura forte ajuda a decidir, mas a escrita condicional impede o saldo negativo mesmo que duas requisições leiam o mesmo valor ao mesmo tempo.

### Exemplo em código — histórico com leitura eventual

```javascript
// Histórico de pedidos: secundário aceitável, sem garantia de último instante
db.pedidos.find({ tenantId: "loja-42" })
  .readPref("secondaryPreferred")
  .sort({ criadoEm: -1 })
  .limit(50)
```

Se o histórico mostrar um pedido recém-criado com um minuto de atraso, a experiência continua aceitável. Se o mesmo pedido estiver sendo decidido com base nessa leitura, não está.

### Consistência causal

Para o usuário que acabou de escrever e quer ler o que escreveu, uma sessão com consistência causal garante que a leitura reflete essa escrita, mesmo em secundário. É um meio-termo útil para telas de edição, sem pagar leitura linearizável em tudo.

### Armadilhas

- **Assumir forte por padrão.** A leitura padrão de um secundário pode estar atrasada. Não presuma.
- **Escrita sem `w: "majority"` em dado crítico.** Uma eleição pode reverter uma escrita que ainda não foi replicada.
- **Forte sem necessidade.** Leituras de catálogo no primário competem com escritas de pedido por recurso.

> **Caso contínuo — Aurora Marketplace.** No MVP, todas as leituras vão para o primário, e a Aurora não percebe o custo. Na Tração, o relatório de histórico de pedidos passa a ser lido de secundários, com leitura eventual. O saldo de repasse ao lojista continua no primário, com `readConcern: "majority"` e escrita condicional. A equipe documenta a escolha por operação em uma tabela, para que cada nova leitura seja classificada antes de ser implementada.

### Para salvar

**"Consistência é uma escolha por operação. Pergunte o que acontece se a leitura estiver atrasada, e escolha a garantia a partir da resposta."**

---

## Capítulo 22 — Sharding vs. arquivamento vs. banco analítico

> Quando o volume cresce, há três respostas diferentes: distribuir os dados em vários fragmentos, tirar do caminho quente o que não é mais consultado em tempo real, ou mover a análise pesada para outro lugar. Cada uma resolve um problema diferente. Confundi-las gera um sharding caro para um relatório que deveria ter sido um job.

> 🧪 **Laboratório relacionado:** lab-12 — Chave de shard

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

---

## Capítulo 23 — Atlas Search vs. Elasticsearch/OpenSearch

> O capítulo 4 mostrou como fazer busca sem motor externo e quando o Atlas Search entra. Este capítulo trata da escolha mais ampla: quando o Atlas Search basta, e quando um motor dedicado como Elasticsearch ou OpenSearch se justifica. A diferença não é só de funcionalidade. É de quem opera, de onde o dado vive e de quanto ele muda.

> 🧪 **Laboratório relacionado:** lab-04 — Busca

### O erro comum

Trazer um cluster de Elasticsearch porque "busca precisa de Elasticsearch", sem ter requisitos de relevância, facetas ou volume que o justifiquem. Você passa a manter sincronização entre o banco e o índice, dois conjuntos de backup e um time de operação de busca, para oferecer uma barra de pesquisa que filtra por nome.

### Use Atlas Search quando

- Os dados já estão no MongoDB e a sincronização com outro motor seria o maior custo do projeto.
- A busca precisa de tolerância a erro de digitação, autocomplete, facetas e filtros combinados com texto.
- O time quer manter um único provedor e aceita a dependência de Atlas.
- A busca faz parte do mesmo fluxo de consulta, com `$search` no pipeline de agregação.

### Use Elasticsearch ou OpenSearch quando

- A busca é uma plataforma própria, com muitos índices, analisadores customizados e pipelines de ingestão complexos.
- O volume de dados pesquisados é de outra ordem de grandeza, ou vem de fontes que não são o MongoDB.
- O time já opera o motor, com experiência, monitoramento e plantão próprios.
- Análise de logs e observabilidade fazem parte do mesmo ecossistema.

### Não use quando

- **Atlas Search:** o requisito é uma plataforma de busca compartilhada por várias fontes de dados, ou a equipe precisa controlar cada aspecto do motor.
- **Elasticsearch/OpenSearch:** a busca é um recurso pequeno do produto e o dado já está no MongoDB. O custo de sincronização costuma superar o ganho.
- **Qualquer um dos dois:** a busca é só um filtro por igualdade ou prefixo. Um índice comum resolve (ver capítulo 4).

### Troca de arquitetura

| Atlas Search | Elasticsearch / OpenSearch |
|--------------|----------------------------|
| Dado no mesmo lugar, sem sincronização | Sincronização entre o banco e o índice |
| Gerenciado junto com o cluster | Operação de um cluster de busca separado |
| Consulta em pipeline de agregação | Linguagem de consulta própria |
| Menor flexibilidade de analisadores | Controle amplo de analisadores e pipelines |
| Atualização do índice feita pelo próprio cluster | Atualização do índice por pipeline de ingestão que o time constrói e opera |
| Custo vinculado ao cluster Atlas | Custo de infraestrutura e de equipe de operação |

Note que as duas opções são eventualmente consistentes com o dado de origem. A diferença não está na atualidade, e sim em quanto custa manter o índice correto ao longo do tempo.

### Exemplo em código — Atlas Search com facetas

Uma busca de produtos com facetas por tamanho, filtrada por tenant. A definição do índice fica no Atlas, e a consulta usa o estágio `$searchMeta` para as contagens de faceta.

```javascript
// Requer MongoDB Search: no Atlas, ou na imagem local mongodb-atlas-local.
// Documentos da busca, com tolerância a erro de digitação
db.produtos.aggregate([
  {
    $search: {
      index: "busca_produtos_atlas",
      compound: {
        filter: [{ equals: { path: "tenantId", value: "loja-42" } }],
        must: [{ text: { query: "camiseta", path: ["nome", "descricao"], fuzzy: { maxEdits: 1 } } }]
      }
    }
  },
  { $limit: 20 },
  { $project: { nome: 1, tamanho: 1 } }
])

// Contagens das facetas, em uma consulta separada, com $searchMeta
db.produtos.aggregate([
  {
    $searchMeta: {
      index: "busca_produtos_atlas",
      facet: {
        operator: {
          compound: {
            filter: [{ equals: { path: "tenantId", value: "loja-42" } }],
            must: [{ text: { query: "camiseta", path: ["nome", "descricao"] } }]
          }
        },
        facets: { tamanhos: { type: "string", path: "tamanho" } }
      }
    }
  }
])
```

Documentos e facetas saem de estágios diferentes: `$search` para os resultados e `$searchMeta` para as contagens. As facetas dependem de o campo estar declarado como faceta no índice do Atlas.

### Exemplo em código — sincronização que precisa ser auditada

Se a escolha for Elasticsearch, a sincronização precisa de um mecanismo explícito. Um change stream alimenta o índice, e um job periódico compara contagens para detectar divergência.

```javascript
// Pressupõe `indice`, um cliente do motor externo já configurado; `db`, o banco do driver; e `registrarDivergencia`, que grava a divergência em log ou alerta.
// Consumidor: aplica cada mudança no índice externo
async function aplicarMudanca(evento) {
  if (evento.operationType === "delete") {
    await indice.delete({ index: "produtos", id: evento.documentKey._id })
  } else {
    const doc = evento.fullDocument
    await indice.index({ index: "produtos", id: doc._id, document: doc })
  }
}

// Auditoria: compara contagens por tenant e registra divergências
async function auditarIndice(tenantId) {
  const noBanco = await db.collection("produtos").countDocuments({ tenantId })
  const noIndice = (await indice.count({ index: "produtos", query: { term: { tenantId } } })).count
  if (noBanco !== noIndice) {
    registrarDivergencia({ tenantId, noBanco, noIndice })
  }
}
```

A auditoria por contagem não encontra diferenças de conteúdo, só de quantidade. Para divergência de conteúdo, compare amostras ou versões dos documentos. Sem auditoria, a divergência só aparece quando um cliente reclama que um produto não aparece na busca.

### Armadilhas

- **Escolher pelo nome.** Elasticsearch não é sinônimo de busca melhor. A necessidade de relevância decide.
- **Sincronização sem reprocessamento.** Um índice que perdeu eventos fica divergente sem sinal de erro.
- **Duas fontes de verdade para o mesmo dado.** O índice é derivado. Quem decide o que é verdade é o banco.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora migra a busca para Atlas Search (capítulo 4). Anos depois, a Aurora passa a oferecer um serviço de busca para lojistas externos, com fontes de dados diferentes do MongoDB e requisitos de analisadores próprios. Nesse ponto, a Aurora avalia OpenSearch para essa plataforma, mantendo o Atlas Search para a busca do próprio marketplace, e registra a decisão em ADR com os dois cenários.

### Para salvar

**"Busca é uma capacidade, não um produto. Escolha o motor pelo que o time precisa operar e pelo que o dado exige, não pelo que a palestra recomendou."**

---

## Capítulo 24 — Multi-tenancy: filtro na aplicação vs. banco por tenant

> Em um SaaS, cada cliente é um tenant. A decisão de como isolar os dados desses clientes define custo, segurança, operação e capacidade de cobrar por recurso. Não há uma resposta única. Há três modelos principais, cada um com um ponto de falha diferente.

> 🧪 **Laboratório relacionado:** lab-10 — Multi-tenancy

### O erro comum

Adicionar o campo `tenantId` em todas as coleções e confiar que todas as consultas vão filtrar por ele. Basta uma consulta esquecida, em um relatório ou em um job, para um tenant ver dados de outro. O vazamento não aparece em testes, porque os dados de teste costumam ter um único tenant.

### Modelos de isolamento

| Modelo | Como funciona | Quando faz sentido |
|--------|---------------|--------------------|
| Coleção compartilhada com `tenantId` | Todos os tenants na mesma coleção, com filtro obrigatório | Muitos tenants pequenos, custo baixo por cliente |
| Banco por tenant | Um banco lógico por cliente, no mesmo cluster | Tenants médios, com exigência de isolamento e backup separados |
| Cluster por tenant | Infraestrutura separada por cliente | Clientes grandes ou regulados, com exigência contratual |

### Use coleção compartilhada quando

- Há muitos tenants pequenos e o custo por cliente precisa ser baixo.
- O produto é o mesmo para todos, com poucos requisitos de isolamento além do lógico.
- A operação é simples e a equipe consegue garantir o filtro em todo acesso.

### Use banco por tenant quando

- Há exigência de backup, restauração ou remoção de dados por cliente, sem afetar os outros.
- O número de tenants é moderado. Não há um limite oficial; o time precisa medir o custo de metadados e de índices à medida que os bancos se multiplicam.
- Um tenant grande não pode dividir recurso de consulta com os pequenos sem limite.

### Use cluster por tenant quando

- O contrato exige isolamento físico, ou o cliente tem regra regulatória que o exige.
- O tenant tem carga suficiente para justificar a infraestrutura própria.

### Não use quando

- **Coleção compartilhada:** a garantia de isolamento depende só de disciplina de código. Sem mecanismo que impeça o acesso cruzado, o risco é real.
- **Banco por tenant:** o número de tenants é muito grande. Cada banco tem custo de metadados e de índices, e o cluster sofre com milhares de bancos e coleções.
- **Cluster por tenant:** o cliente é pequeno. O custo de operar muitos clusters inviabiliza o produto.

### Troca de arquitetura

| Coleção compartilhada | Banco por tenant | Cluster por tenant |
|-----------------------|------------------|--------------------|
| Custo mais baixo por tenant | Custo intermediário | Custo mais alto por tenant |
| Risco de acesso cruzado depende de código | Isolamento lógico forte | Isolamento físico |
| Backup e remoção por tenant são complexos | Backup e remoção por banco | Operação completa por cliente |
| Índices compartilhados, com seletividade do `tenantId` | Índices por tenant | Índices isolados |
| Escala com o cluster | Escala com o número de bancos | Escala com o número de clusters |

### Exemplo em código — filtro obrigatório por repositório

Uma forma de reduzir o risco do modelo compartilhado é encapsular o acesso em um repositório que sempre aplica o filtro de tenant. Nenhuma consulta de negócio acessa a coleção diretamente.

```javascript
// Repositório: todo acesso passa por aqui
function repositorioPedidos(tenantId) {
  if (!tenantId) throw new Error("tenantId obrigatório")
  const colecao = db.collection("pedidos")
  return {
    listar(filtro = {}, limite = 20) {
      return colecao.find({ ...filtro, tenantId }).sort({ criadoEm: -1 }).limit(limite).toArray()
    },
    buscarPorId(id) {
      return colecao.findOne({ _id: id, tenantId })
    }
  }
}
```

O filtro é aplicado na camada de acesso, não em cada consulta. Ainda é possível contorná-lo acessando a coleção diretamente, por isso o código de revisão deve proibir o acesso fora do repositório.

### Exemplo em código — validação de tenant no próprio documento

Para garantir que um documento sempre pertence ao tenant que o gravou, valide o campo `tenantId` no schema da coleção. Assim, uma escrita sem tenant é rejeitada pelo banco.

```javascript
db.createCollection("pedidos", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["tenantId", "criadoEm"],
      properties: {
        tenantId: { bsonType: "string", minLength: 1 }
      }
    }
  },
  validationLevel: "strict",
  validationAction: "error"
})
```

A validação impede a escrita sem tenant, mas não impede a leitura de outro tenant. A leitura continua sendo responsabilidade do repositório.

### Armadilhas

- **Relatório sem filtro.** Um job de administração que lê todas as coleções é a porta mais comum de vazamento.
- **Índice sem `tenantId`.** Consultas por tenant sem índice que comece pelo `tenantId` varrem a coleção de todos.
- **Banco por tenant sem limite.** Um tenant com muitas coleções pode consumir metadados e memória de todo o cluster.
- **Teste com um tenant só.** Sem dados de dois tenants no ambiente de teste, o vazamento passa despercebido.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa coleções compartilhadas com `tenantId`, e um repositório único filtra todo acesso. Na Tração, um lojista grande pede backup e restauração independentes, e a Aurora move esse lojista para um banco próprio no mesmo cluster. Os demais continuam na coleção compartilhada. A Aurora mantém um teste de isolamento que cria dois tenants e tenta ler o dado de um a partir do outro, em todas as rotas da API.

### Para salvar

**"Isolamento que depende de lembrar é isolamento que vai falhar. Coloque a regra no repositório, no schema e no teste."**

---

## Capítulo 25 — ObjectId vs. UUID vs. IDs numéricos

> O identificador parece detalhe, mas ele entra em todo índice, em toda referência e em todo log. Trocar um tipo de ID depois que o sistema cresce exige migração de todas as referências. A escolha é pequena, a reversão é cara.

### O erro comum

Usar um ID numérico sequencial porque "é o que o banco relacional fazia", e criar um contador que vira gargalo de escrita e um ponto de contenção entre instâncias. Ou usar UUID aleatório em uma chave clusterizada grande, e ver o índice inflar e as páginas se fragmentarem a cada inserção.

### Use ObjectId quando

- A aplicação roda em várias instâncias e precisa gerar IDs sem coordenação.
- Você quer um identificador de 12 bytes que já traz um carimbo de tempo de criação.
- O padrão do ecossistema MongoDB, drivers e ferramentas já assume esse formato.

### Use UUID quando

- O identificador precisa ser gerado fora do banco, em clientes ou em outros sistemas, e ser único globalmente.
- Há integração com sistemas externos que já usam UUID como padrão.
- O identificador vai aparecer em URLs públicas e não deve revelar ordem de criação.

Ao usar UUID no MongoDB, use o subtipo binário padrão (UUID, subtipo 4), não string. A string ocupa mais espaço e não é comparada com a mesma eficiência. UUIDs ordenáveis por tempo, como a versão 7 definida na RFC 9562, podem reduzir a fragmentação do índice, porque as novas inserções tendem a cair no fim dele. Testamos isso nesta revisão, no MongoDB 9.0.8, com 5.000 UUIDs gerados a cada 2 ms e gravados como binário subtipo 4: os v7 ficaram na ordem de geração em todos os pares do índice `_id`, e os v4 em cerca de metade dos pares, como esperado para valores aleatórios. Isso confirma a localidade no índice, mas não diz se a biblioteca do seu driver gera UUIDv7. Confirme isso na biblioteca que você usa e meça o tamanho e a fragmentação do índice antes de adotar.

### Use IDs numéricos quando

- Há uma exigência externa de sequência numérica, como número de nota fiscal ou de pedido exibido ao cliente.
- O volume de escrita é baixo e a sequência não é gerada em um ponto de contenção.

Se você precisa de sequência, guarde o número como campo, não como `_id`, e gere com um contador atômico em uma coleção dedicada. Mesmo assim, o contador é um ponto de contenção, e deve ser usado só onde a exigência de negócio pede.

### Não use quando

- **ObjectId:** o identificador precisa ser conhecido antes da gravação por um sistema que não é o MongoDB, sem conversão.
- **UUID aleatório (v4) como chave clusterizada grande:** o índice fragmenta e cresce. Prefira UUID ordenável ou ObjectId.
- **ID numérico global:** a aplicação escala para várias instâncias e precisa de geração sem coordenação. O contador vira o gargalo.

### Troca de arquitetura

| ObjectId | UUID (subtipo 4) | UUID ordenável | ID numérico sequencial |
|----------|------------------|----------------|------------------------|
| 12 bytes, com tempo embutido | 16 bytes, aleatório | 16 bytes, ordenado por tempo | Pequeno, sequencial |
| Gerado pelo driver, sem coordenação | Gerado em qualquer lugar | Gerado em qualquer lugar | Exige contador centralizado |
| Índice compacto e localizado | Índice fragmenta com inserções aleatórias | Índice mais localizado, se o formato for realmente ordenável | Índice compacto e localizado |
| Não revela ordem exata | Não revela ordem | Revela ordem aproximada | Revela ordem e volume |
| Padrão do ecossistema | Comum em integrações | Menos suportado por ferramentas antigas | Comum em sistemas legados |

### Exemplo em código — geração de ID com tipo explícito

```javascript
// ObjectId gerado pelo banco
await db.collection("pedidos").insertOne({ tenantId: "loja-42", total: NumberDecimal("159.80") })

// UUID binário (subtipo 4) gerado pela aplicação
const { UUID } = require("bson")
await db.collection("pedidos").insertOne({ _id: new UUID(), tenantId: "loja-42", total: NumberDecimal("159.80") })
```

Misturar tipos de ID na mesma coleção é um erro de consulta esperando para acontecer. Uma consulta por `_id` com string onde o tipo é binário não retorna nada e não dá erro. Defina o tipo por coleção e valide no schema.

### Exemplo em código — número de pedido sequencial fora do `_id`

Quando o número do pedido precisa ser sequencial e exibido ao cliente, use um contador atômico em uma coleção separada, e guarde o resultado como campo.

```javascript
const contador = db.contadores.findOneAndUpdate(
  { _id: "pedidoNumero" },
  { $inc: { valor: 1 } },
  { upsert: true, returnDocument: "after" }
)

db.pedidos.insertOne({
  _id: new UUID(),
  numero: contador.valor,
  tenantId: "loja-42",
  criadoEm: new Date()
})
```

O `findOneAndUpdate` é atômico, então duas instâncias não recebem o mesmo número. O custo é o contador ser lido e escrito em toda criação de pedido, o que pode se tornar gargalo em volume alto.

### Armadilhas

- **Tipo misturado.** String e ObjectId parecem iguais no código e não são iguais no banco.
- **UUID v4 como chave de índice grande.** O índice cresce e a escrita fica mais lenta com o tempo.
- **Número sequencial como `_id`.** Depois de sharding ou de merge de bancos, a sequência deixa de ser única.
- **Expor ID interno em URL.** O ID revela volume e ordem. Use um identificador público separado quando isso importar.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa ObjectId para tudo. Na Tração, uma integração com o ERP de um lojista exige UUID para pedidos, e a Aurora adota UUID binário ordenável em uma nova coleção, mantendo ObjectId nas antigas. O número de pedido exibido ao cliente vem de um contador separado, e a Aurora documenta no ADR que o `_id` não é o número.

### Para salvar

**"O ID entra em todo índice e em todo log. Escolha o tipo pensando em quem vai gerá-lo, quem vai ler e quanto vai crescer."**

---

## Capítulo 26 — Não faça ainda: o checklist do que evitar cedo demais

> Boa parte da complexidade que destrói um projeto de dados entra cedo demais. Sharding antes de existir volume, microsserviços antes de existir fronteira, cache antes de existir medição, transação para tudo antes de existir invariante. Este capítulo é uma lista do que adiar, com o sinal que indica quando a hora chegou.

### O erro comum

Confundir preparação com maturidade. Adotar uma tecnologia porque ela resolve um problema que o produto ainda não tem, e pagar por ela com operação, complexidade e tempo de desenvolvimento. O custo aparece antes do benefício, e o benefício pode nunca chegar.

### Como usar esta lista

Para cada item, há três partes: o que adiar, o motivo, e o sinal que indica que é hora de reconsiderar. Não é uma lista de proibições. É uma lista de decisões que devem ser tomadas com evidência.

### Lista do que adiar

**1. Sharding.**
- *Por que adiar:* fragmentar um cluster pequeno espalha o problema, e trocar a chave de fragmentação depois é caro.
- *Sinal para reconsiderar:* o working set não cabe em um conjunto de réplicas bem dimensionado, mesmo após ciclo de vida e índices.

**2. Microsserviços.**
- *Por que adiar:* sem fronteira de domínio clara, o resultado é um monólito distribuído (capítulo 14).
- *Sinal:* times autônomos com releases independentes e domínios estáveis.

**3. Redis.**
- *Por que adiar:* cache sem medição vira segunda fonte de dados (capítulo 3).
- *Sinal:* o cluster não absorve o pico de leitura de um dado específico, medido.

**4. Transações para tudo.**
- *Por que adiar:* transação longa e com chamadas externas trava o banco (capítulo 9).
- *Sinal:* existe um invariante entre documentos que não cabe em um documento só.

**5. Busca dedicada (Elasticsearch ou OpenSearch).**
- *Por que adiar:* sincronização e operação custam mais que a barra de busca rende (capítulo 23).
- *Sinal:* os requisitos de relevância e facetas não são atendidos pelo Atlas Search, com testes.

**6. Banco analítico separado.**
- *Por que adiar:* um pipeline de agregação em nó de análise costuma bastar no início.
- *Sinal:* o relatório compete com o checkout, e a medição mostra o impacto.

**7. Banco por tenant ou cluster por tenant.**
- *Por que adiar:* cada banco ou cluster tem custo de operação, e o número de tenants pode crescer muito.
- *Sinal:* há exigência contratual de isolamento ou de backup por cliente.

**8. Change streams para tudo.**
- *Por que adiar:* consumidor sem idempotência e sem operação gera divergência silenciosa (capítulo 19).
- *Sinal:* existe mais de um consumidor interessado na mesma mudança de dado.

**9. Consistência forte em todas as leituras.**
- *Por que adiar:* leitura no primário para tudo disputa recurso com escrita (capítulo 21).
- *Sinal:* a medição mostra o primário saturado por leituras que não precisam ser fortes.

**10. Índice por precaução.**
- *Por que adiar:* cada índice cobra escrita e memória (capítulo 6).
- *Sinal:* existe uma consulta real, medida com `explain` (capítulo 7).

**11. Schema "livre" sem validação.**
- *Por que adiar:* o formato real vira o que o último deploy escreveu (capítulo 1).
- *Sinal:* aparece uma inconsistência de tipo em produção. Adote validação nesse momento, sem esperar o próximo.

**12. Multi-região cedo.**
- *Por que adiar:* replicação entre regiões aumenta latência de escrita e complexidade de failover.
- *Sinal:* há requisito de disponibilidade ou de latência por região, com dado de usuários reais.

### Não use quando

- **A evidência já existe.** A lista serve para adiar decisões sem sinal. Se a métrica mostra o gargalo, a pergunta deixa de ser "devo adiar?" e passa a ser "qual é o menor passo que resolve?".
- **O adiamento vira desculpa.** Quando "ainda não é hora" dura anos e o problema cresce, a lista deixou de ser uma ferramenta de decisão.

### Troca de arquitetura

| Adiar | Fazer agora |
|-------|-------------|
| Menos complexidade operacional | Mais trabalho de reconsiderar no futuro |
| Decisão tomada com mais dado | Decisão tomada com menos dado, mas com caminho claro |
| Risco de atraso quando a necessidade chega | Risco de pagar custo sem benefício |

Adiar não significa ignorar. Registre a decisão em ADR (`templates/adr-template.md`), com o sinal que faria você revisar.

### Exemplo em código — sinal de alerta para revisão

Um job simples pode medir os sinais que justificam reconsiderar uma decisão adiada. O objetivo é tornar a revisão rotineira e baseada em número.

```javascript
// Exemplo: uso de conexões em relação ao limite, um dos sinais para revisar a decisão de sharding
const stats = db.serverStatus()
const conexoesEmUso = stats.connections.current
const limite = stats.connections.available + conexoesEmUso
const percentualConexoes = (conexoesEmUso / limite) * 100

print(`conexões em uso: ${percentualConexoes.toFixed(1)}% do limite`)
```

Esse número não decide sozinho. Ele é um dos sinais que entram na revisão, junto com tamanho de coleções, latência e pico de carga.

### Armadilhas

- **Adiar sem registrar.** Sem ADR, a decisão adiada vira esquecimento e a revisão nunca acontece.
- **Adiar o que já é urgente.** Inconsistência de dados em produção não pode esperar a próxima revisão trimestral.
- **Usar a lista como desculpa.** Adiar tudo é tão ruim quanto adotar tudo. O critério é o sinal, não a preferência.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora adia sharding, Redis, busca dedicada e multi-região. Na Tração, três dos sinais da lista aparecem ao mesmo tempo: o catálogo satura o cluster em campanhas, a busca precisa de facetas que o Atlas Search atende, e um lojista grande exige banco próprio. A Aurora resolve cada um pelo sinal, com ADR, e não pela moda. Sharding continua adiado, e o ADR registra o número que o faria voltar à discussão.

### Para salvar

**"Adiar não é recusar. É esperar o sinal que torna a decisão barata de tomar e cara de adiar."**

---

# PARTE 7 — Decisões que sobrevivem à produção e ao time

## Capítulo 27 — Custo de reversibilidade

> Nem toda decisão de arquitetura pesa igual. Escolher o nome de um campo custa pouco para mudar. Escolher a chave de fragmentação de uma coleção de bilhões de documentos custa meses. Antes de decidir, a pergunta útil não é "qual a melhor opção?", e sim "quanto custa voltar atrás se eu estiver errado?".

> 🧪 **Laboratório relacionado:** lab-09 — Evolução de schema

### O erro comum

Tratar todas as decisões com o mesmo rigor, ou tratar todas com a mesma leveza. No primeiro caso, o time passa semanas discutindo um nome de campo. No segundo, aprova uma chave de sharding em uma reunião de quinze minutos e descobre o erro quando o cluster já está cheio de dados.

### Portas de duas vias e de uma via

Uma decisão reversível é uma porta de duas vias: dá para passar e voltar com custo baixo. Uma decisão irreversível é uma porta de uma via: quando você passa, o caminho de volta exige reconstrução. Decisões de dados tendem a ser portas de uma via, porque o dado acumulado é o que prende o sistema.

| Decisão | Reversibilidade | Motivo |
|---------|-----------------|--------|
| Nome de campo | Alta | Migração de documentos, com script |
| Índice adicional | Alta | Criar e remover, com custo de tempo |
| Embed ou reference | Média | Migração de dados, com validação |
| Chave de sharding | Baixa | Mudar exige reescrever ou redistribuir a coleção |
| Fornecedor de nuvem | Média a baixa | Migração de dados, operação e contratos |
| Modelo de multi-tenancy | Baixa | Move dados entre bancos ou clusters |
| Formato de identificador | Baixa | Todas as referências precisam mudar |

### Use uma análise rápida de reversibilidade quando

- A decisão afeta dados já existentes ou que vão ser acumulados.
- Outros times ou serviços dependem do formato ou da topologia.
- O custo de voltar atrás inclui downtime, perda de dados ou contrato.

Para decisões de porta de duas vias, decida rápido e registre pouco. Para decisões de uma via, invista em protótipo, medição e revisão.

### Não use quando

- A análise vira paralisia. Se o custo de decidir excede o custo de errar, decida e revise.
- A decisão é reversível e o time tenta prever todos os cenários. Testar e corrigir é mais barato.

### Troca de arquitetura

| Decisão rápida | Decisão cuidadosa |
|----------------|-------------------|
| Entrega antes, com pouca análise | Entrega depois, com mais confiança |
| Risco de porta de uma via decidida sem dado | Custo de tempo em porta de duas vias |
| Revisão frequente exige disciplina | Revisão rara, com maior peso de cada decisão |

### Exemplo em código — campo com migração barata versus chave com migração cara

Adicionar um campo novo é uma operação de porta de duas vias: o dado antigo continua válido, e o campo pode ser preenchido aos poucos.

```javascript
// Porta de duas vias: campo novo, preenchido em lotes
db.pedidos.updateMany(
  { canalOrigem: { $exists: false } },
  { $set: { canalOrigem: "desconhecido" } }
)
```

Mudar a chave de sharding é o oposto. Desde a versão 5.0, existe o comando `reshardCollection`, mas ele redistribui a coleção inteira, com custo proporcional ao volume e com janela de operação. Esse custo deve aparecer no ADR, com o tempo estimado.

### Armadilhas

- **Decidir porta de uma via com dado de duas semanas.** Pouco dado gera decisão baseada em previsão.
- **Tratar reversibilidade como garantia.** Uma decisão reversível em teoria pode ser cara na prática, se o volume cresceu.
- **Não registrar o custo de reversão.** Sem o número, ninguém sabe quando a decisão precisa ser revisitada.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora decide o nome de um campo de status em uma conversa rápida, e depois o renomeia com um script em duas horas. Na Tração, a escolha de `tenantId` como primeiro campo de índice é tratada como porta de uma via: o ADR registra o custo estimado de mudar, e o time faz um teste de carga antes de aprovar.

### Para salvar

**"Antes de decidir, pergunte quanto custa voltar. Decisão reversível se toma rápido. Decisão irreversível se mede."**

---

## Capítulo 28 — Evolução de schema sem downtime

> Schema flexível não elimina a mudança de schema. Ele só deixa a mudança acontecer em produção, com documentos antigos e novos convivendo na mesma coleção. Evoluir sem downtime é uma questão de ordem: primeiro o código que aceita os dois formatos, depois a migração, e só então a remoção do formato antigo.

> 🧪 **Laboratório relacionado:** lab-09 — Evolução de schema

### O erro comum

Mudar o formato de um campo, fazer deploy e rodar um script que converte tudo de uma vez, no mesmo horário. Durante a conversão, o código novo lê documentos antigos e falha, e o código antigo lê documentos novos e falha. O resultado é uma janela de erros que o time chama de "migração rápida".

### Padrão expandir e contrair

A migração segura tem fases. Cada fase é um deploy independente, e cada uma pode ser revertida.

1. **Expandir:** o código passa a aceitar os dois formatos na leitura.
2. **Migrar dados:** um job converte os documentos antigos em lotes, idempotente.
3. **Escrever no novo formato:** o código passa a escrever só no formato novo, depois que a migração está completa.
4. **Contrair:** o código antigo é removido, e o campo antigo sai do banco.

Cada passo pode parar sem deixar o sistema inconsistente.

### Use versionamento explícito quando

- A mudança afeta muitos consumidores ou documentos antigos vão existir por muito tempo.
- O time precisa saber, em cada documento, qual versão de schema ele usa.

Um campo `schemaVersion` no documento permite que a leitura trate cada formato e que o job de migração saiba o que falta converter.

### Não use quando

- A mudança é pequena, em uma coleção sem consumidores externos, com volume baixo. Uma migração simples pode bastar, com janela de manutenção curta.
- O versionamento vira camada permanente sem data de remoção. Versão antiga precisa de prazo.

### Troca de arquitetura

| Migração em uma etapa | Expandir e contrair |
|-----------------------|---------------------|
| Mais rápida de executar | Mais lenta, com várias etapas |
| Janela de erro durante a migração | Sem janela de erro, com código de transição |
| Reversão difícil | Cada etapa pode ser revertida |
| Menos código | Código temporário que precisa ser removido |

### Exemplo em código — leitura que aceita os dois formatos

Um campo que era `preco` como número passa a ser `precoDecimal` como `Decimal128`. A leitura prefere o novo e cai para o antigo.

```javascript
function lerPreco(produto) {
  if (produto.precoDecimal !== undefined) {
    return produto.precoDecimal
  }
  // formato antigo: número em reais, ainda não migrado
  return NumberDecimal(produto.preco.toFixed(2))
}
```

Esse código fica em produção até a migração estar completa e verificada. Depois, a branch do formato antigo é removida em um deploy separado.

### Exemplo em código — migração em lotes e idempotente

```javascript
const LOTE = 1000
let migrados = 0

while (true) {
  const docs = db.produtos.find(
    { precoDecimal: { $exists: false }, preco: { $exists: true } },
    { _id: 1, preco: 1 }
  ).limit(LOTE).toArray()

  if (docs.length === 0) break

  const operacoes = docs.map(d => ({
    updateOne: {
      filter: { _id: d._id, precoDecimal: { $exists: false } },
      update: { $set: { precoDecimal: NumberDecimal(d.preco.toFixed(2)) } }
    }
  }))
  db.produtos.bulkWrite(operacoes, { ordered: false })
  migrados += docs.length
  print(`migrados: ${migrados}`)
  sleep(200) // pausa para não competir com o tráfego
}
```

O filtro `precoDecimal: { $exists: false }` faz o job ser retomável: se ele parar, basta rodar de novo. Já o `filter` dentro de `updateOne` impede que um documento já migrado seja sobrescrito por uma execução concorrente. Lembre-se de criar um índice que suporte o filtro, senão cada lote vira uma varredura.

### Armadilhas

- **Remover o campo antigo cedo demais.** Um consumidor que ainda lê o campo antigo quebra sem aviso.
- **Migração sem retomada.** Um job que para no meio e não sabe onde parou reprocessa tudo ou deixa lacunas.
- **Escrita dupla sem fonte de verdade.** Se o código escreve nos dois formatos, decida qual é o oficial e valide a consistência.
- **Versão de schema sem dono.** Sem data de remoção, o código de transição fica para sempre.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o campo de preço dos produtos passa de número para decimal. A Aurora faz a mudança em quatro deploys: leitura dupla, job de migração com lotes e retomada, escrita só no formato novo, e remoção do código antigo duas semanas depois, com verificação de contagem. Nenhuma janela de erro é necessária, e o job roda em horário de baixa carga.

### Para salvar

**"Mude o código para aceitar os dois formatos antes de mudar os dados. Mude os dados antes de remover o formato antigo."**

---

## Capítulo 29 — De sinal qualitativo a métrica

> "O banco está lento" é um sinal real, mas não é uma decisão. Ele vira útil quando se transforma em uma pergunta com número: lento para quem, em qual operação, com que frequência e a partir de qual limite? Este capítulo mostra como sair da percepção para um indicador que o time consegue acompanhar e defender.

> 🧪 **Laboratório relacionado:** lab-15 — Percentil de latência

### O erro comum

Tomar decisões com base em reclamação, em impressão ou no último incidente. O time otimiza a consulta que gerou mais barulho, não a que mais pesa no custo ou na experiência do usuário. Quando a métrica chega, ela já é tarde ou mede a coisa errada.

### Passo a passo para transformar sinal em métrica

1. **Descreva o sinal em uma frase**, com quem percebe e em que situação. Exemplo: "o painel do lojista demora para carregar na sexta à tarde".
2. **Traduza em operação**: qual consulta, endpoint ou job está envolvido.
3. **Escolha um indicador de nível de serviço (SLI)**: latência em percentil, taxa de erro, frescor de dado.
4. **Defina um objetivo (SLO)** com limite e janela, como "p95 abaixo de 300 ms em 99% dos dias úteis".
5. **Meça a linha de base** antes de qualquer mudança.
6. **Defina o que acontece quando o objetivo não é cumprido**, com dono e ação.

### Use percentil quando a média esconder a cauda

A média esconde a cauda. Uma consulta que responde em 20 ms para 95% das requisições e em 5 segundos para os outros 5% tem média aceitável e experiência ruim. Use p95 ou p99, conforme o produto, e mostre a distribuição.

### Não use quando

- A métrica não tem dono que a responda. Métrica sem ação vira decoração de painel.
- O indicador mede o que é fácil e não o que importa. Tempo de CPU não é tempo de resposta.

### Troca de arquitetura

| Decidir por percepção | Decidir por métrica |
|-----------------------|---------------------|
| Rápido, sem medir | Mais lento para começar |
| Risco de otimizar o errado | Otimização alinhada ao impacto |
| Difícil de defender | Fácil de justificar em revisão |
| Sem critério de sucesso | Critério de sucesso definido antes |

### Exemplo em código — medir a latência por operação

Um registro simples de duração por operação permite calcular percentis ao longo do tempo. O exemplo grava em uma coleção de métricas; em produção, use o sistema de observabilidade do time.

```javascript
async function medirOperacao(nome, fn) {
  const inicio = Date.now()
  let status = "ok"
  try {
    return await fn()
  } catch (erro) {
    status = "erro"
    throw erro
  } finally {
    await db.collection("metricas").insertOne({
      operacao: nome,
      duracaoMs: Date.now() - inicio,
      status,
      em: new Date()
    })
  }
}
```

Gravar uma métrica por requisição tem custo de escrita. Em volume alto, agregue por minuto, ou use amostragem, e mantenha a métrica bruta só para investigação.

### Exemplo em código — percentil de uma janela

```javascript
// janela de exemplo: o dia anterior até hoje
const hoje = new Date()
const ontem = new Date(hoje.getTime() - 24 * 60 * 60 * 1000)

db.metricas.aggregate([
  { $match: { operacao: "painel-lojista", em: { $gte: ontem } } },
  { $group: { _id: null, p95: { $percentile: { input: "$duracaoMs", p: [0.95], method: "approximate" } } } }
])
```

O operador `$percentile` está disponível a partir do MongoDB 7.0. Em versões anteriores, calcule em aplicação ou use o sistema de observabilidade.

### Armadilhas

- **Métrica sem linha de base.** Sem o número antes, não há como dizer que melhorou.
- **Alerta sem SLO.** Alerta que dispara para qualquer variação vira ruído, e o plantão aprende a ignorar.
- **Métrica do banco sem métrica do usuário.** CPU do cluster pode estar boa com a experiência ruim.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time recebe reclamação de lentidão no painel do lojista. Antes de mexer em qualquer coisa, define um SLO de p95 abaixo de 300 ms para o endpoint, mede a linha de base de 1,8 segundo, e descobre que a cauda vem de um lojista com catálogo grande. A correção é específica para esse caso, e a métrica mostra a queda para 240 ms.

### Para salvar

**"Se não tem número, não tem decisão. Transforme a reclamação em operação, a operação em percentil e o percentil em objetivo."**

---

## Capítulo 30 — O que muda em ambiente gerenciado

> Este guia usa `mongosh`, Docker e comandos de servidor porque são o caminho mais transparente para aprender. Em produção, grande parte do time vai operar em um serviço gerenciado, como o Atlas. Ele muda o que você controla, o que você delega e o que precisa conferir. Este capítulo mostra essas diferenças, para que os exemplos do guia sejam traduzidos com cuidado.

> 🧪 **Laboratório relacionado:** lab-08 — Backup e restauração

### O erro comum

Copiar um comando de administração do servidor próprio para o ambiente gerenciado, ou assumir que tudo que existe no servidor existe no serviço. Também é comum confiar que o provedor cuida de algo que, na verdade, é responsabilidade do time, como a lista de IPs permitidos ou o papel de cada usuário.

### O que o serviço gerencia

- Instalação, atualização de versão e patches de segurança, com janelas de manutenção configuráveis.
- Backup contínuo com ponto no tempo, na maioria dos planos.
- Alta disponibilidade, com replica set configurado por padrão.
- Monitoramento básico, com alertas e análise de consultas lentas.

### O que continua sendo do time

- Lista de acesso de rede e papéis de cada usuário (ver capítulo 10).
- Dimensionamento e custo, com decisão sobre tamanho de instância e armazenamento.
- Desenho do schema, índices, chave de fragmentação e padrões de acesso.
- Restauração testada e RTO medido (ver capítulo 11).
- Políticas de retenção e de remoção de dados.

### O que muda na prática

| Servidor próprio | Ambiente gerenciado |
|------------------|---------------------|
| Acesso root ao sistema operacional | Sem acesso ao sistema de arquivos |
| `mongodump` e `mongorestore` livres | Backup e restauração pela interface ou API do provedor |
| Configuração de `mongod` por arquivo | Parâmetros expostos pelo provedor, com limites |
| Atualização de versão pelo time | Atualização agendada pelo provedor, com janela |
| Escolha livre de hardware | Escolha de tiers e de armazenamento |
| Monitoramento próprio | Monitoramento e análise integrados, com custo |

### Exemplo em código — conexão com conexão de string segura

O Atlas exige TLS e autenticação. A string de conexão contém o usuário, por isso precisa vir de um cofre de segredos, não do código.

```javascript
const uri = process.env.MONGODB_URI // vem do cofre de segredos
const { MongoClient } = require("mongodb")
const cliente = new MongoClient(uri, {
  tls: true,
  maxPoolSize: 20,
  serverSelectionTimeoutMS: 5000
})
```

Não há exemplo de `bindIp` aqui porque o controle de rede no Atlas é feito pela lista de IPs ou por peering de rede, não pelo arquivo de configuração.

### Exemplo em código — funcionalidades que só existem no gerenciado

Alguns recursos deste guia dependem do serviço: índices do Atlas Search e de busca vetorial (capítulos 4, 5 e 23), arquivamento online de dados antigos (capítulo 8) e análise de desempenho integrada. Antes de desenhar uma solução que depende de um desses recursos, confirme se o plano contratado inclui o recurso e em qual versão.

```javascript
// Índice de busca vetorial: definido na interface ou na API do Atlas, não no mongosh
// {
//   "fields": [
//     { "type": "vector", "path": "embedding", "numDimensions": 1536, "similarity": "cosine" },
//     { "type": "filter", "path": "tenantId" }
//   ]
// }
```

### Não use quando

- **Você acha que o serviço gerenciado elimina a necessidade de entender o banco.** Modelagem, índices e medição continuam sendo responsabilidade do time. O serviço muda quem opera a infraestrutura, não quem decide o modelo.
- **O requisito exige controle que o serviço não oferece.** Versão, configuração de rede ou localização de dados fora das opções do provedor apontam para uma operação autogerenciada.

### Troca de arquitetura

| Autogerenciado | Gerenciado |
|----------------|------------|
| Patches, backups e failover são do time | Patches, backups e failover são do provedor, dentro das opções do serviço |
| Custo de infraestrutura e de pessoas | Custo por uso ou por instância, com menos pessoas na operação |
| Controle total de versão e de configuração | Configuração limitada ao que o serviço expõe |
| Recursos que você instala e opera | Recursos que o provedor oferece, como busca e arquivamento, com preço e limites próprios |

### Armadilhas

- **Assumir paridade de versão.** O serviço pode estar em uma versão diferente da que você testou no lab. Valide.
- **Lista de IPs aberta por conveniência.** O provedor não restringe o que você não restringiu.
- **Confiar no backup automático sem teste.** A restauração continua sendo sua responsabilidade (capítulo 11).
- **Custo escondido em tráfego e armazenamento.** Leitura de dados entre regiões e backups antigos entram na conta.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora migra do cluster próprio para o Atlas. O time mantém os mesmos índices e padrões de acesso, mas reescreve o plano de backup com restauração testada, troca o acesso root por papéis dedicados e revisa a lista de IPs por ambiente. A busca passa a usar Atlas Search, e o arquivamento passa a usar o recurso de dados online.

### Para salvar

**"O provedor opera a máquina. A responsabilidade pelo dado, pelo acesso e pela restauração continua sendo sua."**

---

## Capítulo 31 — Custo é arquitetura: FinOps para decisões de banco

> Custo não é um assunto separado da arquitetura. Cada índice, cada réplica, cada GB de backup e cada tier de instância é uma decisão técnica com preço. Times que tratam custo como problema de finanças descobrem a conta quando ela já está alta. Times que tratam custo como parte do desenho conseguem explicar o que pagam e por quê.

### O erro comum

Olhar apenas a fatura mensal do cluster e tentar cortar custo por tamanho de instância. Essa é a alavanca mais óbvia e costuma ser a menos eficaz. O custo real está em índices redundantes, consultas que leem muito e armazenamento de dado que ninguém consulta.

### Onde o custo aparece

- **Computação:** tamanho do nó, número de réplicas e de nós de leitura.
- **Armazenamento:** dados, índices, backups e snapshots.
- **Escrita:** cada índice multiplica o trabalho de cada inserção e atualização.
- **Transferência:** tráfego entre regiões, zonas ou para fora do provedor.
- **Operação:** tempo do time gasto em incidente e em manutenção de sistemas que poderiam ser mais simples.

### Use uma métrica de custo por unidade quando

- O produto tem uma unidade de negócio clara: pedido, lojista ativo, tenant, evento processado.
- Você quer saber se o crescimento de receita acompanha o crescimento de custo.
- Há cobrança por cliente, e o custo por cliente precisa ser conhecido para precificar.

### Não use quando

- A métrica vira o objetivo, e a equipe corta custo onde a experiência do usuário sofre. Custo baixo com latência alta não é economia.
- A medição de custo por unidade não é confiável. Sem dado de alocação, o número engana.

### Troca de arquitetura

| Reduzir custo de computação | Reduzir custo de dado e de escrita |
|-----------------------------|------------------------------------|
| Efeito imediato na fatura | Efeito gradual, depende de ciclo de vida |
| Risco de piorar a latência | Risco menor, se feito com medição |
| Fácil de fazer | Exige análise de índice e de uso |
| Corte rápido, retorno limitado | Corte mais lento, retorno contínuo |

### Exemplo em código — índices que cobram escrita sem ganho

O `$indexStats` mostra quantas vezes cada índice foi usado desde o último reinício. Índices com uso próximo de zero e custo de escrita alto são candidatos a remoção, depois de ocultados e observados (ver capítulo 6).

```javascript
db.pedidos.aggregate([
  { $indexStats: {} },
  { $project: { nome: "$name", usos: "$accesses.ops", desde: "$accesses.since" } },
  { $sort: { usos: 1 } }
])
```

Um índice com zero uso em um ciclo completo de carga, incluindo um pico, é um forte candidato a sair. Confirme com o dono da consulta antes de remover.

### Exemplo em código — custo por unidade de negócio

Com um registro de custo mensal por tenant, é possível calcular o custo por unidade. O cálculo abaixo é ilustrativo e depende de uma alocação confiável.

```javascript
// Custo mensal do cluster dividido pelos tenants ativos
const custoMensal = 12000 // valor da fatura, em reais
const tenantsAtivos = db.tenants.countDocuments({ status: "ativo" })
if (tenantsAtivos === 0) throw new Error("nenhum tenant ativo: não há base para dividir o custo")
print(`custo por tenant ativo: R$ ${(custoMensal / tenantsAtivos).toFixed(2)}`)
```

Esse número é uma média simples. Para decisões por cliente, alocar o custo pelo uso real (armazenamento e operações por tenant) é mais justo.

### Armadilhas

- **Cortar instância sem medir.** Um nó menor pode transferir o custo para a latência e para o tempo de incidente.
- **Backup sem política de retenção.** Backups antigos sem uso custam todo mês.
- **Índice herdado.** Índices criados por consultas que não existem mais continuam cobrando.
- **Custo de tráfego ignorado.** Leituras entre regiões podem superar o custo de computação.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a fatura do cluster sobe 60% em três meses, enquanto a receita sobe 20%. A Aurora analisa o `$indexStats`, remove cinco índices sem uso e reduz a retenção de backups de noventa para trinta dias, depois de validar a restauração. O custo por pedido cai, e a latência do checkout não muda. A análise fica registrada em ADR, com a métrica de custo por pedido.

### Para salvar

**"Custo é uma propriedade do desenho. Quem entende o que cada decisão custa consegue cortar sem piorar o produto."**

---

## Capítulo 32 — Governança, ownership e ADRs

> Quase todo problema de dados em produção tem uma pergunta sem resposta por trás: quem é o dono disso? Sem dono, o schema muda sem revisão, o índice é criado sem avaliação, a coleção vira depósito e a decisão se perde na memória de quem saiu do time. Governança, neste contexto, é fazer essas perguntas terem resposta registrada.

### O erro comum

Tratar governança como burocracia e recusar qualquer processo, ou tratar como comitê que aprova tudo e atrasa o time. Nos dois casos, o resultado é o mesmo: ninguém sabe quem decide e o conhecimento fica espalhado.

### O que precisa de dono

- **Cada coleção:** quem define o schema, aprova mudanças e responde por incidentes.
- **Cada índice:** a consulta que ele atende e o time responsável por ela.
- **Cada acesso de usuário:** o serviço ou pessoa que usa a credencial.
- **Cada decisão de arquitetura:** o ADR que registra o motivo e a revisão planejada.
- **Cada política de retenção:** quem decide quanto tempo o dado fica e quem valida.

### Use ADR quando

- A decisão afeta mais de um time ou um dado com ciclo de vida longo.
- A escolha é difícil de reverter (ver capítulo 27).
- A decisão contradiz uma prática comum, e alguém vai perguntar o motivo no futuro.

Para mudanças maiores, com discussão entre times, use RFC (ver capítulo 34). O ADR registra o resultado. A RFC registra a discussão.

### Não use quando

- A decisão é local, reversível e não afeta outros. Um comentário no código ou no ticket resolve.
- O ADR vira formalidade preenchida depois do fato. Um ADR escrito depois não registra o raciocínio.

### Troca de arquitetura

| Governança leve | Governança formal |
|-----------------|-------------------|
| Decisão rápida, com pouco registro | Decisão lenta, com registro completo |
| Conhecimento depende de pessoas | Conhecimento preservado no repositório |
| Risco de decisão contraditória | Risco de burocracia que atrasa |
| Adequada para times pequenos | Adequada para várias equipes e dados sensíveis |

Um meio-termo que funciona: ADR para decisões de impacto, dono registrado para cada coleção e revisão periódica de schema e índices.

### Exemplo em código — registro de dono no próprio banco

Um catálogo de coleções, guardado no próprio banco, mantém a informação de dono perto do dado. Ele é consultável e pode ser usado por ferramentas de revisão.

```javascript
db.catalogoDados.insertOne({
  colecao: "pedidos",
  dono: "time-pedidos",
  responsavelTecnico: "equipe@aurora.example",
  descricao: "pedidos de compra, uma linha por pedido",
  retencaoDias: 730,
  revisadoEm: new Date("2026-11-30"),
  adrs: ["ADR-004", "ADR-011"]
})
```

Use o cadastro para listar coleções sem dono e para cobrar revisão periódica. O campo de e-mail deve apontar para uma lista de distribuição, não para uma pessoa, para sobreviver à troca de time.

### Exemplo em código — coleções sem dono

```javascript
const comDono = db.catalogoDados.distinct("colecao")
const todas = db.getCollectionNames().filter(n => !n.startsWith("system."))
const semDono = todas.filter(n => !comDono.includes(n))
print(`coleções sem dono: ${semDono.join(", ")}`)
```

Essa consulta deve rodar periodicamente, e o resultado deve ir para o time de plataforma. Coleção sem dono é o primeiro candidato a ser removida, depois de verificada.

### Armadilhas

- **ADR escrito depois do fato.** O motivo que aparece é o que sobrou na memória, não o que foi decidido.
- **Dono que é uma pessoa.** Quando ela sai, o dono some.
- **Catálogo desatualizado.** Um catálogo que ninguém revisa engana mais que a ausência de catálogo.
- **Governança como bloqueio.** Se o processo atrasa toda mudança, o time passa a contorná-lo.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time cresce de quatro para doze pessoas, e duas coleções sem dono aparecem com dados sensíveis de pagamento. A Aurora cria um catálogo de dados com dono e retenção por coleção, adota ADR para mudanças de schema e cobra revisão trimestral. A primeira revisão remove duas coleções temporárias que ninguém usava.

### Para salvar

**"Toda coleção precisa de um dono com nome de time, e toda decisão difícil precisa de um registro que sobreviva à saída de quem a tomou."**

---

## Capítulo 33 — Ambientes efêmeros e capacity planning

> Testar com dado de produção é um risco de privacidade. Testar com dado pequeno é um risco de performance. Ambientes efêmeros, criados para uma branch, um teste ou um lab, resolvem parte disso. Capacity planning resolve o resto: estima quanto o sistema precisa antes de a carga chegar. As duas práticas se completam, porque o ambiente efêmero precisa de dado do tamanho e da forma certos.

### O erro comum

Usar um ambiente de homologação compartilhado, com dado antigo e pequeno, e aprovar uma mudança de performance com base nele. Em produção, a mesma consulta examina cem vezes mais documentos e a aprovação não significou nada. O outro erro é copiar o dado de produção para qualquer ambiente, sem anonimização.

### Ambientes efêmeros

Um ambiente efêmero existe pelo tempo de uma tarefa: um teste de migração, uma validação de índice, um lab de performance. Ele é criado a partir de um script, recebe dado sintético ou anonimizado e é destruído ao final.

### Use dado sintético quando

- O teste é de funcionalidade, sem exigência de volume ou distribuição realista.
- Há restrição de privacidade, como dado pessoal ou financeiro.
- O objetivo é reproduzir um erro, não medir desempenho.

### Use dado com volume e distribuição realistas quando

- O teste mede performance, plano de consulta ou tempo de migração.
- A distribuição de valores afeta o plano, como a seletividade de `tenantId` ou de `status`.
- O resultado vai embasar uma decisão de capacidade.

Nesses casos, gere dado sintético com a mesma distribuição do real: número de tenants, proporção de status, tamanho médio dos documentos e concentração de acesso. O lab-01 faz isso com 200 tenants e cinco status.

### Não use quando

- Copiar produção para um ambiente de teste sem anonimização e sem controle de acesso. Isso cria uma cópia de dado sensível fora do perímetro.
- Medir performance em ambiente com recurso muito menor que a produção e tirar conclusão absoluta. Compare cenários entre si, não com números publicados.

### Troca de arquitetura

| Ambiente compartilhado | Ambiente efêmero |
|------------------------|------------------|
| Estado acumulado, difícil de reproduzir | Estado conhecido, criado do zero |
| Custo fixo contínuo | Custo só durante o uso |
| Conflitos entre testes | Isolamento entre testes |
| Dado pode ficar desatualizado | Dado gerado sob demanda |

### Exemplo em código — dado sintético com distribuição

```javascript
const tenants = Array.from({ length: 300 }, (_, i) => `loja-${i}`)
const pesos = { pendente: 0.1, pago: 0.3, enviado: 0.2, entregue: 0.35, cancelado: 0.05 }

function escolherStatus() {
  const r = Math.random()
  let acumulado = 0
  for (const [status, peso] of Object.entries(pesos)) {
    acumulado += peso
    if (r < acumulado) return status
  }
  return "entregue"
}

// Concentração: 10% dos tenants recebem 60% dos pedidos, como em produção
function escolherTenant() {
  return Math.random() < 0.6
    ? tenants[Math.floor(Math.random() * 30)]
    : tenants[30 + Math.floor(Math.random() * 270)]
}
```

A concentração importa. Se todos os tenants tiverem o mesmo volume, o teste não revela o gargalo de um lojista grande, que é justamente o que costuma derrubar o painel.

### Capacity planning

Capacidade é uma conta que liga três números: operações por segundo, tamanho do working set e recurso disponível. A conta não precisa ser exata. Precisa ser suficiente para dizer se o cenário cabe, e onde está o limite.

Um modelo simples:

1. **Operações por segundo de pico**, por tipo (leitura, escrita, agregação).
2. **Tamanho do working set**, a parte do dado que é acessada com frequência.
3. **Recurso do nó**: memória para o cache, CPU e IOPS de disco.
4. **Margem de segurança**, de 30% a 50% para absorver picos e manutenção.

Se o working set é maior que a memória disponível para o cache, a latência de leitura vira I/O de disco. Esse é o sinal mais comum de que é hora de escalar verticalmente ou revisar o modelo.

### Exemplo em código — tamanho do working set aproximado

```javascript
// Tamanho das coleções e índices, em GB, para estimar o working set
const estatisticas = db.pedidos.stats()
const dadosGB = estatisticas.size / 1024 ** 3
const indicesGB = estatisticas.totalIndexSize / 1024 ** 3
print(`dados: ${dadosGB.toFixed(2)} GB | índices: ${indicesGB.toFixed(2)} GB`)
```

Esse número mostra o tamanho total, não o working set. O working set é menor, porque boa parte do dado nunca é lido. Para estimá-lo, combine o tamanho com o padrão de acesso medido, e compare com a memória disponível para o cache.

### Armadilhas

- **Teste de performance com dado pequeno.** A consulta que parece rápida na homologação pode explodir em produção.
- **Dado de produção sem anonimização.** O ambiente de teste passa a ser um vazamento.
- **Capacidade sem margem.** Um cluster no limite não aguenta um pico de campanha.
- **Concentração ignorada.** Distribuição uniforme esconde o lojista que derruba o sistema.

> **Caso contínuo — Aurora Marketplace.** Na Tração, antes da campanha de fim de ano, a Aurora cria um ambiente efêmero com dez milhões de pedidos sintéticos, com a mesma concentração de tenants de produção. O teste mostra que o índice de pedidos abertos sustenta a carga, mas o working set passa do limite de memória do cache. A Aurora sobe o tier antes da campanha, com margem de 40%, e destrói o ambiente ao final do teste.

### Para salvar

**"Teste com dado do tamanho e da forma certos, e planeje capacidade com margem. Ambiente pequeno aprova o que produção vai reprovar."**

---

## Capítulo 34 — Da decisão à RFC

> Este guia termina onde as decisões começam a ter dono. Todo o conteúdo anterior serve para uma pergunta concreta: como levar uma decisão de dados do problema até a produção, com registro, validação e revisão? A resposta é um fluxo curto, que combina medição, ADR, RFC e rollout com critérios de volta atrás.

### O erro comum

Tomar a decisão em uma conversa, implementar no fim de semana e descobrir o impacto na segunda-feira. Ou o caminho oposto: escrever uma RFC de vinte páginas para uma mudança que cabe em um índice. Nos dois casos, o processo não está calibrado com o risco.

### O fluxo

1. **Problema com número.** Use o método do capítulo 29 para descrever o sinal e medir a linha de base.
2. **Avaliar a reversibilidade.** Use a análise do capítulo 27 para decidir o tamanho do processo.
3. **Protótipo com dado realista.** Use um ambiente efêmero (capítulo 33) para medir a alternativa.
4. **Decisão registrada.** ADR para decisões de impacto local ou com dono claro. RFC para decisões que envolvem vários times ou exigem discussão.
5. **Rollout com critério de volta atrás.** Feature flag, migração em fases (capítulo 28) ou ambiente paralelo.
6. **Revisão com sinal.** Data marcada e métrica que dispara a reavaliação.

### Use RFC quando

- Mais de um time é afetado pela decisão.
- A mudança altera formato de dado, topologia ou contrato entre serviços.
- Há alternativas com trade-offs significativos e a escolha precisa de discussão.

O template está em templates/rfc-template.md. Ele exige padrões de acesso, plano de rollout e riscos. Esses são os pontos que costumam faltar em propostas de dados.

### Use ADR quando

- A decisão é de um time, com impacto restrito, mas que precisa ficar registrada.
- A RFC já foi aprovada e o ADR registra o resultado final.

O template está em templates/adr-template.md.

### Não use quando

- A mudança é tão pequena que o processo custa mais que o benefício. Um índice criado com `explain` antes e depois pode dispensar qualquer documento além de um comentário no ticket.
- A RFC vira pré-requisito para tudo. Processo sem limite de tamanho desincentiva a boa prática.

### Troca de arquitetura

| Processo leve | Processo formal |
|---------------|-----------------|
| Rápido para mudanças pequenas | Lento, mas com rastreabilidade |
| Depende da memória do time | Preserva o raciocínio |
| Risco de decisão sem revisão | Revisão agendada e com dono |
| Adequado a times pequenos | Adequado a várias equipes |

### Exemplo em código — critério de volta atrás

Toda mudança de dados precisa de um critério de volta atrás definido antes. Um exemplo simples é uma flag que controla qual caminho de leitura é usado, com métrica de comparação.

```javascript
async function listarPedidos(tenantId) {
  const usarNovoIndice = await flags.get("pedidos-novo-indice", { padrao: false })
  if (usarNovoIndice) {
    // caminho novo: força o índice composto que está em teste
    return db.pedidos.find({ tenantId, status: "pago" })
      .sort({ criadoEm: -1 }).limit(20).hint("tenant_status_criado").toArray()
  }
  return db.pedidos.find({ tenantId, status: "pago" })
    .sort({ criadoEm: -1 }).limit(20).toArray()
}
```

Os dois caminhos devem devolver o mesmo resultado, e a métrica de latência deve ser comparada entre eles. Se o novo caminho piorar o SLO, a flag volta para falso sem deploy.

### Exemplo em código — revisão marcada

A decisão registrada precisa de uma data de revisão e de um sinal. Um cadastro simples no catálogo de dados (capítulo 32) torna a revisão rotineira.

```javascript
db.decisoes.insertOne({
  adr: "ADR-014",
  titulo: "Índice composto de pedidos por tenant e status",
  decididoEm: new Date("2026-12-01"),
  revisarEm: new Date("2027-06-01"),
  sinalDeRevisao: "p95 do painel acima de 300 ms por três dias seguidos",
  responsavel: "time-pedidos"
})
```

O campo `sinalDeRevisao` é o que transforma a revisão em ação. Sem ele, a data passa e ninguém olha.

### Armadilhas

- **RFC sem medição.** A proposta vira opinião com formato bonito.
- **ADR sem revisão.** A decisão fica registrada e nunca é reavaliada, mesmo quando o contexto muda.
- **Rollout sem volta.** Uma mudança sem caminho de reversão transforma incidente em crise.
- **Processo maior que o risco.** Calibre o tamanho do documento ao tamanho da mudança.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora precisa decidir sobre o índice de pedidos abertos. O problema é medido com p95 do painel (capítulo 29), a reversibilidade é classificada como média (capítulo 27), um protótipo é validado em ambiente efêmero (capítulo 33), e a decisão vira ADR-014, com flag de rollout e revisão marcada. Seis meses depois, a revisão confirma o ganho e fecha o ciclo.

### Para salvar

**"Uma decisão de dados termina quando tem dono, medição, critério de volta atrás e data de revisão. Antes disso, ela ainda é uma hipótese."**

---

# Capítulo 0 — Relacional ou documento: como decidir

> A pergunta "SQL ou NoSQL?" é mal formulada. Os dois modelos resolvem bem problemas diferentes, e a maioria dos sistemas de sucesso usa os dois. Este capítulo compara os modelos de forma justa, mostra onde cada um ganha e dá um caminho para decidir sem torcer por nenhum.

Este capítulo vem antes do capítulo 1 de propósito. Se você chegou aqui vindo de um banco relacional, ele é o ponto de partida. Se já usa MongoDB, use-o para testar a escolha que fez.

## O erro comum

Escolher o modelo por moda, por familiaridade ou por uma frase de blog. Quem escolhe "SQL porque sempre usamos" pode modelar um catálogo com centenas de atributos variáveis em colunas esparsas. Quem escolhe "documento porque é flexível" pode acabar com pedidos e pagamentos sem integridade, com a regra de negócio espalhada pela aplicação. Nos dois casos, o problema não era o modelo, mas a falta de uma pergunta antes da escolha.

## Use relacional quando

- As entidades têm relações densas e o padrão de consulta é ad hoc: relatórios que cruzam muitas tabelas, em formatos que mudam toda semana.
- Integridade referencial e restrições precisam ser garantidas pelo próprio banco: chaves estrangeiras, unicidade, regras de check, para todos os clientes do banco, não só para a aplicação que você controla.
- O time já domina SQL, as ferramentas de migração, backup, BI e auditoria, e a equipe é pequena. Esse conhecimento tem valor real.
- O volume cabe em uma instância bem dimensionada, com réplicas de leitura, e a escala horizontal não é prioridade agora.

## Use documento quando

- O dado é lido e escrito como um agregado: um pedido com seus itens, um perfil com preferências, um documento de configuração.
- O schema varia bastante entre registros, como catálogos com atributos específicos por categoria.
- O produto muda o formato dos dados com frequência, e você quer evoluir o schema por versão, sem uma migração global bloqueante (capítulo 28).
- A escala horizontal por uma chave bem escolhida é um requisito real, e não um desejo para o futuro (capítulo 22).

## Não use quando

- **Documento:** o problema é, na prática, relacional, com muitas entidades que se relacionam de forma cruzada e consultas que mudam a cada semana. Usar `$lookup` como padrão é um sinal de que o modelo não é de documento.
- **Relacional:** o agregado é lido inteiro, em milhares de requisições por segundo, e o time precisa de escala horizontal por chave desde o começo. Forçar esse padrão em um modelo de tabelas costuma gerar joins caros e particionamento manual.

## Troca de arquitetura

| Relacional | Documento |
|------------|-----------|
| Integridade garantida pelo banco, com chaves estrangeiras e restrições | Integridade pela validação do schema e pela aplicação (capítulo 1) |
| Joins são o caminho natural, com um otimizador maduro | Joins existem (`$lookup`), mas são caros como padrão; o modelo é o agregado |
| Mudança de schema costuma exigir migração, com cuidado com bloqueios | Schema evolui por versão, com documentos antigos e novos convivendo (capítulo 28) |
| Escala horizontal exige particionamento, com ferramentas específicas | Sharding é um recurso do próprio banco, com chave escolhida pelo time |
| Ecossistema enorme: BI, ORMs, ferramentas de migração, know-how disponível | Ecossistema forte para aplicações, mas com menos ferramentas para análise tradicional |
| Transações entre tabelas são o modo natural de operar | Transações entre documentos existem em replica set e em sharding, com custo maior que a escrita em um documento só |

Duas linhas dessa tabela são mais importantes que as outras: a de integridade e a de mudança de schema. Quase todo arrependimento que o livro descreve começa em uma delas.

## Exemplo em código — o mesmo pedido, nos dois modelos

Um pedido tem cabeçalho, itens e um pagamento. No modelo relacional, cada parte vira tabela, e a integridade é garantida pelo banco:

```sql
CREATE TABLE pedidos (
  id          text PRIMARY KEY,
  loja_id     text NOT NULL REFERENCES lojas (id),
  status      text NOT NULL CHECK (status IN ('pago', 'enviado', 'entregue')),
  total       numeric(12, 2) NOT NULL
);

CREATE TABLE pedido_itens (
  pedido_id   text NOT NULL REFERENCES pedidos (id),
  produto_id  text NOT NULL REFERENCES produtos (id),
  quantidade  integer NOT NULL CHECK (quantidade > 0),
  preco_unit  numeric(12, 2) NOT NULL,
  PRIMARY KEY (pedido_id, produto_id)
);
```

As tabelas `lojas` e `produtos` são omitidas; cada uma tem uma chave `id text`. O mesmo identificador de texto aparece nos dois modelos, para que os exemplos sejam comparáveis.

No modelo de documento, o pedido é lido e escrito como uma unidade, e os itens fazem parte dele:

```javascript
db.pedidos.insertOne({
  lojaId: "loja-42",
  status: "pago",
  total: NumberDecimal("159.80"),
  itens: [
    { produtoId: "prod-1", nome: "Camiseta preta M", precoUnit: NumberDecimal("79.90"), quantidade: 2 }
  ]
})
```

O relacional garante que um item não aponte para um produto inexistente, e que a quantidade seja positiva. O documento entrega o pedido inteiro em uma leitura, e o nome e o preço ficam como registro do momento da compra. Nenhum dos dois é mais correto. Eles fazem perguntas diferentes: "essa referência é válida?" e "qual era o pedido inteiro?".

## Armadilhas

- **Tratar o documento como tabela.** Criar uma coleção para cada entidade, com referências em todo lugar, reproduz o modelo relacional com um custo maior e sem as garantias dele.
- **Tratar a tabela como depósito de JSON.** Colunas JSON existem no PostgreSQL e em outros bancos. Se tudo vira um campo JSON, o banco não ajuda mais na integridade, e o relacional perde a vantagem.
- **Decidir pelo caso de hoje.** O modelo precisa servir ao padrão de acesso dos próximos anos. Escolha com as consultas que você consegue descrever, e registre a decisão em um ADR (capítulo 32).

> **Caso contínuo — Aurora Marketplace.** A Aurora é um marketplace com lojistas externos, e o livro acompanha a empresa por três fases: o MVP (a primeira versão em produção), a Tração (a fase em que o uso é recorrente) e a escala. Na fase inicial, a Aurora modela pedidos e pagamentos em um banco relacional, porque a integridade entre pedido, pagamento e estoque é a regra mais importante do produto. O catálogo, com atributos que variam por categoria de lojista, fica em MongoDB. Quando o volume de campanhas cresce, a Aurora revisa a decisão com medições de carga, e não com preferência. Os pedidos continuam relacionais porque a regra de integridade não mudou; o que muda é a escala.

## Para salvar

**"Relacional garante a relação entre os dados. Documento entrega o agregado inteiro. Escolha pela pergunta que o produto mais faz."**

---

# Mapa de leitura por perfil

O guia tem 34 capítulos e foi escrito para ser lido em ordem. Quem tem pouco tempo pode seguir uma trilha pelo seu papel. Os capítulos dentro de cada trilha estão na ordem sugerida.

## Arquiteto ou tech lead

Quer decidir o modelo, a topologia e o custo, e registrar essas decisões.

1. Cap. 0 e cap. 1: relacional ou documento, e o que o MongoDB resolve bem
2. Cap. 2 e cap. 16: embed x reference
3. Cap. 5 e cap. 24: cargas separadas e multi-tenancy
4. Cap. 14 e cap. 15: monólito, microsserviços e dono do dado
5. Cap. 18 e cap. 19: views, change streams e outbox
6. Cap. 21: consistência por operação
7. Cap. 22 e cap. 26: sharding e o que adiar
8. Cap. 27, cap. 31 e cap. 32: reversibilidade, custo e governança
9. Cap. 34: da decisão à RFC

## Desenvolvedor de backend

Quer escrever consultas, modelar documentos e não quebrar produção.

1. Cap. 2: modelo de documento
2. Cap. 6 e cap. 7: índices e `explain`
3. Cap. 9: transações e concorrência
4. Cap. 19 e cap. 20: efeitos assíncronos e idempotência
5. Cap. 21: leituras e escritas
6. Cap. 28: mudar o schema sem downtime
7. Cap. 25: escolha de identificadores

Labs recomendados: lab-01, lab-02, lab-05, lab-11.

## DBA, SRE ou plantão

Quer operar o cluster com segurança e saber quando ele está doente.

1. Cap. 10: segurança em camadas
2. Cap. 11: backup e restauração testada
3. Cap. 12: conexões, cache e replicação
4. Cap. 7: profiler e consultas lentas
5. Cap. 29: métricas com percentil
6. Cap. 30: ambiente gerenciado
7. Cap. 33: capacidade e ambientes de teste

Labs recomendados: lab-07, lab-08, lab-09.

## Produto ou gestor

Quer entender o custo das escolhas e o que pode ser adiado, sem entrar em sintaxe.

1. Cap. 1: o que o MongoDB faz bem
2. Cap. 13: recursos que mudam o produto
3. Cap. 26: o que adiar
4. Cap. 27: custo de reversibilidade
5. Cap. 31: custo como parte da arquitetura

Os capítulos desta trilha não exigem laboratório.

---

# Checklist final — antes de mudar a arquitetura

Use este checklist antes de aprovar qualquer mudança que afete modelo de dados, índices, topologia, consistência ou custo. Cada item pede evidência: um número, um link para o ADR ou RFC, ou o resultado de um teste.

**Mudança:** ______________________
**Responsável:** ______________________
**ADR ou RFC relacionada:** ______________________

---

## 1. O problema

- [ ] O problema foi descrito com um sinal mensurável (capítulo 29)
- [ ] Existe linha de base medida antes da mudança
- [ ] O impacto no usuário ou no negócio está explícito
- [ ] A solução atende o problema descrito, e não um problema imaginado

## 2. Modelo de dados

- [ ] A relação entre entidades foi classificada com a matriz embed/reference (capítulo 16)
- [ ] Nenhum array cresce sem limite conhecido (capítulo 2)
- [ ] Os tipos de campo estão definidos e validados no schema (capítulo 1)
- [ ] Identificadores têm tipo definido e documentado (capítulo 25)
- [ ] A evolução de schema tem plano em fases, com retomada (capítulo 28)

## 3. Padrões de acesso e índices

- [ ] As consultas críticas estão listadas, com frequência de pico
- [ ] Cada índice novo atende uma consulta real, verificada com `explain("executionStats")` (capítulos 6 e 7)
- [ ] A ordem dos campos segue a regra ESR quando aplicável
- [ ] Índices existentes que ficam redundantes foram identificados
- [ ] O custo de escrita adicional foi medido

## 4. Consistência e transações

- [ ] Cada leitura crítica tem `readConcern` e `readPreference` definidos (capítulo 21)
- [ ] Escritas críticas usam `writeConcern` adequado
- [ ] Transações são curtas, sem chamadas externas dentro do bloco (capítulo 9)
- [ ] Efeitos externos têm idempotência e registro para reprocessamento (capítulos 19 e 20)

## 5. Operação e resiliência

- [ ] Backup cobre a mudança, e a restauração foi testada (capítulo 11)
- [ ] Limites de conexão e de pool foram recalculados (capítulo 12)
- [ ] Métricas e alertas novos têm dono e ação definida
- [ ] Existe critério de volta atrás antes do rollout (capítulo 34)

## 6. Segurança e isolamento

- [ ] Papéis novos seguem o mínimo necessário (capítulo 10)
- [ ] Dados sensíveis estão identificados e protegidos
- [ ] Em multi-tenancy, o isolamento tem teste automatizado (capítulo 24)

## 7. Custo e capacidade

- [ ] O custo adicional foi estimado e atribuído a um dono (capítulo 31)
- [ ] O working set e a margem de capacidade foram verificados (capítulo 33)
- [ ] O teste usou dado com volume e distribuição realistas

## 8. Decisão e revisão

- [ ] A reversibilidade foi classificada (capítulo 27)
- [ ] O ADR ou RFC foi registrado, com alternativas e riscos
- [ ] Existe data de revisão e sinal que dispara a reavaliação (capítulo 32)
- [ ] O catálogo de dados foi atualizado com o dono e a retenção

---

# Apêndice A — Certificações e trilhas de evolução

Este apêndice sugere caminhos de estudo para aprofundar os temas do guia. Certificações e cursos mudam com frequência. Confira sempre o catálogo atual do fornecedor antes de planejar um investimento de tempo ou dinheiro.

## Trilhas de estudo oficiais

A MongoDB University oferece cursos gratuitos e certificações em formato de prova, com trilhas voltadas a desenvolvedores e a administradores de banco. Procure o catálogo atual pelo nome do provedor. Os temas mais relevantes para este guia são:

- Modelagem de dados e padrões de schema
- Índices, consultas e análise de desempenho
- Agregação e pipelines
- Administração, segurança e backup
- Operação em ambiente gerenciado

## Trilhas por tema do guia

| Tema | Capítulos relacionados | Estudo sugerido |
|------|------------------------|-----------------|
| Modelagem e schema | 1, 2, 16, 28 | Documentação oficial de modelagem e de validação de schema |
| Índices e performance | 6, 7 | Documentação de índices, `explain` e profiler |
| Cache e busca | 3, 4, 17, 23 | Documentação de TTL, Atlas Search e busca vetorial |
| Transações e consistência | 9, 20, 21 | Documentação de transações, `readConcern` e `writeConcern` |
| Segurança | 10, 24 | Documentação de autenticação, papéis e criptografia |
| Backup e recuperação | 11 | Documentação de backup, restauração e oplog |
| Operação | 12, 33 | Documentação de métricas, `serverStatus` e planejamento de capacidade |
| Arquitetura | 14, 15, 19, 22, 26 | Livros e artigos sobre sistemas distribuídos e padrões de integração |
| Governança e custo | 27, 31, 32, 34 | Práticas de FinOps e registro de decisões de arquitetura |

## Sugestões de evolução

1. **Pratique com os laboratórios.** Refaça o lab-01 com a versão que você usa em produção, e meça a diferença.
2. **Leia a documentação da versão exata.** Os exemplos deste guia foram revisados para MongoDB 9.0 (linha atual), e os laboratórios rodam na 9.0.8. Recursos e nomes mudam entre versões.
3. **Escreva um ADR real.** Aplique o template em uma decisão do seu time. O exercício vale mais que qualquer certificado.
4. **Participe de revisões de schema.** Leia propostas de outros times e pergunte pelo padrão de acesso.
5. **Acompanhe o ambiente gerenciado.** Confira as notas de versão do provedor que você usa, principalmente sobre recursos de busca e de análise.

---

# Apêndice B — Referências rápidas

Consulta rápida de operadores, estágios, tipos de índice e comandos do `mongosh` usados no guia. Para a lista completa e a sintaxe exata de cada versão, consulte a documentação oficial.

## Convenção dos exemplos de código

Os blocos têm dois estilos, e o estilo indica o ambiente:

- **`mongosh`:** `db.pedidos.find(...)`, `db.createIndex(...)`, `use admin`. Rodam no shell e nos laboratórios.
- **Driver Node.js:** dentro de funções `async`, com `await` e `db.collection("pedidos")`. É a forma de acessar uma coleção pelo driver. No `mongosh`, a mesma coleção é `db.getCollection("pedidos")` ou `db.pedidos`.

Os capítulos 12, 14, 15, 17, 18, 20, 23, 24, 25, 29, 30 e 34 usam o segundo estilo.

## Operadores de consulta

| Operador | Uso | Exemplo |
|----------|-----|---------|
| `$eq`, `$ne` | Igualdade e diferença | `{ status: { $ne: "cancelado" } }` |
| `$in`, `$nin` | Pertence ou não a uma lista | `{ status: { $in: ["pago", "enviado"] } }` |
| `$gt`, `$gte`, `$lt`, `$lte` | Intervalo | `{ criadoEm: { $gte: ontem } }` |
| `$and`, `$or`, `$nor` | Combinação lógica | `{ $or: [{ a: 1 }, { b: 2 }] }` |
| `$exists` | Campo presente ou ausente | `{ canalOrigem: { $exists: false } }` |
| `$elemMatch` | Elemento de array que satisfaz várias condições | `{ itens: { $elemMatch: { qtd: { $gt: 1 } } } }` |
| `$regex` | Expressão regular (evite sem índice ou âncora) | `{ nome: /^camiseta/i }` |
| `$text` | Busca textual com índice de texto | `{ $text: { $search: "camiseta" } }` |

## Operadores de atualização

| Operador | Efeito |
|----------|--------|
| `$set` | Define o valor de um campo |
| `$unset` | Remove um campo |
| `$inc` | Incrementa um número, de forma atômica |
| `$push` | Adiciona elemento a um array (use `$each` e `$slice` com cuidado) |
| `$addToSet` | Adiciona elemento a um array sem duplicar |
| `$setOnInsert` | Define valor apenas quando o upsert insere |
| `$currentDate` | Define a data atual do servidor |

## Estágios de agregação

| Estágio | Função |
|---------|--------|
| `$match` | Filtra documentos (coloque no início para usar índice) |
| `$project` | Seleciona ou transforma campos |
| `$group` | Agrupa e calcula acumuladores (`$sum`, `$avg`, `$percentile`) |
| `$sort` e `$limit` | Ordena e limita (o índice atende `$sort` quando segue a ordem) |
| `$lookup` | Junção com outra coleção (use com moderação) |
| `$unwind` | Desdobra um array em documentos |
| `$facet` | Executa vários sub-pipelines sobre o mesmo conjunto |
| `$merge` | Grava o resultado em uma coleção (view materializada) |
| `$search` e `$searchMeta` | Busca do Atlas Search, documentos e metadados |
| `$vectorSearch` | Busca por similaridade vetorial, no Atlas |
| `$indexStats` | Estatísticas de uso de cada índice |

## Tipos de índice

| Tipo | Quando usar |
|------|-------------|
| Simples | Consulta por um campo |
| Composto | Consulta por vários campos, com ordem pela regra ESR (capítulo 6) |
| Multichave | Campo que é array (criado automaticamente sobre o array) |
| Único | Garantir que um valor não se repete |
| Parcial | Indexar só um subconjunto de documentos (capítulo 6) |
| TTL | Expirar documentos após um tempo (capítulos 3 e 8) |
| Texto | Busca textual nativa (capítulo 4) |
| Hash | Distribuição uniforme, útil em sharding |
| Wildcard | Campos variáveis em documentos com atributos dinâmicos |
| Geoespacial | Consultas por localização (`2dsphere`) |
| Vetorial | Busca por similaridade, no Atlas (capítulo 5) |

## Comandos úteis do `mongosh`

```mongosh
show dbs                          // lista os bancos
use aurora                        // troca de banco
db.pedidos.getIndexes()           // lista índices da coleção
db.pedidos.stats()                // tamanho de dados e índices
db.pedidos.explain("executionStats").find({ tenantId: "loja-42" })
rs.status()                       // estado do replica set
rs.printSecondaryReplicationInfo() // atraso dos secundários
sh.status()                       // estado do cluster sharded
db.serverStatus()                 // métricas gerais do servidor
db.currentOp({ active: true })    // operações em andamento
db.setProfilingLevel(1, { slowms: 100 })
db.system.profile.find().sort({ ts: -1 }).limit(10)
db.pedidos.hideIndex("nome_do_indice") // oculta sem remover
```

## Tipos BSON que importam

| Tipo | Uso |
|------|-----|
| `ObjectId` | Identificador padrão |
| `UUID` (subtipo 4) | Identificador binário, gerado fora do banco |
| `Decimal128` | Valores monetários (`NumberDecimal`) |
| `Date` | Datas e horários, sempre em UTC no armazenamento |
| `Binary` | Dado binário, inclusive campos cifrados |

---

# Apêndice C — Templates prontos

Os modelos abaixo ficam na pasta `templates/` do repositório. Eles foram feitos para serem copiados e preenchidos no próprio projeto, sem depender deste guia.

## Modelos disponíveis

| Modelo | Quando usar | Arquivo |
|--------|-------------|---------|
| ADR (Architecture Decision Record) | Registrar uma decisão com contexto, alternativas e consequências | templates/adr-template.md |
| RFC (Request for Comments) | Propor uma mudança que envolve discussão entre times | templates/rfc-template.md |
| Checklist de migração | Conduzir uma migração de schema ou de dados em produção | templates/checklist-migration.md |
| Checklist de infraestrutura | Revisar topologia, segurança, backup e custo de um cluster | templates/checklist-infra.md |

## Ordem de uso sugerida

1. Use o **checklist de infraestrutura** para revisar o estado atual antes de propor qualquer mudança.
2. Abra uma **RFC** quando a mudança afetar mais de um time, com padrões de acesso e plano de rollout.
3. Registre a decisão final em um **ADR**, com alternativas e sinal de revisão.
4. Use o **checklist de migração** na execução, do script até a remoção do formato antigo.
5. Use o **checklist final** em `complementos/checklist-final.md` como última revisão antes da aprovação.

## Cabeçalho mínimo para qualquer documento de decisão

```markdown
# Título da decisão

- Status: proposto | aceito | substituído | rejeitado
- Data:
- Responsáveis:
- Sinal de revisão:
- Relacionados: ADR-000, RFC-000
```

Manter o mesmo cabeçalho em todos os documentos facilita buscar decisões por status e por data de revisão.

---

# Apêndice D — Matriz de decisão rápida

Uma linha por decisão que o livro discute. Use para encontrar o capítulo certo rapidamente, e depois leia o capítulo antes de decidir: a matriz resume, não substitui o raciocínio.

| Decisão | Pergunta que a orienta | Caminho quando a resposta é sim | Caminho quando a resposta é não | Capítulo | Laboratório |
|---------|------------------------|---------------------------------|---------------------------------|----------|-------------|
| Modelo do banco | O problema é um agregado lido inteiro, ou um conjunto de relações cruzadas? | Documento | Relacional | 0, 1, 5 | — |
| Embed ou reference | O filho é lido com o pai e tem teto de tamanho? | Embed | Reference | 2, 16 | lab-02 |
| Índice | Existe uma consulta real que o índice serve? | Criar o índice na ordem ESR (igualdade, ordenação, intervalo) e conferir com `explain` | Não criar; medir antes | 6, 7 | lab-01 |
| Medir antes de otimizar | Há uma medição de documentos examinados contra devolvidos? | Otimizar com o plano na mão | Medir antes de qualquer mudança | 7, 29 | lab-01, lab-15 |
| Redis | O cache do MongoDB com TTL resolve, com latência de milissegundos? | Cache no MongoDB | Redis, com o custo de operar mais um sistema | 3, 17 | lab-03, lab-13 |
| Busca | Um índice de texto basta? | Índice de texto do MongoDB | Atlas Search ou motor externo | 4, 23 | lab-04 |
| Dado grande | O dado antigo ainda é lido com frequência? | Arquivamento ou série temporal | Estratégia de ciclo de vida não resolve; avaliar capacidade | 8 | — |
| Transação | A operação precisa ser atômica entre documentos? | Transação, com custo medido | Escrita em um documento só, ou processo assíncrono | 9, 20 | lab-05 |
| Assíncrono | O passo pode acontecer depois sem prejudicar o usuário? | Outbox e processamento assíncrono | Transação síncrona | 19, 20 | lab-11, lab-14 |
| Consistência | A leitura precisa refletir a escrita mais recente? | Leitura no primário, com `majority` | Leitura em secundário, com consistência eventual | 21 | lab-07 |
| Change stream | Outro sistema precisa reagir a mudanças no banco? | Change stream com token guardado | Chamada direta, se a aplicação é a única interessada | 13, 19 | lab-06 |
| View ou materializar | A consulta é cara e o atraso de minutos é aceitável? | View materializada por job | View comum, se a consulta é barata | 18 | lab-16 |
| Sharding | O volume de escrita não cabe em um conjunto de réplicas, e há uma chave que distribui? | Sharding com uma chave que distribui bem (com tenant, quando houver) | Otimizar índices e ciclo de vida antes | 22, 26 | lab-12 |
| Multi-tenancy | Os tenants precisam de isolamento forte? | Banco por tenant, com custo medido | Filtro obrigatório na aplicação, com teste de vazamento | 24 | lab-10 |
| Identificador | Os IDs precisam ser ordenáveis ou gerados fora do banco? | ObjectId ou UUID ordenável, conforme o caso | ObjectId padrão | 25 | — |
| Backup | A restauração já foi testada em ambiente isolado? | Backup com restauração testada | Backup sem teste não é backup | 11 | lab-08 |
| Mudança de schema | A mudança pode acontecer em lotes e com leitura compatível? | Migração em lotes, retomável | Mudança em um deploy só, com janela de manutenção | 28 | lab-09 |
| Ambiente gerenciado | O serviço cobre a operação que o time não quer ter? | Serviço gerenciado, com os limites dele registrados | Autogerenciado, com equipe de operação | 30 | — |
| Custo | O custo por tenant ou por operação é conhecido? | Acompanhar custo por unidade de negócio | Decisão sem número de custo | 31 | — |
| Governança | A decisão tem dono e registro? | ADR com dono e data de revisão | Decisão sem registro, que ninguém consegue reverter | 32, 34 | — |

---

# Glossário

Termos usados no guia, em ordem alfabética. Quando um termo tem um capítulo central, ele aparece entre parênteses.

**ACID.** Propriedades de transação: atomicidade, consistência, isolamento e durabilidade. No MongoDB, documentos individuais são atômicos; transações multi-documento seguem ACID dentro de um replica set ou cluster sharded (cap. 9).

**ADR (Architecture Decision Record).** Registro curto de uma decisão, com contexto, alternativas e consequências (caps. 32 e 34).

**MongoDB Search (antes Atlas Search).** Busca textual e facetada gerenciada pelo Atlas, que usa um índice separado do banco. O nome atual do produto é MongoDB Search; o nome antigo, Atlas Search, ainda é o mais usado por quem conhece a ferramenta desde antes e aparece em muitas páginas da documentação e nos capítulos 4 e 23. Os estágios `$search` e `$searchMeta` mantêm os nomes. Não encontramos data nem anúncio oficial da mudança.

**Balanceador.** Processo do cluster sharded que move chunks entre shards para equilibrar os dados (cap. 22 e lab-12).

**Change stream.** Fluxo de alterações de uma coleção, com token de retomada. Exige replica set ou cluster sharded (cap. 13 e cap. 19).

**Chave de shard.** Campo ou conjunto de campos que decide em qual shard cada documento fica. Trocá-la depois é caro (cap. 22 e cap. 27).

**Chunk.** Faixa de valores da chave de shard que o balanceador move entre shards (cap. 22 e lab-12).

**Coleção de série temporal.** Coleção otimizada para eventos com timestamp, a partir da versão 5.0 (cap. 8).

**Config server.** Replica set que guarda os metadados de um cluster sharded (lab-12).

**Cursor.** Resultado de uma consulta lido em lotes. Consultas grandes devem ser paginadas, não carregadas inteiras.

**Consistência eventual.** Leitura que pode devolver um estado anterior à última escrita, por causa de replicação ou de índice assíncrono (cap. 21).

**Decimal128.** Tipo BSON decimal, usado para valores monetários (cap. 2 e cap. 25).

**Embed (embutir).** Guardar um dado filho dentro do documento pai (cap. 2 e cap. 16).

**ESR (Equality, Sort, Range).** Regra para ordenar os campos de um índice composto: igualdade primeiro, depois ordenação, depois intervalo (cap. 6).

**executionStats.** Modo do `explain` que executa a consulta e mede documentos e chaves lidos (cap. 7).

**Expandir e contrair.** Padrão de migração de schema: o código aceita os dois formatos, os dados migram e o formato antigo é removido em outro deploy (cap. 28).

**hideIndex.** Oculta um índice sem removê-lo, para medir o efeito da remoção antes de confirmá-la. Disponível desde a versão 4.4 (cap. 6).

**Idempotência.** Propriedade de uma operação que pode ser repetida sem efeito extra. É a base para tratar reentregas de mensagens (caps. 11, 19 e 20).

**Índice parcial.** Índice que cobre só os documentos que satisfazem uma condição (cap. 6).

**Índice TTL.** Índice que remove documentos depois de um tempo. A remoção não é imediata (cap. 3 e cap. 8).

**Mongos.** Roteador de um cluster sharded. A aplicação conecta nele, não nos shards (lab-12).

**Multi-tenancy.** Vários clientes (tenants) no mesmo sistema. Pode ser coleção compartilhada, banco por tenant ou cluster por tenant (cap. 24).

**Oplog.** Registro das alterações do primário, usado pela replicação e pelo `mongodump --oplog` (caps. 11 e 13).

**Outbox.** Padrão em que o evento é gravado no banco na mesma transação do dado, e um processo separado o publica (caps. 19 e 20).

**Percentil.** Valor abaixo do qual está uma fração das medições. O p95 mostra a cauda que a média esconde (cap. 29).

**Profiler.** Registro de operações lentas, guardado em `system.profile` (cap. 7 e cap. 12).

**readConcern.** Garantia da leitura: o que ela pode ver (cap. 21).

**readPreference.** Onde a leitura acontece: primário, secundário ou outro (cap. 12 e cap. 21).

**Reference.** Guardar o dado filho em coleção própria e ligá-lo por identificador (cap. 2 e cap. 16).

**Replica set.** Conjunto de nós com um primário e secundários. Transações, change streams e trocas de primário dependem dele (cap. 12 e lab-07).

**Resume token.** Marca de posição de um change stream, usada para retomar depois de uma queda (cap. 13 e lab-06).

**RFC (Request for Comments).** Proposta para discussão entre times, antes da decisão (cap. 34).

**RPO e RTO.** Quanto dado se aceita perder (RPO) e quanto tempo se aceita ficar fora do ar (RTO) (cap. 11).

**Shard.** Um conjunto de réplicas que guarda uma parte dos dados de uma coleção sharded (cap. 22).

**SLI e SLO.** Indicador de nível de serviço (o que se mede) e objetivo de nível de serviço (o valor aceito) (cap. 29).

**Transação.** Conjunto de operações que se confirmam ou se desfazem juntas (cap. 9).

**TTL.** Ver índice TTL.

**UUID.** Identificador de 128 bits. Usar o subtipo 4 do binário do MongoDB (cap. 25).

**View.** Consulta salva com nome. Não guarda resultado; cada leitura executa o pipeline (cap. 18).

**View materializada.** Resultado de uma agregação gravado em uma coleção, atualizado por job (cap. 18 e lab-16).

**Working set.** Parte dos dados que é acessada com frequência e precisa caber na memória (cap. 33).

**WiredTiger.** Motor de armazenamento padrão do MongoDB, com cache em memória (cap. 12).

**writeConcern.** Quantos membros precisam confirmar uma escrita antes da resposta. Desde a versão 5.0, o padrão implícito é `majority` (cap. 21).

---

# Índice remissivo

Cada termo aponta para os capítulos que o citam. A lista é gerada por busca no texto: um termo pode aparecer em um capítulo sem ser central nele, e o glossário traz o capítulo principal.

- **$indexStats**: 6, 31
- **$merge**: 8, 18, 22
- **$vectorSearch**: 5
- **ADR**: 16, 22, 23, 25, 26, 27, 31, 32, 34
- **Atlas Search**: 4, 13, 23, 26, 30
- **Balanceador**: —
- **Cache do WiredTiger**: 12
- **Change stream**: 1, 13, 18, 19, 23, 26
- **Chave de shard**: 1, 8, 22, 26, 27
- **Chunk**: —
- **Coleção de série temporal**: 8
- **Config server**: —
- **Consistência eventual**: 4, 21, 23
- **Decimal128**: 2, 28
- **Embed**: 2, 5, 16, 27, 30
- **ESR**: 6, 7
- **executionStats**: 6, 7
- **Expandir e contrair**: 28
- **hideIndex**: 6
- **Idempotência**: 8, 9, 13, 18, 19, 20, 26, 28
- **mongodump / mongorestore**: 11, 30
- **Mongos**: —
- **Multi-tenancy**: 24, 27
- **Online Archive**: —
- **Oplog**: 11, 13
- **Outbox**: 13, 19, 20
- **Percentil**: 29
- **Profiler**: 7, 12
- **Queryable Encryption**: 10, 13
- **readConcern**: 9, 12, 21
- **readPreference**: 12, 21
- **Reference**: 2, 16, 27
- **Replica set**: 9, 10, 11, 12, 13, 19, 30
- **Resume token**: 13
- **RFC**: 25, 32, 34
- **RPO e RTO**: 11, 30
- **Shard**: 1, 8, 9, 13, 22, 25, 26, 27
- **SLI e SLO**: 29, 34
- **Transação**: 1, 2, 5, 9, 14, 15, 16, 18, 19, 20, 26
- **UUID**: 25
- **View**: 18
- **View materializada**: 18
- **WiredTiger**: 12
- **Working set**: 6, 8, 12, 26, 33
- **writeConcern**: 9, 21
- **Índice parcial**: 6
- **Índice TTL**: 3, 8, 17

---

# Referências bibliográficas

Esta lista reúne as fontes usadas para checar as afirmações técnicas do guia, organizadas por capítulo. Cada item traz uma marca de situação:

- **[verificado]**: o conteúdo foi conferido nesta revisão, em documentação oficial ou fonte equivalente, na versão indicada.
- **[indicado]**: fonte de referência para aprofundar. Não foi consultada nesta revisão, e precisa ser conferida antes de citar um trecho específico.

A documentação do MongoDB muda entre versões. Sempre que um comportamento depender da versão, confirme na página da versão que você usa (o seletor de versões fica no topo de cada página da documentação).

---

## Documentação oficial do MongoDB

### Geral e versões

- [verificado] Release Notes do MongoDB 7.0: https://www.mongodb.com/docs/manual/release-notes/7.0/
- [verificado] Limites e thresholds (tamanho de documento, transações, sessões): https://www.mongodb.com/docs/manual/reference/limits/
- [verificado] Parâmetros de servidor (inclui `transactionLifetimeLimitSeconds`, padrão 60): https://www.mongodb.com/docs/manual/reference/parameters/
- [verificado] Padrões de read concern e write concern por versão: https://www.mongodb.com/docs/manual/reference/mongodb-defaults/
- [verificado] Opções de configuração do `mongod` (inclui `net.bindIp`, padrão `localhost`): https://www.mongodb.com/docs/manual/reference/configuration-options/

### Capítulo 1 e 2 — Documentos, validação e tamanho

- [verificado] Documentos e limite BSON de 16 MiB: https://www.mongodb.com/docs/manual/core/document/
- [verificado] Limites e thresholds (mesmo tema, com versões): https://www.mongodb.com/docs/manual/reference/limits/
- [indicado] Validação de schema: a visão geral foi conferida, mas a sintaxe `$jsonSchema`, `validationLevel` e `validationAction` precisa ser conferida na página de referência dessa opção: https://www.mongodb.com/docs/manual/core/schema-validation/

### Capítulo 3 — TTL e cache

- [verificado] Índices TTL, com o processo de remoção executado a cada 60 segundos e a remoção não imediata: https://www.mongodb.com/docs/manual/core/index-ttl/
- [verificado] Tutorial de expiração de dados: https://www.mongodb.com/docs/manual/tutorial/expire-data/

### Capítulo 4 — Busca

- [verificado] Índices de texto, incluindo a regra de igualdade nos campos que precedem o campo de texto em índice composto, e a recomendação de MongoDB Search para novos projetos: https://www.mongodb.com/docs/manual/core/indexes/index-types/index-text/
- [verificado] Restrições de índices de texto: https://www.mongodb.com/docs/manual/core/indexes/index-types/index-text/text-index-restrictions/
- [verificado] MongoDB Search (antigo Atlas Search), com os estágios `$search` e `$searchMeta`: https://www.mongodb.com/docs/atlas/atlas-search/

### Capítulo 5 — Vetores

- [verificado] Estágio `$vectorSearch`, com a exigência de que os campos de filtro estejam no índice vetorial: https://www.mongodb.com/docs/manual/reference/operator/aggregation/vectorSearch/

### Capítulos 6 e 7 — Índices, `explain` e profiler

- [verificado] `$indexStats` (contadores zerados a cada reinício do `mongod`): https://www.mongodb.com/docs/manual/reference/operator/aggregation/indexStats/
- [verificado] Medir o uso de índices: https://www.mongodb.com/docs/manual/tutorial/measure-index-use/
- [verificado] Remover índices desnecessários: https://www.mongodb.com/docs/manual/data-modeling/design-antipatterns/unnecessary-indexes/
- [verificado] Índices ocultos (`hideIndex`, a partir da versão 4.4): https://mongodb.com/docs/v4.4/reference/method/db.collection.hideindex
- [verificado] `cursor.explain()`, com os modos `queryPlanner` (padrão), `executionStats` e `allPlansExecution`: https://www.mongodb.com/docs/manual/reference/method/cursor.explain/
- [verificado] Database Profiler, com a coleção `system.profile`, os níveis 0, 1 e 2, e `slowms` (padrão 100 ms): https://www.mongodb.com/docs/manual/tutorial/manage-the-database-profiler/

### Capítulo 8 — Séries temporais e ciclo de vida

- [verificado] Granularidade de coleções de série temporal (introduzidas na versão 5.0): https://www.mongodb.com/docs/manual/core/timeseries/timeseries-granularity/
- [verificado] Remoção automática de séries temporais com TTL: https://www.mongodb.com/docs/v7.0/core/timeseries/timeseries-automatic-removal/
- [verificado] Operador `$percentile`, introduzido na versão 7.0: https://www.mongodb.com/docs/manual/reference/operator/aggregation/percentile/
- [verificado] Expressão `$dateTrunc`, introduzida na versão 5.0, com ancoragem de intervalos em 2000-01-01 (relevante para `binSize` diferente de uma unidade simples): https://www.mongodb.com/docs/manual/reference/operator/aggregation/dateTrunc/

### Capítulos 9 e 20 — Transações

- [verificado] Transações e considerações de produção, incluindo o limite de vida da transação: https://www.mongodb.com/docs/manual/core/transactions-production-consideration/
- [verificado] Transações (visão geral): https://www.mongodb.com/docs/manual/core/transactions/

### Capítulo 10 — Segurança

- [verificado] Criação de usuários e papéis por banco (`db.createUser`): https://www.mongodb.com/docs/manual/reference/method/db.createuser/
- [verificado] Visão geral de segurança (autenticação, autorização, TLS e auditoria): https://www.mongodb.com/docs/manual/security/
- [verificado] Queryable Encryption, com os tipos de consulta suportados (igualdade, intervalo, prefixo, sufixo e substring): https://www.mongodb.com/docs/manual/core/queryable-encryption/reference/supported-operations/

### Capítulo 11 — Backup e restauração

- [verificado] `mongodump` (inclui `--oplog`, exclusivo de replica set, e incompatível com `--db`, `--collection` e `--query`): https://www.mongodb.com/docs/database-tools/mongodump/
- [verificado] `mongorestore` (inclui `--dryRun`, que executa sem importar dados): https://www.mongodb.com/docs/database-tools/mongorestore/
- [verificado] Backup e restauração com as ferramentas do MongoDB: https://www.mongodb.com/docs/manual/tutorial/backup-and-restore-tools/

### Capítulo 12 — Operação, conexões e cache

- [verificado] Pools de conexão no driver Node.js (`maxPoolSize` padrão 100, `waitQueueTimeoutMS` padrão 0): https://www.mongodb.com/docs/drivers/node/current/connect/connection-options/connection-pools/
- [verificado] Motor WiredTiger e tamanho padrão do cache (maior entre 50% de (RAM − 1 GB) e 0,256 GB): https://www.mongodb.com/docs/manual/core/wiredtiger/
- [verificado] `serverStatus`, campos `connections.current`, `available`, `totalCreated` e `rejected` (este a partir da 6.3): https://www.mongodb.com/docs/manual/reference/command/serverstatus/

### Capítulo 13 e 19 — Change streams

- [verificado] Change streams (requer replica set ou cluster sharded, e retomada depende do oplog): https://www.mongodb.com/docs/manual/changestreams/
- [verificado] `db.collection.watch()`: https://www.mongodb.com/docs/manual/reference/method/db.collection.watch/

### Capítulo 21 — Consistência

- [verificado] `readConcern` `local`: https://www.mongodb.com/docs/manual/reference/read-concern-local/
- [verificado] `writeConcern` (padrão implícito `majority` a partir da versão 5.0): https://www.mongodb.com/docs/manual/reference/write-concern/
- [verificado] `$merge` com `whenMatched: "keepExisting"` e `whenNotMatched: "insert"` (usado na recomendação de não sobrescrever dados): https://www.mongodb.com/docs/manual/reference/operator/aggregation/merge/
- [verificado] Padrões por versão de read e write concern: https://www.mongodb.com/docs/manual/reference/mongodb-defaults/

### Capítulo 22, 24 e 25 — Sharding, multi-tenancy e identificadores

- [verificado] Sharding (visão geral, com nota sobre sharding por hash para chaves que crescem de forma monotônica). A escolha da chave está na página 'Choose a Shard Key', linkada a partir dela: https://www.mongodb.com/docs/manual/sharding/
- [verificado] Tipos BSON, incluindo UUID (subtipo 4) e `Decimal128`: https://www.mongodb.com/docs/manual/reference/bson-types/
- [verificado] RFC 9562 (maio de 2024), que define o UUID versão 7 como baseado em tempo Unix: https://www.rfc-editor.org/rfc/rfc9562 . Teste local no MongoDB 9.0.8 (nesta revisão): UUIDv7 gravado como binário subtipo 4 manteve a ordem de inserção no índice `_id`. Não confirmamos se as bibliotecas dos drivers geram UUIDv7.

### Capítulo 23 — Busca dedicada

- [indicado] MongoDB Search (antigo Atlas Search) e a comparação com outros motores: documentação do MongoDB Search, conferida apenas na visão geral (ver capítulo 4).

### Capítulo 30 — Ambiente gerenciado

- [verificado] Documentação do Atlas, com a seção de backup e restauração: https://www.mongodb.com/docs/atlas/ . Online Archive tem documentação própria: https://www.mongodb.com/docs/atlas/online-archive/overview/ (a existência da página foi conferida nesta revisão; o conteúdo, não).

### Ambiente de laboratório

- [indicado] Repositório oficial das imagens Docker do MongoDB. O repositório existe e o link responde; qual shell vem em cada imagem está no Dockerfile de cada versão, que deve ser conferido antes de depender dele: https://github.com/docker-library/mongo
- [verificado] Instalação do `mongosh`: https://www.mongodb.com/docs/mongodb-shell/install/

---

## Livros e textos de arquitetura

Estas obras embasam os temas de arquitetura. São indicações de leitura, não citações do guia. A existência, a edição e a data de cada uma foram conferidas nas páginas do editor ou em catálogos; o conteúdo dos livros não foi lido.

- [verificado] KLEPPMANN, Martin. *Designing Data-Intensive Applications*. O'Reilly, 1ª edição, 2017 (ISBN 978-1-4493-7332-0 em brochura; o ISBN da versão eletrônica varia entre fontes, então confira na página da O'Reilly antes de citar). Existe uma 2ª edição, de Kleppmann e Riccomini; este guia cita a 1ª. Relevante para os capítulos 9, 19, 20, 21 e 22 (replicação, transações, consistência e particionamento). Confirmado na página do O'Reilly: https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/
- [verificado] BRADSHAW, Shannon; BRAZIL, Eoin; CHODOROW, Kristina. *MongoDB: The Definitive Guide*. O'Reilly, 3ª edição, dezembro de 2019 (ISBN 9781491954454, da versão indicada pela O'Reilly; o colofão impresso traz outro ISBN, e a versão eletrônica tem ISBN próprio, então confirme o formato antes de citar). O livro descreve o MongoDB 4.2, então as versões posteriores não estão cobertas. Relevante para os capítulos 1 a 8 e 12: https://www.oreilly.com/library/view/mongodb-the-definitive/9781491954454
- [verificado] NEWMAN, Sam. *Building Microservices*. O'Reilly, 2ª edição, agosto de 2021, 612 páginas. Confirmado na página do O'Reilly: https://www.oreilly.com/library/view/building-microservices-2nd/9781492034018/ . Relevante para os capítulos 14 e 15.
- [verificado] NYGARD, Michael T. *Release It!* Pragmatic Bookshelf, 2ª edição, janeiro de 2018. Confirmado nos metadados do O'Reilly, que lista a Pragmatic Bookshelf como editora: https://www.oreilly.com/library/view/release-it-2nd/9781680504552 . Relevante para os capítulos 12 e 20 (pools, falhas em cascata e retentativas).
- [indicado] NYGARD, Michael T. "Documenting Architecture Decisions". Blog da Cognitect, 15 de novembro de 2011: https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions . Origem do formato ADR usado em `templates/adr-template.md`. A existência do texto nesse endereço foi confirmada, mas o texto integral não foi lido; o formato foi confirmado por fontes secundárias, então confira a fonte original antes de citar trechos.
- [verificado] Comunidade ADR (definição e propósito dos registros de decisão de arquitetura): https://adr.github.io/
- [verificado] GOOGLE. *Site Reliability Engineering*. O'Reilly, 2016. Título confirmado na página oficial, que também lista a 2ª edição. Disponível em https://sre.google/books/ . Relevante para o capítulo 29 (SLI, SLO e orçamento de erro).
- [indicado] Distinção entre "portas de uma via" (irreversíveis) e "portas de duas vias" (reversíveis), atribuída à carta anual aos acionistas da Amazon de 2015. A ideia foi confirmada por fontes secundárias, mas a carta original não foi conferida. Relevante para o capítulo 27.

---

## Como usar esta lista

1. Antes de publicar um capítulo, confira cada item marcado como [indicado] e troque-o por um link verificado, se possível.
2. Ao citar um comportamento, prefira a página da versão exata do MongoDB que o seu time usa.
3. Se uma afirmação do guia não tiver fonte verificada, ela deve ser tratada como hipótese até ser checada.

---
