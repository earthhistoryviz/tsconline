# AI datapack manual site

Source for https://tsc-datapack-manual.vercel.app, the manual the MCP `getDatapackManual` tool reads
(`DEFAULT_MANUAL_BASE_URL` in `mcp/src/mcp-helper.ts`).

`src/TSC_Datapack_AI_Manual.md` is the only source of manual text. `build.py` splits it into the
URL layout the MCP tool expects and writes `public/`:

| Path | MCP topic | Content |
|---|---|---|
| `/llms.txt` | `overview`, `index`, `toc` | Rules and list of pages |
| `/schema/column-fields.json` | `schema` | Cell layout for every column type (`src/column-fields.json`) |
| `/examples/all-column-formats.txt` | `examples` | Valid datapack using every common type |
| `/guide/<topic>` | any other topic | One manual section, served as `text/markdown` |
| `/manual.md`, `/validate_datapack.py`, `/tsc-ai-manual.zip` | path only | Full manual, validator, zip |

The topic-to-section mapping is the `GUIDES` table in `build.py`.

## Folder contents

- `src/`: manual, validator, example datapacks and generator, schema, landing page
- `test-cases/`: AI-written datapacks used to test the manual (team only, not deployed)
- `build.py`: builds `public/` (gitignored)
- `vercel.json`: build command and content-type headers

## Editing the manual

1. Edit `src/TSC_Datapack_AI_Manual.md`. Keep the `## N.` and `### 6.N` heading numbers, since `build.py` looks
   sections up by number.
2. If you add or change examples, run `python3 src/validate_datapack.py src/examples/*.txt` and fix every error.
3. Run `python3 build.py` and check `public/`.
4. Deploy from this folder with `vercel deploy --prod` (Vercel project `tsc-datapack-manual`). Vercel runs `build.py` itself.
