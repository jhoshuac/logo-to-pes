# Development changelog — December 12, 2026

This document is the handoff and chronological record of the changes made during the ChatGPT development conversation that began with a review of `HANDOFF.md` and the existing Logo to PES repository. It records implemented changes, fixes, integration history, testing, decisions and outstanding work. It is not a claim of commercial-grade or physically verified embroidery quality.

- Repository: [jhoshuac/logo-to-pes](https://github.com/jhoshuac/logo-to-pes)
- Starting point: [3d902d3](https://github.com/jhoshuac/logo-to-pes/commit/3d902d32aa10b1b2ca922c68279a10fe7172a739) — Add HANDOFF.md; bring PENDING.md up to date (before this conversation's code changes).
- Snapshot: [22cdbb8](https://github.com/jhoshuac/logo-to-pes/commit/22cdbb889f7c0df049a9c4bf97f5cc933c357e19) on `main`, before this documentation commit.
- Scope: 28 implementation commits and 3 integration/merge commits in the recorded range. Earlier November development belongs to the pre-existing application.
- Evidence: repository commit history, PRs #1–3, source/templates, tests, README and V2 architecture notes, and the conversation. Earlier notes can describe intermediate states; the current limitations below supersede those historical statements.

## 1. Original review and goals

The original application consisted of the image converter and a classic drawing editor, with a shared browser-only stitch engine and generated HTML. The target machine is the Brother SE625 (100 × 100 mm sewing field, USB PES transfer). The review identified export guard gaps, imported-layer/multiposition behavior, small-color loss, mismatch between displayed and exported thread colors, malformed PES handling, unsafe-looking travel connections, and a need for automated regressions and better digitization controls. The original rooster and Taco Arcade artwork were important fidelity cases. The review itself made no changes.

Project constraints retained: free static hosting; local artwork processing; English/Spanish interface; blank new visits; explicit project downloads rather than automatic personal-data storage; machine compatibility before optional features. Actual stitch quality and physical hoop alignment must be checked on the machine.

## 2. Classic converter and drawing editor improvements

Initial reliability work was delivered through [PR #1](https://github.com/jhoshuac/logo-to-pes/pull/1), followed by advanced classic-editor commits.

- Final stitch export validation checks sewing-field dimensions, including per-part validation for split designs, rather than relying only on artwork bounds. Invalid exports are blocked.
- Added default SE625 machine profile, with larger conventional hoop choices under Other machine. Imported-only designs outside a supported field require explicit handling.
- Strengthened PES parsing and format/command checks; standardized displayed PEC thread order against export mapping. Full newer-PES custom thread chart support is still not guaranteed.
- Added quality reporting (format/size issues, short-stitch warnings, approximate top-thread length and exported thread sequence).
- Added triple running (bean) stitches, per-color stitch mode and angle controls in the converter, global editor fill direction and small-detail preservation, original-artwork preview and explicitly sampled/pinned color preservation.
- Added coverage estimates from classified artwork, later a heatmap, and shaded 2D thread relief.
- Added printable actual-size templates with a 50 mm calibration scale.
- Added tatami, brick and diamond fill offsets; native stroke lettering (uppercase, digits, limited punctuation; single, triple and italic-triple styles); three-stage rectangular appliqué (placement, tack-down, satin border).
- Added editable .embproj files, independent raster-source objects with retained stitch settings, sewing-order controls, SVG outline/running-path import and final needle edits. Classic needle edits apply to the current single-file result and are lost on regeneration.
- Added experimental imported-stitch splitting into horizontal bands with registration marks; this can change sew order and is not physically verified.
- Added regression tests and regenerated both deployable HTML pages from source. Classic tools remain accessible at the original routes.

## 3. Studio V2 architecture and initial workspace

V2 was built on a separate branch (`studio-v2`) over the reliability branch. It uses a versioned object-based data model rather than a single raster canvas. Native ES modules were chosen instead of a framework/build dependency. The existing classic application was retained.

- Editable geometry and transforms in millimetres; validated version-2 project files; undo/redo; blank new sessions.
- Independent shapes, compound polygons/holes, masks, paths, text, appliqué and imported stitch layers; per-object stitch mode, spacing, direction, pull compensation, underlay, pattern and thread color.
- Cached object compilation in a dedicated worker, cancellation, explicit export validation and machine field guard.
- Bilingual editor with object list and sewing order, node editing, dragging, rotation, scaling, design/stitch views, playback, zoom, import and export.
- PNG/JPG/WebP bitmap imports, SVG geometry and PES layers; explicit project saving/reopening. Native V2 runtime has no external package dependency.
- Initial quality inspector, print template, thread estimate and release-gate documentation.
- Introduced 50 synthetic V2 designs, browser automation for Chromium/Firefox/WebKit and independent PES decoding using pyembroidery.

## 4. Advanced professional embroidery tools

- Guided satin rails: independently drawn rails, varying column widths, width-bounded split satin, center/edge/zigzag underlay, anchoring stitches.
- Compound polygon appliqué, contour and crosshatch fills, and preservation of existing tatami/brick/diamond patterns.
- Bézier curve creation and editable handles; bitmap-to-vector contour tracing; filled SVG shapes and supported absolute even-odd compound subpaths. Unsupported SVG constructs are not equivalent to full SVG support.
- Connected-region bitmap import, keeping small islands grouped rather than deliberately dropping them at this stage.
- Adjacent compatible same-color object consolidation without reordering explicit appliqué stops or imported sequences.
- Native uppercase Spanish accents, curved text; later lowercase and custom-baseline lettering.
- Freeze a compiled object into persistent editable needle points; move, insert and delete stitches; Brother nearest-thread matching and shared object settings.
- Printable production worksheets, estimated sewing time and thread use.
- WebGL2 preview from real needle-to-needle segments, instanced rounded threads, depth/light, procedural fabric texture, tilt, rotation, zoom and rayon/matte/metallic finishes; playback and 2D fallback. This is geometric rendering, not calibrated textile physics.
- Multiple selection, persistent group identifiers, group dragging, alignment and horizontal distribution; approximate raster-grid Boolean union, intersection and subtraction (0.12 mm or coarser, not exact Bézier algebra).
- Estimated coverage heatmap on a 0.4 mm grid: missing/different-color regions. Expected coverage excludes open paths, lettering, appliqué and decorative fills. Coverage is heuristic and is not an export score.

## 5. Smart digitization and design variations

- Principal-axis stitch direction, region-size and fabric-based spacing, thin-region classification, pull/underlay defaults and classified-detail recovery.
- Economy, Balanced and Maximum detail variants; economy combines sufficiently similar colors and applies routing. Compare estimated stitch count, thread use/time and coverage, then apply or save a variant.
- Overlap-aware routing prefers nearby/same-color objects without crossing overlapping precedence or explicit stops. Optional covered-fill removal uses a retained overlap margin.
- Reversible proposal previews for fitting/centering to hoop, reducing density, increasing pull, route optimization and smart settings. Changes can be undone.
- Optional contour simplification, radial/spiral/motif/variable-spacing decorative stitches, sparse rectangular knockdown base, triple border, basting outline, explicit-geometry mirroring and 2 × 2 repetition.
- Original lowercase stroke glyphs, Spanish accented text, custom path baselines, reversal of path entry/exit, importable normalized stroke-font packs embedded in projects. This does not constitute a commercial 20-font native satin library.

## 6. Production Center, quick converter and compatibility

Three V2 workspaces now share the modular engine:

| Route | Purpose |
|---|---|
| [`/v2/quick/`](https://jhoshuac.github.io/logo-to-pes/v2/quick/) | Automatic bitmap conversion, three variants, PES/project downloads |
| [`/v2/`](https://jhoshuac.github.io/logo-to-pes/v2/) | Advanced editable embroidery objects and drawing |
| [`/v2/production/`](https://jhoshuac.github.io/logo-to-pes/v2/production/) | Costs, calibration, batch work, inventory and offline access |

The [classic converter](https://jhoshuac.github.io/logo-to-pes/) and [classic drawing editor](https://jhoshuac.github.io/logo-to-pes/draw/) remain available.

- Production calculator accepts stitch count (including reading PES), machine speed, color changes, setup time, hourly costs, materials and target margin; generates a downloadable cost report. Initially COP examples; subsequently made USD-only in both languages and reports, with two decimals. Defaults: $15.00/hour, $3.50 materials, 550 stitches/min, 10-minute setup and 40% margin (editable examples).
- Five downloadable calibration PES/project samplers: density (0.30–0.55 mm), satin width (1–8 mm), pull (0–0.50 mm), lettering (3–10 mm) and color registration. Measurements produce explicit importable fabric profiles. Initial material, needle, stabilizer and thread guidance for cotton, T-shirt, polo, denim, towels and fleece.
- Sequential local batch conversion of up to 15 images, producing a ZIP of individually validated PES/project files and a report. Failed files are reported.
- Manual thread inventory with brand/code/color/spool count, explicit JSON save/open; no verified complete manufacturer catalogs.
- Opt-in offline PWA shell and service worker cache, with disable/clear controls. Uploaded artwork/projects are not cached as user data.
- Explicit classic version-1 project migration to version 2 within limits, reclassifying raster pixels and baking existing stitch transforms. Keep the original project.
- Optional local Python utility `tools/convert_format.py` using pyembroidery for PES to DST, EXP, JEF or VP3; rejects overwrites and checks independently decoded dimensions. These are other-machine formats, not normal SE625 exports; metadata can be lost.
- Quick converter compares three variants using the same worker and validation, and downloads the selected PES or editable project.

## 7. Bug fixes found during CI and user testing

| Problem | Resolution |
|---|---|
| Browser dependencies failed on Ubuntu 26.04 with older Playwright | Pinned CI runner to Ubuntu 24.04 and updated Playwright to 1.66.0 |
| Object properties rejected valid fractional pull compensation (e.g. 0.18 mm) | Changed relevant numeric inputs to allow arbitrary valid steps; regression assertion added |
| Quick converter showed three results but all PES buttons stayed disabled | Clear processing state before rendering, recover from worker errors, ignore stale workers; test consecutive downloads |
| Gray background removal deleted enclosed white in chicken artwork | Four-connected edge background mask before palette classification; transparent preview, manual controls and alpha preservation |
| Chicken outlines appeared broken/pixelated | Higher-resolution import, source-backed flat-color labels, detail preservation, outline-last order and narrow-line stitch treatment |
| Imported art could only be scaled one color at a time | Automatic import grouping, shared proportional transforms and physical sizing |
| V2 lacked familiar classic drawing operations | Restored core drawing, selection, raster editing and group operations (see next section) |

### Background editing and fine artwork fidelity

The shared V2 importer now removes only edge-connected matching background by default when removal is requested, before resampling and palette classification. Existing alpha is respected. The background dialog has original/transparent previews, tolerance, auto removal, connected-region clicks, erase/restore brushes, size, undo/reset, use original/cleaned image and PNG download. Studio opens it during bitmap imports; Quick offers an Edit background button; batch uses safe automatic edge removal. Editing large images is capped at 1600 pixels. Open outlines and cropped subjects can still leak, so inspect the mask.

High-fidelity import tries 640 px, then 480/320 px when the project mask budget requires it. Flat-color artwork avoids destructive morphology; source-supported dark ridges and diagonal connections are retained, masks have padding, dark outline objects sew last and suitable uniformly narrow linework can use unpruned skeleton triple running. Geometry-based width estimation helps prevent treating long outlines as large fills. The chicken source analysis reported improved dark-pixel retention at higher resolution (74.9% → 87.7%); that was an image classification comparison, not an end-to-end or physical sew-out result. A complete new browser rendering and physical chicken sew-out have not been established.

## 8. Classic feature parity and resizing

V2 was initially developed as a separate editor and did not retain every classic interaction. This was a regression in the development approach, not the intended product direction. The user explicitly requested that the new version build on the original rather than remove features.

Restored in the last two implementation commits:

- Imported multi-color artwork automatically groups; select/move/scale/rotate the full artwork, or toggle individual-region editing.
- Selection bounding box with proportional corner handles, exact width/height in mm, ±10% size buttons, ±15° rotation, select all (including Ctrl/Cmd+A), undoable transforms.
- Group-level duplicate/delete, rectangular selection expanding to groups, and separate single-region properties to prevent accidental distortion.
- Freehand pencil (running path) and paintbrush (editable bitmap mask), drawing color, adjustable brush width.
- Bitmap eraser, connected-region bucket fill and eyedropper; clear-all with undo, grid toggle and adjustable playback speed.

Limitations of these restored tools: the eraser edits selected bitmap masks, not vectors; bucket fill creates a separate editable object and refuses regions connected to the hoop edge, so overlap removal may be necessary when recoloring an existing fill; selection is object-based, not an exact pixel lasso. Existing stitch layers remain restricted to 80–120% scaling, whereas editable artwork is redigitized on resizing. V2 should not be considered a full replacement until classic parity is verified.

## 9. Tests, deployment and integration

- Initial reliability work entered through PR #1; V2 was built as PR #2 against the reliability branch. Both were merged, then [PR #3](https://github.com/jhoshuac/logo-to-pes/pull/3) integrated the combined development branch into main (merged in GitHub metadata).
- The USD, background editor, fidelity and classic-parity changes were committed directly to main after integration.
- Classic pages are rebuilt with `python3 src/build.py`; CI verifies generated files have no diff. V2 is served directly from native modules.
- CI on push and PR: Node 22, Python 3.12, Ubuntu 24.04, Playwright cross-browser jobs. Synthetic tests cover engine/PES, background, fidelity, professional geometry, production/calibration and 50 V2 fixtures. Independent pyembroidery decodes those PES fixtures and 20 alternate-format conversions. Browser tests exercise actual downloads, projects, edits, variant comparison, background masks and group resizing. Failed browser artifacts are retained.
- Previously confirmed successful CI for high-fidelity import and first resizing/freehand commit; unit-level group resizing/rotation and enclosed-fill guard assertions also passed.
- [Snapshot CI run](https://github.com/jhoshuac/logo-to-pes/actions/runs/48992269737): completed / success. Jobs: browser: success; engine: success.
- Actual sew-outs on the Brother SE625, user artwork regression fixtures (especially rooster/Taco Arcade/chicken), fabric-specific calibration and multiposition alignment are not certified by automated tests. GitHub Pages live deployment itself was not rechecked for this documentation snapshot.

Local usage: run `python3 -m http.server 8765` and visit `http://localhost:8765/v2/`. Tests: `npm test`; browser tests: `npm install --no-package-lock`, `npx playwright install`, `npm run test:browser`. See [workflow](.github/workflows/test.yml) for independent Python verification and [architecture](v2/ARCHITECTURE.md) for module details.

## 10. Remaining work / release gates

The following are open or only partly implemented, not completed features:

- Classic feature parity: exact freeform/pixel lasso, vector eraser, original 32-typeface gallery and editable text/monogram workflows, import palette review and per-color keep/skip/reclassification, source-backed sharp resizing beyond current masks, classic pan/pinch/wheel and deep zoom, full stitch-type visualization, other classic conveniences (verify against the pre-existing editor before replacing it).
- True semantic artwork recognition and OCR; more robust detail recovery, smooth vector tracing, corner compensation, variable-density optimization and global stitch routing; physical verification of gap/density corrections and tiny detail.
- Independently digitized professional native font library, not merely transformed ordinary fonts or stroke variants; verified manufacturer thread catalogs.
- Full SVG support (relative/nonzero compound paths, complex CSS/paint/gradients, exact Bézier Boolean operations); precise vector editing and broader shape transformations.
- Native browser export of alternate formats; the optional Python converter is not equivalent.
- Multi-position SA434 physical calibration and V2 integration, specialized cap support only for compatible equipment, reliable handling of newer custom PES thread charts.
- Real-world sample sew-outs, original artwork regression fixtures, manual visual/3D checks, accessibility and mobile workflow validation. Automated digital success is necessary but not sufficient.
- Earlier `PENDING.md` and introductory sections of `v2/ARCHITECTURE.md` contain historical statuses from earlier phases. Read later milestones and this snapshot to avoid treating implemented items as entirely absent or partial implementations as finished.

**Development rule going forward:** V2 must become a superset of the classic editor. Preserve existing workflows, add regression coverage before replacing behavior, and verify representative real artwork and physical embroidery before describing the software as production-ready.

## 11. Source map

| Location | Responsibility |
|---|---|
| `src/engine.js`, `src/sim.js` | Shared stitch primitives, PES processing, classic preview |
| `src/template.html`, `src/draw-template.html`, `src/build.py` | Classic source and generation |
| `v2/model.mjs`, `geometry.mjs`, `digitizer.mjs`, `quality.mjs`, `worker.mjs` (inside v2) | Core project, geometry, compilation, validation |
| `v2/professional.mjs`, `smart.mjs`, `coverage.mjs` (inside v2) | Advanced paths, variants, optimization, estimated fidelity |
| `v2/import.mjs`, `background.mjs`, `background-editor.mjs`, `fidelity.mjs` (inside v2) | Import, alpha masks and outline preservation |
| `v2/app.mjs`, `render.mjs`, `object-ops.mjs`, `raster-edit.mjs`, `lang.mjs`, `studio.css` (inside v2) | Editor, rendering, grouping/transforms, drawing and language |
| `v2/thread3d.mjs`, `lettering.mjs`, `fonts.mjs`, `migration.mjs` (inside v2) | 3D, native text, font packs, classic migration |
| `v2/production.mjs`, `v2/production/`, `v2/quick/`, `v2/sw.js` | Production and quick workspaces, offline cache |
| `tests/`, `.github/workflows/test.yml`, `playwright.config.mjs`, `package.json`, `tools/convert_format.py` | Automated verification and optional format tool |

## 12. Complete commit ledger

Oldest to newest, excluding the baseline and this documentation commit. Links point to the exact Git objects, and merge commits are included for traceability. Times are UTC.

| Time (UTC) | Commit | Subject |
|---|---|---|
| 13:44:01 | [`8429c03`](https://github.com/jhoshuac/logo-to-pes/commit/8429c03505c3ac5dfd735b640aa418e680054149) | Validate embroidery exports and add stitch controls and regression tests |
| 13:46:45 | [`381d5ff`](https://github.com/jhoshuac/logo-to-pes/commit/381d5ff183d89cf29e6cb6861c32703020c9525a) | Add machine profile, printable templates and color preservation checks |
| 13:48:41 | [`205f6a8`](https://github.com/jhoshuac/logo-to-pes/commit/205f6a84bc6f8e5678975a7f59bf6279193d292e) | Merge pull request #1 from jhoshuac/embroidery-reliability-and-controls |
| 13:54:59 | [`4d40601`](https://github.com/jhoshuac/logo-to-pes/commit/4d40601c4d277c5e738fdc09698f70cf27fbb9c8) | Implement advanced stitch primitives, native lettering and experimental hoop splitting |
| 13:56:47 | [`a0d4ae5`](https://github.com/jhoshuac/logo-to-pes/commit/a0d4ae5d337830098112d4b53f84c755d78beaa7) | Integrate editable project files, independent objects, vector outlines and needle editing |
| 14:00:38 | [`8c134c6`](https://github.com/jhoshuac/logo-to-pes/commit/8c134c6ee44e329742ea47bd33d07ec4d4db635d) | Add coverage heatmap and thread relief, expand stitch settings and document limitations |
| 14:16:35 | [`f5ccb8c`](https://github.com/jhoshuac/logo-to-pes/commit/f5ccb8c0b94d4f12f7ab3b7815e427b8481fdeb9) | Create V2 modular project model, geometry compiler and machine export validation |
| 14:20:21 | [`e7a8816`](https://github.com/jhoshuac/logo-to-pes/commit/e7a88169c2cae0f225d4b636f6e3fa9270f60dff) | Build bilingual V2 workspace with object tools, import, stitch playback and project persistence |
| 14:21:56 | [`c7f59ab`](https://github.com/jhoshuac/logo-to-pes/commit/c7f59ab22ebf668466b0ee38bc49b5da421d3855) | Add V2 cross-browser CI, independent PES verification and release gates |
| 14:26:43 | [`b6a2660`](https://github.com/jhoshuac/logo-to-pes/commit/b6a2660f41c23880a2de5f6b5c944b9ced3013da) | Pin CI to Ubuntu 24.04 and update Playwright to 1.66.0 |
| 14:30:27 | [`74803b7`](https://github.com/jhoshuac/logo-to-pes/commit/74803b70e44317e050d685793d090f5a034ffe82) | Fix object property form rejecting valid fractional embroidery settings |
| 14:32:25 | [`52b5a8f`](https://github.com/jhoshuac/logo-to-pes/commit/52b5a8f408464d295c959a66516013801e99576a) | Add guided satin, compound applique, vector tracing, contour fills and safe color block optimization |
| 14:35:42 | [`cf890c6`](https://github.com/jhoshuac/logo-to-pes/commit/cf890c634c9531330117c9c739975e52a76cdff3) | Expose advanced stitch tools, vector curves, editable needle points and production worksheets |
| 14:37:01 | [`c8b63ce`](https://github.com/jhoshuac/logo-to-pes/commit/c8b63cee5c58bfc23d7802042ca06e2988a0c48f) | Add connected-region bitmap import, filled SVG geometry, curved and accented native lettering |
| 14:38:55 | [`5991309`](https://github.com/jhoshuac/logo-to-pes/commit/5991309efd84bfa0409d88510972f7cbdde2d977) | Add instanced 3D thread geometry, viewport controls and professional browser regressions |
| 14:40:17 | [`cb80200`](https://github.com/jhoshuac/logo-to-pes/commit/cb80200a11a6373c24f34f53495b5515e9e5ade3) | Add multi-selection, grouping, alignment and approximate Boolean shape operations |
| 14:41:38 | [`ee4503a`](https://github.com/jhoshuac/logo-to-pes/commit/ee4503a9134e041bdc563d48e9aa4ac2d5b1d0a5) | Add generated stitch coverage diagnostics and heatmap overlay |
| 14:47:05 | [`59daa0d`](https://github.com/jhoshuac/logo-to-pes/commit/59daa0d9a7005368b9ddd5b223de6d735b28b5b6) | Add smart design variants, reversible optimization, decorative fills and production calibration |
| 14:48:14 | [`32c1356`](https://github.com/jhoshuac/logo-to-pes/commit/32c13568233ae0399997e1f8d2b230290f9f0aba) | Integrate variant comparison, smart correction previews, detail recovery and production design tools |
| 14:50:35 | [`d234396`](https://github.com/jhoshuac/logo-to-pes/commit/d234396dbef9b6b919424f120e9bab285383c972) | Build bilingual Production Center, calibration profiles, batch ZIP conversion and opt-in offline PWA |
| 14:52:38 | [`31b9fe3`](https://github.com/jhoshuac/logo-to-pes/commit/31b9fe3d8dd8df268c2231b89f58bc1daa442b00) | Add lowercase native glyphs, custom stroke font packs and text on a path |
| 14:54:03 | [`181b279`](https://github.com/jhoshuac/logo-to-pes/commit/181b279424652af053f94e09cf1e2246b2c2e09e) | Add classic project migration, local multi-format conversion and production workflow tests |
| 14:55:28 | [`59b766a`](https://github.com/jhoshuac/logo-to-pes/commit/59b766a2ac813c93eaca9a4abaa2d848995952fc) | Add beginner-friendly V2 quick converter sharing variant compiler and machine checks |
| 14:58:38 | [`06e4baf`](https://github.com/jhoshuac/logo-to-pes/commit/06e4baf39e6c95773ea0bd3f1150727ca4bc969a) | Fix quick converter export buttons after variant completion and worker errors |
| 15:00:15 | [`26242e1`](https://github.com/jhoshuac/logo-to-pes/commit/26242e13d4cac1e613520aea9dee1e4a4e950c26) | Merge pull request #2 from jhoshuac/studio-v2 |
| 15:04:35 | [`ccb606e`](https://github.com/jhoshuac/logo-to-pes/commit/ccb606ea06a4854b0fec33d777689cd2eebac336) | Merge pull request #3 from jhoshuac/embroidery-reliability-and-controls |
| 15:09:23 | [`7561f11`](https://github.com/jhoshuac/logo-to-pes/commit/7561f115bfe87e44de7db021c5d1532021121cb5) | Use USD throughout production cost calculator and reports |
| 15:17:53 | [`9391e97`](https://github.com/jhoshuac/logo-to-pes/commit/9391e972e5a0e1db1faa7da23364b93833964eff) | Add local background mask editor and preserve enclosed colors during bitmap import |
| 15:24:03 | [`cf7feca`](https://github.com/jhoshuac/logo-to-pes/commit/cf7feca456b907dee3c281ac84e65b0d8fccbcc3) | Preserve fine bitmap outlines with high-resolution masks and geometry-aware stitching |
| 15:33:09 | [`80ebeda`](https://github.com/jhoshuac/logo-to-pes/commit/80ebedaccd2cbf87b44444b28bd69ac75a0547c5) | Restore core classic editing workflows and proportional grouped artwork resizing |
| 15:34:50 | [`22cdbb8`](https://github.com/jhoshuac/logo-to-pes/commit/22cdbb889f7c0df049a9c4bf97f5cc933c357e19) | Restore raster editing tools, box selection and whole-group duplicate/delete |

Full comparison: [baseline → snapshot](https://github.com/jhoshuac/logo-to-pes/compare/3d902d32aa10b1b2ca922c68279a10fe7172a739...22cdbb889f7c0df049a9c4bf97f5cc933c357e19).

---

Documentation added after the last recorded implementation commit. No application code is changed by this changelog.

## Follow-up — small hoop and fine satin

Added Brother SA431 / EF61 (nominal 1 × 2.5 in; actual width 60 mm × height 20 mm, [Brother SE625 accessory specifications](https://support.brother.com/g/b/colist.aspx?c=us&cao=hfemba&lang=en&pfs=1&prod=hf_se625eus)) to both classic pages, Studio and Quick. V2 preserves its 100 mm workspace coordinates and shows the smaller centered sewing field; export validates final stitches against the selected field. Fit and bitmap/SVG import respect the smaller field; raw PES is not automatically rescaled. The default remains 100 × 100 mm. Fine satin allows an experimental running-to-satin cutoff of about 0.30 mm rather than 0.50 mm, and maximum automatic satin width is adjustable down to 0.5 mm (1.5 mm preset available). Existing projects retain default behavior. Synthetic 0.4, 0.8 and 1.2 mm columns produced satin; small-hoop export, out-of-field rejection and proportional fit passed isolated compiler checks. Actual small-hoop and fine satin sew-outs remain unverified. Production Center samplers and batch conversion still use the standard hoop.

Implementation commits: [6b0b811](https://github.com/jhoshuac/logo-to-pes/commit/6b0b811af9829a99cd5a449bfe81ee37a85211c4), [53333f4](https://github.com/jhoshuac/logo-to-pes/commit/53333f4eee1a924dfcd366e46c2bb577920c0aa1), followed by regression tests and documentation.

### Startup regression hotfix

Fixed the incorrect `hoopField` named import in `v2/render.mjs` (it belongs to `model.mjs`, not `geometry.mjs`). The error prevented both Studio and Quick from initializing, causing 39 browser regression failures. Added an actual ES module graph linking test for all V2 entrypoints, cross-browser startup smoke coverage and a visible bilingual startup failure/reload message. Updated offline cache version. No hoop or satin functionality removed.

### Cache recovery and startup diagnostics

The startup fix's full CI run passed initialization in all three browsers and 43/45 browser tests overall; only two freehand tests failed. A subsequent user screenshot still showed startup failure on the deployed site (the precise client exception was not available). Added versioned browser module URLs using import maps, app-scoped cache repair at `/v2/recover.html`, diagnostic error details, and fresh offline snapshot requests. The selection-size toolbar stays hidden while drawing, and the freehand test measures the current canvas after each tool selection. No embroidery features removed. Versioned URLs and offline cache manifest must be updated together on future releases.
