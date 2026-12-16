## Capítulo 26 — Não faça ainda: o checklist do que evitar cedo demais

> Boa parte da complexidade que destrói um projeto de dados entra cedo demais. Sharding antes de existir volume, microsserviços antes de existir fronteira, cache antes de existir medição, transação para tudo antes de existir invariante. Este capítulo é uma lista do que adiar, com o sinal que indica quando a hora chegou.

### O erro comum

Confundir preparação com maturidade. Adotar uma tecnologia porque ela resolve um problema que o produto ainda não tem, e pagar por ela com operação, complexidade e tempo de desenvolvimento. O custo aparece antes do benefício, e o benefício pode nunca chegar.

### Como usar esta lista

Para cada item, há três partes: o que adiar, o motivo, e o sinal que indica que é hora de reconsiderar. Não é uma lista de proibições. É uma lista de decisões que devem ser tomadas com evidência.

### Lista do que adiar

**1. Sharding.**
- *Por que adiar:* fragmentar um cluster pequeno espalha o problema, e trocar a chave de fragmentação depois é caro.
- *Sinal para reconsiderar:* o working set não cabe em um conjunto de réplicas bem dimensionado, mesmo após ciclo de vida e índices.

**2. Microsserviços.**
- *Por que adiar:* sem fronteira de domínio clara, o resultado é um monólito distribuído (capítulo 14).
- *Sinal:* times autônomos com releases independentes e domínios estáveis.

**3. Redis.**
- *Por que adiar:* cache sem medição vira segunda fonte de dados (capítulo 3).
- *Sinal:* o cluster não absorve o pico de leitura de um dado específico, medido.

**4. Transações para tudo.**
- *Por que adiar:* transação longa e com chamadas externas trava o banco (capítulo 9).
- *Sinal:* existe um invariante entre documentos que não cabe em um documento só.

**5. Busca dedicada (Elasticsearch ou OpenSearch).**
- *Por que adiar:* sincronização e operação custam mais que a barra de busca rende (capítulo 23).
- *Sinal:* os requisitos de relevância e facetas não são atendidos pelo Atlas Search, com testes.

**6. Banco analítico separado.**
- *Por que adiar:* um pipeline de agregação em nó de análise costuma bastar no início.
- *Sinal:* o relatório compete com o checkout, e a medição mostra o impacto.

**7. Banco por tenant ou cluster por tenant.**
- *Por que adiar:* cada banco ou cluster tem custo de operação, e o número de tenants pode crescer muito.
- *Sinal:* há exigência contratual de isolamento ou de backup por cliente.

**8. Change streams para tudo.**
- *Por que adiar:* consumidor sem idempotência e sem operação gera divergência silenciosa (capítulo 19).
- *Sinal:* existe mais de um consumidor interessado na mesma mudança de dado.

**9. Consistência forte em todas as leituras.**
- *Por que adiar:* leitura no primário para tudo disputa recurso com escrita (capítulo 21).
- *Sinal:* a medição mostra o primário saturado por leituras que não precisam ser fortes.

**10. Índice por precaução.**
- *Por que adiar:* cada índice cobra escrita e memória (capítulo 6).
- *Sinal:* existe uma consulta real, medida com `explain` (capítulo 7).

**11. Schema "livre" sem validação.**
- *Por que adiar:* o formato real vira o que o último deploy escreveu (capítulo 1).
- *Sinal:* aparece uma inconsistência de tipo em produção. Adote validação nesse momento, sem esperar o próximo.

**12. Multi-região cedo.**
- *Por que adiar:* replicação entre regiões aumenta latência de escrita e complexidade de failover.
- *Sinal:* há requisito de disponibilidade ou de latência por região, com dado de usuários reais.

### Não use quando

- **A evidência já existe.** A lista serve para adiar decisões sem sinal. Se a métrica mostra o gargalo, a pergunta deixa de ser "devo adiar?" e passa a ser "qual é o menor passo que resolve?".
- **O adiamento vira desculpa.** Quando "ainda não é hora" dura anos e o problema cresce, a lista deixou de ser uma ferramenta de decisão.

### Troca de arquitetura

| Adiar | Fazer agora |
|-------|-------------|
| Menos complexidade operacional | Mais trabalho de reconsiderar no futuro |
| Decisão tomada com mais dado | Decisão tomada com menos dado, mas com caminho claro |
| Risco de atraso quando a necessidade chega | Risco de pagar custo sem benefício |

Adiar não significa ignorar. Registre a decisão em ADR (`templates/adr-template.md`), com o sinal que faria você revisar.

### Exemplo em código — sinal de alerta para revisão

Um job simples pode medir os sinais que justificam reconsiderar uma decisão adiada. O objetivo é tornar a revisão rotineira e baseada em número.

```javascript
// Exemplo: uso de conexões em relação ao limite, um dos sinais para revisar a decisão de sharding
const stats = db.serverStatus()
const conexoesEmUso = stats.connections.current
const limite = stats.connections.available + conexoesEmUso
const percentualConexoes = (conexoesEmUso / limite) * 100

print(`conexões em uso: ${percentualConexoes.toFixed(1)}% do limite`)
```

Esse número não decide sozinho. Ele é um dos sinais que entram na revisão, junto com tamanho de coleções, latência e pico de carga.

### Armadilhas

- **Adiar sem registrar.** Sem ADR, a decisão adiada vira esquecimento e a revisão nunca acontece.
- **Adiar o que já é urgente.** Inconsistência de dados em produção não pode esperar a próxima revisão trimestral.
- **Usar a lista como desculpa.** Adiar tudo é tão ruim quanto adotar tudo. O critério é o sinal, não a preferência.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora adia sharding, Redis, busca dedicada e multi-região. Na Tração, três dos sinais da lista aparecem ao mesmo tempo: o catálogo satura o cluster em campanhas, a busca precisa de facetas que o Atlas Search atende, e um lojista grande exige banco próprio. A Aurora resolve cada um pelo sinal, com ADR, e não pela moda. Sharding continua adiado, e o ADR registra o número que o faria voltar à discussão.

### Para salvar

**"Adiar não é recusar. É esperar o sinal que torna a decisão barata de tomar e cara de adiar."**
