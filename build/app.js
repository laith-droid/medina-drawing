/* Medina Drawing — engine. (c) 2026 laith-droid, MIT License (see LICENSE).
 * City generation: build/medina-lib.js (written for this project; PRNG + noise from shan-shui-inf, MIT),
 * wrapped in SHANSHUI_LIB. The generator's SVG is never shown. PARSE_CHUNK turns each object into ordered primitives
 * (brush ribbons, lines, outlines, washes); brushes trace each primitive's own path and the ink
 * grows behind the tip. Brushes, scheduling, layering and camera were written for this project. */
"use strict";

// ---------------------------------------------------------------------------
// Generator driver: runs inside a Web Worker (or on the main thread as a fallback)
// ---------------------------------------------------------------------------
function DRIVER(L, PARSE, VISF, VIEW_H, SAFE) {
  var seq = 0, held = [], V = VISF(VIEW_H), keepSvg = false;
  function before(a, b) { return a.key < b.key || (a.key === b.key && a.seq < b.seq); }
  return {
    init: function (seed, dbg, night) { if (L.setNight) L.setNight(night); Math.seed(seed); keepSvg = !!dbg; L.MEM.chunks = []; L.MEM.xmin = 0; L.MEM.xmax = 0; L.MEM.planmtx = []; held = []; },
    gen: function () {
      var M = L.MEM;
      M.chunks = [];
      var xmin = M.xmin + M.cwid;
      L.chunkloader(xmin, Math.max(M.xmax - M.cwid + 1, xmin));
      for (var i = 0; i < M.chunks.length; i++) {
        var ch = M.chunks[i], r = PARSE(ch.canv, VIEW_H);
        if (!r.prims.length) continue;
        var o = { seq: seq++, key: ch.y, tag: ch.tag, b: r.b, pts: r.pts, prims: r.prims, sent: false };
        if (keepSvg) o.svg = ch.canv;
        V.classify(o);
        held.push(o);
      }
      M.chunks = [];
      // an object is final once nothing still to be generated can be drawn over it
      var readyX = M.xmax - SAFE, items = [];
      for (i = 0; i < held.length; i++) {
        var ob = held[i];
        if (ob.sent || ob.b[2] >= readyX) continue;
        var later = held.filter(function (q) { return q !== ob && before(ob, q) && V.ov(q.b, ob.b); });
        V.finalize(ob, later);
        ob.sent = true;
        items.push({ seq: ob.seq, key: ob.key, tag: ob.tag, b: ob.b, pts: ob.pts, prims: ob.prims, items: ob.items,
          ext: ob.ext, extPolys: ob.extPolys, stats: ob.stats, svg: ob.svg });
      }
      held = held.filter(function (q) { return !(q.sent && q.b[2] < readyX - 2200); });
      // The leftmost unfinished object is the limit for the first sheet.
      // Don't wait for several more screens of scenery before putting pen to paper.
      var settledX = readyX;
      for (i = 0; i < held.length; i++) if (!held[i].sent) settledX = Math.min(settledX, held[i].b[0]);
      return { r: { xmax: M.xmax, readyX: readyX, settledX: settledX, items: items }, t: [] };
    },
    paper: function () {
      var reso = 512, px = new Uint8ClampedArray(reso * reso * 4);
      function put(i, j, r, g, b) {
        if (i < 0 || j < 0 || i >= reso || j >= reso) return;
        var o = (j * reso + i) * 4; px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
      }
      for (var i = 0; i < reso / 2 + 1; i++)
        for (var j = 0; j < reso / 2 + 1; j++) {
          var c = 247 + L.Noise.noise(i * 0.1, j * 0.1) * 8;
          c -= Math.random() * 12;
          var r = Math.round(c), g = Math.round(c * 0.985), b = Math.round(c * 0.955);
          if (L.isNight && L.isNight()) { var d = c - 247; r = Math.round(21 + d * 0.5); g = Math.round(27 + d * 0.55); b = Math.round(49 + d * 0.8); }
          put(i, j, r, g, b); put(reso - i, j, r, g, b); put(i, reso - j, r, g, b); put(reso - i, reso - j, r, g, b);
        }
      return { r: px, t: [px.buffer] };
    },
  };
}

