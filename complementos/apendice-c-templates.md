# Apêndice C — Templates prontos

Os modelos abaixo ficam na pasta `templates/` do repositório. Eles foram feitos para serem copiados e preenchidos no próprio projeto, sem depender deste guia.

## Modelos disponíveis

| Modelo | Quando usar | Arquivo |
|--------|-------------|---------|
| ADR (Architecture Decision Record) | Registrar uma decisão com contexto, alternativas e consequências | [templates/adr-template.md](../templates/adr-template.md) |
| RFC (Request for Comments) | Propor uma mudança que envolve discussão entre times | [templates/rfc-template.md](../templates/rfc-template.md) |
| Checklist de migração | Conduzir uma migração de schema ou de dados em produção | [templates/checklist-migration.md](../templates/checklist-migration.md) |
| Checklist de infraestrutura | Revisar topologia, segurança, backup e custo de um cluster | [templates/checklist-infra.md](../templates/checklist-infra.md) |

## Ordem de uso sugerida

1. Use o **checklist de infraestrutura** para revisar o estado atual antes de propor qualquer mudança.
2. Abra uma **RFC** quando a mudança afetar mais de um time, com padrões de acesso e plano de rollout.
3. Registre a decisão final em um **ADR**, com alternativas e sinal de revisão.
4. Use o **checklist de migração** na execução, do script até a remoção do formato antigo.
5. Use o **checklist final** em `complementos/checklist-final.md` como última revisão antes da aprovação.

## Cabeçalho mínimo para qualquer documento de decisão

```markdown
# Título da decisão

- Status: proposto | aceito | substituído | rejeitado
- Data:
- Responsáveis:
- Sinal de revisão:
- Relacionados: ADR-000, RFC-000
```

Manter o mesmo cabeçalho em todos os documentos facilita buscar decisões por status e por data de revisão.
