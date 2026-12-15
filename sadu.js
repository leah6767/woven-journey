/* Woven Journey — pattern engine.
 * Pure functions, no DOM. Works in the browser (window.Sadu) and Node (require).
 * A "journey" is: { name, origin, date: 'YYYY-MM-DD', stops: [stationId...], camels: int,
 *                    interests: [motifKey...] (max 3), home: { symbol, c1, c2 } | null, request: string }
 * generate(journey) -> { W, H, grid: number[][], palette, bands, seed }
 * The same journey always produces the same pattern.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sadu = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 45;            // rug width in cells (odd, so there is a centre column)
  const C = (W - 1) / 2;   // centre column

  /* ---------- seeded randomness ---------- */
  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- motifs ----------
   * Tiles: '#' = main colour, '+' = second colour, '.' = ground.
   * Tile widths are odd and symmetric so the rug mirrors cleanly around the centre.
   * Meanings are WORKING LABELS for the prototype, to be validated with partner weavers. */
  const MOTIFS = {
    steps:   { p: 9, name: 'Steps', meaning: 'Arrival: the first steps into the festival.', tile: [
      '....#....', '....#....', '..#####..', '..#####..', '#########'] },
    chevron: { p: 7, name: 'Chevron', meaning: 'Journey: a caravan on the move.', tile: [
      '...#...', '..###..', '.##+##.', '##+.+##', '#.....#'] },
    diamond: { p: 9, name: 'Diamond', meaning: 'Beauty and protection: a watchful eye.', tile: [
      '....#....', '...###...', '..##+##..', '.##+++##.', '##+++++##', '.##+++##.', '..##+##..', '...###...', '....#....'] },
    saw:     { p: 9, name: 'Saw-tooth', meaning: 'Heritage: the teeth of an old pattern, passed down.', tile: [
      '....#....', '...#+#...', '..#+++#..', '.#+++++#.', '#########'] },
    cross:   { p: 7, name: 'Crossing', meaning: 'Meeting: where paths cross at the souq.', tile: [
      '...#...', '...#...', '...+...', '###+###', '...+...', '...#...', '...#...'] },
    tent:    { p: 11, name: 'Tent', meaning: 'Shelter and welcome: the majlis tent.', tile: [
      '.....#.....', '....###....', '...##+##...', '..##+++##..', '.##+++++##.', '###########'] },
    palm:    { p: 9, name: 'Palm', meaning: 'Life and abundance: the date palm.', tile: [
      '....#....', '..#.#.#..', '...###...', '..#.#.#..', '....#....', '....#....', '....#....', '....#....', '...###...'] },
    dune:    { p: 9, name: 'Dune ridge', meaning: 'The horizon: the dunes of Al Dhafra.', tile: [
      '...###...', '..#...#..', '.#.....#.', '#.......#'] },
    // ---- interests (visitor-chosen). Working labels, to be confirmed with weavers. ----
    falcon:  { interest: true, p: 11, name: 'Falcon', meaning: 'Freedom and sharp vision: the falcon.', tile: [
      '.....#.....', '....###....', '.##.###.##.', '##..###..##', '#...###...#', '....#.#....', '...##.##...'] },
    dallah:  { interest: true, p: 9, name: 'Coffee pot', meaning: 'Hospitality: the dallah, the coffee pot.', tile: [
      '....#....', '...###...', '...#+#...', '..#####..', '.#######.', '.###+###.', '.#######.', '..#####..', '.#######.'] },
    sea:     { interest: true, p: 9, name: 'Sea and pearl', meaning: 'The sea and its pearls.', tile: [
      '....#....', '...#+#...', '....#....', '.........', '#.#.#.#.#'] },
    stars:   { interest: true, p: 7, name: 'Night sky', meaning: 'The night sky over the desert.', tile: [
      '...#...', '...#...', '.#.#.#.', '#######', '.#.#.#.', '...#...', '...#...'] },
    book:    { interest: true, p: 9, name: 'Book', meaning: 'Learning and stories.', tile: [
      '.##...##.', '#..#.#..#', '#..#.#..#', '#..#.#..#', '.#######.'] },
    sport:   { interest: true, p: 9, name: 'Sport', meaning: 'Play and team spirit.', tile: [
      '...###...', '.##...##.', '.#..+..#.', '#..+++..#', '#.+++++.#', '#..+++..#', '.#..+..#.', '.##...##.', '...###...'] },
    heart:   { interest: true, p: 9, name: 'Heart', meaning: 'Family and love.', tile: [
      '.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...'] },
    mountain:{ interest: true, p: 11, name: 'Mountain', meaning: 'Mountains and high places.', tile: [
      '.....#.....', '....#.#....', '..#.#.#.#..', '.#.......#.', '#.........#'] }
  };

  // One camel (13 wide, 9 tall), facing right. Placed individually, not tiled.
  const CAMEL = [
    '....##.......',
    '...####..##..',
    '..######.###.',
    '.#########.#.',
    '.##########..',
    '.##########..',
    '.#.#....#.#..',
    '.#.#....#.#..',
    '.#.#....#.#..'];

  /* ---------- festival stations ----------
   * Origin = Madinat Zayed (approx. 23.6556 N, 53.7058 E), home of the Al Dhafra Festival.
   * Offsets are in metres east (dx) / north (dy) and are PLACEHOLDERS for the simulation;
   * replace with surveyed positions when the organisers share a site map. */
  const ORIGIN = { lat: 23.6556, lon: 53.7058 };
  const M_PER_DEG_LAT = 111320;
  const M_PER_DEG_LON = 111320 * Math.cos(ORIGIN.lat * Math.PI / 180);
  const STATIONS = [
    { id: 'gate',     label: 'Festival gate',        dx:    0, dy: -300, motif: 'steps' },
    { id: 'parade',   label: 'Camel parade ground',  dx:  250, dy: -100, motif: 'chevron', camels: true },
    { id: 'beauty',   label: 'Camel beauty contest', dx:  300, dy:  150, motif: 'diamond', camels: true },
    { id: 'heritage', label: 'Heritage village',     dx: -200, dy:  100, motif: 'saw' },
    { id: 'souq',     label: 'Handicraft souq',      dx: -300, dy: -100, motif: 'cross' },
    { id: 'majlis',   label: 'Bedouin majlis tent',  dx:    0, dy:  250, motif: 'tent' },
    { id: 'palms',    label: 'Date palm grove',      dx: -100, dy:  350, motif: 'palm' },
    { id: 'dunes',    label: 'Dune viewpoint',       dx:  400, dy:  400, motif: 'dune' }
  ].map(s => Object.assign(s, {
    lat: ORIGIN.lat + s.dy / M_PER_DEG_LAT,
    lon: ORIGIN.lon + s.dx / M_PER_DEG_LON
  }));
  const STATION_BY_ID = Object.fromEntries(STATIONS.map(s => [s.id, s]));

  /* ---------- geo simulation ---------- */
  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000, r = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  // Straight-line GPS-style trail through the given station ids, one point about every stepM metres.
  function simulateTrail(ids, stepM) {
    stepM = stepM || 12;
    const pts = [];
    for (let i = 0; i < ids.length - 1; i++) {
      const a = STATION_BY_ID[ids[i]], b = STATION_BY_ID[ids[i + 1]];
      const n = Math.max(1, Math.round(haversine(a.lat, a.lon, b.lat, b.lon) / stepM));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        pts.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });
      }
    }
    const last = STATION_BY_ID[ids[ids.length - 1]];
    pts.push({ lat: last.lat, lon: last.lon });
    return pts;
  }
  // Which station (if any) is within radiusM of this GPS point?
  function stationAt(pt, radiusM) {
    radiusM = radiusM || 40;
    let best = null, bestD = Infinity;
    for (const s of STATIONS) {
      const d = haversine(pt.lat, pt.lon, s.lat, s.lon);
      if (d <= radiusM && d < bestD) { best = s; bestD = d; }
    }
    return best;
  }
  // Ordered list of distinct stations a trail enters.
  function detectVisits(trail, radiusM) {
    const seen = [];
    for (const p of trail) {
      const s = stationAt(p, radiusM);
      if (s && !seen.includes(s.id)) seen.push(s.id);
    }
    return seen;
  }
  // Pick a plausible route: start at the gate, then 4-6 others by nearest neighbour.
  function randomRoute(rng) {
    rng = rng || Math.random;
    const rest = STATIONS.filter(s => s.id !== 'gate');
    const want = 4 + Math.floor(rng() * 3);
    const chosen = [];
    while (chosen.length < want) chosen.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
    const route = [STATION_BY_ID.gate];
    while (chosen.length) {
      const cur = route[route.length - 1];
      chosen.sort((a, b) => haversine(cur.lat, cur.lon, a.lat, a.lon) - haversine(cur.lat, cur.lon, b.lat, b.lon));
      route.push(chosen.shift());
    }
    return route.map(s => s.id);
  }

  /* ---------- palette ---------- */
  // index: 0 ground, 1 red, 2 white, 3 ochre, 4 accent
  const PALETTES = {
    winter: ['#1b1511', '#a3281f', '#efe6d2', '#c98a2b', '#2f5d62'],
    spring: ['#1b1511', '#b5362a', '#efe6d2', '#d9a441', '#4f6b3a'],
    summer: ['#1b1511', '#9c2b1e', '#f1e7cf', '#e0a030', '#7a3b2e'],
    autumn: ['#1b1511', '#a8321f', '#ece1c8', '#c47a2a', '#2b3f66']
  };
  function seasonOf(dateStr) {
    const m = /^\d{4}-(\d{2})-/.exec(dateStr || '');
    const mo = m ? parseInt(m[1], 10) : 12;
    if (mo === 12 || mo <= 2) return 'winter';
    if (mo <= 5) return 'spring';
    if (mo <= 8) return 'summer';
    return 'autumn';
  }

  /* ---------- guest ("home") colours, chosen by the visitor ---------- */
  const GUEST_COLOURS = [
    { name: 'Green',  hex: '#2e7d4f' }, { name: 'Blue',   hex: '#2c5aa0' },
    { name: 'Yellow', hex: '#e5c100' }, { name: 'Orange', hex: '#e07b1a' },
    { name: 'Purple', hex: '#6b3fa0' }, { name: 'Pink',   hex: '#d6567a' },
    { name: 'Sky',    hex: '#5aa7c7' }, { name: 'Brown',  hex: '#8a5a3c' }
  ];
  const clampColour = v => Math.min(GUEST_COLOURS.length - 1, Math.max(0, v | 0));

  /* ---------- products and ordering (PLACEHOLDERS: weavers must confirm every number) ---------- */
  const PRODUCTS = {
    wall:   { label: 'Wall rug',     leadDays: 45 },
    runner: { label: 'Table runner', leadDays: 30 }
  };
  const COMING_LATER = ['Clothing'];
  const BUFFER_DAYS = 7;

  const DAY = 86400000;
  const parseDay = d => Date.parse(d + 'T00:00:00Z');
  const fmtDay = t => new Date(t).toISOString().slice(0, 10);
  // path 'before': collect at the festival, so it must be ordered before the cutoff.
  // path 'festival': ordered later and shipped home, so there is no cutoff.
  function orderWindow(o) {
    if (o.path !== 'before') return { ok: true, cutoff: null, daysLeft: null, leadDays: null };
    const prod = PRODUCTS[o.product] || PRODUCTS.wall;
    const visit = parseDay(o.visitDate), today = parseDay(o.today);
    if (isNaN(visit) || isNaN(today)) return { ok: false, cutoff: null, daysLeft: null, leadDays: prod.leadDays, missingDate: true };
    const cutoff = visit - (prod.leadDays + BUFFER_DAYS) * DAY;
    const daysLeft = Math.round((cutoff - today) / DAY);
    return { ok: daysLeft >= 0, cutoff: fmtDay(cutoff), daysLeft, leadDays: prod.leadDays, bufferDays: BUFFER_DAYS };
  }
  // The runner is the same design turned a quarter turn, so the journey runs along the table.
  function layout(p, product) {
    if (product !== 'runner') return { W: p.W, H: p.H, grid: p.grid };
    const grid = Array.from({ length: p.W }, (_, y) => Array.from({ length: p.H }, (_, x) => p.grid[p.H - 1 - x][y]));
    return { W: p.H, H: p.W, grid };
  }

  /* ---------- generator ---------- */
  function tileRow(motif, rowIdx, fg1, fg2) {
    const row = new Array(W);
    const line = motif.tile[rowIdx];
    for (let x = 0; x < W; x++) {
      const xm = Math.min(x, W - 1 - x);                   // mirror around centre
      const col = ((C - xm) + (motif.p >> 1)) % motif.p;   // centre column = tile centre
      const ch = line[col];
      row[x] = ch === '#' ? fg1 : ch === '+' ? fg2 : 0;
    }
    return row;
  }
  const solid = c => new Array(W).fill(c);
  const checker = (a, b) => Array.from({ length: W }, (_, x) => (x % 2 ? a : b));

  function glyphFor(ch, i) {                 // 3x5 "Sadu code" glyph for one letter of the name
    let bits = (xmur3(ch.toUpperCase() + '#' + (ch.toUpperCase().charCodeAt(0) * 7))() >>> 3) & 0x7fff;
    if ((bits & 0x7fff) === 0) bits = 0x2a95;
    return Array.from({ length: 5 }, (_, r) => Array.from({ length: 3 }, (_, c) => (bits >> (r * 3 + c)) & 1));
  }

  function generate(journey) {
    const name = (journey.name || 'Guest').trim() || 'Guest';
    const stops = (journey.stops || []).filter(id => STATION_BY_ID[id]).slice(0, 8);
    const camels = Math.max(0, journey.camels | 0);
    const date = journey.date || '';
    const origin = (journey.origin || '').trim();
    const interests = (journey.interests || []).filter((k, i, a) => MOTIFS[k] && MOTIFS[k].interest && a.indexOf(k) === i).slice(0, 3);
    const home = journey.home && MOTIFS[journey.home.symbol]
      ? { symbol: journey.home.symbol, c1: clampColour(journey.home.c1), c2: clampColour(journey.home.c2 == null ? 1 : journey.home.c2) } : null;
    const seed = [name, date, origin, stops.join(','), camels, interests.join(','),
      home ? [home.symbol, home.c1, home.c2].join(':') : ''].join('|');
    const rng = mulberry32(xmur3(seed)());
    // colours 0-4 are the Sadu base colours, 5-6 are the visitor's two home colours
    const hc = home || { c1: 0, c2: 1 };
    const palette = PALETTES[seasonOf(date)].concat([GUEST_COLOURS[hc.c1].hex, GUEST_COLOURS[hc.c2].hex]);

    const grid = [];
    const bands = [];
    const addRows = (rows, meta) => {
      if (meta) bands.push(Object.assign({ start: grid.length, end: grid.length + rows.length - 1 }, meta));
      rows.forEach(r => grid.push(r));
    };
    const pickColours = () => {
      const pool = [1, 2, 3, 4];
      const a = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      const b = pool[Math.floor(rng() * pool.length)];
      return [a, b];
    };
    const sep = () => [checker(1, 2)];
    const border = () => [solid(1), solid(2), solid(1)];

    addRows(border(), { kind: 'border', label: 'Border' });
    addRows([solid(0)]);

    for (const id of stops) {
      const st = STATION_BY_ID[id], m = MOTIFS[st.motif];
      const [a, b] = pickColours();
      const rows = [];
      for (let r = 0; r < m.tile.length; r++) rows.push(tileRow(m, r, a, b));
      addRows(rows, { kind: 'stop', id, station: st.label, motif: st.motif, name: m.name, meaning: m.meaning, colours: [a, b] });
      addRows([solid(0)]); addRows(sep()); addRows([solid(0)]);
    }

    // Camels: one camel motif per camel seen, up to 3 per row and 3 rows (9 woven; the card shows the true count).
    // On a table runner the whole design is turned a quarter turn (see layout), so camels are drawn pre-turned
    // and come out upright, all facing along the length of the table.
    const runner = journey.product === 'runner';
    const woven = Math.min(camels, 9);
    let left = woven;
    const camelCol = rng() < 0.5 ? 3 : 2;
    const camelPitch = runner ? 12 : 16;
    while (left > 0) {
      const k = Math.min(3, left); left -= k;
      const rows = (runner ? Array.from({ length: 13 }) : CAMEL).map(() => solid(0));
      for (let i = 0; i < k; i++) {
        const cx = C + Math.round((i - (k - 1) / 2) * camelPitch);
        if (runner) {
          for (let r = 0; r < 13; r++) for (let c = 0; c < 9; c++) if (CAMEL[c][12 - r] === '#') rows[r][cx - 4 + c] = camelCol;
        } else {
          const flip = cx < C;
          CAMEL.forEach((line, y) => {
            for (let x = 0; x < 13; x++) {
              const sx = flip ? 12 - x : x;
              if (line[sx] === '#') rows[y][cx - 6 + x] = camelCol;
            }
          });
        }
      }
      addRows(rows, { kind: 'camel', name: 'Camel', count: k, meaning: 'A camel you met on your visit.' });
      addRows([solid(0)]); addRows(sep()); addRows([solid(0)]);
    }

    // Interests: one band per interest the visitor chose (max 3).
    for (const key of interests) {
      const m = MOTIFS[key], [a, b] = pickColours(), rows = [];
      for (let r = 0; r < m.tile.length; r++) rows.push(tileRow(m, r, a, b));
      addRows(rows, { kind: 'interest', id: key, motif: key, name: m.name, meaning: 'Your interest. ' + m.meaning, colours: [a, b] });
      addRows([solid(0)]); addRows(sep()); addRows([solid(0)]);
    }

    // Home band: a symbol and two colours the visitor picked to stand for home.
    if (home) {
      const m = MOTIFS[home.symbol], rows = [solid(6)];   // thin trim in colour 2 so both home colours always show
      for (let r = 0; r < m.tile.length; r++) rows.push(tileRow(m, r, 5, 6));
      addRows(rows, { kind: 'home', id: home.symbol, motif: home.symbol, name: m.name,
        meaning: 'Home' + (origin ? ': ' + origin : '') + '. You chose the ' + m.name.toLowerCase() + ' symbol and two colours that feel like home.', colours: [5, 6] });
      addRows([solid(0)]); addRows(sep()); addRows([solid(0)]);
    }

    // Signature band: the visitor's name in "Sadu code" (one 3x5 glyph per letter, up to 11).
    const letters = Array.from(name.replace(/\s+/g, '')).slice(0, 11);
    const pitch = 4, total = letters.length * pitch - 1, x0 = C - Math.floor(total / 2);
    const sig = Array.from({ length: 5 }, () => solid(0));
    letters.forEach((ch, i) => {
      const g = glyphFor(ch, i);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r][c]) sig[r][x0 + i * pitch + c] = 3;
    });
    addRows(sig, { kind: 'signature', name: 'Signature', meaning: 'Your name "' + name + '" woven in Sadu code, one glyph per letter.' });
    addRows([solid(0)]);
    addRows(border(), { kind: 'border', label: 'Border' });

    return { W, H: grid.length, grid, palette, bands, seed, season: seasonOf(date), woven, camels, origin, interests, home };
  }

  // One CSV line per row, using palette indices 0-4, so a weaver can follow it row by row.
  function toChartCSV(pattern) {
    return pattern.grid.map(r => r.join(',')).join('\n') + '\n';
  }
  function patternHash(pattern) {
    let h = 2166136261;
    for (const row of pattern.grid) for (const v of row) { h ^= v; h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  const INTEREST_KEYS = Object.keys(MOTIFS).filter(k => MOTIFS[k].interest);

  return { W, MOTIFS, INTEREST_KEYS, GUEST_COLOURS, PRODUCTS, COMING_LATER, BUFFER_DAYS, orderWindow, layout, CAMEL, STATIONS, STATION_BY_ID, ORIGIN, M_PER_DEG_LAT, M_PER_DEG_LON,
           haversine, simulateTrail, stationAt, detectVisits, randomRoute,
           generate, toChartCSV, patternHash, seasonOf, PALETTES };
});
