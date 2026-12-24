// node tools/check-city.js [seeds]  -> generates many cities and fails when a window or door is outside its
// wall or overlaps another opening (or a stair) of the same building, when lattice or hatching leaves its
// shape, when something on a roof does not stand within it, when street figures stand inside each other,
// or when any coordinate is NaN, or when neighbouring houses are no more alike than distant ones.
// Needs no packages. Also prints, per seed, buildings and palms per 1000 units and the share of blue, gold and
// plain houses; overall the polylines per 1000 units and the average number of openings per building.
const fs = require("fs"), path = require("path");
const B = path.join(__dirname, "..", "build");
const WIDTH = 6000;
const WOBBLE = 1; // how far (times the building's scale) pen jitter and width may reach past a planned shape

function load(libSource) {
  const src = "function LIB(window){var MEM;\n" + fs.readFileSync(B + "/prng-noise.js", "utf8") + libSource +
    "\nreturn {chunkloader:chunkloader, Noise:Noise, setNight:setNight, setCheck:setCheck, MEM:MEM};}";
  return new Function(src + "; return LIB;")();
}

// bounding box of everything an opening drew, less the ink wobble
function inkBox(svg, s) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const m of svg.matchAll(/points='([^']*)'/g)) for (const pair of m[1].trim().split(/\s+/)) {
    const [x, y] = pair.split(",").map(Number);
    if (Number.isNaN(x) || Number.isNaN(y)) return null;
    b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
  }
  const d = WOBBLE * s;
  return [b[0] + d, b[1] + d, b[2] - d, b[3] - d];
}
const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

function pointInside([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}
function segmentsCross(p, q, a, b) {
  const side = (o, u, v) => Math.sign((u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]));
  return side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0;
}
// the whole rectangle is inside the polygon: corners inside, no wall vertex within it, no edge crossing
function within([x0, y0, x1, y1], poly) {
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  if (!c.every(p => pointInside(p, poly))) return false;
  if (poly.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)) return false;
  return !poly.some((a, i) => c.some((p, k) => segmentsCross(p, c[(k + 1) % 4], a, poly[(i + 1) % poly.length])));
}

function nearEdge([x, y], poly) {
  return poly.some(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) < 0.1;
  });
}
// every point of a stroke, and of the lines joining them, is inside (or on) the shape
function strokeInside(path, poly) {
  return path.every((p, i) => [0, 0.25, 0.5, 0.75].every(f => {
    const q = path[i + 1] || p, at = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    return pointInside(at, poly) || nearEdge(at, poly);
  }));
}
// why something on a roof is wrong, or "" when it stands properly
function roofFault(r) {
  const box = inkBox(r.svg, r.s);
  if (!box) return "with NaN";
  if (box[0] < r.x0 - 0.5 || box[2] > r.x1 + 0.5) return "wider than its roof";
  if (Math.abs(box[3] - r.y) > 1.5 * r.s) return "not on the roof line";
  if (r.height < r.hide) return "lower than the battlements";
  if (r.used && box[0] < r.used[1] - 0.5 && box[2] > r.used[0] + 0.5) return "inside a dome or room";
  return "";
}

