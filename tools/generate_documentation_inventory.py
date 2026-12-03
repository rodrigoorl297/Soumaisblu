"""Generate a source-only project inventory without reading private configuration or data.

Uses tracked blobs from a selected Git reference. No database, HTTP call, environment
secret, upload, or runtime configuration is read. Output is deterministic.
"""
from pathlib import Path
import argparse
import re
import subprocess
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default="HEAD")
    args = parser.parse_args()
    sha = git("rev-parse", args.ref).decode().strip()
    paths = git("ls-tree", "-r", "--name-only", sha).decode().splitlines()
    source = {}
    for path in paths:
        if path.endswith((".php", ".sql", ".js")) and path.startswith(("api/", "js/", "mysql/", "database/", "supabase/")):
            source[path] = git("show", f"{sha}:{path}").decode("utf-8", errors="replace")

    def link(path):
        return f"[{path}](../../{path})"

    def constant(name):
        text = source["api/lib/PostgRestCompat.php"]
        match = re.search(r"private const " + name + r"\s*=\s*\[(.*?)\n    \];", text, re.S)
        return match.group(1) if match else ""

    tables = re.findall(r"'([a-z][a-z0-9_]*)'", re.sub(r"//[^\n]*", "", constant("ALLOWED")))
    caps = dict(re.findall(r"'([a-z][a-z0-9_]*)'\s*=>\s*(\d+)", constant("TABLE_CAPS")))
    ddl = defaultdict(set)
    configurations = defaultdict(set)
    for path, text in source.items():
        if not path.endswith((".php", ".sql")):
            continue
        for table in re.findall(r"\b(?:CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?|ALTER\s+TABLE\s+)(?:public\.)?[`\"]?([a-z][a-z0-9_]*)", text, re.I):
            ddl[table].add(path)
        for name in re.findall(r"config\.[a-z0-9_.-]+\.local\.php", text, re.I):
            configurations[name].add(path)

    out = ["# Inventário do código", "", "[Voltar ao índice](../PROJETO.md)", "",
           f"Gerado de `{sha}` por `python tools/generate_documentation_inventory.py --ref {sha}`.", "",
           "Leitura estática de arquivos rastreados. Não é inventário do servidor nem esquema físico do banco. "
           "Ações, permissões e ativação precisam da análise específica de cada módulo. Nenhum segredo ou dado real é incluído.", "",
           "## Quantidades na referência", "", "| Tipo | Arquivos |", "|---|---:|"]
    for ext in [".php", ".js", ".html", ".css", ".sql"]:
        out.append(f"| `{ext}` | {sum(p.endswith(ext) for p in paths)} |")
    out += ["", "## Páginas HTML", "", "HTMLs duplicados da raiz e de pages/ são entradas distintas; conferir referências de assets.", ""]
    out += [f"- {link(p)}" for p in paths if p.endswith(".html") and "/" not in p]
    out += [f"- {link(p)}" for p in paths if p.endswith(".html") and p.startswith("pages/")]
    out += ["", "## Entradas PHP de api/", "", "A classificação administrativa é conservadora por nome; não certifica que os demais endpoints sejam inofensivos.", "",
            "| Arquivo | Classificação |", "|---|---|"]
    for path in paths:
        if not path.startswith("api/") or path.count("/") != 1 or not path.endswith(".php"):
            continue
        name = Path(path).name
        if re.match(r"(?:migrate-|repair-|purge-|reset-|clear-|restore-|recover-|scan-|remote-deploy|chunk-deploy|server-inventory|debug-|upload_test)", name):
            kind = "Administrativo/diagnóstico histórico; não executar no fluxo comum"
        elif name == "bootstrap.php":
            kind = "Biblioteca de bootstrap; não é contrato de integração"
        elif name in ["rest-v1.php", "rest-ping.php"]:
            kind = "Entrada/diagnóstico REST; conferir contrato"
        else:
            kind = "Serviço de módulo ou integração; conferir método, autenticação e efeitos"
        out.append(f"| {link(path)} | {kind} |")
    out += ["", "## Tabelas permitidas no REST", "", f"{len(tables)} nomes no allowlist de `PostgRestCompat`. "
            "Teto não é o limite padrão: em geral são 200 linhas; leads e atribuições semanais têm exceções. "
            "Financeiro pode ter bloqueios adicionais na entrada REST.", "", "| Tabela | Teto de leitura |", "|---|---:|"]
    for table in sorted(set(tables)):
        out.append(f"| `{table}` | {caps.get(table, '50000')} |")
    out += ["", "## Referências estáticas de CREATE/ALTER TABLE", "",
            "Extração de nomes literais em PHP/SQL. Pode incluir caminhos legados ou fallback e omitir nomes construídos dinamicamente. "
            "Existir uma referência não garante migração aplicada, tabela ativa ou cobertura de todas as colunas.", "",
            "| Tabela mencionada | Fontes |", "|---|---|"]
    for table, sources in sorted(ddl.items()):
        out.append(f"| `{table}` | " + ", ".join(link(p) for p in sorted(sources)) + " |")
    out += ["", "## Migrações SQL rastreadas", ""]
    out += [f"- {link(p)}" for p in paths if p.endswith(".sql")]
    out += ["", "## Configurações privadas referenciadas", "",
            "Somente nomes e locais de referência. Os valores não são lidos nem documentados. "
            "Nem todas as configurações são carregadas pelo bootstrap geral; algumas são específicas de integrações.", "",
            "| Nome | Referências no código |", "|---|---|"]
    for name, sources in sorted(configurations.items()):
        out.append(f"| `{name}` | " + ", ".join(link(p) for p in sorted(sources)) + " |")
    for prefix, title, suffix in [("js/", "Scripts JavaScript", ".js"), ("css/", "Folhas de estilo", ".css"),
                                  ("api/lib/", "Bibliotecas PHP", ".php"), ("tests/", "Testes rastreados", None)]:
        out += ["", f"## {title}", ""]
        out += [f"- {link(p)}" for p in paths if p.startswith(prefix) and (suffix is None or p.endswith(suffix))]
    out += ["", "## Manutenção do inventário", "",
            "Regenerar após mudanças de rotas, módulos, esquema ou configuração. Revisar o diff; "
            "não executar os endpoints listados para gerar esta página. O script usa apenas Git e arquivos de código.", ""]
    target = ROOT / "docs/projeto/INVENTARIO.md"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("\n".join(out), encoding="utf-8", newline="\n")
    print(f"Inventário: {len(tables)} tabelas REST, {len(ddl)} nomes em DDL, referência {sha[:12]}")


if __name__ == "__main__":
    main()
