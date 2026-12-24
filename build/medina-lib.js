  // =====================================================================================
  // Medina generator: an endless hillside city of whitewashed houses, domes, minarets,
  // kasbah towers and palms, drawn as pen strokes. Written for this project.
  // Output contract (same as shan-shui-inf's, so the parser/occlusion/brush engine is shared):
  //   MEM.chunks = [{ tag, x, y (depth key: larger = nearer), canv (SVG polylines) }], sorted by y.
  //   Pen lines are ribbons tagged data-k='s'; white fills are erasers (bodies); other fills are washes.
  // =====================================================================================
  var INK, INK_FAR, INK_MID, INK_FILL, GOLD, GOLD_PALE, GOLD_INK, BLUE, BLUE_PALE, BLUE_INK, LIT, TINT, HILL_TINT, NIGHT = false;
  var WHITE = "white";
  var VIEW_H = 700, GROUND = 714, ROW_DY = 50, NROWS = 11, SCALE = 1.18;
  // Air between the rows: rows further back are drawn lighter (ink mixed towards the paper) and thinner.
  var PAPER_DAY = [246, 244, 239], PAPER_NIGHT = [21, 27, 49], BACK_FADE = 0.35, BACK_THIN = 0.18;
  var ROW_INKS = [], ROW_W = 1;

  // OKLab, after Björn Ottosson's published conversion (public domain / MIT).
  function toOklab(c) {
    var v = c.map(function (u) { u /= 255; return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); });
    var l = Math.cbrt(0.4122214708 * v[0] + 0.5363325363 * v[1] + 0.0514459929 * v[2]);
    var m = Math.cbrt(0.2119034982 * v[0] + 0.6806995451 * v[1] + 0.1073969566 * v[2]);
    var k = Math.cbrt(0.0883024619 * v[0] + 0.2817188376 * v[1] + 0.6299787005 * v[2]);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * k, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * k,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * k];
  }
  function fromOklab(L) {
    var l = Math.pow(L[0] + 0.3963377774 * L[1] + 0.2158037573 * L[2], 3);
    var m = Math.pow(L[0] - 0.1055613458 * L[1] - 0.0638541728 * L[2], 3);
    var k = Math.pow(L[0] - 0.0894841775 * L[1] - 1.2914855480 * L[2], 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * k, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * k,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * k].map(function (u) {
      u = u <= 0.0031308 ? u * 12.92 : 1.055 * Math.pow(u, 1 / 2.4) - 0.055;
      return Math.round(255 * Math.max(0, Math.min(1, u)));
    });
  }
  // an rgba() colour moved the share t of the way to the paper; its alpha stays
  function towardsPaper(col, paper, t) {
    var n = col.match(/[\d.]+/g).map(Number), a = toOklab(n.slice(0, 3)), b = toOklab(paper);
    var c = fromOklab(a.map(function (u, i) { return u + (b[i] - u) * t; }));
    return "rgba(" + c.join(",") + "," + n[3] + ")";
  }
  // switches the pen to the colours and weight of row r (0 = front)
  function setRow(r) {
    var p = ROW_INKS[r];
    INK = p[0]; INK_FAR = p[1]; INK_MID = p[2]; INK_FILL = p[3]; GOLD = p[4]; GOLD_PALE = p[5]; GOLD_INK = p[6];
    BLUE = p[7]; BLUE_PALE = p[8]; BLUE_INK = p[9]; LIT = p[10];
    ROW_W = 1 - BACK_THIN * r / (NROWS - 1);
  }
  // Day: black ink on paper. Night: chalk lines on indigo, windows lit gold, bodies faintly tinted.
  function setNight(n) {
    NIGHT = !!n;
    if (!NIGHT) {
      INK = "rgba(30,27,24,0.93)"; INK_FAR = "rgba(30,27,24,0.42)"; INK_MID = "rgba(30,27,24,0.7)"; INK_FILL = "rgba(30,27,24,0.88)";
      GOLD = "rgba(201,151,48,0.8)"; GOLD_PALE = "rgba(214,170,78,0.55)"; GOLD_INK = "rgba(150,106,24,0.95)";
      BLUE = "rgba(30,72,160,0.82)"; BLUE_PALE = "rgba(64,112,190,0.5)"; BLUE_INK = "rgba(24,56,130,0.95)";
      LIT = INK_FILL; TINT = null; HILL_TINT = null;
    } else {
      INK = "rgba(238,232,216,0.92)"; INK_FAR = "rgba(220,218,230,0.3)"; INK_MID = "rgba(232,228,216,0.6)"; INK_FILL = "rgba(7,10,24,0.9)";
      GOLD = "rgba(232,182,76,0.88)"; GOLD_PALE = "rgba(232,186,90,0.5)"; GOLD_INK = "rgba(246,206,120,0.95)";
      BLUE = "rgba(70,124,214,0.85)"; BLUE_PALE = "rgba(90,140,220,0.4)"; BLUE_INK = "rgba(150,186,246,0.95)";
      LIT = "rgba(246,196,92,0.9)"; TINT = "rgba(190,204,255,0.07)"; HILL_TINT = "rgba(4,6,18,0.4)";
    }
    // the colours of every row, worked out once per theme
    var front = [INK, INK_FAR, INK_MID, INK_FILL, GOLD, GOLD_PALE, GOLD_INK, BLUE, BLUE_PALE, BLUE_INK, LIT];
    ROW_INKS = [front];
    for (var r = 1; r < NROWS; r++) ROW_INKS.push(front.map(function (c) {
      return towardsPaper(c, NIGHT ? PAPER_NIGHT : PAPER_DAY, BACK_FADE * r / (NROWS - 1));
    }));
    setRow(0);
  }
  setNight(false);
  function OPEN() { return NIGHT && Math.random() < 0.42 ? LIT : INK_FILL; } // a window/door opening (lit at night)

  function R(a, b) { return a + Math.random() * (b - a); }
  function RI(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function chance(p) { return Math.random() < p; }
  function wpick(opts) { // [[weight, value], ...]
    var t = 0, i;
    for (i = 0; i < opts.length; i++) t += opts[i][0];
    var r = Math.random() * t;
    for (i = 0; i < opts.length; i++) { r -= opts[i][0]; if (r <= 0) return opts[i][1]; }
    return opts[opts.length - 1][1];
  }

  // ---------------- primitives ----------------
  function poly(pl, fil, str, wid, k) {
    var c = "<polyline points='";
    for (var i = 0; i < pl.length; i++) c += " " + pl[i][0].toFixed(1) + "," + pl[i][1].toFixed(1);
    return c + "' style='fill:" + (fil || "none") + ";stroke:" + (str || fil || "none") + ";stroke-width:" + (wid || 0) + "'" + (k ? " data-k='" + k + "'" : "") + "/>";
  }
  function body(pl, tint) { // opaque white: hides what is behind, never painted (at night also a faint tint wash)
    var t = tint === undefined ? TINT : tint;
    return poly(pl, WHITE) + (t ? poly(pl, t) : "");
  }
  function wash(pl, col) { return poly(pl, col); }    // a filled colour/ink area
  // a solid thing: hides what is behind it, takes an optional colour, then gets its pen outline
  function shape(pl, col, outline, o) { return body(pl) + (col ? wash(pl, col) : "") + pen(outline, o); }

  function densify(pl, step) {
    var out = [pl[0]];
    for (var i = 1; i < pl.length; i++) {
      var a = pl[i - 1], b = pl[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step));
      for (var k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return out;
  }
  // A pen line: the polyline becomes a thin ribbon with a hand-drawn wobble and softly tapered ends.
  // Layout matches shan-shui's stroke(): p0, L1..Lm, pEnd, Rm..R1, p0.
  function pen(pl, o) {
    o = o || {};
    var s = o.s || 1, wid = (o.w || 0.55) * (0.6 + 0.4 * s) * ROW_W, col = o.col || INK, jit = (o.j == null ? 0.45 : o.j) * s;
    if (pl.length < 2) return "";
    var d = densify(pl, o.step || 4.5);
    if (d.length < 3) d = [d[0], [(d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2], d[1]];
    var n0 = Math.random() * 100, n = d.length, i;
    if (jit > 0) for (i = 0; i < n; i++) {
      d[i] = [d[i][0] + (Noise.noise(i * 0.13, n0) - 0.5) * 2 * jit, d[i][1] + (Noise.noise(i * 0.13, n0 + 40) - 0.5) * 2 * jit];
    }
    var Ls = [], Rs = [];
    for (i = 1; i < n - 1; i++) {
      var tx = d[i + 1][0] - d[i - 1][0], ty = d[i + 1][1] - d[i - 1][1], tl = Math.hypot(tx, ty) || 1;
      var nx = -ty / tl, ny = tx / tl, f = i / (n - 1);
      var w = wid * Math.min(1, 0.3 + Math.min(f, 1 - f) * (o.taper || 9)) * (0.75 + 0.5 * Noise.noise(i * 0.35, n0 + 80));
      Ls.push([d[i][0] + nx * w, d[i][1] + ny * w]);
      Rs.push([d[i][0] - nx * w, d[i][1] - ny * w]);
    }
    return poly([d[0]].concat(Ls, [d[n - 1]], Rs.reverse(), [d[0]]), col, col, 0, "s");
  }
  function closed(pl) { return pl.concat([pl[0], pl[1] ? [(pl[0][0] + pl[1][0]) / 2, (pl[0][1] + pl[1][1]) / 2] : pl[0]]); }
  function rect(x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  function circ(cx, cy, r, n) { var p = []; n = n || 24; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; }

  // Arch opening, from bottom-left up and over to bottom-right (open at the bottom).
  function arch(cx, yb, w, h, type) {
    var r = w / 2, p = [], k, N = 14, a, t0, t1, cyc;
    if (type === "pointed") {
      var Rr = w * 0.82, ca = (r - Rr) / Rr, ta = Math.acos(Math.max(-1, Math.min(1, ca))), rise = Rr * Math.sin(ta);
      var ys = yb - Math.max(0, h - rise);
      p.push([cx - r, yb], [cx - r, ys]);
      for (k = 1; k <= N; k++) { a = Math.PI - (Math.PI - ta) * (k / N); p.push([cx - r + Rr + Rr * Math.cos(a), ys - Rr * Math.sin(a)]); }
      for (k = N - 1; k >= 0; k--) { a = Math.PI - (Math.PI - ta) * (k / N); p.push([cx + r - Rr - Rr * Math.cos(a), ys - Rr * Math.sin(a)]); }
      p.push([cx + r, yb]);
      return p;
    }
    if (type === "horseshoe") {
      var rr = r * 1.18, dy = Math.sqrt(rr * rr - r * r), top = rr + dy, jt = yb - Math.max(0, h - top);
      cyc = jt - dy; t0 = Math.atan2(dy, -r); t1 = Math.atan2(dy, r) + Math.PI * 2;
      p.push([cx - r, yb], [cx - r, jt]);
      for (k = 1; k < N * 1.4; k++) { a = t0 + (t1 - t0) * k / (N * 1.4); p.push([cx + rr * Math.cos(a), cyc + rr * Math.sin(a)]); }
      p.push([cx + r, jt], [cx + r, yb]);
      return p;
    }
    // round
    var ys2 = yb - Math.max(0, h - r);
    p.push([cx - r, yb], [cx - r, ys2]);
    for (k = 1; k < N; k++) { a = Math.PI + Math.PI * k / N; p.push([cx + r * Math.cos(a), ys2 + r * Math.sin(a)]); }
    p.push([cx + r, ys2], [cx + r, yb]);
    return p;
  }
  function scaleAbout(pl, cx, cy, f) { return pl.map(function (q) { return [cx + (q[0] - cx) * f, cy + (q[1] - cy) * f]; }); }

  function pointInPoly(x, y, pl) {
    var inside = false;
    for (var i = 0, j = pl.length - 1; i < pl.length; j = i++) {
      var p = pl[i], q = pl[j];
      if ((p[1] > y) !== (q[1] > y) && x < p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])) inside = !inside;
    }
    return inside;
  }
  function onEdge(x, y, pl) {
    for (var i = 0; i < pl.length; i++) {
      var a = pl[i], b = pl[(i + 1) % pl.length], dx = b[0] - a[0], dy = b[1] - a[1];
      var t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < 0.05) return true;
    }
    return false;
  }
  // the pieces of segment a-b that lie inside a polygon
  function clipPoly(a, b, pl) {
    var dx = b[0] - a[0], dy = b[1] - a[1], ts = [0, 1], out = [], open = null, i;
    for (i = 0; i < pl.length; i++) {
      var p = pl[i], q = pl[(i + 1) % pl.length], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
      if (!den) continue;
      var t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort(function (m, n) { return m - n; });
    function at(t) { return [a[0] + dx * t, a[1] + dy * t]; }
    for (i = 0; i + 1 < ts.length; i++) {
      if (ts[i + 1] - ts[i] < 1e-3) continue;
      var mid = at((ts[i] + ts[i + 1]) / 2);
      if (!pointInPoly(mid[0], mid[1], pl)) { open = null; continue; }
      if (open) open[1] = at(ts[i + 1]); else out.push(open = [at(ts[i]), at(ts[i + 1])]);
    }
    return out;
  }
  // Joins clipped pieces into zigzag strokes; lifts the pen where the joining line would leave the shape.
  function zigzag(pieces, pl, kind, o) {
    var c = "", path = [];
    function flush() {
      if (path.length < 2) return;
      if (CHECK) CHECK.fills.push({ kind: kind, shape: pl, path: path });
      c += pen(path, o);
    }
    for (var i = 0; i < pieces.length; i++) {
      var from = path[path.length - 1], to = pieces[i][0];
      for (var f = 0.25; from && f < 1; f += 0.25) {
        var x = from[0] + (to[0] - from[0]) * f, y = from[1] + (to[1] - from[1]) * f;
        if (!pointInPoly(x, y, pl) && !onEdge(x, y, pl)) { flush(); path = []; break; }
      }
      path.push(pieces[i][0], pieces[i][1]);
    }
    flush();
    return c;
  }
  function flipped(pieces) { return pieces.reverse().map(function (p) { return [p[1], p[0]]; }); }
  // Lines of a lattice clipped to a polygon (diagonal 'sebka' grid), drawn as one zigzag stroke per direction.
  function lattice(pl, step, col, s) {
    var xs = pl.map(function (q) { return q[0]; }), ys = pl.map(function (q) { return q[1]; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var c = "", w = x1 - x0, h = y1 - y0;
    if (w < step || h < step) return "";
    for (var dir = -1; dir <= 1; dir += 2) {
      var all = [], n = Math.ceil((w + h) / step), flip = false;
      for (var i = 1; i < n; i++) {
        var off = i * step; // line x - dir*y = const, clipped
        // param: start on top or left edge
        var a = dir > 0 ? [x0 + off, y0] : [x1 - off, y0];
        var b = dir > 0 ? [x0 + off - h, y1] : [x1 - off + h, y1];
        var seg = clipPoly(a, b, pl);
        if (!seg.length) continue;
        all.push.apply(all, flip ? flipped(seg) : seg);
        flip = !flip;
      }
      c += zigzag(all, pl, "lattice", { s: s, w: 0.32, col: col, j: 0.15, step: 3 });
    }
    return c;
  }
  function clipSeg(a, b, x0, y0, x1, y1) { // Liang-Barsky
    var dx = b[0] - a[0], dy = b[1] - a[1], t0 = 0, t1 = 1;
    var P = [-dx, dx, -dy, dy], Q = [a[0] - x0, x1 - a[0], a[1] - y0, y1 - a[1]];
    for (var i = 0; i < 4; i++) {
      if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
      var t = Q[i] / P[i];
      if (P[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    if (t1 - t0 < 1e-3) return null;
    return [[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]];
  }
  // hatching across a rectangle, kept inside the outline of the shape it shades
  function hatch(x0, y0, x1, y1, pl, step, s, col) {
    var all = [], h = y1 - y0, flip = false;
    for (var x = x0 + step * 0.5; x < x1 + h; x += step) {
      var seg = clipSeg([x, y0], [x - h * 0.7, y1], x0, y0, x1, y1);
      var cut = seg ? clipPoly(seg[0], seg[1], pl) : [];
      if (!cut.length) continue;
      all.push.apply(all, flip ? flipped(cut) : cut);
      flip = !flip;
    }
    return zigzag(all, pl, "hatching", { s: s, w: 0.28, col: col || INK_MID, j: 0.2, step: 3 });
  }

  // ---------------- small parts ----------------
  function crescent(cx, cy, r, s) { // outer disc minus an inner disc offset to the right: opens to the right
    var o = [], k, a0 = 0.896, b0 = 1.35;
    for (k = 0; k <= 20; k++) { var a = a0 + (Math.PI * 2 - 2 * a0) * k / 20; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    for (k = 20; k >= 0; k--) { var b = b0 + (Math.PI * 2 - 2 * b0) * k / 20; o.push([cx + 0.45 * r + Math.cos(b) * r * 0.8, cy + Math.sin(b) * r * 0.8]); }
    return wash(o, GOLD) + pen(o, { s: s, w: 0.3, col: GOLD_INK, j: 0.05, step: 2 });
  }
  function finial(cx, yb, s, gold) {
    var c = "", h = R(7, 12) * s, col = gold ? GOLD_INK : INK;
    c += pen([[cx, yb], [cx, yb - h]], { s: s, w: 0.4, col: col, j: 0.05 });
    var y = yb - h * 0.35;
    for (var i = 0; i < RI(1, 3); i++) { var r = (1.8 - i * 0.4) * s; c += wash(circ(cx, y - r, r, 10), gold ? GOLD : INK); y -= r * 2 + 0.6 * s; }
    if (chance(0.55)) c += crescent(cx, yb - h - 2.4 * s, 2.6 * s, s);
    return c;
  }
  // dome profile from left base over to right base
  function domePts(cx, yb, w, type) {
    var r = w / 2, p = [], N = 20, k, t, y;
    for (k = 0; k <= N; k++) {
      t = k / N; // 0 left .. 1 right
      var u = t * 2 - 1; // -1..1
      if (type === "onion") {
        var bulge = 1 + 0.22 * Math.sin(Math.PI * Math.min(1, (1 - Math.abs(u)) * 1.6));
        var hh = Math.sqrt(Math.max(0, 1 - u * u));
        y = yb - r * 1.15 * Math.pow(hh, 0.8) - r * 0.55 * Math.pow(Math.max(0, 1 - Math.abs(u) * 2.2), 2);
        p.push([cx + u * r * bulge, y]);
      } else if (type === "pointed") {
        var hh2 = Math.sqrt(Math.max(0, 1 - u * u));
        y = yb - r * (hh2 * 1.0 + 0.45 * Math.pow(Math.max(0, 1 - Math.abs(u)), 2.2));
        p.push([cx + u * r, y]);
      } else {
        p.push([cx + u * r, yb - r * Math.sqrt(Math.max(0, 1 - u * u)) * (type === "flat" ? 0.7 : 1)]);
      }
    }
    return p;
  }
  function dome(cx, yb, w, s, o) {
    o = o || {};
    var c = "", type = o.type || pick(["half", "onion", "pointed", "half"]);
    var fill = o.fill || wpick([[4, "gold"], [3, "blue"], [3, "white"]]);
    var dh = Math.max(o.drum == null ? R(4, 9) * s : o.drum, o.hide || 0);
    // drum
    var dw = w * 0.92;
    if (dh > 0) {
      c += body(rect(cx - dw / 2, yb - dh, cx + dw / 2, yb));
      c += pen([[cx - dw / 2, yb], [cx - dw / 2, yb - dh], [cx + dw / 2, yb - dh], [cx + dw / 2, yb]], { s: s });
      // drum windows
      var nw = Math.max(1, Math.floor(dw / (7 * s)));
      for (var i = 0; i < nw; i++) {
        var wx = cx - dw / 2 + (i + 0.5) * dw / nw;
        if (dh > 5 * s) c += wash(closed(arch(wx, yb - dh * 0.2, 2 * s, dh * 0.6, "round")).slice(0, -2), OPEN());
      }
    }
    var p = domePts(cx, yb - dh, w, type);
    var top = p[Math.floor(p.length / 2)];
    for (var q = 0; q < p.length; q++) if (p[q][1] < top[1]) top = p[q];
    c += shape(p, fill === "gold" ? GOLD : fill === "blue" ? BLUE : null, p, { s: s, w: 0.6, col: fill === "white" ? INK : fill === "gold" ? GOLD_INK : BLUE_INK });
    // ribs
    if (fill !== "white" || chance(0.6)) {
      var nr = RI(2, 4), colr = fill === "white" ? INK_MID : fill === "gold" ? GOLD_INK : "rgba(240,240,255,0.55)";
      for (var k = 1; k <= nr; k++) {
        var f = k / (nr + 1), rib = [];
        for (var m = 0; m <= 8; m++) {
          var g = m / 8, px = cx + (f - 0.5) * w * Math.pow(1 - g, 0.6), py = yb - dh - (yb - dh - top[1]) * g;
          rib.push([px, py]);
        }
        c += pen(rib, { s: s, w: 0.25, col: colr, j: 0.1, step: 3 });
      }
    }
    c += finial(top[0], top[1] + 0.5, s, fill !== "white" || chance(0.5));
    return { c: c, top: top[1], drum: dh };
  }

  // ---------------- openings and walls ----------------
  // An opening is first planned (every size and ornament decided), then offered to a wall, and only drawn if it
  // fits: plan -> { box: [x0, y0, x1, y1] of everything it draws, draw() }. Checked by tools/check-city.js.
  function plan(parts, draw) {
    var b = [1e9, 1e9, -1e9, -1e9];
    for (var i = 0; i < parts.length; i++) for (var k = 0; k < parts[i].length; k++) {
      var q = parts[i][k];
      b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])];
    }
    return { box: b, draw: draw };
  }
  var CHECK = null; // set by the checker only: { buildings: [], fills: [], roofs: [], figures: [], nan: 0 }
  function setCheck(c) { CHECK = c; }
  function building(tag, s) {
    var b = CHECK ? { tag: tag, s: s, walls: [] } : null;
    if (b) CHECK.buildings.push(b);
    return b;
  }
  // One wall with its real outline (a closed polygon). Remembers what is already on it.
  function wallOf(outline, s, bld) {
    var taken = [], m = 1.5 * s, rec = bld ? { outline: outline, openings: [], blocks: [] } : null;
    if (rec) bld.walls.push(rec);
    // true when the rectangle plus a margin is wholly inside the wall and clear of everything placed before
    function fits(x0, y0, x1, y1) {
      x0 -= m; y0 -= m; x1 += m; y1 += m;
      var i, b, inside = false, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      for (i = 0; i < taken.length; i++) { b = taken[i]; if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false; }
      for (i = 0; i < outline.length; i++) {
        var p = outline[i], q = outline[(i + 1) % outline.length];
        if (clipSeg(p, q, x0, y0, x1, y1)) return false; // an edge of the wall runs through the rectangle
        if ((p[1] > cy) !== (q[1] > cy) && cx < p[0] + (q[0] - p[0]) * (cy - p[1]) / (q[1] - p[1])) inside = !inside;
      }
      return inside;
    }
    return {
      fits: fits,
      block: function (b) { taken.push(b); if (rec) rec.blocks.push(b); }, // something solid that is not an opening
      place: function (o) { // draws the opening, or returns "" when there is no room for it
        var b = o.box;
        if (!fits(b[0], b[1], b[2], b[3])) return "";
        taken.push(b);
        var c = o.draw();
        if (rec) rec.openings.push(c);
        return c;
      }
    };
  }

  // a window, centred at cx, bottom at yb
  function windowPlan(cx, yb, s, kind, acc) {
    var w, h, p;
    if (kind === "slit") {
      w = 2.4 * s; h = 7 * s; p = rect(cx - w / 2, yb - h, cx + w / 2, yb);
      return plan([p], function () { return wash(p, OPEN()); });
    }
    if (kind === "square") {
      w = R(5, 7) * s; h = w * R(1, 1.3);
      p = rect(cx - w / 2, yb - h, cx + w / 2, yb);
      return plan([p], function () {
        var c = "";
        if (acc === "blue") { c += wash(p, BLUE); c += pen(closed(p), { s: s, w: 0.45, col: BLUE_INK }); c += pen([[cx, yb - h], [cx, yb]], { s: s, w: 0.3, col: BLUE_INK, j: 0.1 }); }
        else if (acc === "open") { c += pen(closed(p), { s: s, w: 0.45 }); c += pen([[cx, yb - h], [cx, yb], [cx, yb - h / 2], [cx - w / 2, yb - h / 2], [cx + w / 2, yb - h / 2]], { s: s, w: 0.3, j: 0.1 }); }
        else c += wash(p, OPEN());
        return c;
      });
    }
    if (kind === "grille") {
      w = R(6, 9) * s; h = w * 1.2;
      p = rect(cx - w / 2, yb - h, cx + w / 2, yb);
      var sill = [[cx - w / 2 - 1.5 * s, yb + 0.8 * s], [cx + w / 2 + 1.5 * s, yb + 0.8 * s]];
      return plan([p, sill], function () {
        var c = pen(closed(p), { s: s, w: 0.45 });
        var bars = [], nb = 3;
        for (var i = 1; i <= nb; i++) { var bx = cx - w / 2 + w * i / (nb + 1); bars.push(i % 2 ? [bx, yb - h] : [bx, yb], i % 2 ? [bx, yb] : [bx, yb - h]); }
        return c + pen(bars, { s: s, w: 0.3, j: 0.1 }) + pen(sill, { s: s, w: 0.4 });
      });
    }
    if (kind === "mashrabiya") { // a projecting lattice box
      w = R(9, 13) * s; h = w * R(1.1, 1.4);
      p = rect(cx - w / 2, yb - h, cx + w / 2, yb);
      var hood = [[cx - w / 2 - 1.5 * s, yb - h - 1.2 * s], [cx + w / 2 + 1.5 * s, yb - h - 1.2 * s]];
      var foot = [[cx - w / 2 + 1, yb + 1.5 * s], [cx, yb + 3.5 * s], [cx + w / 2 - 1, yb + 1.5 * s]];
      return plan([p, hood, foot], function () {
        var c = body(p);
        if (acc === "blue") c += wash(p, BLUE_PALE); else if (acc === "gold") c += wash(p, GOLD_PALE);
        c += pen(closed(p), { s: s, w: 0.5 });
        c += lattice(p, 2.6 * s, acc === "gold" ? GOLD_INK : acc === "blue" ? BLUE_INK : INK_MID, s);
        return c + pen(hood, { s: s, w: 0.5 }) + pen(foot, { s: s, w: 0.35 });
      });
    }
    if (kind === "twin") {
      w = R(4, 5.5) * s; h = w * 2;
      var left = arch(cx - w / 2 - 0.6 * s, yb, w, h, "round"), right = arch(cx + w / 2 + 0.6 * s, yb, w, h, "round");
      var over = closed(arch(cx, yb + 0.5 * s, 2 * w + 3.5 * s, h + 3.5 * s, "round")).slice(0, -1);
      return plan([left, right, over], function () {
        return wash(left, acc === "blue" ? BLUE : OPEN()) + wash(right, acc === "blue" ? BLUE : OPEN()) + pen(over, { s: s, w: 0.4 });
      });
    }
    // arched (round / pointed / horseshoe)
    var type = kind === "arch" ? pick(["round", "pointed", "horseshoe"]) : kind;
    w = R(5, 7.5) * s; h = w * R(1.6, 2.1);
    p = arch(cx, yb, w, h, type);
    var frame = chance(0.6) ? arch(cx, yb, w + 2.6 * s, h + 2.2 * s, type) : null;
    var ledge = chance(0.5) ? [[cx - w / 2 - 1.6 * s, yb + 0.8 * s], [cx + w / 2 + 1.6 * s, yb + 0.8 * s]] : null;
    return plan([p, frame || [], ledge || []], function () {
      var c = wash(p, acc === "blue" ? BLUE : acc === "gold" ? GOLD : OPEN());
      if (frame) c += pen(frame, { s: s, w: 0.4 });
      if (ledge) c += pen(ledge, { s: s, w: 0.4 });
      return c;
    });
  }
  function windowAt(cx, yb, s, kind, acc) { return windowPlan(cx, yb, s, kind, acc).draw(); } // no wall check

  // Decides a door's size and ornaments; .at(cx, yb) plans it at a place, .half is its half width there.
  // A plain door has no frame or tile band, for walls too small for the full one.
  function doorShape(s, acc, type, plain) {
    var w = R(9, 13) * s, h = w * R(1.7, 2.1);
    type = type || pick(["round", "horseshoe", "pointed", "horseshoe", "square"]);
    var fw = w + R(4, 7) * s, fh = h + R(3, 6) * s;
    var hasArch = !plain && type !== "square" && chance(0.75), hasRect = !plain && chance(0.45), hasTiles = !plain && chance(0.35);
    function at(cx, yb) {
      var p = type === "square" ? [[cx - w / 2, yb], [cx - w / 2, yb - h], [cx + w / 2, yb - h], [cx + w / 2, yb]] : arch(cx, yb, w, h, type);
      var outer = hasArch ? arch(cx, yb, fw, fh, type) : null;
      var square = hasRect ? closed(rect(cx - fw / 2 - 2 * s, yb - fh - 3 * s, cx + fw / 2 + 2 * s, yb)).slice(0, -1) : null;
      var tiles = [], ty = yb - fh - 3 * s, n = hasTiles ? Math.floor((fw + 4 * s) / (2.6 * s)) : 0;
      for (var k = 0; k < n; k += 2) tiles.push(rect(cx - fw / 2 - 2 * s + k * 2.6 * s, ty - 2.2 * s, cx - fw / 2 - 2 * s + (k + 1) * 2.6 * s, ty));
      return plan([p, outer || [], square || []].concat(tiles), function () {
        var c = wash(p, acc === "blue" ? BLUE : acc === "gold" ? GOLD : OPEN());
        if (acc === "blue" || acc === "gold") {
          c += pen(p, { s: s, w: 0.5, col: acc === "blue" ? BLUE_INK : GOLD_INK });
          c += pen([[cx, yb - h * 0.78], [cx, yb]], { s: s, w: 0.3, col: acc === "blue" ? BLUE_INK : GOLD_INK, j: 0.1 });
          // studs
          for (var i = 0; i < 3; i++) c += wash(circ(cx - w * 0.22, yb - h * (0.25 + i * 0.18), 0.5 * s, 6), acc === "blue" ? "rgba(235,235,255,0.8)" : GOLD_INK);
        }
        if (outer) c += pen(outer, { s: s, w: 0.5 });
        if (square) c += pen(square, { s: s, w: 0.45 });
        for (var t = 0; t < tiles.length; t++) c += wash(tiles[t], acc === "gold" ? GOLD : BLUE);
        return c;
      });
    }
    var b = at(0, 0).box;
    return { at: at, half: Math.max(-b[0], b[2]) };
  }

  // ---------------- quarters ----------------
  // A few slow noise fields over position and row decide the local taste, so neighbours resemble each other.
  var QUARTER = 900; // units over which the taste changes
  var STYLES = [[34, "flat"], [24, "stepped"], [14, "crenel"], [14, "raised"], [8, "bumps"]];
  // main window kind, then the one a house may use in one of its columns
  var FAMILIES = [["square", "grille"], ["arch", "twin"], ["slit", "square"], ["grille", "mashrabiya"], ["arch", "mashrabiya"], ["square", "mashrabiya"]];
  function field(x, r, k) { // 0..1, the noise stretched to use the whole range
    var n = Noise.noise(x / QUARTER + k * 17.3, r * 0.17 + k * 5.1);
    return Math.max(0, Math.min(0.999, 0.5 + (n - 0.47) * 2.4));
  }
  // what one house likes: its quarter's taste, except for about one house in eight
  function tasteAt(x, r) {
    var own = chance(0.125);
    function lean(k) { var u = field(x, r, k); return u * u * (3 - 2 * u); } // a quarter rather likes it or not
    var blue = own ? 0.32 : 0.01 + 0.75 * lean(3), gold = own ? 0.15 : 0.01 + 0.23 * lean(4);
    var style = wpick(STYLES), family = pick(FAMILIES), height = R(40, 105);
    if (!own) {
      var u = field(x, r, 1) * 94, i = 0, t = STYLES[0][0];
      while (u > t) t += STYLES[++i][0];
      if (chance(0.75)) style = STYLES[i][1];
      if (chance(0.85)) family = FAMILIES[Math.floor(field(x, r, 2) * FAMILIES.length)];
      height = (48 + 48 * field(x, r, 0)) * R(0.8, 1.2);
    }
    return { style: style, family: family, height: height, acc: wpick([[1 - blue - gold, "none"], [blue, "blue"], [gold, "gold"]]) };
  }

  // ---------------- buildings ----------------
  // how high the battlements of a roof line rise above it, plus a little, for whatever must hide them
  function parapet(prof, yt, s) {
    var up = yt - Math.min.apply(null, prof.map(function (q) { return q[1]; }));
    return up > 0 ? up + s : 0;
  }
  // something standing on a roof that runs from x0 to x1 at height y (recorded for the checker)
  function onRoof(part, svg, s, x0, x1, y, more) {
    if (CHECK) CHECK.roofs.push(Object.assign({ part: part, svg: svg, s: s, x0: x0, x1: x1, y: y }, more));
    return svg;
  }
  // a random centre between x0 and x1 for something 2*half wide, clear of [taken0, taken1]; null if no room
  function freeSpot(x0, x1, taken, half) {
    var lo = x0 + half, hi = x1 - half;
    var spans = (taken ? [[lo, Math.min(hi, taken[0] - half)], [Math.max(lo, taken[1] + half), hi]] : [[lo, hi]]).filter(function (p) { return p[1] >= p[0]; });
    if (!spans.length) return null;
    var at = R(0, spans.reduce(function (t, p) { return t + p[1] - p[0]; }, 0));
    for (var i = 0; i < spans.length - 1 && at > spans[i][1] - spans[i][0]; i++) at -= spans[i][1] - spans[i][0];
    return spans[i][0] + at;
  }
  function roofProfile(x0, x1, yt, s, style) {
    var w = x1 - x0, p = [], k;
    if (style === "stepped") {
      var nst = RI(1, 3), sh = R(7, 13) * s, sw = w * R(0.14, 0.24), left = chance(0.5);
      var pts = [];
      for (k = 0; k < nst; k++) {
        var y = yt + (nst - k) * sh;
        pts.push([x0 + k * sw, y], [x0 + (k + 1) * sw, y]);
      }
      pts.push([x0 + nst * sw, yt], [x1, yt]);
      if (!left) pts = pts.map(function (q) { return [x0 + x1 - q[0], q[1]]; }).reverse();
      return pts;
    }
    if (style === "crenel") { // Moroccan stepped merlons
      var tw = R(4.5, 6.5) * s, th = R(3.5, 5.5) * s, n = Math.max(2, Math.floor(w / (tw * 2))), gap = (w - n * tw) / n;
      p.push([x0, yt]);
      var x = x0 + gap / 2;
      for (k = 0; k < n; k++) {
        p.push([x, yt], [x, yt - th * 0.55], [x + tw * 0.18, yt - th * 0.55], [x + tw * 0.18, yt - th], [x + tw * 0.82, yt - th], [x + tw * 0.82, yt - th * 0.55], [x + tw, yt - th * 0.55], [x + tw, yt]);
        x += tw + gap;
      }
      p.push([x1, yt]);
      return p;
    }
    if (style === "raised") {
      var rw = w * R(0.3, 0.5), rx = chance(0.5) ? x0 + w * R(0.05, 0.2) : x1 - rw - w * R(0.05, 0.2), rh = R(10, 22) * s;
      return [[x0, yt], [rx, yt], [rx, yt - rh], [rx + rw, yt - rh], [rx + rw, yt], [x1, yt]];
    }
    if (style === "bumps") { // rounded parapet
      var nb = Math.max(2, Math.floor(w / (9 * s))), bw = w / nb;
      p.push([x0, yt]);
      for (k = 0; k < nb; k++) for (var m = 1; m <= 6; m++) { var a = Math.PI * m / 6; p.push([x0 + k * bw + bw * (1 - Math.cos(a)) / 2, yt - Math.sin(a) * bw * 0.28]); }
      return p;
    }
    return [[x0, yt], [x1, yt]];
  }

  // Steps from (sx0, yb) going dir, then a landing with a door on it. Returns "" when the wall has no room.
  function stair(wall, sx0, yb, dir, steps, rise, shape, s) {
    var stH = Math.min(5 * s, rise / steps), stW = stH * 1.15, st = [[sx0, yb]], solid = [], i;
    for (i = 0; i < steps; i++) {
      var lx = st[st.length - 1], nx = lx[0] + dir * stW;
      st.push([lx[0], lx[1] - stH], [nx, lx[1] - stH]);
      solid.push([Math.min(lx[0], nx), lx[1] - stH - 7 * s, Math.max(lx[0], nx), yb]); // step and handrail
    }
    var endp = st[st.length - 1], cx = endp[0] + dir * (shape.half + 2 * s), end = cx + dir * (shape.half + s);
    var door = shape.at(cx, endp[1]);
    solid.push([Math.min(endp[0], end), endp[1], Math.max(endp[0], end), yb]); // under the landing
    for (i = 0; i < solid.length; i++) if (!wall.fits.apply(null, solid[i])) return "";
    if (!wall.fits.apply(null, door.box)) return "";
    var c = body(st.concat([[end, endp[1]], [end, yb]]));
    c += pen(st.concat([[end, endp[1]]]), { s: s, w: 0.45 });
    c += pen([[sx0, yb], [end, yb], [end, endp[1]]], { s: s, w: 0.4 });
    c += pen([[sx0 + dir * s, yb - 7 * s], [endp[0] + dir, endp[1] - 6 * s]], { s: s, w: 0.35 });
    c += wall.place(door);
    for (i = 0; i < solid.length; i++) wall.block(solid[i]);
    return c;
  }

  function house(x0, yb, w, h, s, taste, row) {
    var c = "", x1 = x0 + w, yt = yb - h, bld = building("house", s);
    var style = taste.style, acc = taste.acc;
    if (bld) Object.assign(bld, { x: x0 + w / 2, row: row, style: style, acc: acc });
    var prof = roofProfile(x0, x1, yt, s, style);
    var outline = [[x0, yb + 3 * s]].concat(prof, [[x1, yb + 3 * s]]);
    c += body(outline);
    var extras = "";
    // rooftop parapet lip
    if (style === "flat" && chance(0.6)) extras += pen([[x0 - 1.5 * s, yt + 2.2 * s], [x1 + 1.5 * s, yt + 2.2 * s]], { s: s, w: 0.4 });
    // facade: the door first, then the outside stair, then windows, each only where the wall has room
    var wall = wallOf(outline, s, bld);
    // one house, one way of building: its arches share a shape, its shutters a colour
    var arched = pick(["round", "pointed", "horseshoe"]);
    var kinds = taste.family.map(function (k) { return k === "arch" ? arched : k; });
    var winAcc = chance(0.45) ? (acc === "none" ? (chance(0.5) ? "open" : "none") : acc) : "none";
    var blank = chance(0.07); // now and then a wall is almost blank
    var colW = 13 * s, flH = 20 * s;
    var ncol = Math.max(1, Math.floor((w - 4 * s) / colW)), nfl = Math.max(1, Math.floor((h - 6 * s) / flH));
    var doorCol = chance(0.65) ? RI(0, ncol - 1) : -1;
    if (doorCol >= 0) {
      var dx = x0 + (doorCol + 0.5) * w / ncol, dacc = chance(0.6) ? acc : "none";
      extras += wall.place(doorShape(s, dacc).at(dx, yb)) || wall.place(doorShape(s * 0.7, dacc, null, true).at(dx, yb));
    }
    // outside stair up the wall, with a landing under its door
    if (chance(0.13) && h > 35 * s && w > 30 * s) {
      var left = chance(0.5), sx0 = left ? x0 + 2 * s : x1 - 2 * s, dir = left ? 1 : -1;
      extras += stair(wall, sx0, yb, dir, RI(4, 7), h * 0.55, doorShape(s * 0.75, acc, "round"), s) ||
        stair(wall, sx0, yb, dir, 3, h * 0.35, doorShape(s * 0.6, acc, "round", true), s);
    }
    var odd = ncol > 1 ? RI(0, ncol - 1) : -1; // the column with the other kind of window
    for (var f = 0; f < nfl; f++) {
      for (var k = 0; k < ncol; k++) {
        if (f === 0 && k === doorCol) continue;
        if (!chance(blank ? 0.08 : f === 0 ? 0.35 : 0.75)) continue;
        // columns line up, give or take the hand that built them; the ground floor has smaller windows
        var cx = x0 + (k + 0.5) * w / ncol + R(-0.8, 0.8) * s, wy = yb - f * flH - 5 * s + R(-0.7, 0.7) * s;
        var ws = f === 0 ? s * 0.75 : s;
        var kind = k === odd && !(f === 0 && kinds[1] === "mashrabiya") ? kinds[1] : kinds[0];
        var a2 = kind === "mashrabiya" ? acc : winAcc;
        extras += wall.place(windowPlan(cx, wy, ws, kind, a2)) || wall.place(windowPlan(cx, wy, ws * 0.7, kind, a2));
      }
    }
    // tile band under the roof
    if (chance(0.12) && style !== "stepped") {
      var by = yt + 4 * s, n = Math.floor(w / (3 * s));
      for (var t = 1; t < n - 1; t++) if (t % 2) extras += wash([[x0 + t * 3 * s, by], [x0 + (t + 0.5) * 3 * s, by - 1.5 * s], [x0 + (t + 1) * 3 * s, by], [x0 + (t + 0.5) * 3 * s, by + 1.5 * s]], chance(0.7) ? BLUE : GOLD);
      extras += pen([[x0 + 1, by - 2.5 * s], [x1 - 1, by - 2.5 * s]], { s: s, w: 0.3 });
      extras += pen([[x0 + 1, by + 2.5 * s], [x1 - 1, by + 2.5 * s]], { s: s, w: 0.3 });
    }
    // laundry line between two posts
    if (chance(0.06) && style === "flat") {
      var lx0 = x0 + w * 0.15, lx1 = x1 - w * 0.15, ly = yt - 9 * s;
      extras += pen([[lx0, yt], [lx0, ly]], { s: s, w: 0.35 }) + pen([[lx1, yt], [lx1, ly]], { s: s, w: 0.35 });
      var sag = [];
      for (var q = 0; q <= 10; q++) sag.push([lx0 + (lx1 - lx0) * q / 10, ly + Math.sin(Math.PI * q / 10) * 2.5 * s]);
      extras += pen(sag, { s: s, w: 0.25 });
      for (q = 1; q < 6; q++) {
        var cx2 = lx0 + (lx1 - lx0) * q / 6, cy2 = ly + Math.sin(Math.PI * q / 6) * 2.5 * s, cw = R(2.5, 4.5) * s, ch = R(3, 6) * s;
        var cl = rect(cx2 - cw / 2, cy2, cx2 + cw / 2, cy2 + ch), col = pick([BLUE, GOLD, WHITE, WHITE]);
        extras += shape(cl, col !== WHITE ? col : null, closed(cl), { s: s, w: 0.25 });
      }
    }
    c += extras;
    c += pen(outline, { s: s, w: 0.75 });
    // rooftop dome / kiosk (separate bodies above the roof)
    var flatTop = style === "flat" || style === "crenel" || style === "bumps";
    var hide = parapet(prof, yt, s), used = null; // used: the stretch of roof under a dome or room
    if (flatTop && chance(0.07)) {
      var dw = Math.min(w * 0.45, R(14, 26) * s), dcx = x0 + w * R(0.3, 0.7), d = dome(dcx, yt + 0.5, dw, s, { hide: hide, fill: acc === "none" ? null : acc });
      c += onRoof("dome", d.c, s, x0, x1, yt, { hide: hide, height: d.drum });
      used = [dcx - dw / 2, dcx + dw / 2];
    } else if (flatTop && chance(0.12)) {
      var kw = Math.min(w * 0.4, R(10, 16) * s), kh = kw * R(0.7, 1), kx = Math.max(x0 + s, Math.min(x1 - s - kw, x0 + w * R(0.15, 0.85) - kw / 2));
      var kp = [[kx, yt + 1], [kx, yt - kh], [kx + kw, yt - kh], [kx + kw, yt + 1]];
      var room = wallOf([[kx, yt + 3 * s], [kx, yt - kh], [kx + kw, yt - kh], [kx + kw, yt + 3 * s]], s, bld);
      var hut = body(kp) + (room.place(doorShape(s * 0.6, "none", "round").at(kx + kw / 2, yt)) ||
        room.place(doorShape(s * 0.42, "none", "round", true).at(kx + kw / 2, yt))) + pen(kp, { s: s, w: 0.6 });
      c += onRoof("room", hut, s, x0, x1, yt, { hide: hide, height: kh });
      if (chance(0.5)) c += onRoof("dome on a room", dome(kx + kw / 2, yt - kh, kw * 0.8, s, { drum: 0 }).c, s, kx, kx + kw, yt - kh);
      used = [kx, kx + kw];
    }
    if (flatTop && chance(0.07) && w > 30 * s) {
      var tall = R(19, 23) * s, px = freeSpot(x0, x1, used, 0.36 * tall); // 0.36: basket or robe, either way round
      if (px != null) c += onRoof("person", person(px, yt, tall, chance(0.5), { carry: chance(0.3) ? "jar" : "none" }), s, x0, x1, yt, { used: used });
    }
    return c;
  }

  function archway(cx, yb, fw, h, type, s) { // one arch of a mosque arcade, fw wide at the frame
    var inner = arch(cx, yb, fw * 0.78, h, type), outer = arch(cx, yb, fw, h + 2.5 * s, type);
    return plan([inner, outer], function () { return wash(inner, OPEN()) + pen(outer, { s: s, w: 0.45 }); });
  }

  function mosque(x0, yb, w, h, s) {
    var c = "", x1 = x0 + w, yt = yb - h, cx = (x0 + x1) / 2;
    var prof = roofProfile(x0, x1, yt, s, chance(0.6) ? "crenel" : "flat");
    var outline = [[x0, yb + 3 * s]].concat(prof, [[x1, yb + 3 * s]]);
    c += body(outline);
    // arcade of arches (a horseshoe is wider than its springing, hence the bulge)
    var wall = wallOf(outline, s, building("mosque", s));
    var n = Math.max(3, Math.floor(w / (11 * s))), aw = (w - 2 * s) / n, type = pick(["horseshoe", "pointed", "round"]);
    var fw = Math.min(aw * 0.8, (aw - 1.8 * s) / (type === "horseshoe" ? 1.18 : 1));
    for (var i = 0; i < n; i++) {
      var ax = x0 + s + (i + 0.5) * aw, ah = Math.min(h * 0.55, aw * 1.8);
      c += wall.place(archway(ax, yb, fw, ah, type, s)) || wall.place(archway(ax, yb, fw * 0.75, ah * 0.75, type, s));
    }
    c += pen([[x0 + 1, yb - h * 0.62], [x1 - 1, yb - h * 0.62]], { s: s, w: 0.35 });
    c += pen(outline, { s: s, w: 0.75 });
    var fill = wpick([[5, "gold"], [3, "blue"], [2, "white"]]);
    var dw = Math.min(w * 0.6, R(34, 50) * s);
    var hide = parapet(prof, yt, s);
    function roofDome(dcx, across, o) {
      o.fill = fill; o.hide = hide;
      var d = dome(dcx, yt + 0.5, across, s, o);
      return onRoof("dome", d.c, s, x0, x1, yt, { hide: hide, height: d.drum });
    }
    c += roofDome(cx, dw, { drum: R(6, 11) * s });
    if (w > 60 * s && chance(0.45)) {
      var sw = dw * 0.4;
      c += roofDome(x0 + w * 0.17, sw, { type: "half", drum: 2 * s });
      c += roofDome(x1 - w * 0.17, sw, { type: "half", drum: 2 * s });
    }
    return c;
  }

  function minaret(cx, yb, s) {
    var c = "", mw = R(15, 21) * s, mh = R(150, 220) * s, x0 = cx - mw / 2, x1 = cx + mw / 2, yt = yb - mh;
    var square = chance(0.6);
    if (square) {
      // Maghrebi square tower
      var shaft = [[x0, yb + 3 * s], [x0, yt], [x1, yt], [x1, yb + 3 * s]];
      c += body(shaft);
      var parts = "";
      // panels with blind arches / lattice
      var py = yb - 18 * s, k = 0;
      while (py - 30 * s > yt + 24 * s) {
        var ph = R(22, 32) * s;
        if (k % 3 === 2 && ph > 20 * s) {
          parts += pen(closed(rect(x0 + 2.5 * s, py - ph, x1 - 2.5 * s, py)).slice(0, -1), { s: s, w: 0.4 });
          parts += lattice(rect(x0 + 2.5 * s, py - ph, x1 - 2.5 * s, py), 3.2 * s, chance(0.5) ? GOLD_INK : INK_MID, s);
        } else {
          parts += pen(arch(cx, py, mw * 0.62, ph * 0.85, pick(["horseshoe", "pointed"])), { s: s, w: 0.4 });
          parts += windowAt(cx, py - ph * 0.2, s * 0.8, k % 2 ? "slit" : "twin", chance(0.3) ? "blue" : "none");
        }
        py -= ph + R(4, 8) * s; k++;
      }
      // decorative band near the top
      var band = rect(x0, yt + 4 * s, x1, yt + 12 * s);
      parts += wash(band, chance(0.6) ? GOLD_PALE : BLUE_PALE);
      parts += lattice(band, 2.4 * s, GOLD_INK, s);
      parts += pen([[x0, yt + 12 * s], [x1, yt + 12 * s]], { s: s, w: 0.4 });
      c += parts;
      // merlons
      var cren = roofProfile(x0 - 1.5 * s, x1 + 1.5 * s, yt, s, "crenel");
      c += body(cren.concat([[x1 + 1.5 * s, yt + 3 * s], [x0 - 1.5 * s, yt + 3 * s]]));
      c += pen(shaft, { s: s, w: 0.8 });
      c += pen([[x0 - 1.5 * s, yt + 3 * s]].concat(cren, [[x1 + 1.5 * s, yt + 3 * s], [x0 - 1.5 * s, yt + 3 * s]]), { s: s, w: 0.55 });
      // lantern
      var lw = mw * 0.5, lh = lw * 1.4, lx0 = cx - lw / 2, ly = yt - 4 * s;
      var lan = [[lx0, yt], [lx0, ly - lh], [lx0 + lw, ly - lh], [lx0 + lw, yt]];
      c += body(lan) + wash(arch(cx, ly - 1 * s, lw * 0.45, lh * 0.6, "horseshoe"), OPEN()) + pen(lan, { s: s, w: 0.6 });
      c += dome(cx, ly - lh, lw * 0.95, s, { type: "pointed", fill: chance(0.7) ? "gold" : "blue", drum: 0 }).c;
    } else {
      // round tower with balconies, pencil top
      var stages = RI(2, 3), y = yb, wcur = mw, sh = mh / (stages + 0.4);
      for (var st = 0; st < stages; st++) {
        var a = cx - wcur / 2, b = cx + wcur / 2, ytop = y - sh;
        var seg = [[a, y + 3 * s], [a, ytop], [b, ytop], [b, y + 3 * s]];
        c += body(seg);
        // vertical flutes
        for (var fl = 1; fl < 3; fl++) c += pen([[a + wcur * fl / 3, y - 4 * s], [a + wcur * fl / 3, ytop + 5 * s]], { s: s, w: 0.25, col: INK_MID });
        c += windowAt(cx, y - sh * 0.45, s * 0.8, "slit", "none");
        c += pen(seg, { s: s, w: 0.75 });
        // balcony
        var bw = wcur + 7 * s, bh = 5 * s, bx = cx - bw / 2;
        var bal = [[bx, ytop], [bx, ytop - bh], [bx + bw, ytop - bh], [bx + bw, ytop]];
        var corb = [[cx - wcur / 2, ytop + 5 * s], [bx, ytop], [bx + bw, ytop], [cx + wcur / 2, ytop + 5 * s]];
        c += body(corb.concat([[cx, ytop + 6 * s]]));
        c += pen(corb, { s: s, w: 0.5 });
        c += body(bal);
        var rail = [];
        for (var r = 0; r <= 8; r++) { var rx = bx + bw * r / 8; rail.push(r % 2 ? [rx, ytop - bh] : [rx, ytop], r % 2 ? [rx, ytop] : [rx, ytop - bh]); }
        c += pen(rail, { s: s, w: 0.3, j: 0.1 });
        c += pen(closed(bal).slice(0, -1), { s: s, w: 0.5 });
        y = ytop - bh; wcur *= 0.82;
      }
      // pencil cone
      var cw = wcur * 1.1, chh = cw * R(1.6, 2.4), cone = [[cx - cw / 2, y], [cx, y - chh], [cx + cw / 2, y]];
      var cf = chance(0.55) ? "gold" : "blue";
      c += shape(cone, cf === "gold" ? GOLD : BLUE, cone, { s: s, w: 0.6, col: cf === "gold" ? GOLD_INK : BLUE_INK });
      c += finial(cx, y - chh, s, true);
    }
    return c;
  }

  function kasbah(cx, yb, s) {
    var c = "", wb = R(30, 46) * s, h = R(80, 130) * s, wt = wb * 0.82, yt = yb - h;
    var x0 = cx - wb / 2, x1 = cx + wb / 2, t0 = cx - wt / 2, t1 = cx + wt / 2;
    var cr = R(9, 14) * s, tw = R(5, 8) * s; // corner turrets rising above the parapet
    var prof = [[x0, yb + 3 * s], [t0, yt - cr], [t0 + tw, yt - cr], [t0 + tw, yt]];
    var mer = roofProfile(t0 + tw, t1 - tw, yt, s, "crenel");
    prof = prof.concat(mer, [[t1 - tw, yt], [t1 - tw, yt - cr], [t1, yt - cr], [x1, yb + 3 * s]]);
    c += body(prof);
    // decorative band: rows of triangles / zigzag under the parapet
    var by0 = yt + 6 * s, by1 = yt + 15 * s;
    var zz = [], n = Math.max(3, Math.floor(wt / (5 * s)));
    for (var i = 0; i <= n; i++) zz.push([t0 + 1 + (wt - 2) * i / n, i % 2 ? by0 : by1]);
    var tri = [];
    for (i = 0; i < n; i += 2) tri.push(wash([zz[i], zz[i + 1] || zz[i], zz[i + 2] || zz[i]], GOLD_PALE));
    c += tri.join("");
    c += pen(zz, { s: s, w: 0.4, col: GOLD_INK });
    c += pen([[t0 + 1, by0 - 1.5 * s], [t1 - 1, by0 - 1.5 * s]], { s: s, w: 0.35 });
    c += pen([[t0 + 1, by1 + 1.5 * s], [t1 - 1, by1 + 1.5 * s]], { s: s, w: 0.35 });
    // door, then rows of windows; a row that does not fit between the sloping sides gets slits
    var wall = wallOf(prof, s, building("kasbah", s)), door = "";
    if (chance(0.5)) {
      var dacc = pick(["blue", "gold", "none"]);
      door = wall.place(doorShape(s * 1.1, dacc, "horseshoe").at(cx, yb)) || wall.place(doorShape(s * 0.8, dacc, "horseshoe", true).at(cx, yb));
    }
    var rows = Math.floor((h - 30 * s) / (20 * s));
    for (var r = 0; r < rows; r++) {
      var wy = by1 + 18 * s + r * 20 * s, ww = wb - (wb - wt) * (1 - (wy - yt) / h);
      var nw = r % 2 ? 2 : 3, row = [], at = [], ok = true;
      for (var k = 0; k < nw; k++) {
        at.push(cx + (k - (nw - 1) / 2) * ww / (nw + 0.5));
        row.push(windowPlan(at[k], wy, s, r === 0 ? "twin" : pick(["slit", "square", "grille"]), chance(0.3) ? "blue" : "none"));
        // neighbours must be a margin apart, or the whole row falls back
        if (!wall.fits.apply(null, row[k].box) || (k && row[k].box[0] - row[k - 1].box[2] < 1.5 * s)) ok = false;
      }
      for (k = 0; k < nw; k++) c += wall.place(ok ? row[k] : windowPlan(at[k], wy, s, "slit", "none"));
    }
    c += door;
    c += pen(prof, { s: s, w: 0.8 });
    // a few vertical shade strokes on the right flank
    c += hatch(cx + wt * 0.3, yt + 18 * s, cx + wb * 0.45, yb - 4 * s, prof, 3.2 * s, s, INK_FAR);
    return c;
  }

  function bay(cx, yb, w, h, screened, acc, s) { // one arch of a palace wing, with a lattice screen downstairs
    var outer = arch(cx, yb, w + 4 * s, h + 3 * s, "pointed");
    return plan([outer], function () {
      var c = "", door = arch(cx, yb, w, h * 0.85, "pointed");
      if (screened) c += wash(outer, acc === "gold" ? GOLD_PALE : BLUE_PALE) + lattice(outer, 2.4 * s, acc === "gold" ? GOLD_INK : BLUE_INK, s);
      // the body keeps the lattice from showing through the see-through dark of the opening
      return c + body(door, null) + wash(door, OPEN()) + pen(outer, { s: s, w: 0.45 });
    });
  }
  function grandArch(cx, yb, w, h, acc, s) { // the tower's arch with its lattice panel
    var outer = arch(cx, yb, w + 6 * s, h + 5 * s, "pointed");
    return plan([outer], function () {
      var door = arch(cx, yb, w * 0.55, h * 0.75, "pointed");
      return wash(outer, acc === "gold" ? GOLD_PALE : BLUE_PALE) + lattice(outer, 3 * s, acc === "gold" ? GOLD_INK : BLUE_INK, s) +
        body(door, null) + wash(door, OPEN()) + pen(outer, { s: s, w: 0.55 });
    });
  }

  function palace(x0, yb, s) {
    // two storeys with pointed arches and a balcony, plus a taller tower block with a grand arch
    var c = "", w = R(90, 130) * s, h = R(60, 80) * s, x1 = x0 + w;
    var tw = w * 0.42, th = h * R(1.2, 1.4), tx0 = chance(0.5) ? x1 - tw : x0, tx1 = tx0 + tw, yt = yb - h, tyt = yb - th;
    var mainP = [[x0, yb + 3 * s], [x0, yt], [x1, yt], [x1, yb + 3 * s]];
    var towP = [[tx0, yb + 3 * s], [tx0, tyt], [tx1, tyt], [tx1, yb + 3 * s]];
    c += body(mainP) + body(towP);
    var accA = chance(0.6) ? "gold" : "blue";
    // main wing arches (avoid the tower)
    var mx0 = tx0 === x0 ? tx1 : x0, mx1 = tx0 === x0 ? x1 : tx0, mw = mx1 - mx0, n = Math.max(2, Math.floor(mw / (16 * s)));
    var over0 = mx0 === x0 ? 2 * s : 0, over1 = mx1 === x1 ? 2 * s : 0; // rails overhang only the free end
    var bld = building("palace", s), wing = wallOf([[mx0, yb + 3 * s], [mx0, yt], [mx1, yt], [mx1, yb + 3 * s]], s, bld), tower = wallOf(towP, s, bld);
    for (var fl = 0; fl < 2; fl++) {
      var fy = yb - fl * h * 0.5 - 3 * s;
      for (var i = 0; i < n; i++) {
        var ax = mx0 + (i + 0.5) * mw / n, aw = mw / n * 0.55, ah = h * 0.36;
        c += wing.place(bay(ax, fy, aw, ah, fl === 0, accA, s)) || wing.place(bay(ax, fy, aw * 0.7, ah * 0.8, fl === 0, accA, s));
      }
      if (fl === 1) { // balcony rail
        var ry = yb - h * 0.5 - 1 * s, rail = [];
        for (var r = 0; r <= Math.floor(mw / (3 * s)); r++) { var rx = mx0 + r * 3 * s; rail.push(r % 2 ? [rx, ry - 6 * s] : [rx, ry], r % 2 ? [rx, ry] : [rx, ry - 6 * s]); }
        c += pen(rail, { s: s, w: 0.3, j: 0.1 });
        c += pen([[mx0 - over0, ry], [mx1 + over1, ry]], { s: s, w: 0.55 });
        c += pen([[mx0 - over0, ry - 6 * s], [mx1 + over1, ry - 6 * s]], { s: s, w: 0.45 });
      }
    }
    // parapet balustrade on top
    var bp = [], ny = Math.floor(w / (4 * s));
    for (var b = 0; b <= ny; b++) { var bx = x0 + b * w / ny; if (bx > tx0 && bx < tx1) continue; bp.push(pen([[bx, yt], [bx, yt - 4 * s]], { s: s, w: 0.3, j: 0.05 })); }
    c += bp.join("") + pen([[mx0, yt - 4 * s], [mx1, yt - 4 * s]], { s: s, w: 0.45 });
    // tower: grand arch with lattice panel, two windows above
    var gcx = (tx0 + tx1) / 2, gw = tw * 0.62, gh = th * 0.48;
    c += tower.place(grandArch(gcx, yb, gw, gh, accA, s)) || tower.place(grandArch(gcx, yb, gw * 0.75, gh * 0.8, accA, s));
    c += pen([[tx0, yb - gh - 9 * s], [tx1, yb - gh - 9 * s]], { s: s, w: 0.4 });
    for (var t = -1; t <= 1; t += 2) {
      var tx = gcx + t * tw * 0.22, ty = tyt + th * 0.3;
      c += tower.place(windowPlan(tx, ty, s * 1.1, "pointed", "none")) || tower.place(windowPlan(tx, ty, s * 0.8, "pointed", "none"));
    }
    var wingLine = tx0 === x0 ? [[tx1, yt], [x1, yt], [x1, yb + 3 * s]] : [[x0, yb + 3 * s], [x0, yt], [tx0, yt]];
    c += pen(wingLine, { s: s, w: 0.8 }) + pen(towP, { s: s, w: 0.8 });
    var tb = [];
    for (b = 0; b <= Math.floor(tw / (4 * s)); b++) tb.push(pen([[tx0 + b * 4 * s, tyt], [tx0 + b * 4 * s, tyt - 4 * s]], { s: s, w: 0.3, j: 0.05 }));
    c += tb.join("") + pen([[tx0 - 1, tyt - 4 * s], [tx1 + 1, tyt - 4 * s]], { s: s, w: 0.45 });
    return { c: c, w: w };
  }

  function palm(x, yb, s, o) {
    o = o || {};
    var c = "", h = (o.h || R(70, 120)) * s, lean = (o.lean == null ? R(-0.2, 0.2) : o.lean) * h, trunk = [];
    for (var i = 0; i <= 10; i++) { var t = i / 10; trunk.push([x + lean * t * t, yb - h * t]); }
    var top = trunk[10];
    // trunk: two edges + ring ticks, one body
    var wb = 3.2 * s, wt = 1.8 * s, Lp = [], Rp = [];
    for (i = 0; i <= 10; i++) { var ww = wb + (wt - wb) * i / 10; Lp.push([trunk[i][0] - ww, trunk[i][1]]); Rp.push([trunk[i][0] + ww, trunk[i][1]]); }
    c += body(Lp.concat(Rp.slice().reverse()));
    c += pen(Lp, { s: s, w: 0.5 }) + pen(Rp, { s: s, w: 0.5 });
    var ticks = [];
    for (i = 1; i < 20; i++) {
      var tt = i / 20, px = x + lean * tt * tt, py = yb - h * tt, ww2 = wb + (wt - wb) * tt;
      ticks.push(i % 2 ? [px - ww2, py] : [px + ww2, py - 1.5 * s], i % 2 ? [px + ww2, py - 1.5 * s] : [px - ww2, py]);
    }
    c += pen(ticks, { s: s, w: 0.25, col: INK_MID, j: 0.1, step: 3 });
    // fronds: drooping arcs with leaflets
    var nf = RI(6, 9), fr = "";
    for (var f = 0; f < nf; f++) {
      var ang = -Math.PI / 2 + (f / (nf - 1) - 0.5) * Math.PI * 1.5 + R(-0.15, 0.15), L = R(24, 38) * s, droop = 0.4 + (L / s - 24) / 14 * 0.8 + R(-0.1, 0.1); // long fronds hang more
      var pts = [];
      for (var k = 0; k <= 8; k++) {
        var u = k / 8;
        pts.push([top[0] + Math.cos(ang) * L * u, top[1] + Math.sin(ang) * L * u + droop * L * 0.5 * u * u]);
      }
      var leaf = [];
      for (k = 2; k < pts.length - 1; k += 1) {
        var dx = pts[k + 1][0] - pts[k - 1][0], dy = pts[k + 1][1] - pts[k - 1][1], dl = Math.hypot(dx, dy) || 1;
        var ll = (1 - k / pts.length) * 5.5 * s + 1.5 * s;
        leaf.push(pts[k], [pts[k][0] - dy / dl * ll + dx / dl * ll * 0.7, pts[k][1] + dx / dl * ll + dy / dl * ll * 0.7], pts[k],
          [pts[k][0] + dy / dl * ll + dx / dl * ll * 0.7, pts[k][1] - dx / dl * ll + dy / dl * ll * 0.7], pts[k]);
      }
      fr += pen(pts, { s: s, w: 0.55, taper: 3 });
      fr += pen(leaf, { s: s, w: 0.28, j: 0.1, step: 2.5, taper: 4 });
    }
    c += fr;
    if (chance(0.5)) { // date clusters
      for (var d = 0; d < RI(1, 3); d++) c += wash(circ(top[0] + R(-4, 4) * s, top[1] + R(2, 5) * s, R(1.5, 2.5) * s, 8), GOLD);
    }
    return c;
  }

  // Two to four palms of different heights; the wind bends all their trunks the same way.
  function palmGroup(add, cx, yb, key, s, n, tall) {
    var wind = chance(0.5) ? -1 : 1, bend = R(0.08, 0.2), sizes = [1, 0.72, 0.86, 0.6], first = RI(0, 3);
    for (var i = 0; i < n; i++) {
      var x = cx + ((i - (n - 1) / 2) * 13 + R(-3, 3)) * s;
      add("palm", x, key + i * 0.01, palm(x, yb - R(0, 4) * s, s, { h: tall * sizes[(first + i) % 4], lean: wind * (bend + R(-0.03, 0.03)) }));
    }
  }

  function shrub(x, yb, s) { // spiky desert agave
    var c = "", n = RI(5, 8), path = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.4, L = R(5, 10) * s;
      path.push([x, yb], [x + Math.cos(a) * L, yb + Math.sin(a) * L]);
    }
    path.push([x, yb]);
    c += pen(path, { s: s, w: 0.4, step: 2.5, taper: 3 });
    return c;
  }


  // ---------------- people and camels ----------------
  // Unit shapes: feet at y = 0, y negative is up, facing right. tf() places, scales and mirrors them.
  function tf(pl, x, y, sc, fl) { return pl.map(function (q) { return [x + (fl ? -q[0] : q[0]) * sc, y + q[1] * sc]; }); }
  function limb(a, b, c, w) { // a leg as a closed tapered outline through hip a, knee b, foot c
    function side(p, q, k) { var dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l * k, dx / l * k]; }
    var n1 = side(a, b, w), n2 = side(b, c, w * 0.7);
    return [[a[0] + n1[0], a[1] + n1[1]], [b[0] + (n1[0] + n2[0]) / 2, b[1] + (n1[1] + n2[1]) / 2], [c[0] + n2[0], c[1]], [c[0] - n2[0] + w * 0.6, c[1]],
      [b[0] - (n1[0] + n2[0]) / 2, b[1] - (n1[1] + n2[1]) / 2], [a[0] - n1[0], a[1] - n1[1]]];
  }
  var CAMEL = [[0.64, -0.5], [0.45, -0.46], [0.25, -0.45], [0.06, -0.48], [-0.05, -0.55], [-0.1, -0.65], [-0.09, -0.73], [-0.04, -0.79], [0.05, -0.88],
    [0.17, -0.97], [0.29, -0.95], [0.38, -0.85], [0.47, -0.79], [0.56, -0.76], [0.65, -0.71], [0.73, -0.73], [0.79, -0.82], [0.82, -0.92], [0.86, -0.97],
    [0.94, -0.98], [1.02, -0.94], [1.04, -0.89], [0.96, -0.88], [0.89, -0.86], [0.83, -0.75], [0.76, -0.63], [0.69, -0.56]];
  function camel(x, yb, sc, fl, o) {
    o = o || {};
    var c = "", s = sc / 55, ph = R(0, 1), k;
    function P(pl) { return tf(pl, x, yb, sc, fl); }
    // legs: a walking stride; far legs are drawn first and lighter
    var st = Math.sin(ph * Math.PI * 2) * 0.09, legs = [
      [[0.58, -0.5], [0.6 + st, -0.25], [0.6 + st * 1.6, 0]], [[0.04, -0.52], [0.0 - st, -0.27], [0.03 - st * 1.6, 0]],
      [[0.52, -0.5], [0.52 - st, -0.25], [0.5 - st * 1.6, 0]], [[0.1, -0.52], [0.13 + st, -0.27], [0.1 + st * 1.6, 0]]];
    for (k = 0; k < 4; k++) {
      var L = P(limb(legs[k][0], legs[k][1], legs[k][2], 0.046));
      c += body(L) + pen(closed(L).slice(0, -1), { s: s, w: 0.5, col: k < 2 ? INK_MID : INK, j: 0.15, step: 2.5 });
    }
    var B = P(CAMEL);
    c += body(B);
    // striped saddle blanket over the hump, tassels below
    if (o.saddle !== false) {
      var top = [], kk;
      for (kk = 0; kk <= 8; kk++) { var t = kk / 8, ix = 0.06 + t * 0.34; top.push([ix, -0.86 - Math.sin(t * Math.PI) * 0.1 + (t < 0.15 ? 0.04 : 0)]); }
      var blanket = top.concat([[0.42, -0.66], [0.04, -0.66]]);
      var bc = pick([BLUE, BLUE, GOLD]);
      c += wash(P(blanket), bc);
      for (kk = 1; kk <= 2; kk++) { var yy = -0.66 - kk * 0.055; c += pen(P([[0.05, yy], [0.41, yy]]), { s: s, w: 0.45, col: bc === GOLD ? BLUE_INK : GOLD_INK, j: 0.05 }); }
      var tas = [];
      for (kk = 0; kk <= 6; kk++) { var tx = 0.05 + kk * 0.06; tas.push([tx, -0.66], [tx, -0.62], [tx, -0.66]); }
      c += pen(P(tas), { s: s, w: 0.3, col: GOLD_INK, j: 0.05, step: 2 });
      c += pen(P(blanket.concat([blanket[0]])), { s: s, w: 0.4, j: 0.1 });
    }
    c += pen(B.concat([B[0], B[1]]), { s: s, w: 0.75, j: 0.2, step: 3 });
    c += pen(P([[-0.09, -0.72], [-0.13, -0.62], [-0.14, -0.5], [-0.12, -0.46]]), { s: s, w: 0.4, step: 2, taper: 3 }); // tail
    c += wash(P(circ(0.92, -0.935, 0.012, 6)), INK); // eye
    c += pen(P([[0.86, -0.97], [0.85, -1.01]]), { s: s, w: 0.35, j: 0.02, step: 1 }); // ear
    // halter rope
    if (o.rope) c += pen([P([[1.0, -0.9]])[0], [(P([[1.0, -0.9]])[0][0] + o.rope[0]) / 2, Math.max(P([[1.0, -0.9]])[0][1], o.rope[1]) + 6], o.rope], { s: s, w: 0.3, j: 0.1, step: 3 });
    if (o.rider) c += person(P([[0.2, -0.9]])[0][0], P([[0.2, -0.9]])[0][1], sc * 0.4, fl, { sit: true });
    return c;
  }
  // a robed figure: djellaba (pointed hood), turban, or headscarf; sometimes a jar on the head or a staff
  function person(x, yb, sc, fl, o) {
    o = o || {};
    var c = "", s = sc / 32, kind = o.kind || pick(["hood", "turban", "scarf", "scarf", "hood"]);
    function P(pl) { return tf(pl, x, yb, sc, fl); }
    var robe = o.sit ? [[-0.2, 0.05], [-0.17, -0.3], [-0.13, -0.5], [-0.08, -0.58], [0.08, -0.58], [0.13, -0.5], [0.16, -0.25], [0.32, -0.05], [0.36, 0.2], [0.26, 0.24], [0.2, 0.08]]
      : [[-0.21, 0], [-0.16, -0.42], [-0.14, -0.68], [-0.08, -0.78], [0.08, -0.78], [0.14, -0.68], [0.16, -0.42], [0.22, 0]];
    var hy = o.sit ? -0.67 : -0.87;
    var head = kind === "hood" ? [[-0.08, hy + 0.08], [-0.085, hy - 0.02], [-0.04, hy - 0.11], [0.0, hy - 0.16], [0.06, hy - 0.08], [0.075, hy + 0.04]] : circ(0.01, hy, 0.07, 12);
    var col = wpick([[5, null], [2, BLUE], [1.2, GOLD]]);
    var R1 = P(robe), H1 = P(head);
    c += body(R1) + body(H1);
    if (col) c += wash(R1, col);
    if (!o.sit) c += pen(P([[-0.09, 0.0], [-0.07, 0.03]]), { s: s, w: 0.4, j: 0.02, step: 1 }) + pen(P([[0.07, 0.0], [0.11, 0.03]]), { s: s, w: 0.4, j: 0.02, step: 1 });
    c += pen(R1.concat([R1[0]]), { s: s, w: 0.55, j: 0.12, step: 2.5 });
    c += pen(H1.concat([H1[0]]), { s: s, w: 0.45, j: 0.05, step: 1.5 });
    if (kind === "turban") c += wash(P([[-0.075, hy - 0.02], [-0.06, hy - 0.08], [0.0, hy - 0.11], [0.07, hy - 0.07], [0.08, hy - 0.02]]), pick([INK, GOLD, BLUE]));
    if (kind === "scarf") { var sc2 = P([[-0.09, hy + 0.07], [-0.1, hy - 0.04], [-0.04, hy - 0.1], [0.05, hy - 0.08], [0.06, hy - 0.04], [0.02, hy + 0.0], [0.04, hy + 0.1], [0.1, hy + 0.22]]);
      c += pen(sc2, { s: s, w: 0.4, j: 0.05, step: 1.5 }); }
    // fold lines and an arm
    c += pen(P([[0.0, -0.66], [0.02, -0.3], [0.04, -0.02]]), { s: s, w: 0.3, col: INK_MID, j: 0.08, step: 2 });
    if (o.sit) return c;
    var extra = o.carry || wpick([[4, "none"], [1.5, "jar"], [1.2, "staff"], [1, "basket"]]);
    if (extra === "jar") {
      var J = P([[-0.05, hy - 0.08], [-0.08, hy - 0.16], [-0.06, hy - 0.24], [-0.025, hy - 0.26], [-0.025, hy - 0.29], [0.035, hy - 0.29], [0.035, hy - 0.26], [0.07, hy - 0.24], [0.09, hy - 0.16], [0.06, hy - 0.08]]);
      c += shape(J, pick([GOLD, GOLD_PALE, BLUE_PALE]), J.concat([J[0]]), { s: s, w: 0.4, j: 0.05, step: 1.5 });
      c += pen(P([[0.08, -0.72], [0.12, -0.84], [0.07, hy - 0.12]]), { s: s, w: 0.4, j: 0.05, step: 1.5 });
    } else if (extra === "staff") {
      c += pen(P([[0.24, 0.02], [0.2, -0.95], [0.17, -1.0]]), { s: s, w: 0.45, j: 0.05, step: 3 });
      c += pen(P([[0.08, -0.7], [0.16, -0.58], [0.21, -0.6]]), { s: s, w: 0.4, j: 0.05, step: 1.5 });
    } else if (extra === "basket") {
      var Bk = P([[0.12, -0.42], [0.14, -0.3], [0.32, -0.3], [0.34, -0.42]]);
      c += shape(Bk, GOLD_PALE, Bk.concat([Bk[0]]), { s: s, w: 0.4, j: 0.05, step: 1.5 });
      c += pen(P([[0.08, -0.7], [0.15, -0.55], [0.2, -0.43]]), { s: s, w: 0.4, j: 0.05, step: 1.5 });
    } else {
      c += pen(P([[0.08, -0.7], [0.12, -0.5], [0.1, -0.38]]), { s: s, w: 0.4, j: 0.05, step: 1.5 });
    }
    if (o.rope) o.hand = P([[0.12, -0.42]])[0];
    return c;
  }
  // a caravan: a leader on foot, one to three roped camels (one may carry a rider), walking along the ground
  function caravan(x, yb, sc) {
    var fl = chance(0.5), n = RI(1, 3), c = "", gap = sc * 1.25, dir = fl ? 1 : -1;
    var lead = { rope: true }, lx = x;
    c += person(lx, yb, sc * 0.6, fl, lead);
    var hand = lead.hand;
    for (var i = 0; i < n; i++) {
      var cx = lx + dir * (sc * 0.2 + sc * 1.05 + i * gap);
      var cc = camel(cx, yb + R(-1, 1), sc, fl, { rope: hand, rider: i === 0 && chance(0.35) });
      c = cc + c; // later camels behind the earlier ones
      hand = tf([[-0.12, -0.5]], cx, yb, sc, fl)[0];
    }
    return c;
  }

  // ---------------- landscape layers ----------------
  function ridge(x0, x1, base, amp, seed, freq) {
    var p = [];
    for (var x = x0; x <= x1; x += 8) {
      var n = Noise.noise(x * freq, seed) * 0.75 + Noise.noise(x * freq * 4, seed + 3) * 0.25;
      p.push([x, base - amp * n]);
    }
    return p;
  }
  function mountains(x0, x1) {
    var c = "", far = ridge(x0 - 40, x1 + 40, 400, 220, 31.9, 0.0018);
    c += pen(far, { w: 0.4, col: INK_FAR, j: 0.3 });
    var p = ridge(x0 - 40, x1 + 40, 470, 330, 11.7, 0.0026);
    c += body(p.concat([[x1 + 40, VIEW_H + 20], [x0 - 40, VIEW_H + 20]]), null);
    c += pen(p, { w: 0.55, col: INK_MID, j: 0.3 });
    // a secondary ridge line + slope hatching on east-facing slopes
    var h = [];
    for (var i = 1; i < p.length - 1; i++) {
      var slope = p[i + 1][1] - p[i - 1][1];
      if (slope > 2 && chance(0.55)) {
        var len = R(12, 34) + slope * 2;
        h.push(pen([[p[i][0], p[i][1] + 2], [p[i][0] - len * 0.35, p[i][1] + len]], { w: 0.3, col: INK_FAR, j: 0.2, taper: 3 }));
      }
    }
    c += h.join("");
    return c;
  }
  function farCity(x0, x1) { // hazy distant skyline: simple boxes, domes and towers in light ink
    var c = "", base = R(455, 480), x = x0, prof = [[x0, base]];
    while (x < x1) {
      var w = R(10, 26), h = R(8, 22), roll = Math.random();
      if (roll < 0.08) { var tw = R(4, 6), th = R(35, 60); prof.push([x, base - h], [x + 3, base - h], [x + 3, base - th], [x + 3 + tw / 2, base - th - 6], [x + 3 + tw, base - th], [x + 3 + tw, base - h], [x + w, base - h]); }
      else if (roll < 0.2) { var r = w * 0.35; prof.push([x, base - h]); for (var k = 0; k <= 8; k++) { var a = Math.PI + Math.PI * k / 8; prof.push([x + w / 2 + Math.cos(a) * r, base - h + Math.sin(a) * r]); } prof.push([x + w, base - h]); }
      else prof.push([x, base - h], [x + w, base - h]);
      x += w;
      prof.push([x, base - R(4, 8)]);
    }
    prof.push([x1, base]);
    c += body(prof.concat([[x1, VIEW_H + 20], [x0, VIEW_H + 20]]), null);
    c += pen(prof, { w: 0.4, col: INK_FAR, j: 0.2, step: 4 });
    return c;
  }
  function dunes(x0, x1, base, seed) {
    var c = "", p = ridge(x0 - 60, x1 + 60, base, 70, seed, 0.004);
    c += body(p.concat([[x1 + 60, VIEW_H + 20], [x0 - 60, VIEW_H + 20]]), null);
    c += pen(p, { w: 0.5, col: INK, j: 0.25 });
    // a few ripple lines below the crest
    for (var r = 0; r < 3; r++) {
      var off = 12 + r * 14 + R(-3, 3), q = [], a = R(0.1, 0.4), b = a + R(0.25, 0.45);
      for (var i = Math.floor(p.length * a); i < Math.floor(p.length * Math.min(1, b)); i++) q.push([p[i][0], p[i][1] + off + Math.sin(i * 0.4 + r) * 2]);
      if (q.length > 3) c += pen(q, { w: 0.3, col: INK_FAR, j: 0.2 });
    }
    return c;
  }
  function sun(x, y, moon) {
    var c = "", r = R(26, 40);
    if (moon) {
      c += crescent(x, y, r, 6);
      for (var i = 0; i < RI(4, 9); i++) c += star(x + R(-220, 220), R(25, 190), R(2.5, 4.5));
    } else {
      var p = circ(x, y, r, 40);
      c += wash(p, GOLD_PALE) + pen(closed(p), { w: 0.5, col: GOLD_INK, j: 0.1 });
      var rays = [];
      for (var k = 0; k < 16; k++) { var a = k / 16 * Math.PI * 2; rays.push(pen([[x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6)], [x + Math.cos(a) * (r + (k % 2 ? 12 : 18)), y + Math.sin(a) * (r + (k % 2 ? 12 : 18))]], { w: 0.4, col: GOLD_INK, j: 0.1, taper: 2 })); }
      c += rays.join("");
    }
    return c;
  }
  function moon(x, y) {
    if (chance(0.5)) return sun(x, y, true);
    var r = R(26, 36), p = circ(x, y, r, 40), c = wash(p, GOLD_PALE) + pen(closed(p), { w: 0.5, col: GOLD_INK, j: 0.1 });
    for (var i = 0; i < RI(3, 6); i++) { var a = R(0, 6.28), d = R(0, r * 0.65); c += wash(circ(x + Math.cos(a) * d, y + Math.sin(a) * d, R(2, 5), 10), GOLD); }
    for (i = 0; i < RI(6, 11); i++) c += star(x + R(-240, 240), R(25, 200), R(2.5, 4.5));
    return c;
  }
  function star(x, y, r) {
    var p = [];
    for (var k = 0; k < 8; k++) { var a = k / 8 * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.38 : r; p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
    return wash(p, GOLD);
  }
  function birds(x, y) {
    var c = "", n = RI(3, 7);
    for (var i = 0; i < n; i++) {
      var bx = x + R(-50, 50), by = y + R(-20, 20), w = R(3, 5.5);
      c += pen([[bx - w, by - w * 0.5], [bx - w * 0.4, by - w * 0.15], [bx, by + w * 0.2], [bx + w * 0.4, by - w * 0.15], [bx + w, by - w * 0.5]], { w: 0.35, step: 1.5, taper: 3, j: 0.05 });
    }
    return c;
  }
  function cloud(x, y) { // a curling cloud band
    var c = "", L = R(80, 160), p = [];
    for (var i = 0; i <= 30; i++) { var t = i / 30; p.push([x + L * t, y + Math.sin(t * Math.PI * 3) * 3]); }
    var cur = [], r = 7;
    for (i = 0; i <= 16; i++) { var a = Math.PI / 2 + i / 16 * Math.PI * 1.6; cur.push([x + L + Math.cos(a) * r * (1 - i / 30), y - r + Math.sin(a) * r * (1 - i / 30)]); }
    c += pen(p.concat(cur.reverse()), { w: 0.35, col: BLUE_INK, j: 0.15, taper: 4 });
    var q = [];
    for (i = 0; i <= 20; i++) { var t2 = i / 20; q.push([x + 15 + (L - 30) * t2, y + 7 + Math.sin(t2 * Math.PI * 2) * 2]); }
    c += pen(q, { w: 0.28, col: BLUE_INK, j: 0.15, taper: 4 });
    return c;
  }
  function wallGate(x0, x1, s) {
    var c = "", yb = VIEW_H + 20, yt = 652 + R(-6, 6), gx = chance(0.7) ? x0 + (x1 - x0) * R(0.3, 0.7) : null;
    var prof = roofProfile(x0, x1, yt, 1, "crenel");
    var out = [[x0, yb]].concat(prof, [[x1, yb]]);
    c += body(out);
    // stone courses
    var co = [];
    for (var y = yt + 9; y < VIEW_H; y += 9) co.push(pen([[x0 + 2, y + R(-1, 1)], [x1 - 2, y + R(-1, 1)]], { w: 0.22, col: INK_FAR, j: 0.4 }));
    c += co.join("");
    c += pen(out, { w: 0.85 }); // the whole wall first, so the gate tower stands in front of it
    if (gx != null) { // gate bastion with a big horseshoe arch and blue tile surround
      var gw = 70, gt = yt - 22, gp = roofProfile(gx - gw / 2, gx + gw / 2, gt, 1, "crenel");
      var go = [[gx - gw / 2, yb]].concat(gp, [[gx + gw / 2, yb]]);
      c += body(go);
      var ao = arch(gx, VIEW_H + 4, 38, 52, "horseshoe");
      var surround = rect(gx - 27, VIEW_H + 4 - 66, gx + 27, VIEW_H + 4);
      c += wash(surround, BLUE_PALE);
      c += lattice(surround, 4, BLUE_INK, 1);
      c += body(scaleAbout(ao, gx, VIEW_H + 4, 1.12).concat([[gx + 22, VIEW_H + 4]]));
      c += wash(scaleAbout(ao, gx, VIEW_H + 4, 1.12), GOLD_PALE);
      c += wash(ao, INK_FILL);
      c += pen(scaleAbout(ao, gx, VIEW_H + 4, 1.12), { w: 0.55, col: GOLD_INK });
      c += pen(closed(surround).slice(0, -1), { w: 0.5 });
      c += pen(go, { w: 0.85 });
    }
    return { c: c, gate: gx };
  }

  // ---------------- planner ----------------
  // city height above the ground at x (0 = open desert)
  function cityH(x) {
    var n = Noise.noise(x * 0.0011, 3.1) * 0.8 + Noise.noise(x * 0.004, 9.4) * 0.2;
    return Math.max(0, Math.min(1, (n - 0.3) * 3)) * (NROWS - 1) * ROW_DY;
  }
  var PLAN;
  function resetPlan() { PLAN = { cursor: [], lastCaravan: -1e9, lastMinaret: -1e9, lastPalace: -1e9, lastSky: -1e9, wallTo: -1e9, figures: [] }; }
  resetPlan();

  // Reserves the ground a walking figure or caravan covers; false if someone already stands there.
  function standing(svg, yb) {
    var a = 1e9, b = -1e9, re = /[ ']([-\d.]+),/g, m;
    while ((m = re.exec(svg))) { a = Math.min(a, +m[1]); b = Math.max(b, +m[1]); }
    for (var i = 0; i < PLAN.figures.length; i++) {
      var f = PLAN.figures[i]; // feet 40 or more apart are at different depths
      if (a < f.x1 && b > f.x0 && Math.abs(yb - f.y) < 40) return false;
    }
    var fig = { x0: a, x1: b, y: yb };
    PLAN.figures.push(fig);
    if (CHECK) CHECK.figures.push(fig);
    return true;
  }

  function planChunk(xmin, xmax, add) {
    var r, x;
    PLAN.figures = PLAN.figures.filter(function (f) { return f.x1 > xmin - 800; });
    // sky + distance
    add("mountains", xmin, -3000, mountains(xmin, xmax));
    add("farcity", xmin, -2500, farCity(xmin, xmax));
    if (xmin - PLAN.lastSky > R(1400, 2600)) {
      PLAN.lastSky = xmin;
      add("sky", xmin, -5000, NIGHT ? moon(xmin + R(80, 430), R(70, 140)) : sun(xmin + R(80, 430), R(70, 140), false));
    }
    if (NIGHT) { var st = ""; for (var si = 0; si < RI(6, 14); si++) st += chance(0.3) ? star(xmin + R(0, 512), R(15, 330), R(2, 4)) : wash(circ(xmin + R(0, 512), R(15, 330), R(0.5, 1.1), 6), INK); add("sky", xmin, -4950, st); }
    if (!NIGHT && chance(0.35)) add("sky", xmin, -4900, birds(xmin + R(50, 460), R(60, 200)));
    if (chance(0.45)) add("sky", xmin, -4800, cloud(xmin + R(0, 380), R(40, 170)));
    // open-desert dunes where the city thins out (midground)
    var hMid = cityH((xmin + xmax) / 2);
    if (hMid < 3 * ROW_DY) {
      add("dunes", xmin, 520, dunes(xmin, xmax, 610 - R(0, 30), 21.3 + xmin * 0.001));
      for (x = xmin + R(0, 120); x < xmax; x += R(90, 260)) add("shrub", x, 640, shrub(x, R(630, 690), 1));
      if (chance(0.35)) {
        var dy = R(585, 620), far = caravan(xmin + R(60, 450), dy, R(26, 34));
        if (standing(far, dy)) add("caravan", xmin, 560, far);
      }
    }
    // rows of buildings, back to front
    for (r = NROWS - 1; r >= 0; r--) {
      setRow(r);
      var yb = GROUND - r * ROW_DY, s = SCALE * (0.8 + 0.34 * (yb - (GROUND - (NROWS - 1) * ROW_DY)) / ((NROWS - 1) * ROW_DY));
      x = PLAN.cursor[r] == null ? xmin - R(0, 40) : PLAN.cursor[r];
      while (x < xmax) {
        var w = R(36, 92) * s, cx = x + w / 2, need = GROUND - yb;
        var key = yb + R(-3, 3);
        if (cityH(cx) < need) { // beyond the hill: occasional palms or a lone house on the slope
          if (need - cityH(cx) < ROW_DY && chance(0.22)) { // the last low houses, out on their own
            var ow = w * 0.7;
            add("house", x + ow / 2, key, house(x, yb, ow, R(30, 44) * s, s, tasteAt(x + ow / 2, r), r));
          } else if (r <= 2 && (cityH(cx - 220) >= need || cityH(cx + 220) >= need)) { // the city edge
            if (chance(0.13)) palmGroup(add, cx, yb - R(0, 20), key, s, RI(2, 3), R(85, 120));
          } else if (r <= 2 && chance(0.04)) add("palm", cx, key, palm(cx, yb - R(0, 20), s));
          x += w + R(10, 60) * s;
          continue;
        }
        // 0 well inside the city .. 1 at its edge, where buildings get lower and further apart
        var edge = Math.max(0, Math.min(1, 1 - (cityH(cx) - need) / (2 * ROW_DY)));
        var top = r >= 1 && cityH(cx) - need < ROW_DY * 1.2; // on the skyline
        var roll = Math.random();
        if (cx - PLAN.lastMinaret > 650 && r >= 2 && roll < 0.08) {
          PLAN.lastMinaret = cx;
          add("minaret", cx, key + 1, minaret(cx, yb, s));
          x += R(16, 24) * s + 2;
          continue;
        }
        if (roll < 0.065) { // a mosque stands a little apart, often with palms or an open spot beside it
          var mx = x + R(7, 14) * s, mw = Math.max(w, 70 * s);
          add("mosque", mx + mw / 2, key, mosque(mx, yb, mw, R(30, 50) * s, s));
          x = mx + mw;
          if (chance(0.55)) { palmGroup(add, x + 17 * s, yb - 4 * s, key - 6, s, RI(2, 3), R(75, 110)); x += R(30, 40) * s; }
          else x += R(14, 34) * s;
          continue;
        }
        if ((top || r >= 6) && roll < 0.12) { var kw = R(30, 46) * s; add("kasbah", x + kw / 2, key, kasbah(x + kw / 2, yb, s)); x += kw + R(0, 5) * s; continue; }
        if (r <= 3 && cx - PLAN.lastPalace > 900 && roll < 0.16) { PLAN.lastPalace = cx; var pal = palace(x, yb, s); add("palace", cx, key, pal.c); x += pal.w + R(2, 8) * s; continue; }
        if (roll >= 0.16 && roll < 0.175 && r <= 5) { add("palm", cx, key - 6, palm(cx, yb - R(4, 14) * s, s)); x += R(10, 22) * s; continue; }
        var taste = tasteAt(cx, r), h = Math.max(30, taste.height * (1 - 0.4 * edge)) * s;
        add("house", cx, key, house(x, yb, w, h, s, taste, r));
        x += w + (R(-3, 4) + edge * edge * R(0, 40)) * s;
      }
      PLAN.cursor[r] = x;
    }
    setRow(0);
    // foreground: city wall with a gate, or desert palms
    if (xmin > PLAN.wallTo && cityH((xmin + xmax) / 2) > 2 * ROW_DY && chance(0.3)) {
      var wl = R(350, 750);
      PLAN.wallTo = xmin + wl;
      var wall = wallGate(xmin + R(0, 100), xmin + wl, 1);
      add("wall", xmin, 760, wall.c);
      if (wall.gate != null) palmGroup(add, wall.gate + (chance(0.5) ? -100 : 100), R(708, 714), 765, 1.1, RI(2, 3), R(100, 140));
    }
    // people and camels walking along the front
    if (xmin - PLAN.lastCaravan > 700 && chance(hMid < 3 * ROW_DY ? 0.6 : 0.3)) {
      var cy = R(694, 699), train = caravan(xmin + R(100, 420), cy, R(56, 66));
      if (standing(train, cy)) { PLAN.lastCaravan = xmin; add("caravan", xmin, 800, train); }
    } else {
      for (var pi = 0; pi < RI(0, 3); pi++) {
        var ppx2 = xmin + R(20, 490), py2 = R(690, 699), walker = person(ppx2, py2, R(29, 34), chance(0.5));
        if (standing(walker, py2)) add("people", ppx2, 790 + pi, walker);
      }
    }
    if (hMid < 3 * ROW_DY && chance(0.55)) { // desert palms in front, mostly in groups
      var px = xmin + R(40, 470);
      if (chance(0.8)) palmGroup(add, px, R(695, 712), 740, 1.25, RI(2, 4), R(150, 220));
      else add("palm", px, 740, palm(px, R(690, 715), 1.25, { h: R(120, 220) }));
    }
  }

  MEM = { chunks: [], xmin: 0, xmax: 0, cwid: 512, planmtx: [] };

  function chunkloader(xmin, xmax) {
    function add(tag, x, y, canv) {
      if (!canv) return;
      if (canv.indexOf("NaN") >= 0) { if (CHECK) CHECK.nan++; canv = canv.replace(/NaN/g, -1000); }
      var nch = { tag: tag, x: x, y: y, canv: canv }, C = MEM.chunks;
      var j = C.length;
      while (j > 0 && C[j - 1].y > y) j--;
      C.splice(j, 0, nch);
    }
    if (MEM.xmax === 0 && MEM.xmin === 0 && !MEM.planmtx.started) { resetPlan(); MEM.planmtx.started = true; }
    while (xmax > MEM.xmax - MEM.cwid) {
      planChunk(MEM.xmax, MEM.xmax + MEM.cwid, add);
      MEM.xmax += MEM.cwid;
    }
  }
