# Woven Journey: for the judges

Everything you need in one place: what to open, how it works, how to run it, what is new, and what is real.

| | |
|---|---|
| **Live app** | https://leah6767.github.io/woven-journey/ |
| **Demo video** (real testers, 6:16) | https://drive.google.com/file/d/1CEtasO-agBKopE_jyGR7LdQBM8872iYv/view |
| **Tests** | `node test.js` (23 pattern tests) and `node test_weaver.js` (6 weaver-side tests): 29 in total |
| **Partnership** | None. We have not worked with an Al Dhafra entity, so we claim no bonus. |

## 1. Try it in 3 minutes

**As a visitor (Design your piece):**
1. Fill in the 7 steps: name, where you are from, visit date, the places you visited in the order you walked (tap them, or run the simulated GPS walk), camels met, up to 3 interests, and a home stripe (a symbol and two colours). To skip typing, open **Demo tools** at the bottom and fill a sample visitor.
2. Watch the Sadu pattern build. Every band is explained on the meaning card, and your name is woven in as a coded signature.
3. Choose a **wall rug** or **table runner**, and order **before your visit** (the app shows the order cutoff date) or **at the festival** with home shipping. Press **Send it to a weaver**.
4. Follow it under **My order**.

**As a weaver (Requests):**
1. Open **Requests**. Your request is there; you can also load three sample requests from **Demo tools**.
2. Open one. You see the design, the meaning of every band, the row-by-row weaving chart (download as CSV) and a **cost estimate** built from your own rates. Change the hourly rate and the price updates.
3. Read the **checks**: timing, capacity, colours in stock, loom size, and the visitor's request. A red check comes with a **one-click suggestion** that fixes it, showing how price and time change.
4. Read the **automatic verification** (5 checks), then send the quote. Back as the visitor, approve it under **My order**.

## 2. How it works

### Data flow

```mermaid
flowchart LR
  subgraph Visitor
    J[Journey<br/>name, origin, date, places in order,<br/>camels, interests, home stripe]
    G[(GPS walk<br/>simulated)] -->|detectVisits| J
  end
  J -->|generate, sadu.js| P[Pattern<br/>grid of colour cells + bands with meanings]
  P --> L[layout<br/>wall rug or table runner]
  L --> O[Order ticket<br/>journey, product, path, patternHash]
  O --> R[Weaver: Requests]
  R --> M[metricsFor + estimate<br/>cells, colour changes, hours, price]
  R --> E[evaluate<br/>timing, capacity, colours, size, request]
  E --> S[suggest<br/>one-click fixes, with new price and time]
  O --> V[verifyTicket<br/>rebuild pattern from order data and compare]
  M --> Q[Quote]
  Q -->|canTransition| F[Order flow<br/>submitted, quoted, approved, weaving, ready]
  F --> MO[My order: visitor]
```

### How a pattern is made (`sadu.js`, `generate`, line 247)

1. All the journey details are joined into one seed. The seed drives a seeded random generator (`xmur3` + `mulberry32`), so the **same journey always gives the same pattern**, and a different journey gives a different one.
2. The pattern is built as rows of colour cells, 45 cells wide, with each value a palette index:
   - a border;
   - one **motif band per place visited**, in the order walked (festival gate = steps, souq = cross, majlis tent = tent, dune viewpoint = dune…);
   - one camel motif per camel met (up to 9 woven; the card shows the true count);
   - one band per interest;
   - the **home stripe** in the visitor's own two colours;
   - the visitor's **name woven in Sadu code**: a 3×5 glyph per letter (`glyphFor`, line 241).
3. The visit date picks a seasonal palette from the Sadu base colours (`seasonOf`). Border and place bands are left-right symmetric, like traditional Sadu.
4. `layout` turns the grid for a table runner, and `toChartCSV` writes the weaver's row-by-row chart. `patternHash` is a fingerprint of the final pattern.

### How the weaver side works (`weaver.js`)

- **Estimate** (`estimate`, line 51): weaving labour = cells ÷ cells per hour × hourly rate; colour changes × seconds per change; wool per 1,000 cells; a finishing fee. It is rounded to 5 AED, and a deposit percentage is applied. Every rate is the weaver's own, set in her profile.
- **Checks** (`evaluate`, line 84): whether it can be ready in time for the visit (her queue plus hours per day), capacity (pieces already on the loom), colours in stock, loom width and length, and whether the visitor's written request needs a decision.
- **Suggestions** (`suggest`, line 139): for each failed check, a concrete change (swap an out-of-stock colour for the closest one she has, make it the other product, or leave out some bands so it is ready in time). Each one is re-evaluated, so she sees the new price and time before choosing.
- **Verification** (`verifyTicket`, line 195): a separate check rebuilds the pattern from the order data and compares its fingerprint. It also confirms the chart has every row and colour, the visitor's own words were kept, the product and delivery are valid, and the quote lines add up.
- **Order flow** (`FLOW` / `canTransition`, line 231): only the right person can move each step. The weaver quotes or proposes changes; the visitor approves; the weaver weaves and marks it ready.

