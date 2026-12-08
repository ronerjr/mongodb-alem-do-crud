## Capítulo 17 — Cache local vs. TTL collection vs. Redis

> O capítulo 3 mostrou quando o MongoDB com TTL resolve o cache. Este capítulo coloca lado a lado as três opções que um time costuma considerar, para decidir com critérios e não por hábito.

> 🧪 **Laboratórios relacionados:** [lab-03 — TTL e cache](../labs/lab-03-ttl-cache/README.md), [lab-13 — Cache local, TTL e Redis](../labs/lab-13-cache-redis/README.md)

### O erro comum

Escolher a ferramenta pelo que a equipe conhece, não pelo tipo de dado e pela tolerância a desatualização. O cache local fica divergente entre instâncias, a TTL collection vira fonte de verdade sem ninguém perceber, e o Redis entra como segunda fonte de dados sem dono de invalidação.

### Use cache local (em memória do processo) quando

- O dado é pequeno, muda pouco e pode ficar divergente entre instâncias por alguns segundos ou minutos.
- A latência precisa ser de microssegundos e a leitura é muito frequente, como configuração de feature flags.
- Não há necessidade de compartilhar o cache entre processos.

### Use TTL collection (MongoDB) quando

- O dado é derivado e pode ser recalculado, com expiração aproximada aceitável.
- O volume de leitura é moderado e o cluster já tem folga.
- Você quer manter a operação em uma única tecnologia.

### Use Redis quando

- A carga de leitura é muito alta e o cache precisa absorver pico sem pressionar o banco de origem.
- Você precisa de estruturas específicas: contadores atômicos, listas, conjuntos ordenados, pub/sub.
- Há necessidade de expiração precisa, por chave, em segundos exatos.

### Não use quando

- **Cache local:** o dado precisa ser o mesmo em todas as instâncias, ou a invalidação precisa ser imediata.
- **TTL collection:** o cache precisa de latência muito baixa, ou a leitura é tão frequente que o cluster não aguenta.
- **Redis:** você não tem uma estratégia clara de invalidação, ou o cache é o único lugar onde o dado existe.

### Troca de arquitetura

| Cache local | TTL collection | Redis |
|-------------|----------------|-------|
| Menor latência | Latência de MongoDB | Latência muito baixa |
| Divergente entre instâncias | Consistente no cluster | Consistente no cluster Redis |
| Sem operação extra | Sem operação extra | Mais uma peça para operar |
| Perde tudo ao reiniciar | Persiste até a expiração | Persiste conforme configuração |
| Expiração por processo | Expiração aproximada | Expiração por chave, precisa |

### Exemplo em código — invalidação com versão

Para evitar que o cache sirva dado antigo depois de uma escrita, guarde uma versão junto com o dado e compare antes de usar. Vale para qualquer das três opções.

```javascript
// Leitura com cache: se a versão cacheada for antiga, busca de novo
async function obterProduto(id) {
  const cacheado = await cache.get(`produto:${id}`)
  const versaoAtual = await db.collection("produtos").findOne(
    { _id: id },
    { versao: 1 }
  )
  if (cacheado && cacheado.versao === versaoAtual.versao) {
    return cacheado
  }
  const produto = await db.collection("produtos").findOne({ _id: id })
  await cache.set(`produto:${id}`, produto, { ttl: 600 })
  return produto
}
```

O exemplo consulta o banco a cada leitura para comparar a versão, o que anula parte do ganho do cache. Use esse padrão quando a consistência importa mais que a economia de uma consulta. Para casos em que a desatualização de alguns segundos é aceitável, dispense a comparação e confie no TTL.

### Armadilhas

- **Cache sem TTL.** Dado obsoleto fica para sempre, e o time só descobre quando alguém reclama.
- **Miss em massa.** Quando o cache expira para muitas chaves ao mesmo tempo, todas as requisições vão para o banco de origem. Espalhe as expirações com um desvio aleatório.
- **Duas fontes de verdade.** Cache que vira a única cópia de um dado é banco de dados sem as garantias de um banco.

> **Caso contínuo — Aurora Marketplace.** No MVP, a Aurora usa cache local para a configuração de temas dos lojistas, que muda raramente. Na Tração, o catálogo usa TTL collection, como no capítulo 3. Quando o pico de leitura de produtos em campanhas passa a pressionar o cluster, o time mede e adiciona Redis só para os produtos mais acessados, com invalidação por evento de atualização.

### Para salvar

**"Escolha o cache pelo que acontece quando ele mente. Se a mentira é aceitável por segundos, o cache local basta. Se não é, invalide com dono."**
