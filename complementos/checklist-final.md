# Checklist final — antes de mudar a arquitetura

Use este checklist antes de aprovar qualquer mudança que afete modelo de dados, índices, topologia, consistência ou custo. Cada item pede evidência: um número, um link para o ADR ou RFC, ou o resultado de um teste.

**Mudança:** ______________________
**Responsável:** ______________________
**ADR ou RFC relacionada:** ______________________

---

## 1. O problema

- [ ] O problema foi descrito com um sinal mensurável (capítulo 29)
- [ ] Existe linha de base medida antes da mudança
- [ ] O impacto no usuário ou no negócio está explícito
- [ ] A solução atende o problema descrito, e não um problema imaginado

## 2. Modelo de dados

- [ ] A relação entre entidades foi classificada com a matriz embed/reference (capítulo 16)
- [ ] Nenhum array cresce sem limite conhecido (capítulo 2)
- [ ] Os tipos de campo estão definidos e validados no schema (capítulo 1)
- [ ] Identificadores têm tipo definido e documentado (capítulo 25)
- [ ] A evolução de schema tem plano em fases, com retomada (capítulo 28)

## 3. Padrões de acesso e índices

- [ ] As consultas críticas estão listadas, com frequência de pico
- [ ] Cada índice novo atende uma consulta real, verificada com `explain("executionStats")` (capítulos 6 e 7)
- [ ] A ordem dos campos segue a regra ESR quando aplicável
- [ ] Índices existentes que ficam redundantes foram identificados
- [ ] O custo de escrita adicional foi medido

## 4. Consistência e transações

- [ ] Cada leitura crítica tem `readConcern` e `readPreference` definidos (capítulo 21)
- [ ] Escritas críticas usam `writeConcern` adequado
- [ ] Transações são curtas, sem chamadas externas dentro do bloco (capítulo 9)
- [ ] Efeitos externos têm idempotência e registro para reprocessamento (capítulos 19 e 20)

## 5. Operação e resiliência

- [ ] Backup cobre a mudança, e a restauração foi testada (capítulo 11)
- [ ] Limites de conexão e de pool foram recalculados (capítulo 12)
- [ ] Métricas e alertas novos têm dono e ação definida
- [ ] Existe critério de volta atrás antes do rollout (capítulo 34)

## 6. Segurança e isolamento

- [ ] Papéis novos seguem o mínimo necessário (capítulo 10)
- [ ] Dados sensíveis estão identificados e protegidos
- [ ] Em multi-tenancy, o isolamento tem teste automatizado (capítulo 24)

## 7. Custo e capacidade

- [ ] O custo adicional foi estimado e atribuído a um dono (capítulo 31)
- [ ] O working set e a margem de capacidade foram verificados (capítulo 33)
- [ ] O teste usou dado com volume e distribuição realistas

## 8. Decisão e revisão

- [ ] A reversibilidade foi classificada (capítulo 27)
- [ ] O ADR ou RFC foi registrado, com alternativas e riscos
- [ ] Existe data de revisão e sinal que dispara a reavaliação (capítulo 32)
- [ ] O catálogo de dados foi atualizado com o dono e a retenção
