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
