#!/usr/bin/env python3
"""Gera os arquivos para uso com assistentes de IA, a partir dos Markdown do livro.

Uso (na raiz do repositório):
    python3 tools/gerar_ia.py

Saídas:
    docs/MongoDB_Alem_do_CRUD.md   livro único, na mesma ordem do PDF
    llms.txt                       índice com um resumo por capítulo (convenção llms.txt)

As instruções para o assistente ficam em ia/instrucoes-assistente.md, escritas à mão.
Este script só gera os dois arquivos acima: rode de novo sempre que um capítulo mudar.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from livro import ANTES, CAPITULOS, COMPLEMENTOS, FINAIS, ler, separar_parte  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
SAIDA_MD = RAIZ / "docs" / "MongoDB_Alem_do_CRUD.md"
SAIDA_LLMS = RAIZ / "llms.txt"

CABECALHO = """# MongoDB Além do CRUD

> Guia de decisão de arquitetura para quem usa MongoDB em produção: trade-offs de modelagem, índices, transações, consistência, escala, operação e custo. Não é um manual de sintaxe.

- **Autor:** Roner Damaso Junior
- **Versão de referência:** MongoDB 9.0.8 (LTS). Os laboratórios foram executados nessa versão.
- **Licença:** CC BY-NC-SA 4.0. Ao reproduzir trechos, cite o autor e o título do livro.
- **Origem:** https://github.com/ronerjr/mongodb-alem-do-crud

---
"""

# Resumos dos complementos, escritos à mão (o título sozinho não diz o que tem dentro).
RESUMO_COMPLEMENTO = {
    "antes-relacional-ou-documento.md": "Capítulo 0: como comparar o modelo relacional e o de documento, com onde cada um ganha.",
    "mapa-de-leitura.md": "Quais capítulos ler primeiro, por perfil: arquiteto, backend, DBA/SRE e produto.",
    "apendice-d-matriz-de-decisao.md": "Uma linha por decisão do livro, com a pergunta, o capítulo e o laboratório.",
    "checklist-final.md": "Perguntas para responder antes de mudar a arquitetura.",
    "apendice-a-certificacoes-e-trilhas.md": "Certificações e trilhas de estudo oficiais e por tema.",
    "apendice-b-referencias-rapidas.md": "Operadores de consulta, comandos do mongosh, tipos de índice e convenção dos exemplos.",
    "apendice-c-templates.md": "Modelos de ADR, RFC e checklists, e a ordem sugerida de uso.",
    "glossario.md": "47 termos com o capítulo de referência de cada um.",
    "indice-remissivo.md": "Termos e os capítulos em que aparecem.",
    "referencias.md": "Documentação oficial e livros citados, por capítulo, com a versão verificada.",
}


def primeira_frase(arquivo: Path) -> str:
    """Usa a primeira citação do capítulo (epígrafe) como resumo de uma linha."""
    texto = arquivo.read_text(encoding="utf-8")
    m = re.search(r"^## Capítulo \d+ — .+$\n(?:.*\n)*?^> (.+)$", texto, flags=re.M)
    if not m:
        return ""
    frase = re.sub(r"[`*]", "", m.group(1)).strip()
    corte = re.search(r"[.?!](\s|$)", frase)
    if corte:
        frase = frase[: corte.start() + 1]
    if len(frase) > 180:
        frase = frase[:177].rsplit(" ", 1)[0] + "…"
    return frase


def titulo_capitulo(texto: str) -> str:
    m = re.search(r"^## (Capítulo \d+ — .+)$", texto, flags=re.M)
    return re.sub(r"[`*]", "", m.group(1)) if m else ""


def gerar_livro() -> None:
    partes = [CABECALHO]
    sumario = ["## Sumário", ""]

    for arq in sorted(CAPITULOS.glob("*.md")):
        texto = ler(arq)
        parte, texto = separar_parte(texto)
        if parte:
            sumario.append(f"- **{parte}**")
            partes.append(f"# {parte}\n")
        sumario.append(f"  - {titulo_capitulo(texto)}")
        partes.append(texto.strip() + "\n\n---\n")

    sumario.append("- **Complementos**")
    nomes = ANTES + FINAIS
    for nome in nomes:
        texto = ler(COMPLEMENTOS / nome)
        sumario.append(f"  - {re.search(r'^# (.+)$', texto, flags=re.M).group(1)}")
    for nome in nomes:
        partes.append(ler(COMPLEMENTOS / nome).strip() + "\n\n---\n")

    conteudo = CABECALHO + "\n" + "\n".join(sumario) + "\n\n---\n" + "\n".join(partes[1:])
    conteudo = re.sub(r"\n{3,}", "\n\n", conteudo).rstrip() + "\n"
    SAIDA_MD.parent.mkdir(parents=True, exist_ok=True)
    SAIDA_MD.write_text(conteudo, encoding="utf-8")


def gerar_llms() -> None:
    linhas = [
        "# MongoDB Além do CRUD",
        "",
        "> Guia de decisão de arquitetura para quem usa MongoDB em produção: trade-offs de modelagem, "
        "índices, transações, consistência, escala, operação e custo. Versão de referência: MongoDB 9.0.8 (LTS).",
        "",
        "Livro único, para carregar inteiro em um assistente: [docs/MongoDB_Alem_do_CRUD.md](docs/MongoDB_Alem_do_CRUD.md). "
        "Instruções sugeridas para o assistente: [ia/instrucoes-assistente.md](ia/instrucoes-assistente.md).",
        "",
        "## Capítulos",
        "",
    ]
    for arq in sorted(CAPITULOS.glob("*.md")):
        texto = arq.read_text(encoding="utf-8")
        titulo = titulo_capitulo(texto)
        resumo = primeira_frase(arq)
        caminho = arq.relative_to(RAIZ).as_posix()
        linhas.append(f"- [{titulo}]({caminho}): {resumo}" if resumo else f"- [{titulo}]({caminho})")

    linhas += ["", "## Complementos", ""]
    for nome in ANTES + FINAIS:
        arq = COMPLEMENTOS / nome
        titulo = re.search(r"^# (.+)$", arq.read_text(encoding="utf-8"), flags=re.M).group(1)
        caminho = arq.relative_to(RAIZ).as_posix()
        linhas.append(f"- [{titulo}]({caminho}): {RESUMO_COMPLEMENTO[nome]}")

    linhas += [
        "",
        "## Laboratórios",
        "",
        "- [Infraestrutura compartilhada (Docker, replica set de três nós)](labs/_infra/README.md): "
        "roteiro para reproduzir os números medidos. Os labs 01 a 16 estão em `labs/`.",
        "",
    ]
    SAIDA_LLMS.write_text("\n".join(linhas), encoding="utf-8")


def main() -> None:
    gerar_livro()
    gerar_llms()
    print(f"Livro único: {SAIDA_MD}")
    print(f"Índice: {SAIDA_LLMS}")


if __name__ == "__main__":
    main()
