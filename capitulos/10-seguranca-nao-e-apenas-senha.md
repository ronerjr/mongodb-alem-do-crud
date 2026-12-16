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
