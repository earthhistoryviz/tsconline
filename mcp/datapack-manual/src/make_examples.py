#!/usr/bin/env python3
"""Generate the example datapacks shipped with the AI manual.

Pattern to copy: build each row as a list of cells, join with a real TAB,
separate columns with one empty line, write UTF-8 with LF line endings.
All ages are fictional demonstration values, not real stratigraphy.
"""
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "examples")
os.makedirs(OUT, exist_ok=True)


def write(name, sections):
    """sections = list of columns; each column = list of rows; each row = list of cells."""
    lines = []
    for sec in sections:
        for row in sec:
            lines.append("\t".join(str(c) for c in row))
        lines.append("")  # blank row ends the column
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    return path


MASTER = [["format version:", "1.3"], ["chart title:", "AI manual demo (fictional data)"],
          ["SetTop:", "50"], ["SetBase:", "70"], ["SetScale:", "4"]]

BLOCK = [["Demo zones", "block", 80, "240/240/240", "", "on", "Popup text for the column title"],
         ["", "TOP", 50.0],
         ["", "Zone A", 55.0, "", "Popup for Zone A", "255/255/179"],
         ["", "Zone B", 60.5, "dashed", "Boundary is uncertain", "255/255/115"],
         ["", "Zone C", 66.0, "", "", "255/255/102"],
         ["", "Zone D", 70.0]]

EVENT = [["Demo datums", "event", 150, "210/240/250", "", "on"],
         ["FAD"],
         ["", "Species one", 62.4, "", "First appearance"],
         ["", "Species two", 58.1, "dotted", "Poorly constrained"],
         ["LAD"],
         ["", "Species one", 53.2],
         ["", "Species three", 64.9, "dashed", "", "255/0/0", 8],
         ["EVENT"],
         ["", "Acme of species two", 56.0]]

RANGE = [["Demo ranges", "range", 100, "250/240/210", "", "on"],
         ["", "Taxon alpha", 52, "TOP"],
         ["", "Taxon alpha", 55, "rare"],
         ["", "Taxon alpha", 58, "abundant"],
         ["", "Taxon alpha", 61, "common"],
         ["", "Taxon beta", 50, "TOP"],
         ["", "Taxon beta", 54, "flood"],
         ["", "Taxon beta", 57, "sample"]]

TREE = [["Demo tree", "range", "", "245/232/217", "", "on"],
        ["", "Parent form", 52.0, "", "Popup for parent"],
        ["", "Parent form", 56.0, "branch", "Child form", "", "Europe", "dashed", "Branch to child", "144/139/250", 10],
        ["", "Parent form", 63.0, "frequent", "Base of parent"],
        ["", "Child form", 50.0, "TOP"],
        ["", "Child form", 56.0, "common"]]

CHRON = [["Demo polarity", "chron", 100, "", "", "on"],
         ["Composite", "Primary", 30],
         ["", "TOP", "", 50.0],
         ["", "N", "C1", 51.2, "Normal interval"],
         ["", "R", "C1", 52.4],
         ["", "N", "C2", 54.0],
         ["", "U", "C2", 54.5],
         ["", "R", "C3", 56.9]]

SEQ = [["Demo sequences", "sequence", 100, "", "", "on"],
       ["", "Seq1", "SB", 52.4, "Major", "Popup for boundary"],
       ["", "", "MFS", 54.1, "Minor"],
       ["", "Seq2", "SB", 57.8, "Medium"],
       ["", "", "MFS", 60.2, "Major"]]
TREND = [["Demo trend", "trend", 100, "", "", "on"],
         ["", "", "MFS", 53.0, "Medium"],
         ["", "T1", "SB", 58.0, "Major"]]

CURVE = [["Demo curve", "point", 100, "255/245/230", "", "on"],
         ["nopoints", "line", "200/230/255", -2, 3, "smoothed"],
         ["", 50, 0.5], ["", 52, 1.2], ["", 54, -0.4], ["", 56, 2.1], ["", 58, 1.0]]
OVERLAY = [["Demo curve overlay", "point-overlay", 100],
           ["rect", "255/0/0", "nofill", -2, 3, "smoothed"],
           ["", 50, 1.5], ["", 53, 0.2], ["", 57, 1.8]]

FACIES = [["Demo lithology", "facies", 200, "", "", "on"],
          ["Upper Group", "Primary", "", "", "Popup for the group"],
          ["", "TOP", "", 50.0],
          ["", "Sandstone", "Alpha Fm", 54.0, "LITHOLOGY=sand. CALIBRATION=base is at 54 Ma", "Top Mbr"],
          ["", "Claystone", "Beta Fm", 58.5, "LITHOLOGY=dark clay", "", "dashed"],
          ["Lower Group", "Primary"],
          ["", "Limestone", "Gamma Fm", 63.0, "", "", "wavy"],
          ["", "Gap", "Gap", 64.0],
          ["", "Conglomerate", "Delta Fm", 68.0]]

BLANK = [["Spacer", "blank", 20, "230/240/255", "notitle"]]

GROUP = [["Demo suite", ":", "Demo zones", "Demo datums", "Demo ranges", "Demo polarity",
          "Demo sequences", "Demo curve", "Demo lithology"]]

WELL_MASTER = [["format version:", "1.3"], ["age units:", "meters"]]
WELL = [["Demo well lithology", "facies", 150, "", "", "on"],
        ["Well group", "Primary"],
        ["", "TOP", "", 100],
        ["", "Sandstone", "", 150, "LITHOLOGY=sand"],
        ["", "Claystone", "", 220],
        ["", "Limestone", "", 310]]
WELL_EVT = [["Demo well markers", "event", 150, "", "", "on"],
            ["LAD"], ["", "Marker X", 130], ["", "Marker Y", 260]]

OUTCROP_MASTER = [["format version:", "1.3"], ["outcrop:", "ON"], ["age units:", "meters"]]

IMG = [["Demo with image and link", "event", 220, "", "", "on"],
       ["EVENT"],
       ["", 'Fossil <img align="middle" width="40" src="thumb.png">', 55.0, "",
        'Popup text<br><img align="middle" src="thumb.png"><br><a href="https://example.org/fossil" target="_new">details</a>']]

if __name__ == "__main__":
    paths = [
        write("01_block.txt", [BLOCK]),
        write("02_event.txt", [EVENT]),
        write("03_range_and_tree.txt", [RANGE, TREE]),
        write("04_chron.txt", [CHRON]),
        write("05_sequence_trend.txt", [SEQ, TREND]),
        write("06_curves.txt", [CURVE, OVERLAY]),
        write("07_facies.txt", [FACIES]),
        write("08_well_depth.txt", [WELL_MASTER, WELL, WELL_EVT]),
        write("09_outcrop_height.txt", [OUTCROP_MASTER, WELL]),
        write("10_image_and_link.txt", [IMG]),
        write("00_all_types_demo.txt",
              [MASTER, GROUP, BLOCK, EVENT, RANGE, TREE, CHRON, SEQ, TREND, CURVE, OVERLAY,
               BLANK, FACIES]),
    ]
    for p in paths:
        print("wrote", p)
