# Image to PES

Turn a flat logo into a `.pes` embroidery file for Brother and Baby Lock machines, right in your browser. Nothing is uploaded anywhere: the image is processed on your own device.

**Use it:**
- Convert a logo: https://jhoshuac.github.io/logo-to-pes/
- Draw your own design: https://jhoshuac.github.io/logo-to-pes/draw/

## How to use

1. Choose a logo image (PNG or JPG). Flat logos with a few solid colors work best.
2. Pick your hoop and the size of the design.
3. For each color, choose **Stitch** or **Fabric** (Fabric means the fabric shows through and that color is skipped). Change the thread colors if you like. The page shows the name your machine will use for each color.
4. Under **Background**, choose whether to remove the background (the default; darker or lighter shades of it, like drop shadows and soft edges, go with it), remove it but keep that color where it appears inside the logo, or keep it and stitch it like a patch. **Tap to remove** lets you tap any area in the preview to take it out; **Restore removed areas** brings them back.
5. Under **Fabric and stitches**, pick what you're stitching on (cotton, T-shirt, polo, denim, towel, fleece). That sets the density, pull compensation and underlay, and shows a stabilizer tip. Fine-tune the **stitch density** if needed, untick **Sew narrow parts in satin** to fill everything with the same flat stitch (thin lines can look rough as fill), and tick **Basting box** to sew a removable box first that holds the fabric and stabilizer. **Thicken thin lines** (off by default) makes every line at least 1 mm wide. Without it, lines are sewn as thin as they are drawn: narrow satin down to about 0.7 mm, and a fine running stitch for hair lines. Outlines are sewn last, on top of the fills, and empty margins around the picture are trimmed so the design fills the hoop.
6. Check the stitch preview, then press **Download .pes**. To change the logo first (add text, erase or move parts), press **Edit this logo in the drawing editor**.
7. Copy the `.pes` file to a USB stick and load it on the machine.

Every visit starts blank. Nothing you upload or draw is saved.

Sew a test on scrap fabric with stabilizer before the real garment.

## Draw your own design

