## Capítulo 11 — Backup que nunca foi restaurado não é backup

> Backup é uma hipótese. Ele só vira fato quando uma restauração completa acontece em ambiente isolado, dentro de um tempo conhecido, e os dados restaurados passam em uma verificação. Muitos times descobrem que o backup não funciona no dia em que mais precisam dele.

> 🧪 **Laboratório relacionado:** [lab-08 — Backup e restauração](../labs/lab-08-backup-restauracao/README.md)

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
