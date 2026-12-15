# PARTE 6 — O mapa de decisões de arquitetura

## Capítulo 14 — Monólito modular vs. microsserviços

> Essa decisão parece sobre banco, mas quase sempre é sobre o time. Microsserviços resolvem problemas de organização e escala de equipes, e criam problemas de consistência, observabilidade e operação. Um monólito bem modularizado com MongoDB costuma ser a escolha certa por mais tempo do que os times imaginam.

### O erro comum

Dividir em serviços antes de existir fronteira de domínio clara, e acabar com serviços que compartilham o mesmo banco, se chamam em cadeia e não podem ser implantados separadamente. É um monólito distribuído: todo o custo de rede, sem nenhum dos ganhos de independência.

### Use monólito modular quando

- O time tem menos de algumas dezenas de pessoas e trabalha no mesmo produto.
- As fronteiras de domínio ainda estão mudando, o que é normal em produtos em descoberta.
- Transações entre entidades são frequentes e a consistência forte importa mais que a independência de deploy.
- A operação tem pouca capacidade de manter muitos componentes.

### Use microsserviços quando

- Há times autônomos com domínios estáveis e donos claros.
- Partes do sistema têm perfis de carga, requisitos de disponibilidade ou de tecnologia muito diferentes.
- O custo de coordenar deploys entre times já é maior que o custo de operar serviços separados.

### Não use quando

- A motivação é "escala" sem métrica. Um monólito bem feito escala horizontalmente muito além do que a maioria dos produtos precisa.
- Não há observabilidade, plantão e automação de deploy. Microsserviços sem isso multiplicam o incidente.
- O objetivo é usar uma tecnologia da moda. Ela não é critério.

### Troca de arquitetura

| Monólito modular | Microsserviços |
|------------------|----------------|
| Transação local entre módulos, com banco único | Consistência entre serviços por saga ou evento |
| Deploy único, mais simples de coordenar | Deploy independente, com versionamento de contratos |
| Depuração com uma única visão de logs | Rastreamento distribuído obrigatório |
| Fronteiras por convenção e revisão de código | Fronteiras por rede, mais rígidas e mais caras de mudar |
| Menos infraestrutura para operar | Cada serviço com pipeline, monitoramento e plantão |

A modularidade é o que você pode fazer hoje sem pagar o custo de distribuir. Dentro do monólito, cada módulo tem coleções próprias, interface explícita e nenhuma consulta direta às coleções de outro módulo.

### Exemplo em código — fronteira dentro do monólito

Um módulo de pedidos expõe funções e não deixa outros módulos consultarem diretamente a coleção de pedidos.

```javascript
// modulos/pedidos/index.js — interface pública do módulo
export async function buscarPedidosDoLojista(tenantId, { limite = 20 } = {}) {
  return db.collection("pedidos")
    .find({ tenantId })
    .sort({ criadoEm: -1 })
    .limit(limite)
    .toArray()
}
// Outros módulos chamam buscarPedidosDoLojista, nunca db.collection("pedidos")
```

Essa disciplina é barata e preserva a opção de extrair o módulo depois, quando houver motivo real.

> **Caso contínuo — Aurora Marketplace.** No MVP e na Tração, a Aurora é um monólito modular com módulos de catálogo, pedidos, pagamentos e busca, todos sobre o mesmo cluster MongoDB, com coleções próprias por módulo. A extração de um serviço só acontece quando o módulo de busca passa a ter carga, release e time independentes, e isso é tratado no capítulo 15.

### Armadilhas

- **Módulo que consulta a coleção de outro.** Dentro do monólito, a fronteira só vale se nenhum módulo lê ou escreve as coleções de outro. É o primeiro acordo que se quebra com pressa, e o custo aparece na extração.
- **Fronteira só no nome da pasta.** Módulos sem interface explícita viram acoplamento de código. Quando for preciso extrair um serviço, o acoplamento acumulado é o que custa.
- **Extração antes da hora.** Separar um módulo em serviço sem dono, sem métricas e sem plantão cria incidentes distribuídos, mais difíceis de diagnosticar que o problema original.

### Para salvar

**"Divida pela fronteira do domínio e pela necessidade do time, não pela vontade de escalar. Um módulo bem separado é o melhor ponto de partida para um serviço."**
