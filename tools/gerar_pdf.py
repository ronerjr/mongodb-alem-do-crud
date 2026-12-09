#!/usr/bin/env python3
"""Gera o PDF do livro a partir dos Markdown de capitulos/ e complementos/.

Uso (na raiz do repositório):
    python3 tools/gerar_pdf.py

Saída: docs/MongoDB_Alem_do_CRUD.pdf

Requisitos: Python 3 com o pacote `markdown`, e o Google Chrome/Chromium
(usado em modo headless para imprimir o HTML em PDF).
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import markdown

RAIZ = Path(__file__).resolve().parents[1]
CAPITULOS = RAIZ / "capitulos"
COMPLEMENTOS = RAIZ / "complementos"
SAIDA_PDF = RAIZ / "docs" / "MongoDB_Alem_do_CRUD.pdf"

# Ordem dos complementos no livro. "Antes de começar" fica depois do sumário;
# o restante vem ao final, na ordem listada.
ANTES = ["mapa-de-leitura.md"]
FINAIS = [
    "checklist-final.md",
    "apendice-a-certificacoes-e-trilhas.md",
    "apendice-b-referencias-rapidas.md",
    "apendice-c-templates.md",
    "glossario.md",
    "indice-remissivo.md",
    "referencias.md",
]

CSS = """
@page {
  size: A4;
  margin: 2.4cm 2.1cm 2.2cm 2.1cm;
  @bottom-left {
    content: "MongoDB Além do CRUD";
    font: 8pt "Noto Sans", sans-serif; color: #6b7a76;
  }
  @bottom-right {
    content: counter(page);
    font: 8pt "Noto Sans", sans-serif; color: #6b7a76;
  }
}
@page :first {
  margin: 0;
  @bottom-left { content: none; }
  @bottom-right { content: none; }
}

:root {
  --verde: #00684a;
  --verde-claro: #13aa52;
  --tinta: #1d2421;
  --suave: #5b6963;
  --fundo-codigo: #f3f6f4;
  --linha: #d7dfdb;
}

html, body {
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

body {
  font-family: "Noto Serif", "DejaVu Serif", Georgia, serif;
  font-size: 10.5pt;
  line-height: 1.58;
  color: var(--tinta);
  hyphens: auto;
  text-align: justify;
  margin: 0;
}

p { margin: 0.55em 0; orphans: 3; widows: 3; }

h1, h2, h3, h4 {
  font-family: "Noto Sans", "DejaVu Sans", Arial, sans-serif;
  color: var(--verde);
  text-align: left;
  hyphens: none;
  break-after: avoid;
}

h3 { font-size: 12pt; margin: 1.4em 0 0.4em; color: var(--tinta); }
h4 { font-size: 10.5pt; margin: 1.1em 0 0.3em; color: var(--suave); }

a { color: var(--verde); text-decoration: none; }

/* ---------- capa ---------- */
.capa {
  height: 297mm;
  width: 210mm;
  box-sizing: border-box;
  padding: 0 2.4cm 2.2cm 2.4cm;
  background: #001e2b;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  page-break-after: always;
  text-align: left;
  position: relative;
  overflow: hidden;
}
.capa::before {
  content: "";
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: 1.2cm;
  background: var(--verde-claro);
}
.capa .topo {
  margin-top: 4.2cm;
  font-family: "Noto Sans", sans-serif;
  font-size: 10pt;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--verde-claro);
}
.capa h1 {
  font-family: "Noto Sans", sans-serif;
  color: #ffffff;
  font-size: 40pt;
  line-height: 1.08;
  margin: 0.35em 0 0.2em;
  font-weight: 700;
  text-align: left;
}
.capa .subtitulo {
  font-family: "Noto Serif", serif;
  font-style: italic;
  font-size: 14pt;
  line-height: 1.4;
  color: #c9e7d8;
  max-width: 14cm;
}
.capa .rodape {
  font-family: "Noto Sans", sans-serif;
  font-size: 9.5pt;
  color: #9fb8ae;
  line-height: 1.7;
}
.capa .rodape strong { color: #ffffff; font-weight: 600; }

/* ---------- sumário ---------- */
.sumario { page-break-before: always; }
.sumario h1 { font-size: 22pt; margin-top: 0; }
.sumario h2 {
  font-size: 11pt;
  margin: 1.5em 0 0.3em;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--verde-claro);
}
.sumario ol { list-style: none; padding: 0; margin: 0; counter-reset: cap; }
.sumario li {
  display: flex;
  gap: 0.6em;
  padding: 0.22em 0;
  border-bottom: 1px dotted var(--linha);
  font-size: 10pt;
}
.sumario li .n {
  font-family: "Noto Sans", sans-serif;
  color: var(--verde);
  font-weight: 600;
  min-width: 2.2em;
}
.sumario li a { color: var(--tinta); }