// ---------------------------------------------------------------------------
// Main thread
// ---------------------------------------------------------------------------
(function () {
  var NRAND = Math.random; // native; the generator replaces Math.random with its seeded PRNG
  var rnd = function (a, b) { return a + NRAND() * (b - a); };

  var VIEW_H = 700;              // world units top to bottom
  var TILE_W = 1024;
  var BRUSHES = 30;              // fixed crew: every screen of landscape carries a similar amount of ink
  var PAINT_SPEED = 260;         // world units/s along a stroke
  var SPRING = 45;               // stiffness (natural frequency, 1/s) of a lifted brush between strokes
  var STAGGER = 0.12;            // resting brushes that find work together start up to this far apart
  var HANDS = 5;                 // most brushes on one building at a time
  var ENTRY = 1.45;              // seconds from the first brush to the full crew
  var TURN = 2.35;               // seconds for the previous sheet to clear
  var LIFT_OUT = 0.42;           // seconds for the old brushes to lift away
  var motion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return motion && motion.matches; }
  function smooth(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }
  var CAM_BASE = 12;             // world units/s when the crew is keeping up
  var EDGE = 8;                  // strokes must sit this far inside the screen to be painted
  var GEN_AHEAD = 5400, SAFE_MARGIN = 1900; // worker finalizes objects up to genXmax - SAFE_MARGIN

  // builders, calligraphers and scholars of the Arab and Islamic world
  var NAMES = ["Ibn Muqla", "Ibn al-Bawwab", "Yaqut al-Musta'simi", "Hashem al-Baghdadi", "Mimar Sinan", "Hassan Fathy",
    "Zaha Hadid", "Rifat Chadirji", "Mohamed Makiya", "Abdel-Wahed El-Wakil", "Rasem Badran", "Al-Jazari",
    "Ibn al-Haytham", "Al-Khwarizmi", "Ibn Khaldun", "Ibn Battuta", "Al-Idrisi", "Ibn Sina", "Ibn Rushd",
    "Al-Biruni", "Al-Kindi", "Al-Farabi", "Fatima al-Fihri", "Ibn Zamrak", "Mariam al-Ijliya", "Ibn al-Shatir",
    "Ibn Tulun", "Ibn Arabi", "Al-Mutanabbi", "Ustad Ahmad Lahauri"];
  var COLORS = ["#e5484d", "#f76b15", "#ffb224", "#30a46c", "#12a594", "#0091ff", "#3e63dd", "#8e4ec6",
    "#d6409f", "#e54666", "#46a758", "#00a2c7", "#6e56cf", "#ab4aba", "#ad7f58", "#978365"];

  var paperEl = document.getElementById("paper");
  var inkCv = document.getElementById("ink"), inkCtx = inkCv.getContext("2d");
  var curCv = document.getElementById("cursors"), curCtx = curCv.getContext("2d");
  var statusEl = document.getElementById("status");

  var MAXW = 0;
  try { var _q = new URLSearchParams(location.search); MAXW = +(_q.get("maxw") || (_q.has("tv") ? 1920 : 0)) || 0; } catch (e) {}
  var dpr, TS, Vd, Vc, viewW, W, H;
  function measure() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    // TVs (?tv): render at most 1920 device pixels wide (the TV upscales); 4K canvases drop a Fire TV Stick to ~7 fps
    if (MAXW) dpr = Math.min(dpr, MAXW / window.innerWidth);
    W = window.innerWidth; H = window.innerHeight;
    inkCv.width = Math.round(W * dpr); inkCv.height = Math.round(H * dpr);
    curCv.width = Math.round(W * dpr); curCv.height = Math.round(H * dpr);
    Vc = H / VIEW_H; Vd = Vc * dpr; viewW = W / Vc;
    if (!TS) TS = Math.min(Vd, 2.4); // layer/tile raster scale, fixed for the session
  }
  measure();
  window.addEventListener("resize", measure);

  var DEBUG = false, NIGHT = false, S, brushes = [], speedMult = 1, paused = false, showNames = false, time = 0;
  var mouse = { x: 0, y: 0, t: -1e9, inside: false, wx: 0, wy: 0 };

  function freshState(seed) {
    return { seed: seed, camX: 0, camV: 0, genXmax: 0, genBusy: false, jobs: [], tiles: new Map(), started: false,
      strokes: 0, block: Infinity, readyX: 0, settledX: 0, svgs: [], stats: { ink: 0, kept: 0, hidden: 0, items: 0, prims: 0 } };
  }

  // ---------------- generator plumbing ----------------
  var gen = null;
  function makeGenerator() {
    var src = SHANSHUI_LIB.toString() + "\n" + PARSE_CHUNK.toString() + "\n" + VIS_LIB.toString() + "\n" + DRIVER.toString() +
      "\nvar D = DRIVER(SHANSHUI_LIB(self), PARSE_CHUNK, VIS_LIB, " + VIEW_H + ", " + SAFE_MARGIN + ");" +
      "\nonmessage = function(e){ var m=e.data;" +
      " if(m.op==='init'){ D.init(m.seed, m.dbg, m.night); postMessage({id:m.id,r:null}); return; }" +
      " var o = m.op==='gen' ? D.gen() : D.paper(); postMessage({id:m.id, r:o.r}, o.t); };";
    try {
      var w = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
      var pend = {}, nid = 1;
      w.onmessage = function (e) { var f = pend[e.data.id]; delete pend[e.data.id]; f && f(e.data.r); };
      return {
        call: function (op, extra) {
          return new Promise(function (res) { var id = nid++; pend[id] = res; var m = { op: op, id: id }; for (var k in extra) m[k] = extra[k]; w.postMessage(m); });
        },
        kill: function () { w.terminate(); },
      };
    } catch (err) {
      var D = DRIVER(SHANSHUI_LIB(window), PARSE_CHUNK, VIS_LIB, VIEW_H, SAFE_MARGIN);
      return {
        call: function (op, extra) {
          return new Promise(function (res) {
            setTimeout(function () { res(op === "init" ? D.init(extra.seed, extra.dbg, extra.night) : op === "gen" ? D.gen().r : D.paper().r); }, 0);
          });
        },
        kill: function () {},
      };
    }
  }

  // ---------------- geometry ----------------
  // Ribbon layout (shan-shui stroke() and blob()): p0, L1..Lm, pEnd, Rm..R1, p0  => n = 2m+3.
  function ribbonL(j, p) { return p.o + j; }
  function ribbonR(j, p) { return p.o + (p.n - 1) - j; }

  // The path a brush follows for one work item, plus the visible stretches on it.
  function buildTrace(job, it) {
    var P = job.pts, tr = [], p = job.prims[it.m[0]];
    if (it.k === "r") {
      var m = (p.n - 3) / 2;
      for (var j = 0; j <= m + 1; j++) {
        var a = ribbonL(j, p), b = ribbonR(j, p);
        tr.push((P[2 * a] + P[2 * b]) / 2, (P[2 * a + 1] + P[2 * b + 1]) / 2);
      }
    } else if (it.k === "l" || it.k === "o") {
      for (var i = 0; i < p.n; i++) tr.push(P[2 * (p.o + i)], P[2 * (p.o + i) + 1]);
    } else if (it.k === "g") {
      var x0 = it.bb[0], x1 = it.bb[2], y0 = Math.max(0, it.bb[1]), h = Math.min(VIEW_H, it.bb[3]) - y0;
      // One dab, then pull the colour diagonally. The wash spreads from that
      // first contact to the far corner, rather than scanning in square rows.
      var w = x1 - x0;
      tr.push(x0 + w * 0.32, y0 + h * 0.22, x1, y0 + h);
    } else tr.push(p.tx - p.size, p.ty, p.tx + p.size, p.ty);
    var cum = new Float32Array(tr.length / 2), L = 0;
    for (var k = 1; k < cum.length; k++) { L += Math.hypot(tr[2 * k] - tr[2 * k - 2], tr[2 * k + 1] - tr[2 * k - 1]); cum[k] = L; }
    it.tr = tr; it.cum = cum; it.L = Math.max(L, 0.01); it.J = 0; it.d = 0;
    if (it.k === "r" || it.k === "l" || it.k === "o") {
      it.iv = p.iv && p.iv.length ? p.iv.slice() : [0, it.L];
      for (var q = 0; q < it.iv.length; q++) it.iv[q] = Math.min(it.iv[q], it.L);
    } else it.iv = [0, it.L];
    it.seg = 0; it.elapsed = 0; it.tm = HAND.paceTable(tr, cum, it.L); it.K = 0;
    if (it.k === "g") it.washTime = Math.min(1.4, 0.18 + it.L / 195);
  }
  function seek(it, d) {
    var cum = it.cum, J = it.J;
    if (cum.length < 2) { it.J = 0; return 1; }
    if (cum[J] > d) J = 0;
    while (J < cum.length - 2 && cum[J + 1] < d) J++;
    it.J = J;
    var segLen = cum[J + 1] - cum[J];
    return segLen > 0 ? Math.min(1, Math.max(0, (d - cum[J]) / segLen)) : 1;
  }
  function tracePoint(it, d, out) {
    if (it.cum.length < 2) { out[0] = it.tr[0]; out[1] = it.tr[1]; return; }
    var t = seek(it, d), J = it.J, tr = it.tr;
    out[0] = tr[2 * J] + (tr[2 * J + 2] - tr[2 * J]) * t;
    out[1] = tr[2 * J + 1] + (tr[2 * J + 3] - tr[2 * J + 1]) * t;
  }

  // ---------------- painting ----------------
  function pathPts(c, P, o, n) {
    c.beginPath();
    c.moveTo(P[2 * o], P[2 * o + 1]);
    for (var i = 1; i < n; i++) c.lineTo(P[2 * (o + i)], P[2 * (o + i) + 1]);
  }
  function paintFull(c, job, p) {
    if (p.t === "x") {
      c.save(); c.translate(p.tx, p.ty); c.rotate(p.rot * Math.PI / 180);
      c.font = p.size + "px Verdana, sans-serif"; c.textAlign = "center"; c.fillStyle = p.fil; c.fillText(p.txt, 0, 0);
      c.restore(); return;
    }
    pathPts(c, job.pts, p.o, p.n);
    if (p.t !== "l") { c.fillStyle = p.fil; c.fill(); }
    if (p.t === "l" || p.t === "o" || p.seam || (p.t === "r" && p.wid > 0)) { c.strokeStyle = p.str; c.lineWidth = p.wid; c.stroke(); }
  }
  // The item exactly as it survives in the finished picture: its prims, minus everything drawn over them later.
  function buildScratch(job, it) {
    var bb = it.bb;
    var ox = job.lx0 + Math.floor((bb[0] - job.lx0) * TS) / TS, oy = job.ly0 + Math.floor((Math.max(0, bb[1]) - job.ly0) * TS) / TS;
    var cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.ceil((bb[2] - ox) * TS) + 1); cv.height = Math.max(1, Math.ceil((Math.min(VIEW_H, bb[3]) - oy) * TS) + 1);
    var c = cv.getContext("2d");
    c.setTransform(TS, 0, 0, TS, -ox * TS, -oy * TS);
    for (var i = 0; i < it.m.length; i++) paintFull(c, job, job.prims[it.m[i]]);
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000";
    var occ = job.occ;
    for (i = 0; i < occ.length; i++) {
      var q = job.prims[occ[i]];
      if (occ[i] <= it.last || !overlap(q.bb, bb)) continue;
      pathPts(c, job.pts, q.o, q.n); c.fill();
    }
    for (i = 0; i < job.extPolys.length; i++) {
      var e = job.extPolys[i];
      if (!overlap(e.bb, bb)) continue;
      pathPts(c, job.ext, e.o, e.n); c.fill();
    }
    it.sc = cv; it.ox = ox; it.oy = oy;
  }
  function drawScratch(c, it) { c.drawImage(it.sc, it.ox, it.oy, it.sc.width / TS, it.sc.height / TS); }

  // the item while its brush is still on it (ctx in world coordinates)
  function paintPartial(c, job, it) {
    if (it.k === "x" || it.d <= 0) return;
    var t = seek(it, it.d), J = it.J, P = job.pts, p = job.prims[it.m[0]];
    if (it.k === "r") {
      // reveal the exact clipped stroke up to the brush tip
      var a0 = ribbonL(J, p), a1 = ribbonL(J + 1, p), b0 = ribbonR(J, p), b1 = ribbonR(J + 1, p);
      c.save();
      c.beginPath();
      c.moveTo(P[2 * p.o], P[2 * p.o + 1]);
      for (var j = 1; j <= J; j++) { var a = ribbonL(j, p); c.lineTo(P[2 * a], P[2 * a + 1]); }
      c.lineTo(P[2 * a0] + (P[2 * a1] - P[2 * a0]) * t, P[2 * a0 + 1] + (P[2 * a1 + 1] - P[2 * a0 + 1]) * t);
      c.lineTo(P[2 * b0] + (P[2 * b1] - P[2 * b0]) * t, P[2 * b0 + 1] + (P[2 * b1 + 1] - P[2 * b0 + 1]) * t);
      for (j = J; j >= 0; j--) { var b = ribbonR(j, p); c.lineTo(P[2 * b], P[2 * b + 1]); }
      c.closePath();
      c.clip();
      drawScratch(c, it);
      c.restore();
    } else if (it.k === "l" || it.k === "o") {
      // outline: only the visible stretches up to the tip (the fill lands when the brush finishes)
      c.beginPath();
      var tr = it.tr, cum = it.cum;
      for (var s = 0; s < it.iv.length; s += 2) {
        var d0 = it.iv[s], d1 = Math.min(it.iv[s + 1], it.d);
        if (d1 <= d0) break;
        var q = [0, 0];
        tracePoint(it, d0, q); c.moveTo(q[0], q[1]);
        for (var k = it.J + 1; k < cum.length && cum[k] < d1; k++) c.lineTo(tr[2 * k], tr[2 * k + 1]);
        tracePoint(it, d1, q); c.lineTo(q[0], q[1]);
      }
      c.strokeStyle = p.t === "o" ? p.str : p.str; c.lineWidth = p.wid || 1; c.stroke();
      seek(it, it.d);
    } else if (it.k === "g") {
      c.save();
      c.globalAlpha = 0.28 + 0.72 * smooth(t);
      c.beginPath();
      c.arc(it.tr[0], it.tr[1], it.d, 0, Math.PI * 2);
      c.clip();
      drawScratch(c, it);
      c.restore();
    }
  }

  // ---------------- tiles + layers ----------------
  function tile(i) {
    var t = S.tiles.get(i);
    if (!t) {
      var cv = document.createElement("canvas");
      cv.width = Math.ceil(TILE_W * TS); cv.height = Math.ceil(VIEW_H * TS);
      t = { x0: i * TILE_W, cv: cv, ctx: cv.getContext("2d") };
      S.tiles.set(i, t);
    }
    return t;
  }
  function before(a, b) { return a.key < b.key || (a.key === b.key && a.seq < b.seq); }
  function overlap(a, b) { return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }

  function goLive(j) {
    j.state = "live";
    j.deps = [];
    for (var k = 0; k < S.jobs.length; k++) {
      var o = S.jobs[k];
      if (o !== j && o.state !== "baked" && before(o, j) && overlap(o.b, j.b)) j.deps.push(o);
    }
    j.lx0 = Math.floor(j.b[0]); j.ly0 = Math.max(0, Math.floor(j.b[1]));
    var w = j.b[2] - j.lx0, h = Math.min(VIEW_H, j.b[3]) - j.ly0;
    j.layer = document.createElement("canvas");
    j.layer.width = Math.max(1, Math.ceil(w * TS) + 2); j.layer.height = Math.max(1, Math.ceil(h * TS) + 2);
    j.lctx = j.layer.getContext("2d");
    j.lctx.setTransform(TS, 0, 0, TS, -j.lx0 * TS, -j.ly0 * TS);
    j.occ = [];
    for (k = 0; k < j.prims.length; k++) if (j.prims[k].occ) j.occ.push(k);
    j.scan = 0; j.open = []; j.left = j.items.length; j.hands = 0;
    j.layerRank = j.key < -4000 ? 0 : j.key < 0 ? 1 : 2 + Math.max(0, (j.key - 250) / 120);
    for (k = 0; k < j.items.length; k++) { var it = j.items[k]; it.s = 0; it.i = k; if (it.k === "o" && !(j.prims[it.m[0]].iv || []).length) it.k = "g"; }
    if (!j.left) j.state = "done";
  }

  function depsMet(j, it) {
    for (var d = 0; d < it.deps.length; d++) if (j.items[it.deps[d]].s !== 3) return false;
    return true;
  }
  function finishItem(j, it) {
    it.s = 2;
    // land it (and anything that was waiting on it) as soon as the opaque fills under it have landed
    var again = true;
    while (again) {
      again = false;
      for (var k = 0; k < j.open.length; k++) {
        var o = j.items[j.open[k]];
        if (o.s === 2 && depsMet(j, o)) {
          drawScratch(j.lctx, o);
          if (COMPOSITE && o.sc) landed.push({ sc: o.sc, ox: o.ox, oy: o.oy }); // shown on top until the next composite
          o.s = 3; o.sc = o.tr = o.cum = o.tm = null;
          j.open.splice(k, 1); k--;
          j.left--; S.strokes++;
          if (o.opq) again = true;
        }
      }
    }
    if (j.left <= 0) { j.state = "done"; j.pts = j.prims = j.items = j.ext = j.extPolys = null; j.open = []; }
  }
  function skipItem(j, it) { // scrolled off the left before anyone painted it: it can never be seen
    it.s = 3; j.left--;
    if (j.left <= 0) { j.state = "done"; j.pts = j.prims = j.items = j.ext = j.extPolys = null; j.open = []; }
  }

  function bakeReady() {
    var done = S.jobs.filter(function (j) { return j.state === "done"; }).sort(function (a, b) { return before(a, b) ? -1 : 1; });
    for (var k = 0; k < done.length; k++) {
      var j = done[k], ok = true;
      for (var d = 0; d < j.deps.length; d++) if (j.deps[d].state !== "baked") { ok = false; break; }
      if (!ok) continue;
      var i0 = Math.floor(j.lx0 / TILE_W), i1 = Math.floor((j.lx0 + j.layer.width / TS) / TILE_W);
      for (var i = i0; i <= i1; i++) {
        var t = tile(i);
        t.ctx.drawImage(j.layer, (j.lx0 - t.x0) * TS, j.ly0 * TS);
      }
      j.state = "baked"; j.layer = j.lctx = null;
    }
  }

  // ---------------- choosing work ----------------
  function claimable(it) {
    if (it.s !== 0) return false;
    if (it.bb[2] <= S.camX + EDGE) return false; // (straddling the left edge only happens if something arrived late)
    return it.bb[2] <= S.camX + viewW - EDGE || (it.bb[2] - it.bb[0] > viewW * 0.8);
  }
  function claim(j, it) {
    it.s = 1;
    buildTrace(j, it);
    buildScratch(j, it);
    var open = j.open, lo = 0, hi = open.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (open[mid] < it.i) lo = mid + 1; else hi = mid; }
    open.splice(lo, 0, it.i);
  }
  var tp = [0, 0];
  // Stay with the building: the next unfinished stroke of the object this brush was on, in drawing order
  // (outline, then openings, then details); of the next few, the one closest to the brush.
  function nextAtHome(b) {
    var j = b.home, best = null, bestD = Infinity;
    if (!j || j.state !== "live" || j.hands >= HANDS) return null;
    for (var i = j.scan, found = 0; i < j.items.length && found < 4; i++) {
      var it = j.items[i];
      if (!claimable(it)) continue;
      found++;
      var d = Math.hypot((it.bb[0] + it.bb[2]) / 2 - b.x, (it.bb[1] + it.bb[3]) / 2 - b.y);
      if (d < bestD) { bestD = d; best = it; }
    }
    return best;
  }
  // close enough to the left edge to be holding up the scroll
  function urgent(it) { return it.bb[0] < S.camX + EDGE + viewW * 0.2; }
  function pickWork(b) {
    var best = null, bestJob = null, bestScore = Infinity, home = nextAtHome(b), pressed = false;
    for (var k = 0; k < S.jobs.length; k++) {
      var j = S.jobs[k];
      if (j.state !== "live") continue;
      while (j.scan < j.items.length && j.items[j.scan].s !== 0) j.scan++;
      if (j.hands >= HANDS) continue;
      var found = 0;
      for (var i = j.scan; i < j.items.length && found < 16; i++) {
        var it = j.items[i];
        if (!claimable(it)) continue;
        found++;
        if (urgent(it)) pressed = true;
        var sx = (it.bb[0] + it.bb[2]) / 2, sy = (it.bb[1] + it.bb[3]) / 2;
        // near the brush, toward the left edge (the scroll needs it first), farther layers first,
        // opaque fills early (strokes on top of them wait for them)
        var sc = Math.hypot(sx - b.x, sy - b.y) + 0.45 * (it.bb[0] - S.camX) + j.layerRank * 70 + (it.opq ? -80 : 0);
        // Establish a roofline before scattering tiny openings and accents.
        if (S.entry < ENTRY && j.layerRank >= 2 && it.k === "r") {
          var span = Math.max(it.bb[2] - it.bb[0], it.bb[3] - it.bb[1]);
          sc -= Math.min(105, span) * 2.2 * (1 - S.entry / ENTRY);
        }
        for (var q = 0; q < brushes.length; q++) {
          var o = brushes[q];
          if (o !== b && o.state !== "idle" && Math.abs(o.x - sx) < 22 && Math.abs(o.y - sy) < 22) sc += 45;
        }
        if (sc < bestScore) { bestScore = sc; best = it; bestJob = j; }
      }
    }
    // leave the building only when it has nothing left, or the left edge needs something else first
    if (home && (urgent(home) || !pressed)) { best = home; bestJob = b.home; }
    if (!best) return false;
    claim(bestJob, best);
    bestJob.hands++;
    b.job = b.home = bestJob; b.item = best; b.state = "travel";
    b.delay = b.rested ? rnd(0, STAGGER) : 0; b.rested = false;
    b.svx = b.vx; b.svy = b.vy;
    best.d = best.iv[0];
    tracePoint(best, best.d, tp); b.tx = tp[0]; b.ty = tp[1];
    // Set each new brush down at its first mark, never fly in from a random spot.
    if (!b.placed) { b.x = b.tx; b.y = b.ty; b.placed = true; }
    if (!S.started) {
      S.started = true;
      statusEl.setAttribute("aria-hidden", "true");
      statusEl.style.opacity = 0;
    }
    return true;
  }

  // ---------------- brushes ----------------
  function makeBrush(i) {
    return { id: i, name: NAMES[i % NAMES.length], color: COLORS[(i * 7) % COLORS.length],
      x: viewW * rnd(0.3, 0.9), y: rnd(150, 500), vx: 0, vy: 0, ivx: 0, ivy: 0, ang: -0.95, state: "idle", job: null, item: null,
      placed: false, presence: 0, lift: 1, phase: rnd(0, 6.28), tx: 0, ty: 0, svx: 0, svy: 0, home: null, rested: true, delay: 0 };
  }
  var tmp = [0, 0];
  function stepBrush(b, dt, idle, anchor, mouseActive) {
    // the scroll just passed this spot (unless the brush is on its way to a mark out there)
    if (b.state !== "paint" && b.x < S.camX + EDGE && !(b.state === "travel" && b.tx < S.camX + EDGE)) b.x = S.camX + EDGE;
    var px = b.x, py = b.y, t = dt, picks = 0;
    while (t > 1e-5) {
      if (b.state === "idle") {
        if (picks >= 8 || !pickWork(b)) break;
        if (!b.presence) { px = b.x; py = b.y; }
        picks++;
      }
      if (b.state === "travel") { // lifted: on its spring to the start of the next visible stretch
        if (b.delay > 0) { var held = Math.min(b.delay, t); b.delay -= held; t -= held; continue; }
        var slice = Math.min(t, 1 / 120); // so it touches down close to the right moment
        t -= slice;
        b.lift += (1 - b.lift) * Math.min(1, slice * 9);
        if (HAND.spring(b, SPRING, slice)) { b.state = "paint"; b.item.d = b.item.iv[2 * b.item.seg]; }
        continue;
      }
      if (b.state === "paint") {
        // A hand's pace: slow into bends and corners, run on the straights. The stretch still takes
        // len / PAINT_SPEED, so the average speed and the ink per second do not depend on its shape.
        var it = b.item, from = it.iv[2 * it.seg], len = it.iv[2 * it.seg + 1] - from;
        var duration = it.washTime || Math.max(0.035, len / PAINT_SPEED);
        if (!it.elapsed) { it.t0 = HAND.timeAt(it.tm, it.L, from); it.t1 = HAND.timeAt(it.tm, it.L, from + len); }
        var spent = Math.min(t, duration - it.elapsed);
        it.elapsed += spent; t -= spent;
        var u = it.elapsed / duration;
        it.d = u < 1 ? HAND.distAt(it, it.t0 + (it.t1 - it.t0) * u) : from + len;
        tracePoint(it, it.d, tmp); b.x = tmp[0]; b.y = tmp[1];
        b.lift += (0 - b.lift) * Math.min(1, spent * 11);
        if (it.elapsed >= duration - 1e-6) {
          it.elapsed = 0;
          if (2 * (it.seg + 1) < it.iv.length) { // hidden stretch ahead: lift over it
            it.seg++;
            tracePoint(it, it.iv[2 * it.seg], tmp); b.tx = tmp[0]; b.ty = tmp[1];
            b.state = "travel"; b.svx = b.vx; b.svy = b.vy;
            continue;
          }
          it.d = it.L;
          var j = b.job;
          b.state = "idle"; b.job = null; b.item = null;
          j.hands--;
          finishItem(j, it);
        }
      }
    }
    if (b.state === "idle") b.rested = true; // found nothing to do
    if (b.state === "idle" && t > 1e-5) idleFlock(b, t, idle, anchor, mouseActive);
    // Let a resting brush recede rather than compete with the ink.
    var target = b.state === "idle" ? 0.16 : 1;
    b.presence += (target - b.presence) * Math.min(1, dt * (target > b.presence ? 6 : 3));
    if (dt > 0) { var nvx = (b.x - px) / dt, nvy = (b.y - py) / dt; b.vx += (nvx - b.vx) * dt * 9; b.vy += (nvy - b.vy) * dt * 9; }
  }

  function idleFlock(b, dt, idle, anchor, mouseActive) {
    var ax = 0, ay = 0, n = idle.length;
    var dx = anchor.x - b.x, dy = anchor.y - b.y, d = Math.hypot(dx, dy) + 1e-6;
    var R = 40 + n * 2.2, dir = b.id % 2 ? 1 : -1;
    var seek = Math.max(0, d - R) / d;
    ax += dx * seek * 2.4; ay += dy * seek * 2.4;
    ax += (-dy / d) * 110 * dir * Math.min(1, R / d); ay += (dx / d) * 110 * dir * Math.min(1, R / d);
    if (d < R * 0.6) { ax -= dx / d * 150; ay -= dy / d * 150; }
    for (var i = 0; i < n; i++) {
      var o = idle[i];
      if (o === b) continue;
      var ox = b.x - o.x, oy = b.y - o.y, od = Math.hypot(ox, oy);
      if (od < 24 && od > 0) { ax += ox / od * (24 - od) * 22; ay += oy / od * (24 - od) * 22; }
    }
    if (mouseActive) {
      var mx = b.x - mouse.wx, my = b.y - mouse.wy, md = Math.hypot(mx, my);
      if (md < 45 && md > 0) { ax += mx / md * (45 - md) * 40; ay += my / md * (45 - md) * 40; }
    }
    ax += Math.sin(time * 1.3 + b.phase) * 40; ay += Math.cos(time * 1.1 + b.phase * 1.7) * 40;
    var vx = b.ivx, vy = b.ivy;
    vx += ax * dt; vy += ay * dt;
    var sp = Math.hypot(vx, vy);
    if (sp > 240) { vx *= 240 / sp; vy *= 240 / sp; }
    vx *= 1 - Math.min(0.9, dt * 0.6); vy *= 1 - Math.min(0.9, dt * 0.6);
    b.ivx = vx; b.ivy = vy;
    b.x += vx * dt; b.y += vy * dt;
    // stay on screen
    var l = S.camX + 30, r = S.camX + viewW - 30;
    if (b.x < l) b.x += (l - b.x) * Math.min(1, dt * 4);
    if (b.x > r) b.x -= (b.x - r) * Math.min(1, dt * 4);
    b.y = Math.max(25, Math.min(VIEW_H - 40, b.y));
    b.lift += (1 - b.lift) * Math.min(1, dt * 6);
  }

  // ---------------- simulation step ----------------
  function step(dt) {
    time += dt;
    if (!S.genBusy && S.genXmax < S.camX + viewW + GEN_AHEAD) {
      S.genBusy = true;
      var myS = S;
      gen.call("gen").then(function (r) {
        if (myS !== S) return;
        S.genBusy = false;
        S.genXmax = r.xmax;
        S.readyX = r.readyX;
        S.settledX = r.settledX;
        r.items.forEach(function (it) {
          it.state = "pending";
          if (it.svg) S.svgs.push({ key: it.key, seq: it.seq, svg: it.svg });
          S.stats.ink += it.stats.ink; S.stats.kept += it.stats.kept; S.stats.hidden += it.stats.hidden; S.stats.items += it.items.length; S.stats.prims += it.prims.length;
          S.jobs.push(it);
        });
      });
    }
    if (!S.placed) {
      // first screen: wait until every object that reaches into it is final, then start left of all of them
      if (S.settledX < viewW) return;
      var minX = 0;
      S.jobs.forEach(function (j) { if (j.b[0] < viewW) minX = Math.min(minX, j.b[0]); });
      S.camX = minX - EDGE * 2;
      S.placed = true;
      S.entry = reduced() ? ENTRY : 0;
      brushes.forEach(function (b) {
        b.x = S.camX + viewW * rnd(0.18, 0.82); b.y = rnd(150, 500);
        // every city starts with a clean crew: set down at the first mark, faded in, nothing in hand
        b.placed = false; b.presence = 0; b.lift = 1; b.state = "idle"; b.job = null; b.item = null; b.home = null; b.rested = true;
      });
    }
    for (var k = 0; k < S.jobs.length; k++) {
      var j = S.jobs[k];
      if (j.state === "pending" && j.b[0] < S.camX + viewW) goLive(j);
    }
    // brushes
    var mouseActive = mouse.inside && time - mouse.t < 2.5;
    mouse.wx = S.camX + mouse.x / Vc; mouse.wy = mouse.y / Vc;
    var idle = brushes.filter(function (b) { return b.state === "idle"; });
    var anchor = mouseActive ? { x: mouse.wx, y: mouse.wy } :
      { x: S.camX + viewW * (0.8 + 0.05 * Math.sin(time * 0.21)), y: 320 + 70 * Math.sin(time * 0.33) };
    // A few guide strokes, then the detail brushes join in small waves.
    S.entry = Math.min(ENTRY, S.entry + dt);
    var count = Math.min(brushes.length, 3 + Math.floor(brushes.length * smooth(S.entry / ENTRY)));
    for (k = 0; k < count; k++) stepBrush(brushes[k], dt, idle, anchor, mouseActive);
    bakeReady();
    S.jobs = S.jobs.filter(function (j) { return j.state !== "baked"; });
    // camera: the left edge may not pass any stroke that is still unpainted
    var block = Infinity, busy = 0;
    for (k = 0; k < S.jobs.length; k++) {
      j = S.jobs[k];
      if (j.state === "live") {
        for (var oi = 0; oi < j.open.length; oi++) { var oit = j.items[j.open[oi]]; if (oit.s < 2 && oit.bb[0] < block) block = oit.bb[0]; }
        for (var i = j.scan; i < j.items.length; i++) {
          var it = j.items[i];
          if (it.s === 0 && it.bb[2] <= S.camX + EDGE) { skipItem(j, it); if (j.state !== "live") break; continue; }
          if (it.s < 2 && it.bb[0] < block) block = it.bb[0];
        }
      }
    }
    if ((S.readyX || 0) < S.camX + viewW + 1600) block = Math.min(block, S.camX + EDGE); // objects here are not final yet
    S.block = block;
    for (k = 0; k < brushes.length; k++) if (brushes[k].state !== "idle") busy++;
    var pace = CAM_BASE * (1 + 1.4 * (1 - busy / brushes.length));
    var room = (block - EDGE - S.camX) / (viewW * 0.2);
    var want = S.started ? pace * Math.max(0, Math.min(1, room)) : 0;
    S.camV += (want - S.camV) * Math.min(1, dt * 2);
    S.camX = Math.min(S.camX + S.camV * dt, Math.max(S.camX, block - EDGE));
    S.tiles.forEach(function (t, i) { if (t.x0 + TILE_W < S.camX - 64) S.tiles.delete(i); });
  }

  // ---------------- drawing ----------------
  // Finished artwork (tiles + object layers) is merged into one composite image a few times a second; each frame
  // only draws that image at the camera offset, plus strokes landed since the merge and strokes in flight.
  // Redrawing ~120 layers + tiles every frame held a Fire TV Stick 4K (PowerVR GE9215) to ~7 fps. ?composite=0 = old path.
  var COMPOSITE = true, COMP_DT = 125, COMP_M = 96, comp = null, landed = [];
  try { COMPOSITE = new URLSearchParams(location.search).get("composite") !== "0"; } catch (e) {}
  // ?brushes=0 = hide the brush cursors and show only the drawing as it appears; ?brushes=N = a crew of N (1-60)
  var SHOW_BRUSHES = true;
  try {
    var bq = new URLSearchParams(location.search).get("brushes");
    if (bq === "0") SHOW_BRUSHES = false;
    else if (bq && +bq >= 1) BRUSHES = Math.min(60, Math.round(+bq));
    // "reduce motion" set on the device: start calmer, with the moving brush cursors hidden (the drawing
    // still appears). ?brushes=N or the Brushes button brings them back.
    else if (bq === null && reduced()) SHOW_BRUSHES = false;
  } catch (e) {}
  function sortedLayers() {
    return S.jobs.filter(function (j) { return (j.state === "live" || j.state === "done") && j.layer; })
      .sort(function (a, b) { return before(a, b) ? -1 : 1; });
  }
  function rebuildComposite(now) {
    // Keep the ink on the same pixel grid between merges; only the camera
    // blit should move it. Fractional rebuild origins make fine lines pulse.
    var x0 = Math.floor((S.camX - COMP_M) * TS) / TS, w = viewW + 2 * COMP_M;
    var cw = Math.ceil(w * TS), ch = Math.ceil(VIEW_H * TS);
    if (!comp || comp.cv.width !== cw || comp.cv.height !== ch) {
      var cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
      comp = { cv: cv, ctx: cv.getContext("2d") };
    }
    var c = comp.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cw, ch);
    S.tiles.forEach(function (t) {
      if (t.x0 + TILE_W < x0 || t.x0 > x0 + w) return;
      c.drawImage(t.cv, (t.x0 - x0) * TS, 0);
    });
    var layers = sortedLayers();
    for (var k = 0; k < layers.length; k++) {
      var j = layers[k];
      if (j.lx0 > x0 + w || j.lx0 + j.layer.width / TS < x0) continue;
      c.drawImage(j.layer, (j.lx0 - x0) * TS, j.ly0 * TS);
    }
    comp.x0 = x0; comp.w = w; comp.t = now; comp.S = S;
    landed = [];
  }
  function drawInk() {
    var c = inkCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, inkCv.width, inkCv.height);
    var sc = Vd / TS, k, j, i, it;
    if (COMPOSITE) {
      var now = performance.now();
      if (!comp || comp.S !== S || now - comp.t > COMP_DT || S.camX < comp.x0 + 4 || S.camX + viewW > comp.x0 + comp.w - 4) rebuildComposite(now);
      c.drawImage(comp.cv, (comp.x0 - S.camX) * Vd, 0, comp.cv.width * sc, comp.cv.height * sc);
      c.setTransform(Vd, 0, 0, Vd, -S.camX * Vd, 0);
      for (k = 0; k < landed.length; k++) { var l = landed[k]; c.drawImage(l.sc, l.ox, l.oy, l.sc.width / TS, l.sc.height / TS); }
      for (k = 0; k < S.jobs.length; k++) {
        j = S.jobs[k];
        if (j.state !== "live" || !j.open.length) continue;
        for (i = 0; i < j.open.length; i++) {
          it = j.items[j.open[i]];
          if (it.s === 1) paintPartial(c, j, it);
          else if (it.s === 2) drawScratch(c, it);
        }
      }
      return;
    }
    S.tiles.forEach(function (t) {
      var x = (t.x0 - S.camX) * Vd;
      if (x > inkCv.width || x + TILE_W * Vd < 0) return;
      c.drawImage(t.cv, x, 0, t.cv.width * sc, t.cv.height * sc);
    });
    var layers = sortedLayers();
    for (k = 0; k < layers.length; k++) {
      j = layers[k];
      if ((j.lx0 - S.camX) * Vd > inkCv.width || (j.lx0 + j.layer.width / TS - S.camX) * Vd < 0) continue;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(j.layer, (j.lx0 - S.camX) * Vd, j.ly0 * Vd, j.layer.width * sc, j.layer.height * sc);
      if (j.state !== "live" || !j.open.length) continue;
      // strokes in flight, in the object's own drawing order
      c.setTransform(Vd, 0, 0, Vd, -S.camX * Vd, 0);
      for (i = 0; i < j.open.length; i++) {
        it = j.items[j.open[i]];
        if (it.s === 1) paintPartial(c, j, it);
        else if (it.s === 2) drawScratch(c, it);
      }
    }
  }

  function brushPath(c) {
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(4, -4.2, 11, -3.6); c.lineTo(11, 3.6); c.quadraticCurveTo(4, 4.2, 0, 0); c.closePath();
  }
  function handlePath(c) {
    c.beginPath(); c.moveTo(17.5, -3.6); c.lineTo(41, -2.3); c.arc(41, 0, 2.3, -Math.PI / 2, Math.PI / 2); c.lineTo(17.5, 3.6); c.closePath();
  }
  // Brushes are drawn once per colour into sprites (painting / lifted, plus a shared shadow) and stamped each frame.
  // Drawing 30 gradient brushes from paths every frame cost a Fire TV Stick 4K ~45 fps on its own.
  var SPR = { pad: 8, x0: -2, y0: -6, w: 52, h: 12 }, sprites = {}, sprScale = 0;
  function brushSprite(color, painting) {
    var key = color + (painting ? "p" : "l"), sp = sprites[key];
    if (sp && sprScale === dpr) return sp;
    if (sprScale !== dpr) { sprites = {}; sprScale = dpr; }
    var k = dpr * 1.15, P = SPR.pad, cv = document.createElement("canvas");
    cv.width = Math.ceil((SPR.w + 2 * P) * k); cv.height = Math.ceil((SPR.h + 2 * P) * k);
    var c = cv.getContext("2d");
    c.setTransform(k, 0, 0, k, (P - SPR.x0) * k, (P - SPR.y0) * k);
    if (color === "shadow") { c.fillStyle = "#000"; c.beginPath(); c.roundRect(0, -3.6, 40, 7.2, 3.6); c.fill(); return (sprites[key] = cv); }
    c.lineJoin = "round"; c.strokeStyle = "rgba(255,255,255,0.95)"; c.lineWidth = 3.2;
    brushPath(c); c.stroke();
    c.beginPath(); c.roundRect(10, -4.4, 8, 8.8, 1.5); c.stroke();
    handlePath(c); c.stroke();
    c.fillStyle = color; c.strokeStyle = "rgba(0,0,0,0.45)"; c.lineWidth = 0.8;
    handlePath(c); c.fill(); c.stroke();
    c.fillStyle = "rgba(255,255,255,0.28)"; c.fillRect(19, -2.6, 20, 1.3);
    var fg = c.createLinearGradient(0, -4.4, 0, 4.4);
    fg.addColorStop(0, "#e9e6df"); fg.addColorStop(0.5, "#a9a59c"); fg.addColorStop(1, "#6f6b63");
    c.fillStyle = fg; c.beginPath(); c.roundRect(10, -4.4, 8, 8.8, 1.5); c.fill(); c.stroke();
    var bg = c.createLinearGradient(0, 0, 11, 0);
    bg.addColorStop(0, "#141210"); bg.addColorStop(painting ? 0.85 : 0.45, "#2a2622"); bg.addColorStop(1, "#b89b72");
    c.fillStyle = bg; brushPath(c); c.fill();
    c.strokeStyle = "rgba(0,0,0,0.5)"; c.stroke();
    return (sprites[key] = cv);
  }
  function stamp(c, cv) { var P = SPR.pad; c.drawImage(cv, SPR.x0 - P, SPR.y0 - P, SPR.w + 2 * P, SPR.h + 2 * P); }
  function drawBrush(c, b, sx, sy) {
    var painting = b.state === "paint";
    var s = Math.min(0.84, 0.55 + W / 4000) * (1 + b.lift * 0.06);
    var alpha = c.globalAlpha * b.presence * (0.9 - b.lift * 0.46);
    c.save();
    c.translate(sx, sy); c.rotate(b.ang); c.scale(s, s);
    if (b.lift > 0.3) {
      c.globalAlpha = alpha * 0.18 * b.lift; c.translate(3, 5); stamp(c, brushSprite("shadow")); c.translate(-3, -5);
    }
    c.globalAlpha = alpha;
    stamp(c, brushSprite(b.color, painting));
    c.restore();
    if (showNames) {
      c.save();
      c.font = "600 10.5px ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif";
      if (!b.labelWidth) b.labelWidth = c.measureText(b.name).width;
      var tw = b.labelWidth, lx = sx + 8 + tw + 10 > W - 4 ? sx - 8 - tw - 10 : sx + 8, ly = sy + 10;
      c.fillStyle = b.color; c.beginPath(); c.roundRect(lx, ly, tw + 10, 16, 8); c.fill();
      c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(b.name, lx + 5, ly + 8.5);
      c.restore();
    }
  }
  // One frozen sheet, not a second running city. Flatten the actual paper and
  // ink before changing palettes. The cursor canvas doubles as the overlay,
  // so there's no extra full-screen layer during ordinary scrolling.
  var paperTile = null, turn = null, feather = null;
  function saveSheet() {
    if (!S || (!S.started && !turn)) return;
    var cv = document.createElement("canvas");
    cv.width = inkCv.width; cv.height = inkCv.height;
    var c = cv.getContext("2d"), night = document.body.classList.contains("night");
    c.save();
    c.scale(dpr, dpr);
    c.fillStyle = paperTile ? c.createPattern(paperTile, "repeat") : night ? "#151b31" : "#f6f4ef";
    c.fillRect(0, 0, W, H);
    c.restore();
    if (!night) c.globalCompositeOperation = "multiply";
    c.drawImage(inkCv, 0, 0);
    c.globalCompositeOperation = "source-over";
    // A second request mid-dissolve starts with exactly the current blend.
    if (turn) c.drawImage(curCv, 0, 0);
    // Snapshot the brushes (not the live objects) so the lift-out keeps the poses they had at the handoff.
    var poses = !turn && SHOW_BRUSHES ? brushes.filter(function (b) { return b.placed; }).map(function (b) {
      return { x: b.x, y: b.y, ang: b.ang, lift: b.lift, presence: b.presence, color: b.color,
               state: b.state, name: b.name, labelWidth: b.labelWidth, placed: true };
    }) : [];
    turn = { cv: cv, poses: poses, camX: S.camX, night: night, age: 0, progress: 0 };
    if (!feather && !reduced()) {
      // Wide, slightly uneven waterline, sampled from a small reusable mask.
      feather = document.createElement("canvas");
      feather.width = 512; feather.height = 64;
      var f = feather.getContext("2d"), mask = f.createImageData(512, 64);
      for (var y = 0; y < 64; y++) {
        var edge = 256 + 9 * Math.sin(y * 0.12) + 3 * Math.sin(y * 0.37);
        for (var x = 0; x < 512; x++) mask.data[(y * 512 + x) * 4 + 3] = 255 * smooth(0.5 + (edge - x) / 208);
      }
      f.putImageData(mask, 0, 0);
    }
  }
  function drawTurn(c, dt) {
    turn.age += dt;
    // Hold for a slow generator; don't spend the transition on empty paper.
    if (S.started) turn.progress += dt / TURN;
    var p = turn.progress;
    if (p >= 1 || (S.started && reduced())) { turn = null; return; }
    var w = curCv.width, h = curCv.height;
    c.save();
    if (turn.night !== NIGHT) c.globalAlpha = 1 - smooth(p);
    c.drawImage(turn.cv, 0, 0, w, h);
    if (p > 0 && feather && turn.night === NIGHT) {
      c.globalCompositeOperation = "destination-out";
      c.drawImage(feather, (1 - p) * 384, 0, 128, 64, 0, 0, w, h);
    }
    c.restore();
    if (SHOW_BRUSHES && turn.age < LIFT_OUT && !reduced()) {
      c.save(); c.scale(dpr, dpr);
      c.globalAlpha = 1 - smooth(turn.age / LIFT_OUT);
      for (var i = 0; i < turn.poses.length; i++) {
        var b = turn.poses[i];
        if (b.placed) drawBrush(c, b, (b.x - turn.camX) * Vc, b.y * Vc);
      }
      c.restore();
    }
  }
  function drawCursors(dt) {
    var c = curCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, curCv.width, curCv.height);
    if (turn) drawTurn(c, dt);
    if (!SHOW_BRUSHES) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var k = 0; k < brushes.length; k++) {
      var b = brushes[k];
      if (!b.placed) continue;
      // Don't show a new tip until the sheet beneath it has come through.
      if (turn) {
        var x = (b.x - S.camX) / viewW;
        c.globalAlpha = turn.night !== NIGHT ? smooth(turn.progress) : smooth((turn.progress * 3 - x - 0.3) / 1.4);
      }
      var tilt = Math.max(-0.28, Math.min(0.28, b.vx / 1600));
      var wob = Math.sin(time * 5 + b.phase) * 0.035 * (1 - b.lift);
      b.ang += (-0.95 + tilt + wob - b.ang) * Math.min(1, dt * 7);
      drawBrush(c, b, (b.x - S.camX) * Vc, b.y * Vc);
    }
    c.globalAlpha = 1;
  }

  // ---------------- loop ----------------
  var last = performance.now(), perf = { step: 0, ink: 0, cur: 0, n: 0 };
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (S && gen) {
      var t0 = performance.now();
      if (!paused) {
        var simDt = dt * speedMult, sub = Math.ceil(simDt / 0.034);
        for (var i = 0; i < sub; i++) step(simDt / sub);
      }
      var t1 = performance.now();
      drawInk();
      var t2 = performance.now();
      if (turn || SHOW_BRUSHES) drawCursors(paused ? 0 : dt);
      perf.step += t1 - t0; perf.ink += t2 - t1; perf.cur += performance.now() - t2; perf.n++;
    }
    requestAnimationFrame(frame);
  }

  function start(seed) {
    saveSheet();
    if (gen) gen.kill();
    gen = makeGenerator();
    S = freshState(seed);
    comp = null; landed = [];
    brushes = [];
    for (var i = 0; i < BRUSHES; i++) brushes.push(makeBrush(i));
    document.getElementById("seed").textContent = seed;
    document.body.classList.toggle("night", NIGHT);
    setOn("night", NIGHT);
    if (!turn) {
      statusEl.removeAttribute("aria-hidden");
      statusEl.style.opacity = 1;
      statusEl.innerHTML = NIGHT ? "lighting the lamps&hellip;" : "laying the first stones&hellip;";
    } else drawCursors(0);
    try { history.replaceState(null, "", pageQuery(seed)); } catch (e) {}
    // init then paper are queued before any chunk request, so a seed always gives the same landscape
    gen.call("init", { seed: seed, dbg: DEBUG, night: NIGHT });
    var current = S;
    gen.call("paper").then(function (px) {
      if (S !== current) return;
      var cv = document.createElement("canvas");
      cv.width = cv.height = 512;
      cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px), 512, 512), 0, 0);
      paperTile = cv;
      paperEl.style.backgroundImage = "url(" + cv.toDataURL() + ")";
    });
  }
  var q = null, TV = false, NIGHT_Q = null;
  // ?night (or ?night=1) = night version; ?night=auto = night while the sun is down, checked at each new city.
  // The sun needs a place: ?lat=..&lon=.. (decimal degrees, east positive). Without them, auto = 19:00 to 07:00 local time.
  var LAT = NaN, LON = NaN;
  try { var sp = new URLSearchParams(location.search); LAT = parseFloat(sp.get("lat")); LON = parseFloat(sp.get("lon")); } catch (e) {}
  // Solar elevation in degrees (low-precision almanac formulas, good to about a minute of sunrise time)
  function sunAltitude(lat, lon, t) {
    var R = Math.PI / 180, d = t / 864e5 - 10957.5;
    var g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d;
    var L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * R, e = (23.439 - 3.6e-7 * d) * R;
    var ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    var H = (18.697374558 + 24.06570982441908 * d) * 15 * R + lon * R - ra;
    return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(H)) / R;
  }
  // The address bar shows the current city (?seed=) so it can be shared; display options ride along so a
  // reload or a bookmark (or a home-screen icon) keeps them.
  var KEEP_PARAMS = ["tv", "brushes", "maxw", "awake", "composite"];
  function pageQuery(seed) {
    var cur = new URLSearchParams(location.search), out = "?seed=" + encodeURIComponent(seed);
    if (NIGHT_Q) out += "&night=" + NIGHT_Q;
    if (isFinite(LAT) && isFinite(LON)) out += "&lat=" + LAT + "&lon=" + LON;
    KEEP_PARAMS.forEach(function (k) {
      if (!cur.has(k)) return;
      var v = cur.get(k); out += "&" + k + (v ? "=" + encodeURIComponent(v) : "");
    });
    return out;
  }
  function nightNow() {
    if (!NIGHT_Q) return false; if (NIGHT_Q !== "auto") return true;
    if (isFinite(LAT) && isFinite(LON)) return sunAltitude(LAT, LON, Date.now()) < -0.833; // sunset to sunrise
    var h = new Date().getHours(); return h >= 19 || h < 7;
  }
  try { NIGHT_Q = new URLSearchParams(location.search).get("night"); if (NIGHT_Q === "") NIGHT_Q = "1"; } catch (e) {}
  NIGHT = nightNow();
  try { TV = new URLSearchParams(location.search).has("tv"); q = new URLSearchParams(location.search).get("seed"); DEBUG = new URLSearchParams(location.search).has("debug"); } catch (e) {}
  // Launched from a home-screen icon: the saved link may carry the seed of the day it was added, so
  // start a fresh city each launch, and keep the screen on.
  var STANDALONE = false;
  // Only a real home-screen launch counts: the manifest opens ./?app, and iOS reports navigator.standalone.
  // Not "display-mode: fullscreen": a browser in F11 or kiosk mode, or a TV web-view, can match that too.
  try { STANDALONE = new URLSearchParams(location.search).has("app") || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches; } catch (e) {}
  // start() strips ?app from the address, so remember the launch for this tab's session: a reload, or
  // Android restoring the installed app at its last ?seed= URL, stays in app mode. sessionStorage is per
  // tab, so a normal tab or a link copied out of the app does not inherit it.
  try {
    if (STANDALONE) sessionStorage.setItem("medina-app", "1");
    else STANDALONE = sessionStorage.getItem("medina-app") === "1";
  } catch (e) {}
  if (STANDALONE) q = null;
  start(q || String(Date.now()));

  // ?awake (or a home-screen launch): keep the screen from sleeping, for a tablet or phone left on a stand.
  // Not the default: as a desktop or TV screensaver the display should still be allowed to power off.
  var AWAKE = STANDALONE, wakeLock = null;
  try { AWAKE = AWAKE || new URLSearchParams(location.search).has("awake"); } catch (e) {}
  function keepAwake() {
    if (!AWAKE || wakeLock || document.visibilityState !== "visible" || !navigator.wakeLock) return;
    navigator.wakeLock.request("screen").then(function (l) {
      wakeLock = l; l.addEventListener("release", function () { wakeLock = null; });
    }).catch(function () {});
  }
  document.addEventListener("visibilitychange", keepAwake);
  window.addEventListener("pointerdown", keepAwake);   // some browsers only grant it after a tap
  keepAwake();

  // Hosted copies ship a web-app manifest + icons next to the page (for "Add to Home Screen"). Link it only
  // when it is really there, so a lone downloaded file or a bare copy on a server makes no failing requests.
  if (/^https?:$/.test(location.protocol) && window.fetch) {
    fetch("manifest.webmanifest", { method: "HEAD" }).then(function (r) {
      if (!r.ok) return;
      var m = document.createElement("link"); m.rel = "manifest"; m.href = "manifest.webmanifest"; document.head.appendChild(m);
      var a = document.createElement("link"); a.rel = "apple-touch-icon"; a.href = "assets/icon-180.png"; document.head.appendChild(a);
      var f = document.querySelector('link[rel="icon"]'); if (f) f.href = "assets/icon-192.png";
    }).catch(function () {});
  }
  requestAnimationFrame(frame);

  // ---------------- UI ----------------
  var ui = document.getElementById("ui");
  var ICON_PAUSE = '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor"/><rect x="7.4" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor"/></svg>';
  var ICON_PLAY = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.6v8.8l7-4.4z" fill="currentColor"/></svg>';
  document.getElementById("pause").innerHTML = ICON_PAUSE;
  // Accessibility: toggle buttons carry aria-pressed, and changes are read out through the polite #announce
  // region. Only called from UI actions, never from the render loop.
  var announceEl = document.getElementById("announce");
  function announce(msg) { announceEl.textContent = msg; }
  function setOn(id, on) { var el = document.getElementById(id); el.classList.toggle("on", on); el.setAttribute("aria-pressed", on ? "true" : "false"); }
  function setSpeed(m, quiet) {
    speedMult = m;
    document.querySelectorAll("[data-speed]").forEach(function (el) {
      var on = +el.dataset.speed === m;
      el.classList.toggle("on", on); el.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (!quiet) announce("Speed " + m + "×");
  }
  function togglePause() {
    paused = !paused;
    var el = document.getElementById("pause");
    el.innerHTML = paused ? ICON_PLAY : ICON_PAUSE;
    el.setAttribute("aria-label", paused ? "Play" : "Pause"); el.title = paused ? "Play (Space)" : "Pause (Space)";
    announce(paused ? "Paused" : "Playing");
  }
  function toggleNames() { showNames = !showNames; setOn("names", showNames); announce(showNames ? "Names shown" : "Names hidden"); }
  // The brushes keep painting even when hidden. Keep any outgoing sheet visible.
  function toggleBrushes() {
    SHOW_BRUSHES = !SHOW_BRUSHES;
    setOn("brushes", SHOW_BRUSHES);
    if (!SHOW_BRUSHES) drawCursors(0);
    announce(SHOW_BRUSHES ? "Brushes shown" : "Brushes hidden");
  }
  // A hidden toolbar is also taken out of the Tab order (CSS visibility); H brings it back.
  function toggleUI() {
    var hide = ui.classList.toggle("hidden");
    if (hide && ui.contains(document.activeElement)) document.activeElement.blur();
    announce(hide ? "Toolbar hidden, press H to show it" : "Toolbar shown");
  }
  function newSeed() { NIGHT = nightNow(); start(String(Math.floor(NRAND() * 1e9))); announce("New city, seed " + S.seed); }
  function toggleNight() { NIGHT = !NIGHT; NIGHT_Q = NIGHT ? "1" : null; start(S.seed); announce(NIGHT ? "Night" : "Day"); }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
  }
  setSpeed(1, true);
  setOn("brushes", SHOW_BRUSHES); setOn("names", showNames); setOn("night", NIGHT);
  // ?tv = screensaver mode (Fire TV Cube): no toolbar, no name tags; brushes still paint
  if (TV) ui.style.display = "none";   // read before start() rewrites the URL to ?seed=
  document.getElementById("pause").onclick = togglePause;
  document.querySelectorAll("[data-speed]").forEach(function (el) { el.onclick = function () { setSpeed(+el.dataset.speed); }; });
  document.getElementById("names").onclick = toggleNames;
  document.getElementById("brushes").onclick = toggleBrushes;
  document.getElementById("night").onclick = toggleNight;
  document.getElementById("reseed").onclick = newSeed;
  document.getElementById("full").onclick = fullscreen;
  document.getElementById("hide").onclick = toggleUI;
  // A mouse click leaves focus on the button, so Space would press it again instead of pausing.
  // Pointer clicks have detail > 0 (keyboard Space/Enter clicks have 0): drop focus after those.
  ui.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button");
    if (b && e.detail > 0) b.blur();
  }, true);
  window.addEventListener("keydown", function (e) {
    // leave browser shortcuts (Ctrl/Cmd/Alt + key) alone, and let Space/Enter press a focused button
    if (e.ctrlKey || e.metaKey || e.altKey || !e.key) return;
    var k = e.key.toLowerCase();
    if ((k === " " || k === "enter") && e.target.closest && e.target.closest("button")) return;
    if (k === " ") { togglePause(); e.preventDefault(); }
    else if (k === "1") setSpeed(1); else if (k === "2") setSpeed(2); else if (k === "3") setSpeed(4);
    else if (k === "l") toggleNames(); else if (k === "b") toggleBrushes(); else if (k === "m") toggleNight(); else if (k === "n") newSeed();
    else if (k === "h") toggleUI(); else if (k === "f") fullscreen();
  });
  window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = time; mouse.inside = true; });
  document.addEventListener("pointerleave", function () { mouse.inside = false; });
  // debug: land every live item at once, to compare the result with shan-shui's own SVG
  function instant() {
    brushes.forEach(function (b) { b.state = "idle"; b.job = null; b.item = null; b.home = null; });
    S.jobs.forEach(function (j) { if (j.state === "pending" && j.b[0] < S.camX + viewW) goLive(j); });
    S.jobs.forEach(function (j) {
      if (j.state !== "live") return;
      for (var i = 0; j.state === "live" && i < j.items.length; i++) {
        var it = j.items[i];
        if (it.s === 0) claim(j, it);
        if (it.s === 1) { it.d = it.L; finishItem(j, it); }
      }
    });
    bakeReady();
  }
  window.__swarm = { instant: instant, drawInk: function () { drawInk(); }, pause: function (v) { paused = v; }, get TS() { return TS; }, get state() { return S; }, get brushes() { return brushes; }, get viewW() { return viewW; }, perf: function () { var r = { step: perf.step / perf.n, ink: perf.ink / perf.n, cur: perf.cur / perf.n }; perf.step = perf.ink = perf.cur = perf.n = 0; return r; } };
})();
