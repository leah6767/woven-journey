# Woven Journey

A visitor's story, woven in Sadu. They tell us who they are, where they are from, what they love and where they went at the Al Dhafra Festival. An Al Dhafra weaver turns it into a hand-woven wall rug or table runner made only for them.

**Status: final submission (working prototype).**

> **Judges:** start with [`JUDGES.md`](JUDGES.md): how to try it, a data-flow diagram, technical notes, what is new, and what is real versus simulated.

## Try it

- **Live app:** https://leah6767.github.io/woven-journey/
- **Visitor side:** fill in the 7 steps (or open **Demo tools** and fill a sample visitor), watch the Sadu pattern build, then **Send it to a weaver**. Follow it under **My order**.
- **Weaver side:** open **Requests** (under Weaver), load the three sample requests from **Demo tools** (or send your own from the visitor side), pick one, see the cost estimate and the checks, adjust or accept, and send the quote back.
- **Demo video:** three real testers (Redet, Gelila and Iza) using it, with Redet's feedback in her own words: https://drive.google.com/file/d/1CEtasO-agBKopE_jyGR7LdQBM8872iYv/view?usp=sharing

## The problem

Al Sadu, the Bedouin women's weaving craft, is on UNESCO's list of heritage in need of urgent safeguarding. Hundreds of thousands of people visit the Al Dhafra Festival, but very little of that money reaches the weavers, and young people see little future in the craft.

## Who it is for

- **Festival visitors and tourists** who want a souvenir that is truly theirs, not a mass-made one.
- **Al Dhafra's Sadu weavers**, mostly older Bedouin women, who get paid commissions with a clear design, a fair price and an easy way to reply, without needing technical skills.

## How the whole project works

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

## Changes since Milestone 3

- **A weaver side, built for weavers who are not technical.** Each request arrives with the design, the meaning of every band and a row-by-row chart.
- **Cost estimate the weaver controls:** labour (cells per hour), colour changes, materials and finishing, all from rates the weaver sets. Change the hourly rate and the price updates straight away.
- **Checks before saying yes:** timing (can it be ready by the visit), capacity (how many pieces are already on the loom), colours in stock and loom size. A red check comes with a one-click suggestion that fixes it, and shows how the price and time change.
- **Independent verification:** a separate check rebuilds the design from the order data and re-adds the quote, to catch mistakes.
- **Visitor and weaver now talk through the order:** quote, suggested changes, approval with a deposit (simulated), weaving, then ready to collect or shipped. Only the right person can move each step. The visitor's own words are kept with the order.
- **My order** page for the visitor, and a **Demo** panel with sample visitors and sample requests.
- `weaver.js` with 6 new automated tests (29 in total).

## Tested with real users

- **Redet**, an international student from Ethiopia, used the visitor side end to end on camera. She understood the pattern completely and said she would order one. She found the "home band" confusing and suggested calling it "a stripe in your own colours". What would make her buy: knowing exactly what the design will be, with her name and her journey.
- **Gelila** has already been to the festival. She wants a Sadu piece that connects to her own journey.
- **Iza**, a design student, reviewed the weaver side and gave feedback on the cost estimate and the weaving time. She suggested improvements for the AI part and pointed out that weavers may not know AI, so everything must be easy for them.
- **Milestone 3:** five student testers used the live link and found it easy to follow and well designed.
- **What we changed and will change:** the weaver tools use plain rule-based checks and one-click suggestions with no AI to learn. Next we will rename the home band, keep the weaver tools simple and clear, and add AI only as a helper that suggests, never something weavers have to understand. Full notes in `TESTING.md`.

## Who runs it, what it costs, who benefits

- **Who runs it:** a festival or heritage partner hosts the app; weavers receive requests and set their own rates. The app itself runs in any browser and is hosted free on GitHub Pages.
- **What it costs:** the visitor pays the weaver's quote (a deposit first, the rest on completion). Real rates, a platform share, shipping and customs still need to be agreed with weavers and organisers.
- **Who benefits:** weavers earn from commissions beyond the festival days; visitors take home a piece of their own story; Sadu reaches new buyers around the world.

## What is simulated or not built yet

- GPS is simulated. Station positions are placeholders around Madinat Zayed (approximate real coordinates).
- **Weaving lead times (45 days wall rug, 30 days runner), the 7-day buffer, prices and shipping are placeholders** and are labelled as such on screen. Weavers must confirm them.
- Motif meanings are working labels to be confirmed with partner weavers.
- No payment or server yet: orders, quotes and the visitor-weaver messages live in the browser, so the demo shows both sides on one device. The deposit is simulated.
- All weaver rates (hourly rate, cells per hour, materials, finishing, capacity, loom size) are placeholders the weaver edits.
- Clothing is not available yet.

## Run it

No build step and no dependencies.

```
python3 -m http.server 8000      # then visit http://localhost:8000
node test.js                     # 23 pattern tests
node test_weaver.js              # 6 weaver-side tests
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
| `weaver.js` | Weaver side: cost estimate, checks, suggestions, verification, order flow |
| `app.js`, `index.html` | The web app |
| `test.js`, `test_weaver.js` | 29 automated tests |
| `build_single.py` | Builds `dist/woven-journey.html` |
| `TESTING.md` | Real user tests and what we learned |
