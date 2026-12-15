#!/usr/bin/env python3
"""Executa os comandos dos laboratórios, na ordem em que o README de cada um manda rodar.

Uso (na raiz do repositório, com o cluster de labs/_infra já no ar):
    python3 tools/testar_labs.py                 # todos os labs
    python3 tools/testar_labs.py lab-05 lab-07   # só os labs indicados

Para cada lab, lê os blocos ```bash do README, ignora os comandos de limpeza
(`docker compose ... down`, `rm -rf`) e executa o resto em sequência.
Os comandos de limpeza dos labs 12, 13 e 14 são executados ao final, cada um
com o seu compose. A saída de cada lab vai para `labs-resultados/` (fora do Git).

Sai com código 1 se algum comando de lab falhar.
"""
import re
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
RESULTADOS = RAIZ / "labs-resultados"
# init-rs.js falha com "already initialized" quando o cluster já foi iniciado, que é o caso aqui.
IGNORAR = ("docker compose", "rm -rf", "init-rs.js")
TIMEOUT_S = 900
COMPOSES_PROPRIOS = {
    "lab-12-sharding-chave": "labs/lab-12-sharding-chave/docker-compose.yml",
    "lab-13-cache-redis": "labs/lab-13-cache-redis/docker-compose.yml",
    "lab-14-outbox-broker": "labs/lab-14-outbox-broker/docker-compose.yml",
}


def comandos(readme: Path):
    texto = readme.read_text(encoding="utf-8")
    for bloco in re.findall(r"^```bash\n(.*?)^```", texto, flags=re.M | re.S):
        for linha in bloco.splitlines():
            linha = linha.strip()
            if not linha or linha.startswith("#"):
                continue
            if any(termo in linha for termo in IGNORAR):
                continue
            yield linha


def executar(lab: str, linha: str, saida) -> int:
    saida.write(f"\n$ {linha}\n")
    saida.flush()
    inicio = time.time()
    try:
        r = subprocess.run(
            ["bash", "-c", linha], cwd=RAIZ, capture_output=True, text=True, timeout=TIMEOUT_S
        )
        codigo, texto = r.returncode, r.stdout + r.stderr
    except subprocess.TimeoutExpired as erro:
        codigo = 124
        texto = f"tempo esgotado após {TIMEOUT_S}s\n"
    saida.write(texto)
    saida.write(f"[rc={codigo}, {time.time() - inicio:.0f}s]\n")
    saida.flush()
    return codigo


def main() -> int:
    alvo = sys.argv[1:]
    labs = sorted(p.parent.name for p in (RAIZ / "labs").glob("lab-*/README.md"))
    if alvo:
        labs = [l for l in labs if any(l.startswith(a) for a in alvo)]
    RESULTADOS.mkdir(exist_ok=True)
    resumo = []
    for lab in labs:
        readme = RAIZ / "labs" / lab / "README.md"
        cmds = list(comandos(readme))
        with (RESULTADOS / f"{lab}.log").open("w", encoding="utf-8") as saida:
            falhas = 0
            for linha in cmds:
                if executar(lab, linha, saida) != 0:
                    falhas += 1
            if lab in COMPOSES_PROPRIOS:
                subprocess.run(
                    ["docker", "compose", "-f", COMPOSES_PROPRIOS[lab], "down", "-v"],
                    cwd=RAIZ, capture_output=True,
                )
        resumo.append((lab, len(cmds), falhas))
        print(f"{lab}: {len(cmds)} comandos, {falhas} com falha", flush=True)

    print()
    print("Resumo:")
    for lab, total, falhas in resumo:
        print(f"  {lab:28} {total:3} comandos  {falhas} falha(s)")
    return 1 if any(f for _, _, f in resumo) else 0


if __name__ == "__main__":
    sys.exit(main())
