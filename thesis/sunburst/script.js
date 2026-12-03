/* =========================================================
   Thesis · Statistics Against Stealth (SUNBURST)
   Interactive experiments. Plain JavaScript, no libraries.
   The simulations follow the design of the thesis code
   (data_gen.py, exp1.py, exp2.py, exp3.py) but run in the browser.
   ========================================================= */
(function () {
  "use strict";

  /* ---------------- seeded random numbers ---------------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  const randStr = (rng, alpha, n) => { let s = ""; for (let i = 0; i < n; i++) s += alpha[Math.floor(rng() * alpha.length)]; return s; };
  const expo = (rng, mean) => -mean * Math.log(1 - rng());
  const unif = (rng, a, b) => a + (b - a) * rng();
  let seedCounter = 1000;
  const $ = (id) => document.getElementById(id);

  /* =========================================================
     SUNBURST DGA encoding (published by Prevasio / RedDrip)
     ========================================================= */
  const SUB = "rq3gsalt6u1iyfzop572d49bnx8cvmkewhj";   // substitution table (35 chars)
  const B32 = "ph2eifo3n5utg1j8d94qrvbmk0sal76c";      // custom base32 alphabet
  const SPECIAL = "0-_.";
  const SUFFIXES = [".appsync-api.us-east-1.avsvmcloud.com", ".appsync-api.us-east-2.avsvmcloud.com",
    ".appsync-api.us-west-2.avsvmcloud.com", ".appsync-api.eu-west-1.avsvmcloud.com"];

  function encodeSubstitution(domain, rng) {
    let out = "";
    for (const ch of domain) {
      const k = SPECIAL.indexOf(ch);
      if (k >= 0) {
        // "0" followed by a table character (the exact choice in the malware is randomised)
        const r = rng ? Math.floor(rng() * 8) : 0;
        out += "0" + SUB[(4 * r + k) % SUB.length];
        continue;
      }
      const i = SUB.indexOf(ch);
      out += i >= 0 ? SUB[(i + 4) % SUB.length] : ch;
    }
    return out;
  }
  function encodeBase32(domain) {
    const bytes = new TextEncoder().encode(domain);
    let bits = 0, val = 0, out = "00";
    for (const b of bytes) {
      val = (val << 8) | b; bits += 8;
      while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
      val &= (1 << bits) - 1;
    }
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    return out;
  }
  function encodeDomain(domain, rng) {
    return /[A-Z]/.test(domain) ? { method: "custom base32", enc: encodeBase32(domain) }
                                : { method: "substitution", enc: encodeSubstitution(domain.toLowerCase(), rng) };
  }
  /* split the encoded domain into labels: 15-char header + 1-char part marker + ≤16 payload chars */
  function sunburstLabels(domain, rng, header) {
    const { enc, method } = encodeDomain(domain, rng);
    const h = header || randStr(rng, B32, 15);
    const parts = [];
    for (let i = 0; i < enc.length; i += 16) parts.push(enc.slice(i, i + 16));
    return { method, enc, header: h, labels: parts.map((p, j) => ({ header: h, marker: SUB[(j * 7 + 3) % SUB.length], payload: p })) };
  }

  /* ---------------- encoder widget ---------------- */
  let encRng = mulberry32(77), encHeader = randStr(encRng, B32, 15);
  function drawEncoder() {
    const dom = $("encIn").value.trim() || "corp.acme.local";
    const res = sunburstLabels(dom, mulberry32(5), encHeader);
    const first = res.labels[0];
    const rows = [
      ["Encoding used", res.method],
      ["Encoded domain", res.enc],
      ["Queries needed", res.labels.length + (res.labels.length > 1 ? " (long domains are split, as SUNBURST did)" : "")],
      ["Check", `encode("domain") = ${encodeSubstitution("domain")} ${encodeSubstitution("domain") === "n2huov" ? "✓ matches the published example" : "✗"}`]
    ];
    $("encOut").innerHTML = `<div class="query">${res.labels.map((l, i) =>
      `<span class="q-h">${l.header}</span><span class="q-m">${l.marker}</span><span class="q-p">${l.payload}</span><span class="q-s">${SUFFIXES[i % 4]}</span>`).join("<br>")}</div>` +
      rows.map(r => `<div class="row"><span>${r[0]}</span><span>${r[1]}</span></div>`).join("");
    const e = entropy(first.header + first.marker + first.payload);
    return { res, e };
  }
  function drawAnatomy() {
    $("anatQuery").innerHTML = `<span class="q-h">7cbtailjomqle1p</span><span class="q-m">j</span><span class="q-p">vr2d32i2voe60ce2</span><span class="q-s">.appsync-api.us-east-1.avsvmcloud.com</span>`;
  }

  /* =========================================================
     Experiment 1 data
     ========================================================= */
  const TOKENS = ("mail smtp imap pop webmail login auth sso id account api cdn static img assets media video stream " +
    "teams chat meet portal intranet extranet vpn remote gw gateway proxy dns ns ntp time ldap ad dc files share drive " +
    "docs wiki git repo build ci jenkins jira confluence crm erp hr payroll pay billing shop store cart checkout www web " +
    "app apps mobile m dev test qa staging prod beta demo backup db sql mysql redis cache search status monitor metrics " +
    "logs log telemetry update updates download downloads cloud office print scan news blog forum help support kb docs2 " +
    "secure admin panel dashboard reports analytics data edge lb origin uploads events calendar sync push notify alerts " +
    "partners vendors finance legal sales marketing careers jobs learn training lab labs voice sip fax files2 archive").split(" ");
  const REGIONS = ["eu", "us", "ap", "uk", "de", "it", "eu-west-1", "us-east-1", "ap-south-1", "fra", "ams", "mil"];
  const HEX = "0123456789abcdef", ALNUM = "abcdefghijklmnopqrstuvwxyz0123456789";
  const SYL = ["ac", "me", "gl", "ob", "ex", "tra", "nor", "vi", "sta", "lu", "mi", "ra", "con", "tel", "so", "fi", "ber", "an", "to", "pol", "ver", "is", "ka", "den", "mar", "co", "ion", "dyn"];

  function humanLabel(rng) {
    const r = rng();
    if (r < 0.35) return pick(rng, TOKENS);
    if (r < 0.50) return pick(rng, TOKENS) + "-" + pick(rng, TOKENS);
    if (r < 0.70) { const n = Math.floor(rng() * 40) + 1; return pick(rng, TOKENS) + (rng() < 0.5 && n < 10 ? "0" + n : n); }
    if (r < 0.82) return pick(rng, TOKENS) + pick(rng, TOKENS);
    return pick(rng, TOKENS) + "-" + pick(rng, REGIONS);
  }
  function machineLabel(rng) {
    const r = rng();
    if (r < 0.30) return randStr(rng, HEX, 16);                                  // hash
    if (r < 0.55) return "d" + randStr(rng, ALNUM, 13);                           // CDN distribution id
    if (r < 0.75) return randStr(rng, HEX, 8);                                    // GUID fragment
    if (r < 0.90) return "r" + Math.floor(rng() * 9 + 1) + "---sn-" + randStr(rng, ALNUM, 8);  // video cache
    return randStr(rng, HEX, 12);
  }
  function companyName(rng) { let s = ""; const k = 2 + Math.floor(rng() * 2); for (let i = 0; i < k; i++) s += pick(rng, SYL); return s; }
  function adDomain(rng) {
    const n = companyName(rng), r = rng();
    let d;
    if (r < 0.35) d = "corp." + n + ".local";
    else if (r < 0.55) d = n + ".local";
    else if (r < 0.70) d = "ad." + n + ".com";
    else if (r < 0.85) d = n + ".internal";
    else d = n + "-dc." + n + ".org";
    if (rng() < 0.2) d = d.split(".").map(p => p[0].toUpperCase() + p.slice(1)).join(".");  // capitals → base32
    return d;
  }
  function makeLabels(mixShare, seed) {
    const rng = mulberry32(seed);
    const benign = [], sb = [];
    for (let i = 0; i < 20000; i++) {
      const machine = rng() < mixShare;
      benign.push({ s: machine ? machineLabel(rng) : humanLabel(rng), g: machine ? "mb" : "h" });
    }
    while (sb.length < 5000) {
      const res = sunburstLabels(adDomain(rng), rng);
      for (const l of res.labels) if (sb.length < 5000) sb.push({ s: l.header + l.marker + l.payload, g: "sb" });
    }
    return { benign, sb };
  }

  /* ---------------- scores ---------------- */
  function entropy(s) {
    const c = {}; for (const ch of s) c[ch] = (c[ch] || 0) + 1;
    let h = 0; const n = s.length;
    for (const k in c) { const p = c[k] / n; h -= p * Math.log2(p); }
    return h;
  }
  const CHI_ALPHA = "abcdefghijklmnopqrstuvwxyz0123456789-";
  function trainChar(labels) {
    const cnt = new Float64Array(CHI_ALPHA.length).fill(0.5);
    let tot = 0.5 * CHI_ALPHA.length;
    for (const l of labels) for (const ch of l.s) { const i = CHI_ALPHA.indexOf(ch); if (i >= 0) { cnt[i]++; tot++; } }
    return Array.from(cnt, (c) => c / tot);
  }
  function chiSquare(s, q) {
    const O = new Float64Array(CHI_ALPHA.length);
    let n = 0;
    for (const ch of s.toLowerCase()) { const i = CHI_ALPHA.indexOf(ch); if (i >= 0) { O[i]++; n++; } }
    if (!n) return 0;
    let x = 0;
    for (let i = 0; i < q.length; i++) { const E = n * q[i]; x += (O[i] - E) * (O[i] - E) / E; }
    return x;
  }

  /* ---------------- ROC helpers ---------------- */
  function auc(pos, neg) {
    const all = pos.map(v => [v, 1]).concat(neg.map(v => [v, 0])).sort((a, b) => a[0] - b[0]);
    let rankSum = 0, i = 0;
    while (i < all.length) {
      let j = i; while (j < all.length && all[j][0] === all[i][0]) j++;
      const avg = (i + j + 1) / 2;
      for (let k = i; k < j; k++) if (all[k][1]) rankSum += avg;
      i = j;
    }
    return (rankSum - pos.length * (pos.length + 1) / 2) / (pos.length * neg.length);
  }
  function thresholdAt(negSortedDesc, fpr) {
    const k = Math.max(0, Math.floor(fpr * negSortedDesc.length));
    return negSortedDesc[Math.min(k, negSortedDesc.length - 1)];   // alarm if score > threshold
  }
  function rate(arr, thr) { let c = 0; for (const v of arr) if (v > thr) c++; return c / arr.length; }
  function rocCurve(pos, neg) {
    const negD = neg.slice().sort((a, b) => b - a), pts = [];
    for (let e = -4; e <= 0.0001; e += 0.05) {
      const f = Math.pow(10, e), thr = thresholdAt(negD, f);
      pts.push([Math.max(rate(neg, thr), 1e-4), rate(pos, thr)]);
    }
    return pts;
  }

  const E1 = { cache: {} };
  function prepareE1(mix) {
    if (E1.cache[mix]) return E1.cache[mix];
    const { benign, sb } = makeLabels(mix, 2024);
    const half = (a) => [a.filter((_, i) => i % 2 === 0), a.filter((_, i) => i % 2 === 1)];
    const [bTrain, bTest] = half(benign), [, sTest] = half(sb);
    const q = trainChar(bTrain);
    const score = (l) => ({ g: l.g, s: l.s, ent: entropy(l.s), chi: chiSquare(l.s, q) });
    const B = bTest.map(score), S = sTest.map(score);
    const res = { q, B, S, sorted: {}, roc: {}, auc: {} };
    for (const k of ["ent", "chi"]) {
      const neg = B.map(x => x[k]), pos = S.map(x => x[k]);
      res.sorted[k] = neg.slice().sort((a, b) => b - a);
      res.roc[k] = rocCurve(pos, neg);
      res.auc[k] = auc(pos, neg);
    }
    E1.cache[mix] = res;
    return res;
  }
  function e1State() {
    const mix = +$("e1Mix").value, k = $("e1Score").value, fpr = Math.pow(10, +$("e1Fpr").value);
    const D = prepareE1(mix);
    const thr = thresholdAt(D.sorted[k], fpr);
    const tpr = rate(D.S.map(x => x[k]), thr);
    const mb = D.B.filter(x => x.g === "mb"), hb = D.B.filter(x => x.g === "h");
    return { mix, k, fpr, D, thr, tpr, mbRate: mb.length ? rate(mb.map(x => x[k]), thr) : NaN, hbRate: rate(hb.map(x => x[k]), thr) };
  }

  /* =========================================================
     Canvas plot helper (linear or log axes)
     ========================================================= */
  function colors() {
    const cs = getComputedStyle(document.body);
    const v = (n, fb) => (cs.getPropertyValue(n) || "").trim() || fb;
    return { ink: v("--ink", "#1f1a33"), muted: v("--muted", "#6b6785"), line: v("--line", "#e7e2f3"),
      surface: v("--surface", "#ffffff"), accent: v("--accent", "#7c3aed"),
      h: "#2563eb", mb: "#0d9488", bg: "#64748b", per: "#059669", sb: "#dc2626", ent: "#7c3aed", chi: "#ea580c" };
  }
  function setupCanvas(canvas, keep) {
    if (!canvas._w) { canvas._w = canvas.width; canvas._h = canvas.height; }
    if (keep) return { ctx: canvas.getContext("2d"), w: canvas._w, h: canvas._h };
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = canvas._w * dpr; canvas.height = canvas._h * dpr;
    const ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: canvas._w, h: canvas._h };
  }
  function niceStep(range, count) {
    const raw = range / Math.max(1, count), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  }
  function fmtTick(v) {
    if (v === 0) return "0";
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6) + "M";
    if (a >= 1e3) return (v / 1e3) + "k";
    return +v.toPrecision(6) + "";
  }
  function Plot(canvas, o) {
    const { ctx, w, h } = setupCanvas(canvas, o.noClear);
    const C = colors();
    const pad = Object.assign({ l: 50, r: 14, t: 14, b: 40 }, o.pad || {});
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const tx = (v) => o.xlog ? Math.log10(Math.max(v, 1e-12)) : v;
    const ty = (v) => o.ylog ? Math.log10(Math.max(v, 1e-12)) : v;
    const x0 = tx(o.xmin), x1 = tx(o.xmax), y0 = ty(o.ymin), y1 = ty(o.ymax);
    const X = (v) => pad.l + (tx(v) - x0) / (x1 - x0) * pw;
    const Y = (v) => pad.t + (1 - (ty(v) - y0) / (y1 - y0)) * ph;
    if (!o.noClear) ctx.clearRect(0, 0, w, h);
    const P = { ctx, w, h, X, Y, C, pad, pw, ph, o };
    function ticks(min, max, log, pixels, per) {
      if (log) { const out = []; for (let e = Math.ceil(Math.log10(min) - 1e-9); e <= Math.log10(max) + 1e-9; e++) out.push(Math.pow(10, e)); return out; }
      const st = niceStep(max - min, Math.max(3, Math.round(pixels / per))), out = [];
      for (let t = Math.ceil(min / st - 1e-9) * st; t <= max + 1e-9; t += st) out.push(+t.toFixed(10));
      return out;
    }
    P.axes = function (xl, yl, opt = {}) {
      ctx.save(); ctx.font = "11px Inter, system-ui, sans-serif"; ctx.strokeStyle = C.line; ctx.fillStyle = C.muted; ctx.lineWidth = 1;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      if (!opt.noX) for (const t of ticks(o.xmin, o.xmax, o.xlog, pw, 80)) {
        const px = X(t); ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
        ctx.fillText(opt.xfmt ? opt.xfmt(t) : fmtTick(t), px, pad.t + ph + 5);
      }
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      if (!opt.noY) for (const t of ticks(o.ymin, o.ymax, o.ylog, ph, 50)) {
        const py = Y(t); ctx.beginPath(); ctx.moveTo(pad.l, py); ctx.lineTo(pad.l + pw, py); ctx.stroke();
        ctx.fillText(opt.yfmt ? opt.yfmt(t) : fmtTick(t), pad.l - 6, py);
      }
      ctx.strokeStyle = C.muted; ctx.strokeRect(pad.l, pad.t, pw, ph);
      ctx.fillStyle = C.ink; ctx.font = "12px Inter, system-ui, sans-serif";
      if (xl) { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(xl, pad.l + pw / 2, h - 2); }
      if (yl) { ctx.save(); ctx.translate(12, pad.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(yl, 0, 0); ctx.restore(); }
      ctx.restore();
    };
    P.clip = function (fn) { ctx.save(); ctx.beginPath(); ctx.rect(pad.l, pad.t, pw, ph); ctx.clip(); fn(); ctx.restore(); };
    P.label = function (text, px, py, color, align = "left", font) {
      ctx.font = font || "600 12px Inter, system-ui, sans-serif"; ctx.fillStyle = color || C.ink;
      ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(text, px, py);
    };
    return P;
  }
  function pct(v, d = 1) { return Number.isFinite(v) ? (v * 100).toFixed(d) + "%" : "–"; }
  function fmtN(v) {
    if (!Number.isFinite(v)) return "–";
    if (v >= 100) return Math.round(v).toLocaleString("en-US");
    if (v >= 1) return v.toFixed(1);
    if (v >= 0.001) return v.toPrecision(2);
    return v.toExponential(1);
  }

  /* ---------------- Experiment 1 drawing ---------------- */
  function drawE1() {
    const st = e1State(), { D, k } = st;
    $("e1FprOut").textContent = pct(st.fpr, st.fpr < 0.01 ? 2 : 1);
    // histogram
    const groups = [["h", D.B.filter(x => x.g === "h")], ["mb", D.B.filter(x => x.g === "mb")], ["sb", D.S]];
    const lo = 0, hi = k === "ent" ? 5 : Math.min(400, Math.max(160, Math.ceil(st.thr * 1.15 / 20) * 20));
    const bins = 50, bw = (hi - lo) / bins;
    const dens = groups.map(([g, arr]) => {
      const c = new Array(bins).fill(0);
      for (const x of arr) { const b = Math.min(bins - 1, Math.max(0, Math.floor((x[k] - lo) / bw))); c[b]++; }
      return [g, arr.length ? c.map(v => v / arr.length) : c];
    });
    const ymax = Math.max(...dens.flatMap(d => d[1])) * 1.12 || 1;
    const P = Plot($("e1Hist"), { xmin: lo, xmax: hi, ymin: 0, ymax });
    P.axes(k === "ent" ? "Shannon entropy of the label (bits per character)" : "chi-square distance from benign character frequencies", "share of group", { yfmt: (t) => Math.round(t * 100) + "%" });
    const { ctx, X, Y, C } = P;
    P.clip(() => {
      for (const [g, d] of dens) {
        ctx.fillStyle = C[g]; ctx.globalAlpha = 0.28; ctx.strokeStyle = C[g];
        ctx.beginPath(); ctx.moveTo(X(lo), Y(0));
        for (let b = 0; b < bins; b++) { ctx.lineTo(X(lo + b * bw), Y(d[b])); ctx.lineTo(X(lo + (b + 1) * bw), Y(d[b])); }
        ctx.lineTo(X(hi), Y(0)); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.fillStyle = "rgba(220,38,38,0.06)"; ctx.fillRect(X(st.thr), P.pad.t, X(hi) - X(st.thr), P.ph);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(X(st.thr), P.pad.t); ctx.lineTo(X(st.thr), P.pad.t + P.ph); ctx.stroke(); ctx.setLineDash([]);
    });
    P.label("alarm →", Math.min(X(st.thr) + 6, P.pad.l + P.pw - 60), P.pad.t + 12, C.sb);
    if (k === "ent") {
      [[4, "hex max (4 bits)"], [5, "base32 max (5 bits)"]].forEach(([v, t]) => {
        ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(X(v), P.pad.t + 22); ctx.lineTo(X(v), P.pad.t + P.ph); ctx.stroke(); ctx.setLineDash([]);
        P.label(t, X(v) - 4, P.pad.t + 30, C.muted, "right", "11px Inter, system-ui, sans-serif");
      });
    }
    // ROC
    const R = Plot($("e1Roc"), { xmin: 1e-4, xmax: 1, ymin: 0, ymax: 1, xlog: true, pad: { l: 44 } });
    R.axes("false-positive rate", "true-positive rate", { xfmt: (t) => t >= 0.01 ? Math.round(t * 100) + "%" : (t * 100) + "%", yfmt: (t) => Math.round(t * 100) + "%" });
    R.clip(() => {
      for (const s of ["chi", "ent"]) {
        R.ctx.strokeStyle = R.C[s]; R.ctx.lineWidth = s === k ? 3 : 1.6; R.ctx.globalAlpha = s === k ? 1 : 0.55;
        R.ctx.beginPath(); D.roc[s].forEach(([f, t], i) => i ? R.ctx.lineTo(R.X(f), R.Y(t)) : R.ctx.moveTo(R.X(f), R.Y(t))); R.ctx.stroke();
        R.ctx.globalAlpha = 1;
      }
      R.ctx.strokeStyle = R.C.muted; R.ctx.setLineDash([3, 3]); R.ctx.beginPath();
      for (let e = -4; e <= 0; e += 0.1) { const f = Math.pow(10, e); e === -4 ? R.ctx.moveTo(R.X(f), R.Y(f)) : R.ctx.lineTo(R.X(f), R.Y(f)); }
      R.ctx.stroke(); R.ctx.setLineDash([]);
    });
    R.ctx.fillStyle = R.C[k]; R.ctx.strokeStyle = "#fff"; R.ctx.lineWidth = 2;
    R.ctx.beginPath(); R.ctx.arc(R.X(st.fpr), R.Y(st.tpr), 6, 0, 2 * Math.PI); R.ctx.fill(); R.ctx.stroke();
    R.label("random guess", R.X(0.3), R.Y(0.3) + 14, R.C.muted, "right", "11px Inter, system-ui, sans-serif");

    $("e1Auc").textContent = D.auc[k].toFixed(3);
    $("e1Tpr").textContent = pct(st.tpr);
    $("e1Thr").textContent = (k === "ent" ? st.thr.toFixed(3) + " bits" : st.thr.toFixed(1));
    $("e1Mb").textContent = st.mix ? pct(st.mbRate) : "none in data";
    $("e1Hb").textContent = pct(st.hbRate, 2);
    drawTry();
    return st;
  }
  function drawTry() {
    const s = ($("e1Try").value || "").trim().toLowerCase();
    if (!s) { $("e1TryOut").innerHTML = ""; return; }
    const mix = +$("e1Mix").value, D = prepareE1(mix), fpr = Math.pow(10, +$("e1Fpr").value);
    const e = entropy(s), c = chiSquare(s, D.q);
    const te = thresholdAt(D.sorted.ent, fpr), tc = thresholdAt(D.sorted.chi, fpr);
    const box = (name, v, thr, unit) => `<div class="${v > thr ? "flag" : "pass"}">${name}<strong>${v.toFixed(unit ? 3 : 1)}${unit || ""}</strong>${v > thr ? "ALARM" : "no alarm"} (threshold ${thr.toFixed(unit ? 3 : 1)})</div>`;
    $("e1TryOut").innerHTML = `<div>Length<strong>${s.length}</strong>${new Set(s).size} distinct characters</div>` +
      box("Entropy", e, te, " bits") + box("Chi-square", c, tc, "");
  }

  /* =========================================================
     Experiment 2: inter-arrival times
     ========================================================= */
  const WEEK = 7 * 1440;
  function simHuman(rng) {
    const t = [];
    for (let d = 0; d < 5; d++) {
      let s = d * 1440 + 480 + expo(rng, 40);
      while (s < d * 1440 + 1080) {
        let k = 2; while (rng() < 0.5) k++;
        let u = s;
        for (let i = 0; i < k; i++) { t.push(u); u += expo(rng, 2); }   // lookups a few minutes apart
        s = Math.max(s, u) + expo(rng, 40);                              // 1.5 sessions per hour
      }
    }
    return t;
  }
  function simPoisson(rng, mean) { const t = []; let u = expo(rng, mean); while (u < WEEK) { t.push(u); u += expo(rng, mean); } return t; }
  function simPeriodic(rng) {
    const P = pick(rng, [5, 15, 30, 60, 240]), t = [];
    let u = rng() * P; while (u < WEEK) { t.push(u); u += P * (1 + unif(rng, -0.03, 0.03)); }
    return t;
  }
  function simSunburst(rng, err) {
    const t = []; let u = rng() * 60;
    while (u < WEEK) {
      t.push(u);
      const r = rng();
      u += r < err ? unif(rng, 420, 540) : r < err + 0.10 ? unif(rng, 1, 3) : unif(rng, 30, 120);
    }
    return t;
  }
  function quantile(sorted, p) {
    const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  }
  function gapStats(times) {
    const g = []; for (let i = 1; i < times.length; i++) g.push(times[i] - times[i - 1]);
    if (g.length < 4) return null;
    const n = g.length, m = g.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(g.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - 1));
    const s = g.slice().sort((a, b) => a - b), q1 = quantile(s, 0.25), q3 = quantile(s, 0.75);
    return { cv: sd / m, qcd: (q3 - q1) / (q3 + q1), n };
  }
  const E2 = { seed: 31, pairs: null, sbSeed: 99 };
  function simE2Benign() {
    const rng = mulberry32(E2.seed), pairs = [];
    for (let i = 0; i < 1000; i++) pairs.push({ g: "h", ...gapStats(simHuman(rng)) });
    for (let i = 0; i < 400; i++) pairs.push({ g: "bg", ...gapStats(simPoisson(rng, 20)) });
    for (let i = 0; i < 600; i++) pairs.push({ g: "per", ...gapStats(simPeriodic(rng)) });
    E2.benign = pairs.filter(p => Number.isFinite(p.cv));
    // examples for the strip
    const r2 = mulberry32(E2.seed + 1);
    E2.examples = { h: simHuman(r2), bg: simPoisson(r2, 20), per: (function () { const t = []; let u = 3; while (u < WEEK) { t.push(u); u += 60 * (1 + unif(r2, -0.03, 0.03)); } return t; })() };
  }
  function simE2Sb(err) {
    const rng = mulberry32(E2.sbSeed), out = [];
    for (let i = 0; i < 200; i++) out.push({ g: "sb", ...gapStats(simSunburst(rng, err)) });
    E2.sb = out;
    E2.examples.sb = simSunburst(mulberry32(E2.sbSeed + 7), err);
  }
  function median(a) { const s = a.slice().sort((x, y) => x - y); return quantile(s, 0.5); }
  function drawE2() {
    const err = +$("e2Err").value;
    $("e2ErrOut").textContent = (err * 100).toFixed(1) + "%";
    simE2Sb(err);
    const all = E2.benign.concat(E2.sb);
    // scatter
    const P = Plot($("e2Scatter"), { xmin: 0, xmax: 3, ymin: 0, ymax: 1, pad: { l: 46 } });
    const { ctx, X, Y, C } = P;
    P.clip(() => {
      ctx.fillStyle = "rgba(220,38,38,0.09)"; ctx.fillRect(P.pad.l, Y(0.5), P.pw, Y(0.15) - Y(0.5));
      ctx.strokeStyle = "rgba(220,38,38,0.6)"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1;
      [0.15, 0.5].forEach(v => { ctx.beginPath(); ctx.moveTo(P.pad.l, Y(v)); ctx.lineTo(P.pad.l + P.pw, Y(v)); ctx.stroke(); });
      ctx.strokeStyle = C.muted;
      ctx.beginPath(); ctx.moveTo(X(0.6), P.pad.t); ctx.lineTo(X(0.6), P.pad.t + P.ph); ctx.stroke(); ctx.setLineDash([]);
    });
    P.axes("coefficient of variation (CV)", "quartile coefficient of dispersion (QCD)");
    P.clip(() => {
      for (const g of ["h", "bg", "per", "sb"]) {
        ctx.fillStyle = C[g]; ctx.globalAlpha = g === "sb" ? 0.85 : 0.45;
        for (const p of all) if (p.g === g) { ctx.beginPath(); ctx.arc(X(Math.min(p.cv, 2.97)), Y(p.qcd), g === "sb" ? 3.2 : 2.4, 0, 2 * Math.PI); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      // reference points
      [[1, Math.log(3) / Math.log(16 / 3), "Poisson"], [0.35, 0.30, "uniform 30–120"]].forEach(([cx, cy, t]) => {
        ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(X(cx) - 6, Y(cy)); ctx.lineTo(X(cx) + 6, Y(cy)); ctx.moveTo(X(cx), Y(cy) - 6); ctx.lineTo(X(cx), Y(cy) + 6); ctx.stroke();
        P.label(t, X(cx) + 8, Y(cy) - 9, C.ink, "left", "600 11px Inter, system-ui, sans-serif");
      });
    });
    P.label("CV < 0.6", X(0.6) + 4, P.pad.t + P.ph - 10, C.muted, "left", "11px Inter, system-ui, sans-serif");
    P.label("beacon band", P.pad.l + P.pw - 6, Y(0.5) + 10, C.sb, "right");
    P.label("CV > 3 drawn at the edge", P.pad.l + P.pw - 6, P.pad.t + 10, C.muted, "right", "11px Inter, system-ui, sans-serif");

    // table
    const names = { h: "Human-driven", bg: "Poisson background", per: "Periodic software", sb: "SUNBURST" };
    let rows = "";
    const out = {};
    for (const g of ["h", "bg", "per", "sb"]) {
      const ps = all.filter(p => p.g === g);
      const cvR = ps.filter(p => p.cv < 0.6).length / ps.length;
      const qR = ps.filter(p => p.qcd > 0.15 && p.qcd < 0.5).length / ps.length;
      out[g] = { cvR, qR, n: ps.length };
      const cls = (v, good) => g === "sb" ? (v > 0.9 ? "good" : "bad") : (v > 0.02 ? "bad" : "good");
      rows += `<tr><td>${names[g]}</td><td>${ps.length}</td><td class="${cls(cvR)}">${pct(cvR, 0)}</td><td class="${cls(qR)}">${pct(qR, 0)}</td></tr>`;
    }
    $("e2Table").innerHTML = `<table class="data"><tr><th>Pairs</th><th>n</th><th>CV &lt; 0.6</th><th>QCD band</th></tr>${rows}</table>`;
    const mcv = median(E2.sb.map(p => p.cv)), mq = median(E2.sb.map(p => p.qcd));
    $("e2Cv").textContent = mcv.toFixed(2); $("e2Qcd").textContent = mq.toFixed(2);
    drawStrip();
    return { out, mcv, mq };
  }
  function drawStrip() {
    const c = $("e2Strip");
    const P = Plot(c, { xmin: 0, xmax: 48, ymin: 0, ymax: 4, pad: { l: 150, b: 34, t: 8 } });
    P.axes("hours (Monday 00:00 → Wednesday 00:00)", null, { noY: true });
    const { ctx, X, Y, C } = P;
    const rows = [["sb", "SUNBURST"], ["per", "Periodic (60 min ±3%)"], ["bg", "Poisson background"], ["h", "Human-driven"]];
    rows.forEach(([g, name], i) => {
      const yc = Y(i + 0.5);
      P.label(name, P.pad.l - 10, yc, C[g], "right");
      P.clip(() => {
        ctx.strokeStyle = C[g]; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.85;
        for (const t of E2.examples[g]) { const hr = t / 60; if (hr > 48) break; ctx.beginPath(); ctx.moveTo(X(hr), yc - 14); ctx.lineTo(X(hr), yc + 14); ctx.stroke(); }
        ctx.globalAlpha = 1;
      });
    });
    P.clip(() => {
      ctx.fillStyle = "rgba(100,116,139,0.06)";
      [[0, 8], [18, 32], [42, 48]].forEach(([a, b]) => ctx.fillRect(X(a), P.pad.t, X(b) - X(a), P.ph));
    });
  }

  /* =========================================================
     Experiment 3: base rates
     ========================================================= */
  function drawE3() {
    const tpr = +$("e3Tpr").value, fpr = Math.pow(10, +$("e3Fpr").value), N = Math.pow(10, +$("e3N").value), K = +$("e3K").value;
    $("e3TprOut").textContent = pct(tpr); $("e3FprOut").textContent = fpr < 0.001 ? (fpr * 100).toPrecision(2) + "%" : pct(fpr, fpr < 0.01 ? 2 : 1);
    $("e3NOut").textContent = N >= 1e6 ? (N / 1e6).toFixed(1) + "M" : Math.round(N / 1e3) + "k";
    $("e3KOut").textContent = K;
    const pi = K / N, TP = K * tpr, FP = (N - K) * fpr, prec = TP / (TP + FP);
    $("e3Formula").textContent =
`π = ${K} / ${Math.round(N).toLocaleString("en-US")} = ${pi.toExponential(2)}

P(M | alarm) = TPR·π / (TPR·π + FPR·(1 − π))
             = ${tpr.toFixed(3)}·${pi.toExponential(2)} / (${tpr.toFixed(3)}·${pi.toExponential(2)} + ${fpr.toPrecision(3)}·${(1 - pi).toFixed(6)})
             = ${prec < 0.001 ? prec.toExponential(2) : prec.toFixed(4)}

true alarms/day  = ${TP.toFixed(1)}
false alarms/day = ${fmtN(FP)}`;
    $("e3Prec").textContent = prec < 0.0001 ? (prec * 100).toFixed(4) + "%" : prec < 0.01 ? (prec * 100).toFixed(3) + "%" : pct(prec);
    $("e3OneIn").textContent = prec < 0.5 ? `only 1 alarm in ${Math.round(1 / prec).toLocaleString("en-US")} is real` : "most alarms are real";
    // bars
    const P = Plot($("e3Bars"), { xmin: 0, xmax: 2, ymin: 0.1, ymax: 1e7, ylog: true, pad: { l: 54, b: 30 } });
    P.axes(null, "alarms per day (log scale)", { noX: true });
    const { ctx, X, Y, C } = P;
    [[TP, C.ent, "real alarms"], [FP, C.sb, "false alarms"]].forEach(([v, col, t], i) => {
      const x0 = X(i + 0.22), x1 = X(i + 0.78), y = Y(Math.max(v, 0.1));
      ctx.fillStyle = col; ctx.globalAlpha = 0.8; ctx.fillRect(x0, y, x1 - x0, Y(0.1) - y); ctx.globalAlpha = 1;
      P.label(fmtN(v), (x0 + x1) / 2, Math.max(y - 10, P.pad.t + 8), col, "center");
      P.label(t, (x0 + x1) / 2, P.h - 14, C.ink, "center");
    });
    return { pi, TP, FP, prec };
  }
  const STAGES = [
    { name: "1 · Name (per lookup)", fa: 103000, real: 17, unit: "lookups" },
    { name: "2 · + Repetition", fa: 1430, real: 1, unit: "pairs", naive: 0.1 },
    { name: "3 · + Rarity", fa: 1.85, real: 1, unit: "pairs" },
    { name: "4 · + Timing (bound)", fa: 0.003, real: 1, unit: "pairs" }
  ];
  function drawFunnel() {
    const naive = $("e3Indep").checked;
    const P = Plot($("e3Funnel"), { xmin: 1e-3, xmax: 1e7, ymin: 0, ymax: 4, xlog: true, pad: { l: 170, r: 140, t: 12, b: 40 } });
    P.axes("alarms per day (log scale)", null, { noY: true, xfmt: (t) => t < 1 ? String(t) : fmtTick(t) });
    const { ctx, X, Y, C } = P;
    const rowH = P.ph / 4;
    STAGES.forEach((s, i) => {
      const yTop = P.pad.t + i * rowH;
      P.label(s.name, P.pad.l - 10, yTop + rowH / 2, C.ink, "right");
      const bh = rowH * 0.28;
      // false alarms
      ctx.fillStyle = C.sb; ctx.globalAlpha = 0.8;
      ctx.fillRect(X(1e-3), yTop + rowH * 0.18, X(s.fa) - X(1e-3), bh);
      // real
      ctx.fillStyle = C.ent;
      ctx.fillRect(X(1e-3), yTop + rowH * 0.54, X(s.real) - X(1e-3), bh);
      ctx.globalAlpha = 1;
      P.label(`${i === 3 ? "≤ " : ""}${fmtN(s.fa)} false`, X(s.fa) + 6, yTop + rowH * 0.18 + bh / 2, C.sb, "left", "600 11.5px Inter, system-ui, sans-serif");
      P.label(`${s.real} real ${s.real === 1 ? s.unit.slice(0, -1) : s.unit}`, X(s.real) + 6, yTop + rowH * 0.54 + bh / 2, C.ent, "left", "600 11.5px Inter, system-ui, sans-serif");
      const prec = s.real / (s.real + s.fa);
      P.label(`precision ${prec < 0.01 ? (prec * 100).toFixed(3) : (prec * 100).toFixed(1)}%`, P.w - 8, yTop + rowH / 2, C.ink, "right", "600 12px JetBrains Mono, monospace");
      if (naive && s.naive) {
        ctx.strokeStyle = C.ink; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
        ctx.strokeRect(X(1e-3), yTop + rowH * 0.18, X(s.naive) - X(1e-3), bh); ctx.setLineDash([]);
        P.label(`· naive: ${s.naive} (dashed)`, X(s.fa) + 78, yTop + rowH * 0.18 + bh / 2, C.ink, "left", "italic 11px Inter, system-ui, sans-serif");
      }
      if (i) { ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(P.pad.l, yTop); ctx.lineTo(P.pad.l + P.pw, yTop); ctx.stroke(); }
    });
  }
  function binomPMF(n, p) {
    const out = new Array(n + 1);
    let lc = 0;
    for (let k = 0; k <= n; k++) {
      if (k > 0) lc += Math.log(n - k + 1) - Math.log(k);
      out[k] = p <= 0 ? (k === 0 ? 1 : 0) : Math.exp(lc + k * Math.log(p) + (n - k) * Math.log1p(-p));
    }
    return out;
  }
  function drawTrap() {
    const n = +$("trN").value, f = +$("trF").value, pbar = 0.01, phi = 0.8;
    $("trNOut").textContent = n; $("trFOut").textContent = (f * 100).toFixed(2) + "%";
    const plo = Math.max(0, (pbar - phi * f) / (1 - f));
    const bin = binomPMF(n, pbar), hi = binomPMF(n, phi), lo = binomPMF(n, plo);
    const mix = bin.map((_, k) => f * hi[k] + (1 - f) * lo[k]);
    const tail = (a) => a.slice(5).reduce((s, v) => s + v, 0);
    const tb = tail(bin), tm = tail(mix);
    $("trBin").textContent = tb.toExponential(2); $("trMix").textContent = tm.toExponential(2);
    $("trRatio").textContent = tb > 0 ? "× " + fmtN(tm / tb) : "–";
    const kmax = Math.min(n, 20);
    const P = Plot($("e3Trap"), { xmin: -0.5, xmax: kmax + 0.5, ymin: 1e-12, ymax: 1, ylog: true, pad: { l: 52, b: 36 } });
    P.axes("number of flagged lookups in one pair, k", "P(k)", { yfmt: (t) => "1e" + Math.round(Math.log10(t)) });
    const { ctx, X, Y, C } = P;
    P.clip(() => {
      ctx.fillStyle = "rgba(220,38,38,0.08)"; ctx.fillRect(X(4.5), P.pad.t, X(kmax + 0.5) - X(4.5), P.ph);
      for (let k = 0; k <= kmax; k++) {
        ctx.fillStyle = C.ent; ctx.fillRect(X(k) - 6, Y(Math.max(bin[k], 1e-12)), 5, Y(1e-12) - Y(Math.max(bin[k], 1e-12)));
        ctx.fillStyle = C.sb; ctx.fillRect(X(k) + 1, Y(Math.max(mix[k], 1e-12)), 5, Y(1e-12) - Y(Math.max(mix[k], 1e-12)));
      }
    });
    P.label("alarm zone: k ≥ 5", X(4.5) + 6, P.pad.t + 12, C.sb);
    P.label("■ binomial", P.pad.l + P.pw - 90, P.pad.t + 30, C.ent);
    P.label("■ mixture", P.pad.l + P.pw - 90, P.pad.t + 46, C.sb);
    return { tb, tm };
  }

  /* =========================================================
     wiring
     ========================================================= */
  function drawAll() { drawE1(); drawE2(); drawE3(); drawFunnel(); drawTrap(); }
  function init() {
    drawAnatomy(); drawEncoder();
    $("encIn").addEventListener("input", drawEncoder);
    $("encNew").addEventListener("click", () => { encHeader = randStr(mulberry32(++seedCounter * 7919), B32, 15); drawEncoder(); });

    ["e1Score", "e1Mix"].forEach(id => $(id).addEventListener("change", drawE1));
    $("e1Fpr").addEventListener("input", drawE1);
    $("e1Try").addEventListener("input", drawTry);
    document.querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => { $("e1Try").value = b.dataset.l; drawTry(); }));

    simE2Benign();
    $("e2Err").addEventListener("input", drawE2);
    $("e2New").addEventListener("click", () => { E2.seed += 101; E2.sbSeed += 13; simE2Benign(); drawE2(); });

    ["e3Tpr", "e3Fpr", "e3N", "e3K"].forEach(id => $(id).addEventListener("input", drawE3));
    $("e3Indep").addEventListener("change", drawFunnel);
    ["trN", "trF"].forEach(id => $(id).addEventListener("input", drawTrap));

    drawAll();
    document.querySelectorAll("[data-year]").forEach(el => { el.textContent = new Date().getFullYear(); });
    const mo = new MutationObserver(() => { clearTimeout(window._tht); window._tht = setTimeout(drawAll, 60); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    mo.observe(document.body, { attributes: true, attributeFilter: ["class", "data-theme"] });

    window.thesis = { encodeSubstitution, encodeBase32, entropy, prepareE1, e1State, drawE1, drawE2, drawE3, drawTrap, gapStats, simSunburst, mulberry32 };
    document.body.dataset.ready = "1";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();