### How the data is stored

The app runs entirely in the browser; there is no server. Orders, the weaver profile and feedback are saved in `localStorage` (`wj2_orders`, `wj2_weaver`, `wj2_feedback`). Two tabs update each other live, so a judge can play visitor in one tab and weaver in another.

```text
order ticket
├── id (WJ-<pattern fingerprint>-<suffix>), createdAt, status, history [{ at, who, status, text }]
├── visitor  { name, origin, contact }
├── journey  { name, origin, date, stops[], camels, interests[], home { symbol, c1, c2 }, request }
├── product  wall | runner        path  before | festival        deliver, orderCutoff
├── patternHash, requestOriginal  (fingerprint of the pattern; the visitor's own words)
└── quote    { lines [{ label, amount, detail }], total, deposit, currency } · proposal · decline
```

## 3. Technical notes

| File | What it does |
|---|---|
| `sadu.js` | Pattern engine with no user interface: motifs and their meanings, festival stations with coordinates, simulated GPS walk (`simulateTrail`, `detectVisits`, line 121–147), `generate`, `layout`, `toChartCSV`, `patternHash`, order cutoff (`orderWindow`, line 210). Runs in the browser and in Node. |
| `weaver.js` | Weaver side with no user interface: `defaultProfile`, `metricsFor`, `estimate`, `schedule`, `evaluate`, `suggest`, `verifyTicket`, order `FLOW`. |
| `app.js` | The app: visitor steps, pattern canvas and PNG download, My order, Requests, weaver detail, Demo tools. Routing with `#visitor`, `#orders`, `#weaver`. |
| `index.html` | Layout and styles. |
| `test.js`, `test_weaver.js` | 29 automated tests: same journey gives the same pattern; different journeys give different ones; every row is exactly 45 valid cells; bands are symmetric; the estimate adds up; checks cover timing, capacity, colours, size and request; a changed design fails verification; only the right person can move an order. |
| `build_single.py` | Builds `dist/woven-journey.html`, the whole app in one file. |

**Run it yourself:**

```bash
git clone https://github.com/leah6767/woven-journey.git && cd woven-journey
node test.js && node test_weaver.js   # 29 tests, needs Node 16+
python3 -m http.server 8000           # then open http://localhost:8000
python3 build_single.py               # optional: rebuild dist/woven-journey.html
```

No install and no build step: it is plain HTML, CSS and JavaScript with no frameworks or dependencies.

## 4. What is new

- **Your visit becomes the design.** Souvenirs are mass-made; here the places you walked, in order, the camels you met, your interests, your home colours and your name **are** the pattern. It is deterministic, so a visitor can trust that what they approve is exactly what is woven. See `generate` in `sadu.js`.
- **Your name woven in Sadu code.** Each letter becomes a small 3×5 Sadu-style glyph, a signature only that visitor has. See `glyphFor` in `sadu.js`.
- **A weaver tool built for weavers who are not technical.** Instead of a marketplace listing, the weaver gets the chart, a price from her own rates, plain checks and one-click fixes, with no AI to learn. Our tester Iza warned that weavers may not know AI, so the checks are simple rules. See `evaluate` and `suggest` in `weaver.js`.
- **Independent verification of every order.** The design is rebuilt from the order data and fingerprinted, so a wrong chart or a changed design is caught before weaving starts. See `verifyTicket` in `weaver.js`.

## 5. What is real and what is not

| Part | Status |
|---|---|
| Visitor side: journey, pattern, meaning card, PNG and chart download, ordering paths | **Live and working** at the link above |
| Weaver side: requests, estimate, checks, suggestions, verification, order flow | **Live and working** |
| Pattern engine and weaver logic | **Tested** (29 automated tests) |
| GPS | **Simulated:** stations placed around Madinat Zayed with approximate coordinates |
| Weaver rates, capacity, colours in stock, prices, lead times, shipping | **Placeholders,** editable by the weaver, to agree with real Al Dhafra weavers |
| Motif meanings | **Working labels,** to confirm with weavers |
| Payment and deposit | **Simulated:** no money moves |
| Server and accounts | **Not built:** orders live in the browser, so visitor and weaver are shown on one device |
| Sample requests in Demo tools | **Sample data,** clearly labelled |
| User testing | **Real:** Redet, Gelila and Iza (filmed in the demo video), and 5 students at Milestone 3 (`TESTING.md`) |

## 6. History of the work

The repository history shows the project growing from Check-in 2 (first page) through Milestone 3 (pattern engine, ordering, feedback form, 23 tests) to the final version (weaver side, estimate, checks, verification, order flow, 6 more tests). See the README section **Changes since Milestone 3**.
