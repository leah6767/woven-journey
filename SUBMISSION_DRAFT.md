# Milestone 3 submission draft: Woven Journey

Due: Tuesday 15 December 2026, 23:59 UAE time. Pass or fail.
Fill every [BRACKET] with real information before submitting. Do not submit placeholders or invented testers.

## 1. GitHub repository
[PASTE REPO URL]

## 2. What works and who tested it

**What the working core does today**

Woven Journey turns a visitor's story into a unique, hand-weavable Sadu piece. The visitor gives their name, where they are from, their visit date, the places they visited, the camels they met, up to three interests, and a "home band" (a symbol and two colours they choose). A deterministic algorithm converts this into a symmetric pattern: each place and interest becomes a motif band, each camel becomes a camel motif, the home band uses the visitor's own symbol and colours, the name is woven as a coded signature, and the date picks a seasonal palette. They choose a wall rug or a table runner (clothing comes later) and either order before their visit to collect at the festival (the app shows an order cutoff date) or order at the festival and have it shipped home. The app outputs an image, a row-by-row weaver's chart (CSV), a meaning card for each motif, and a simulated reservation ticket with a weaver-review status timeline. Same inputs, same pattern, every time. 23 automated tests cover this.

**What is simulated:** GPS. The app replays a trail between eight festival stations placed around Madinat Zayed using approximate real coordinates, and a station counts as visited within 40 m. Station positions are placeholders until we have the organisers' site map. Weaving times, the order cutoff buffer, prices and shipping are placeholders until weavers confirm them. Motif meanings are working labels still to be confirmed with partner weavers. No payment or weaver assignment is live.

**Who tested it** (replace with your real log from TESTING.md)

| # | Role | How | Result |
|---|---|---|---|
| 1 | [ROLE] | [in person / video call / live link] | [what they did and said] |
| 2 | [ROLE] | [in person / video call / live link] | [what they did and said] |

**What we learned** (write from the real results)
- [LEARNING 1, e.g. what testers misunderstood]
- [LEARNING 2]
- [WHAT WE CHANGED OR WILL CHANGE]

## 3. Link that shows it working
[LIVE URL, VIDEO LINK, OR PATH TO A PAGE IN THE REPO]

## Pre-submit checklist
- [ ] Repo is public or shared with the judges and contains the code
- [ ] At least 2 testers outside the team, each recorded by role
- [ ] The simulation and placeholders are stated plainly
- [ ] The link opens in a private window
- [ ] Submitted for each track you are in, with its own repo
