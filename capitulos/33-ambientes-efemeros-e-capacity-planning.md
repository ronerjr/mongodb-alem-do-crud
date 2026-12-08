## Capítulo 33 — Ambientes efêmeros e capacity planning

> Testar com dado de produção é um risco de privacidade. Testar com dado pequeno é um risco de performance. Ambientes efêmeros, criados para uma branch, um teste ou um lab, resolvem parte disso. Capacity planning resolve o resto: estima quanto o sistema precisa antes de a carga chegar. As duas práticas se completam, porque o ambiente efêmero precisa de dado do tamanho e da forma certos.

### O erro comum

Usar um ambiente de homologação compartilhado, com dado antigo e pequeno, e aprovar uma mudança de performance com base nele. Em produção, a mesma consulta examina cem vezes mais documentos e a aprovação não significou nada. O outro erro é copiar o dado de produção para qualquer ambiente, sem anonimização.

### Ambientes efêmeros

Um ambiente efêmero existe pelo tempo de uma tarefa: um teste de migração, uma validação de índice, um lab de performance. Ele é criado a partir de um script, recebe dado sintético ou anonimizado e é destruído ao final.

### Use dado sintético quando

- O teste é de funcionalidade, sem exigência de volume ou distribuição realista.
- Há restrição de privacidade, como dado pessoal ou financeiro.
- O objetivo é reproduzir um erro, não medir desempenho.

### Use dado com volume e distribuição realistas quando

- O teste mede performance, plano de consulta ou tempo de migração.
- A distribuição de valores afeta o plano, como a seletividade de `tenantId` ou de `status`.
- O resultado vai embasar uma decisão de capacidade.

Nesses casos, gere dado sintético com a mesma distribuição do real: número de tenants, proporção de status, tamanho médio dos documentos e concentração de acesso. O lab-01 faz isso com 200 tenants e cinco status.

### Não use quando

- Copiar produção para um ambiente de teste sem anonimização e sem controle de acesso. Isso cria uma cópia de dado sensível fora do perímetro.
- Medir performance em ambiente com recurso muito menor que a produção e tirar conclusão absoluta. Compare cenários entre si, não com números publicados.

### Troca de arquitetura

| Ambiente compartilhado | Ambiente efêmero |
|------------------------|------------------|
| Estado acumulado, difícil de reproduzir | Estado conhecido, criado do zero |
| Custo fixo contínuo | Custo só durante o uso |
| Conflitos entre testes | Isolamento entre testes |
| Dado pode ficar desatualizado | Dado gerado sob demanda |

### Exemplo em código — dado sintético com distribuição

```javascript
const tenants = Array.from({ length: 300 }, (_, i) => `loja-${i}`)
const pesos = { pendente: 0.1, pago: 0.3, enviado: 0.2, entregue: 0.35, cancelado: 0.05 }

function escolherStatus() {
  const r = Math.random()
  let acumulado = 0
  for (const [status, peso] of Object.entries(pesos)) {
    acumulado += peso
    if (r < acumulado) return status
  }
  return "entregue"
}

// Concentração: 10% dos tenants recebem 60% dos pedidos, como em produção
function escolherTenant() {
  return Math.random() < 0.6
    ? tenants[Math.floor(Math.random() * 30)]
    : tenants[30 + Math.floor(Math.random() * 270)]
}
```

A concentração importa. Se todos os tenants tiverem o mesmo volume, o teste não revela o gargalo de um lojista grande, que é justamente o que costuma derrubar o painel.

### Capacity planning

Capacidade é uma conta que liga três números: operações por segundo, tamanho do working set e recurso disponível. A conta não precisa ser exata. Precisa ser suficiente para dizer se o cenário cabe, e onde está o limite.

Um modelo simples:

1. **Operações por segundo de pico**, por tipo (leitura, escrita, agregação).
2. **Tamanho do working set**, a parte do dado que é acessada com frequência.
3. **Recurso do nó**: memória para o cache, CPU e IOPS de disco.
4. **Margem de segurança**, de 30% a 50% para absorver picos e manutenção.

Se o working set é maior que a memória disponível para o cache, a latência de leitura vira I/O de disco. Esse é o sinal mais comum de que é hora de escalar verticalmente ou revisar o modelo.

### Exemplo em código — tamanho do working set aproximado

```javascript
// Tamanho das coleções e índices, em GB, para estimar o working set
const estatisticas = db.pedidos.stats()
const dadosGB = estatisticas.size / 1024 ** 3
const indicesGB = estatisticas.totalIndexSize / 1024 ** 3
print(`dados: ${dadosGB.toFixed(2)} GB | índices: ${indicesGB.toFixed(2)} GB`)
```

Esse número mostra o tamanho total, não o working set. O working set é menor, porque boa parte do dado nunca é lido. Para estimá-lo, combine o tamanho com o padrão de acesso medido, e compare com a memória disponível para o cache.

### Armadilhas

- **Teste de performance com dado pequeno.** A consulta que parece rápida na homologação pode explodir em produção.
- **Dado de produção sem anonimização.** O ambiente de teste passa a ser um vazamento.
- **Capacidade sem margem.** Um cluster no limite não aguenta um pico de campanha.
- **Concentração ignorada.** Distribuição uniforme esconde o lojista que derruba o sistema.

> **Caso contínuo — Aurora Marketplace.** Na Tração, antes da campanha de fim de ano, a Aurora cria um ambiente efêmero com dez milhões de pedidos sintéticos, com a mesma concentração de tenants de produção. O teste mostra que o índice de pedidos abertos sustenta a carga, mas o working set passa do limite de memória do cache. A Aurora sobe o tier antes da campanha, com margem de 40%, e destrói o ambiente ao final do teste.

### Para salvar

**"Teste com dado do tamanho e da forma certos, e planeje capacidade com margem. Ambiente pequeno aprova o que produção vai reprovar."**
