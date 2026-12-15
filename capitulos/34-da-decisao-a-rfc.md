## Capítulo 34 — Da decisão à RFC

> Este guia termina onde as decisões começam a ter dono. Todo o conteúdo anterior serve para uma pergunta concreta: como levar uma decisão de dados do problema até a produção, com registro, validação e revisão? A resposta é um fluxo curto, que combina medição, ADR, RFC e rollout com critérios de volta atrás.

### O erro comum

Tomar a decisão em uma conversa, implementar no fim de semana e descobrir o impacto na segunda-feira. Ou o caminho oposto: escrever uma RFC de vinte páginas para uma mudança que cabe em um índice. Nos dois casos, o processo não está calibrado com o risco.

### O fluxo

1. **Problema com número.** Use o método do capítulo 29 para descrever o sinal e medir a linha de base.
2. **Avaliar a reversibilidade.** Use a análise do capítulo 27 para decidir o tamanho do processo.
3. **Protótipo com dado realista.** Use um ambiente efêmero (capítulo 33) para medir a alternativa.
4. **Decisão registrada.** ADR para decisões de impacto local ou com dono claro. RFC para decisões que envolvem vários times ou exigem discussão.
5. **Rollout com critério de volta atrás.** Feature flag, migração em fases (capítulo 28) ou ambiente paralelo.
6. **Revisão com sinal.** Data marcada e métrica que dispara a reavaliação.

### Use RFC quando

- Mais de um time é afetado pela decisão.
- A mudança altera formato de dado, topologia ou contrato entre serviços.
- Há alternativas com trade-offs significativos e a escolha precisa de discussão.

O template está em [templates/rfc-template.md](../templates/rfc-template.md). Ele exige padrões de acesso, plano de rollout e riscos. Esses são os pontos que costumam faltar em propostas de dados.

### Use ADR quando

- A decisão é de um time, com impacto restrito, mas que precisa ficar registrada.
- A RFC já foi aprovada e o ADR registra o resultado final.

O template está em [templates/adr-template.md](../templates/adr-template.md).

### Não use quando

- A mudança é tão pequena que o processo custa mais que o benefício. Um índice criado com `explain` antes e depois pode dispensar qualquer documento além de um comentário no ticket.
- A RFC vira pré-requisito para tudo. Processo sem limite de tamanho desincentiva a boa prática.

### Troca de arquitetura

| Processo leve | Processo formal |
|---------------|-----------------|
| Rápido para mudanças pequenas | Lento, mas com rastreabilidade |
| Depende da memória do time | Preserva o raciocínio |
| Risco de decisão sem revisão | Revisão agendada e com dono |
| Adequado a times pequenos | Adequado a várias equipes |

### Exemplo em código — critério de volta atrás

Toda mudança de dados precisa de um critério de volta atrás definido antes. Um exemplo simples é uma flag que controla qual caminho de leitura é usado, com métrica de comparação.

```javascript
async function listarPedidos(tenantId) {
  const usarNovoIndice = await flags.get("pedidos-novo-indice", { padrao: false })
  if (usarNovoIndice) {
    // caminho novo: força o índice composto que está em teste
    return db.pedidos.find({ tenantId, status: "pago" })
      .sort({ criadoEm: -1 }).limit(20).hint("tenant_status_criado").toArray()
  }
  return db.pedidos.find({ tenantId, status: "pago" })
    .sort({ criadoEm: -1 }).limit(20).toArray()
}
```

Os dois caminhos devem devolver o mesmo resultado, e a métrica de latência deve ser comparada entre eles. Se o novo caminho piorar o SLO, a flag volta para falso sem deploy.

### Exemplo em código — revisão marcada

A decisão registrada precisa de uma data de revisão e de um sinal. Um cadastro simples no catálogo de dados (capítulo 32) torna a revisão rotineira.

```javascript
db.decisoes.insertOne({
  adr: "ADR-014",
  titulo: "Índice composto de pedidos por tenant e status",
  decididoEm: new Date("2026-12-01"),
  revisarEm: new Date("2027-06-01"),
  sinalDeRevisao: "p95 do painel acima de 300 ms por três dias seguidos",
  responsavel: "time-pedidos"
})
```

O campo `sinalDeRevisao` é o que transforma a revisão em ação. Sem ele, a data passa e ninguém olha.

### Armadilhas

- **RFC sem medição.** A proposta vira opinião com formato bonito.
- **ADR sem revisão.** A decisão fica registrada e nunca é reavaliada, mesmo quando o contexto muda.
- **Rollout sem volta.** Uma mudança sem caminho de reversão transforma incidente em crise.
- **Processo maior que o risco.** Calibre o tamanho do documento ao tamanho da mudança.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a Aurora precisa decidir sobre o índice de pedidos abertos. O problema é medido com p95 do painel (capítulo 29), a reversibilidade é classificada como média (capítulo 27), um protótipo é validado em ambiente efêmero (capítulo 33), e a decisão vira ADR-014, com flag de rollout e revisão marcada. Seis meses depois, a revisão confirma o ganho e fecha o ciclo.

### Para salvar

**"Uma decisão de dados termina quando tem dono, medição, critério de volta atrás e data de revisão. Antes disso, ela ainda é uma hipótese."**
