#!/usr/bin/env python3
"""Verifica o repositório antes de um commit ou de uma release.

Uso (na raiz do repositório):
    python3 tools/verificar.py            # checagens estáticas e sincronia dos arquivos gerados
    python3 tools/verificar.py --labs     # também sobe o cluster e roda o lab-01 como teste de fumaça
                                          # (confere que roda, não confere os números; exige Docker)

Checagens:
  1. Links relativos em todos os Markdown versionados apontam para arquivos que existem.
  2. Cada lab tem README, e os scripts JavaScript e shell têm sintaxe válida.
  3. Os arquivos de configuração Docker Compose são válidos.
  4. Os blocos ```javascript dos capítulos e complementos têm sintaxe válida.
     Blocos ```mongosh são comandos de shell e não são verificados.
  5. Os arquivos gerados (livro em Markdown, PDF e llms.txt) estão sincronizados com os capítulos.
     O script compara os arquivos antes e depois de regenerá-los; se algo mudou, a checagem falha.
     O PDF é comparado pelo texto, porque os bytes mudam a cada geração.

Sai com código 1 se alguma checagem falhar.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
FALHAS = []


def falha(msg: str) -> None:
    FALHAS.append(msg)
    print(f"  FALHA: {msg}")


def ok(msg: str) -> None:
    print(f"  ok: {msg}")


def arquivos_versionados(padrao: str):
    saida = subprocess.run(
        ["git", "ls-files", padrao], cwd=RAIZ, capture_output=True, text=True, check=True
    ).stdout.split()
    return [RAIZ / p for p in saida]


def checar_links() -> None:
    print("1. Links relativos em Markdown")
    padrao = re.compile(r"\]\(([^)\s]+)\)")
    total = 0
    for md in arquivos_versionados("*.md"):
        for alvo in padrao.findall(md.read_text(encoding="utf-8")):
            if alvo.startswith(("http://", "https://", "mailto:", "#")):
                continue
            caminho = alvo.split("#", 1)[0]
            total += 1
            if not ((md.parent / caminho).exists() or (RAIZ / caminho).exists()):
                falha(f"{md.relative_to(RAIZ)} aponta para {alvo}, que não existe")
    if total:
        ok(f"{total} links relativos verificados")


def checar_labs() -> None:
    print("2. Labs: README, sintaxe de scripts")
    for pasta in sorted((RAIZ / "labs").glob("*/")):
        if pasta.name.startswith("_"):
            continue
        if not (pasta / "README.md").exists():
            falha(f"{pasta.relative_to(RAIZ)} não tem README.md")
    for js in sorted((RAIZ / "labs").glob("*/scripts/*.js")):
        r = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True)
        if r.returncode:
            falha(f"sintaxe JavaScript em {js.relative_to(RAIZ)}: {r.stderr.strip().splitlines()[-1]}")
    for sh in sorted((RAIZ / "labs").glob("**/*.sh")):
        r = subprocess.run(["bash", "-n", str(sh)], capture_output=True, text=True)
        if r.returncode:
            falha(f"sintaxe shell em {sh.relative_to(RAIZ)}: {r.stderr.strip()}")
    ok("scripts de lab verificados")


def checar_compose() -> None:
    print("3. Docker Compose")
    if not shutil.which("docker"):
        print("  pulado: docker não encontrado")
        return
    for yml in sorted((RAIZ / "labs").glob("**/docker-compose.yml")):
        r = subprocess.run(
            ["docker", "compose", "-f", str(yml), "config", "-q"], capture_output=True, text=True
        )
        if r.returncode:
            falha(f"compose inválido em {yml.relative_to(RAIZ)}: {r.stderr.strip()}")
    ok("arquivos docker-compose verificados")


def blocos_javascript():
    for md in sorted(list((RAIZ / "capitulos").glob("*.md")) + list((RAIZ / "complementos").glob("*.md"))):
        linhas = md.read_text(encoding="utf-8").splitlines()
        dentro, inicio, bloco = False, 0, []
        for n, linha in enumerate(linhas, 1):
            if not dentro and linha.strip() == "```javascript":
                dentro, inicio, bloco = True, n, []
            elif dentro and linha.strip() == "```":
                dentro = False
                yield md, inicio, "\n".join(bloco)
            elif dentro:
                bloco.append(linha)


def checar_blocos_javascript() -> None:
    print("4. Blocos ```javascript dos capítulos e complementos")
    total = 0
    with tempfile.TemporaryDirectory(prefix="verificar-") as tmp:
        for md, linha, codigo in blocos_javascript():
            total += 1
            arq = Path(tmp) / f"bloco-{total:03d}.mjs"
            arq.write_text(codigo, encoding="utf-8")
            r = subprocess.run(["node", "--check", str(arq)], capture_output=True, text=True)
            if r.returncode:
                erro = r.stderr.strip().splitlines()
                detalhe = next((l for l in erro if "Error" in l), erro[-1] if erro else "")
                falha(f"{md.relative_to(RAIZ)}:{linha}: {detalhe}")
    ok(f"{total} blocos verificados")


def texto_pdf(caminho: Path) -> str | None:
    """Texto do PDF. O PDF muda em bytes a cada geração (datas internas do Chrome), então comparamos o texto."""
    if not shutil.which("pdftotext") or not caminho.exists():
        return None
    r = subprocess.run(["pdftotext", "-layout", str(caminho), "-"], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def checar_sincronia() -> None:
    print("5. Arquivos gerados em sincronia com os capítulos")
    gerados = {
        "docs/MongoDB_Alem_do_CRUD.md": "gerar_ia.py",
        "llms.txt": "gerar_ia.py",
        "docs/MongoDB_Alem_do_CRUD.pdf": "gerar_pdf.py",
    }
    antes = {}
    bytes_antes = {}
    for arq in gerados:
        caminho = RAIZ / arq
        antes[arq] = texto_pdf(caminho) if arq.endswith(".pdf") else (
            caminho.read_bytes() if caminho.exists() else None)
        bytes_antes[arq] = caminho.read_bytes() if caminho.exists() else None

    for script in sorted(set(gerados.values())):
        r = subprocess.run([sys.executable, str(RAIZ / "tools" / script)], capture_output=True, text=True)
        if r.returncode:
            falha(f"{script} terminou com erro: {r.stderr.strip().splitlines()[-1]}")

    desatualizados = []
    for arq in gerados:
        caminho = RAIZ / arq
        depois = texto_pdf(caminho) if arq.endswith(".pdf") else caminho.read_bytes()
        if antes[arq] != depois:
            desatualizados.append(arq)
    # Se só mudaram os bytes do PDF (o carimbo de geração), o arquivo original é mantido,
    # para o Git não registrar uma versão nova a cada verificação.
    pdf = "docs/MongoDB_Alem_do_CRUD.pdf"
    if pdf not in desatualizados and bytes_antes.get(pdf) is not None:
        (RAIZ / pdf).write_bytes(bytes_antes[pdf])
    if desatualizados:
        falha("arquivos gerados estavam desatualizados em relação aos capítulos e foram regenerados: "
              + ", ".join(desatualizados) + ". Rode a verificação de novo e commite os arquivos gerados.")
    else:
        ok("livro em Markdown, PDF (texto) e llms.txt já estavam atualizados")


def checar_labs_execucao() -> None:
    print("6. Lab-01 executado no cluster (--labs)")
    run = RAIZ / "labs" / "_infra" / "run.sh"
    compose = RAIZ / "labs" / "_infra" / "docker-compose.yml"
    subprocess.run(["docker", "compose", "-f", str(compose), "up", "-d"], check=True)
    try:
        subprocess.run(
            ["bash", str(run), str(RAIZ / "labs/_infra/scripts/init-rs.js")],
            env=dict(os.environ, MONGO_URI="mongodb://mongo1:27017/?directConnection=true"),
            check=False,
        )
        r = subprocess.run(
            ["bash", str(run), str(RAIZ / "labs/lab-01-indices-e-explain/scripts/seed.js")], check=False
        )
        if r.returncode:
            falha("seed do lab-01 terminou com erro")
        r = subprocess.run(
            ["bash", str(run), str(RAIZ / "labs/lab-01-indices-e-explain/scripts/explain.js")],
            capture_output=True, text=True,
        )
        if r.returncode:
            falha("explain do lab-01 terminou com erro")
        else:
            ok("lab-01 executou")
    finally:
        subprocess.run(["docker", "compose", "-f", str(compose), "down"], check=False)


def main() -> int:
    labs = "--labs" in sys.argv
    print(f"Verificação de {RAIZ.name}\n")
    checar_links()
    checar_labs()
    checar_compose()
    checar_blocos_javascript()
    checar_sincronia()
    if labs:
        checar_labs_execucao()
    print()
    if FALHAS:
        print(f"{len(FALHAS)} falha(s).")
        return 1
    print("Tudo certo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
