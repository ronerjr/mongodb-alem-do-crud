# Checklist de Migração de Schema/Dados em Produção

Use este checklist antes de qualquer mudança que altere a forma dos documentos, índices ou a origem dos dados. Marque cada item com a evidência (link, print, ticket, resultado de comando).

**Migração:** ______________________
**Coleção(ões):** ______________________
**Responsável:** ______________________
**Janela planejada:** ______________________

---

## 1. Antes de escrever o script

- [ ] A mudança está descrita em ADR ou RFC aprovada
- [ ] O padrão de acesso antigo e o novo estão documentados
- [ ] Existe plano de compatibilidade: a aplicação lê os dois formatos durante a transição?
- [ ] O tamanho da coleção e dos documentos foi medido (contagem, tamanho médio, maior documento)
- [ ] O impacto em índices foi avaliado (criar, remover, recriar)

## 2. Validação do script

- [ ] Script é idempotente: pode ser executado duas vezes sem efeito colateral
- [ ] Script processa em lotes com tamanho definido e pausa entre lotes
- [ ] Script registra progresso e pode ser retomado a partir de um ponto (ex.: último `_id` processado)
- [ ] Script foi testado em cópia com volume realista (restauração de backup ou seed do lab)
- [ ] Verificação pós-migração definida: contagens, amostras e regras de negócio que devem continuar valendo

## 3. Segurança e reversibilidade

- [ ] Backup ou snapshot tirado imediatamente antes, e a restauração foi testada
- [ ] Campos antigos são mantidos até a validação final (não remover na mesma etapa)
- [ ] Plano de rollback descrito: o que reverter, em que ordem, e quem decide
- [ ] Limite de tempo definido para decidir o rollback

## 4. Aplicação e compatibilidade

- [ ] Deploy que lê os dois formatos foi feito antes da migração
- [ ] Deploy que escreve o novo formato ocorre depois da migração (ou via feature flag)
- [ ] Validação de schema (`$jsonSchema`) permite os dois formatos durante a transição, se aplicável
- [ ] Consultas afetadas foram revisadas com `explain("executionStats")`

## 5. Execução

- [ ] Comunicação enviada ao time e à operação com janela e contato
- [ ] Métricas monitoradas: latência, erros, CPU, operações por segundo, fila de replicação
- [ ] Critério de parada definido (ex.: latência p99 acima de X por Y minutos)
- [ ] Execução acompanhada por pelo menos duas pessoas

## 6. Depois da migração

- [ ] Verificação pós-migração executada e registrada
- [ ] Campos antigos removidos em uma migração separada, após período de observação
- [ ] Índices temporários removidos
- [ ] Documentação atualizada (schema, ADR, capítulo ou runbook)
- [ ] Revisão pós-execução (o que correu bem, o que surpreendeu)
