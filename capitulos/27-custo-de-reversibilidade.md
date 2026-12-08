# PARTE 7 — Decisões que sobrevivem à produção e ao time

## Capítulo 27 — Custo de reversibilidade

> Nem toda decisão de arquitetura pesa igual. Escolher o nome de um campo custa pouco para mudar. Escolher a chave de fragmentação de uma coleção de bilhões de documentos custa meses. Antes de decidir, a pergunta útil não é "qual a melhor opção?", e sim "quanto custa voltar atrás se eu estiver errado?".

> 🧪 **Laboratório relacionado:** [lab-09 — Evolução de schema](../labs/lab-09-evolucao-schema/README.md)

### O erro comum

Tratar todas as decisões com o mesmo rigor, ou tratar todas com a mesma leveza. No primeiro caso, o time passa semanas discutindo um nome de campo. No segundo, aprova uma chave de sharding em uma reunião de quinze minutos e descobre o erro quando o cluster já está cheio de dados.

### Portas de duas vias e de uma via

Uma decisão reversível é uma porta de duas vias: dá para passar e voltar com custo baixo. Uma decisão irreversível é uma porta de uma via: quando você passa, o caminho de volta exige reconstrução. Decisões de dados tendem a ser portas de uma via, porque o dado acumulado é o que prende o sistema.

| Decisão | Reversibilidade | Motivo |
|---------|-----------------|--------|
| Nome de campo | Alta | Migração de documentos, com script |
| Índice adicional | Alta | Criar e remover, com custo de tempo |
| Embed ou reference | Média | Migração de dados, com validação |
| Chave de sharding | Baixa | Mudar exige reescrever ou redistribuir a coleção |
| Fornecedor de nuvem | Média a baixa | Migração de dados, operação e contratos |
| Modelo de multi-tenancy | Baixa | Move dados entre bancos ou clusters |
| Formato de identificador | Baixa | Todas as referências precisam mudar |

### Use uma análise rápida de reversibilidade quando

- A decisão afeta dados já existentes ou que vão ser acumulados.
- Outros times ou serviços dependem do formato ou da topologia.
- O custo de voltar atrás inclui downtime, perda de dados ou contrato.

Para decisões de porta de duas vias, decida rápido e registre pouco. Para decisões de uma via, invista em protótipo, medição e revisão.

### Não use quando

- A análise vira paralisia. Se o custo de decidir excede o custo de errar, decida e revise.
- A decisão é reversível e o time tenta prever todos os cenários. Testar e corrigir é mais barato.

### Troca de arquitetura

| Decisão rápida | Decisão cuidadosa |
|----------------|-------------------|
| Entrega antes, com pouca análise | Entrega depois, com mais confiança |
| Risco de porta de uma via decidida sem dado | Custo de tempo em porta de duas vias |
| Revisão frequente exige disciplina | Revisão rara, com maior peso de cada decisão |

### Exemplo em código — campo com migração barata versus chave com migração cara

Adicionar um campo novo é uma operação de porta de duas vias: o dado antigo continua válido, e o campo pode ser preenchido aos poucos.

```javascript
// Porta de duas vias: campo novo, preenchido em lotes
db.pedidos.updateMany(
  { canalOrigem: { $exists: false } },
  { $set: { canalOrigem: "desconhecido" } }
)
```

Mudar a chave de sharding é o oposto. Desde a versão 5.0, existe o comando `reshardCollection`, mas ele redistribui a coleção inteira, com custo proporcional ao volume e com janela de operação. Esse custo deve aparecer no ADR, com o tempo estimado.

### Armadilhas

- **Decidir porta de uma via com dado de duas semanas.** Pouco dado gera decisão baseada em previsão.
- **Tratar reversibilidade como garantia.** Uma decisão reversível em teoria pode ser cara na prática, se o volume cresceu.
- **Não registrar o custo de reversão.** Sem o número, ninguém sabe quando a decisão precisa ser revisitada.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora decide o nome de um campo de status em uma conversa rápida, e depois o renomeia com um script em duas horas. Na Tração, a escolha de `tenantId` como primeiro campo de índice é tratada como porta de uma via: o ADR registra o custo estimado de mudar, e o time faz um teste de carga antes de aprovar.

### Para salvar

**"Antes de decidir, pergunte quanto custa voltar. Decisão reversível se toma rápido. Decisão irreversível se mede."**
