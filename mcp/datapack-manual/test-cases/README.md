# Datapack manual test cases

These datapacks were written by an AI agent working only from the AI datapack manual
(`../src/TSC_Datapack_AI_Manual.md`) in December 2026. Each one asks the agent for a different
subject, time scale and mix of column types, to check whether the manual is enough to produce a
valid file.

They are for the team only. `.vercelignore` keeps this folder off the public manual site.

## Cases

| File | Subject | Age units / window | Columns | Characters | Validator |
|---|---|---|---|---|---|
| `petm_datapack.txt` | Paleocene-Eocene Thermal Maximum | Ma, 55.6-56.3 | 2 block, point (d13C curve), event | 1,353 | Pass |
| `global_ice_volume_datapack.txt` | Global ice volume, last 450 ka | ka, 0-450 | point, block (marine isotope stages), event | 1,322 | **1 error** |
| `napoleon_datapack.txt` | Napoleon's campaigns, 1796-1815 | ka, very short window | 2 block, event | 1,720 | Pass |
| `rome_datapack_v1.txt` | Rome, 753 BC to AD 1453 (first attempt) | ka | 3 block, range, 2 event | 8,278 | **1 error** |
| `rome_datapack_v2.txt` | Rome, 753 BC to AD 1453 (trimmed) | ka | 2 block, range, event | 2,433 | Pass |
| `large_igneous_provinces_datapack.txt` | Five major large igneous provinces (Siberian Traps, CAMP, Karoo-Ferrar, Ontong Java, Deccan) | Ma, 60-260 | block (eruptive phases), event (linked extinctions and anoxic events), point (magma volume), group row | 1,422 | Pass |

`large_igneous_provinces_datapack.txt` is from the live demo given to the team. Beyond the LIP
ages, Claude added two columns on its own: the extinctions and anoxic events tied to each
province, and an approximate magma-volume curve.

The other geology cases test the manual's core use. Napoleon and Rome test a human-history
timeline, which needs `ka` units and a tight `SetTop`/`SetBase` window.

## What the failures show

- **`rome_datapack_v1.txt` is 8,278 characters, nearly three times the 3000-character limit.**
  The agent wrote every ruler and battle it knew. This is why the manual now makes the limit
  rule 0 and has a section on fitting under it (section 1A, `/guide/size` on the site).
  `rome_datapack_v2.txt` is the same subject after trimming to the most important columns, and it passes.
- **`global_ice_volume_datapack.txt` line 67 has the label `~40 m fall in <2 ka`.** TSC treats
  labels and popups as an HTML subset, so the bare `<` can be read as the start of a tag. Write
  "under 2 ka" or `&lt;2 ka` instead. The file is kept as is to show the mistake.

## Re-running the checks

From `mcp/datapack-manual/`:

```bash
python3 src/validate_datapack.py test-cases/*.txt
```

To test one on the site, upload it at dev.timescalecreator.org (Datapacks, then Upload datapack)
and generate a chart. Manual section 13 has the full procedure.

## Adding a case

Give the agent the manual (or connect it to the tsconline MCP, whose `getDatapackManual` tool
reads the same manual), ask for a datapack on a new subject, and save the result here unchanged.
Add a row to the table above with the validator result, and note anything that went wrong.
