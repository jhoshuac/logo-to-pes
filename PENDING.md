# Pending features

Features found in embroidery programs (Brother PE-Design, Hatch, Embrilliance, Ink/Stitch, Wilcom) that the site doesn't have yet. The machine in use is a **Brother SE625**: 4 × 4 in (100 × 100 mm) sewing field, designs loaded by USB, no Wi-Fi.

## Works on the SE625 (next in line)

| Feature | What it does | Notes |
|---|---|---|
| Triple (bean) stitch option | A bolder hand-drawn line for outlines (running stitch for hair lines is already done) | Plain stitches, works on any machine |
| Appliqué | Placement line, tack-down and satin border so a fabric piece fills a large area | Uses the machine's color stops to pause for placing and trimming the fabric |
| Print a real-size template | Paper template to position the design on the garment | Runs in the browser only |

## Low priority (not useful on the SE625)

| Feature | Why it waits |
|---|---|
| Save as .dst | The SE625 reads .pes, which already works |
| Bigger hoops (5 × 7, 6 × 10) | Already in the menu for other machines, but larger than the SE625's 4 × 4 field |
| Wireless transfer | The SE625 has no Wi-Fi; designs go by USB |
| Photo stitch, quilting and decorative fills | Heavy for a browser tool and of little use in a 4 × 4 field |
| Automatic color sort | Not needed: each color is already sewn in one go, so there is one stop per color |

## Done

- Fabric presets (cotton, T-shirt, polo, denim, towel, fleece) that set density, pull compensation and underlay, with a stabilizer tip
- Basting box sewn first in its own color stop
- Curved text (arch up / arch down), 4 fonts with minimum sizes, and 3-letter monograms
- Rotate, flip and resize a selection in the editor
- Open an existing .pes in the editor: its stitches are kept exactly, it can be moved, rotated, flipped and resized a little (80–120%), and text or drawings can be added before saving one combined .pes
- Zoom in the editor (up to 3200%), with the Stitches view redrawn sharp at every level so single stitches and needle points are visible
- Background removal also takes the background's shades (drop shadows, glows, soft edges), on both pages
- Thicken thin lines (under 1 mm) so they sew, on both pages; a Picture panel in the editor to choose which colors of an imported picture are sewn, with sharp resizing from the original
- Better automatic colors for colorful logos: colors are learned from flat areas only (no soft edges), measured against the design rather than the whole picture, up to 12 colors
- Watch it sew: a sew-out replay on both pages (button only), with thread-change stops and jump threads
- Text bar under the hoop (font, size, shape, words, color), and text stays editable until Done
- 32 embroidery fonts (Open Font License / Apache 2.0) in four groups, with a See all fonts gallery
- Satin tips follow the shape out to a point; pull compensation scales with column width
- Outlines and thin lines in cartoons and logos are kept: outline colors are found even when they never form a flat area, an outline between two colors is no longer mistaken for a soft edge, dark outlines are no longer taken for a shade of a white background, and the detail steps run even with Thicken thin lines off
- Small round parts (eyes, dots, nostrils) are sewn as a small fill instead of disappearing; the color-count menu lists real color counts
- Fine detail: thin lines are sewn as thin as drawn (narrow satin, or running stitch under 0.5 mm) instead of being widened; faint thin stretches of an outline are followed so it doesn't break; outlines are sewn last, on top; empty margins are trimmed so the design fills the hoop; small flat colors (a tongue) are found; pupils and dots are round; Thicken thin lines is now off by default
- Multi-position hoop (SA434, 100 × 172 mm, positions 36 mm apart): designs split into one file per position with placement lines; not yet confirmed on a real sew-out. Other repositionable hoops (different spacing) aren't offered yet
- Show stitch types: the preview can color every stitch by its type (fill, satin, running, underlay, lock, basting) with a key, and Watch it sew names the type being sewn

## Reliability follow-up

- Verify the actual SA434 model, mounting spacing and alignment on scrap fabric before claiming physical compatibility.
- Validate original rooster and Taco Arcade images; these fixtures are not in the repository.
- Region-level stitch settings, full color-mode presets, manual stitch editing, editable project format, SVG, native embroidery lettering, appliqué, offline fonts and a full original-image coverage heatmap remain open.
- Improve handling of custom thread charts in imported newer PES files and support splitting imported stitches across hoop positions.

## Advanced studio implementation status

Implemented initial versions: independent raster-source stitch layers, project save/open, native stroke lettering, rectangular appliqué, SVG outline import, final needle editing, decorative fill offsets, original-image classified coverage heatmap, thread shading and experimental imported stitch splitting. Remaining refinements: arbitrary-shape appliqué, true 3D thread geometry/lighting, complete vector fill and subpath handling, more native embroidery alphabets with accents/lowercase, full original-color fidelity analysis, persistent needle edits in projects, browser automation and physical tests. Do not claim these initial versions are production-verified.
