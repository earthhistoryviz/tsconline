#!/usr/bin/env python3
"""Build the static datapack-manual site from src/TSC_Datapack_AI_Manual.md.

The single Markdown manual stays the source of truth. This script splits it into the
URL layout the tsconline MCP `getDatapackManual` tool expects (mcp/src/mcp-helper.ts):

  /llms.txt                          overview / index / toc
  /schema/column-fields.json         schema
  /examples/all-column-formats.txt   examples / all-formats
  /guide/<topic>                     every other topic (served as text/markdown)

Run:  python3 build.py        (writes ./public, which Vercel serves as-is)
"""
import json
import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "public"
MANUAL = SRC / "TSC_Datapack_AI_Manual.md"

# ---------------------------------------------------------------- split manual
text = MANUAL.read_text(encoding="utf-8")
preamble, *_ = re.split(r"^## ", text, maxsplit=1, flags=re.M)

sections = {}  # key ("0", "1A", "6.1", ...) -> markdown text incl. its heading
for m in re.finditer(r"^(#{2,3}) (\d+[A-Z]?(?:\.\d+)?)\.? .*?(?=^#{2,3} \d|\Z)", text, flags=re.M | re.S):
    sections[m.group(2)] = m.group(0).strip()
# Section 6 intro (quick chooser) without its ### subsections
sections["6"] = sections["6"].split("\n### ")[0].strip()

notation = preamble.split("Notation used below:")[1].split("---")[0].strip()
NOTATION = "Notation used below:\n" + notation

# topic -> (title, [section keys], extra note)
GUIDES = {
    "rules":        ("The 13 rules that prevent most failures", ["0"], ""),
    "file":         ("File structure and the 3000-character limit", ["0", "1", "1A"], ""),
    "size":         ("Fitting inside 3000 characters", ["1A"], ""),
    "header":       ("Master header", ["2"], ""),
    "structure":    ("Column headers, group rows and row conventions", ["3", "4", "5"], ""),
    "columns":      ("Choosing a column type", ["6"], ""),
    "ages":         ("Ages, calibration and depth", ["7", "8"], ""),
    "block":        ("block columns", ["6.1"], ""),
    "blank":        ("blank columns", ["6.2"], ""),
    "event":        ("event columns", ["6.3"], ""),
    "range":        ("range columns and evolutionary trees", ["6.4", "6.5"], ""),
    "tree":         ("Evolutionary trees", ["6.5", "6.4"], ""),
    "chron":        ("chron columns", ["6.6"], ""),
    "sequence":     ("sequence and trend columns", ["6.7"], ""),
    "trend":        ("sequence and trend columns", ["6.7"], ""),
    "point":        ("point columns (curves), point-overlay, onlap", ["6.8"], ""),
    "point-overlay": ("point-overlay columns", ["6.8"], ""),
    "curve":        ("Curves: point, point-overlay, onlap", ["6.8"], ""),
    "onlap":        ("Onlap curves", ["6.8"], ""),
    "facies":       ("facies columns", ["6.9", "9"], ""),
    "freehand":     ("freehand columns", ["6.10"], ""),
    "freehand-overlay":  ("freehand-overlay columns", ["6.10"], ""),
    "freehand-underlay": ("freehand-underlay columns", ["6.10"], ""),
    "transect":     ("transect columns", ["6.11"], ""),
    "patternwidths": ("patternwidths", ["6.12"], ""),
    "patterns":     ("Lithology pattern names", ["9"], ""),
    "mappacks":     ("Map packs", ["10"], ""),
    "images":       ("Images and links in labels and popups", ["11"], ""),
    "code":         ("Writing a datapack with code", ["12"], ""),
    "upload":       ("Upload to tsconline", ["13"], ""),
    "troubleshooting": ("Troubleshooting", ["14"], ""),
    "provenance":   ("Provenance and known gaps", ["15"], ""),
    "wells":        ("Wells and outcrops", ["8"], ""),
    "crossplot":    ("Crossplot (depth to age)", ["8"],
                     "This manual covers only how to prepare a depth datapack for the Crossplot tool. "
                     "Do not invent depth-age ties; the Crossplot tool's own marker-point files are not covered."),
    "makers":       ("Makers", ["6.11", "11"],
                     "The 2019 manual's Section 3 (online Makers) is not reproduced here. What this manual "
                     "establishes: transects come from the Transect Maker (keep its JSON export), and Makers "
                     "deliver a datapack plus images as a zip."),
    "charts":       ("Charts", ["13"],
                     "Chart settings are not part of the datapack file format and are not covered by this manual. "
                     "A datapack can only preset the display window with SetTop/SetBase/SetScale (see /guide/header). "
                     "The section below shows how to generate a chart after upload."),
    "exercises":    ("Exercises", ["15"],
                     "The 2019 manual's Section 2 exercises are not reproduced here. Use the worked files in "
                     "/examples/ instead."),
}