/* ---------- aberturas de parte ---------- */
.parte-abertura {
  page-break-before: always;
  page-break-after: always;
  height: 230mm;
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: left;
  border-left: 0.5cm solid var(--verde);
  padding-left: 1cm;
}
.parte-abertura .kicker {
  font-family: "Noto Sans", sans-serif;
  font-size: 10pt;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--verde-claro);
  margin: 0 0 0.6em;
}
.parte-abertura h1 {
  font-size: 26pt;
  line-height: 1.2;
  margin: 0;
  color: var(--tinta);
}

/* ---------- capítulos e complementos ---------- */
.capitulo, .complemento { page-break-before: always; }
.capitulo .cap-num {
  font-family: "Noto Sans", sans-serif;
  font-size: 9.5pt;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--verde-claro);
  margin-bottom: 0.1em;
}
.capitulo h2 {
  font-size: 19pt;
  line-height: 1.22;
  margin: 0 0 0.7em;
  padding-bottom: 0.45em;
  border-bottom: 2px solid var(--verde-claro);
}
.complemento h1 {
  font-size: 21pt;
  line-height: 1.22;
  margin: 0 0 0.7em;
  padding-bottom: 0.45em;
  border-bottom: 2px solid var(--verde-claro);
}
.complemento h2 {
  font-size: 13pt;
  margin: 1.5em 0 0.4em;
  color: var(--verde);
}

/* epígrafe: primeira citação do capítulo */
blockquote.epigrafe {
  font-family: "Noto Serif", serif;
  font-style: italic;
  font-size: 11.5pt;
  line-height: 1.5;
  color: var(--verde);
  border: none;
  border-left: 3px solid var(--verde-claro);
  padding: 0.1em 0 0.1em 0.9em;
  margin: 0 0 1.2em;
  text-align: left;
}
blockquote.epigrafe p { margin: 0; }

/* callouts */
blockquote {
  margin: 1em 0;
  padding: 0.5em 0.9em;
  background: #f1f7f4;
  border-left: 3px solid var(--verde-claro);
  border-radius: 0 4px 4px 0;
  color: var(--tinta);
  font-size: 9.8pt;
  break-inside: avoid;
}
blockquote p { margin: 0.25em 0; }
blockquote.lab {
  background: #eef4fb;
  border-left-color: #2f6fb5;
}
blockquote.caso {
  background: #fff8ea;
  border-left-color: #d89a1e;
}

