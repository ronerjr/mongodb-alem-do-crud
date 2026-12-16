#!/usr/bin/env python3
"""Executa os blocos de código dos capítulos e complementos contra o cluster de labs.

Uso (na raiz do repositório, com o cluster de labs/_infra já no ar):
    python3 tools/testar_exemplos.py                 # todos os capítulos e complementos
    python3 tools/testar_exemplos.py 06 18           # só os capítulos indicados

Cada arquivo roda em um banco próprio (`livro_<arquivo>`), que é apagado antes e
depois. Dentro de um arquivo, os blocos rodam em sequência, porque um depende do
anterior (criar a coleção, depois inserir). Blocos ```mongosh e ```javascript
são executados no mongosh, dentro do container do cluster, com o banco do arquivo como `db`.

Um bloco que falha não é necessariamente um erro do livro: ele pode usar uma
variável de exemplo (`pedidoId`), um recurso só disponível no Atlas ($search,
$vectorSearch) ou um comando de cluster sharded. O relatório marca cada caso
para revisão; a decisão de corrigir ou de manter o exemplo é de quem revisa.

Relatório: `labs-resultados/exemplos.txt` (fora do Git).
"""
import re
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
RESULTADOS = RAIZ / "labs-resultados"
CONTAINER = "aurora-mongo1"
HOSTS = "mongo1:27017,mongo2:27017,mongo3:27017"
LINGUAGENS = ("mongosh", "javascript")
TIMEOUT_S = 120


def uri(banco: str) -> str:
    # O nome do banco na URI faz dele o `db` padrão, sem precisar de `use` no script.
    return f"mongodb://{HOSTS}/{banco}?replicaSet=rs0"


