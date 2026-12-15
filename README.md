# Woven Journey

A visitor's story, woven in Sadu. They tell us who they are, where they are from, what they love and where they went at the Al Dhafra Festival. An Al Dhafra weaver turns it into a hand-woven wall rug or table runner made only for them.

**Status: Milestone 3 working core (prototype).**

## How the whole project works (draft, to agree with weavers)

1. The visitor enters their name, origin, visit date, places visited, interests and a home symbol with two colours, and sees a live pattern preview.
2. They pick a product (wall rug or table runner; clothing comes later) and one of two ways to get it:
   - **Order before the visit:** collect it at the festival. The app shows an order cutoff date (visit date minus weaving time minus a buffer) and blocks orders after it.
   - **Order at the festival:** it is woven afterwards and shipped to their home.
3. They reserve it. A weaver reviews the design, says what can be woven, and the visitor approves the final design before weaving starts.
4. The weaver hand-weaves it. It is collected or shipped with a card naming the weaver and explaining every motif.
5. The visitor shares photos, which promotes Sadu and Al Dhafra.

Open questions that need answers from weavers and organisers: who owns the app and the designs, what share of each order goes to the weaver, real weaving times and capacity, real prices, shipping and customs, and whether the festival has entry booking to link orders to.

## What works today

- **Inputs:** name, origin, visit date; places visited (tapped, or a simulated GPS walk); camels met; up to 3 interests; a "home band" (one symbol and two colours the visitor picks); a free-text request.
- **Pattern generator (`sadu.js`):** deterministic. The same inputs always give the same pattern.
  - Each place becomes a motif band; each camel becomes a camel motif (up to 9 woven).
  - Each interest becomes a band (falcon, coffee pot, sea and pearl, night sky, book, sport, heart, mountain).
  - The home band uses the visitor's own symbol and colours. The app does not guess anything from a country; a weaver talks with the visitor if they want a traditional pattern from home included.
  - The name is woven as a coded signature, and the visit date picks a seasonal palette.
  - The free-text request does not change the pattern; a weaver reviews it.
- **Products:** wall rug (journey reads top to bottom) and table runner (the same design turned so the journey runs along the table; camels are drawn so they stay upright).
- **Ordering:** the two paths above, with the cutoff date, and a simulated reservation ticket with a status timeline (request received, weaver reviews, visitor approves, weaving, ready or shipped).
- **Outputs:** image (PNG), a weaver's chart (CSV, colour numbers 0 to 6 with a legend), a meaning card, and the order ticket (JSON).
- **Tester feedback form** that saves on the device and can be copied to send to the team.
- **Design:** the interface is built from Sadu itself: woven strips from the real motif tiles, checker edging, a rug hanging from a rod or lying on a table.

## What is simulated or not built yet

- GPS is simulated. Station positions are placeholders around Madinat Zayed (approximate real coordinates).
- **Weaving lead times (45 days wall rug, 30 days runner), the 7-day buffer, prices and shipping are placeholders** and are labelled as such on screen. Weavers must confirm them.
- Motif meanings are working labels to be confirmed with partner weavers.
- No weaver assignment, payment or order backend. Orders and feedback live in the browser only.
- Clothing is not available yet.

## Run it

No build step and no dependencies.

```
python3 -m http.server 8000      # then visit http://localhost:8000
node test.js                     # 23 automated tests
python3 build_single.py          # writes dist/woven-journey.html (one self-contained file)
```

## Share a live link (GitHub Pages)

1. Push this folder to a GitHub repository.
2. Settings, then Pages, then deploy from the `main` branch, root folder.
3. Send testers the `https://<user>.github.io/<repo>/` link.

## Files

| File | Purpose |
|---|---|
| `sadu.js` | Pattern engine, stations, GPS simulation, products, order cutoff |
| `app.js`, `index.html` | The web app |
| `test.js` | 23 automated tests |
| `build_single.py` | Builds `dist/woven-journey.html` |
| `TESTING.md` | Tester script and results log |
| `SUBMISSION_DRAFT.md` | Draft Milestone 3 text, with blanks for real tester results |
