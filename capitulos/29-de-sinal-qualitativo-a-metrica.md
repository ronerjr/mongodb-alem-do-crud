## Capítulo 29 — De sinal qualitativo a métrica

> "O banco está lento" é um sinal real, mas não é uma decisão. Ele vira útil quando se transforma em uma pergunta com número: lento para quem, em qual operação, com que frequência e a partir de qual limite? Este capítulo mostra como sair da percepção para um indicador que o time consegue acompanhar e defender.

> 🧪 **Laboratório relacionado:** [lab-15 — Percentil de latência](../labs/lab-15-percentil-latencia/README.md)

### O erro comum

Tomar decisões com base em reclamação, em impressão ou no último incidente. O time otimiza a consulta que gerou mais barulho, não a que mais pesa no custo ou na experiência do usuário. Quando a métrica chega, ela já é tarde ou mede a coisa errada.

### Passo a passo para transformar sinal em métrica

1. **Descreva o sinal em uma frase**, com quem percebe e em que situação. Exemplo: "o painel do lojista demora para carregar na sexta à tarde".
2. **Traduza em operação**: qual consulta, endpoint ou job está envolvido.
3. **Escolha um indicador de nível de serviço (SLI)**: latência em percentil, taxa de erro, frescor de dado.
4. **Defina um objetivo (SLO)** com limite e janela, como "p95 abaixo de 300 ms em 99% dos dias úteis".
5. **Meça a linha de base** antes de qualquer mudança.
6. **Defina o que acontece quando o objetivo não é cumprido**, com dono e ação.

### Use percentil quando a média esconder a cauda

A média esconde a cauda. Uma consulta que responde em 20 ms para 95% das requisições e em 5 segundos para os outros 5% tem média aceitável e experiência ruim. Use p95 ou p99, conforme o produto, e mostre a distribuição.

### Não use quando

- A métrica não tem dono que a responda. Métrica sem ação vira decoração de painel.
- O indicador mede o que é fácil e não o que importa. Tempo de CPU não é tempo de resposta.

### Troca de arquitetura

| Decidir por percepção | Decidir por métrica |
|-----------------------|---------------------|
| Rápido, sem medir | Mais lento para começar |
| Risco de otimizar o errado | Otimização alinhada ao impacto |
| Difícil de defender | Fácil de justificar em revisão |
| Sem critério de sucesso | Critério de sucesso definido antes |

### Exemplo em código — medir a latência por operação

Um registro simples de duração por operação permite calcular percentis ao longo do tempo. O exemplo grava em uma coleção de métricas; em produção, use o sistema de observabilidade do time.

```javascript
async function medirOperacao(nome, fn) {
  const inicio = Date.now()
  let status = "ok"
  try {
    return await fn()
  } catch (erro) {
    status = "erro"
    throw erro
  } finally {
    await db.collection("metricas").insertOne({
      operacao: nome,
      duracaoMs: Date.now() - inicio,
      status,
      em: new Date()
    })
  }
}
```

Gravar uma métrica por requisição tem custo de escrita. Em volume alto, agregue por minuto, ou use amostragem, e mantenha a métrica bruta só para investigação.

### Exemplo em código — percentil de uma janela

```javascript
// janela de exemplo: o dia anterior até hoje
const hoje = new Date()
const ontem = new Date(hoje.getTime() - 24 * 60 * 60 * 1000)

db.metricas.aggregate([
  { $match: { operacao: "painel-lojista", em: { $gte: ontem } } },
  { $group: { _id: null, p95: { $percentile: { input: "$duracaoMs", p: [0.95], method: "approximate" } } } }
])
```

O operador `$percentile` está disponível a partir do MongoDB 7.0. Em versões anteriores, calcule em aplicação ou use o sistema de observabilidade.

### Armadilhas

- **Métrica sem linha de base.** Sem o número antes, não há como dizer que melhorou.
- **Alerta sem SLO.** Alerta que dispara para qualquer variação vira ruído, e o plantão aprende a ignorar.
- **Métrica do banco sem métrica do usuário.** CPU do cluster pode estar boa com a experiência ruim.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o time recebe reclamação de lentidão no painel do lojista. Antes de mexer em qualquer coisa, define um SLO de p95 abaixo de 300 ms para o endpoint, mede a linha de base de 1,8 segundo, e descobre que a cauda vem de um lojista com catálogo grande. A correção é específica para esse caso, e a métrica mostra a queda para 240 ms.

### Para salvar

**"Se não tem número, não tem decisão. Transforme a reclamação em operação, a operação em percentil e o percentil em objetivo."**
