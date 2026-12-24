// node tools/sim.js [index.html | -] [seeds] [seconds]  -> runs the built page without a browser (stub DOM and
// canvas, fake clock, 30 frames a second) and prints, per seed, strokes painted per second, strokes that
// scrolled off the left unpainted, brushes per building and how often a brush stays on its building
// (sampled once a frame). "-" reads the page from stdin, so that
// another version can be measured:  git show master:index.html | node tools/sim.js -
// Needs no packages.
const fs = require("fs"), path = require("path"), vm = require("vm");
const file = process.argv[2] || path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(file === "-" ? 0 : file, "utf8");
const seeds = +process.argv[3] || 5, secs = +process.argv[4] || 60, FPS = 30;
let code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n;\n");
const hook = "function skipItem(j, it) {";
if (!code.includes(hook)) throw new Error("skipItem not found: update the hook in tools/sim.js");
code = code.replace(hook, hook + " window.__skipped++;");

// anything can be read, called or constructed on the stub
function stub() {
  const own = {};
  return new Proxy(function () {}, {
    get: (_, k) => k in own ? own[k] : k === Symbol.toPrimitive ? () => 0 : (own[k] = stub()),
    set: (_, k, v) => (own[k] = v, true),
    apply: () => stub(), construct: () => stub(),
  });
}

async function run(seed) {
  let now = 0, frame = null;
  const timers = [];
  const win = {
    __skipped: 0, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, console, URLSearchParams,
    location: { search: "?seed=" + seed, protocol: "file:" }, navigator: {}, history: stub(), sessionStorage: stub(),
    document: stub(), addEventListener() {}, matchMedia: () => ({ matches: false }), ImageData: function () {},
    performance: { now: () => now }, requestAnimationFrame: f => { frame = f; }, setTimeout: f => { timers.push(f); },
    btoa: s => Buffer.from(s, "binary").toString("base64"),
  };
  win.window = win.self = win;
  vm.createContext(win);
  // the brushes' own dice (the generator has its seeded one), so a run can be repeated
  vm.runInContext(`{ let s = ${seed}; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647; }`, win);
  vm.runInContext(code, win);
  let hands = 0, buildings = 0, most = 0, claims = 0, stayed = 0;
  const last = new Map(); // brush -> the stroke and building it was last seen on
  for (let i = 1; i <= secs * FPS; i++) {
    timers.splice(0).forEach(f => f());
    await new Promise(setImmediate);
    now = i * 1000 / FPS;
    frame(now);
    const on = new Map();
    for (const b of win.__swarm.brushes) {
      if (!b.job) continue;
      on.set(b.job, (on.get(b.job) || 0) + 1);
      const was = last.get(b);
      if (was && was.item !== b.item) { claims++; if (was.job === b.job) stayed++; }
      last.set(b, { job: b.job, item: b.item });
    }
    for (const n of on.values()) { hands += n; buildings++; most = Math.max(most, n); }
  }
  return { rate: win.__swarm.state.strokes / secs, skipped: win.__skipped, hands: hands / buildings, most, stayed: stayed / claims };
}

(async () => {
  let rate = 0, skipped = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const r = await run(seed);
    rate += r.rate / seeds; skipped += r.skipped;
    console.log(`seed ${seed}: ${r.rate.toFixed(1)} strokes/s, ${r.skipped} skipped, ${r.hands.toFixed(2)} brushes per building (most ${r.most}), ${(100 * r.stayed).toFixed(0)} % of next strokes on the same building`);
  }
  console.log(`all: ${rate.toFixed(1)} strokes/s, ${skipped} skipped`);
})();
