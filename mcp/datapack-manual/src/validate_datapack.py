#!/usr/bin/env python3
"""Validate a TimeScale Creator (TSCreator / tsconline) datapack text file.

Usage:  python3 validate_datapack.py FILE [FILE ...] [--json] [--strict]

Exit code 0 = no errors (warnings allowed), 1 = at least one error.
Checks are derived from the TSC manual (July 2019) and its sample datapacks.
ERROR   = the structure is wrong; TSC will very likely reject or misdraw it.
WARNING = suspicious or unusual, but the official sample files contain some.
"""
import json
import os
import re
import sys

TYPES = {"block", "event", "range", "point", "point-overlay", "sequence", "trend",
         "chron", "facies", "freehand", "freehand-overlay", "freehand-underlay",
         "transect", "blank", "patternwidths"}
ABUNDANCE = {"", "top", "missing", "conjectured", "rare", "common", "frequent",
             "abundant", "flood", "sample", "branch"}
LINE_STYLE = {"", "solid", "dashed", "dotted"}
FACIES_LINE = LINE_STYLE | {"wavy"}
EVENT_KINDS = {"FAD", "LAD", "EVENT"}
POLARITY = {"N", "R", "U", "No Data", "TOP"}
SEVERITY = {"major", "medium", "minor"}
POINT_STYLES = {"nopoints", "rect", "circle", "cross", "points"}
MASTER_KEYS = {"format version", "date", "age units", "outcrop", "settop", "setbase",
               "setscale", "chart title", "default chronostrat", "interval column",
               "datapack title", "description"}
AGE_UNITS = {"ma", "ka", "m", "meters", "meter", "ft", "feet"}
RGB = re.compile(r"^\s*\d{1,3}/\d{1,3}/\d{1,3}\s*$")

BUILTIN_PATTERNS = """Glacial till|Conglomerate|Coarse clastics|Coarse-grained sandstone|Sandstone|
Fine-grained sandstone|Clayey sandstone|Siltstone|Claystone|Sandy claystone|Continental marl|
Continental to marine fine-grained clastics|Mixed marine|Sandy limestone|Clayey limestone|
Shallow-marine marl|Pelagic marl|Limestone|Oolitic limestone|Reef limestone|Siliceous limestone|
Chalk|Siliceous chalk|Chert|Shallow-marine carbonate|Pelagic biogenic|Dolomite|Dolomitic limestone|
Soil|Coal|Halite|Gypsum-Anhydrite|Evaporite|Gypsiferous claystone|Lacustrine|Brackish|Saline|
Basement|Granitic|Gneiss|Metavolcanics|Volcanics|Volcanic ash|Lava|Banded Iron|No Data|Unknown|Gap|
Primary|TOP""".replace("\n", "").split("|")


def norm_pat(s):
    return re.sub(r"[\s_]+", " ", s.strip().lower())


KNOWN_PATTERNS = {norm_pat(p) for p in BUILTIN_PATTERNS}
CUSTOM_PREFIXES = ("cs_", "nor ", "nw ", "nf_", "aus ", "nz_", "nz ", "two_tone")


def is_num(s):
    try:
        float(s.strip())
        return True
    except ValueError:
        return False


def decode(raw):
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16"), "utf-16"
    if raw[:3] == b"\xef\xbb\xbf":
        return raw[3:].decode("utf-8"), "utf-8-bom"
    try:
        return raw.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        return raw.decode("latin-1"), "latin-1"


class Report:
    def __init__(self):
        self.items = []

    def add(self, level, line, msg):
        self.items.append({"level": level, "line": line, "message": msg})

    def err(self, line, msg):
        self.add("ERROR", line, msg)

    def warn(self, line, msg):
        self.add("WARNING", line, msg)

    def info(self, line, msg):
        self.add("INFO", line, msg)


