## Capítulo 15 — Banco compartilhado vs. banco por serviço

> Quando um sistema é dividido em serviços, a pergunta seguinte é onde cada um guarda seus dados. Banco compartilhado parece atalho e costuma virar acoplamento invisível. Banco por serviço dá independência, mas transfere para a aplicação a consistência entre serviços. Não existe opção gratuita, existe a opção cujo custo o time consegue pagar.

> 🧪 **Laboratório relacionado:** [lab-10 — Multi-tenancy](../labs/lab-10-multi-tenancy/README.md)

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
