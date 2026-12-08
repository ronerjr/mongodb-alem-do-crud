## Capítulo 32 — Governança, ownership e ADRs

> Quase todo problema de dados em produção tem uma pergunta sem resposta por trás: quem é o dono disso? Sem dono, o schema muda sem revisão, o índice é criado sem avaliação, a coleção vira depósito e a decisão se perde na memória de quem saiu do time. Governança, neste contexto, é fazer essas perguntas terem resposta registrada.

### O erro comum

Tratar governança como burocracia e recusar qualquer processo, ou tratar como comitê que aprova tudo e atrasa o time. Nos dois casos, o resultado é o mesmo: ninguém sabe quem decide e o conhecimento fica espalhado.

### O que precisa de dono

- **Cada coleção:** quem define o schema, aprova mudanças e responde por incidentes.
- **Cada índice:** a consulta que ele atende e o time responsável por ela.
- **Cada acesso de usuário:** o serviço ou pessoa que usa a credencial.
- **Cada decisão de arquitetura:** o ADR que registra o motivo e a revisão planejada.
- **Cada política de retenção:** quem decide quanto tempo o dado fica e quem valida.

### Use ADR quando

- A decisão afeta mais de um time ou um dado com ciclo de vida longo.
- A escolha é difícil de reverter (ver capítulo 27).
- A decisão contradiz uma prática comum, e alguém vai perguntar o motivo no futuro.

Para mudanças maiores, com discussão entre times, use RFC (ver capítulo 34). O ADR registra o resultado. A RFC registra a discussão.

### Não use quando

- A decisão é local, reversível e não afeta outros. Um comentário no código ou no ticket resolve.
- O ADR vira formalidade preenchida depois do fato. Um ADR escrito depois não registra o raciocínio.

### Troca de arquitetura

| Governança leve | Governança formal |
|-----------------|-------------------|
| Decisão rápida, com pouco registro | Decisão lenta, com registro completo |
| Conhecimento depende de pessoas | Conhecimento preservado no repositório |
| Risco de decisão contraditória | Risco de burocracia que atrasa |
| Adequada para times pequenos | Adequada para várias equipes e dados sensíveis |

Um meio-termo que funciona: ADR para decisões de impacto, dono registrado para cada coleção e revisão periódica de schema e índices.

### Exemplo em código — registro de dono no próprio banco

Um catálogo de coleções, guardado no próprio banco, mantém a informação de dono perto do dado. Ele é consultável e pode ser usado por ferramentas de revisão.

```javascript
db.catalogoDados.insertOne({
  colecao: "pedidos",
  dono: "time-pedidos",
  responsavelTecnico: "equipe@aurora.example",
  descricao: "pedidos de compra, uma linha por pedido",
  retencaoDias: 730,
  revisadoEm: new Date("2026-11-30"),
  adrs: ["ADR-004", "ADR-011"]
})
```

Use o cadastro para listar coleções sem dono e para cobrar revisão periódica. O campo de e-mail deve apontar para uma lista de distribuição, não para uma pessoa, para sobreviver à troca de time.

### Exemplo em código — coleções sem dono

```javascript
const comDono = db.catalogoDados.distinct("colecao")
const todas = db.getCollectionNames().filter(n => !n.startsWith("system."))
const semDono = todas.filter(n => !comDono.includes(n))
print(`coleções sem dono: ${semDono.join(", ")}`)
```

Essa consulta deve rodar periodicamente, e o resultado deve ir para o time de plataforma. Coleção sem dono é o primeiro candidato a ser removida, depois de verificada.

### Armadilhas

- **ADR escrito depois do fato.** O motivo que aparece é o que sobrou na memória, não o que foi decidido.
- **Dono que é uma pessoa.** Quando ela sai, o dono some.
- **Catálogo desatualizado.** Um catálogo que ninguém revisa engana mais que a ausência de catálogo.
- **Governança como bloqueio.** Se o processo atrasa toda mudança, o time passa a contorná-lo.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time cresce de quatro para doze pessoas, e duas coleções sem dono aparecem com dados sensíveis de pagamento. A Aurora cria um catálogo de dados com dono e retenção por coleção, adota ADR para mudanças de schema e cobra revisão trimestral. A primeira revisão remove duas coleções temporárias que ninguém usava.

### Para salvar

**"Toda coleção precisa de um dono com nome de time, e toda decisão difícil precisa de um registro que sobreviva à saída de quem a tomou."**