/* "Para salvar": a frase final do capítulo, em destaque */
.salvar {
  margin: 1.6em 0 0.4em;
  padding: 0.9em 1.1em 0.7em;
  background: var(--verde);
  color: #ffffff;
  border-radius: 4px;
  break-inside: avoid;
}
.salvar h3 {
  color: #bfe9d4;
  font-size: 9.5pt;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  margin: 0 0 0.4em;
}
.salvar p { margin: 0; color: #ffffff; font-size: 11pt; line-height: 1.45; text-align: left; }
.salvar p strong { font-weight: 600; }

/* código */
pre, code {
  font-family: "Noto Sans Mono", "DejaVu Sans Mono", monospace;
}
code { font-size: 8.6pt; background: #eef2f0; padding: 0.05em 0.3em; border-radius: 3px; }
pre {
  background: var(--fundo-codigo);
  border-left: 3px solid var(--verde);
  padding: 0.7em 0.9em;
  font-size: 8.2pt;
  line-height: 1.45;
  white-space: pre-wrap;
  word-wrap: break-word;
  border-radius: 0 4px 4px 0;
  break-inside: avoid;
  text-align: left;
  hyphens: none;
}
pre code { background: none; padding: 0; font-size: inherit; }

/* tabelas */
table {
  border-collapse: collapse;
  width: 100%;
  font-family: "Noto Sans", sans-serif;
  font-size: 8.6pt;
  margin: 1em 0;
  line-height: 1.4;
  text-align: left;
  hyphens: none;
}
th, td { padding: 0.42em 0.55em; vertical-align: top; border-bottom: 1px solid var(--linha); }
th {
  background: var(--verde);
  color: #ffffff;
  font-weight: 600;
  text-align: left;
}
tr:nth-child(even) td { background: #f7faf8; }
tr { break-inside: avoid; }

ul, ol { padding-left: 1.3em; margin: 0.5em 0; }
li { margin: 0.18em 0; }
li::marker { color: var(--verde-claro); }

hr { border: none; border-top: 1px solid var(--linha); margin: 1.6em 0; }

/* links viram texto no PDF, sem cor de navegação */
.complemento a, .capitulo a { color: inherit; }
"""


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


def para_html(texto: str) -> str:
    return markdown.markdown(texto, extensions=["tables", "fenced_code", "sane_lists"])


def decorar(html: str) -> str:
    """Aplica classes de layout ao HTML gerado pelo Markdown."""
    # Número do capítulo vira rótulo acima do título.
    html = re.sub(
        r"<h2>Capítulo (\d+) — (.*?)</h2>",
        r'<div class="cap-num">Capítulo \1</div>\n<h2>\2</h2>',
        html,
        count=1,
    )
    # Primeira citação do capítulo vira epígrafe; as demais, callouts.
    html = re.sub(r"<blockquote>", '<blockquote class="epigrafe">', html, count=1)
    # Quando o Markdown junta duas citações seguidas, separa cada uma em seu callout.
    html = re.sub(
        r"</p>\s*<p>(🧪|<strong>Caso contínuo)",
        lambda m: '</p>\n</blockquote>\n<blockquote class="%s">\n<p>%s'
        % ("lab" if m.group(1) == "🧪" else "caso", m.group(1)),
        html,
    )
    html = html.replace('<blockquote>\n<p>🧪', '<blockquote class="lab">\n<p>🧪')
    html = html.replace('<blockquote>\n<p><strong>Caso contínuo', '<blockquote class="caso">\n<p><strong>Caso contínuo')
    # Bloco "Para salvar": título e frase final em um quadro destacado.
    html = re.sub(
        r"(<h3>Para salvar</h3>\s*<p>.*?</p>)",
        r'<div class="salvar">\1</div>',
        html,
        flags=re.S,
    )
    return html


def secao(classe: str, html: str, ident: str = "") -> str:
    attr = f' id="{ident}"' if ident else ""
    return f'<section class="{classe}"{attr}>\n{html}\n</section>\n'


def slug(nome: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", nome.lower()).strip("-")


def montar() -> str:
    capitulos = sorted(CAPITULOS.glob("*.md"))
    corpo = []
    sumario_partes = []  # (parte, [(num, titulo, ident)])
    atual = None

    for arq in capitulos:
        texto = ler(arq)
        parte, texto = separar_parte(texto)
        if parte:
            corpo.append(
                f'<section class="parte-abertura" id="{slug(parte)}">'
                f'<p class="kicker">{parte.split(" — ")[0].title()}</p>'
                f"<h1>{parte.split(' — ', 1)[1]}</h1></section>\n"
            )
            atual = (parte, [])
            sumario_partes.append(atual)
        m = re.search(r"^## Capítulo (\d+) — (.+)$", texto, flags=re.M)
        num, titulo = m.group(1), m.group(2)
        ident = f"cap-{int(num):02d}"
        titulo = re.sub(r"[`*]", "", titulo)  # o sumário é texto puro
        atual[1].append((num, titulo, ident))
        corpo.append(secao("capitulo", decorar(para_html(texto)), ident))

    def complementos(nomes):
        saida = []
        for nome in nomes:
            texto = ler(COMPLEMENTOS / nome)
            ident = slug(nome.removesuffix(".md"))
            saida.append((ident, secao("complemento", decorar(para_html(texto)), ident)))
        return saida

    antes = complementos(ANTES)
    finais = complementos(FINAIS)

    # Sumário: antes, partes com capítulos, depois os complementos finais.
    sumario = ['<section class="sumario"><h1>Sumário</h1>']
    for ident, _ in antes:
        sumario.append(f'<ol><li><span class="n">—</span><a href="#{ident}">Antes de começar</a></li></ol>')
    for parte, caps in sumario_partes:
        sumario.append(f"<h2>{parte}</h2><ol>")
        for num, titulo, ident in caps:
            sumario.append(f'<li><span class="n">{int(num):02d}</span><a href="#{ident}">{titulo}</a></li>')
        sumario.append("</ol>")
    sumario.append("<h2>Complementos</h2><ol>")
    for ident, _ in finais:
        sumario.append(f'<li><span class="n">·</span><a href="#{ident}">{nome_complemento(ident)}</a></li>')
    sumario.append("</ol></section>")

    capa = (
        '<section class="capa">'
        '<div class="topo">Guia de decisão de arquitetura</div>'
        "<div><h1>MongoDB<br>Além do CRUD</h1>"
        '<p class="subtitulo">Trade-offs para quem usa MongoDB em produção: '
        "modelagem, consistência, escala, operação e custo.</p></div>"
        '<div class="rodape"><strong>Roner Damaso Junior</strong><br>'
        "Versão de referência: MongoDB 9.0.8 (LTS)<br>"
        "Laboratórios Docker incluídos · Licença CC BY-NC-SA 4.0</div>"
        "</section>"
    )

    partes_html = "".join(
        [capa]
        + [sumario_html for sumario_html in sumario]
        + [html for _, html in antes]
        + corpo
        + [html for _, html in finais]
    )
    return (
        "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
        "<title>MongoDB Além do CRUD</title>"
        f"<style>{CSS}</style></head><body>{partes_html}</body></html>"
    )


def nome_complemento(ident: str) -> str:
    """Usa o primeiro título H1 do complemento como nome no sumário."""
    arq = COMPLEMENTOS / (ident + ".md")
    if not arq.exists():
        arq = next(p for p in COMPLEMENTOS.glob("*.md") if slug(p.stem) == ident)
    m = re.search(r"^# (.+)$", arq.read_text(encoding="utf-8"), flags=re.M)
    return m.group(1) if m else ident


def localizar_chrome() -> str:
    for nome in ("google-chrome", "chromium", "chromium-browser", "google-chrome-stable"):
        caminho = shutil.which(nome)
        if caminho:
            return caminho
    sys.exit("Chrome/Chromium não encontrado no PATH.")


def main() -> None:
    html_path = Path(tempfile.mkdtemp(prefix="mongodb-livro-")) / "livro.html"
    html_path.write_text(montar(), encoding="utf-8")
    SAIDA_PDF.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        localizar_chrome(),
        "--headless",
        "--disable-gpu",
        "--no-pdf-header-footer",
        f"--print-to-pdf={SAIDA_PDF}",
        html_path.as_uri(),
    ]
    subprocess.run(cmd, check=True, timeout=240)
    print(f"PDF gerado: {SAIDA_PDF}")


if __name__ == "__main__":
    main()