def executar(banco: str, codigo: str) -> subprocess.CompletedProcess:
    """Roda o código em um arquivo dentro do container, com `db` apontando para `banco`.

    Um bloco que não termina (por exemplo, um `watch()` sem fim) é interrompido e
    contado como falha, com a mensagem de tempo esgotado.
    """
    try:
        return subprocess.run(
            ["docker", "exec", "-i", "-e", "SENHA_DE_TESTE=senha-de-teste-apenas-no-laboratorio", CONTAINER, "sh", "-c",
             f'cat > /tmp/bloco-exemplo.js && mongosh "{uri(banco)}" --quiet --file /tmp/bloco-exemplo.js'],
            input=codigo, capture_output=True, text=True, timeout=TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        subprocess.run(["docker", "exec", CONTAINER, "pkill", "-f", "bloco-exemplo.js"], capture_output=True)
        return subprocess.CompletedProcess([], 124, "", f"tempo esgotado após {TIMEOUT_S}s")


# Categorias de falha. Cada uma indica se o bloco é um erro do livro ou um
# exemplo que depende de algo que o mongosh de teste não tem.
CATEGORIAS = [
    ("is not defined", "variável de exemplo (não definida no bloco)"),
    ("Using $search and $vectorSearch", "depende do Atlas"),
    ("shardCollection", "depende de cluster sharded (lab-12)"),
    ("tempo esgotado", "bloco que não termina (consumidor com watch)"),
    ("Cannot find module", "código Node.js, fora do mongosh"),
    ("'import' and 'export'", "código Node.js (módulo ES), fora do mongosh"),
    ("Executor error during aggregate", "depende de dados que o banco de teste não tem"),
    ("estoque insuficiente", "depende de dados (estoque) que o banco de teste não tem"),
    ("nenhum tenant ativo", "guarda intencional, sem tenants no banco de teste"),
]


def categoria(resumo: str) -> str:
    for trecho, descricao in CATEGORIAS:
        if trecho in resumo:
            return descricao
    return "REVISAR: erro não classificado"


# Usuários criados pelos exemplos de segurança. Eles são removidos antes e depois
# de cada arquivo, para que a execução possa ser repetida.
USUARIOS_EXEMPLO = ["app-pedidos", "svc-pagamentos", "svc-catalogo"]


def apagar_usuarios() -> None:
    for usuario in USUARIOS_EXEMPLO:
        subprocess.run(
            ["docker", "exec", CONTAINER, "mongosh", uri("admin"), "--quiet", "--eval",
             f'db.dropUser("{usuario}")'],
            capture_output=True, text=True, timeout=TIMEOUT_S,
        )


# Blocos escritos para o driver Node.js, e não para o mongosh. Eles rodam em um
# container node:22 na rede do cluster, com o driver 6 (a versão usada no livro).
PRELUDIO_NODE = """const {{ MongoClient, ObjectId, Decimal128 }} = require("mongodb")
const URI = "{uri}"
process.env.MONGODB_URI = URI
const uri = URI
const NumberDecimal = (v) => Decimal128.fromString(v)
;(async () => {{
  const cliente = new MongoClient(URI)
  await cliente.connect()
  const db = cliente.db("{banco}")
  try {{
{codigo}
  }} finally {{
    await cliente.close()
  }}
}})().catch((erro) => {{ console.error(erro); process.exit(1) }})
"""
DIR_NODE = RESULTADOS / "node"


def eh_codigo_node(codigo: str) -> bool:
    return bool(re.search(r"require\(|MongoClient|^export ", codigo, flags=re.M))


def executar_node(banco: str, codigo: str) -> subprocess.CompletedProcess:
    DIR_NODE.mkdir(parents=True, exist_ok=True)
    corpo = "\n".join("    " + l for l in re.sub(r"^export ", "", codigo, flags=re.M).splitlines())
    arquivo = DIR_NODE / "bloco-exemplo.cjs"
    arquivo.write_text(PRELUDIO_NODE.format(uri=uri(banco),
                                           banco=banco, codigo=corpo), encoding="utf-8")
    try:
        return subprocess.run(
            ["docker", "run", "--rm", "--network", "aurora-labs", "-v", f"{DIR_NODE}:/app", "-w", "/app",
             "node:22-alpine", "node", "bloco-exemplo.cjs"],
            capture_output=True, text=True, timeout=TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess([], 124, "", f"tempo esgotado após {TIMEOUT_S}s")


def executar_stream(banco: str, codigo: str) -> subprocess.CompletedProcess:
    """Bloco com watch(): roda até ser interrompido. Depois de um instante, gravamos um
    pedido no banco; o bloco passa se o stream entregou pelo menos um evento."""
    subprocess.run(
        ["docker", "exec", "-i", CONTAINER, "sh", "-c", "cat > /tmp/bloco-exemplo.js"],
        input=codigo, capture_output=True, text=True, timeout=TIMEOUT_S,
    )
    processo = subprocess.Popen(
        ["docker", "exec", CONTAINER, "sh", "-c",
         f'mongosh "{uri(banco)}" --quiet --file /tmp/bloco-exemplo.js'],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )
    time.sleep(10)  # o mongosh leva alguns segundos para abrir o stream
    subprocess.run(
        ["docker", "exec", CONTAINER, "mongosh", uri(banco), "--quiet", "--eval",
         'db.pedidos.insertOne({ tenantId: "loja-1", status: "pago", total: 10, criadoEm: new Date() })'],
        capture_output=True, text=True, timeout=TIMEOUT_S,
    )
    time.sleep(8)
    subprocess.run(["docker", "exec", CONTAINER, "pkill", "-f", "bloco-exemplo.js"], capture_output=True)
    saida, erro = processo.communicate(timeout=30)
    return subprocess.CompletedProcess([], 0 if "processado:" in saida else 1, saida, erro)


# Dados de exemplo para arquivos que leem estatísticas de uma coleção. Sem eles, o
# banco de teste não tem o que medir.
SEMEADURAS = {
    "31": 'db.tenants.insertMany([{ nome: "loja-1", status: "ativo" }, { nome: "loja-2", status: "ativo" }, { nome: "loja-3", status: "ativo" }])',
    "33": 'db.pedidos.insertMany(Array.from({ length: 1000 }, (_, i) => ({ tenantId: "loja-" + (i % 10), status: "pago", total: i, criadoEm: new Date() })))',
}


# Blocos com shardCollection precisam de um mongos. O lab-12 sobe um cluster próprio;
# o runner o levanta antes do arquivo e o derruba depois.
CONTAINER_MONGOS = "aurora-sharding-mongos"
COMPOSE_LAB12 = RAIZ / "labs" / "lab-12-sharding-chave" / "docker-compose.yml"


def executar_mongos(banco: str, codigo: str) -> subprocess.CompletedProcess:
    subprocess.run(
        ["docker", "exec", "-i", CONTAINER_MONGOS, "sh", "-c", "cat > /tmp/bloco-exemplo.js"],
        input=codigo, capture_output=True, text=True, timeout=TIMEOUT_S,
    )
    return subprocess.run(
        ["docker", "exec", CONTAINER_MONGOS, "sh", "-c",
         f'mongosh "mongodb://localhost:27017/{banco}" --quiet --file /tmp/bloco-exemplo.js'],
        capture_output=True, text=True, timeout=TIMEOUT_S,
    )


def subir_lab12() -> None:
    subprocess.run([str(RAIZ / "labs/lab-12-sharding-chave/subir.sh")], cwd=RAIZ,
                   capture_output=True, text=True, timeout=900)


def derrubar_lab12() -> None:
    subprocess.run(["docker", "compose", "-f", str(COMPOSE_LAB12), "down", "-v"],
                   cwd=RAIZ, capture_output=True, text=True, timeout=600)


# Exemplos de busca (Atlas Search e busca vetorial) rodam na imagem oficial
# mongodb/mongodb-atlas-local, que inclui o serviço de busca localmente.
ATLAS_CONTAINER = "aurora-atlas-local"
ATLAS_IMAGEM = "mongodb/mongodb-atlas-local:9.0.9"
ATLAS_PORTA = "27030"
PREPARO_ATLAS = """
db.produtos.drop()
db.produtos.insertMany([
  { _id: 1, tenantId: "loja-42", nome: "Camiseta preta M", descricao: "algodão, manga curta", tamanho: "M", embedding: [0.1, 0.2, 0.9] },
  { _id: 2, tenantId: "loja-42", nome: "Camiseta branca G", descricao: "algodão, gola redonda", tamanho: "G", embedding: [0.1, 0.25, 0.85] },
  { _id: 3, tenantId: "loja-7", nome: "Camiseta preta P", descricao: "malha leve", tamanho: "P", embedding: [0.9, 0.1, 0.1] }
])
db.produtos.createSearchIndex("busca_produtos_atlas", { mappings: { dynamic: false, fields: {
  tenantId: { type: "token" }, tamanho: { type: "stringFacet" }, nome: { type: "string" }, descricao: { type: "string" } } } })
db.produtos.createSearchIndex("vetor_produtos", "vectorSearch", { fields: [
  { type: "vector", path: "embedding", numDimensions: 3, similarity: "cosine" },
  { type: "filter", path: "tenantId" } ] })
for (let i = 0; i < 60 && db.produtos.getSearchIndexes().some((x) => x.status !== "READY"); i++) sleep(2000)
// Estado READY não basta: o serviço de busca pode ainda não aceitar consultas. Espera uma consulta passar.
for (let i = 0; i < 60; i++) {
  try {
    db.produtos.aggregate([{ $search: { index: "busca_produtos_atlas", text: { query: "camiseta", path: ["nome"] } } }, { $limit: 1 }]).toArray()
    db.produtos.aggregate([{ $vectorSearch: { index: "vetor_produtos", path: "embedding", queryVector: [0.1, 0.2, 0.9], numCandidates: 10, limit: 1 } }]).toArray()
    break
  } catch (e) { sleep(2000) }
}
"""


def subir_atlas() -> None:
    subprocess.run(["docker", "rm", "-f", ATLAS_CONTAINER], capture_output=True)
    subprocess.run(["docker", "run", "-d", "--name", ATLAS_CONTAINER, "-p", f"{ATLAS_PORTA}:27017",
                    "-e", "DO_NOT_TRACK=1", ATLAS_IMAGEM], capture_output=True, text=True, timeout=600)
    for _ in range(60):
        r = subprocess.run(["docker", "exec", ATLAS_CONTAINER, "mongosh", "--quiet", "--eval", "db.version()"],
                           capture_output=True, text=True)
        if r.returncode == 0 and r.stdout.strip():
            return
        time.sleep(3)


def derrubar_atlas() -> None:
    subprocess.run(["docker", "rm", "-f", ATLAS_CONTAINER], capture_output=True)


def executar_atlas(banco: str, codigo: str) -> subprocess.CompletedProcess:
    """Roda o bloco de busca. O serviço de busca local às vezes cancela uma consulta logo
    depois de criar os índices ("Callback canceled"); nesse caso repetimos o bloco."""
    for tentativa in range(3):
        r = _executar_atlas_uma_vez(banco, codigo)
        if r.returncode == 0 or "Callback canceled" not in (r.stdout + r.stderr):
            return r
        time.sleep(5)
    return r


def _executar_atlas_uma_vez(banco: str, codigo: str) -> subprocess.CompletedProcess:
    subprocess.run(["docker", "exec", "-i", ATLAS_CONTAINER, "sh", "-c", "cat > /tmp/bloco-exemplo.js"],
                   input=codigo, capture_output=True, text=True, timeout=TIMEOUT_S)
    return subprocess.run(
        ["docker", "exec", ATLAS_CONTAINER, "mongosh", f"mongodb://localhost:27017/{banco}",
         "--quiet", "--file", "/tmp/bloco-exemplo.js"],
        capture_output=True, text=True, timeout=TIMEOUT_S,
    )


def apagar(banco: str) -> None:
    subprocess.run(
        ["docker", "exec", CONTAINER, "mongosh", uri(banco), "--quiet", "--eval", "db.dropDatabase()"],
        capture_output=True, text=True, timeout=TIMEOUT_S,
    )


def blocos(arquivo: Path):
    linhas = arquivo.read_text(encoding="utf-8").splitlines()
    dentro, inicio, atual, linguagem = False, 0, [], ""
    for n, linha in enumerate(linhas, 1):
        m = re.match(r"^```(\w+)\s*$", linha)
        if not dentro and m and m.group(1) in LINGUAGENS:
            dentro, inicio, atual, linguagem = True, n, [], m.group(1)
        elif dentro and linha.strip() == "```":
            dentro = False
            yield inicio, linguagem, "\n".join(atual)
        elif dentro:
            atual.append(linha)


def arquivos(filtro):
    todos = sorted(list((RAIZ / "capitulos").glob("*.md")) + list((RAIZ / "complementos").glob("*.md")))
    if not filtro:
        return todos
    return [a for a in todos if any(a.name.startswith(f) for f in filtro)]


def main() -> int:
    RESULTADOS.mkdir(exist_ok=True)
    relatorio = []
    total = falhas = 0
    for arquivo in arquivos(sys.argv[1:]):
        banco = "livro_" + re.sub(r"\W+", "_", arquivo.stem)[:40]
        # Alguns exemplos gravam no banco "aurora" em vez do banco do arquivo.
        # Apagamos os dois para que a execução seja repetível.
        texto_arquivo = arquivo.read_text(encoding="utf-8")
        precisa_sharding = "shardCollection" in texto_arquivo
        precisa_atlas = "$search" in texto_arquivo or "$vectorSearch" in texto_arquivo
        if precisa_sharding:
            subir_lab12()
        if precisa_atlas:
            subir_atlas()
            executar_atlas(banco, PREPARO_ATLAS)
        apagar(banco)
        apagar("aurora")
        apagar_usuarios()
        prefixo = arquivo.name[:2]
        if prefixo in SEMEADURAS:
            executar(banco, SEMEADURAS[prefixo])
        relatorio.append(f"\n== {arquivo.relative_to(RAIZ)} (banco {banco})")
        for linha, linguagem, codigo in blocos(arquivo):
            total += 1
            if "$search" in codigo or "$vectorSearch" in codigo:
                r = executar_atlas(banco, codigo)
            elif "shardCollection" in codigo:
                r = executar_mongos(banco, codigo)
            elif eh_codigo_node(codigo):
                r = executar_node(banco, codigo)
            elif ".watch(" in codigo:
                r = executar_stream(banco, codigo)
            else:
                r = executar(banco, codigo)
            if r.returncode == 0 and "Error" not in r.stdout + r.stderr:
                relatorio.append(f"  ok    linha {linha} ({linguagem})")
            else:
                falhas += 1
                erro = (r.stdout + r.stderr).strip().splitlines()
                resumo = next((l for l in erro if "Error" in l or "error" in l), erro[-1] if erro else "")
                relatorio.append(f"  FALHA linha {linha} ({linguagem}) [{categoria(resumo)}]: {resumo[:200]}")
        apagar(banco)
        apagar("aurora")
        apagar_usuarios()
        if precisa_sharding:
            derrubar_lab12()
        if precisa_atlas:
            derrubar_atlas()
    texto = "\n".join(relatorio) + f"\n\n{total} blocos, {falhas} com falha.\n"
    (RESULTADOS / "exemplos.txt").write_text(texto, encoding="utf-8")
    print(texto)
    return 0


if __name__ == "__main__":
    sys.exit(main())
