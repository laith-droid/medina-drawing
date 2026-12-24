// node tools/check-pace.js  -> the pen is visibly slower in a corner than on a straight, reads the time
// table back correctly, and the lifted brush's spring lands exactly, at any frame rate (run by the smoke test).
// Needs no packages.
const assert = require("assert");
const HAND = require("../build/hand.js");

// an L-shaped stroke: 120 units right, then 120 down
const tr = [0, 0, 120, 0, 120, 120], cum = Float32Array.from([0, 120, 240]), L = 240;
const tm = HAND.paceTable(tr, cum, L);
const cost = (from, to) => HAND.timeAt(tm, L, to) - HAND.timeAt(tm, L, from); // time for a stretch
const straight = cost(48, 60), corner = cost(114, 126);
assert(corner > 2 * straight, `corner not slower: ${corner} vs ${straight}`);
assert(Math.abs(cost(180, 192) - straight) < 0.01, "both straights run at the same speed");

// reading back: distance rises with time, from 0 to the full length
const it = { tm, L, K: 0 };
let last = 0;
for (let i = 0; i <= 200; i++) {
  const d = HAND.distAt(it, tm[tm.length - 1] * i / 200);
  assert(d >= last - 1e-4, "distance went backwards");
  last = d;
}
assert(Math.abs(last - L) < 0.01, "does not reach the end");

for (const dt of [1 / 120, 1 / 30, 0.5]) for (const dist of [3, 40, 900]) {
  const b = { x: 0, y: 0, tx: dist, ty: 0, svx: 0, svy: 0 };
  let n = 0, far = 0;
  while (!HAND.spring(b, 45, dt)) { far = Math.max(far, b.x - dist); assert(++n < 1000, "never lands"); }
  assert(b.x === dist && b.y === 0, "does not land exactly");
  assert(far <= dist * 0.01, `overshoots by ${far} of ${dist}`);
}
console.log(`pace OK: a corner takes ${(corner / straight).toFixed(1)} times as long as a straight`);
