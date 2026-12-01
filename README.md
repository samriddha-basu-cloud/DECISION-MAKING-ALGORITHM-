# DMA — Decision Making Algorithms (web)

Web version of the **DMA** desktop application (Qt Quick, Windows): **M-polar fuzzy ELECTRE-1**, **M-polar fuzzy TOPSIS** and **M-polar fuzzy PROMETHEE**.

The interface replicates the desktop app screen for screen — the *Select Method* start screen, the side panel, the spin boxes, weights, the editable decision-matrix table (Prev/Next per decision maker, maximize, copy), the *Solution* box, the footer (*See example*, *Calculate*, *Clear*, *Show Steps*, *Plot Graph*, *Result Only*), the steps view with *Back*/*Save*, the TOPSIS bar chart and the ELECTRE-1 / PROMETHEE force-directed graph window.

The C++ calculations were ported to JavaScript and checked against a compiled build of the original source: the ranking text **and the calculation-steps HTML are byte-for-byte identical** on the shipped examples and on hundreds of random problems.

Everything runs in the browser. There is no server and no data leaves the page.

## Usage notes (same as the desktop app)

| Method | Cell values | Weights |
| --- | --- | --- |
| ELECTRE-1 | exactly *Sub Group* comma-separated numbers | one per criterion, in [0, 1] |
| TOPSIS | up to *Sub Group* values in [0, 1]; missing values take the cell's largest value | one per **decision maker** |
| PROMETHEE | exactly *Sub Group* values in [0, 1] | one per criterion |

PROMETHEE preference functions — pick from the list to insert, or type them: `LP(u,v,max)`, `CLP(q,max)`, `CCP(σ,max)`, `QCP(k,max)`, `LCP(l,m,max)`, `UCP(max)` (use `min` for cost criteria). With *Multiple P.F.* checked, give one function per criterion separated by `,,`.

Keyboard and clipboard behave like the desktop table: Tab / Shift+Tab and ↑ / ↓ move between cells; Ctrl+V pastes a block copied from Excel starting at the current cell (Ctrl+Shift+V pastes it transposed); pasting a column or row into *Weights* converts it to a comma-separated list.

## Run locally

No build step:

```bash
npm start          # or: python3 -m http.server 3000
npm test           # regression tests against the desktop app's output
```

## Deploy

Hosted on Vercel as a static site (framework preset *Other*, no build command). Every push to `main` redeploys.

## Layout

```
index.html, css/, fonts/ (Roboto), icons/   the interface
js/app.js                                  page logic (port of the QML files)
js/core/                                   the algorithms + steps writer (port of the C++)
js/ui/chart.js, js/ui/fdg.js               TOPSIS bar chart, graph window (port of FDGLayout)
tests/                                     tests + steps HTML captured from the desktop build
desktop/SourceCode/                        original Qt/C++ source, for reference
```

## Differences from the desktop app

- PROMETHEE averages the decision-maker tables; the desktop code always divided by 2. Results are identical for 2 decision makers (as in the example).
- When a cell in another decision maker's table is invalid, the page switches to that table before highlighting the cell.
- A few inputs crash the desktop app or make it print uninitialised memory in the steps (e.g. TOPSIS with more sub-groups than decision makers, or PROMETHEE with more criteria than alternatives). The web version keeps going and prints those cells as empty / `0.000`.
