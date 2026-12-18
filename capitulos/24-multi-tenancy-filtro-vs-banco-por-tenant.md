## Capítulo 24 — Multi-tenancy: filtro na aplicação vs. banco por tenant

> Em um SaaS, cada cliente é um tenant. A decisão de como isolar os dados desses clientes define custo, segurança, operação e capacidade de cobrar por recurso. Não há uma resposta única. Há três modelos principais, cada um com um ponto de falha diferente.

> 🧪 **Laboratório relacionado:** [lab-10 — Multi-tenancy](../labs/lab-10-multi-tenancy/README.md)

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
