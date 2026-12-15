# PARTE 5 — MongoDB preparado para o futuro

## Capítulo 13 — Recursos que desbloqueiam novos produtos

> Alguns recursos do MongoDB mudam o que o produto consegue fazer, não só como ele faz o que já faz. Change streams permitem reagir a cada alteração em tempo real. Busca vetorial abre recomendação por semelhança. Séries temporais tornam telemetria barata. Cada um tem custo e pré-requisito. Esta parte do guia serve para decidir quando vale adotar, não para encantar com a lista.

> 🧪 **Laboratório relacionado:** [lab-06 — Change streams](../labs/lab-06-change-streams/README.md)

### O erro comum

Adotar um recurso porque ele é novo ou porque apareceu em uma palestra, sem um produto que precise dele. O resultado é uma peça a mais para operar, com dono incerto e nenhuma métrica que mostre que valeu a pena. O erro inverso é reconstruir na aplicação, com polling e tabelas de controle, algo que o banco já sabe fazer.

### Use recursos avançados quando resolvem um problema que você já tem

- **Change streams:** a aplicação precisa reagir a mudanças de dados sem consultar a coleção em loop. Exemplos: atualizar um índice de busca, notificar outro serviço, invalidar um cache.
- **Busca vetorial:** a funcionalidade exige similaridade semântica e precisa filtrar pelos mesmos documentos do catálogo (ver Capítulo 5).
- **Séries temporais:** o volume é alto, com escrita sequencial e consulta por intervalo de tempo (ver Capítulo 8).
- **Criptografia no nível do campo:** há dado sensível que precisa ser consultável, ou que não pode ser lido nem por quem administra o banco.

### Não use quando

- O problema é de um único processo e não há outro consumidor. Uma fila em memória ou um evento local resolvem sem a complexidade de um stream.
- A reação precisa ser transacional com a escrita original, e o consumidor é outro sistema. Nesse caso, o padrão de outbox costuma ser mais seguro (ver Capítulo 19).
- O time não consegue operar o recurso. Recurso sem operação vira falha silenciosa.

### Troca de arquitetura

| Change streams | Polling na aplicação |
|----------------|----------------------|
| Reação quase imediata a cada alteração | Latência igual ao intervalo de consulta |
| Exige replica set ou cluster sharded | Funciona em qualquer topologia |
| Depende de retomada correta com token | Simples de implementar, difícil de escalar |
| Carga proporcional às mudanças | Carga proporcional à frequência do polling, mesmo sem mudanças |
| Pode perder eventos se o oplog estourar antes da retomada | Não perde eventos, mas pode repetir leituras |

### Exemplo em código — change stream com retomada

Um consumidor que reage a mudanças de pedidos precisa guardar o token de retomada, para continuar de onde parou depois de uma queda. Sem isso, reinícios geram lacunas.

```javascript
// stubs de exemplo: `processar` e `guardarToken` são do seu sistema,
// e `tokenGuardado` vem do armazenamento onde o token foi salvo
const processar = (evento) => print(`processado: ${evento.operationType}`)
const guardarToken = (token) => {}
const tokenGuardado = null

const fluxo = db.pedidos.watch(
  [
    { $match: { operationType: { $in: ["insert", "update"] } } }
  ],
  { fullDocument: "updateLookup" }
)

while (fluxo.hasNext()) {
  const evento = fluxo.next()
  // processa o evento de forma idempotente
  processar(evento)
  // guarda evento._id como token para retomar depois
  guardarToken(evento._id)
}

// Ao reiniciar, abra o stream a partir do último token guardado
// (o pipeline é o mesmo array de $match usado acima)
const fluxoRetomado = db.pedidos.watch(
  [{ $match: { operationType: { $in: ["insert", "update"] } } }],
  { fullDocument: "updateLookup", resumeAfter: tokenGuardado }
)
```

Três pontos de atenção. Primeiro, o consumidor precisa ser idempotente, porque um reinício pode reentregar eventos. Segundo, o `$match` no pipeline reduz o tráfego e o trabalho do consumidor. Terceiro, o oplog tem tamanho limitado: se o consumidor ficar parado por tempo maior que a janela do oplog, o token deixa de ser válido e o consumidor precisa de uma recarga completa.

### Exemplo em código — criptografia no nível do campo

Para um campo como CPF do comprador, a criptografia no cliente impede que administradores leiam o dado, mesmo com acesso ao banco. Os detalhes de configuração dependem do driver e do provedor de chaves, e não cabem neste capítulo. O princípio é este: a chave não fica no banco.

```javascript
// Conceito: o campo chega ao banco já cifrado pelo driver
// { nome: "Ana", cpf: <Binary cifrado> }
// A aplicação decifra com uma chave que vive fora do cluster
```

Consulta por campo cifrado exige um mecanismo específico, como Queryable Encryption, e tem limitações de tipo de consulta. Antes de adotar, confirme quais consultas o produto precisa e se elas são suportadas na versão que você usa.

### Armadilhas

- **Adotar sem o pré-requisito.** Change streams não funcionam em um servidor standalone. Verifique a topologia antes de planejar.
- **Consumidor não idempotente.** Reentrega é normal. Processar duas vezes o mesmo pagamento é um incidente.
- **Oplog pequeno.** Em volumes altos, a janela de retomada pode ser de horas. Dimensione e monitore.
- **Recurso novo sem plano de operação.** Quem vai olhar quando o consumidor atrasar?

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time de busca precisa atualizar o índice do Atlas Search quando um produto muda de preço. Antes, o job fazia varredura a cada cinco minutos. A Aurora troca o job por um change stream com `$match` em `update` de produtos, com token guardado a cada lote processado. A latência de atualização cai de minutos para segundos, e a Aurora mede o atraso do consumidor como métrica de operação.

### Para salvar

**"Um recurso novo só vale quando resolve um problema que você já mediu. Antes de adotar, descubra quem opera."**
