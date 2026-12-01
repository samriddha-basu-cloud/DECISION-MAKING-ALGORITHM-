# Decision Making Algorithms (web)

Rank alternatives with **m-polar fuzzy ELECTRE-I**, **m-polar fuzzy TOPSIS** and **m-polar fuzzy PROMETHEE**, directly in the browser.

This is a web port of the original Windows desktop application (Qt/QML, `DMA.exe`). The algorithms were rewritten in plain JavaScript from the original C++ and checked against a compiled build of it: rankings and scores match on the shipped examples and on 300 randomly generated problems.

Everything runs client-side — there is no server and no data leaves the browser.

## Features

- All three methods, with the same inputs as the desktop app: alternatives, criteria, sub-groups (m), decision makers, weights and (for PROMETHEE) preference functions
- Editable decision matrix with renameable alternatives and criteria; each cell shows its m-polar values as small bars
- Paste a block straight from Excel / Google Sheets into the grid, the headers, the weights or the preference-function box
- One table per decision maker (TOPSIS, PROMETHEE)
- Ranking with score bars, and an outranking graph for ELECTRE-I and PROMETHEE
- Full calculation steps, viewable in the page or downloadable as an HTML file
- Built-in worked examples for each method
- Work auto-saves in the browser; **Copy share link** puts the whole problem into a URL you can send to someone

## Input format

| Method | Cell values | Weights | Extra |
| --- | --- | --- | --- |
| ELECTRE-I | exactly *m* comma-separated numbers | one per criterion, in [0, 1] | — |
| TOPSIS | up to *m* values in [0, 1]; missing values take the cell's largest value | one per **decision maker**, in [0, 1] | multiple decision-maker tables |
| PROMETHEE | exactly *m* values in [0, 1] | one per criterion, in [0, 1] | preference function(s) |

PROMETHEE preference functions (last argument `max` = benefit criterion, `min` = cost criterion), parameters in [0, 1]:

| Function | Meaning |
| --- | --- |
| `LP(u,v,max)` | linear preference |
| `CLP(q,max)` | V-shape (linear up to q) |
| `CCP(σ,max)` | Gaussian |
| `QCP(k,max)` | quasi (step at k) |
| `LCP(l,m,max)` | level |
| `UCP(max)` | usual |

Use one function for all criteria, or one per criterion separated by a double comma, e.g.
`LP(0.02,0.1,max) ,, CLP(0.1,max) ,, UCP(min)`.

## Run locally

No build step. Serve the folder with any static server:

```bash
npm start            # or: python3 -m http.server 3000
```

Then open http://localhost:3000.

```bash
npm test             # algorithm regression tests (Node 18+)
```

## Deploy on Vercel

1. Import this repository at https://vercel.com/new.
2. Leave the framework preset as **Other**, with no build command and the root directory as the output.
3. Deploy. Every push to `main` redeploys automatically.

## Project layout

```
index.html            app shell
css/styles.css        styles
fonts/                self-hosted Schibsted Grotesk (SIL OFL)
js/app.js             UI and state
js/ui/                outranking graph, step rendering
js/core/              the algorithms (no DOM dependencies)
tests/                regression tests against the desktop app's results
desktop/SourceCode/   original Qt/C++ source, for reference
```

## Differences from the desktop app

- PROMETHEE's aggregation step averages the decision-maker tables. The desktop code always divided by 2, so results are identical for two decision makers (as in the shipped example) and correct for any other number.
- The graph is drawn from each method's actual outranking relations (ELECTRE-I: the M matrix; PROMETHEE: pairwise preference) with nodes placed in rank order.