FOOTER = ("\n\n---\nIndex: /llms.txt  |  Full manual: /manual.md  |  Validator: /validate_datapack.py  |  "
          "Examples: /examples/all-column-formats.txt\n")

# ---------------------------------------------------------------- write site
if OUT.exists():
    shutil.rmtree(OUT)
(OUT / "guide").mkdir(parents=True)
(OUT / "schema").mkdir()

for slug, (title, keys, note) in GUIDES.items():
    missing = [k for k in keys if k not in sections]
    assert not missing, f"{slug}: manual has no section {missing}"
    body = "\n\n".join(sections[k] for k in keys)
    page = f"# {title}\n\n"
    if note:
        page += f"> {note}\n\n"
    page += NOTATION + "\n\n" + body + FOOTER
    (OUT / "guide" / slug).write_text(page, encoding="utf-8")

# examples and tools
shutil.copytree(SRC / "examples", OUT / "examples")
shutil.copy(SRC / "examples" / "00_all_types_demo.txt", OUT / "examples" / "all-column-formats.txt")
shutil.copy(MANUAL, OUT / "manual.md")
for f in ("validate_datapack.py", "make_examples.py"):
    shutil.copy(SRC / f, OUT / f)
with zipfile.ZipFile(OUT / "tsc-ai-manual.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write(MANUAL, "tsc-ai-manual/TSC_Datapack_AI_Manual.md")
    for f in ("validate_datapack.py", "make_examples.py"):
        z.write(SRC / f, f"tsc-ai-manual/{f}")
    for p in sorted((SRC / "examples").iterdir()):
        z.write(p, f"tsc-ai-manual/examples/{p.name}")
    for p in sorted((SRC / "tests").iterdir()):
        z.write(p, f"tsc-ai-manual/tests/{p.name}")

# schema
shutil.copy(SRC / "column-fields.json", OUT / "schema" / "column-fields.json")
json.loads((OUT / "schema" / "column-fields.json").read_text())  # must parse

# llms.txt (overview)
examples = sorted(p.name for p in (SRC / "examples").glob("*.txt"))
lines = [
    "# TimeScale Creator Datapack Manual (AI Edition)",
    "",
    "> How an AI agent writes a valid TimeScale Creator (TSC) datapack and uploads it to tsconline. "
    "Derived from the TS-Creator Manual (July 2019, Sections 1-4) and checked against its sample files. "
    "A datapack is a UTF-8, TAB-delimited text file of at most 3000 characters.",
    "",
    sections["0"],
    "",
    "## Guide pages (fetch with topic=<name>, or GET /guide/<name>)",
    "",
]
for slug, (title, _, _) in GUIDES.items():
    lines.append(f"- [{title}](/guide/{slug})")
lines += [
    "",
    "## Files",
    "",
    "- [column-fields.json](/schema/column-fields.json): machine-readable cell layout for every column type",
    "- [all-column-formats.txt](/examples/all-column-formats.txt): one valid datapack using every common type",
]
lines += [f"- [{n}](/examples/{n})" for n in examples]
lines += [
    "- [manual.md](/manual.md): the complete manual in one file",
    "- [validate_datapack.py](/validate_datapack.py): run `python3 validate_datapack.py file.txt`; fix every ERROR",
    "- [tsc-ai-manual.zip](/tsc-ai-manual.zip): manual, validator and examples",
    "",
]
(OUT / "llms.txt").write_text("\n".join(lines), encoding="utf-8")

shutil.copy(SRC / "index.html", OUT / "index.html")
print(f"Built {len(GUIDES)} guide pages, {len(examples)} examples into {OUT}")
