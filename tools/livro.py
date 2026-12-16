"""Partes compartilhadas pelos geradores do livro (PDF e formatos para IA).

A ordem dos capítulos e dos complementos mora aqui, para que o PDF e o livro
em Markdown saiam sempre na mesma sequência.
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
CAPITULOS = RAIZ / "capitulos"
COMPLEMENTOS = RAIZ / "complementos"

# Ordem dos complementos no livro. "Antes de começar" fica depois do sumário;
# o restante vem ao final, na ordem listada.
ANTES = ["antes-relacional-ou-documento.md", "mapa-de-leitura.md"]
FINAIS = [
    "checklist-final.md",
    "apendice-a-certificacoes-e-trilhas.md",
    "apendice-b-referencias-rapidas.md",
    "apendice-c-templates.md",
    "apendice-d-matriz-de-decisao.md",
    "glossario.md",
    "indice-remissivo.md",
    "referencias.md",
]

def ler(arquivo: Path) -> str:
    """Lê o Markdown e remove comentários HTML (notas de revisão)."""
    texto = arquivo.read_text(encoding="utf-8")
    texto = re.sub(r"<!--.*?-->", "", texto, flags=re.S)
    # Links para arquivos do repositório não funcionam no PDF: mantém só o texto.
    texto = re.sub(r"\[([^\]]+)\]\((?!https?://|#)[^)]+\)", r"\1", texto)
    return texto


def separar_parte(texto: str):
    """Tira a linha '# PARTE N — ...' do início do arquivo, se houver."""
    m = re.search(r"^# (PARTE \d+ — .+)$", texto, flags=re.M)
    if not m:
        return None, texto
    return m.group(1), texto[: m.start()] + texto[m.end():]
