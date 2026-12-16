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