The drawing page works like a simple paint program sized to the hoop: select, brush, eraser, line, box, circle, fill and text, in Brother thread colors, with a 10 mm grid. To move something, use **Move** and drag it: text, pictures and monograms move as one piece, even after **Done**, and other drawings move together with whatever is a few millimeters away. **Select** (drag a box, then drag inside it) picks an exact area. With the Text tool, a text bar under the hoop sets the font, letter size and shape (straight or arched). New text stays selected after you press Enter: drag it, and change its words, font, size, shape or thread color, and it's redrawn sharp each time. Press **Done** to put it down. **Open .pes** brings in an existing embroidery file. Its stitches stay exactly as they are; you can move, rotate and flip it (resizing works only a little, about 80–120%, because stitches aren't recalculated) and add a name or shapes, then save everything as one .pes. **Image** brings a picture or logo into the drawing in thread colors, with its background (and the background's shades) left out. While it's still selected, a **Picture** panel under the hoop lets you tap each color to sew it or leave it out, change the number of colors (up to 12), keep the background color where it sits inside the design (white sparkles or highlights on a white background), and turn **Thicken thin lines** on or off; resizing it with − / + redraws it from the original picture so details stay sharp. Press **Done** to put it down. **Remove background** clears the background around the selection (or around the whole drawing), and **Erase area** removes whatever connected area you tap. Arrow keys nudge a selection and Delete removes it; the selection bar can also rotate (15° steps), flip and resize it. There are 32 fonts in four groups (Classic, Script, Sport & vintage, Fun & storybook), all free for commercial use (Open Font License or Apache 2.0); **See all fonts** shows your words in every font, and each one lists its smallest sewable letter height. The **Text and monograms** panel also has a 3-letter monogram builder. Set the stitch density, press **Make stitches** to see the stitches, then **Download .pes**. Lines thinner than 1 mm and letters under 5 mm tall are hard to sew. **Clear all** empties the hoop in one tap (Undo brings it back). **Zoom** with the − / + buttons, Ctrl + scroll wheel, a trackpad pinch, or two fingers on a phone; **Fit** shows the whole hoop. In the Stitches view you can zoom up to 3200% to see each stitch and its needle points, with a scale bar in the corner. **Watch it sew** (both pages, only when you press it) replays the design in the order the machine sews it: the needle moves, each thread color appears in turn, it stops at every thread change and shows the jump threads you'll need to cut. Pick the speed, drag the slider to any point, or press **Show finished**. Drag to move around (in the drawing, hold Space and drag, or use two fingers). Every visit starts with a blank page, so download the `.pes` before closing it.

## Cómo usarlo (Español)

1. Elige la imagen del logo (PNG o JPG). Funcionan mejor los logos planos con pocos colores sólidos.
2. Elige el bastidor y el tamaño del diseño.
3. Para cada color, elige **Bordar** o **Tela** (Tela significa que se ve la tela y ese color no se borda).
4. Ajusta la **densidad de puntada**. Si la tela se ve entre las puntadas, muévela hacia Más densa.
5. Revisa la vista previa y pulsa **Descargar .pes**.
6. Copia el archivo `.pes` a una memoria USB y cárgalo en la máquina.

Cada visita empieza en blanco. No se guarda nada de lo que subes o dibujas.

Para dibujar tu propio diseño, abre https://jhoshuac.github.io/logo-to-pes/draw/ (seleccionar, pincel, borrador, línea, caja, círculo, relleno y texto). Para mover algo, usa **Seleccionar**: arrastra un recuadro alrededor y luego arrastra dentro del recuadro. Pulsa **Crear puntadas** y luego **Descargar .pes**. Al traer una imagen con **Imagen**, el fondo y sus sombras quedan fuera; mientras sigue seleccionada, el panel **Imagen** deja tocar cada color para bordarlo o dejarlo fuera, y **Engrosar líneas finas** ensancha las líneas de menos de 1 mm para que se borden. Para acercar, usa los botones − / +, Ctrl + rueda del ratón o pellizca con dos dedos; **Ajustar** muestra todo el bastidor. En la vista de Puntadas puedes acercar hasta 3200% para ver cada puntada.

Features still to come are listed in [PENDING.md](PENDING.md).

## How it works

- Colors are found automatically, then each color area is turned into stitches: wide areas get a tatami fill with underlay, narrow parts (lines, lettering, feather tips) get satin columns.
- The `.pes` file starts the design at its top-left corner, which Brother machines such as the SE625 expect.
- The file layout matches a `.pes` file confirmed to load and sew on a Brother SE625 with a 4×4 in hoop.

## Files

- `index.html`: the whole site in one file (what GitHub Pages serves).
- `src/engine.js`: the stitch engine (color separation, fills, satins, PES writer).
- `draw/index.html`: the drawing tool, also one file.
- `src/template.html`, `src/draw-template.html`: the two pages before the engine is inlined.
- `src/build.py`: rebuilds both pages from the files in `src/` (`python3 src/build.py`).

## Multi-position hoop (bigger designs on the SE625)

Pick **4 × 6¾ in multi-position (SA434)** as the hoop, on either page. Designs can be up to 90 × 162 mm. When you download, the design is split into parts, one .pes file per hoop position (top, middle, bottom), cut around the shapes where possible. You get a .zip with the numbered files and a HOW TO SEW.txt:

1. Hoop the fabric once. Don't unhoop it until every part is sewn.
2. Attach the hoop at the position named in the file (top is the end of the hoop toward the back of the machine) and sew it.
3. Move the hoop to the next position and sew the next file, in number order.
4. Each part starts with two gray placement lines down its sides. They make the machine place the part exactly, and each part's lines run along the last part's lines as a check. Pull them out at the end.

## Stitch types

Tick **Show stitch types** under the preview (on either page) to color every stitch by its type instead of its thread, with a key and stitch counts:

- **Fill** (blue): rows of short stitches for wide areas.
- **Satin** (orange): long side-to-side stitches for columns, outlines and small dots.
- **Running** (green): a single line of stitches, used for lines thinner than about 0.5 mm.
- **Underlay** (gray): sewn first under satin and fill to hold the fabric; hidden in the end.
- **Lock** (red): tiny stitches that lock the thread where it starts and stops.
- **Basting** (dark gray): basting box and placement lines, pulled out afterwards.

While **Watch it sew** plays, the line under the preview also says which type is being sewn. Designs opened from a .pes file don't carry stitch types, so they show as "From .pes file".


## Export quality checks and stitch controls / Control de calidad y puntadas

- Downloads are blocked when final stitches exceed the selected sewing field, including each multi-position part. Imported-only multi-position designs that do not fit one 100 × 100 mm field must be repositioned or split manually; automatic splitting of imported stitch layers is not implemented.
- The quality panel reports format/size errors, short-stitch warnings, approximate top-thread stitch length and the actual PEC color sequence. Multi-position alignment still needs a real sew-out.
- Both pages offer triple running stitches on thin paths. The editor offers global fill direction and small-color preservation. On the image page, expand a color's stitch settings to choose fill or triple running and set its fill angle. Open the original image and click a missing color to add it to the palette. Automatic pixel classification and minimum sewable detail still apply.

- Se bloquea la descarga si las puntadas finales superan el campo de bordado seleccionado, incluso en cada parte del bastidor multiposición. Los diseños PES importados que no caben en 100 × 100 mm deben dividirse manualmente.
- El control de calidad muestra errores de tamaño y formato, avisos de puntadas cortas, longitud aproximada de hilo superior y secuencia real de colores PEC. Falta verificar físicamente el bastidor multiposición.
- Ambas páginas ofrecen puntada triple en líneas finas. El editor permite elegir el ángulo del relleno y conservar colores pequeños. En la página de imágenes, los ajustes de cada color permiten elegir relleno o puntada triple y el ángulo. Abre la imagen original y toca un color faltante para añadirlo a la paleta.

Run the regression tests with `node tests/engine.test.js` and rebuild with `python3 src/build.py`.

Both pages default to the Brother SE625 profile; larger hoops require selecting Other machine. Use Print actual-size template and verify the 50 mm scale on the paper. For a design on the image page, the coverage estimate compares visible stitches to the processed color mask (not the untouched source); it is a heuristic, not a physical sew-out. Explicitly sampled colors are protected from fringe removal, though very small details may still be unsewable.

Ambas páginas usan la Brother SE625 por defecto. Para bastidores más grandes selecciona Otra máquina. Imprime la plantilla a tamaño real y verifica la escala de 50 mm. La cobertura estimada compara las puntadas visibles con la máscara de colores procesada; no sustituye una prueba de bordado real.

## Advanced embroidery studio / Estudio de bordado avanzado

On Draw to PES, open Advanced embroidery studio. Save/Open project explicitly downloads or reads an editable .embproj file (nothing is automatically saved). Select a drawing area and Create object to convert it into a separate movable stitch layer. Its source pixels and settings are retained for Apply settings; choose fill, automatic satin, triple running, fill angle, spacing, underlay and tatami/brick/diamond stitch offsets. Reorder the layers before generating stitches. Native lettering includes one original stroke alphabet with single, triple and italic-triple styles (uppercase A–Z, digits and limited punctuation). Rectangular appliqué has three thread stops: placement, tack-down, satin. SVG outline import converts supported geometry to running paths, not filled vector shapes. Needle editing is limited to the current single-file result and is lost when stitches are regenerated. The optional imported-layer split clips stitch segments into horizontal bands with placement marks; it changes the global sew order and is experimental. The converter has an original-image coverage heatmap based on nearest palette classification, and both pages offer shaded thread preview (2D, not a physical 3D simulation).

En Dibujar a PES abre Estudio de bordado avanzado. Guarda o abre archivos .embproj manualmente. Selecciona un área para crear una capa de bordado independiente con ángulo, separación, base y patrón de relleno; cambia sus ajustes y orden de costura. Hay letras nativas de trazo sencillo, triple y cursiva triple, aplicación rectangular de tres pasos, contornos SVG, edición de puntos de aguja y división experimental de capas importadas. El mapa de cobertura y el relieve del hilo son estimaciones; prueba siempre en tela de descarte.

## Studio V2 (development preview)

A separate object-based workspace is available in this development branch at `/v2/`. It does not replace the existing converter or drawing editor. Serve the repository locally with `python3 -m http.server 8765` and open http://localhost:8765/v2/. See [architecture and tests](v2/ARCHITECTURE.md). The V2 workspace defaults to Brother SE625 (100 × 100 mm), and all artwork stays on the device. Project files are explicitly saved and reopened; every new visit is blank. This is not yet a physically verified production release.

El estudio V2 se abre en `/v2/` en esta rama de desarrollo. No reemplaza el convertidor ni el editor clásico. Los proyectos se guardan y abren manualmente; cada visita comienza en blanco. Solo se admite el campo de 100 × 100 mm de la Brother SE625. Falta validar el bordado real.

### Professional tools (V2)

Use the guided satin and Bézier tools to draw paths, trace a bitmap mask to vector contours, convert a shape to appliqué, or freeze a compiled object to persistently editable needle points. New fill patterns, region import, accented curved lettering, 3D thread geometry preview and production worksheets are available. Digital checks do not replace physical sew-outs.

### Production Center
Open `/v2/production/` on the V2 branch for batch logo conversion, embroidery pricing, downloadable calibration samplers, fabric profiles, thread inventory and opt-in offline access. All project and inventory files are explicitly downloaded or imported; no automatic user-data storage.

Optional formats: `pip install pyembroidery` then `python tools/convert_format.py design.pes design.dst` (or `.exp`, `.jef`, `.vp3`). The utility runs locally, refuses overwrites, and decodes the result to check geometry. These formats are not the Studio's normal SE625 export; check the actual target machine and thread order.

V2 has three dedicated workspaces: `/v2/quick/` (automatic variant comparison), `/v2/` (Embroidery Studio), and `/v2/production/` (calibration, inventory and production). The original converter and editor remain available.
