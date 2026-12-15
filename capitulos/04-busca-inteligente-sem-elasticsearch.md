## Capítulo 4 — Busca inteligente sem Elasticsearch

> Busca textual costuma ser o primeiro motivo para trazer um motor externo. Às vezes ele é necessário. Mas muitas buscas que parecem exigir Elasticsearch são, na verdade, problemas de índice, de normalização de texto e de expectativa de relevância.

> 🧪 **Laboratório relacionado:** [lab-04 — Busca](../labs/lab-04-busca/README.md)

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
