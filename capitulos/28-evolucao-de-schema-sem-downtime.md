## Capítulo 28 — Evolução de schema sem downtime

> Schema flexível não elimina a mudança de schema. Ele só deixa a mudança acontecer em produção, com documentos antigos e novos convivendo na mesma coleção. Evoluir sem downtime é uma questão de ordem: primeiro o código que aceita os dois formatos, depois a migração, e só então a remoção do formato antigo.

> 🧪 **Laboratório relacionado:** [lab-09 — Evolução de schema](../labs/lab-09-evolucao-schema/README.md)

### O erro comum

Mudar o formato de um campo, fazer deploy e rodar um script que converte tudo de uma vez, no mesmo horário. Durante a conversão, o código novo lê documentos antigos e falha, e o código antigo lê documentos novos e falha. O resultado é uma janela de erros que o time chama de "migração rápida".

### Padrão expandir e contrair

A migração segura tem fases. Cada fase é um deploy independente, e cada uma pode ser revertida.

1. **Expandir:** o código passa a aceitar os dois formatos na leitura.
2. **Migrar dados:** um job converte os documentos antigos em lotes, idempotente.
3. **Escrever no novo formato:** o código passa a escrever só no formato novo, depois que a migração está completa.
4. **Contrair:** o código antigo é removido, e o campo antigo sai do banco.

Cada passo pode parar sem deixar o sistema inconsistente.

### Use versionamento explícito quando

- A mudança afeta muitos consumidores ou documentos antigos vão existir por muito tempo.
- O time precisa saber, em cada documento, qual versão de schema ele usa.

Um campo `schemaVersion` no documento permite que a leitura trate cada formato e que o job de migração saiba o que falta converter.

### Não use quando

- A mudança é pequena, em uma coleção sem consumidores externos, com volume baixo. Uma migração simples pode bastar, com janela de manutenção curta.
- O versionamento vira camada permanente sem data de remoção. Versão antiga precisa de prazo.

### Troca de arquitetura

| Migração em uma etapa | Expandir e contrair |
|-----------------------|---------------------|
| Mais rápida de executar | Mais lenta, com várias etapas |
| Janela de erro durante a migração | Sem janela de erro, com código de transição |
| Reversão difícil | Cada etapa pode ser revertida |
| Menos código | Código temporário que precisa ser removido |

### Exemplo em código — leitura que aceita os dois formatos

Um campo que era `preco` como número passa a ser `precoDecimal` como `Decimal128`. A leitura prefere o novo e cai para o antigo.

```javascript
function lerPreco(produto) {
  if (produto.precoDecimal !== undefined) {
    return produto.precoDecimal
  }
  // formato antigo: número em reais, ainda não migrado
  return NumberDecimal(produto.preco.toFixed(2))
}
```

Esse código fica em produção até a migração estar completa e verificada. Depois, a branch do formato antigo é removida em um deploy separado.

### Exemplo em código — migração em lotes e idempotente

```javascript
const LOTE = 1000
let migrados = 0

while (true) {
  const docs = db.produtos.find(
    { precoDecimal: { $exists: false }, preco: { $exists: true } },
    { _id: 1, preco: 1 }
  ).limit(LOTE).toArray()

  if (docs.length === 0) break

  const operacoes = docs.map(d => ({
    updateOne: {
      filter: { _id: d._id, precoDecimal: { $exists: false } },
      update: { $set: { precoDecimal: NumberDecimal(d.preco.toFixed(2)) } }
    }
  }))
  db.produtos.bulkWrite(operacoes, { ordered: false })
  migrados += docs.length
  print(`migrados: ${migrados}`)
  sleep(200) // pausa para não competir com o tráfego
}
```

O filtro `precoDecimal: { $exists: false }` faz o job ser retomável: se ele parar, basta rodar de novo. Já o `filter` dentro de `updateOne` impede que um documento já migrado seja sobrescrito por uma execução concorrente. Lembre-se de criar um índice que suporte o filtro, senão cada lote vira uma varredura.

### Armadilhas

- **Remover o campo antigo cedo demais.** Um consumidor que ainda lê o campo antigo quebra sem aviso.
- **Migração sem retomada.** Um job que para no meio e não sabe onde parou reprocessa tudo ou deixa lacunas.
- **Escrita dupla sem fonte de verdade.** Se o código escreve nos dois formatos, decida qual é o oficial e valide a consistência.
- **Versão de schema sem dono.** Sem data de remoção, o código de transição fica para sempre.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o campo de preço dos produtos passa de número para decimal. A Aurora faz a mudança em quatro deploys: leitura dupla, job de migração com lotes e retomada, escrita só no formato novo, e remoção do código antigo duas semanas depois, com verificação de contagem. Nenhuma janela de erro é necessária, e o job roda em horário de baixa carga.

### Para salvar

**"Mude o código para aceitar os dois formatos antes de mudar os dados. Mude os dados antes de remover o formato antigo."**
