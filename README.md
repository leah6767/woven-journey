# Woven Journey

**Tatweer Hackathon Edition 2 · Track 2: Community**

Your visit to Al Dhafra, turned into a hand-woven Sadu rug.

## The problem
Al Sadu, the Bedouin women's weaving craft, is on UNESCO's list of intangible heritage in need of urgent safeguarding. Hundreds of thousands of people visit Liwa Festival every year, but almost none of that money reaches the weavers, and young people see no future in the craft.

## The solution
1. At the festival, the app records the visitor's journey: places visited, camels seen, the date and their name.
2. A generator turns that journey into a unique Sadu pattern. Each band is a traditional motif with a meaning (camel, dune, palm, tent, stars), so the rug tells the story of the visit.
3. The visitor orders it and an Al Dhafra weaver hand-weaves it. It arrives at their home weeks later with a card naming the weaver and explaining each motif.

## Who gains
- **Weavers:** paid commissions for older women weavers.
- **Young people from the region:** paid work as pattern designers, photographers and apprentice weavers.
- **The craft:** a reason to survive, and sales that continue after visitors leave.

## What's in this repo (Check-in 2)
`index.html` is a working prototype of the pattern generator. Open it in any browser. Enter a name, date, camels seen and places visited, and it weaves the pattern and writes the story card.

How the journey maps to the rug:
| Journey data | Woven as |
|---|---|
| Date | Diamond "eyes" in the border (one per day of the month) plus ochre threads for the month |
| Name | A central chain of diamonds, one per letter |
| Camels seen | That number of camels in the camel band |
| Places visited | One motif band per place: dunes, palms, tent, stars, water |

Motif meanings are working labels and will be checked with Al Dhafra weavers.

## Plan
**By 15 Dec (Milestone 3: working core):**
- Talk to 2–3 Al Dhafra weavers, check the motif meanings with them, and agree on price and turnaround.
- Add an order/pre-order page.
- Test with at least 2 real people: they enter their visit, see their pattern, and say whether they would pay.

**By 19 Dec (final):**
- Working MVP, signed-up weavers and pre-order/deposit evidence.
- Live demo: generate a pattern on stage from a judge's own "visit".
