## Capítulo 21 — Consistência forte vs. consistência eventual

> Consistência não é uma propriedade do banco inteiro. Ela é escolhida por operação, com três controles: a preferência de leitura, o nível de leitura (`readConcern`) e o nível de escrita (`writeConcern`). Um produto pode ter leituras fortes para o saldo e leituras eventuais para o histórico, no mesmo cluster.

> 🧪 **Laboratórios relacionados:** [lab-05 — Concorrência](../labs/lab-05-concorrencia/README.md), [lab-07 — Consistência](../labs/lab-07-consistencia/README.md)

### O erro comum

Usar a configuração padrão em todo lugar e assumir que ela é forte, ou configurar tudo como forte "por segurança" e pagar latência em leituras que não precisavam. Os dois casos acontecem porque a decisão não foi tomada por operação, e sim globalmente.

### Use consistência forte quando

- Uma leitura precisa refletir a escrita mais recente, como saldo, estoque ou status de pagamento.
- O erro de ler um valor antigo causa dano financeiro, de estoque ou de segurança.
- A operação é de decisão: o resultado da leitura muda o que será escrito em seguida.

### Use consistência eventual quando

- A leitura alimenta uma tela informativa, como histórico, relatório ou contagem aproximada.
- Um atraso de segundos é aceitável para o usuário e para o negócio.
- Você quer distribuir leitura entre secundários para reduzir carga no primário.

### Não use quando

- **Forte em tudo:** o time paga latência e disponibilidade sem necessidade. Leituras de catálogo raramente precisam do primário.
- **Eventual em decisão:** leitura antiga para decidir uma escrita gera conflito silencioso. Esse caso exige leitura no primário ou verificação com condição na escrita.

### Troca de arquitetura

| Consistência forte (primário, `majority`) | Consistência eventual (secundários) |
|-------------------------------------------|-------------------------------------|
| A leitura reflete a escrita confirmada | A leitura pode devolver dado atrasado |
| Latência maior, com leitura concentrada no primário | Latência menor, com leitura distribuída |
| Depende do primário para leituras e escritas | Pode continuar lendo dos secundários durante uma eleição, se a preferência de leitura permitir |
| Raciocínio simples sobre o estado | Exige compensação e idempotência nas escritas |
| O custo é pago em cada operação | O custo aparece quando o atraso importa |

A escolha raramente é global. Ela é feita por operação, e a mesma aplicação costuma misturar os dois caminhos.

### Os três controles

| Controle | Valores comuns | Efeito |
|----------|----------------|--------|
| Preferência de leitura (`readPreference`) | `primary`, `primaryPreferred`, `secondaryPreferred` | Em qual membro a leitura acontece |
| Nível de leitura (`readConcern`) | `local`, `majority`, `snapshot`, `linearizable` | O que a leitura pode ver |
| Nível de escrita (`writeConcern`) | `w: 1`, `w: "majority"` | Quantos membros confirmam antes de responder |

A partir do MongoDB 5.0, o `writeConcern` implícito, quando nada é especificado, passou a ser `w: "majority"`. Há uma exceção para topologias com árbitro, descrita na documentação de padrões. Ainda assim, deixe a escrita crítica explícita no código, para não depender do padrão do servidor.

`readConcern: "majority"` garante que a leitura não devolve dado que poderia ser revertido por uma eleição. `linearizable` é o mais forte e o mais caro, e deve ser usado com parcimônia, para uma leitura de ponto que precisa da escrita mais recente. Leituras com preferência secundária podem ver dado atrasado, mesmo com `readConcern` alto, porque o secundário ainda pode estar atrás.

### Exemplo em código — saldo com leitura e escrita fortes

```javascript
// conta e valor de exemplo
const contaId = "conta-1"
const valor = 100

// Leitura do saldo no primário, com confirmação da maioria
const saldo = db.contas.find({ _id: contaId })
  .readPref("primary")
  .readConcern("majority")
  .toArray()[0]

// Débito só acontece se o saldo ainda for suficiente, com escrita confirmada pela maioria
db.contas.updateOne(
  { _id: contaId, saldo: { $gte: valor } },
  { $inc: { saldo: -valor } },
  { writeConcern: { w: "majority" } }
)
```

A condição `saldo: { $gte: valor }` no filtro da escrita é a proteção real. A leitura forte ajuda a decidir, mas a escrita condicional impede o saldo negativo mesmo que duas requisições leiam o mesmo valor ao mesmo tempo.

### Exemplo em código — histórico com leitura eventual

```javascript
// Histórico de pedidos: secundário aceitável, sem garantia de último instante
db.pedidos.find({ tenantId: "loja-42" })
  .readPref("secondaryPreferred")
  .sort({ criadoEm: -1 })
  .limit(50)
```

Se o histórico mostrar um pedido recém-criado com um minuto de atraso, a experiência continua aceitável. Se o mesmo pedido estiver sendo decidido com base nessa leitura, não está.

### Consistência causal

Para o usuário que acabou de escrever e quer ler o que escreveu, uma sessão com consistência causal garante que a leitura reflete essa escrita, mesmo em secundário. É um meio-termo útil para telas de edição, sem pagar leitura linearizável em tudo.

### Armadilhas

- **Assumir forte por padrão.** A leitura padrão de um secundário pode estar atrasada. Não presuma.
- **Escrita sem `w: "majority"` em dado crítico.** Uma eleição pode reverter uma escrita que ainda não foi replicada.
- **Forte sem necessidade.** Leituras de catálogo no primário competem com escritas de pedido por recurso.

> **Caso contínuo — Aurora Marketplace.** No MVP, todas as leituras vão para o primário, e a Aurora não percebe o custo. Na Tração, o relatório de histórico de pedidos passa a ser lido de secundários, com leitura eventual. O saldo de repasse ao lojista continua no primário, com `readConcern: "majority"` e escrita condicional. A equipe documenta a escolha por operação em uma tabela, para que cada nova leitura seja classificada antes de ser implementada.

### Para salvar

**"Consistência é uma escolha por operação. Pergunte o que acontece se a leitura estiver atrasada, e escolha a garantia a partir da resposta."**