function run(libSource, seeds) {
  const LIB = load(libSource);
  const problems = { "outside its wall": 0, "overlapping": 0, "outside its shape": 0, "bad on its roof": 0, "figures overlapping": 0, "NaN": 0 };
  const examples = [], count = {}, parts = { lattice: 0, hatching: 0, dome: 0, room: 0, "dome on a room": 0, person: 0, figure: 0 };
  const seedStats = [], alike = { near: { pairs: 0, style: 0, colour: 0 }, far: { pairs: 0, style: 0, colour: 0 } };
  let ms = 0, polylines = 0, units = 0;
  for (let seed = 1; seed <= seeds; seed++) for (const night of [false, true]) {
    const L = LIB({ btoa: (s) => Buffer.from(s, "binary").toString("base64") });
    const check = { buildings: [], fills: [], roofs: [], figures: [], nan: 0 };
    L.setNight(night); Math.seed(String(seed)); L.Noise.noise(0, 0);
    L.setCheck(check);
    const t0 = process.hrtime.bigint();
    L.chunkloader(0, WIDTH);
    ms += Number(process.hrtime.bigint() - t0) / 1e6;
    const fail = (kind, b) => {
      problems[kind]++;
      if (examples.length < 8) examples.push(`${kind}: ${b.tag}, seed ${seed}${night ? " night" : ""}`);
    };
    problems.NaN += check.nan;
    const houses = check.buildings.filter(b => b.tag === "house"), span = L.MEM.xmax;
    for (const c of L.MEM.chunks) polylines += c.canv.split("<polyline").length - 1;
    units += span;
    const chunks = tags => L.MEM.chunks.filter(c => tags.includes(c.tag)).length;
    if (!night) seedStats.push({ seed: seed,
      buildings: chunks(["house", "mosque", "kasbah", "palace", "minaret"]) * 1000 / span, palms: chunks(["palm"]) * 1000 / span,
      share: ["blue", "gold", "none"].map(a => houses.filter(h => h.acc === a).length / (houses.length || 1)) });
    // pairs of houses in one row: next to each other, and about 3000 units apart
    const tally = (into, a, b) => { into.pairs++; into.style += a.style === b.style; into.colour += a.acc === b.acc; };
    for (let row = 0; row < 11; row++) {
      const line = houses.filter(h => h.row === row).sort((a, b) => a.x - b.x);
      line.forEach((a, i) => {
        if (line[i + 1] && line[i + 1].x - a.x < 150) tally(alike.near, a, line[i + 1]);
        for (const b of line) if (Math.abs(b.x - a.x - 3000) < 100) tally(alike.far, a, b);
      });
    }
    for (const f of check.fills) {
      parts[f.kind]++;
      if (!strokeInside(f.path, f.shape)) fail("outside its shape", { tag: f.kind });
    }
    for (const r of check.roofs) {
      parts[r.part]++;
      const why = roofFault(r);
      if (why) fail("bad on its roof", { tag: `${r.part} ${why}` });
    }
    check.figures.forEach((a, i) => {
      parts.figure++;
      if (check.figures.slice(0, i).some(b => a.x0 < b.x1 && a.x1 > b.x0 && Math.abs(a.y - b.y) < 40)) fail("figures overlapping", { tag: "figure" });
    });
    for (const b of check.buildings) {
      const seen = [], solid = [];
      for (const w of b.walls) {
        if (w.outline.some(p => p.some(Number.isNaN))) fail("NaN", b);
        const d = WOBBLE * b.s;
        for (const [x0, y0, x1, y1] of w.blocks) solid.push([x0 + d, y0 + d, x1 - d, y1 - d]);
        for (const svg of w.openings) {
          const box = inkBox(svg, b.s);
          if (!box) { fail("NaN", b); continue; }
          if (!within(box, w.outline)) fail("outside its wall", b);
          if (seen.some(o => overlaps(o, box))) fail("overlapping", b);
          seen.push(box);
        }
      }
      for (const box of seen) if (solid.some(o => overlaps(o, box))) fail("overlapping", b);
      const n = count[b.tag] || (count[b.tag] = { buildings: 0, openings: 0 });
      n.buildings++; n.openings += seen.length;
    }
  }
  return { problems, examples, count, parts, seedStats, alike, polylines: polylines * 1000 / units, ms: ms / (seeds * 2) };
}

module.exports = run;
if (require.main === module) {
  const seeds = Math.max(1, +process.argv[2] || 40);
  const r = run(fs.readFileSync(B + "/medina-lib.js", "utf8"), seeds);
  console.log(`checked ${seeds} seeds, day and night, ${WIDTH} units each (${r.ms.toFixed(0)} ms per city)`);
  const pc = v => (100 * v).toFixed(0) + "%";
  for (const t of r.seedStats) console.log(`seed ${t.seed}: ${t.buildings.toFixed(1)} buildings and ${t.palms.toFixed(1)} palms per 1000 units, ` +
    `blue ${pc(t.share[0])}, gold ${pc(t.share[1])}, plain ${pc(t.share[2])}`);
  const mean = f => r.seedStats.reduce((a, t) => a + f(t), 0) / r.seedStats.length;
  console.log(`all seeds: ${mean(t => t.buildings).toFixed(1)} buildings, ${mean(t => t.palms).toFixed(2)} palms, ${r.polylines.toFixed(0)} polylines per 1000 units`);
  const share = (p, k) => p[k] / (p.pairs || 1);
  for (const [k, name] of [["style", "roof style"], ["colour", "colour"]])
    console.log(`same ${name}: neighbours ${pc(share(r.alike.near, k))}, 3000 units apart ${pc(share(r.alike.far, k))}`);
  if (seeds >= 40 && ["style", "colour"].some(k => share(r.alike.near, k) < share(r.alike.far, k) + 0.05)) {
    console.error("neighbours are not measurably more alike than distant houses"); process.exit(1);
  }
  for (const [tag, n] of Object.entries(r.count)) console.log(`openings per ${tag}: ${(n.openings / n.buildings).toFixed(2)} (${n.buildings} buildings)`);
  console.log("also checked: " + Object.entries(r.parts).map(([k, v]) => `${v} ${k}`).join(", "));
  const unseen = Object.keys(r.parts).filter(k => !r.parts[k]);
  if (seeds >= 40 && unseen.length) { console.error("never reported, so never checked: " + unseen.join(", ")); process.exit(1); }
  const total = Object.values(r.problems).reduce((a, b) => a + b, 0);
  console.log("problems: " + Object.entries(r.problems).map(([k, v]) => `${v} ${k}`).join(", "));
  if (!r.count.house) { console.error("no houses were reported: nothing was checked"); process.exit(1); }
  if (total) { console.error(r.examples.join("\n")); process.exit(1); }
  console.log("city OK");
}