def validate(path):
    rep = Report()
    raw = open(path, "rb").read()
    text, enc = decode(raw)
    if text.startswith("TSCreator Encrypted Datafile"):
        rep.info(1, "Encrypted/encoded TSC file: cannot be validated or edited as text.")
        return rep, {}
    if enc == "latin-1":
        rep.warn(0, "File is not valid UTF-8; non-ASCII characters may be garbled. Save as UTF-8.")
    n_chars = len(text)  # raw count: CRLF line endings count as two characters
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = text.split("\n")
    if n_chars > 3000:
        rep.err(0, f"File is {n_chars} characters; tsconline rejects datapacks over 3000. "
                   "Trim or split it (manual section 1A).")
    elif n_chars > 2800:
        rep.warn(0, f"File is {n_chars} characters, close to the 3000 limit. Aim for 2800 or less.")
    if any(ord(c) in (0x2018, 0x2019, 0x201C, 0x201D) for c in text):
        rep.warn(0, "Curly quotes found; use straight quotes, especially inside HTML tags.")

    # split into blocks of consecutive non-blank lines
    blocks, cur = [], []
    for i, ln in enumerate(lines, 1):
        if ln.strip().replace("\t", "") == "":
            if cur:
                blocks.append(cur)
                cur = []
        else:
            cur.append((i, ln.split("\t")))
    if cur:
        blocks.append(cur)

    titles, group_refs, stats = {}, [], {"columns": 0, "chars": n_chars}
    for blk in blocks:
        first_no, first = blk[0]
        c0 = first[0].strip()
        c1 = first[1].strip() if len(first) > 1 else ""
        # master header
        if c0.endswith(":") and c1 != ":":
            for no, cells in blk:
                key = cells[0].strip().rstrip(":").strip().lower()
                val = cells[1].strip() if len(cells) > 1 else ""
                if not cells[0].strip().endswith(":"):
                    rep.err(no, "Master header lines must end with a colon in column A.")
                    continue
                if key not in MASTER_KEYS:
                    rep.warn(no, f"Unknown master header key '{key}'.")
                if key == "age units" and val.lower() not in AGE_UNITS:
                    rep.warn(no, f"Unusual age units '{val}' (expected Ma, ka, m, meters, ft or feet).")
                if key in ("settop", "setbase", "setscale") and not is_num(val):
                    rep.err(no, f"{cells[0].strip()} needs a number, got '{val}'.")
                if key == "outcrop" and val.upper() not in ("ON", "OFF"):
                    rep.err(no, "outcrop: must be ON.")
            continue
        # group header
        if c1 == ":":
            subs = [c.strip() for c in first[2:] if c.strip()]
            real = [s for s in subs if not s.startswith("_")]
            if not real:
                rep.err(first_no, "Group header needs at least one sub-column name.")
            group_refs.append((first_no, c0, real))
            if len(blk) > 1:
                rep.err(first_no, "Group header must be separated from the next column by a blank row.")
            continue
        # column header
        ctype = c1.lower()
        if ctype not in TYPES:
            rep.err(first_no, f"Unrecognised column type '{c1}' in column B "
                              f"(valid: {', '.join(sorted(TYPES))}).")
            continue
        stats["columns"] += 1
        if c0 in titles and ctype != "patternwidths":
            rep.warn(first_no, f"Duplicate column title '{c0}' (first at line {titles[c0]}).")
        titles[c0] = first_no
        check_header(rep, first_no, first)
        rows = blk[1:]
        if ctype == "blank":
            if rows:
                rep.err(rows[0][0], "Blank columns take no data rows.")
        elif ctype in ("block", "facies", "chron"):
            check_interval(rep, ctype, rows)
        elif ctype == "range":
            check_range(rep, rows)
        elif ctype == "event":
            check_event(rep, rows)
        elif ctype in ("sequence", "trend"):
            check_sequence(rep, rows)
        elif ctype in ("point", "point-overlay"):
            check_point(rep, ctype, rows)
        elif ctype.startswith("freehand"):
            check_freehand(rep, rows, os.path.dirname(os.path.abspath(path)))
        elif ctype == "patternwidths":
            for no, cells in rows:
                if cells[0].strip() or len(cells) < 3 or not is_num(cells[2]):
                    rep.err(no, "patternwidths row = blank, pattern name, width percent.")
        elif ctype == "transect":
            if len(rows) < 2:
                rep.warn(first_no, "Transect has too few rows; generate it with the online Transect Maker.")
        check_html(rep, blk, os.path.dirname(os.path.abspath(path)))

    for no, gtitle, subs in group_refs:
        for s in subs:
            if s not in titles:
                rep.warn(no, f"Group '{gtitle}' lists '{s}', but no column with that exact title "
                             "exists in this file (OK only if it is in another loaded datapack).")
    if not titles:
        rep.err(0, "No columns found.")
    return rep, stats


def check_header(rep, no, cells):
    g = lambda i: cells[i].strip() if len(cells) > i else ""
    if g(2) and not is_num(g(2)):
        rep.err(no, f"Header width (column C) must be a number, got '{g(2)}'.")
    if g(3) and not RGB.match(g(3)):
        if re.match(r"^\d+[\s,;.-]+\d+[\s,;.-]+\d+$", g(3)):
            rep.err(no, f"Header color (column D) must use slashes, like 255/255/0, got '{g(3)}'.")
        else:
            rep.warn(no, f"Header color (column D) is not R/G/B ('{g(3)}'). Only a few legacy "
                         "tokens such as 'UNESCO-Named' appear in official files; prefer R/G/B.")
    if g(4) and g(4).lower() != "notitle":
        rep.warn(no, f"Header column E is normally blank or 'notitle', got '{g(4)}'.")
    if g(5) and g(5).lower() not in ("on", "off"):
        rep.err(no, f"Header column F must be 'on' or 'off', got '{g(5)}'.")


