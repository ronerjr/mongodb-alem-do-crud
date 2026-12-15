## Capítulo 16 — Embed vs. reference: matriz de decisão

> O capítulo 2 explicou o raciocínio por trás de embed e reference. Este capítulo transforma o raciocínio em uma matriz que o time pode aplicar em revisão de modelo, com perguntas objetivas e uma decisão registrada.

> 🧪 **Laboratório relacionado:** [lab-02 — Embed vs. reference](../labs/lab-02-embed-vs-reference/README.md)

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
