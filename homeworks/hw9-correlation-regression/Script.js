/* =========================================================
   Homework 9 · Correlation and Linear Regression
   Plain JavaScript, no libraries. All charts are drawn on <canvas>.
   ========================================================= */
(function () {
  "use strict";

  /* ---------------- random numbers (seeded, reproducible) ---------------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normalGen(rng) {
    let spare = null;
    return function () {
      if (spare !== null) { const s = spare; spare = null; return s; }
      let u = 0, v = 0;
      while (u === 0) u = rng();
      v = rng();
      const m = Math.sqrt(-2 * Math.log(u));
      spare = m * Math.sin(2 * Math.PI * v);
      return m * Math.cos(2 * Math.PI * v);
    };
  }
  let seedCounter = 9001;
  function freshRng() { seedCounter += 7919; return mulberry32(seedCounter); }

  /* Bivariate normal sample with correlation rho */
  function bivariate(n, rho, rng, mx = 0, my = 0, sx = 1, sy = 1) {
    const g = normalGen(rng), xs = [], ys = [];
    const k = Math.sqrt(Math.max(0, 1 - rho * rho));
    for (let i = 0; i < n; i++) {
      const z1 = g(), z2 = g();
      xs.push(mx + sx * z1);
      ys.push(my + sy * (rho * z1 + k * z2));
    }
    return { xs, ys };
  }

  /* ---------------- core statistics ---------------- */
  function regression(xs, ys) {
    const n = xs.length;
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
    mx /= n; my /= n;
    let Sxx = 0, Syy = 0, Sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      Sxx += dx * dx; Syy += dy * dy; Sxy += dx * dy;
    }
    const r = Sxy / Math.sqrt(Sxx * Syy);
    const byx = Sxy / Sxx, ayx = my - byx * mx;     // y = ayx + byx x
    const bxy = Sxy / Syy, axy = mx - bxy * my;     // x = axy + bxy y
    const prod = byx * bxy;
    const gm = Math.sign(byx) * Math.sqrt(prod);
    // acute angle between direction vectors (1, byx) and (bxy, 1)
    const dot = bxy + byx;
    const cosT = Math.abs(dot) / (Math.hypot(1, byx) * Math.hypot(bxy, 1));
    const angle = Math.acos(Math.min(1, cosT)) * 180 / Math.PI;
    return {
      n, mx, my, Sxx, Syy, Sxy,
      sx: Math.sqrt(Sxx / n), sy: Math.sqrt(Syy / n), cov: Sxy / n,
      r, r2: r * r, byx, ayx, bxy, axy, prod, gm,
      check: Math.abs(r - gm), angle
    };
  }
  function sse(xs, ys, a, b) {
    let s = 0;
    for (let i = 0; i < xs.length; i++) { const e = ys[i] - a - b * xs[i]; s += e * e; }
    return s;
  }
  function corr(xs, ys) { return regression(xs, ys).r; }

  function logGamma(z) {
    const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012,
      9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    z -= 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < 8; i++) x += c[i] / (z + i + 1);
    const t = z + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  /* exact density of sample r when X, Y are independent normals */
  function rDensity(r, n) {
    if (Math.abs(r) >= 1) return 0;
    const lb = logGamma(0.5) + logGamma((n - 2) / 2) - logGamma((n - 1) / 2);
    return Math.exp(((n - 4) / 2) * Math.log(1 - r * r) - lb);
  }

  /* ---------------- datasets ---------------- */
  const DATA = {
    cyber: {
      name: "Network traffic vs IDS alerts", xl: "inbound traffic (GB/day)", yl: "IDS alerts",
      xs: [12, 15, 18, 20, 22, 25, 27, 30, 33, 35, 38, 42],
      ys: [31, 50, 36, 58, 44, 62, 49, 72, 61, 86, 72, 93]
    },
    neg: {
      name: "Patch delay vs security score", xl: "days until patch applied", yl: "security score",
      xs: [2, 5, 7, 10, 14, 18, 21, 25, 30, 35],
      ys: [92, 81, 88, 74, 79, 64, 70, 58, 62, 45]
    },
    ans1: { name: "Anscombe I", xl: "x", yl: "y",
      xs: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
      ys: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68] },
    ans2: { name: "Anscombe II", xl: "x", yl: "y",
      xs: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
      ys: [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74] },
    ans3: { name: "Anscombe III", xl: "x", yl: "y",
      xs: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
      ys: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73] },
    ans4: { name: "Anscombe IV", xl: "x", yl: "y",
      xs: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8],
      ys: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89] }
  };

  /* ---------------- formatting ---------------- */
  function fmt(v, d = 4) {
    if (!Number.isFinite(v)) return "–";
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e6 || a < 1e-3)) return v.toExponential(3).replace("e", "·10^");
    return v.toFixed(d);
  }
  function sgn(v, d = 4) { return (v < 0 ? "− " : "+ ") + fmt(Math.abs(v), d); }
  const $ = (id) => document.getElementById(id);

  /* ---------------- colours (follow the site theme) ---------------- */
  function colors() {
    const cs = getComputedStyle(document.body);
    const v = (name, fb) => (cs.getPropertyValue(name) || "").trim() || fb;
    return {
      ink: v("--ink", "#1f1a33"), muted: v("--muted", "#6b6785"),
      line: v("--line", "#e7e2f3"), surface: v("--surface", "#ffffff"),
      accent: v("--accent", "#7c3aed"),
      yx: "#7c3aed", xy: "#ea580c", pt: "#2563eb", green: "#059669", red: "#dc2626"
    };
  }

  /* ---------------- canvas plot helper ---------------- */
  function setupCanvas(canvas, keep) {
    if (!canvas._w) { canvas._w = canvas.width; canvas._h = canvas.height; }
    if (keep) return { ctx: canvas.getContext("2d"), w: canvas._w, h: canvas._h };
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = canvas._w * dpr; canvas.height = canvas._h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: canvas._w, h: canvas._h };
  }
  function niceStep(range, count) {
    const raw = range / Math.max(1, count);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  }
  function Plot(canvas, o) {
    const { ctx, w, h } = setupCanvas(canvas, o.noClear);
    const C = colors();
    const pad = Object.assign({ l: 48, r: 14, t: 14, b: 38 }, o.pad || {});
    const x0 = o.x0 || 0, pw = (o.w || w) - pad.l - pad.r - x0, ph = h - pad.t - pad.b;
    const X = (x) => x0 + pad.l + (x - o.xmin) / (o.xmax - o.xmin) * pw;
    const Y = (y) => pad.t + (1 - (y - o.ymin) / (o.ymax - o.ymin)) * ph;
    const P = { ctx, w, h, X, Y, C, pad, pw, ph, o, x0 };
    if (!o.noClear) { ctx.clearRect(0, 0, w, h); }

    P.axes = function (xl, yl) {
      ctx.save();
      ctx.font = "11px Inter, system-ui, sans-serif";
      ctx.fillStyle = C.muted; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      const xs = niceStep(o.xmax - o.xmin, Math.max(3, Math.round(pw / 80)));
      const ys = niceStep(o.ymax - o.ymin, Math.max(3, Math.round(ph / 55)));
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let t = Math.ceil(o.xmin / xs) * xs; t <= o.xmax + 1e-9; t += xs) {
        const px = X(t);
        ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
        ctx.fillText(+t.toFixed(6) + "", px, pad.t + ph + 5);
      }
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (let t = Math.ceil(o.ymin / ys) * ys; t <= o.ymax + 1e-9; t += ys) {
        const py = Y(t);
        ctx.beginPath(); ctx.moveTo(x0 + pad.l, py); ctx.lineTo(x0 + pad.l + pw, py); ctx.stroke();
        ctx.fillText(+t.toFixed(6) + "", x0 + pad.l - 6, py);
      }
      ctx.strokeStyle = C.muted;
      ctx.strokeRect(x0 + pad.l, pad.t, pw, ph);
      ctx.fillStyle = C.ink; ctx.font = "12px Inter, system-ui, sans-serif";
      if (xl) { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(xl, x0 + pad.l + pw / 2, h - 2); }
      if (yl) {
        ctx.save(); ctx.translate(x0 + 11, pad.t + ph / 2); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(yl, 0, 0); ctx.restore();
      }
      ctx.restore();
    };
    P.clip = function (fn) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + pad.l, pad.t, pw, ph); ctx.clip(); fn(); ctx.restore();
    };
    P.points = function (xs, ys, color, r = 3.2, alpha = 0.8) {
      P.clip(() => {
        ctx.fillStyle = color; ctx.globalAlpha = alpha;
        for (let i = 0; i < xs.length; i++) {
          ctx.beginPath(); ctx.arc(X(xs[i]), Y(ys[i]), r, 0, 2 * Math.PI); ctx.fill();
        }
        ctx.globalAlpha = 1;
      });
    };
    // y = a + b x
    P.lineYonX = function (a, b, color, width = 2.5, dash) {
      P.clip(() => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
        ctx.beginPath(); ctx.moveTo(X(o.xmin), Y(a + b * o.xmin)); ctx.lineTo(X(o.xmax), Y(a + b * o.xmax)); ctx.stroke();
        ctx.setLineDash([]);
      });
    };
    // x = a + b y
    P.lineXonY = function (a, b, color, width = 2.5, dash) {
      P.clip(() => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
        ctx.beginPath(); ctx.moveTo(X(a + b * o.ymin), Y(o.ymin)); ctx.lineTo(X(a + b * o.ymax), Y(o.ymax)); ctx.stroke();
        ctx.setLineDash([]);
      });
    };
    P.meanDot = function (mx, my) {
      ctx.fillStyle = C.ink; ctx.strokeStyle = C.surface; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(X(mx), Y(my), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    };
    P.label = function (text, px, py, color, align = "left") {
      ctx.font = "600 12px Inter, system-ui, sans-serif"; ctx.fillStyle = color || C.ink;
      ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(text, px, py);
    };
    return P;
  }
  function rangeOf(arr, padFrac = 0.08) {
    let lo = Infinity, hi = -Infinity;
    for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (lo === hi) { lo -= 1; hi += 1; }
    const p = (hi - lo) * padFrac;
    return [lo - p, hi + p];
  }

  /* =========================================================
     1. Quadrant picture
     ========================================================= */
  const quadData = bivariate(70, 0.55, mulberry32(42), 50, 50, 15, 15);
  function drawQuad() {
    const { xs, ys } = quadData, R = regression(xs, ys);
    const [xmin, xmax] = rangeOf(xs), [ymin, ymax] = rangeOf(ys);
    const P = Plot($("quadCanvas"), { xmin, xmax, ymin, ymax });
    const { ctx, X, Y } = P;
    P.clip(() => {
      const qx = X(R.mx), qy = Y(R.my);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = P.C.yx;
      ctx.fillRect(qx, P.pad.t, X(xmax) - qx, qy - P.pad.t);          // Q1
      ctx.fillRect(X(xmin), qy, qx - X(xmin), Y(ymin) - qy);          // Q3
      ctx.fillStyle = P.C.xy;
      ctx.fillRect(X(xmin), P.pad.t, qx - X(xmin), qy - P.pad.t);     // Q2
      ctx.fillRect(qx, qy, X(xmax) - qx, Y(ymin) - qy);               // Q4
      ctx.globalAlpha = 1;
    });
    P.axes("x", "y");
    P.clip(() => {
      ctx.strokeStyle = P.C.muted; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(X(R.mx), P.pad.t); ctx.lineTo(X(R.mx), P.pad.t + P.ph); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(xmin), Y(R.my)); ctx.lineTo(X(xmax), Y(R.my)); ctx.stroke();
      ctx.setLineDash([]);
    });
    let pos = 0, neg = 0;
    const px = [], py = [], nx = [], ny = [];
    for (let i = 0; i < xs.length; i++) {
      const p = (xs[i] - R.mx) * (ys[i] - R.my);
      if (p >= 0) { pos += p; px.push(xs[i]); py.push(ys[i]); } else { neg += p; nx.push(xs[i]); ny.push(ys[i]); }
    }
    P.points(px, py, P.C.yx, 3.6, 0.9);
    P.points(nx, ny, P.C.xy, 3.6, 0.9);
    P.meanDot(R.mx, R.my);
    P.label("x̄", X(R.mx) + 6, P.pad.t + 10, P.C.ink);
    P.label("ȳ", X(xmax) - 14, Y(R.my) - 10, P.C.ink);
    ctx.font = "12px JetBrains Mono, monospace"; ctx.fillStyle = P.C.ink; ctx.textAlign = "left";
    ctx.fillText(`Σ positive = ${pos.toFixed(0)}`, P.pad.l + 8, P.h - P.pad.b - 40);
    ctx.fillText(`Σ negative = ${neg.toFixed(0)}`, P.pad.l + 8, P.h - P.pad.b - 26);
    ctx.fillText(`r = ${R.r.toFixed(3)}`, P.pad.l + 8, P.h - P.pad.b - 12);
  }

  /* =========================================================
     2. Gallery of r values
     ========================================================= */
  let galRng = mulberry32(7), galBase = null;
  function newGalBase() {
    const g = normalGen(galRng); galBase = { z1: [], z2: [] };
    for (let i = 0; i < 200; i++) { galBase.z1.push(g()); galBase.z2.push(g()); }
  }
  function drawGallery() {
    const rho = +$("galRho").value;
    $("galRhoOut").textContent = rho.toFixed(2);
    const k = Math.sqrt(Math.max(0, 1 - rho * rho));
    const xs = galBase.z1, ys = galBase.z1.map((z, i) => rho * z + k * galBase.z2[i]);
    const P = Plot($("galleryCanvas"), { xmin: -3.5, xmax: 3.5, ymin: -3.5, ymax: 3.5 });
    P.axes("x", "y");
    P.points(xs, ys, P.C.pt, 3, 0.65);
    const R = regression(xs, ys);
    P.lineYonX(R.ayx, R.byx, P.C.yx, 2);
    $("galR").textContent = R.r.toFixed(3);
  }

  /* =========================================================
     3. Anscombe
     ========================================================= */
  function drawAnscombe() {
    const keys = ["ans1", "ans2", "ans3", "ans4"];
    const rows = [];
    keys.forEach((k, i) => {
      const d = DATA[k], R = regression(d.xs, d.ys);
      const P = Plot($("ans" + i), { xmin: 2, xmax: 20, ymin: 2, ymax: 14, pad: { l: 30, b: 24, t: 22 } });
      P.axes();
      P.lineYonX(R.ayx, R.byx, P.C.yx, 2);
      P.points(d.xs, d.ys, P.C.pt, 3.6, 0.9);
      P.label(["I", "II", "III", "IV"][i], P.pad.l + 4, 11, P.C.ink);
      rows.push(`<tr><td>${["I", "II", "III", "IV"][i]}</td><td>${R.mx.toFixed(2)}</td><td>${R.my.toFixed(2)}</td><td>${(R.Sxx / (R.n - 1)).toFixed(2)}</td><td>${(R.Syy / (R.n - 1)).toFixed(2)}</td><td>${R.r.toFixed(3)}</td><td>y = ${R.ayx.toFixed(2)} + ${R.byx.toFixed(3)}x</td></tr>`);
    });
    $("ansTable").innerHTML = `<table class="data"><tr><th>Set</th><th>x̄</th><th>ȳ</th><th>s²ₓ</th><th>s²ᵧ</th><th>r</th><th>line y on x</th></tr>${rows.join("")}</table>`;
  }

  /* =========================================================
     4. Least-squares playground
     ========================================================= */
  const LS = { d: DATA.cyber, R: regression(DATA.cyber.xs, DATA.cyber.ys), amin: -20, amax: 40, bmin: 0, bmax: 4, heat: null };
  function buildHeat() {
    const nx = 120, ny = 90, vals = new Float64Array(nx * ny);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = LS.amin + (i + 0.5) / nx * (LS.amax - LS.amin);
      const b = LS.bmax - (j + 0.5) / ny * (LS.bmax - LS.bmin);
      const v = Math.log(sse(LS.d.xs, LS.d.ys, a, b));
      vals[j * nx + i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    LS.heat = { nx, ny, vals, lo, hi };
  }
  function drawLS() {
    const a = +$("lsA").value, b = +$("lsB").value, d = LS.d, R = LS.R;
    $("lsAOut").textContent = a.toFixed(1); $("lsBOut").textContent = b.toFixed(2);
    // data panel
    const P = Plot($("lsCanvas"), { xmin: 0, xmax: 46, ymin: 0, ymax: 115 });
    P.axes(d.xl, d.yl);
    const { ctx, X, Y } = P;
    P.clip(() => {
      for (let i = 0; i < d.xs.length; i++) {
        const yhat = a + b * d.xs[i];
        const side = Math.abs(Y(d.ys[i]) - Y(yhat));
        const top = Math.min(Y(d.ys[i]), Y(yhat));
        const left = d.ys[i] > yhat ? X(d.xs[i]) : X(d.xs[i]) - side;
        ctx.fillStyle = "rgba(234,88,12,0.13)"; ctx.strokeStyle = "rgba(234,88,12,0.55)"; ctx.lineWidth = 1;
        ctx.fillRect(left, top, side, side); ctx.strokeRect(left, top, side, side);
      }
    });
    P.lineYonX(R.ayx, R.byx, P.C.muted, 1.4, [5, 4]);
    P.lineYonX(a, b, P.C.yx, 2.5);
    P.points(d.xs, d.ys, P.C.pt, 4, 0.95);
    P.label(`ŷ = ${a.toFixed(1)} + ${b.toFixed(2)}x`, P.pad.l + 8, P.pad.t + 12, P.C.yx);
    P.label("dashed: least squares", P.pad.l + 8, P.pad.t + 28, P.C.muted);

    // SSE map
    const H = LS.heat;
    const Q = Plot($("sseCanvas"), { xmin: LS.amin, xmax: LS.amax, ymin: LS.bmin, ymax: LS.bmax });
    const c2 = Q.ctx;
    const cw = Q.pw / H.nx, chh = Q.ph / H.ny;
    for (let j = 0; j < H.ny; j++) for (let i = 0; i < H.nx; i++) {
      const t = (H.vals[j * H.nx + i] - H.lo) / (H.hi - H.lo);
      const L = 28 + 66 * Math.pow(t, 0.8);
      c2.fillStyle = `hsl(265, 70%, ${L}%)`;
      c2.fillRect(Q.pad.l + i * cw, Q.pad.t + j * chh, cw + 0.6, chh + 0.6);
    }
    Q.axes("a (intercept)", "b (slope)");
    // minimum
    c2.strokeStyle = "#fff"; c2.lineWidth = 2.5;
    const mxp = Q.X(R.ayx), myp = Q.Y(R.byx);
    c2.beginPath(); c2.moveTo(mxp - 7, myp - 7); c2.lineTo(mxp + 7, myp + 7); c2.moveTo(mxp + 7, myp - 7); c2.lineTo(mxp - 7, myp + 7); c2.stroke();
    // current
    c2.fillStyle = "#ea580c"; c2.strokeStyle = "#fff"; c2.lineWidth = 2;
    c2.beginPath(); c2.arc(Q.X(a), Q.Y(b), 6, 0, 2 * Math.PI); c2.fill(); c2.stroke();
    Q.label("× = minimum   ● = your (a, b)   click to move", Q.pad.l + 8, Q.pad.t + 12, "#fff");

    const S = sse(d.xs, d.ys, a, b), Smin = sse(d.xs, d.ys, R.ayx, R.byx);
    $("lsS").textContent = S.toFixed(2);
    $("lsSmin").textContent = Smin.toFixed(2);
    $("lsRatio").textContent = (S - Smin) / Smin < 5e-5 ? "optimal ✓" : "+" + ((S / Smin - 1) * 100).toFixed(1) + "%";
  }
  function lsClick(ev) {
    const c = $("sseCanvas"), rect = c.getBoundingClientRect();
    const px = (ev.clientX - rect.left) / rect.width * c._w, py = (ev.clientY - rect.top) / rect.height * c._h;
    const pad = { l: 48, r: 14, t: 14, b: 38 }, pw = c._w - pad.l - pad.r, ph = c._h - pad.t - pad.b;
    const a = LS.amin + (px - pad.l) / pw * (LS.amax - LS.amin);
    const b = LS.bmax - (py - pad.t) / ph * (LS.bmax - LS.bmin);
    if (a < LS.amin || a > LS.amax || b < LS.bmin || b > LS.bmax) return;
    $("lsA").value = a; $("lsB").value = b; drawLS();
  }

  /* =========================================================
     5. Scissors
     ========================================================= */
  const scBase = (function () { const g = normalGen(mulberry32(123)), z1 = [], z2 = []; for (let i = 0; i < 300; i++) { z1.push(g()); z2.push(g()); } return { z1, z2 }; })();
  function standardize(a) {
    const n = a.length, m = a.reduce((s, v) => s + v, 0) / n;
    const s = Math.sqrt(a.reduce((t, v) => t + (v - m) * (v - m), 0) / n);
    return a.map((v) => (v - m) / s);
  }
  function drawScissors() {
    const rho = +$("scRho").value;
    $("scRhoOut").textContent = rho.toFixed(2);
    const k = Math.sqrt(Math.max(0, 1 - rho * rho));
    let xs = standardize(scBase.z1);
    let ys = scBase.z1.map((z, i) => rho * z + k * scBase.z2[i]);
    ys = Math.abs(rho) > 0.9999 ? xs.map((x) => Math.sign(rho) * x) : standardize(ys);
    const R = regression(xs, ys);
    const c = $("scissorCanvas");
    // left panel: square scatter
    const P = Plot(c, { xmin: -3.4, xmax: 3.4, ymin: -3.4, ymax: 3.4, w: 400 });
    P.axes("x (standard units)", "y (standard units)");
    P.lineYonX(0, Math.sign(rho || 1), "#9ca3af", 1.2, [4, 3]);
    P.points(xs, ys, P.C.pt, 2.4, 0.45);
    P.lineYonX(R.ayx, R.byx, P.C.yx, 3);
    P.lineXonY(R.axy, R.bxy, P.C.xy, 3);
    P.meanDot(0, 0);
    // right panel: angle vs rho
    const Q = Plot(c, { xmin: -1, xmax: 1, ymin: 0, ymax: 90, x0: 430, w: 900, noClear: true });
    Q.axes("ρ", "angle between lines (°)");
    const ctx = Q.ctx;
    Q.clip(() => {
      ctx.strokeStyle = Q.C.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let i = 0; i <= 400; i++) {
        const r = -1 + 2 * i / 400;
        const th = Math.abs(r) < 1e-9 ? 90 : Math.atan((1 - r * r) / (2 * Math.abs(r))) * 180 / Math.PI;
        i ? ctx.lineTo(Q.X(r), Q.Y(th)) : ctx.moveTo(Q.X(r), Q.Y(th));
      }
      ctx.stroke();
    });
    ctx.fillStyle = Q.C.xy; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(Q.X(R.r), Q.Y(R.angle), 6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    Q.label("tan θ = (1 − r²) / (2|r|)  when sₓ = sᵧ", Q.X(0), Q.Y(22), Q.C.ink, "center");
    Q.label(`r = ${R.r.toFixed(3)},  θ = ${R.angle.toFixed(1)}°`, Q.X(0), Q.Y(13), Q.C.xy, "center");
    $("scAngle").textContent = R.angle.toFixed(1) + "°";
  }

  /* =========================================================
     6. Dataset lab
     ========================================================= */
  const LAB = { set: "cyber", sim: null, custom: null };
  function parseCustom(text) {
    const xs = [], ys = [];
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim(); if (!t) continue;
      const parts = t.split(/[\s,;]+/).filter(Boolean);
      if (parts.length < 2) continue;
      const x = Number(parts[0]), y = Number(parts[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;   // header or junk
      xs.push(x); ys.push(y);
    }
    if (xs.length < 3) throw new Error("Need at least 3 numeric (x, y) pairs.");
    const R = regression(xs, ys);
    if (!(R.Sxx > 0)) throw new Error("All x values are equal: Sxx = 0, the slope b_yx is undefined.");
    if (!(R.Syy > 0)) throw new Error("All y values are equal: Syy = 0, the slope b_xy is undefined.");
    return { name: "My data", xl: "x", yl: "y", xs, ys };
  }
  function makeSim() {
    const n = Math.max(5, Math.min(2000, Math.round(+$("labN").value || 60)));
    const rho = +$("labRho").value;
    const s = bivariate(n, rho, freshRng(), 50, 100, 10, 20);
    LAB.sim = { name: `Simulated (ρ = ${rho.toFixed(2)}, n = ${n})`, xl: "x", yl: "y", xs: s.xs, ys: s.ys };
  }
  function currentLabData() {
    if (LAB.set === "sim") { if (!LAB.sim) makeSim(); return LAB.sim; }
    if (LAB.set === "custom") return LAB.custom || parseCustom($("labCustom").value);
    return DATA[LAB.set];
  }
  function drawLab() {
    const d = currentLabData(), R = regression(d.xs, d.ys);
    const [xmin, xmax] = rangeOf(d.xs, 0.12), [ymin, ymax] = rangeOf(d.ys, 0.12);
    const P = Plot($("labCanvas"), { xmin, xmax, ymin, ymax, pad: { l: 52 } });
    P.axes(d.xl, d.yl);
    P.points(d.xs, d.ys, P.C.pt, d.xs.length > 300 ? 2.2 : 4, d.xs.length > 300 ? 0.5 : 0.9);
    P.lineYonX(R.ayx, R.byx, P.C.yx, 2.8);
    P.lineXonY(R.axy, R.bxy, P.C.xy, 2.8);
    P.meanDot(R.mx, R.my);
    P.label(`y on x:  ŷ = ${fmt(R.ayx, 3)} ${sgn(R.byx, 4)}·x`, P.pad.l + 8, P.pad.t + 12, P.C.yx);
    P.label(`x on y:  x̂ = ${fmt(R.axy, 3)} ${sgn(R.bxy, 4)}·y`, P.pad.l + 8, P.pad.t + 29, P.C.xy);

    const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    const head = (k) => `<tr class="head"><td colspan="2">${k}</td></tr>`;
    $("labResults").innerHTML =
      head(d.name) +
      row("n", R.n) + row("x̄", fmt(R.mx)) + row("ȳ", fmt(R.my)) +
      row("sₓ (÷n)", fmt(R.sx)) + row("sᵧ (÷n)", fmt(R.sy)) +
      row("Sxx", fmt(R.Sxx, 3)) + row("Syy", fmt(R.Syy, 3)) + row("Sxy", fmt(R.Sxy, 3)) +
      row("Cov (÷n)", fmt(R.cov)) +
      head("Regression of y on x") +
      row("b<sub>yx</sub> = Sxy/Sxx", fmt(R.byx, 6)) + row("a = ȳ − b<sub>yx</sub>x̄", fmt(R.ayx, 6)) +
      head("Regression of x on y") +
      row("b<sub>xy</sub> = Sxy/Syy", fmt(R.bxy, 6)) + row("a′ = x̄ − b<sub>xy</sub>ȳ", fmt(R.axy, 6)) +
      row("slope in (x, y) plane = 1/b<sub>xy</sub>", fmt(1 / R.bxy, 4)) +
      head("Correlation") +
      row("r = Sxy/√(Sxx·Syy)", fmt(R.r, 6)) + row("R² = r²", fmt(R.r2, 4)) +
      row("angle between lines", R.angle.toFixed(2) + "°");

    const ok = R.check < 1e-9;
    $("labVerify").innerHTML = `
      <h3>Verification: r = sign · √(b<sub>yx</sub> · b<sub>xy</sub>)</h3>
      <div class="formula">b_yx · b_xy = ${fmt(R.byx, 8)} × ${fmt(R.bxy, 8)} = ${fmt(R.prod, 10)}
√(b_yx · b_xy) = ${fmt(Math.sqrt(R.prod), 10)}      sign = ${R.byx < 0 ? "−" : "+"} (same as Sxy)
geometric mean = ${fmt(R.gm, 10)}
r (direct)     = ${fmt(R.r, 10)}
|difference|   = ${R.check === 0 ? "0" : R.check.toExponential(2)}</div>
      <p class="${ok ? "ok" : "bad"}">${ok ? "✓ Equal up to floating-point rounding." : "✗ Mismatch (check the data)."}</p>
      <p class="muted">Also: |b<sub>yx</sub>| · |b<sub>xy</sub>| = ${fmt(Math.abs(R.prod), 4)} ≤ 1, as it must be. Since r² = ${fmt(R.r2, 4)}, the line y on x explains ${(R.r2 * 100).toFixed(1)}% of the variance of y.</p>`;

    // worked table
    const N = d.xs.length, show = Math.min(N, 40);
    let rows = "";
    for (let i = 0; i < show; i++) {
      const dx = d.xs[i] - R.mx, dy = d.ys[i] - R.my;
      rows += `<tr><td>${i + 1}</td><td>${fmt(d.xs[i], 2)}</td><td>${fmt(d.ys[i], 2)}</td><td>${fmt(dx, 3)}</td><td>${fmt(dy, 3)}</td><td>${fmt(dx * dx, 3)}</td><td>${fmt(dy * dy, 3)}</td><td>${fmt(dx * dy, 3)}</td></tr>`;
    }
    if (N > show) rows += `<tr><td colspan="8" class="muted">… ${N - show} more rows (included in the totals)</td></tr>`;
    rows += `<tr class="total"><td>Σ</td><td>${fmt(R.mx * N, 2)}</td><td>${fmt(R.my * N, 2)}</td><td>0</td><td>0</td><td>${fmt(R.Sxx, 3)}</td><td>${fmt(R.Syy, 3)}</td><td>${fmt(R.Sxy, 3)}</td></tr>`;
    $("labWorked").innerHTML = `<table class="data"><tr><th>i</th><th>xᵢ</th><th>yᵢ</th><th>xᵢ − x̄</th><th>yᵢ − ȳ</th><th>(xᵢ − x̄)²</th><th>(yᵢ − ȳ)²</th><th>(xᵢ − x̄)(yᵢ − ȳ)</th></tr>${rows}</table>
      <div class="formula">x̄ = ${fmt(R.mx)}   ȳ = ${fmt(R.my)}
b_yx = Sxy / Sxx = ${fmt(R.Sxy, 3)} / ${fmt(R.Sxx, 3)} = ${fmt(R.byx, 6)}       a  = ȳ − b_yx·x̄ = ${fmt(R.ayx, 6)}
b_xy = Sxy / Syy = ${fmt(R.Sxy, 3)} / ${fmt(R.Syy, 3)} = ${fmt(R.bxy, 6)}       a′ = x̄ − b_xy·ȳ = ${fmt(R.axy, 6)}
r    = Sxy / √(Sxx·Syy) = ${fmt(R.Sxy, 3)} / √(${fmt(R.Sxx, 3)} × ${fmt(R.Syy, 3)}) = ${fmt(R.r, 6)}</div>`;
    LAB.last = R;
  }
  function onLabSet() {
    LAB.set = $("labSet").value;
    const sim = LAB.set === "sim", cus = LAB.set === "custom";
    $("labSimWrap").classList.toggle("hidden", !sim);
    $("labResim").classList.toggle("hidden", !sim);
    $("labCustomWrap").classList.toggle("hidden", !cus);
    if (sim) makeSim();
    if (cus) { useCustom(); return; }
    drawLab();
  }
  function useCustom() {
    try { LAB.custom = parseCustom($("labCustom").value); $("labErr").textContent = ""; drawLab(); }
    catch (e) { $("labErr").textContent = e.message; }
  }

  /* =========================================================
     7. Independence
     ========================================================= */
  function drawJoint() {
    const xv = [0, 1, 2], px = [0.5, 0.3, 0.2], yv = [0, 1], py = [0.6, 0.4];
    let EX = 0, EY = 0, EXY = 0, rows = "";
    xv.forEach((x, i) => { EX += x * px[i]; });
    yv.forEach((y, j) => { EY += y * py[j]; });
    xv.forEach((x, i) => {
      let cells = "";
      yv.forEach((y, j) => { const p = px[i] * py[j]; EXY += x * y * p; cells += `<td>${p.toFixed(2)}</td>`; });
      rows += `<tr><td>X = ${x}</td>${cells}<td>${px[i].toFixed(2)}</td></tr>`;
    });
    $("jointTable").innerHTML = `<table class="data"><tr><th>p(x, y)</th><th>Y = 0</th><th>Y = 1</th><th>p<sub>X</sub>(x)</th></tr>${rows}
      <tr class="total"><td>p<sub>Y</sub>(y)</td><td>${py[0].toFixed(2)}</td><td>${py[1].toFixed(2)}</td><td>1.00</td></tr></table>
      <div class="formula">E[X]  = 0·0.5 + 1·0.3 + 2·0.2 = ${EX.toFixed(2)}
E[Y]  = 0·0.6 + 1·0.4 = ${EY.toFixed(2)}
E[XY] = Σ x·y·p(x, y) = 1·1·0.12 + 2·1·0.08 = ${EXY.toFixed(2)}
E[X]·E[Y] = ${EX.toFixed(2)} × ${EY.toFixed(2)} = ${(EX * EY).toFixed(2)}     ⇒  Cov(X, Y) = ${(EXY - EX * EY).toFixed(2)}</div>`;
    return { EX, EY, EXY };
  }
  const parab = (function () { const rng = mulberry32(2024), xs = [], ys = []; for (let i = 0; i < 400; i++) { const x = 2 * rng() - 1; xs.push(x); ys.push(x * x); } return { xs, ys }; })();
  function drawParab() {
    const R = regression(parab.xs, parab.ys);
    const P = Plot($("parabCanvas"), { xmin: -1.1, xmax: 1.1, ymin: -0.1, ymax: 1.1 });
    P.axes("X", "Y = X²");
    P.points(parab.xs, parab.ys, P.C.pt, 2.6, 0.6);
    P.lineYonX(R.ayx, R.byx, P.C.yx, 2.5);
    P.label(`y-on-x line: ŷ = ${R.ayx.toFixed(3)} ${sgn(R.byx, 3)}x  (almost flat)`, P.pad.l + 8, P.pad.t + 12, P.C.yx);
    $("parabR").textContent = R.r.toFixed(4);
  }
  function runIndep() {
    const n = +$("indN").value, M = 3000;
    const g = normalGen(freshRng());
    const rs = new Float64Array(M);
    const xs = new Array(n), ys = new Array(n);
    for (let m = 0; m < M; m++) {
      for (let i = 0; i < n; i++) { xs[i] = g(); ys[i] = g(); }
      rs[m] = corr(xs, ys);
    }
    let mean = 0; for (const r of rs) mean += r; mean /= M;
    let v = 0; for (const r of rs) v += (r - mean) * (r - mean); v /= (M - 1);
    const thr = 2 / Math.sqrt(n); let tail = 0; for (const r of rs) if (Math.abs(r) > thr) tail++;
    // histogram
    const lim = n <= 10 ? 1 : Math.min(1, 5 / Math.sqrt(n));
    const bins = 60, counts = new Array(bins).fill(0), bw = 2 * lim / bins;
    for (const r of rs) { const k = Math.floor((r + lim) / bw); if (k >= 0 && k < bins) counts[k]++; }
    const dens = counts.map((c) => c / (M * bw));
    let ymax = Math.max(...dens, rDensity(0, n)) * 1.15;
    const P = Plot($("indepCanvas"), { xmin: -lim, xmax: lim, ymin: 0, ymax });
    P.axes("sample correlation r", "density");
    const { ctx, X, Y } = P;
    P.clip(() => {
      ctx.fillStyle = "rgba(124,58,237,0.28)"; ctx.strokeStyle = "rgba(124,58,237,0.7)";
      for (let k = 0; k < bins; k++) {
        const x0 = -lim + k * bw;
        ctx.fillRect(X(x0), Y(dens[k]), X(x0 + bw) - X(x0) - 0.5, Y(0) - Y(dens[k]));
      }
      // exact density
      ctx.strokeStyle = P.C.ink; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 300; i++) { const r = -lim + 2 * lim * i / 300; const yv = rDensity(r, n); i ? ctx.lineTo(X(r), Y(yv)) : ctx.moveTo(X(r), Y(yv)); }
      ctx.stroke();
      // normal approx
      ctx.strokeStyle = P.C.xy; ctx.setLineDash([6, 4]); ctx.beginPath();
      const s = 1 / Math.sqrt(n);
      for (let i = 0; i <= 300; i++) { const r = -lim + 2 * lim * i / 300; const yv = Math.exp(-0.5 * (r / s) ** 2) / (s * Math.sqrt(2 * Math.PI)); i ? ctx.lineTo(X(r), Y(yv)) : ctx.moveTo(X(r), Y(yv)); }
      ctx.stroke(); ctx.setLineDash([]);
      // threshold lines
      ctx.strokeStyle = P.C.red; ctx.lineWidth = 1.2;
      [-thr, thr].forEach((t) => { if (Math.abs(t) < lim) { ctx.beginPath(); ctx.moveTo(X(t), P.pad.t); ctx.lineTo(X(t), Y(0)); ctx.stroke(); } });
    });
    P.label("bars: simulated   solid: exact density   dashed: N(0, 1/n)   red: ±2/√n", P.pad.l + 8, P.pad.t + 12, P.C.ink);
    $("indMean").textContent = mean.toFixed(4);
    $("indSd").textContent = Math.sqrt(v).toFixed(4);
    $("indTh").textContent = (1 / Math.sqrt(n - 1)).toFixed(4);
    $("indTail").textContent = (100 * tail / M).toFixed(1) + "%";
    return { mean, sd: Math.sqrt(v), tail: tail / M };
  }

  /* =========================================================
     wiring
     ========================================================= */
  function drawAll() {
    drawQuad(); drawGallery(); drawAnscombe(); drawLS(); drawScissors(); drawLab(); drawParab();
    if (window._indepDone) runIndep();
  }
  function init() {
    newGalBase();
    $("galRho").addEventListener("input", drawGallery);
    $("galNew").addEventListener("click", () => { galRng = freshRng(); newGalBase(); drawGallery(); });

    buildHeat();
    $("lsA").addEventListener("input", drawLS);
    $("lsB").addEventListener("input", drawLS);
    $("lsBest").addEventListener("click", () => { $("lsA").value = LS.R.ayx; $("lsB").value = LS.R.byx; drawLS(); });
    $("sseCanvas").addEventListener("click", lsClick);

    $("scRho").addEventListener("input", drawScissors);

    $("labSet").addEventListener("change", onLabSet);
    $("labRho").addEventListener("input", () => { $("labRhoOut").textContent = (+$("labRho").value).toFixed(2); makeSim(); drawLab(); });
    $("labN").addEventListener("change", () => { makeSim(); drawLab(); });
    $("labResim").addEventListener("click", () => { makeSim(); drawLab(); });
    $("labUse").addEventListener("click", useCustom);

    drawJoint();
    $("indRun").addEventListener("click", runIndep);
    $("indN").addEventListener("change", runIndep);

    drawAll();
    runIndep(); window._indepDone = true;

    document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

    // redraw when the site's dark-mode toggle changes classes/attributes
    const mo = new MutationObserver(() => { clearTimeout(window._hw9t); window._hw9t = setTimeout(drawAll, 60); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    mo.observe(document.body, { attributes: true, attributeFilter: ["class", "data-theme"] });

    window.hw9 = { regression, sse, DATA, parseCustom, drawJoint, runIndep, rDensity, lab: LAB };
    document.body.dataset.ready = "1";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();