def need_blank_a(rep, no, cells):
    if cells[0].strip():
        rep.err(no, f"Data rows must start with an empty column A, got '{cells[0].strip()}'.")
        return False
    return True


def check_interval(rep, ctype, rows):
    age_col = 3 if ctype in ("facies", "chron") else 2
    seen_top, prev, last_no = False, None, 0
    notes = {"top": False, "order": False}
    for no, cells in rows:
        if len(cells) > 1 and cells[1].strip() == "Primary" or (
                ctype == "chron" and len(cells) > 1 and cells[1].strip() == "Secondary"):
            if ctype == "block":
                rep.err(no, "Series rows ('Primary') are not used in block columns.")
            prev = None
            seen_top = False
            continue
        if not need_blank_a(rep, no, cells):
            continue
        label = cells[1].strip() if len(cells) > 1 else ""
        age = cells[age_col].strip() if len(cells) > age_col else ""
        if not label and ctype != "block":
            rep.err(no, "Missing label/pattern in column B.")
        if label == "TOP":
            seen_top = True
            prev = None
        elif not seen_top and prev is None and ctype != "chron":
            if not notes["top"]:
                rep.info(no, "Column has no TOP row. Recommended: start every interval column "
                             "with a TOP row (official data files sometimes omit it).")
                notes["top"] = True
            seen_top = True
        if label == "TOP" and not age:
            if prev is None and last_no == 0:
                rep.warn(no, "TOP row has no age.")
            continue
        if not is_num(age):
            rep.err(no, f"Age must be numeric in column {'ABCDEFG'[age_col]}, got '{age}'.")
            continue
        a = float(age)
        if prev is not None and a < prev and not notes["order"]:
            rep.info(no, f"Age {a} is younger than the row above ({prev}). Bases normally "
                         "increase downward (old official files are sometimes unsorted).")
            notes["order"] = True
        prev, last_no = a, no
        if ctype == "block":
            style = cells[3].strip().lower() if len(cells) > 3 else ""
            if style not in LINE_STYLE:
                rep.err(no, f"Line style (column D) must be dotted/dashed/solid, got '{style}'.")
            if len(cells) > 5 and cells[5].strip() and not RGB.match(cells[5]):
                rep.err(no, f"Interval color (column F) must be R/G/B, got '{cells[5].strip()}'.")
        elif ctype == "chron":
            if label not in POLARITY:
                rep.err(no, f"Chron polarity must be N, R, U, No Data or TOP, got '{label}'.")
        else:  # facies
            if (norm_pat(label) not in KNOWN_PATTERNS
                    and not norm_pat(label).startswith(CUSTOM_PREFIXES)):
                rep.warn(no, f"Pattern '{label}' is not in the built-in pattern list; it will "
                             "only render if it exists in a loaded pattern set.")
            style = cells[6].strip().lower() if len(cells) > 6 else ""
            if style not in FACIES_LINE:
                rep.err(no, f"Facies line style (column G) must be dotted/dashed/wavy/solid, got '{style}'.")


def check_range(rep, rows):
    names, children = set(), []
    for no, cells in rows:
        if not need_blank_a(rep, no, cells):
            continue
        g = lambda i: cells[i].strip() if len(cells) > i else ""
        if not g(1):
            rep.err(no, "Missing name in column B.")
        if not is_num(g(2)):
            rep.err(no, f"Age must be numeric in column C, got '{g(2)}'.")
        if g(3).lower() not in ABUNDANCE:
            rep.err(no, f"Unknown abundance/flag '{g(3)}' in column D.")
        names.add(g(1))
        if g(3).lower() == "branch":
            if not g(4):
                rep.err(no, "Branch row needs the child name in column E.")
            children.append((no, g(4)))
            if len(cells) > 7 and g(7).lower() not in LINE_STYLE:
                rep.err(no, f"Branch line style (column H) must be dashed/dotted, got '{g(7)}'.")
            if len(cells) > 9 and g(9) and not RGB.match(g(9)):
                rep.err(no, f"Branch color (column J) must be R/G/B, got '{g(9)}'.")
            if len(cells) > 10 and g(10) and not is_num(g(10)):
                rep.err(no, f"Branch priority (column K) must be 0-10, got '{g(10)}'.")
    for no, ch in children:
        if ch and ch not in names:
            rep.err(no, f"Branch child '{ch}' has no range rows of its own; the program ignores it.")


