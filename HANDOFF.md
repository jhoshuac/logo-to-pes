# Handoff: Logo/Image to PES embroidery site

Last updated: 2026-12-12. Read this first, then `README.md` (user-facing guide) and `PENDING.md` (feature backlog).

## What this is

A free, browser-only website that turns pictures into `.pes` embroidery files, built for Jhoshua's sister Ruth. She sews on a **Brother SE625** (4 × 4 in / 100 × 100 mm field, designs loaded by USB, no Wi-Fi).

- Repo: `jhoshuac/logo-to-pes` (GitHub Pages, branch `main`, served from the repo root)
- Site: https://jhoshuac.github.io/logo-to-pes/ (Image to PES page)
- Editor: https://jhoshuac.github.io/logo-to-pes/draw/ (Draw to PES)
- Everything runs in the browser. No server, no accounts, nothing uploaded anywhere.

## Standing rules (from the user)

- **Pages start blank on every visit**: no example picture, no saved state.
- **Features must work on the SE625.** Anything the machine can't use goes in `PENDING.md` as low priority.
- **Never put the user's email in commits, code or requests to outside services.**
- **Commit messages end with**:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_014rzYMCHeunL1Q9mksaAaCo
  ```
- Site is bilingual (English / Spanish toggle). Every new piece of text needs both.
- The user speaks Spanish primarily but has written to Claude in English for this project. Explain changes in plain language (he relays them to his sister); don't send him to run code.
- **Verify before claiming a fix**: run the user's actual picture through the site, look at the stitched result next to the original, and check nothing else got worse.
- No copyrighted characters or brand lettering are drawn or bundled by Claude (Disney-style fonts were declined; open-licensed fonts were offered instead). Users can still upload their own pictures.

## File layout

| File | What it is |
|---|---|
| `src/engine.js` | All digitizing: color analysis, background removal, labeling, satin/fill/running stitch generation, PES reader/writer, ZIP writer, multi-position split. Shared by both pages (also runs in a Web Worker on the logo page). Exported as `Emb`; internals under `Emb._int`. |
| `src/sim.js` | `SewSim`: shared "Watch it sew" replay controller, stitch-type list and colors (`KINDS`, `KIND_COLORS`, `kindIndex`). |
| `src/template.html` | Image to PES page (builds to `index.html`). |
| `src/draw-template.html` | Draw to PES editor (builds to `draw/index.html`). |
| `src/build.py` | Inlines `engine.js` (at `/*ENGINE*/`) and `sim.js` (at `/*SIM*/`) into both templates. **Always run `python3 src/build.py` after editing anything in `src/`, and commit the built `index.html` and `draw/index.html` too.** |
| `README.md` | User guide (English). |
| `PENDING.md` | Feature backlog: next in line, low priority, done. |

## How the pipeline works (engine.js)

1. **`analyzeColors`**: k-means on flat areas plus line "ridges" (so outline colors count), for k = 1–12. Soft-edge blend colors are dropped from each palette; colors closer than 40 RGB / 24 ΔE merge. The suggestion is the k with the most real colors. A second pass looks for small flat colors far from every chosen color (a tongue, lettuce) and adds the ones that hold up as `results[13]`. `colorChoices()` turns this into the menu (real color counts, not k).
2. **`contentBox`**: trims empty margins around the design so it fills the hoop (both pages).
3. **`backgroundSet`**: finds the background plus its shades, glows and soft edges (`merge` flag folds skipped shades into the nearest kept color).
4. **`labelImage`**: sharpen/blur, nearest color, then:
   - neutral greys near a chromatic color are reassigned to the black/white pair they blend (fixes faint outline stretches turning pink);
   - `followFaintLines` grows a line color along faint ridges;
   - fringe cleanup with `protectThin` (keeps thin lines unless their own pixels are a blend of the two colors they touch; size judged on the whole connected line);
   - specks of "mix" colors (pink between white and red) are removed when they're narrow soft edges.
5. **`applyRemovals`**: background removal (edge-connected) and tap-to-remove seeds.
6. **`refineDetail`**: keeps gaps open; `boldThinLines` only when "Thicken thin lines" is on (off by default).
7. **`digitize`** per color (order: background first, then solid colors before thin ones, so outlines are sewn last, on top):
   - Wide areas: tatami fill (`fillComponent`) with edge run + underlay. In `fine` mode, fill reaches square ends and corners.
   - Narrow parts: satin network (`networkBlocks`): width-aware pruning (`pruneByWidth`), lines split where they go from thick to hair-thin, `traceEnd` follows tips to a point and runs into slightly bulging square ends (columns ≥ 1.5 mm only), thread-width compensation, denser stitches on the outside of bends.
   - Lines under 0.5 mm: running stitch (`runLine`).
   - Small round parts (pupils, dots): `dotStitches` satin blob. Leftover patches no stitch reaches get filled.
   - Underlap: a color runs 0.4 mm under later colors, but never far enough to peek out past a thin outline.
   - Every command carries its stitch kind as a 4th value (`fill`, `satin`, `run`, `underlay`, `tie`, `travel`, `basting`). `writePES` ignores it.
8. **`digitizeSplit`** (multi-position hoop, `p.split = {sep: 36, field: 100}`): design centered in a 100 × 172 mm hoop, cut along least-cost seams (through empty fabric where possible) into 2–3 parts (top/middle/bottom positions), 0.6 mm overlap at cuts. Each part gets two basting **placement lines** at ±47.5 mm of its field. They make the part's outline exactly 95 × 95 mm, so the machine (which centers a design on its outline) places it exactly. Returns combined result plus `res.parts`, `res.cuts`, `res.hoopCenter`. Errors: `tooWide` (outside ±45 mm), `tooTall`.

`p.fine = true` is what both pages send now (fine-detail mode). Work scale is down to 0.06 mm/px for small designs.

## Features on the site (current)

**Image to PES page**
- Upload a picture, auto colors (menu shows real color counts), background removal (remove / keep inside / keep all), tap to remove a part, sizes in mm/in, hoop choice, fabric presets, density, basting box, "Thicken thin lines" (off by default), satin-for-narrow-parts toggle with max width, thread color per color, sewing order.
- Hoops: 4 × 4 (SE625), **4 × 6¾ in multi-position SA434 (SE625, sewn in parts)**, 5 × 7, 6 × 10.
- Download is a .zip (a single .pes, or numbered part files plus `HOW TO SEW.txt` for the multi-position hoop).
- "Watch it sew" replay, "Show stitch types" (colors stitches by kind with a key and counts; replay says "now: satin stitch").
- "Edit this image in the editor" hands the design to the editor.

**Draw to PES editor**
- Tools: Move, Select, Brush, Eraser, Erase area, Line, Box, Circle, Fill, Text, Image, Remove background; Open .pes, Undo, Redo, Clear all. On phones the tools are a 4-column grid with actions in their own row.
- Zoom up to 3200%, Draw/Stitches views, grid.
- Picture panel for imported images (colors, thicken, keep inside), sharp resizing from the original.
- Text bar: 32 open-licensed fonts in four groups with a gallery, size, straight/arch up/arch down, curve, monograms; text stays editable until Done.
- Selections: move, rotate, flip, resize; remembered objects for the Move tool.
- Open an existing .pes (kept exactly, can be moved/rotated/flipped/resized 80–120%) and add to it. Empty files give a clear "file is empty (0 bytes)" message.
- Multi-position hoop: dashed box shows the 90 × 162 mm reachable area; opened .pes layers go with the part they fit inside.
- Same "Watch it sew" and "Show stitch types".

## History of requests (in order)

1. Logo-to-PES tool for the SE625, then the drawing editor, background removal, fabric presets, basting, curved text, monograms, opening existing .pes files, zoom, Clear all.
2. Detail loss / leftover background color, then Taco Arcade logo losing colors, then dove details (fixed with background shades, thicken thin lines, better color analysis).
3. Sew-out preview as a **button, not automatic** ("Watch it sew").
4. Font size and type for text, then **at least 20 popular embroidery fonts** (32 added; Disney lettering declined).
5. Thick satin tips (now pointed), option to **disable "narrow parts become satin"**.
6. Move imported images after placing; **Move tool**.
7. **Thin lines/outlines omitted** in cartoon characters (four causes fixed: outline colors never sampled, outlines between colors treated as soft edges, dark outlines taken as background shades, detail steps off when thicken was off; also lost dots/eyes and diagonal lines cut into pieces).
8. User's rooster drawing: "should come out exactly like the drawing, the machine can do fine stitching" (fine-detail mode: thin satin, running stitch hair lines, faint lines followed, outlines on top, margins trimmed, tongue color found, round pupils).
9. Rename "Convert a logo" to "Convert an image"; tidy editor icons on mobile.
10. `Embroidery_2026_6.pes` wouldn't open. The file was 0 bytes on the user's PC too (not made by this site); added the empty-file message.
11. Ruth's request: **files for her repositionable hoop** (two patterns split in half). Built for Brother SA434.
12. One of the rooster's arm lines disappeared (grey faint stretch matched to pink; fixed), plus leg-end satin and serif blobs.
13. Taco Arcade lettuce green (the site kept it; a second-pass color addition was being discarded; made robust).
14. Ruth: "can the preview say which stitch is satin / fill / other? I think the site doesn't make running stitch" (Show stitch types; running stitch does exist, used for lines under ~0.5 mm).

## Open items / known issues

- **Multi-position hoop not confirmed on a real sew-out.** Assumes SA434 positions are 36 mm apart (from its 172 mm size). Ruth's exact hoop model was never confirmed: other repositionable hoops space positions differently and would need their own entry in `HOOPS` (both templates). Suggested first test: a scrap where part 2's side lines should land on part 1's lines.
- **Taco Arcade logo, still differs from the original**: pale-yellow highlights in the TACO ARCADE letters become white (unsewn holes); orange sunset stripes collapse into smudges; most brown dots on the taco shell are lost. Offered to fix the letter holes next; not done.
- Dots smaller than ~0.8 mm (an "i" dot in very small text) are dropped on purpose.
- Stitch kinds aren't stored in .pes files, so opened designs show as "From .pes file".
- `PENDING.md` "next in line": appliqué, printable real-size template, triple (bean) stitch option.

## Testing setup (not in the repo; recreate if needed)

The previous session's test tools lived in a temporary workspace and are gone. What they did, so they can be rebuilt:

- **Local server**: `cd logo-to-pes && python3 -m http.server 8765 --bind 127.0.0.1`.
- **Browser tests**: Playwright with system Chrome (`/usr/bin/google-chrome`). Upload with `set_input_files('#file' | '#imgfile')`, wait until `#download` is enabled, screenshot `#stage` / `#vp`, download the .zip. Check `pageerror` events.
- **Node harness**: `require('src/engine.js')`, mimic the page's `buildParams()` (crop with `contentBox`, size to hoop − 10 mm, mmpx = max(0.06, √(area/1.3e6)), `fine: true`), call `Emb.digitize`, write `Emb.writePES`. Set `Emb._int.debugLabels.on = true` to get the final label map.
- **Fidelity check**: draw the stitches back onto the label map (0.4 mm thread) and measure *miss* (design not covered) and *spill* (thread on fabric). Before/after comparisons against the previous commit's `engine.js` (`git show HEAD~1:src/engine.js`).
- **Multi-position check**: center each part file's stitch bounding box and offset it by its hoop position (−36 / 0 / +36 mm), exactly as the machine does, and confirm the parts join.
- **PES writer check**: compare `Emb.writePES` bytes with pyembroidery's output for the same stitches (identical).
- Test pictures used: Ruth's rooster drawing (user upload), Taco Arcade logo, a dove logo, and simple self-made cartoon/letters/dots tests.

## Next steps (suggested)

1. Ask Ruth to do a test sew-out with the multi-position hoop and confirm her hoop model.
2. Fix the pale-highlight holes in letters (treat a light tint enclosed by a stitched color as that color, or as its own thread).
3. Appliqué from `PENDING.md`.
