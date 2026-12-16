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