def check_event(rep, rows):
    kind = None
    for no, cells in rows:
        a = cells[0].strip()
        if a:
            if a not in EVENT_KINDS:
                rep.err(no, f"Event sub-header must be FAD, LAD or EVENT (uppercase), got '{a}'.")
            elif any(c.strip() for c in cells[1:]):
                rep.err(no, f"Sub-header '{a}' must be alone on its row.")
            kind = a
            continue
        if kind is None:
            rep.err(no, "Event data row before any FAD/LAD/EVENT sub-header row.")
            kind = "?"
        g = lambda i: cells[i].strip() if len(cells) > i else ""
        if not g(1):
            rep.err(no, "Missing event name in column B.")
        if not is_num(g(2)):
            rep.err(no, f"Age must be numeric in column C, got '{g(2)}'.")
        if g(3).lower() not in LINE_STYLE:
            rep.err(no, f"Line style (column D) must be dotted/dashed/solid, got '{g(3)}'.")
        if g(5) and not RGB.match(g(5)):
            rep.err(no, f"Font color (column F) must be R/G/B, got '{g(5)}'.")
        if g(6) and not is_num(g(6)):
            rep.err(no, f"Priority (column G) must be a number, got '{g(6)}'.")


def check_sequence(rep, rows):
    for no, cells in rows:
        if len(cells) > 1 and cells[1].strip() == "":
            pass
        if not need_blank_a(rep, no, cells):
            continue
        g = lambda i: cells[i].strip() if len(cells) > i else ""
        if g(2) not in ("SB", "MFS"):
            rep.err(no, f"Column C must be SB or MFS, got '{g(2)}'.")
        if not is_num(g(3)):
            rep.err(no, f"Age must be numeric in column D, got '{g(3)}'.")
        if g(4).lower() not in SEVERITY:
            rep.err(no, f"Severity (column E) must be Major, Medium or Minor, got '{g(4)}'.")


def check_point(rep, ctype, rows):
    for idx, (no, cells) in enumerate(rows):
        g = lambda i: cells[i].strip() if len(cells) > i else ""
        if idx == 0 and g(0):
            if g(0) not in POINT_STYLES:
                rep.err(no, f"Style row column A must be nopoints/rect/circle/cross, got '{g(0)}'.")
            for i in (3, 4):
                if g(i) and not is_num(g(i)):
                    rep.err(no, f"Range low/high (columns D/E) must be numbers, got '{g(i)}'.")
            continue
        if g(0):
            rep.err(no, "Curve data rows must start with an empty column A.")
            continue
        if not (is_num(g(1)) and is_num(g(2))):
            rep.err(no, f"Curve data row needs numeric age (B) and value (C), got '{g(1)}', '{g(2)}'.")


def check_freehand(rep, rows, base):
    in_poly = False
    for no, cells in rows:
        g = lambda i: cells[i].strip() if len(cells) > i else ""
        if g(0) == "POLYGON":
            in_poly = True  # POLYGON<TAB>closed|open<TAB><TAB>pattern, then x<TAB>age rows
            continue
        if in_poly and not g(0) and is_num(g(1)) and is_num(g(2)):
            continue
        in_poly = False
        if g(0) != "image":
            rep.err(no, "Freehand rows must start with the word 'image' in column A.")
        if not (is_num(g(2)) and is_num(g(3))):
            rep.err(no, "Freehand rows need top age (C) and base age (D).")
        if g(1) and "/" not in g(1) and not os.path.exists(os.path.join(base, g(1))):
            rep.warn(no, f"Image '{g(1)}' not found next to the datapack (fine if it is built into TSC).")


def check_html(rep, blk, base):
    for no, cells in blk:
        for c in cells:
            if "<" not in c:
                continue
            if c.count("<") != c.count(">"):
                rep.err(no, "Unbalanced < > in an HTML snippet.")
            for m in re.finditer(r'<img[^>]*src="([^"]+)"', c):
                src = m.group(1)
                if src != "none" and "/" not in src and not os.path.exists(os.path.join(base, src)) \
                        and not os.path.exists(os.path.join(base, src + ".png")):
                    rep.warn(no, f"Image '{src}' not found beside the datapack; it must be uploaded with it.")


def main(argv):
    as_json = "--json" in argv
    strict = "--strict" in argv
    paths = [a for a in argv if not a.startswith("--")]
    if not paths:
        print(__doc__)
        return 2
    bad, out = False, {}
    for p in paths:
        rep, stats = validate(p)
        errs = [i for i in rep.items if i["level"] == "ERROR"]
        warns = [i for i in rep.items if i["level"] == "WARNING"]
        if errs or (strict and warns):
            bad = True
        out[p] = {"errors": len(errs), "warnings": len(warns), "columns": stats.get("columns", 0), "chars": stats.get("chars", 0),
                  "items": rep.items}
        if not as_json:
            print(f"== {p}: {len(errs)} error(s), {len(warns)} warning(s), "
                  f"{stats.get('columns', 0)} column(s), {stats.get('chars', 0)} characters")
            for it in rep.items:
                print(f"  {it['level']:<7} line {it['line']}: {it['message']}")
    if as_json:
        print(json.dumps(out, indent=2))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
