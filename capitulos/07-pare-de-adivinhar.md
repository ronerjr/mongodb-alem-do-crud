## Capítulo 7 — Pare de adivinhar: use `explain("executionStats")`

> Quase todo problema de performance em MongoDB começa com uma frase: "acho que é o índice". O `explain` transforma essa frase em uma pergunta com resposta. Ele mostra o plano que o banco escolheu, quantos documentos e chaves de índice foram lidos e quanto tempo levou. Sem ele, qualquer otimização é superstição com boa intenção.

> 🧪 **Laboratório relacionado:** [lab-01 — Índices e `explain`](../labs/lab-01-indices-e-explain/README.md)

### O erro comum

Olhar a consulta, achar que "deve estar usando o índice", criar mais um índice e fazer deploy. Ou medir só o tempo total pela aplicação, que mistura rede, serialização e fila de conexões, e concluir que o banco é o culpado sem saber se a consulta examinou cem documentos ou um milhão.

### Os três modos do `explain`

| Modo | O que faz | Quando usar |
|------|-----------|-------------|
| `queryPlanner` (padrão) | Mostra o plano escolhido, sem executar a consulta | Confirmar qual índice seria usado |
| `executionStats` | Executa a consulta e mede o que aconteceu | Diagnóstico de performance (o modo principal deste capítulo) |
| `allPlansExecution` | Executa os planos candidatos e mostra os resultados parciais de cada um | Entender por que o otimizador escolheu um plano em vez de outro |

Em produção, prefira medir em ambiente com volume e padrão de dados parecidos com o real. Um plano bom em dez mil documentos pode virar um desastre em cem milhões.

### O que ler na saída

Os campos que mais importam estão em `executionStats`:

- **`nReturned`**: documentos devolvidos ao cliente.
- **`totalKeysExamined`**: entradas de índice percorridas.
- **`totalDocsExamined`**: documentos buscados na coleção.
- **`executionTimeMillis`**: tempo de execução no servidor.

E no plano, os estágios:

- **`COLLSCAN`**: varredura completa da coleção. Aceitável em coleções pequenas, suspeito em todo o resto.
- **`IXSCAN`**: leitura de um índice.
- **`FETCH`**: busca do documento completo a partir de uma entrada de índice.
- **`SORT`**: ordenação em memória. Se aparece depois de um `IXSCAN` que já deveria entregar a ordem, o índice não atende a ordenação.
- **`PROJECTION_COVERED`**: consulta respondida só pelo índice, sem `FETCH`. Nesse caso, `totalDocsExamined` fica em zero.

A leitura correta é sempre a razão entre os números, não os números isolados. Se `nReturned` é 20, `totalKeysExamined` é 20 e `totalDocsExamined` é 20, a consulta está eficiente. Se `nReturned` é 20 e `totalDocsExamined` é 800.000, o banco leu quase tudo para entregar pouco.

### Exemplo em código — medir antes e depois

```javascript
// Medição da consulta de pedidos pagos de uma loja, paginando 20 por vez
db.pedidos.find({ tenantId: "loja-42", status: "pago" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .explain("executionStats")
```

Leia o resultado nesta ordem: primeiro o plano (`winningPlan`), depois `totalDocsExamined` comparado com `nReturned`, e só então o tempo. O tempo varia com cache, carga e disco. A proporção entre documentos examinados e devolvidos quase não varia, e por isso é o indicador mais confiável.

### Exemplo em código — o plano por trás da escolha

Quando duas consultas parecem usar o mesmo índice e uma é muito mais lenta, `allPlansExecution` mostra os planos candidatos e quanto trabalho cada um fez antes de ser descartado.

```javascript
db.pedidos.find({ tenantId: "loja-42" })
  .sort({ criadoEm: -1 })
  .limit(20)
  .explain("allPlansExecution")
```

