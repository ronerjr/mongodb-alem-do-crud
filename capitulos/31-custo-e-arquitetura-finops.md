## Capítulo 31 — Custo é arquitetura: FinOps para decisões de banco

> Custo não é um assunto separado da arquitetura. Cada índice, cada réplica, cada GB de backup e cada tier de instância é uma decisão técnica com preço. Times que tratam custo como problema de finanças descobrem a conta quando ela já está alta. Times que tratam custo como parte do desenho conseguem explicar o que pagam e por quê.

### O erro comum

Olhar apenas a fatura mensal do cluster e tentar cortar custo por tamanho de instância. Essa é a alavanca mais óbvia e costuma ser a menos eficaz. O custo real está em índices redundantes, consultas que leem muito e armazenamento de dado que ninguém consulta.

### Onde o custo aparece

- **Computação:** tamanho do nó, número de réplicas e de nós de leitura.
- **Armazenamento:** dados, índices, backups e snapshots.
- **Escrita:** cada índice multiplica o trabalho de cada inserção e atualização.
- **Transferência:** tráfego entre regiões, zonas ou para fora do provedor.
- **Operação:** tempo do time gasto em incidente e em manutenção de sistemas que poderiam ser mais simples.

### Use uma métrica de custo por unidade quando

- O produto tem uma unidade de negócio clara: pedido, lojista ativo, tenant, evento processado.
- Você quer saber se o crescimento de receita acompanha o crescimento de custo.
- Há cobrança por cliente, e o custo por cliente precisa ser conhecido para precificar.

### Não use quando

- A métrica vira o objetivo, e a equipe corta custo onde a experiência do usuário sofre. Custo baixo com latência alta não é economia.
- A medição de custo por unidade não é confiável. Sem dado de alocação, o número engana.

### Troca de arquitetura

| Reduzir custo de computação | Reduzir custo de dado e de escrita |
|-----------------------------|------------------------------------|
| Efeito imediato na fatura | Efeito gradual, depende de ciclo de vida |
| Risco de piorar a latência | Risco menor, se feito com medição |
| Fácil de fazer | Exige análise de índice e de uso |
| Corte rápido, retorno limitado | Corte mais lento, retorno contínuo |

### Exemplo em código — índices que cobram escrita sem ganho

O `$indexStats` mostra quantas vezes cada índice foi usado desde o último reinício. Índices com uso próximo de zero e custo de escrita alto são candidatos a remoção, depois de ocultados e observados (ver capítulo 6).

```javascript
db.pedidos.aggregate([
  { $indexStats: {} },
  { $project: { nome: "$name", usos: "$accesses.ops", desde: "$accesses.since" } },
  { $sort: { usos: 1 } }
])
```

Um índice com zero uso em um ciclo completo de carga, incluindo um pico, é um forte candidato a sair. Confirme com o dono da consulta antes de remover.

### Exemplo em código — custo por unidade de negócio

Com um registro de custo mensal por tenant, é possível calcular o custo por unidade. O cálculo abaixo é ilustrativo e depende de uma alocação confiável.

```javascript
// Custo mensal do cluster dividido pelos tenants ativos
const custoMensal = 12000 // valor da fatura, em reais
const tenantsAtivos = db.tenants.countDocuments({ status: "ativo" })
if (tenantsAtivos === 0) throw new Error("nenhum tenant ativo: não há base para dividir o custo")
print(`custo por tenant ativo: R$ ${(custoMensal / tenantsAtivos).toFixed(2)}`)
```

Esse número é uma média simples. Para decisões por cliente, alocar o custo pelo uso real (armazenamento e operações por tenant) é mais justo.

### Armadilhas

- **Cortar instância sem medir.** Um nó menor pode transferir o custo para a latência e para o tempo de incidente.
- **Backup sem política de retenção.** Backups antigos sem uso custam todo mês.
- **Índice herdado.** Índices criados por consultas que não existem mais continuam cobrando.
- **Custo de tráfego ignorado.** Leituras entre regiões podem superar o custo de computação.

> **Caso contínuo — Aurora Marketplace.** Na Tração, a fatura do cluster sobe 60% em três meses, enquanto a receita sobe 20%. A Aurora analisa o `$indexStats`, remove cinco índices sem uso e reduz a retenção de backups de noventa para trinta dias, depois de validar a restauração. O custo por pedido cai, e a latência do checkout não muda. A análise fica registrada em ADR, com a métrica de custo por pedido.

### Para salvar

**"Custo é uma propriedade do desenho. Quem entende o que cada decisão custa consegue cortar sem piorar o produto."**
