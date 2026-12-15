## Capítulo 30 — O que muda em ambiente gerenciado

> Este guia usa `mongosh`, Docker e comandos de servidor porque são o caminho mais transparente para aprender. Em produção, grande parte do time vai operar em um serviço gerenciado, como o Atlas. Ele muda o que você controla, o que você delega e o que precisa conferir. Este capítulo mostra essas diferenças, para que os exemplos do guia sejam traduzidos com cuidado.

> 🧪 **Laboratório relacionado:** [lab-08 — Backup e restauração](../labs/lab-08-backup-restauracao/README.md)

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