O campo `rejectedPlans` (presente em `queryPlanner`) mostra os planos que o otimizador descartou. Se o plano escolhido não é o que você esperava, esse campo explica o motivo. O otimizador guarda em cache o plano vencedor por formato de consulta, e uma mudança de dados pode fazer um plano antigo ficar ruim sem aviso. Por isso, quando uma consulta piora de repente, meça de novo antes de culpar o índice.

### Exemplo em código — agregação

O `explain` também funciona em pipelines de agregação. Em vez de `find`, a mesma leitura de plano se aplica ao `$match` e ao `$sort` iniciais, que são os estágios que mais se beneficiam de índice.

```javascript
db.pedidos.aggregate([
  { $match: { tenantId: "loja-42", status: "pago" } },
  { $sort: { criadoEm: -1 } },
  { $limit: 20 }
]).explain("executionStats")
```

Um erro frequente é pôr um `$group` ou um `$lookup` antes do `$match`. Nesse caso, o índice não consegue filtrar antes do trabalho pesado. Coloque o `$match` e o `$sort` que puderem usar índice no início do pipeline.

### Além do `explain`: o profiler

O `explain` analisa uma consulta que você já escolheu. Para descobrir quais consultas são lentas em produção, use o profiler, que registra operações acima de um limite de tempo na coleção `system.profile` do banco. Em produção, ative com limiar conservador, porque o registro tem custo.

```javascript
// Registra operações que levam mais de 100 ms
db.setProfilingLevel(1, { slowms: 100 })

// Consulta as operações mais lentas registradas
db.system.profile.find({ millis: { $gt: 100 } })
  .sort({ ts: -1 })
  .limit(10)
  .pretty()
```

Comece com o limiar de 100 ms. Se o volume de registros for grande demais, suba o limiar em vez de deixar o profiler ligado com nível alto. Em ambiente gerenciado, o Atlas oferece análise de consultas lentas sem precisar mexer nesse nível (ver Capítulo 30).

### Não use quando

- **Você ainda não tem a consulta real.** O `explain` analisa uma consulta concreta. Sem ela, qualquer conclusão sobre índice é suposição.
- **O problema está fora do banco.** `executionTimeMillis` mede só o servidor. Se a latência vem da rede, da serialização ou da fila de conexões, o `explain` não encontra a causa.

### Troca de arquitetura

| `explain` sob demanda | Profiler contínuo |
|-----------------------|-------------------|
| Mostra o plano de uma consulta escolhida | Registra as consultas lentas que acontecem em produção |
| Uma execução, sob medida | Padrão ao longo do tempo |
| Exige saber qual consulta investigar | Revela consultas que ninguém conhecia |
| Custo baixo, sem efeito no tráfego | Escrita extra em `system.profile`; o nível 2 registra tudo e pesa mais |

### Armadilhas de medição

- **Cache quente engana.** A primeira execução lê do disco, as seguintes lêem da memória. Meça mais de uma vez e compare o cenário frio e o quente, se importar.
- **Dados de teste diferentes da produção.** Uma consulta que usa índice com cinco mil documentos pode ignorá-lo com cinco milhões, ou o inverso. Meça com distribuição de valores parecida com a real.
- **Tempo de rede não é tempo de banco.** `executionTimeMillis` mede o servidor. Latência da aplicação e tamanho da resposta vêm de outro lugar.
- **Uma medição não é uma tendência.** Repita a medição em horários diferentes, principalmente em picos.

> **Caso contínuo — Aurora Marketplace.** Na Tração, o painel de pedidos fica lento em uma loja específica. Antes de criar qualquer índice, o time roda `explain("executionStats")` na consulta do painel e vê 412 mil documentos examinados para 20 devolvidos. O plano mostra `COLLSCAN` porque a loja usa um filtro novo, por intervalo de datas, sem índice que o atenda. A correção é um índice que segue a regra ESR (ver Capítulo 6), e a medição depois mostra 20 documentos examinados. Sem o `explain`, o time teria criado o índice errado e medido a melhora pelo tempo de resposta, que estava oscilando.

### Para salvar

**"Não otimize sem o plano. Compare documentos examinados com documentos devolvidos, e só então olhe o tempo."**
