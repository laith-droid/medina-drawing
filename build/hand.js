// How a hand moves: the pen's pace along a stroke, and the lifted brush on its spring.
// Shared by the page and node tests. Only paceTable allocates, once per claimed stroke.
var HAND = (function () {
  var STEP = 6, MAX = 240;   // table resolution along a stroke, in world units / samples
  var BEND = 2.5;            // a right angle is drawn 1 + BEND times slower than a straight
  var ZETA = 0.85;           // damping ratio: just under critical, one overshoot of about 0.6 %
  var LAND = 1.5;            // this close to the stroke's start, the brush touches down on it

  // Time table for a trace (tr = x0,y0,x1,y1,...; cum = length up to each point; L = total).
  // tm[i] is the time needed to reach distance i * L / (tm.length - 1), in arbitrary units:
  // only differences matter. Bends cost more, so speed falls as curvature rises.
  function paceTable(tr, cum, L) {
    var n = Math.max(1, Math.min(MAX, Math.ceil(L / STEP))), h = L / n;
    var x = new Float32Array(n + 1), y = new Float32Array(n + 1), bend = new Float32Array(n + 1), tm = new Float32Array(n + 1);
    for (var i = 0, J = 0; i <= n; i++) {
      var d = i * h;
      while (J < cum.length - 2 && cum[J + 1] < d) J++;
      var K = Math.min(J + 1, cum.length - 1), seg = cum[K] - cum[J], f = seg > 0 ? Math.max(0, Math.min(1, (d - cum[J]) / seg)) : 0;
      x[i] = tr[2 * J] + (tr[2 * K] - tr[2 * J]) * f;
      y[i] = tr[2 * J + 1] + (tr[2 * K + 1] - tr[2 * J + 1]) * f;
    }
    for (i = 1; i < n; i++) {
      var ax = x[i] - x[i - 1], ay = y[i] - y[i - 1], bx = x[i + 1] - x[i], by = y[i + 1] - y[i];
      bend[i] = Math.min(1, Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) / (Math.PI / 2));
    }
    // the pen starts slowing a little before the bend and picks up again after it
    for (i = 0; i < n; i++) {
      var c = Math.max(bend[i], bend[i + 1], 0.5 * (i > 0 ? bend[i - 1] : 0), 0.5 * (i + 2 <= n ? bend[i + 2] : 0));
      tm[i + 1] = tm[i] + h * (1 + BEND * c);
    }
    return tm;
  }
  // time at distance d
  function timeAt(tm, L, d) {
    var n = tm.length - 1, s = Math.max(0, Math.min(n, d / L * n)), i = Math.min(n - 1, Math.floor(s));
    return tm[i] + (tm[i + 1] - tm[i]) * (s - i);
  }
  // distance at time t. it = { tm, L, K }; K remembers the sample so reading forward is cheap.
  function distAt(it, t) {
    var tm = it.tm, n = tm.length - 1, K = it.K;
    if (tm[K] > t) K = 0;
    while (K < n - 1 && tm[K + 1] < t) K++;
    it.K = K;
    var span = tm[K + 1] - tm[K];
    return (K + (span > 0 ? Math.max(0, Math.min(1, (t - tm[K]) / span)) : 1)) * it.L / n;
  }
  // Move b (x, y, svx, svy) towards (b.tx, b.ty) for dt seconds: the exact solution of a damped
  // spring with mass 1 and natural frequency w, so any time step is stable.
  // Returns true once it has landed, exactly on the target.
  function spring(b, w, dt) {
    var a = ZETA * w, wd = w * Math.sqrt(1 - ZETA * ZETA), e = Math.exp(-a * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
    var x = b.x - b.tx, y = b.y - b.ty, vx = b.svx, vy = b.svy;
    var px = (vx + a * x) / wd, py = (vy + a * y) / wd;
    b.svx = e * (vx * c - (a * vx + w * w * x) / wd * s);
    b.svy = e * (vy * c - (a * vy + w * w * y) / wd * s);
    x = e * (x * c + px * s); y = e * (y * c + py * s);
    if (x * x + y * y < LAND * LAND) { b.x = b.tx; b.y = b.ty; return true; }
    b.x = b.tx + x; b.y = b.ty + y;
    return false;
  }
  return { paceTable: paceTable, timeAt: timeAt, distAt: distAt, spring: spring };
})();
if (typeof module !== "undefined") module.exports = HAND;
