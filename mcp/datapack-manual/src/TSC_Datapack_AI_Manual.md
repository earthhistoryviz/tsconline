# TimeScale Creator Datapack Specification (AI Edition)

Purpose: let an AI agent write a valid TimeScale Creator (TSC) datapack and upload it to tsconline
(https://tsconline.timescalecreator.org; dev/test site: https://dev.timescalecreator.org).
Derived from the TS-Creator Manual, July 2019 (Sections 1-4) and verified against its sample files.
Every example in `examples/` is under 3000 characters and passes `validate_datapack.py` with zero errors and zero warnings; the
validator also reports zero errors on all official sample datapacks in the 2019 manual.

Notation used below:
- `→` means one TAB character. Write real TAB characters in the file, never spaces.
- `A B C D ...` are tab-separated cell positions in a row (A = first cell).
- `[x]` is optional. `<...>` is a value you supply. `|` separates allowed alternatives.
- Confidence tags: **[manual]** stated in the manual; **[sample]** seen in official sample files but not
  explained in the manual; **[unverified]** not confirmed by any source I had.

---

## 0. The 13 rules that prevent most failures

0. **The whole file must be 3000 characters or fewer.** This limit applies on tsconline (confirmed by the site owners). Count every character: letters, tabs, line breaks. Aim for 2700 or less so a line-ending difference cannot push it over. See section 1A for how to fit.
1. A datapack is a plain-text, TAB-delimited file. Build rows as lists and join with `"\t"`.
2. Encoding: UTF-8, LF or CRLF line endings, straight quotes only (no curly quotes).
3. A file is a sequence of **column blocks**. Each block = 1 header row + data rows.
4. **One or more completely empty rows end a block.** Never put an empty row inside a block.
5. Header row cells: `A=title, B=type, C=width, D=color, E=notitle, F=on|off, G=popup`.
6. Every data row starts with an **empty cell A** (except event sub-headers, series rows, `image`/`POLYGON` rows, curve style rows).
7. Ages are numbers in the file's age unit (default **Ma**, older = bigger). Use a dot as decimal separator, no thousands separators.
8. Interval-type columns (block, facies, chron) store only the **base** age of each interval. The top of an interval is the base of the row above. Start with a `TOP` row.
9. Colors are `R/G/B` with slashes: `255/255/0`. Never commas.
10. Type words, `TOP`, `SB`/`MFS`, `FAD`/`LAD`/`EVENT`, `Primary`, `on`/`off` are case-sensitive as written here.
11. Column titles must be unique in the file. Group rows must reference titles exactly.
12. Run `python3 validate_datapack.py yourfile.txt` before uploading. Fix every ERROR (a file over 3000 characters is an ERROR).

---

## 1. File structure

```
[master header lines]          <- optional, see section 2
<empty row>
[group rows]                   <- optional, see section 4
<empty row>
column block 1 (header + data rows)
<empty row>
column block 2
<empty row>
...
```

- **Size limit: 3000 characters per uploaded datapack file.** **[manual + confirmed by site owners for tsconline]**
  A file over the limit is rejected, so check the size before you upload, not after.
- Datapacks may be encrypted (`.dpk`, `.mdpk`; first line `TSCreator Encrypted Datafile`). These cannot be
  authored or edited as text. Only write plain `.txt` datapacks.

## 1A. Fitting inside 3000 characters

Measure with `len(text)` (characters, not bytes), or run the validator, which prints the count. Write the file
with LF line endings (`\n`); CRLF adds one character per line.

Typical cost: a header row about 40-60 characters; a block/range data row 15-30; an event row 20-35;
a facies row 30-60; a curve point 8-12. So 3000 characters is roughly 80-120 simple rows in total.

How to save characters without breaking the format (most effective first):
1. **Do fewer, simpler columns.** One or two columns of the best data beat six columns that do not fit. Ask the user which matter most.
2. **Drop optional cells.** Stop each row after its last needed cell; never write trailing tabs. Omit width, color, popup and uncertainty unless the user asked for them. `Header: <title>→block` alone is valid.
3. **Skip the master header** unless age units or a preset view are needed (section 2 is optional). Skip group rows unless the user wants a suite.
4. **Shorten text.** Short labels, short column titles (titles are repeated in group rows), no popups or only brief ones, no `<img>`/`<a>` snippets (they are 60-120 characters each).
5. **Round ages** to the precision that matters: `55.3`, not `55.30000`. Do not write `55.0` for `55`. Integers need no decimal.
6. **Merge rows.** One range row pair (TOP plus base) per taxon instead of many abundance rows; fewer curve points (choose the turning points, not every sample); one facies row per unit.
7. **No blank rows beyond the single one that ends each column.** Never pad with spaces or comment lines.
8. **Split the data into several datapacks**, each under 3000 characters (for example one column type each), and tell the user to upload them separately and load them together. Name them so they sort sensibly (`Demo_1_zones.txt`, `Demo_2_events.txt`). Each file must be a valid datapack on its own. A group row in one file may list columns that live in another file only if that file is loaded as well.
9. If the content cannot fit in even a few files, tell the user honestly what was left out and why; do not exceed the limit or truncate in the middle of a column (a cut-off row is an invalid file).

Workflow for an agent: draft the file in code, compute `len(text)`, trim by the steps above until it is at
most 2800 characters, validate, then upload. Do not rely on counting by eye.

## 2. Master header (optional)

One `key:` + value per line, `key:` ends with a colon in cell A. **[manual]** A master header is
needed only to change defaults (age units, title, preset view).

| Line | Meaning |
|---|---|
| `format version:→1.3` | Format version. **[sample]** |
| `date:→DD/MM/YYYY` | **[sample]** |
| `chart title:→<text>` | Title of the chart (default "TimeScale Creator Chart"). |
| `age units:→Ma\|ka\|m\|meters\|ft\|feet` | Default Ma. Use `ka` for thousands of years, `meters`/`feet` for wells and outcrops. |
| `outcrop:→ON` | Only for outcrops measured **upward**. Wells (depth increasing downward) omit it. |
| `SetTop:→<n>` / `SetBase:→<n>` | Preset display interval (in the age units). TSC asks the user whether to use the preset. |
| `SetScale:→<n>` | Preset vertical scale (cm per unit). |
| `default chronostrat:→UNESCO` | **[sample]** |

If age units are not Ma, the datapack opens as its own set of columns (needed for wells/outcrops).
Using the `Replace data with datapack` command is required when changing away from Ma. **[manual]**

## 3. Column header row

```
A title → B type → C width → D color → E notitle → F on|off → G popup
```

| Cell | Required | Meaning |
|---|---|---|
| A | yes | Column name (shown in the Choose Columns tree and, unless E=`notitle`, above the column). |
| B | yes | One of the 14 types in section 5. |
| C | no | Width in pixels (100 px = 3.33 cm). Integer. Wide labels need 150-250. |
| D | no | Background color for the whole column, `R/G/B`. |
| E | no | `notitle` hides the title. Blank shows it. |
| F | no | `on` = ticked by default. Event/range-type columns are **off by default** to avoid clutter; put `on` here to show them immediately. |
| G | no | Popup text for the title (shown when "Add MouseOver info" is enabled). |

Several columns of the same type need different titles. Blank columns also need distinct names. **[manual]**

## 4. Group rows (column suites)

```
<Suite title> → : → <sub-col 1> → <sub-col 2> ... [→ _TITLE_OFF] [→ _METACOLUMN_OFF] [→ (empty) → popup]
```

- Cell B is a literal colon. Sub-column names must equal real column titles in the file (or in an
  already-loaded datapack). At least one sub-column is required.
- `_TITLE_OFF` hides the suite title; `_METACOLUMN_OFF` un-ticks the suite by default. **[sample]** shows
  upper case; the manual writes `_Title_off`. Use the upper-case spelling from the real files.
- A group row is its own block (blank row after it). Suites can be nested: a sub-column of one group row may be the title of another group row. **[sample]**

## 5. Common conventions for data rows

- **Row layout starts with an empty cell A** unless a type says otherwise.
- **Interval semantics** (block, facies, chron): each row gives the **base** age. First row is `TOP` with the top age. Extra `TOP` rows mark gaps (missing record) and restart the sequence.
- **Line styles** (cell as stated per type): blank/`solid`, `dashed`, `dotted` (facies also `wavy`).
- **Popup text**: plain text, may contain `<br>`, `<a href>` and `<img>` (section 11).
- **Row color**: `R/G/B`.
- **Priority** (block, event, tree branches): integer 0-10, 10 = most important; used by the "priority" display option to thin out crowded charts.
- **Uncertainty**: block and event rows accept an uncertainty in cell H (number or text), displayed in parentheses when "Show Age Labels" and "Show Uncertainty Labels" are on. **[manual]**
- Duplicate ages are allowed. Ages need not be sorted in official files, but write them sorted (old to young going down for intervals).

## 6. Column types

Quick chooser:

| You have... | Use type |
|---|---|
| Named zones/stages/epochs with base ages | `block` |
| First/last appearances or single events at one age | `event` |
| Species with a range through time (optionally with abundance) | `range` |
| Species with parent/child branching | `range` + `branch` rows (evolutionary tree) |
| Magnetic polarity chrons | `chron` |
| Sea-level sequence boundaries/flooding surfaces | `sequence` (high frequency) or `trend` (low frequency) |
| Measurements (isotopes, logs) vs age or depth | `point` (+ `point-overlay`) |
| Rock units with lithology patterns | `facies` |
| Pictures placed between two ages | `freehand`, `freehand-overlay`, `freehand-underlay` |
| Inferred cross-section between wells | `transect` (use the Transect Maker) |
| Spacer column | `blank` |
| Override pattern indentation | `patternwidths` |

### 6.1 block

```
Header:  <title>→block→[width]→[color]→[notitle]→[on|off]→[popup]
Rows:    →TOP→<age>
         →<label>→<base age>→[solid|dashed|dotted]→[popup]→[R/G/B interval color]→[merge flag]→[uncertainty]
```
- Row cells: A empty, B label, C base age, D line style (boundary at the base), E popup, F fill color, G `2` = keep this zone as the base of a merged interval (priority display), H uncertainty.
- The label `hiatus` or additional `TOP` rows can represent gaps. **[sample]**
- Example: `examples/01_block.txt`.

### 6.2 blank

```
<title>→blank→[width]→[color]→[notitle]
```
No data rows. Only a visual spacer; title must be unique. Use `notitle` to hide the name.

### 6.3 event

```
Header:  <title>→event→[width]→[color]→[notitle]→on
Rows:    FAD|LAD|EVENT                       (alone on a row, uppercase)
         →<name>→<age>→[solid|dashed|dotted]→[popup]→[R/G/B font color]→[priority]→[uncertainty]
```
- A sub-header row (`FAD`, `LAD` or `EVENT`) must precede each group of rows; you can repeat sub-headers.
- Arrows: LAD = arrow on the right pointing down; FAD = arrow on the left pointing up; EVENT = straight arrow left.
- Several names at the same age can share one cell, separated by a comma or dash. **[manual]**
- The display type (event arrows vs range lines) is chosen in the TSC settings, not in the file.
- Example: `examples/02_event.txt`.

### 6.4 range (with optional abundance)

```
Header:  <title>→range→[width]→<color>→[notitle]→on
Rows:    →<taxon>→<age>→<TOP|abundance>→[popup]
```
- One taxon = several consecutive rows with the same name in cell B, **no blank row between taxa**.
- Cell D (abundance): `TOP` (top of range), `missing` (no line), `conjectured` (small dashes), `rare` (bigger dashes), `common` (thin line), `frequent`, `abundant`, `flood` (thickest), `sample` (a dot, not a range). Blank = plain line.
- The popup attaches to the taxon name, so give it once per taxon.
- Example: first block of `examples/03_range_and_tree.txt`.

### 6.5 evolutionary tree (range column plus branch rows)

Same header as range (`range`, color required, width blank is fine).

```
Range row:   →<name>→<age>→[abundance]→[popup]
Branch row:  →<parent>→<age>→branch→<child name>→[on|off]→[branch label]→[dashed|dotted]→[popup]→[R/G/B]→[priority 0-10]
```
- Branch row cells: B parent, C age of the branching, D literal `branch`, E child name (**must equal the child's range name exactly**, otherwise the program ignores the branch), F on/off for showing the child branch and its descendants **[unverified]**, G horizontal label for the branch, H line style, I node popup (right-click the red node), J branch color (inherited by descendants), K priority.
- Layout rules: a single branch from a parent goes left; with two branches the oldest goes right, then alternates.
- Priority 10 = main parents only; lower priorities are hidden behind blinking dots until clicked.
- Integrated (phenon) trees need `TOP`, a species-box name in G and the word `phenon` in H. **[manual]** Rare; copy an official sample if needed.
- Example: second block of `examples/03_range_and_tree.txt`.

### 6.6 chron (magnetic polarity)

```
Header:  <title>→chron→[width]→[color]→[notitle]→on
Series:  <series name>→Primary|Secondary→[width]→→[popup]
Rows:    →TOP→→<top age>
         →<N|R|U|No Data>→<chron label>→<base age>→[popup]
```
- Series rows start with a **name in cell A** and `Primary` (or `Secondary` for an adjacent column) in cell B.
- Polarity: `N` black, `R` white, `U` and `No Data` hatched grey.
- Consecutive rows with the same chron label are merged into one labelled interval.
- Note the age is in cell **D** here (cell C holds the label).
- Example: `examples/04_chron.txt`.

### 6.7 sequence and trend

```
Header:  <title>→sequence|trend→[width]→[color]→[notitle]→on
Rows:    →[label]→SB|MFS→<age>→Major|Medium|Minor→[popup]
```
- `SB` = sequence boundary, `MFS` = maximum flooding surface. `sequence` = high-frequency events, `trend` = low-frequency (default background white for sequence, orange for trend).
- Severity sets the triangle width. Example: `examples/05_sequence_trend.txt`.

### 6.8 point (curves), point-overlay, onlap

```
Header:     <title>→point→[width]→[color]→[notitle]→on→[popup]
Style row:  <nopoints|rect|circle|cross>→<line|noline|R/G/B>→<nofill|R/G/B>→<low>→<high>→<smoothed|notsmoothed>
Rows:       →<age>→<x value>
```
- Style row (optional, but when present cell A is mandatory): A point marker, B `line` connects points / `noline` points only / an RGB code colors the line, C fill color or `nofill`, D and E x-axis range (omit to autoscale), F smoothing.
- Data row: **cell B is the age, cell C is the value** (different from block rows).
- Gradient fill style row: `nopoints→0/0/0→gradient→<low>→<high>→smoothed→side→<bg left R/G/B>→<bg right R/G/B>→<fill left>→<fill right>`.
- Overlay: additional curves in the same column use header `<title>→point-overlay→<width>` (width must equal the main curve) followed by their own style row (same low/high as the main curve) and data rows. Place overlay blocks directly after the main curve block.
- Onlap curves are point columns whose rows force horizontal lines: for each cycle write a point at the left edge (`<age>→<low>`), then the start point, the shape points and the end point. See the "Onlap with default fill" column in the official `Datapack with all column formats.xlsx`.
- Example: `examples/06_curves.txt`.

### 6.9 facies (lithology)

```
Header:  <title>→facies→[width]→[color]→[notitle]→on→[popup]
Series:  <group name>→Primary→→→[popup]
Rows:    →TOP→→<top age>
         →<pattern>→[formation]→<base age>→[popup]→[member]→[solid|dashed|dotted|wavy]
```
- Cell B = **pattern name** from the pattern list (section 9). Cell C = formation label drawn beside the pattern; consecutive rows with the same formation are merged into one label (only the base popup shows on the label). Cell D = base age. E popup. F member label. G line style (`wavy` shows only in the pattern column; dashed/dotted only in the label columns).
- Series row (name in A, `Primary` in B) groups formations under a group label. A series row with **empty A** and `Primary` starts an unnamed group, used to display a gap between groups: `→Primary` then `→Gap→Gap→<base age>`.
- Pattern names are not strict lithology terms, only the picture used. Underscore vs space variations (`Sandy_claystone`, `Sandy claystone`) both appear in official files.
- Example: `examples/07_facies.txt`.

### 6.10 freehand columns

```
Header:  <title>→freehand|freehand-overlay|freehand-underlay→[width]→[color]
Rows:    image→<file name>→<top age>→<base age>
```
- `freehand` = its own column (width required); `-overlay`/`-underlay` draw on/under the column in the **block directly above** in the file. Images (jpg, png) are centred between the two ages and keep aspect ratio.
- File names refer to files next to the datapack, or built-in images without extension, e.g. `Oil_Gas/oilrig`, `Other/Lava1`, `Global_reconstructions_Blakey/Pleistmoll`.
- A freehand-overlay may also hold polygon rows: `POLYGON→closed→→<pattern>` followed by `→<x>→<age>` rows. **[sample]**

### 6.11 transect

Inferred panels between two wells. The format is produced by the online Transect Maker
(https://timescalecreator.org/tscmaker/); do not write it by hand. Keep the JSON file the Maker also
exports so you can edit the transect later; the Maker cannot reload the txt. A mappack's `TRANSECTS`
group references the transect column titles exactly. **[manual]** Skeleton seen in samples:
```
<name>→transect→500→<color>→on
→→0→10→20→25→30→...→100          (x positions in percent)
→<age>→<well/point ids placed under their x position>
```

### 6.12 patternwidths

```
patternwidths→patternwidths
→<pattern name>→<width percent 50-100>
```
Global override of the indentation used for patterns in all loaded facies columns. **[manual]**

## 7. Relative age calibration (do this instead of typing ages when you can)

Compute each age from a reference scale so that the data can be updated when the time scale changes.
```
age = base_of_unit - fraction_up * (base_of_unit - top_of_unit)
```
Example: 90 % up the *fittoni* zone, base 148.35, top 147.93 → 148.35 - 0.9 * 0.42 = 147.972 Ma.
In Excel keep a `Master_Chronostrat` sheet and use `=Master!C59-0.9*(Master!C59-Master!C58)`; save as
Excel first, then save only the output sheet as "Text (tab-delimited)" and close without saving
again. Scripts should compute the number and write the **final numeric value** (no formulas) to the txt.
Put calibration notes in popup cells, e.g. `LITHOLOGY=... CALIBRATION=50% up in Valanginian`.

## 8. Wells and outcrops (depth/height instead of age)

- Well (depth increasing downward): master header `age units:→meters` (or `feet`). Datapack values
  are depths. Example: `examples/08_well_depth.txt`.
- Outcrop measured **upward**: add `outcrop:→ON`. Example: `examples/09_outcrop_height.txt`. An outcrop measured downward uses the well format.
- Load wells with "Add datapack" to use them in the **Crossplot** tool, which converts depth to age by matching events with a reference scale (Section 4 of the manual). Only one well can be processed per TSC session. Depth-datapacks do not need the reference scale inside them.
- Load a stand-alone well with "Replace data with datapack".

## 9. Lithology patterns for facies columns

Built-in names (one per row; use exactly this spelling; official files mix capitalisation such as `Clayey Sandstone`, but only the spellings below are documented):

Glacial till; Conglomerate; Coarse clastics; Coarse-grained sandstone; Sandstone; Fine-grained sandstone;
Clayey sandstone; Siltstone; Claystone; Sandy_claystone; Continental marl; Continental to marine
fine-grained clastics; Mixed marine; Sandy limestone; Clayey limestone; Shallow-marine marl; Pelagic marl;
Limestone; Oolitic limestone; Reef limestone; Siliceous limestone; Chalk; Siliceous chalk; Chert;
Shallow-marine carbonate; Pelagic biogenic; Dolomite; Dolomitic limestone; Soil; Coal; Halite;
Gypsum-Anhydrite; Evaporite; Gypsiferous claystone; Lacustrine; Brackish; Saline; Basement; Granitic;
Gneiss; Metavolcanics; Volcanics; Volcanic_ash; Lava; Banded Iron; No Data; Unknown; Gap.

Additional sets exist (about 250 patterns in all): color fills `CS_light_yellow`, `CS_medium_blue`,
`CS_dark_red` ... (light/medium/dark of yellow, beige, green, olive_green, seagreen, blue, navy, purple,
brown, red, orange, magenta, pink, gray) and `two_tone_*`; Norwegian `NOR ...`; Neftex `NF_...`;
Australian `Aus ...`; New Zealand `NZ_...`. Use only the built-in list above unless a specific
regional pattern set is loaded. A pattern the program does not know is the most likely reason a facies column
looks wrong; the validator warns about it.

## 10. Map packs (geographic interface) - only if requested

A `.map` is a **zip** (renamed `.map`) containing the datapack txt, a map-data txt, and `MapImages/<image>`.
The map-data txt is tab-delimited with sections in this order and uppercase row types:
```
MAP-VERSION→1
HEADER-MAP INFO→MAP NAME→IMAGE→NOTE
MAP INFO→<name>→<image file name>→[note]
HEADER-PARENT MAP→PARENT NAME→COORDINATE TYPE→UPPER LEFT LAT→UPPER LEFT LON→LOWER RIGHT LAT→LOWER RIGHT LON
PARENT MAP→World Map→RECTANGULAR→<lat>→<lon>→<lat>→<lon>
HEADER-COORD→COORDINATE TYPE→CENTER LAT→CENTER LON→HEIGHT→SCALE→NOTE         (VERTICAL PERSPECTIVE)
COORD→VERTICAL PERSPECTIVE→<lat>→<lon>→<eye alt km>→<scale km>→[note]
   or: HEADER-COORD→COORDINATE TYPE→UPPER LEFT LON→UPPER LEFT LAT→LOWER RIGHT LON→LOWER RIGHT LAT
       COORD→RECTANGULAR→-180→90→180→-90                                       (note the lon,lat order here)
COMMENT→DATACOLUMNS
HEADER-DATACOL→NAME→LAT→LON→NOTE
DATACOL→<column title>→<lat>→<lon>→[note]
COMMENT→INFORMATION POINTS
HEADER-INFORMATION POINTS→NAME→LAT→LON→NOTE
INFOPT→<name>→<lat>→<lon>→[note]
COMMENT→TRANSECTS
HEADER-TRANSECTS→NAME→STARTLOC→ENDLOC→NOTE
TRANSECT→<transect column title>→<start DATACOL name>→<end DATACOL name>→[note]
```
Coordinates are decimal degrees. DATACOL names and TRANSECT names must match the datapack column titles
exactly. Template and finished sample: `Files for Section1_datapack formats/Mappack files/` in the manual.
Do not attempt a mappack unless the user asks for one.

## 11. Images and links in labels and popups (HTML subset)

```
Thumbnail in chart label:  Name <img align="middle" width="40" src="file.png">
Full image in popup:       Name <img align="middle" src="file.png">
Link in popup:             <a href="https://example.org" target="_new">click here</a>
Line break in popup:       <br>
```
- Use straight double quotes. `align` can be `top`, `middle` or `bottom`; 40 px thumbnails look best.
- Images (png/jpg) must sit **in the same folder as the datapack** (or use a relative path). When uploading, bundle the txt and images together; a `.zip` is how the Makers deliver this. **[unverified for tsconline upload]**
- Built-in images need no upload: `<img src="Oil_Gas/oilrig">`.
- Excel trick: `=CONCATENATE(A12," ",$I$4,J12,$J$4)` with I4=`<img align="middle" width="40" src="` and J4=`">`. Scripts can just format the string.
- Example: `examples/10_image_and_link.txt` (needs `thumb.png` beside it).

## 12. Writing a datapack with code (reference implementation)

```python
rows = []
def block(*cells): rows.append("\t".join(str(c) for c in cells))
block("Demo zones", "block", 80, "240/240/240", "", "on")
block("", "TOP", 50.0)
block("", "Zone A", 55.0, "", "Popup", "255/255/179")
rows.append("")                       # blank row ends the column
open("demo.txt", "w", encoding="utf-8", newline="\n").write("\n".join(rows))
```
Never let a cell contain a TAB or newline (replace with a space or `<br>`). Strip cells; keep numbers plain
(`55.0`, not `55,0` and not `5.5e1`). `make_examples.py` generates every file in `examples/` this way.

## 13. Upload to tsconline

What the sources establish:
- The project's GitHub issue #906 ("AI Friendly Manual") says the test procedure is: open
  **dev.timescalecreator.org** → **Datapacks** → **Upload datapack** (signing in may be required), then
  **generate a chart** with it to confirm it works.
- A datapack uploaded and loaded this way is the web equivalent of "Add datapack" in the Java app.

**Size limit:** the datapack must be at most **3000 characters** (section 1A). Check this before uploading.

What the sources do **not** establish (check the upload form and report back rather than guessing):
- the metadata fields on the upload form (title, description, tags, thumbnail, public/private),
- the accepted file extensions (`.txt`, `.dpk`, `.mdpk`, `.map`, `.zip`) and size limit,
- how supporting images are attached (probably a zip containing the txt plus images),

Procedure for an AI agent with browser control:
1. Run the validator; fix all errors, including the 3000-character limit. Keep the first upload small (one or two columns).
2. Open the site, sign in only if the **user has signed in or explicitly provides access**; never
   create accounts or enter passwords yourself. If sign-in is needed and not possible, stop and tell the user.
3. Go to Datapacks → Upload datapack, fill the fields with the user's title/description, choose the txt
   (or zip with images), submit.
4. Select the datapack, set the time interval to cover the data (or accept the preset), click
   **Load & Generate / Generate chart**.
5. Confirm every column appears. If it fails, read the error message (it names the failing line, which equals
   the file line number), fix that line, re-validate, re-upload.
6. Report what was uploaded, the chart result, and anything the site showed that differs from this manual.

## 14. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Error naming a line number | That file line breaks a rule in sections 3-6. Open the file at that line. |
| Column missing from chart | Event/range columns default off: put `on` in header cell F. Or time interval does not cover the ages. |
| Column ignored / merged into previous | No blank row between blocks, or a blank row inside a block. |
| Zone labels in wrong place | You gave the top age instead of the base age, or forgot the `TOP` row. |
| Branch not drawn | Child name in branch row differs from the child's range name. |
| Pattern looks wrong | Name not in pattern list (section 9). |
| Upload rejected / too large | File is over 3000 characters. Trim or split it (section 1A). |
| Garbled characters | File not UTF-8 or saved as Latin-1 by Excel; re-save as UTF-8. |
| Numbers read as text | Decimal comma, thousands separators, trailing text in numeric cell. |
| Excel saved quotes around cells | Normal for cells containing commas; plain quotes are fine, curly quotes are not. |
| Images missing in popup | Image file not uploaded beside the datapack, or wrong file name/extension. |
| Chart will not generate after several tries | Java-era advice: just click Generate again once (memory problem). |

## 15. Provenance and known gaps

- Sources: TS-Creator Manual July 2019 (Section 1 reference, Section 2 exercises, Section 3 makers,
  Section 4 crossplot), its sample datapacks (`Datapack with all column formats`, `TSC_ColumnFormats_Examples`,
  Gulf of Mexico wells, Famenne mappack), and GitHub issue #906.
- The 2019 manual describes the Java application. tsconline may differ; the format of the txt files is
  documented to be the same, but behavior of the web upload is not. The 3000-character limit was confirmed by the site owners as still in force.
- Section 5 of the manual (online TSCreator) was never written ("not yet completely functional").
- Spec items tagged **[unverified]**/**[sample]** should be tested on the dev site and then updated here.
- Not covered: encrypted datapack creation (a separate Java "datapack-decrypter" tool exists), LAS well-log files, Pro-only features, the Crossplot tool's own marker-point files.
