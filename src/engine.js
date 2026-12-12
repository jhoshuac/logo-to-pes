/* Stitch engine: flat logo image -> embroidery stitches -> Brother PES file.
   Pure JavaScript, no DOM: runs in a Web Worker, on the page, or in Node. */
(function (root) {
'use strict';

const STITCH = 0, JUMP = 1, TRIM = 2, END = 4, COLOR_CHANGE = 5;
const INF = 1e20;

/* ------------------------------------------------------------ distance transform */
function dt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dq = q - v[k];
    d[q] = dq * dq + f[v[k]];
  }
}

/* squared distance from every pixel to the nearest feature pixel (feat[i] = 1).
   padFeature: treat the area outside the image as feature. */
function sqDist(feat, W, H, padFeature) {
  const W2 = W + 2, H2 = H + 2;
  const g = new Float64Array(W2 * H2);
  const pv = padFeature ? 0 : INF;
  g.fill(pv);
  for (let y = 0; y < H; y++) {
    const ro = (y + 1) * W2 + 1, ri = y * W;
    for (let x = 0; x < W; x++) g[ro + x] = feat[ri + x] ? 0 : INF;
  }
  const n = Math.max(W2, H2);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < W2; x++) {
    for (let y = 0; y < H2; y++) f[y] = g[y * W2 + x];
    dt1d(f, H2, d, v, z);
    for (let y = 0; y < H2; y++) g[y * W2 + x] = d[y];
  }
  for (let y = 0; y < H2; y++) {
    const o = y * W2;
    for (let x = 0; x < W2; x++) f[x] = g[o + x];
    dt1d(f, W2, d, v, z);
    for (let x = 0; x < W2; x++) g[o + x] = d[x];
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const ro = (y + 1) * W2 + 1, ri = y * W;
    for (let x = 0; x < W; x++) out[ri + x] = g[ro + x];
  }
  return out;
}
/* Most masks cover a small part of the picture (one colour of several), so the distance
   work is done only on the box around the mask; the result is the same. */
function maskBox(M, W, H, pad) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let any = false;
    for (let x = 0; x < W; x++) if (M[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; any = true; }
    if (any) { if (y < y0) y0 = y; y1 = y; }
  }
  if (x1 < 0) return null;
  return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(W - 1, x1 + pad), Math.min(H - 1, y1 + pad)];
}
function distIn(M, W, H) {           // distance (px) to nearest pixel outside M
  const out = new Float32Array(W * H);
  const bx = maskBox(M, W, H, 1);
  if (!bx) return out;
  const [x0, y0, x1, y1] = bx, w = x1 - x0 + 1, h = y1 - y0 + 1;
  const inv = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const o = (y + y0) * W + x0; for (let x = 0; x < w; x++) inv[y * w + x] = M[o + x] ? 0 : 1; }
  const d = sqDist(inv, w, h, true);
  for (let y = 0; y < h; y++) { const o = (y + y0) * W + x0; for (let x = 0; x < w; x++) out[o + x] = Math.sqrt(d[y * w + x]); }
  return out;
}
function distTo(M, W, H, maxR) {     // distance (px) to nearest pixel of M (exact up to maxR when given)
  if (maxR === undefined) {
    const d = sqDist(M, W, H, false);
    for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
    return d;
  }
  const out = new Float32Array(W * H).fill(1e9);
  const bx = maskBox(M, W, H, Math.ceil(maxR) + 1);
  if (!bx) return out;
  const [x0, y0, x1, y1] = bx, w = x1 - x0 + 1, h = y1 - y0 + 1;
  const sub = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const o = (y + y0) * W + x0; for (let x = 0; x < w; x++) sub[y * w + x] = M[o + x]; }
  const d = sqDist(sub, w, h, false);
  for (let y = 0; y < h; y++) { const o = (y + y0) * W + x0; for (let x = 0; x < w; x++) out[o + x] = Math.sqrt(d[y * w + x]); }
  return out;
}
function thresh(d, fn) {
  const o = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i++) o[i] = fn(d[i]) ? 1 : 0;
  return o;
}
function erode(M, W, H, r) { const d = distIn(M, W, H); return thresh(d, v => v > r); }
function dilate(M, W, H, r) { const d = distTo(M, W, H, r); return thresh(d, v => v <= r); }
function openMask(M, W, H, r, dIn) {
  const d = dIn || distIn(M, W, H);
  const centers = thresh(d, v => v > r);
  const o = dilate(centers, W, H, r);
  for (let i = 0; i < o.length; i++) o[i] = o[i] & M[i];
  return o;
}
function and(a, b) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] & b[i]; return o; }
function or(a, b) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] | b[i]; return o; }
function andNot(a, b) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] & (b[i] ? 0 : 1); return o; }

function labelComponents(mask, W, H) {
  const lab = new Int32Array(W * H), q = new Int32Array(W * H), comps = [];
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || lab[i]) continue;
    n++;
    let h = 0, t = 0;
    q[t++] = i; lab[i] = n;
    const c = { id: n, count: 0, minx: W, miny: H, maxx: 0, maxy: 0 };
    while (h < t) {
      const p = q[h++];
      c.count++;
      const x = p % W, y = (p / W) | 0;
      if (x < c.minx) c.minx = x; if (x > c.maxx) c.maxx = x;
      if (y < c.miny) c.miny = y; if (y > c.maxy) c.maxy = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy; if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx; if (nx < 0 || nx >= W) continue;
          const j = ny * W + nx;
          if (mask[j] && !lab[j]) { lab[j] = n; q[t++] = j; }
        }
      }
    }
    comps.push(c);
  }
  return { lab, comps };
}

/* ------------------------------------------------------------ thinning (Zhang-Suen) */
function thin(mask, W, H) {
  const img = Uint8Array.from(mask);
  for (let x = 0; x < W; x++) { img[x] = 0; img[(H - 1) * W + x] = 0; }
  for (let y = 0; y < H; y++) { img[y * W] = 0; img[y * W + W - 1] = 0; }
  const inQ = new Uint8Array(W * H);
  let cand = [];
  for (let i = 0; i < W * H; i++) {
    if (!img[i]) continue;
    if (!img[i - 1] || !img[i + 1] || !img[i - W] || !img[i + W]) { cand.push(i); inQ[i] = 1; }
  }
  for (let iter = 0; iter < 10000; iter++) {
    let any = false;
    for (let sub = 0; sub < 2; sub++) {
      const del = [];
      for (const p of cand) {
        if (!img[p]) continue;
        const p2 = img[p - W], p3 = img[p - W + 1], p4 = img[p + 1], p5 = img[p + W + 1],
          p6 = img[p + W], p7 = img[p + W - 1], p8 = img[p - 1], p9 = img[p - W - 1];
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (B < 2 || B > 6) continue;
        const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
        if (A !== 1) continue;
        if (sub === 0) { if (p2 && p4 && p6) continue; if (p4 && p6 && p8) continue; }
        else { if (p2 && p4 && p8) continue; if (p2 && p6 && p8) continue; }
        del.push(p);
      }
      if (del.length) any = true;
      for (const p of del) img[p] = 0;
      const next = [];
      for (const p of cand) { inQ[p] = 0; }
      for (const p of cand) if (img[p] && !inQ[p]) { inQ[p] = 1; next.push(p); }
      for (const p of del) {
        const nb = [p - W - 1, p - W, p - W + 1, p - 1, p + 1, p + W - 1, p + W, p + W + 1];
        for (const j of nb) if (img[j] && !inQ[j]) { inQ[j] = 1; next.push(j); }
      }
      cand = next;
    }
    if (!any) break;
  }
  // remove staircase corners so lines are exactly one pixel wide (8-connected)
  for (let pass = 0; pass < 4; pass++) {
    let changed = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      if (!img[p]) continue;
      const e = img[p + 1], ne = img[p - W + 1], n = img[p - W], nw = img[p - W - 1],
        w = img[p - 1], sw = img[p + W - 1], s = img[p + W], se = img[p + W + 1];
      if (!((n && e) || (e && s) || (s && w) || (w && n))) continue;
      // Yokoi 8-connectivity number: 1 means removing p keeps its neighbours connected
      const x1 = 1 - e, x2 = 1 - ne, x3 = 1 - n, x4 = 1 - nw, x5 = 1 - w, x6 = 1 - sw, x7 = 1 - s, x8 = 1 - se;
      const c8 = (x1 - x1 * x2 * x3) + (x3 - x3 * x4 * x5) + (x5 - x5 * x6 * x7) + (x7 - x7 * x8 * x1);
      if (c8 === 1) { img[p] = 0; changed++; }
    }
    if (!changed) break;
  }
  return img;
}

/* ------------------------------------------------------------ skeleton graph */
function skeletonGraph(sk, W, H) {
  const NB = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
  const deg = new Uint8Array(W * H);
  const pts = [];
  for (let i = 0; i < W * H; i++) {
    if (!sk[i]) continue;
    pts.push(i);
    let c = 0;
    for (const o of NB) if (sk[i + o]) c++;
    deg[i] = c;
  }
  const nodeOf = new Int32Array(W * H).fill(-1);
  const nodePos = [];
  // cluster node pixels (deg != 2)
  for (const i of pts) {
    if (deg[i] === 2 || nodeOf[i] >= 0) continue;
    const id = nodePos.length;
    const stack = [i]; nodeOf[i] = id;
    let sx = 0, sy = 0, n = 0;
    while (stack.length) {
      const p = stack.pop();
      sx += p % W; sy += (p / W) | 0; n++;
      for (const o of NB) {
        const j = p + o;
        if (sk[j] && deg[j] !== 2 && nodeOf[j] < 0) { nodeOf[j] = id; stack.push(j); }
      }
    }
    nodePos.push([sx / n, sy / n]);
  }
  const visited = new Uint8Array(W * H);
  const edges = [];
  function trace(startPx, first) {
    const startNode = nodeOf[startPx];
    const path = [startPx, first];
    visited[first] = 1;
    let prev = startPx, cur = first;
    for (;;) {
      if (nodeOf[cur] >= 0) return [path, nodeOf[cur]];
      let nxt = -1;
      for (const o of NB) {
        const q = cur + o;
        if (!sk[q] || q === prev) continue;
        if (visited[q] && nodeOf[q] < 0) continue;
        if (nodeOf[q] >= 0 && nodeOf[q] === startNode && path.length < 3) continue;
        nxt = q;
        if (nodeOf[q] < 0) break;
      }
      if (nxt < 0) return [path, -1];
      if (nodeOf[nxt] < 0) visited[nxt] = 1;
      path.push(nxt);
      prev = cur; cur = nxt;
    }
  }
  for (const p of pts) {
    if (nodeOf[p] < 0) continue;
    for (const o of NB) {
      const q = p + o;
      if (!sk[q] || nodeOf[q] >= 0 || visited[q]) continue;
      let [path, end] = trace(p, q);
      if (end < 0) {
        const last = path[path.length - 1];
        end = nodePos.length; nodePos.push([last % W, (last / W) | 0]); nodeOf[last] = end;
      }
      edges.push([nodeOf[p], end, path]);
    }
  }
  // pure cycles
  for (const p of pts) {
    if (visited[p] || nodeOf[p] >= 0) continue;
    const id = nodePos.length; nodePos.push([p % W, (p / W) | 0]); nodeOf[p] = id;
    for (const o of NB) {
      const q = p + o;
      if (sk[q] && !visited[q] && nodeOf[q] < 0) {
        let [path, end] = trace(p, q);
        if (end < 0) end = id;
        edges.push([id, end, path]);
        break;
      }
    }
  }
  return { nodePos, edges };
}

function pruneEdges(edges, minLenPx) {
  for (let it = 0; it < 3; it++) {
    const deg = new Map();
    for (const [a, b] of edges) { deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
    const keep = edges.filter(([a, b, p]) => {
      const da = deg.get(a), db = deg.get(b);
      const leaf = (da === 1) !== (db === 1);
      const iso = da === 1 && db === 1;
      return !((leaf || iso) && p.length < minLenPx);
    });
    if (keep.length === edges.length) break;
    edges = keep;
  }
  return edges;
}

/* Skeleton spurs are as long as the shape is wide, so the cut-off follows the local width:
   a short thin line (a tooth mark, an eyelash) is kept, a stub on a thick outline is not. */
function pruneByWidth(edges, D, mmpx, pruneMM) {
  const lim = edges.map(([, , p]) => {
    const ws = p.map(q => Math.max(0, 2 * D[q] - 1) * mmpx).sort((x, y) => x - y);
    return Math.min(pruneMM, Math.max(0.6, 1.5 * ws[ws.length >> 1] + 0.3)) / mmpx;
  });
  let idx = edges.map((_, i) => i);
  for (let it = 0; it < 3; it++) {
    const deg = new Map();
    for (const i of idx) { const [a, b] = edges[i]; deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
    const keep = idx.filter(i => {
      const [a, b, p] = edges[i], da = deg.get(a), db = deg.get(b);
      return !(((da === 1) !== (db === 1) || (da === 1 && db === 1)) && p.length < lim[i]);
    });
    if (keep.length === idx.length) break;
    idx = keep;
  }
  return idx.map(i => edges[i]);
}

/* ------------------------------------------------------------ geometry helpers (mm) */
function hyp(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
function runPath(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const d = hyp(a, b);
    const n = Math.max(1, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
function interp(t, s, arr) {        // piecewise linear interpolation of arr at arclength t
  // binary search
  let lo = 0, hi = s.length - 1;
  if (t <= s[0]) return arr[0];
  if (t >= s[hi]) return arr[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= t) lo = m; else hi = m; }
  const f = (t - s[lo]) / Math.max(1e-9, s[hi] - s[lo]);
  return arr[lo] + (arr[hi] - arr[lo]) * f;
}
function resample(xy, w, step, tw) {
  const n0 = xy.length;
  const s = new Float64Array(n0);
  for (let i = 1; i < n0; i++) s[i] = s[i - 1] + hyp(xy[i - 1], xy[i]);
  const L = s[n0 - 1];
  const X = xy.map(p => p[0]), Y = xy.map(p => p[1]);
  if (L < 1e-6) return { P: [xy[0]], W: [w[0]], N: [[0, 0]], L: 0 };
  const n = Math.max(1, Math.round(L / step));
  const P = [], WW = [], N = [];
  tw = tw || 0.6;
  for (let i = 0; i <= n; i++) {
    const t = L * i / n;
    P.push([interp(t, s, X), interp(t, s, Y)]);
    WW.push(interp(t, s, w));
    const t1 = Math.max(0, t - tw), t2 = Math.min(L, t + tw);
    let dx = interp(t2, s, X) - interp(t1, s, X), dy = interp(t2, s, Y) - interp(t1, s, Y);
    const dl = Math.hypot(dx, dy) || 1e-9;
    dx /= dl; dy /= dl;
    N.push([-dy, dx]);
  }
  return { P, W: WW, N, L };
}
function underlayPath(xy, w, level) {
  // light: a walk down the middle; normal: narrow zigzag; heavy: wider, closer zigzag
  const heavy = level === 'heavy', light = level === 'light';
  const r = resample(xy, w, heavy ? 0.8 : 1.0);
  return r.P.map((p, i) => {
    const amt = light ? 0 : heavy ? Math.max(0, 0.38 * r.W[i] - 0.2) : Math.max(0, 0.3 * r.W[i] - 0.25);
    const off = amt * (i % 2 ? 1 : -1);
    return [p[0] + r.N[i][0] * off, p[1] + r.N[i][1] * off];
  });
}
/* A thin line as running stitches down its middle: corners are kept, long stretches are cut
   into stitches of about len mm. Sewn out and back it makes a fine double line. */
function runLine(xy, len) {
  if (xy.length < 2) return xy.slice();
  const key = simplifyDP(xy, 0.07), out = [key[0]];
  for (let i = 1; i < key.length; i++) {
    const a = key[i - 1], b = key[i], d = hyp(a, b), n = Math.max(1, Math.round(d / len));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  // no stitches shorter than 0.6 mm except where a corner needs one
  const res = [out[0]];
  for (let i = 1; i < out.length; i++) {
    if (i < out.length - 1 && hyp(out[i], res[res.length - 1]) < 0.6) continue;
    res.push(out[i]);
  }
  return res;
}
// A bean stitch repeats each segment forward, back, forward.
function beanLine(xy, len) {
  const pts = runLine(xy, len);
  if (!pts.length) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) out.push(pts[i], pts[i-1], pts[i]);
  return out;
}
function satinPath(xy, w, pull, base, fine) {
  let wmax = 0; for (const v of w) wmax = Math.max(wmax, v);
  base = base || 0.4;                       // peak-to-peak distance between zigzags, mm
  const spacing = wmax < 1.3 ? base * 1.1 : base;
  // on a wide column the stitch direction is taken over a longer stretch, so a bend in the
  // centre line doesn't fan the stitches apart and leave gaps on the outside
  const H = i => (r.W[i] + Math.min(pull, Math.max(0.08, 0.25 * r.W[i]))) / 2;
  if (!fine) {
    const r0 = resample(xy, w, spacing / 2);
    return r0.P.map((p, i) => {
      const side = i % 2 ? 1 : -1;
      // pull compensation in proportion to the column: full on wide satin, little on a narrow tip
      const h = (r0.W[i] + Math.min(pull, Math.max(0.08, 0.25 * r0.W[i]))) / 2 * side;
      return [p[0] + r0.N[i][0] * h, p[1] + r0.N[i][1] * h];
    });
  }
  // sampled finely, then stitches are placed so that neither edge of the column is left
  // with a gap wider than the spacing: round a tight bend the outside gets more stitches
  const r = resample(xy, w, spacing / 8, Math.max(0.6, 0.45 * wmax));
  const edge = (i, sd) => { const h = H(i) * sd; return [r.P[i][0] + r.N[i][0] * h, r.P[i][1] + r.N[i][1] * h]; };
  const out = [edge(0, -1)];
  let last = 0, side = 1;
  for (let i = 1; i < r.P.length; i++) {
    const dl = hyp(edge(i, -1), edge(last, -1)), dr = hyp(edge(i, 1), edge(last, 1));
    if (Math.max(dl, dr) < spacing / 2 && i < r.P.length - 1) continue;
    out.push(edge(i, side)); side = -side; last = i;
  }
  return out;
}
function extendTip(xy, w, atEnd, dist) {
  if (xy.length < 3 || dist <= 0) return [xy, w];
  if (!atEnd) {
    const [a, b] = extendTip(xy.slice().reverse(), w.slice().reverse(), true, dist);
    return [a.reverse(), b.reverse()];
  }
  const j = Math.max(0, xy.length - 6);
  let dx = xy[xy.length - 1][0] - xy[j][0], dy = xy[xy.length - 1][1] - xy[j][1];
  const nd = Math.hypot(dx, dy);
  if (nd < 1e-6) return [xy, w];
  dx /= nd; dy /= nd;
  const k = Math.max(2, Math.floor(dist / 0.1));
  const last = xy[xy.length - 1], wl = w[w.length - 1];
  const X = xy.slice(), WW = w.slice();
  for (let i = 1; i <= k; i++) {
    X.push([last[0] + dx * dist * i / k, last[1] + dy * dist * i / k]);
    WW.push(wl * (1 - 0.75 * i / k));
  }
  return [X, WW];
}

/* Continue a satin column from a free end of its centre line out to where the shape
   really ends, following the shape's own width, so a tapering point stays a point.
   (The centre line stops short of a sharp tip.) Falls back to extendTip. */
function traceTip(xy, w, atEnd, D, W, H, mmpx) {
  if (!atEnd) {
    const [a, b] = traceTip(xy.slice().reverse(), w.slice().reverse(), true, D, W, H, mmpx);
    return [a.reverse(), b.reverse()];
  }
  if (xy.length < 3) return [xy, w];
  const j = Math.max(0, xy.length - 6);
  let dx = xy[xy.length - 1][0] - xy[j][0], dy = xy[xy.length - 1][1] - xy[j][1];
  const nd = Math.hypot(dx, dy);
  if (nd < 1e-6) return extendTip(xy, w, true, w[w.length - 1] / 2 * 0.8);
  dx /= nd; dy /= nd;
  const last = xy[xy.length - 1], X = xy.slice(), WW = w.slice();
  const step = 0.1, maxDist = 8;
  let dPrev = (w[w.length - 1] / mmpx + 1) / 2;
  for (let t = step; t <= maxDist; t += step) {
    const px = last[0] + dx * t, py = last[1] + dy * t;
    const ix = Math.round(px / mmpx), iy = Math.round(py / mmpx);
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) break;
    const d = D[iy * W + ix];
    if (d < 0.75) break;                      // left the shape
    if (d > dPrev + 0.6) break;               // getting wider: this end joins a body, not a tip
    dPrev = Math.min(dPrev, d);
    X.push([px, py]); WW.push(Math.max(0, 2 * d - 1) * mmpx);
  }
  if (X.length === xy.length) return extendTip(xy, w, true, w[w.length - 1] / 2 * 0.8);
  // finish on a fine point just past the last inside sample
  const e = X[X.length - 1];
  X.push([e[0] + dx * 0.15, e[1] + dy * 0.15]); WW.push(0.1);
  return [X, WW];
}

/* The same job done by measuring the shape across the column at each step (how far it
   reaches to the left and to the right) instead of the distance to the nearest edge. A
   point still ends as a point, and a blunt or slanted end is followed right into its
   corners instead of being rounded off. */
function traceEnd(xy, w, atEnd, D, W, H, mmpx) {
  if (!atEnd) {
    const [a, b] = traceEnd(xy.slice().reverse(), w.slice().reverse(), true, D, W, H, mmpx);
    return [a.reverse(), b.reverse()];
  }
  if (xy.length < 3) return [xy, w];
  const j = Math.max(0, xy.length - 8);
  let dx = xy[xy.length - 1][0] - xy[j][0], dy = xy[xy.length - 1][1] - xy[j][1];
  const nd = Math.hypot(dx, dy);
  if (nd < 1e-6) return [xy, w];
  dx /= nd; dy /= nd;
  const nx = -dy, ny = dx;
  const inside = (x, y) => { const ix = Math.round(x / mmpx), iy = Math.round(y / mmpx); return ix >= 0 && iy >= 0 && ix < W && iy < H && D[iy * W + ix] > 0; };
  const last = xy[xy.length - 1], X = xy.slice(), WW = w.slice();
  const rs = mmpx * 0.5, step = 0.1;
  // the column's width where the centre line stops, measured the same way
  const reach = (cx, cy, sx, sy, cap) => { let t = 0; while (t < cap && inside(cx + sx * (t + rs), cy + sy * (t + rs))) t += rs; return t; };
  let half = Math.max(w[w.length - 1] / 2, 0.15), shift = 0, wMin = Infinity, bulge = -1;
  for (let t = step; t <= 8; t += step) {
    let cx = last[0] + dx * t + nx * shift, cy = last[1] + dy * t + ny * shift;
    if (!inside(cx, cy)) {
      if (bulge >= 0) break;                                    // past a widening: straight on only
      // a slanted end: the shape may go on beside the centre line
      let found = false;
      for (let o = rs; o <= half && !found; o += rs) for (const sg of [1, -1]) if (inside(cx + nx * o * sg, cy + ny * o * sg)) { cx += nx * (o + rs) * sg; cy += ny * (o + rs) * sg; shift += (o + rs) * sg; found = true; break; }
      if (!found) break;
    }
    let cap = half + 0.3;
    let a = reach(cx, cy, nx, ny, cap), b = reach(cx, cy, -nx, -ny, cap);
    let width = a + b;
    if (a >= cap || b >= cap || width > wMin + 0.35) {
      // widening: this end joins a body, unless the shape ends just ahead (a column whose
      // end bulges a little, like the square end of a leg): then the satin goes on to the end
      const w0 = wMin < Infinity ? wMin : width;
      if (w0 < 1.5) break;                                      // thin strokes: serifs, not bulges
      if (bulge < 0) bulge = t;
      const ahead = reach(cx, cy, dx, dy, 3);
      if (ahead >= Math.max(1.2, 1.2 * w0) || t - bulge > 1.5) break;
      cap = Math.min(half + 1.2, w0 * 0.8 + 0.4);
      a = reach(cx, cy, nx, ny, cap); b = reach(cx, cy, -nx, -ny, cap);
      width = a + b;
      if (a >= cap || b >= cap) break;
    }
    if (width < 0.1) break;
    wMin = Math.min(wMin, width);
    const off = (a - b) / 2;
    shift += off;
    X.push([cx + nx * off, cy + ny * off]); WW.push(width);
    half = Math.max(0.15, width / 2);
  }
  return [X, WW];
}

/* A small round part (a pupil, a dot) as one little satin blob that follows its outline. */
function dotStitches(px, W, mmpx) {
  let mx = 0, my = 0;
  for (const q of px) { mx += q % W; my += (q / W) | 0; }
  mx /= px.length; my /= px.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const q of px) { const x = q % W - mx, y = ((q / W) | 0) - my; sxx += x * x; syy += y * y; sxy += x * y; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);
  // extent across the long axis, in slabs along it
  const slab = 0.36 / mmpx, lo = new Map(), hi = new Map();
  let kmin = Infinity, kmax = -Infinity;
  for (const q of px) {
    const x = q % W - mx, y = ((q / W) | 0) - my, u = x * ux + y * uy, v = -x * uy + y * ux, k = Math.round(u / slab);
    if (!lo.has(k) || v < lo.get(k)) lo.set(k, v);
    if (!hi.has(k) || v > hi.get(k)) hi.set(k, v);
    if (k < kmin) kmin = k; if (k > kmax) kmax = k;
  }
  const P = (u, v) => [(mx + u * ux - v * uy) * mmpx, (my + u * uy + v * ux) * mmpx];
  const th = 0.15 / mmpx, out = [];
  out.push(P(kmin * slab, 0), P(kmax * slab, 0), P(kmin * slab, 0));     // a stitch out and back to sit on
  for (let k = kmin; k <= kmax; k++) {
    if (!lo.has(k)) continue;
    let a = lo.get(k) + th, b = hi.get(k) - th;
    if (b - a < 0.3 / mmpx) { const c = (a + b) / 2; a = c - 0.15 / mmpx; b = c + 0.15 / mmpx; }
    out.push(P(k * slab - slab / 4, a), P(k * slab + slab / 4, b));
  }
  return out;
}

/* ------------------------------------------------------------ satin network */
function networkBlocks(sk, D, W, H, mmpx, opt) {
  const { nodePos, edges: raw } = skeletonGraph(sk, W, H);
  let edges = pruneByWidth(raw, D, mmpx, opt.pruneMM);
  // a line that is thick in one stretch and hair-thin in another is cut where it changes,
  // so each stretch gets the stitch that suits it (satin / running stitch)
  if (opt.runMax) {
    const out = [], hw = Math.max(1, Math.round(0.25 / mmpx)), minLen = Math.round(1.0 / mmpx);
    for (const [a, b, path] of edges) {
      const n = path.length, pre = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + Math.max(0, 2 * D[path[i]] - 1) * mmpx;
      const thinAt = new Uint8Array(n);
      let state = -1;
      for (let i = 0; i < n; i++) {
        const lo = Math.max(0, i - hw), hi = Math.min(n, i + hw + 1), ws = (pre[hi] - pre[lo]) / (hi - lo);
        if (state < 0) state = ws < opt.runMax ? 1 : 0;
        else if (state === 1 && ws >= opt.runMax + 0.08) state = 0;
        else if (state === 0 && ws < opt.runMax - 0.08) state = 1;
        thinAt[i] = state;
      }
      // stretches as [start, end, thin]; short ones take their neighbour's kind
      let runs = [];
      for (let i = 0; i < n;) { let k = i; while (k < n && thinAt[k] === thinAt[i]) k++; runs.push([i, k - 1, thinAt[i]]); i = k; }
      for (let again = true; again && runs.length > 1;) {
        again = false;
        for (let r = 0; r < runs.length; r++) {
          if (runs[r][1] - runs[r][0] + 1 >= minLen) continue;
          const merged = [];
          runs[r][2] = runs[r === 0 ? 1 : r - 1][2];
          for (const q of runs) { const l = merged[merged.length - 1]; if (l && l[2] === q[2]) l[1] = q[1]; else merged.push(q.slice()); }
          runs = merged; again = true; break;
        }
      }
      if (runs.length === 1) { out.push([a, b, path, !!runs[0][2]]); continue; }
      let from = a;
      runs.forEach((q, qi) => {
        const last = qi === runs.length - 1;
        let to = b;
        if (!last) { const cp = path[q[1]]; to = nodePos.length; nodePos.push([cp % W, (cp / W) | 0]); }
        out.push([from, to, path.slice(q[0] ? q[0] - 1 : 0, q[1] + 1), !!q[2]]);
        from = to;
      });
    }
    edges = out;
  }
  const deg = new Map();
  for (const [a, b] of edges) { deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
  const k = Math.max(1, Math.round(0.4 / mmpx)) | 1;
  const E = edges.map(([a, b, path, thinLine]) => {
    let xy = path.map(p => [(p % W) * mmpx, ((p / W) | 0) * mmpx]);
    let w = path.map(p => Math.max(0, 2 * D[p] - 1) * mmpx);
    // a line too thin for satin is sewn as running stitches along its middle
    if (thinLine) return { a, b, xy, w, run: true };
    const tipA = deg.get(a) === 1 && opt.tips, tipB = deg.get(b) === 1 && opt.tips;
    if (xy.length >= k) {           // moving-average smoothing
      const h = k >> 1, n = xy.length;
      const sx = [], sw = [];
      for (let i = 0; i < n; i++) {
        let ax = 0, ay = 0, aw = 0;
        for (let j = -h; j <= h; j++) {
          const q = Math.min(n - 1, Math.max(0, i + j));
          ax += xy[q][0]; ay += xy[q][1]; aw += w[q];
        }
        sx.push([ax / k, ay / k]); sw.push(aw / k);
      }
      sx[0] = xy[0]; sx[n - 1] = xy[n - 1];
      xy = sx; w = sw;
    }
    // the minimum width fades out over the last 1.5 mm before a free end, so a tapering
    // point (a feather tip) stays pointed instead of ending in a blunt 1 mm blob
    const n = xy.length, fromA = new Array(n).fill(0), fromB = new Array(n).fill(0);
    for (let i = 1; i < n; i++) fromA[i] = fromA[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
    for (let i = n - 2; i >= 0; i--) fromB[i] = fromB[i + 1] + Math.hypot(xy[i][0] - xy[i + 1][0], xy[i][1] - xy[i + 1][1]);
    const tipFn = opt.thread ? traceEnd : traceTip;
    if (tipA) [xy, w] = tipFn(xy, w, false, D, W, H, mmpx);
    if (tipB) [xy, w] = tipFn(xy, w, true, D, W, H, mmpx);
    if (tipA || tipB) {             // recompute distances along the longer path
      fromA.length = fromB.length = 0;
      const m = xy.length; for (let i = 0; i < m; i++) { fromA.push(0); fromB.push(0); }
      for (let i = 1; i < m; i++) fromA[i] = fromA[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
      for (let i = m - 2; i >= 0; i--) fromB[i] = fromB[i + 1] + Math.hypot(xy[i][0] - xy[i + 1][0], xy[i][1] - xy[i + 1][1]);
    }
    const freeA = deg.get(a) === 1, freeB = deg.get(b) === 1, TAPER = 1.5;
    w = w.map((v, i) => {
      let d = Infinity;
      if (freeA) d = Math.min(d, fromA[i]);
      if (freeB) d = Math.min(d, fromB[i]);
      const minW = opt.minW * Math.max(opt.tips ? 0.15 : 0.35, Math.min(1, d / TAPER));
      // the thread itself adds to a column's width; on a narrow one that is a big share, so
      // the needle points move in to keep the sewn line as wide as the drawn one
      const th = (opt.thread || 0) * Math.max(0, Math.min(1, (3 - v) / 1.5));
      return Math.min(opt.maxW + 0.3, Math.max(minW, v - th + opt.extraW));
    });
    if (deg.get(a) === 1 && !tipA) [xy, w] = extendTip(xy, w, false, w[0] / 2 * 0.8);
    if (deg.get(b) === 1 && !tipB) [xy, w] = extendTip(xy, w, true, w[w.length - 1] / 2 * 0.8);
    return { a, b, xy, w };
  });
  const adj = new Map();
  E.forEach((e, i) => {
    if (!adj.has(e.a)) adj.set(e.a, []);
    adj.get(e.a).push(i);
    if (e.b !== e.a) { if (!adj.has(e.b)) adj.set(e.b, []); adj.get(e.b).push(i); }
  });
  for (const [, list] of adj) list.sort((x, y) => E[y].xy.length - E[x].xy.length);
  // components
  const seen = new Set(), comps = [];
  for (const n0 of adj.keys()) {
    if (seen.has(n0)) continue;
    const st = [n0], comp = []; seen.add(n0);
    while (st.length) {
      const u = st.pop(); comp.push(u);
      for (const ei of adj.get(u)) {
        const v = E[ei].a === u ? E[ei].b : E[ei].a;
        if (!seen.has(v)) { seen.add(v); st.push(v); }
      }
    }
    comps.push(comp);
  }
  const nodeXY = id => [nodePos[id][0] * mmpx, nodePos[id][1] * mmpx];
  function stitchComp(start) {
    const out = [], used = new Set(), vis = new Set([start]);
    const stack = [{ u: start, i: 0, back: null }];
    while (stack.length) {
      const f = stack[stack.length - 1];
      const list = adj.get(f.u);
      if (f.i >= list.length) {
        stack.pop();
        if (f.back) out.push(...(f.back.run ? tagK((opt.bean ? beanLine : runLine)(f.back.xy, opt.runLen || 1.8), 'run') : tagK(satinPath(f.back.xy, f.back.w, opt.pull, opt.satinSpacing, !!opt.thread), 'satin')));
        continue;
      }
      const ei = list[f.i++];
      if (used.has(ei)) continue;
      used.add(ei);
      const e = E[ei];
      let v, fxy, fw;
      if (e.a === f.u) { v = e.b; fxy = e.xy; fw = e.w; }
      else { v = e.a; fxy = e.xy.slice().reverse(); fw = e.w.slice().reverse(); }
      out.push(...(e.run ? tagK((opt.bean ? beanLine : runLine)(fxy, opt.runLen || 1.8), 'run') : tagK(underlayPath(fxy, fw, opt.underlay), 'underlay')));
      const back = { xy: fxy.slice().reverse(), w: fw.slice().reverse(), run: e.run };
      if (!vis.has(v)) { vis.add(v); stack.push({ u: v, i: 0, back }); }
      else out.push(...(e.run ? tagK((opt.bean ? beanLine : runLine)(back.xy, opt.runLen || 1.8), 'run') : tagK(satinPath(back.xy, back.w, opt.pull, opt.satinSpacing, !!opt.thread), 'satin')));
    }
    return out;
  }
  return comps.map(comp => {
    const leaves = comp.filter(u => adj.get(u).length === 1);
    return { cand: leaves.length ? leaves : comp, fn: stitchComp, nodeXY };
  });
}

function orderNetworks(blocks, cur) {
  const left = blocks.slice(), seqs = [];
  while (left.length) {
    let best = null;
    left.forEach((b, bi) => {
      for (const u of b.cand) {
        const d = hyp(b.nodeXY(u), cur);
        if (!best || d < best.d) best = { d, bi, u };
      }
    });
    const b = left.splice(best.bi, 1)[0];
    const s = b.fn(best.u);
    if (s.length) { seqs.push(s); cur = s[s.length - 1]; }
  }
  return { seqs, cur };
}

/* ------------------------------------------------------------ fill (tatami) */
function makeTravelGrid(comp, W, mmpx, mask, hiddenMask) {
  const cell = Math.max(2, Math.round(0.5 / mmpx));
  const gx0 = comp.minx, gy0 = comp.miny;
  const GW = Math.floor((comp.maxx - comp.minx) / cell) + 1;
  const GH = Math.floor((comp.maxy - comp.miny) / cell) + 1;
  const inside = new Uint8Array(GW * GH), edge = new Uint8Array(GW * GH), filled = new Uint8Array(GW * GH), hidden = new Uint8Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = Math.min(comp.maxx, gx0 + i * cell + (cell >> 1)), y = Math.min(comp.maxy, gy0 + j * cell + (cell >> 1));
    inside[j * GW + i] = mask[y * W + x] ? 1 : 0;
    // cells under a colour stitched later: travel there is covered up afterwards
    if (!inside[j * GW + i] && hiddenMask && hiddenMask[y * W + x]) { inside[j * GW + i] = 1; hidden[j * GW + i] = 1; }
  }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const c = j * GW + i;
    if (!inside[c]) continue;
    if (hidden[c]) continue;
    if (i === 0 || j === 0 || i === GW - 1 || j === GH - 1 || !inside[c - 1] || !inside[c + 1] || !inside[c - GW] || !inside[c + GW]) edge[c] = 1;
  }
  return { cell, gx0, gy0, GW, GH, inside, edge, filled, hidden, mmpx };
}
function gridCellOf(g, p) {
  const i = Math.round((p[0] / g.mmpx - g.gx0 - (g.cell >> 1)) / g.cell);
  const j = Math.round((p[1] / g.mmpx - g.gy0 - (g.cell >> 1)) / g.cell);
  let best = -1, bd = Infinity;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const ii = i + di, jj = j + dj;
    if (ii < 0 || jj < 0 || ii >= g.GW || jj >= g.GH) continue;
    const c = jj * g.GW + ii;
    if (!g.inside[c]) continue;
    const d = di * di + dj * dj;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function cellXY(g, c) {
  const i = c % g.GW, j = (c / g.GW) | 0;
  return [(g.gx0 + i * g.cell + (g.cell >> 1)) * g.mmpx, (g.gy0 + j * g.cell + (g.cell >> 1)) * g.mmpx];
}
function markFilled(g, a, b) {
  const n = Math.max(1, Math.ceil(hyp(a, b) / (g.cell * g.mmpx * 0.5)));
  for (let k = 0; k <= n; k++) {
    const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
    const i = Math.floor(p[0] / g.mmpx - g.gx0) / g.cell | 0, j = Math.floor(p[1] / g.mmpx - g.gy0) / g.cell | 0;
    if (i >= 0 && j >= 0 && i < g.GW && j < g.GH) g.filled[j * g.GW + i] = 1;
  }
}
function dijkstra(g, s, t, penalizeFilled) {
  const N = g.GW * g.GH;
  const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];        // binary heap of [d, c]
  const push = (d, c) => { heap.push([d, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  dist[s] = 0; push(0, s);
  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (heap.length) {
    const [d, c] = pop();
    if (c === t) break;
    if (d > dist[c]) continue;
    const ci = c % g.GW, cj = (c / g.GW) | 0;
    for (const [di, dj, w] of D8) {
      const ii = ci + di, jj = cj + dj;
      if (ii < 0 || jj < 0 || ii >= g.GW || jj >= g.GH) continue;
      const n = jj * g.GW + ii;
      if (!g.inside[n]) continue;
      let cost = g.hidden[n] ? 0.9 : g.edge[n] ? 1.3 : 1;
      if (penalizeFilled && g.filled[n] && !g.edge[n] && !g.hidden[n]) cost = 14;
      const nd = d + w * cost;
      if (nd < dist[n]) { dist[n] = nd; prev[n] = c; push(nd, n); }
    }
  }
  if (!isFinite(dist[t])) return null;
  const path = [];
  for (let c = t; c >= 0; c = prev[c]) path.push(c);
  return path.reverse();
}
function simplifyDP(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop();
    let md = 0, mi = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b];
    const L = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function tatami(mask, W, H, comp, mmpx, angleDeg, spacingMM, stitchMM, cur, grid, visible, pullMM, pattern) {
  const out = [];
  const a = angleDeg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
  const corners = [[comp.minx, comp.miny], [comp.maxx + 1, comp.miny], [comp.minx, comp.maxy + 1], [comp.maxx + 1, comp.maxy + 1]];
  let smin = Infinity, smax = -Infinity, tmin = Infinity, tmax = -Infinity;
  for (const [x, y] of corners) {
    const s = x * ux + y * uy, t = x * vx + y * vy;
    smin = Math.min(smin, s); smax = Math.max(smax, s); tmin = Math.min(tmin, t); tmax = Math.max(tmax, t);
  }
  const sp = spacingMM / mmpx, minSeg = 0.4 / mmpx, step = 0.5;
  const rows = [];
  for (let t = tmin + sp * 0.5; t < tmax; t += sp) {
    const segs = [];
    let inside = false, s0 = 0;
    for (let s = smin; s <= smax + step; s += step) {
      const x = Math.round(s * ux + t * vx), y = Math.round(s * uy + t * vy);
      const isIn = x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1;
      if (isIn && !inside) { inside = true; s0 = s - step / 2; }
      else if (!isIn && inside) { inside = false; const s1 = s - step / 2; if (s1 - s0 >= minSeg) segs.push([s0, s1]); }
    }
    rows.push({ t, segs });
  }
  // sections: runs of rows where each row has one segment overlapping exactly one in the next
  const sections = [];
  let open = new Map(), prev = [];
  const ovl = 1;
  rows.forEach((row, r) => {
    const nopen = new Map();
    row.segs.forEach(([a0, b0], j) => {
      const ov = [];
      prev.forEach(([c, d], i) => { if (Math.min(b0, d) - Math.max(a0, c) > ovl) ov.push(i); });
      if (ov.length === 1 && open.has(ov[0])) {
        const i = ov[0];
        const back = row.segs.filter(([aa, bb]) => Math.min(bb, prev[i][1]) - Math.max(aa, prev[i][0]) > ovl);
        if (back.length === 1) {
          const sid = open.get(i);
          sections[sid].push([r, a0, b0]); nopen.set(j, sid); return;
        }
      }
      const sid = sections.length; sections.push([[r, a0, b0]]); nopen.set(j, sid);
    });
    open = nopen; prev = row.segs;
  });
  const toMM = (s, t) => [(s * ux + t * vx) * mmpx, (s * uy + t * vy) * mmpx];
  const L = stitchMM / mmpx, endGap = 0.6 / mmpx;
  const ext = (pullMM || 0) / mmpx;          // pull compensation: rows reach a little past the edge
  function rowPts(r, a0, b0, ltr) {
    a0 -= ext; b0 += ext;
    const t = rows[r].t;
    const off = (pattern === 'brick' ? (r%2)/2 : pattern === 'diamond' ? (1-Math.abs((r%8)-4)/4) : (r%3)/3) * L;
    const xs = [a0];
    let x = Math.floor((a0 - off) / L) * L + off;
    while (x < b0) { if (x > a0 + endGap && x < b0 - endGap) xs.push(x); x += L; }
    xs.push(b0);
    if (!ltr) xs.reverse();
    return xs.map(s => toMM(s, t));
  }
  function entries(sec) {
    const res = [];
    for (const top of [true, false]) for (const ltr of [true, false]) {
      const [r, a0, b0] = top ? sec[0] : sec[sec.length - 1];
      res.push({ top, ltr, st: toMM(ltr ? a0 : b0, rows[r].t) });
    }
    return res;
  }
  function emit(sec, top, ltr) {
    const rr = top ? sec : sec.slice().reverse();
    const pts = []; let d = ltr;
    for (const [r, a0, b0] of rr) {
      const rp = rowPts(r, a0, b0, d);
      if (visible && grid) markFilled(grid, rp[0], rp[rp.length - 1]);
      pts.push(...rp); d = !d;
    }
    return pts;
  }
  function travel(p, q) {
    const dist = hyp(p, q);
    if (dist < 0.05) return;
    if (dist < 1.2) { out.push(['s', q]); return; }
    if (grid) {
      const cs = gridCellOf(grid, p), ct = gridCellOf(grid, q);
      if (cs >= 0 && ct >= 0) {
        const path = dijkstra(grid, cs, ct, visible);
        if (path) {
          const pts = simplifyDP([p, ...path.map(c => cellXY(grid, c)), q], 0.35);
          for (const z of runPath(pts, 2.0).slice(1)) out.push(['s', z]);
          return;
        }
      }
    }
    out.push(['j', q]);
  }
  const left = sections.map((_, i) => i);
  if (!cur) cur = toMM(sections.length ? sections[0][0][1] : 0, rows.length ? rows[0].t : 0);
  let first = true;
  while (left.length) {
    let best = null;
    for (const si of left) for (const e of entries(sections[si])) {
      const d = hyp(e.st, cur);
      if (!best || d < best.d) best = { d, si, e };
    }
    left.splice(left.indexOf(best.si), 1);
    if (first) { out.push(['j', best.e.st]); first = false; }
    else travel(cur, best.e.st);
    const pts = emit(sections[best.si], best.e.top, best.e.ltr);
    for (const z of pts) out.push(['s', z]);
    cur = pts[pts.length - 1];
  }
  return { seq: out, cur };
}

/* Moore-neighbour outer boundary of each component of mask (for an edge walk) */
function outerContours(mask, W, H, minPx) {
  const { lab, comps } = labelComponents(mask, W, H);
  const res = [];
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (const c of comps) {
    if (c.count < minPx) continue;
    // start: first pixel scanning row-major
    let sx = -1, sy = -1;
    outer: for (let y = c.miny; y <= c.maxy; y++) for (let x = c.minx; x <= c.maxx; x++) if (lab[y * W + x] === c.id) { sx = x; sy = y; break outer; }
    const pts = [[sx, sy]];
    let x = sx, y = sy, dir = 7; // came from the left/top
    const isIn = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && lab[yy * W + xx] === c.id;
    for (let n = 0; n < 4 * c.count + 8; n++) {
      let found = false;
      const startDir = (dir + 6) % 8;
      for (let k = 0; k < 8; k++) {
        const d = (startDir + k) % 8;
        const nx = x + dirs[d][0], ny = y + dirs[d][1];
        if (isIn(nx, ny)) { x = nx; y = ny; dir = d; found = true; break; }
      }
      if (!found) break;
      if (x === sx && y === sy) break;
      pts.push([x, y]);
    }
    res.push(pts);
  }
  return res;
}

function fillComponent(fillMask, W0, H0, comp0, lab, mmpx, opt, cur0, laterMask) {
  // work in a cropped window around this shape, then shift back
  const m = 3;
  const ox = comp0.minx - m, oy = comp0.miny - m;
  const W = comp0.maxx - comp0.minx + 1 + 2 * m, H = comp0.maxy - comp0.miny + 1 + 2 * m;
  const cm = new Uint8Array(W * H);
  for (let y = comp0.miny; y <= comp0.maxy; y++) for (let x = comp0.minx; x <= comp0.maxx; x++) {
    if (lab[y * W0 + x] === comp0.id) cm[(y - oy) * W + (x - ox)] = 1;
  }
  const lm = new Uint8Array(W * H);
  if (laterMask) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = x + ox, gy = y + oy;
    if (gx >= 0 && gy >= 0 && gx < W0 && gy < H0 && laterMask[gy * W0 + gx]) lm[y * W + x] = 1;
  }
  const comp = { id: comp0.id, count: comp0.count, minx: m, miny: m, maxx: W - 1 - m, maxy: H - 1 - m };
  const sx = ox * mmpx, sy = oy * mmpx;
  const cur = cur0 ? [cur0[0] - sx, cur0[1] - sy] : null;
  const r = fillLocal(cm, W, H, comp, mmpx, opt, cur, lm);
  const shift = q => { const o = [q[0] + sx, q[1] + sy]; if (q.k) o.k = q.k; return o; };
  return { seq: r.seq.map(([k, q]) => [k, shift(q)]), cur: r.cur ? shift(r.cur) : cur0 };
}
function fillLocal(cm, W, H, comp, mmpx, opt, cur, lm) {
  const seq = [];
  const grid = makeTravelGrid(comp, W, mmpx, cm, lm);
  const dIn = distIn(cm, W, H);
  // 1. edge walk just inside the outline
  const edgeMask = thresh(dIn, v => v > 0.4 / mmpx);
  for (const c of outerContours(edgeMask, W, H, 1.0 / (mmpx * mmpx))) {
    let pts = c.map(([x, y]) => [x * mmpx, y * mmpx]);
    pts = simplifyDP(pts.concat([pts[0]]), 0.15);
    if (pts.length < 3) continue;
    let bi = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = cur ? hyp(p, cur) : 0; if (d < bd) { bd = d; bi = i; } });
    const ring = pts.slice(bi, pts.length - 1).concat(pts.slice(0, bi + 1));
    seq.push(['j', ring[0]]);
    for (const z of runPath(ring, 2.0).slice(1)) { z.k = 'underlay'; seq.push(['s', z]); }
    cur = ring[ring.length - 1];
  }
  // 2. sparse underlay across the fill direction
  const ul = thresh(dIn, v => v > 0.5 / mmpx);
  let any = false; for (let i = 0; i < ul.length && !any; i++) if (ul[i]) any = true;
  const layers = opt.underlay === 'light' ? [[90, 2.6]] : opt.underlay === 'heavy' ? [[90, 1.6], [0, 2.4]] : [[90, 1.8]];
  if (any) for (const [da, sp] of layers) {
    const r = tatami(ul, W, H, comp, mmpx, opt.angle + da, sp, 3.0, cur, grid, false);
    for (const it of r.seq) { it[1] = it[1].slice(); it[1].k = 'underlay'; seq.push(it); }
    if (r.seq.length) cur = r.cur;
  }
  // 3. top fill
  const r = tatami(cm, W, H, comp, mmpx, opt.angle, opt.density, opt.stitchLen, cur, grid, true, opt.pullMM, opt.pattern);
  for (const it of r.seq) { it[1] = it[1].slice(); it[1].k = 'fill'; seq.push(it); }
  return { seq, cur: r.seq.length ? r.cur : cur };
}

/* ------------------------------------------------------------ stitch builder */
class Builder {
  constructor() { this.cmds = []; this.cur = null; this.prev = null; this.needTie = true; this.trims = 0; this.hidden = 0; this.travel = null; }
  // each command carries the kind of stitch it is (fill, satin, run, underlay, tie...) as a
  // 4th value, for the preview; the .pes file doesn't keep it
  abs(c, q, k) { this.cmds.push(k ? [q[0], q[1], c, k] : [q[0], q[1], c]); }
  cmd(c) { this.abs(c, this.cur || [0, 0]); }
  tie(q, toward) {
    let v = [0.5, 0];
    if (!toward && this.prev) toward = this.prev;
    if (toward) {
      const dx = toward[0] - q[0], dy = toward[1] - q[1], L = Math.hypot(dx, dy);
      if (L > 1e-6) v = [dx / L * 0.5, dy / L * 0.5];
    }
    const b = [q[0] + v[0], q[1] + v[1]];
    for (const z of [q, b, q, b, q]) this.abs(STITCH, z, 'tie');
  }
  canTravel(q) {
    // a straight run is fine if it stays inside this colour or under a colour stitched later
    const t = this.travel;
    if (!t || !this.cur || this.needTie) return false;
    const L = hyp(q, this.cur);
    if (L > 25) return false;
    const n = Math.max(1, Math.ceil(L / (t.mmpx * 0.8)));
    let exposed = 0;
    for (let k = 0; k <= n; k++) {
      const x = Math.round((this.cur[0] + (q[0] - this.cur[0]) * k / n) / t.mmpx);
      const y = Math.round((this.cur[1] + (q[1] - this.cur[1]) * k / n) / t.mmpx);
      if (x < 0 || y < 0 || x >= t.W || y >= t.H) return false;
      const v = t.mask[y * t.W + x];
      if (!v) return false;
      if (v === 1) exposed += L / n;
    }
    return exposed <= 1.5;
  }
  jump(q) {
    // Even short jumps may cross an intentional gap. Only stitch a proven safe route.
    if (this.cur && hyp(q, this.cur) < 0.01) return;
    if (this.canTravel(q)) { for (const z of runPath([this.cur, q], 2.5).slice(1)) { z.k = 'travel'; this.stitch(z); } this.hidden++; return; }
    if (this.cur && !this.needTie) { this.tie(this.cur); this.cmd(TRIM); this.trims++; }
    this.abs(JUMP, q);
    this.cur = q; this.prev = null; this.needTie = true;
  }
  stitch(q) {
    if (!this.cur) this.jump(q);
    if (this.needTie) { this.needTie = false; this.tie(this.cur, q); }
    if (hyp(q, this.cur) < 0.3) return;
    const k = q.k || this.kind || 'run';
    for (const z of runPath([this.cur, q], 7.0).slice(1)) this.abs(STITCH, z, k);
    this.prev = this.cur; this.cur = q;
  }
  seq(items) { for (const [k, q] of items) { if (k === 'j') this.jump(q); else this.stitch(q); } }
  points(pts) { if (!pts.length) return; this.jump(pts[0]); for (let i = 1; i < pts.length; i++) this.stitch(pts[i]); }
  colorChange() { if (this.cur) this.tie(this.cur); this.cmd(COLOR_CHANGE); this.needTie = true; }
  end() { if (this.cur) this.tie(this.cur); this.cmd(TRIM); this.cmd(END); }
}

function tagK(pts, k) { for (const q of pts) if (q) q.k = k; return pts; }

/* ------------------------------------------------------------ colours */
function lcg(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function kmeans(samples, k, iters, rnd) {
  const n = samples.length / 3;
  const C = [];
  let i0 = Math.floor(rnd() * n);
  C.push([samples[i0 * 3], samples[i0 * 3 + 1], samples[i0 * 3 + 2]]);
  const dmin = new Float64Array(n).fill(Infinity);
  while (C.length < k) {
    const c = C[C.length - 1];
    let tot = 0;
    for (let i = 0; i < n; i++) {
      const d = (samples[i * 3] - c[0]) ** 2 + (samples[i * 3 + 1] - c[1]) ** 2 + (samples[i * 3 + 2] - c[2]) ** 2;
      if (d < dmin[i]) dmin[i] = d;
      tot += dmin[i];
    }
    let r = rnd() * tot, pick = n - 1;
    for (let i = 0; i < n; i++) { r -= dmin[i]; if (r <= 0) { pick = i; break; } }
    C.push([samples[pick * 3], samples[pick * 3 + 1], samples[pick * 3 + 2]]);
  }
  const asg = new Int32Array(n);
  for (let it = 0; it < iters; it++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let b = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (samples[i * 3] - C[j][0]) ** 2 + (samples[i * 3 + 1] - C[j][1]) ** 2 + (samples[i * 3 + 2] - C[j][2]) ** 2;
        if (d < bd) { bd = d; b = j; }
      }
      asg[i] = b;
      sum[b][0] += samples[i * 3]; sum[b][1] += samples[i * 3 + 1]; sum[b][2] += samples[i * 3 + 2]; sum[b][3]++;
    }
    for (let j = 0; j < k; j++) if (sum[j][3]) C[j] = [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]];
  }
  const counts = new Array(k).fill(0);
  for (let i = 0; i < n; i++) counts[asg[i]]++;
  return { centers: C, counts };
}
function rgb2lab(c) {
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const r = f(c[0]), g = f(c[1]), b = f(c[2]);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const t = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  return [116 * t(y) - 16, 500 * (t(x) - t(y)), 200 * (t(y) - t(z))];
}
function labDist(p, q) { const a = rgb2lab(p), b = rgb2lab(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
/* Find the logo's flat colours. rgba: Uint8ClampedArray, small analysis image. */
function analyzeColors(rgba, w, h, kMax) {
  kMax = kMax || 6;
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  // colours are learned from flat parts of the picture only: soft edges between two colours
  // (anti-aliasing around outlines) would otherwise grab colours of their own
  const flatAt = (x, y) => {
    const i = (y * w + x) * 4;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = (yy * w + xx) * 4;
      if (rgba[j + 3] < 128) return false;
      if (Math.abs(rgba[i] - rgba[j]) + Math.abs(rgba[i + 1] - rgba[j + 1]) + Math.abs(rgba[i + 2] - rgba[j + 2]) > 48) return false;
    }
    return true;
  };
  // ...and from the middle of thin lines (outlines): a pixel that differs from both sides
  // while the two sides match each other. A soft edge between two colours does not.
  const diff = (i, j) => Math.abs(rgba[i] - rgba[j]) + Math.abs(rgba[i + 1] - rgba[j + 1]) + Math.abs(rgba[i + 2] - rgba[j + 2]);
  const ridgeAt = (x, y) => {
    const i = (y * w + x) * 4;
    for (const r of [1, 2]) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const xa = x - dx * r, ya = y - dy * r, xb = x + dx * r, yb = y + dy * r;
      if (xa < 0 || ya < 0 || xb < 0 || yb < 0 || xa >= w || xb >= w || ya >= h || yb >= h) continue;
      const a = (ya * w + xa) * 4, b = (yb * w + xb) * 4;
      if (rgba[a + 3] < 128 || rgba[b + 3] < 128) continue;
      if (!(diff(a, b) < 60 && diff(i, a) > 120 && diff(i, b) > 120)) continue;
      // and it is the middle of the line, not its soft edge: nothing next to it across the
      // line is further from the sides' colour
      if (r === 2) {
        const n1 = ((y - dy) * w + (x - dx)) * 4, n2 = ((y + dy) * w + (x + dx)) * 4;
        if (diff(n1, a) > diff(i, a) + 10 || diff(n2, b) > diff(i, b) + 10) continue;
      }
      return true;
    }
    return false;
  };
  const s = [], sAll = [], sFlat = [];
  let transparent = 0, total = 0;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const i = (y * w + x) * 4; total++;
    if (rgba[i + 3] < 128) { transparent++; continue; }
    sAll.push(rgba[i], rgba[i + 1], rgba[i + 2]);
    const fl = flatAt(x, y);
    if (fl) sFlat.push(rgba[i], rgba[i + 1], rgba[i + 2]);
    if (fl || ridgeAt(x, y)) s.push(rgba[i], rgba[i + 1], rgba[i + 2]);
  }
  const samples = Float64Array.from(s.length >= 0.3 * sAll.length && s.length >= 300 ? s : sAll);
  const n = samples.length / 3;
  const N = w * h;
  const results = {}, border = {};
  let suggested = 1;
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const between = (C, i, a, b) => {
    const ab = [C[b][0] - C[a][0], C[b][1] - C[a][1], C[b][2] - C[a][2]];
    const ai = [C[i][0] - C[a][0], C[i][1] - C[a][1], C[i][2] - C[a][2]];
    const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
    const t = (ab[0] * ai[0] + ab[1] * ai[1] + ab[2] * ai[2]) / L2;
    return t > 0.1 && t < 0.9 && Math.hypot(ai[0] - t * ab[0], ai[1] - t * ab[1], ai[2] - t * ab[2]) < Math.max(30, 0.25 * Math.sqrt(L2));
  };
  // every pixel -> nearest colour, with counts and how solid each colour is (the share of its
  // pixels whose 4 neighbours are the same colour; soft edges are 1-2 px slivers and score ~0)
  const labelAll = C => {
    const m = C.length, lab = new Int16Array(N), cnt = new Array(m).fill(0), core = new Array(m).fill(0), blob = new Array(m).fill(0), deep = C.map(() => [0, 0, 0]);
    for (let i = 0; i < N; i++) {
      if (rgba[i * 4 + 3] < 128) { lab[i] = -1; continue; }
      let b = 0, bd = Infinity;
      for (let j = 0; j < m; j++) { const d = (rgba[i * 4] - C[j][0]) ** 2 + (rgba[i * 4 + 1] - C[j][1]) ** 2 + (rgba[i * 4 + 2] - C[j][2]) ** 2; if (d < bd) { bd = d; b = j; } }
      lab[i] = b; cnt[b]++;
    }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, L = lab[i];
      if (L >= 0 && lab[i - 1] === L && lab[i + 1] === L && lab[i - w] === L && lab[i + w] === L) {
        core[L]++;
        // a solid patch: everything within 2 px is this colour (soft edges and thin lines never are)
        if (x >= 2 && y >= 2 && x < w - 2 && y < h - 2) {
          let all = true;
          for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (lab[i + dy * w + dx] !== L) { all = false; break; }
          if (all) { blob[L]++; deep[L][0] += rgba[i * 4]; deep[L][1] += rgba[i * 4 + 1]; deep[L][2] += rgba[i * 4 + 2]; }
        }
      }
    }
    return { lab, cnt, core, blob, deep };
  };
  // near-identical centres (two yellows that differ only by JPEG noise) are one thread colour
  const mergeClose = (C, cnt) => {
    C = C.map(c => c.slice()); cnt = cnt.slice();
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < C.length && !again; i++) for (let j = i + 1; j < C.length && !again; j++) {
        if (dist(C[i], C[j]) >= 40 && labDist(C[i], C[j]) >= 15) continue;
        const t = cnt[i] + cnt[j] || 1;
        C[i] = [0, 1, 2].map(c => (C[i][c] * cnt[i] + C[j][c] * cnt[j]) / t); cnt[i] = t;
        C.splice(j, 1); cnt.splice(j, 1); again = true;
      }
    }
    return C;
  };
  // a palette settled on the picture: soft-edge colours dropped, counts, border ownership
  const settle = C => {
    let L = labelAll(C);
    // soft edges are not thread colours: a thin colour that sits between two others is dropped
    // and its pixels go to whichever real colour is nearer. One that has a solid patch of its
    // own (a pink tongue, which is "between" white and red) is real: it stays, re-centred on
    // that patch so the soft edges it collected don't grey it
    for (let round = 0; round < 2 && C.length > 2; round++) {
      const drop = new Set();
      let moved = false;
      C = C.map(c => c.slice());
      for (let i = 0; i < C.length; i++) {
        if (L.core[i] / Math.max(1, L.cnt[i]) >= 0.15) continue;
        let isB = false;
        for (let a = 0; a < C.length && !isB; a++) for (let b = a + 1; b < C.length && !isB; b++) if (a !== i && b !== i && between(C, i, a, b)) isB = true;
        if (!isB) continue;
        if (L.blob[i] >= 6 && round === 0) { C[i] = L.deep[i].map(v => v / L.blob[i]); moved = true; }
        else if (L.blob[i] < 6) drop.add(i);
      }
      if (drop.size && drop.size < C.length) C = C.filter((_, i) => !drop.has(i));
      if (!drop.size && !moved) break;
      L = labelAll(C);
    }
    // a kept mix colour still collects soft edges all over the picture (grey edges of black
    // lines look pink enough). Only the pixels at its solid patches count as that colour
    if (C.length > 2) {
      let changed = false;
      for (let i = 0; i < C.length; i++) {
        if (L.blob[i] < 6 || L.core[i] / Math.max(1, L.cnt[i]) >= 0.15) continue;
        let isB = false;
        for (let a = 0; a < C.length && !isB; a++) for (let b = a + 1; b < C.length && !isB; b++) if (a !== i && b !== i && between(C, i, a, b)) isB = true;
        if (!isB) continue;
        const solid = new Uint8Array(N);
        for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
          const q = y * w + x;
          if (L.lab[q] !== i) continue;
          let all = true;
          for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (L.lab[q + dy * w + dx] !== i) { all = false; break; }
          if (all) solid[q] = 1;
        }
        const near = dilate(solid, w, h, 4);
        for (let q = 0; q < N; q++) {
          if (L.lab[q] !== i || near[q]) continue;
          let b = -1, bd = Infinity;
          for (let j = 0; j < C.length; j++) { if (j === i) continue; const d = (rgba[q * 4] - C[j][0]) ** 2 + (rgba[q * 4 + 1] - C[j][1]) ** 2 + (rgba[q * 4 + 2] - C[j][2]) ** 2; if (d < bd) { bd = d; b = j; } }
          L.lab[q] = b; changed = true;
        }
      }
      if (changed) {
        L.cnt.fill(0); L.core.fill(0);
        for (let q = 0; q < N; q++) if (L.lab[q] >= 0) L.cnt[L.lab[q]]++;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const q = y * w + x, l = L.lab[q];
          if (l >= 0 && L.lab[q - 1] === l && L.lab[q + 1] === l && L.lab[q - w] === l && L.lab[q + w] === l) L.core[l]++;
        }
      }
    }
    const m = C.length;
    // which colour owns the image border (likely the fabric / background)
    const bc = new Array(m).fill(0);
    let bt = 0;
    const visit = i => { if (L.lab[i] < 0) bt++; else bc[L.lab[i]]++; };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { visit(y * w); visit(y * w + w - 1); }
    const bTotal = 2 * w + 2 * (h - 2);
    let bgi = -1;
    if (bt < bTotal * 0.5) { const mx = Math.max(...bc); if (mx > bTotal * 0.3) bgi = bc.indexOf(mx); }
    // shares are measured against the design itself, not the background around it
    let fgN = 0;
    for (let j = 0; j < m; j++) if (j !== bgi) fgN += L.cnt[j];
    fgN = Math.max(1, fgN);
    return { C, L, bgi, fgN, result: { centers: C, counts: L.cnt, solid: L.cnt.map((c, i) => L.core[i] / Math.max(1, c)), patch: L.blob }, border: { counts: bc, transparent: bt, total: bTotal } };
  };
  const flatMask = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] >= 128 && flatAt(x, y)) flatMask[y * w + x] = 1;
  const bestSize = {};
  for (let k = 1; k <= kMax; k++) {
    if (n < k) break;
    const r = kmeans(samples, k, 14, lcg(7 + k));
    const keep = r.centers.map((_, i) => i).filter(i => r.counts[i] > 0);
    const S = settle(mergeClose(keep.map(i => r.centers[i]), keep.map(i => r.counts[i])));
    const { C, L, bgi, fgN } = S, m = C.length;
    results[k] = S.result; border[k] = S.border;
    if (k === 1) continue;
    let ok = m >= 2;
    for (let i = 0; i < m && ok; i++) {
      for (let j = i + 1; j < m && ok; j++) if (dist(C[i], C[j]) < 40 || labDist(C[i], C[j]) < 24) ok = false;
      if (i === bgi || !ok) continue;
      // tiny colours are usually noise, but a clearly different one (small text, an eye) counts from less
      let near = Infinity;
      for (let j = 0; j < m; j++) if (j !== i) near = Math.min(near, dist(C[i], C[j]));
      // (and a solid little patch of a clearly different colour from even less)
      if (L.cnt[i] / fgN < (near > 90 ? (L.core[i] / L.cnt[i] >= 0.3 ? 0.003 : 0.006) : 0.02) || L.cnt[i] < 12) ok = false;
    }
    // the suggestion is the count with the most real colours (the smallest k that reaches it)
    if (ok && !(m in bestSize)) bestSize[m] = k;
  }
  const sizes = Object.keys(bestSize).map(Number);
  if (sizes.length) suggested = bestSize[Math.max(...sizes)];
  // a small flat colour that none of the palettes caught (a tongue, an iris): look for flat
  // pixels far from every colour of the suggestion, and offer the palette with them added
  if (results[suggested] && results[suggested].centers.length >= 2) {
    const base = results[suggested].centers, nf = sFlat.length / 3;
    let miss = [];
    for (let i = 0; i < nf; i++) {
      const p = [sFlat[i * 3], sFlat[i * 3 + 1], sFlat[i * 3 + 2]];
      if (base.every(c => dist(c, p) > 70 && labDist(c, p) > 22)) miss.push(p);
    }
    const extra = [];
    while (miss.length >= 6 && extra.length < 4) {
      const sub = miss.length > 1500 ? miss.filter((_, i) => i % Math.ceil(miss.length / 1500) === 0) : miss;
      let best = null, bestN = 0;
      for (const p of sub) { let c = 0; for (const q of sub) if (dist(p, q) < 40) c++; if (c > bestN) { bestN = c; best = p; } }
      const near = miss.filter(q => dist(best, q) < 40);
      if (near.length < 6) break;
      const c = [0, 1, 2].map(k => near.reduce((a, q) => a + q[k], 0) / near.length);
      extra.push(c);
      miss = miss.filter(q => dist(c, q) >= 60);
    }
    if (extra.length) {
      let S = settle(base.concat(extra));
      // keep only additions that are real: a solid patch and a fair share of the design.
      // They are added to the palette as it was, so the colours it had stay as they were
      const fit = (i) => (S.L.blob[i] >= 6 && S.L.cnt[i] / S.fgN >= 0.003) || (S.L.blob[i] >= 4 && S.L.cnt[i] / S.fgN >= 0.006);
      const add = S.C.filter((c, i) => base.every(b => dist(b, c) > 40) && extra.some(e => dist(e, c) < 60) && fit(i));
      let keep = false;
      if (add.length) {
        const S2 = settle(base.concat(add));
        if (S2.C.length > base.length && add.every(a => S2.C.some(c => dist(a, c) < 60))) { S = S2; keep = true; }
      }
      if (keep) {
        results[kMax + 1] = S.result; border[kMax + 1] = S.border; suggested = kMax + 1;
      }
    }
  }
  return { results, suggested: Math.max(1, suggested), border, transparentShare: transparent / Math.max(1, total) };
}

/* Menu choices for the number of colours: one per distinct palette size (the smallest k that
   gives it), since soft-edge colours are dropped and some k give the same palette size.
   Returns [[k, size], ...]; a k that is not listed maps to the listed k of the same size. */
function colorChoices(an) {
  const out = [], seen = new Map();
  for (const k of Object.keys(an.results).map(Number).sort((a, b) => a - b)) {
    const r = an.results[k];
    if (!r) continue;
    const m = r.centers.length;
    if (!seen.has(m)) { seen.set(m, k); out.push([k, m]); }
  }
  out.sort((a, b) => a[1] - b[1]);
  return { list: out, kFor: k => (an.results[k] ? seen.get(an.results[k].centers.length) : k) };
}

/* ------------------------------------------------------------ main: image -> commands */
/* params: rgba (working size W x H, already resized), mmpx, colors: [{rgb:[r,g,b], stitch:bool, thread:int}]
   order: array of colour indices in stitch order, angle, density (mm), satinMax (mm) */
/* Each pixel -> index of the nearest colour (or -1 for transparent), with
   anti-aliasing fringes and tiny specks handed to their neighbours. */
function labelImage(rgba, W, H, mmpx, C, blurPx, skip, detail) {
  const N = W * H;
  let img = new Float32Array(N * 3);
  const alpha = new Uint8Array(N);
  for (let i = 0; i < N; i++) { img[i * 3] = rgba[i * 4]; img[i * 3 + 1] = rgba[i * 4 + 1]; img[i * 3 + 2] = rgba[i * 4 + 2]; alpha[i] = rgba[i * 4 + 3] >= 128 ? 1 : 0; }
  if (detail && detail.srcPx > 0) {
    // sharpen at the scale of one source pixel: in a small picture a thin line is a faint
    // blend that would otherwise go to the background; this brings it back to its colour
    const r = Math.max(1, Math.round(0.8 * (detail.srcPx || 1)));
    const bl = boxBlur3(img, W, H, r);
    for (let i = 0; i < N * 3; i++) img[i] = Math.max(0, Math.min(255, img[i] + 1.2 * (img[i] - bl[i])));
  }
  if ((blurPx | 0) > 0) img = boxBlur3(img, W, H, blurPx | 0);
  const labels = new Int16Array(N);
  for (let i = 0; i < N; i++) {
    if (!alpha[i]) { labels[i] = -1; continue; }
    let b = 0, bd = Infinity;
    for (let j = 0; j < C.length; j++) {
      if (skip && skip[j]) continue;      // background shades: their pixels go to the nearest remaining colour
      const d = (img[i * 3] - C[j][0]) ** 2 + (img[i * 3 + 1] - C[j][1]) ** 2 + (img[i * 3 + 2] - C[j][2]) ** 2;
      if (d < bd) { bd = d; b = j; }
    }
    labels[i] = b;
  }
  // grey where a thin black line on white fades can still be nearest to some colour (the pink
  // of a tongue). Grey is no part of a colour: it belongs with the black and white (or other
  // greys) it is a blend of, whichever it is closer to, and the faint-line step below can
  // take it on. Only greys: a real gradient between two colours keeps its own colours
  const chroma = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
  if (detail && C.length > 2) {
    const pairs = [];
    for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
      if (skip && (skip[a] || skip[b])) continue;
      if (chroma(C[a]) > 40 || chroma(C[b]) > 40) continue;
      const ab = [C[b][0] - C[a][0], C[b][1] - C[a][1], C[b][2] - C[a][2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      if (L2 > 6400) pairs.push([a, b, ab, L2]);
    }
    for (let i = 0; i < N; i++) {
      const j = labels[i];
      if (j < 0 || chroma(C[j]) <= 40) continue;
      const X = [img[i * 3], img[i * 3 + 1], img[i * 3 + 2]];
      if (chroma(X) > 14) continue;
      const dj = Math.hypot(X[0] - C[j][0], X[1] - C[j][1], X[2] - C[j][2]);
      if (dj < 45) continue;
      let best = null, bd = dj * 0.4;
      for (const [a, b, ab, L2] of pairs) {
        if (a === j || b === j) continue;
        const ax = [X[0] - C[a][0], X[1] - C[a][1], X[2] - C[a][2]];
        const t = (ab[0] * ax[0] + ab[1] * ax[1] + ab[2] * ax[2]) / L2;
        if (t <= 0.02 || t >= 0.98) continue;
        const d = Math.hypot(ax[0] - t * ab[0], ax[1] - t * ab[1], ax[2] - t * ab[2]);
        if (d < bd) { bd = d; best = t < 0.5 ? a : b; }
      }
      if (best !== null) labels[i] = best;
    }
  }
  if (detail) followFaintLines(labels, img, W, H, mmpx, C, detail.fabric || []);
  // Restore confidently matching, explicitly selected pixels after edge processing.
  // Compare against the original (unsharpened) RGB to avoid promoting anti-alias fringes.
  if (detail && detail.pinned && detail.pinned.some(Boolean)) {
    for (let i = 0; i < N; i++) {
      if (!alpha[i]) continue;
      let best=-1, bd=Infinity;
      for(let j=0;j<C.length;j++) {
        if(skip && skip[j]) continue;
        const c=C[j], ds=(rgba[i*4]-c[0])**2+(rgba[i*4+1]-c[1])**2+(rgba[i*4+2]-c[2])**2;
        if(ds<bd){best=j;bd=ds;}
      }
      if(best>=0 && detail.pinned[best] && bd<=18**2) labels[i]=best;
    }
  }
  const unassigned = new Uint8Array(N);
  const fringeR = 0.2 / mmpx, minArea = 0.5 / (mmpx * mmpx);
  const mixOf = i => {
    for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
      if (a === i || b === i) continue;
      const ab = [C[b][0] - C[a][0], C[b][1] - C[a][1], C[b][2] - C[a][2]], ai = [C[i][0] - C[a][0], C[i][1] - C[a][1], C[i][2] - C[a][2]];
      const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1, t = (ab[0] * ai[0] + ab[1] * ai[1] + ab[2] * ai[2]) / L2;
      if (t > 0.1 && t < 0.9 && Math.hypot(ai[0] - t * ab[0], ai[1] - t * ab[1], ai[2] - t * ab[2]) < Math.max(30, 0.25 * Math.sqrt(L2))) return true;
    }
    return false;
  };
  for (let j = -1; j < C.length; j++) {
    if (j >= 0 && detail && detail.pinned && detail.pinned[j]) continue;
    const M = new Uint8Array(N);
    let cnt = 0;
    for (let i = 0; i < N; i++) if (labels[i] === j) { M[i] = 1; cnt++; }
    if (!cnt) continue;
    const kept = openMask(M, W, H, fringeR);
    if (detail && j >= 0) protectThin(M, kept, labels, j, W, H, 0.3 / (mmpx * mmpx), !!(detail.fabric && detail.fabric[j]), C, img);
    const { lab, comps } = labelComponents(kept, W, H);
    const small = new Set(comps.filter(c => c.count < minArea).map(c => c.id));
    // a colour that is a mix of two others (pink between white and red) also turns up as
    // specks in soft edges. Its real areas are solid; a narrow bit squeezed between two
    // other colours is a soft edge
    if (j >= 0 && mixOf(j)) {
      const D = distIn(kept, W, H), wide = new Float32Array(comps.length + 1), touch = comps.map(() => new Set());
      for (let i = 0; i < N; i++) {
        if (!kept[i]) continue;
        const id = lab[i], x = i % W, y = (i / W) | 0;
        if (D[i] > wide[id]) wide[id] = D[i];
        for (const n of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (n >= 0 && !M[n]) touch[id - 1].add(labels[n]);
      }
      // judged by the picture's own pixels there too: grey along a black outline on white is
      // nearest to pink, but it is the soft edge between the two
      const sum = new Float64Array((comps.length + 1) * 3);
      for (let i = 0; i < N; i++) if (kept[i]) { const id = lab[i]; for (let c = 0; c < 3; c++) sum[id * 3 + c] += img[i * 3 + c]; }
      const blendOf = (c, T) => {
        const X = [sum[c.id * 3] / c.count, sum[c.id * 3 + 1] / c.count, sum[c.id * 3 + 2] / c.count];
        const L = [...T].filter(v => v >= 0);
        for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
          const P = C[L[a]], Q = C[L[b]], ab = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], ax = [X[0] - P[0], X[1] - P[1], X[2] - P[2]];
          const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1, t = (ab[0] * ax[0] + ab[1] * ax[1] + ab[2] * ax[2]) / L2;
          if (t > 0.05 && t < 0.95 && Math.hypot(ax[0] - t * ab[0], ax[1] - t * ab[1], ax[2] - t * ab[2]) < Math.max(35, 0.3 * Math.sqrt(L2))) return true;
        }
        return false;
      };
      for (const c of comps) if (touch[c.id - 1].size >= 2 && (wide[c.id] * mmpx < 0.45 || c.count * mmpx * mmpx < 2 || (wide[c.id] * mmpx < 1.2 && blendOf(c, touch[c.id - 1])))) small.add(c.id);
    }
    for (let i = 0; i < N; i++) if (M[i] && (!kept[i] || small.has(lab[i]))) unassigned[i] = 1;
  }
  propagateLabels(labels, unassigned, W, H);
  return labels;
}

/* A drawn line that gets thin also gets faint (it is narrower than the picture's blur), and
   where it is less than half-way to its colour the nearest-colour step gives it to the
   background: the outline breaks. Follow such a line from its solid part: a pixel joins
   colour j when it is partly that colour (a quarter or more of the way from its own colour),
   it is the crest of a ridge (both sides are less so), and it connects to colour j. */
function followFaintLines(labels, img, W, H, mmpx, C, fabric) {
  const N = W * H, r = Math.max(2, Math.round(0.22 / mmpx));
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let j = 0; j < C.length; j++) {
    if (fabric[j]) continue;
    const cand = new Uint8Array(N);
    let any = false;
    const tOf = (i, base, ab, L2) => {
      const a0 = img[i * 3] - base[0], a1 = img[i * 3 + 1] - base[1], a2 = img[i * 3 + 2] - base[2];
      return (ab[0] * a0 + ab[1] * a1 + ab[2] * a2) / L2;
    };
    for (let y = r; y < H - r; y++) for (let x = r; x < W - r; x++) {
      const i = y * W + x, L0 = labels[i];
      if (L0 < 0 || L0 === j) continue;
      const base = C[L0], ab = [C[j][0] - base[0], C[j][1] - base[1], C[j][2] - base[2]];
      const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      if (L2 < 3600) continue;
      const t = tOf(i, base, ab, L2);
      if (t < 0.22) continue;
      const a0 = img[i * 3] - base[0] - t * ab[0], a1 = img[i * 3 + 1] - base[1] - t * ab[1], a2 = img[i * 3 + 2] - base[2] - t * ab[2];
      if (Math.hypot(a0, a1, a2) > Math.max(30, 0.25 * Math.sqrt(L2))) continue;
      for (const [dx, dy] of dirs) {
        const p = i + (dy * W + dx) * r, q = i - (dy * W + dx) * r;
        if (labels[p] === j || labels[q] === j) continue;
        const need = Math.max(0.08, 0.4 * t);
        if (t - tOf(p, base, ab, L2) >= need && t - tOf(q, base, ab, L2) >= need) { cand[i] = 1; any = true; break; }
      }
    }
    if (!any) continue;
    // grow from colour j through the candidates
    const stack = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!cand[i]) continue;
      for (let dy = -1, hit = false; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1; dx++) if (labels[i + dy * W + dx] === j) { stack.push(i); hit = true; break; }
    }
    for (const i of stack) { cand[i] = 0; labels[i] = j; }
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const n = yy * W + xx;
        if (cand[n]) { cand[n] = 0; labels[n] = j; stack.push(n); }
      }
    }
  }
}

/* The fringe cleanup drops parts of a colour thinner than ~0.4 mm. That's right for a
   soft-edge sliver squeezed between two other colours, but wrong for a thin line on the
   background or a thin gap between two shapes of one colour: those touch just one other
   colour. Put such parts back into kept (in place). */
function protectThin(M, kept, labels, j, W, H, minCount, isFabric, C, img) {
  const N = W * H, thin = new Uint8Array(N);
  let any = false;
  for (let i = 0; i < N; i++) if (M[i] && !kept[i]) { thin[i] = 1; any = true; }
  if (!any) return;
  const { lab, comps } = labelComponents(thin, W, H);
  // size is judged on the whole connected part of this colour: a thin line is cut by the
  // opening into many short pieces, each too small on its own
  const whole = labelComponents(M, W, H), size = new Float64Array(comps.length + 1);
  const touch = new Map(), attached = new Uint8Array(comps.length + 1), sum = new Float64Array((comps.length + 1) * 3);
  for (let i = 0; i < N; i++) {
    if (!thin[i]) continue;
    const x = i % W, y = (i / W) | 0, id = lab[i];
    if (!size[id]) size[id] = whole.comps[whole.lab[i] - 1].count;
    if (img) for (let c = 0; c < 3; c++) sum[id * 3 + c] += img[i * 3 + c];
    for (const n of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (n >= 0 && kept[n]) attached[id] = 1;
      if (n < 0 || M[n]) continue;
      let set = touch.get(id);
      if (!set) touch.set(id, set = new Set());
      set.add(labels[n]);
    }
  }
  // a thin gap of fabric only counts when it opens onto a wider fabric area (a slit between
  // feathers); an isolated sliver of the background colour inside a shape is a highlight,
  // and leaving it out would make a hole
  // between two or more colours it's an outline unless its colour sits between theirs (a soft
  // edge). Judge by the picture's own pixels there, not the colour they were matched to: the
  // blend of yellow and black can be nearest to red, and is still a soft edge
  const between = (S, id) => {
    const L = [...S].filter(v => v >= 0);
    const n = (comps[id - 1] && comps[id - 1].count) || 1;
    const X = img ? [sum[id * 3] / n, sum[id * 3 + 1] / n, sum[id * 3 + 2] / n] : C[j];
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const P = C[L[a]], Q = C[L[b]];
      const ab = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], ax = [X[0] - P[0], X[1] - P[1], X[2] - P[2]];
      const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
      const t = (ab[0] * ax[0] + ab[1] * ax[1] + ab[2] * ax[2]) / L2;
      if (t > 0.05 && t < 0.95 && Math.hypot(ax[0] - t * ab[0], ax[1] - t * ab[1], ax[2] - t * ab[2]) < Math.max(35, 0.3 * Math.sqrt(L2))) return true;
    }
    return false;
  };
  const keep = new Set(comps.filter(c => {
    if (size[c.id] < minCount) return false;
    const S = touch.get(c.id) || new Set();
    if (S.size === 1) return !isFabric || attached[c.id];
    return !isFabric && !!C && !between(S, c.id);
  }).map(c => c.id));
  if (!keep.size) return;
  for (let i = 0; i < N; i++) if (thin[i] && keep.has(lab[i])) kept[i] = 1;
}

/* Remove areas: the background that touches the picture's edge (opts.removeEdge) and any
   areas the person tapped (opts.seeds, as [u, v] fractions of width and height).
   A removed area is the whole connected patch of one colour; it becomes transparent. */
function applyRemovals(labels, W, H, opts) {
  if (!opts) return -1;
  const N = W * H, q = new Int32Array(N);
  const flood = (seeds, L) => {
    let h = 0, t = 0;
    for (const i of seeds) if (labels[i] === L) { labels[i] = -1; q[t++] = i; }
    while (h < t) {
      const i = q[h++], x = i % W, y = (i / W) | 0;
      if (x > 0 && labels[i - 1] === L) { labels[i - 1] = -1; q[t++] = i - 1; }
      if (x < W - 1 && labels[i + 1] === L) { labels[i + 1] = -1; q[t++] = i + 1; }
      if (y > 0 && labels[i - W] === L) { labels[i - W] = -1; q[t++] = i - W; }
      if (y < H - 1 && labels[i + W] === L) { labels[i + W] = -1; q[t++] = i + W; }
    }
  };
  let edgeLabel = -1;
  if (opts.removeEdge) {
    const border = [];
    for (let x = 0; x < W; x++) { border.push(x, (H - 1) * W + x); }
    for (let y = 1; y < H - 1; y++) { border.push(y * W, y * W + W - 1); }
    const cnt = new Map();
    for (const i of border) if (labels[i] >= 0) cnt.set(labels[i], (cnt.get(labels[i]) || 0) + 1);
    let best = -1, bc = 0;
    for (const [L, c] of cnt) if (c > bc) { bc = c; best = L; }
    if (best >= 0 && bc >= 0.3 * border.length) { edgeLabel = best; flood(border.filter(i => labels[i] === best), best); }
  }
  // opts.edgeOf: remove that colour where it touches the picture's edge (the canvas border or a
  // transparent area around a rotated picture), keeping it where it sits inside the design
  if (opts.edgeOf != null && opts.edgeOf >= 0) {
    const L = opts.edgeOf, seeds = [];
    for (let i = 0; i < N; i++) {
      if (labels[i] !== L) continue;
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || labels[i - 1] === -1 || labels[i + 1] === -1 || labels[i - W] === -1 || labels[i + W] === -1) seeds.push(i);
    }
    flood(seeds, L);
  }
  for (const [u, v] of opts.seeds || []) {
    const x = Math.max(0, Math.min(W - 1, Math.round(u * (W - 1)))), y = Math.max(0, Math.min(H - 1, Math.round(v * (H - 1))));
    const i = y * W + x;
    if (labels[i] >= 0) flood([i], labels[i]);
  }
  return edgeLabel;
}

/* Lines thinner than minMM can't be sewn: they break up or vanish. Thicken them to
   about minMM, growing only into fabric (never over another stitched colour). Wide
   shapes keep their outline; only genuinely thin parts (lines, small dots, tips) grow. */
function boldThinLines(labels, W, H, mmpx, stitched, minMM, protect) {
  const r = minMM / 2 / mmpx;
  if (!(r >= 1)) return 0;
  const N = W * H;
  let grown = 0;
  for (const L of stitched) {
    const M = new Uint8Array(N);
    let cnt = 0;
    for (let i = 0; i < N; i++) if (labels[i] === L) { M[i] = 1; cnt++; }
    if (!cnt) continue;
    const D = distIn(M, W, H);
    const nearWide = dilate(openMask(M, W, H, r, D), W, H, 0.6 * r);
    // centre line of the thin parts: local maxima of the distance to the edge
    const seeds = new Uint8Array(N);
    let ns = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, d = D[i];
      if (!M[i] || d >= r || nearWide[i]) continue;
      let top = true;
      for (let dy = -1; dy <= 1 && top; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if ((dx || dy) && xx >= 0 && yy >= 0 && xx < W && yy < H && D[yy * W + xx] > d) { top = false; break; }
      }
      if (top) { seeds[i] = 1; ns++; }
    }
    if (!ns) continue;
    const grow = dilate(seeds, W, H, r);
    for (let i = 0; i < N; i++) if (grow[i] && !stitched.has(labels[i]) && !(protect && protect[i])) { labels[i] = L; grown++; }
  }
  return grown;
}

/* Detail mode: open narrow gaps of fabric to about 0.7 mm by trimming the wide shapes
   beside them (never a thin line), then thicken thin lines to minMM without filling
   those gaps back in. */
function refineDetail(labels, W, H, mmpx, stitched, minMM) {
  const N = W * H, B = new Uint8Array(N);
  let hasB = false;
  for (let i = 0; i < N; i++) if (!stitched.has(labels[i])) { B[i] = 1; hasB = true; }
  if (hasB) {
    const rg = 0.35 / mmpx, D = distIn(B, W, H);
    const nearWide = dilate(openMask(B, W, H, rg, D), W, H, 0.6 * rg);
    const seeds = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, d = D[i];
      if (!B[i] || d >= rg || nearWide[i]) continue;
      let top = true;
      for (let dy = -1; dy <= 1 && top; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if ((dx || dy) && xx >= 0 && yy >= 0 && xx < W && yy < H && D[yy * W + xx] > d) { top = false; break; }
      }
      if (top) seeds[i] = 1;
    }
    const S = new Uint8Array(N);
    for (let i = 0; i < N; i++) S[i] = B[i] ? 0 : 1;
    const wideS = openMask(S, W, H, 0.5 / mmpx);
    const widen = dilate(seeds, W, H, rg);
    for (let i = 0; i < N; i++) if (widen[i] && !B[i] && wideS[i]) { labels[i] = -1; B[i] = 1; }
  }
  const protect = hasB ? andNot(B, openMask(B, W, H, 0.45 / mmpx)) : null;
  boldThinLines(labels, W, H, mmpx, stitched, minMM, protect);
}

/* Which colours are background: the colour that owns the picture's edge, other colours
   that also cover a good part of the edge (gradients, vignettes), and darker or lighter
   shades of the background that hug the design's edges (drop shadows, glows, the dark
   blue left in narrow gaps). Returns colour indices for analyzeColors' result k. */
function backgroundSet(an, k, rgba, w, h) {
  const r = an.results[k], b = an.border[k];
  if (!r || !b || r.centers.length < 2 || b.transparent >= b.total * 0.5) return [];
  const C = r.centers, n = C.length;
  const m = Math.max(...b.counts);
  if (m <= b.total * 0.3) return [];
  const bg = b.counts.indexOf(m);
  const angle = (p, q) => {
    const a = Math.hypot(...p) || 1, c = Math.hypot(...q) || 1;
    return Math.acos(Math.max(-1, Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (a * c)))) * 180 / Math.PI;
  };
  const chroma = c => Math.max(...c) - Math.min(...c);
  const similar = j => {
    const p = C[j], q = C[bg];
    if (chroma(q) < 30) return chroma(p) < 30 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 150;   // grey/white background: light-to-mid grey shades, not dark outlines
    // same hue, lighter or darker; a darker shade may drift a little more (shadow lines mixed
    // with soft edges). Black or grey outlines are not a shade of a coloured background.
    const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return chroma(p) >= 18 && (angle(p, q) < 14 || (angle(p, q) < 25 && lum(p) < lum(q)));
  };
  const set = new Set([bg]);
  for (let j = 0; j < n; j++) {
    if (j === bg) continue;
    const share = b.counts[j] / b.total;
    if (share >= 0.25 || (share >= 0.05 && similar(j))) set.add(j);
  }
  // shades that hug the design: label the analysis picture and look around each pixel
  const N = w * h, lab = new Int16Array(N);
  for (let i = 0; i < N; i++) {
    if (rgba[i * 4 + 3] < 128) { lab[i] = -1; continue; }
    let bi = 0, bd = Infinity;
    for (let j = 0; j < n; j++) { const d = (rgba[i * 4] - C[j][0]) ** 2 + (rgba[i * 4 + 1] - C[j][1]) ** 2 + (rgba[i * 4 + 2] - C[j][2]) ** 2; if (d < bd) { bd = d; bi = j; } }
    lab[i] = bi;
  }
  const area = new Array(n).fill(0), core = new Array(n).fill(0);
  for (let i = 0; i < N; i++) if (lab[i] >= 0) area[lab[i]]++;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, L = lab[i];
    if (L >= 0 && lab[i - 1] === L && lab[i + 1] === L && lab[i - w] === L && lab[i + w] === L) core[L]++;
  }
  // soft edges are slivers: almost none of their pixels are surrounded by the same colour
  const sliver = j => core[j] / Math.max(1, area[j]) < 0.15;
  const rad = Math.max(3, Math.round(Math.max(w, h) / 70));
  // a near shade of the background (lighting, gradient) is background wherever it is
  for (let j = 0; j < n; j++) if (!set.has(j) && similar(j) && Math.hypot(C[j][0] - C[bg][0], C[j][1] - C[bg][1], C[j][2] - C[bg][2]) < 70) set.add(j);
  // soft edge between a background colour and a design colour (anti-aliasing): sits on the line between them
  const blend = j => {
    for (const g of set) for (let f = 0; f < n; f++) {
      if (f === j || set.has(f)) continue;
      const P = C[g], Q = C[f], X = C[j];
      const ab = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], ax = [X[0] - P[0], X[1] - P[1], X[2] - P[2]];
      const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
      const t = (ab[0] * ax[0] + ab[1] * ax[1] + ab[2] * ax[2]) / L2;
      const off = Math.hypot(ax[0] - t * ab[0], ax[1] - t * ab[1], ax[2] - t * ab[2]);
      if (t > 0.1 && t < 0.9 && off < Math.max(30, 0.25 * Math.sqrt(L2))) return true;
    }
    return false;
  };
  // darker shades (shadows) and soft edges go too: they hug the design's edges, and each
  // patch of them also touches the background (a shadow or a gap opens onto it). Text in a
  // similar colour sitting inside a design shape doesn't touch the background, so it stays.
  // soft edges first (pass 0, 2, ...), then shades (pass 1, 3, ...): a soft edge around dark
  // lettering must not make the lettering look like a shadow hugging the design. Stop after
  // a soft-edge pass and a shade pass in a row add nothing.
  for (let pass = 0, quiet = 0; pass < 10 && quiet < 2; pass++) {
    let more = false;
    const blendPass = pass % 2 === 0;
    for (let j = 0; j < n; j++) {
      // (a colour with a solid patch of its own is real, however many soft edges share its colour)
      const isBlend = sliver(j) && blend(j) && !(r.patch && r.patch[j] >= 6);
      if (isBlend !== blendPass) continue;
      if (set.has(j) || !(similar(j) || isBlend) || !area[j] || area[j] > 0.6 * area[bg]) continue;
      const fg = new Uint8Array(N), bgm = new Uint8Array(N), M = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const L = lab[i];
        if (L === j) M[i] = 1; else if (L >= 0) { if (set.has(L)) bgm[i] = 1; else fg[i] = 1; }
      }
      const near = dilate(fg, w, h, rad);
      let hug = 0;
      for (let i = 0; i < N; i++) if (M[i] && near[i]) hug++;
      if (hug / area[j] < 0.5) continue;
      // a soft edge is safe to drop: its pixels go to the nearest colour that is left
      if (isBlend) { set.add(j); more = true; continue; }
      // thin shading lines in the background's own hue (dark creases between shapes) go too;
      // a solid area in that colour (lettering) has to touch the background as well
      if (core[j] / area[j] < 0.3) { set.add(j); more = true; continue; }
      // real background areas only, not the 1-2 px soft edges that look like background
      const touch = dilate(openMask(bgm, w, h, 1.5), w, h, 1.5);
      const { lab: cl, comps } = labelComponents(M, w, h);
      const hit = new Uint8Array(comps.length + 1);
      for (let i = 0; i < N; i++) if (M[i] && touch[i]) hit[cl[i]] = 1;
      let onBg = 0;
      for (const c of comps) if (hit[c.id]) onBg += c.count;
      if (onBg / area[j] >= 0.5) { set.add(j); more = true; }
    }
    quiet = more ? 0 : quiet + 1;
  }
  return [...set];
}

/* Colours marked merge (left-out shades of the background) are folded into whatever is
   nearest, usually the main background, so thin shadows and soft edges don't become
   slivers of their own that the cleanup then hands to the design. */
/* Where the design sits in the picture: the box around everything that is not background,
   as fractions [x, y, w, h] of the picture, or null when there is no background or the
   design already fills the picture. Lets a small drawing with wide margins use the hoop. */
function contentBox(an, k, rgba, w, h) {
  const r = an.results[k], bd = an.border[k];
  if (!r || !bd || r.centers.length < 2 || bd.transparent >= bd.total * 0.5) return null;
  const m = Math.max(...bd.counts);
  if (m <= bd.total * 0.3) return null;
  const bg = new Set(backgroundSet(an, k, rgba, w, h)); bg.add(bd.counts.indexOf(m));
  const C = r.centers;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (rgba[i + 3] < 128) continue;
    let b = 0, best = Infinity;
    for (let j = 0; j < C.length; j++) { const d = (rgba[i] - C[j][0]) ** 2 + (rgba[i + 1] - C[j][1]) ** 2 + (rgba[i + 2] - C[j][2]) ** 2; if (d < best) { best = d; b = j; } }
    if (bg.has(b)) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const pad = Math.max(2, Math.round(0.02 * Math.max(x1 - x0, y1 - y0)));
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if (bw >= 0.93 * w && bh >= 0.93 * h) return null;
  return [x0 / w, y0 / h, bw / w, bh / h];
}
function mergeSkips(colors) {
  const skip = colors.map(c => !!c.merge && !c.stitch);
  return skip.some(Boolean) && skip.some(v => !v) ? skip : null;
}

/* A logo as a flat, editable layer: stitched colours become their thread colour,
   fabric colours and transparent areas become transparent. Returns RGBA bytes. */
function logoToLayer(rgba, W, H, mmpx, colors, blurPx, removal, opts) {
  // thin lines and gaps are always looked after; "Thicken thin lines" (boldMM) also widens them
  const detail = { srcPx: opts && opts.srcPx || 0, fabric: colors.map(c => !c.stitch), pinned: colors.map(c => !!c.pinned) };
  const labels = labelImage(rgba, W, H, mmpx, colors.map(c => c.rgb), blurPx, mergeSkips(colors), detail);
  applyRemovals(labels, W, H, removal);
  if (opts && opts.boldMM) refineDetail(labels, W, H, mmpx, new Set(colors.map((c, j) => c.stitch ? j : -1).filter(j => j >= 0)), opts.boldMM);
  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const c = labels[i] >= 0 ? colors[labels[i]] : null;
    if (!c || !c.stitch) continue;
    out[i * 4] = (c.thread >> 16) & 255; out[i * 4 + 1] = (c.thread >> 8) & 255; out[i * 4 + 2] = c.thread & 255; out[i * 4 + 3] = 255;
  }
  return out;
}

const debugLabels = { on: false, labels: null };
function digitize(p, progress) {
  const { W, H, mmpx } = p;
  const say = progress || (() => {});
  const N = W * H;
  const stitched = new Set(p.order.filter(j => p.colors[j].stitch));
  let labels;
  if (p.labels) labels = p.labels;                      // one part of a split design
  else {
  say('colors');
  labels = labelImage(p.rgba, W, H, mmpx, p.colors.map(c => c.rgb), p.blurPx, mergeSkips(p.colors), { srcPx: p.srcPx || 0, fabric: p.colors.map(c => !c.stitch), pinned: p.colors.map(c => !!c.pinned) });
  applyRemovals(labels, W, H, { removeEdge: !!p.removeEdge, seeds: p.removeSeeds || [] });

  // 4. keep narrow gaps of fabric open so the stitches don't close them up (in detail
  // mode they open wider, and thin lines are thickened without filling them)
  const B = new Uint8Array(N);
  let hasB = false;
  for (let i = 0; i < N; i++) if (!stitched.has(labels[i])) { B[i] = 1; hasB = true; }
  if (p.boldMM || p.fine) refineDetail(labels, W, H, mmpx, stitched, p.boldMM || 0);
  else if (hasB) {
    const narrow = andNot(B, openMask(B, W, H, 0.5 / mmpx));
    const widen = dilate(narrow, W, H, 0.15 / mmpx);
    for (let i = 0; i < N; i++) if (widen[i] && !B[i]) labels[i] = -1;
  }

  }
  if (debugLabels.on) debugLabels.labels = labels.slice();
  if (p.split && !p.labels) return digitizeSplit(p, labels, stitched, say);
  // 5. digitize each stitched colour
  const b = new Builder();
  const threads = [], used = [];
  const order = p.order.filter(j => stitched.has(j));
  let cur = [0, 0];
  const summary = [];
  order.forEach((j, oi) => {
    say('color ' + (oi + 1) + '/' + order.length);
    const M = new Uint8Array(N);
    let cnt = 0;
    for (let i = 0; i < N; i++) if (labels[i] === j) { M[i] = 1; cnt++; }
    if (!cnt) return;
    const later = new Uint8Array(N);
    for (const k of order.slice(oi + 1)) for (let i = 0; i < N; i++) if (labels[i] === k) later[i] = 1;
    // this colour runs a little way under the colours sewn after it, so no fabric shows
    // between them. Under a thin outline it must stop short of the outline's far edge
    // (allowing for the stitches' own overshoot), or it would peek out the other side
    let R;
    if (p.fine) {
      const dM = distTo(M, W, H, 0.4 / mmpx + 1), dU = distIn(or(M, later), W, H);
      const u = 0.4 / mmpx, marg = ((p.fillPull || 0) + 0.15) / mmpx;
      R = M.slice();
      for (let i = 0; i < N; i++) if (!M[i] && later[i] && dM[i] <= u && dM[i] + marg <= dU[i]) R[i] = 1;
    } else R = or(M, and(dilate(M, W, H, 0.25 / mmpx), later));
    const D = distIn(R, W, H);
    const choice = p.colors[j];
    const satinMax = choice.mode === 'fill' ? 0 : choice.satinMax ?? (choice.mode === 'satin' ? 7 : p.satinMax);
    const half = satinMax / 2 / mmpx;
    const thick = openMask(R, W, H, half, D);
    // the fill's shape comes from rounding the colour off at the satin width, which also
    // rounds off the square end of a wide shape (a leg) and leaves it bare. Finer rounding,
    // kept only where it joins the wide part, gives those corners back without taking in
    // the thin lines attached to it
    let fillCore = thick;
    if (p.fine) fillCore = or(thick, and(openMask(R, W, H, half * 0.45, D), dilate(thick, W, H, half)));
    const fillMask = and(dilate(fillCore, W, H, 0.3 / mmpx), R);
    const inner = erode(thick, W, H, 0.4 / mmpx);
    const sk = thin(R, W, H);
    const narrowSk = new Uint8Array(N);
    let nCount = 0;
    for (let i = 0; i < N; i++) if (sk[i] && 2 * D[i] * mmpx < satinMax && !inner[i]) { narrowSk[i] = 1; nCount++; }

    const saved = { n:b.cmds.length, cur:b.cur, prev:b.prev, needTie:b.needTie, trims:b.trims, hidden:b.hidden, travel:b.travel };
    if (threads.length) b.colorChange();
    threads.push(p.colors[j].thread);
    used.push(j);
    // travel map: 2 = under a later colour (hidden), 1 = this colour, 0 = not allowed
    const tm = new Uint8Array(N);
    const laterIn = erode(later, W, H, 0.15 / mmpx);
    for (let i = 0; i < N; i++) tm[i] = laterIn[i] ? 2 : (R[i] ? 1 : 0);
    b.travel = { mask: tm, W, H, mmpx };
    let st0 = b.cmds.length;
    if (nCount) {
      const blocks = networkBlocks(narrowSk, D, W, H, mmpx, { tips: true, pruneMM: 1.2, minW: p.fine ? 0.35 : 0.9, runMax: p.fine ? (p.fineSatin ? 0.30 : 0.5) : 0, thread: p.fine ? 0.35 : 0, maxW: satinMax, bean: p.bean || choice.mode === 'bean', extraW: 0, pull: p.pull === undefined ? 0.2 : p.pull, satinSpacing: p.satinSpacing || 0.4, underlay: choice.underlay || p.underlay || 'normal' });
      const r = orderNetworks(blocks, cur);
      for (const s of r.seqs) b.points(s);
      if (r.seqs.length) cur = b.cur;
    }
    // parts that neither the fill nor a satin column reaches: a small round part (an eye, a
    // dot, the tittle of an i) whose centre line is only a point, or a short lobe on the edge
    // of a filled shape whose centre line is a stub that gets pruned. Fill them instead of
    // losing them.
    {
      const cover = fillMask.slice();
      if (nCount) for (const [, , path] of pruneByWidth(skeletonGraph(narrowSk, W, H).edges, D, mmpx, 1.2)) for (const q of path) {
        const rr = Math.ceil(D[q] + 1.5), qx = q % W, qy = (q / W) | 0, r2 = (D[q] + 1.5) ** 2;
        for (let dy = -rr; dy <= rr; dy++) { const yy = qy + dy; if (yy < 0 || yy >= H) continue; for (let dx = -rr; dx <= rr; dx++) { const xx = qx + dx; if (xx >= 0 && xx < W && dx * dx + dy * dy <= r2) cover[yy * W + xx] = 1; } }
      }
      const rest = andNot(R, cover);
      const rc = labelComponents(rest, W, H);
      if (rc.comps.length) {
        const whole = labelComponents(R, W, H), busy = new Uint8Array(whole.comps.length + 2), onFill = new Uint8Array(rc.comps.length + 2);
        for (let i = 0; i < N; i++) if (R[i] && cover[i]) busy[whole.lab[i]] = 1;
        for (let i = 0; i < N; i++) {
          if (!rest[i]) continue;
          const x = i % W, y = (i / W) | 0;
          if ((x > 0 && fillMask[i - 1]) || (x < W - 1 && fillMask[i + 1]) || (y > 0 && fillMask[i - W]) || (y < H - 1 && fillMask[i + W])) onFill[rc.lab[i]] = 1;
        }
        // how wide each leftover patch is: a real corner (the blunt end of a column the satin
        // stops short of) is filled; a sliver along a column's side is not
        const restD = distIn(rest, W, H), restW = new Float32Array(rc.comps.length + 2);
        for (let i = 0; i < N; i++) if (rest[i] && restD[i] > restW[rc.lab[i]]) restW[rc.lab[i]] = restD[i];
        const add = new Set();
        for (const c of rc.comps) {
          const area = c.count * mmpx * mmpx;
          const first = (() => { for (let y = c.miny; y <= c.maxy; y++) for (let x = c.minx; x <= c.maxx; x++) if (rc.lab[y * W + x] === c.id) return y * W + x; return -1; })();
          const alone = first >= 0 && !busy[whole.lab[first]];
          if (p.fine && alone && area > 0.25 && area < 3.5) {
            const px = [];
            for (let y = c.miny; y <= c.maxy; y++) for (let x = c.minx; x <= c.maxx; x++) if (rc.lab[y * W + x] === c.id) px.push(y * W + x);
            b.points(tagK(dotStitches(px, W, mmpx), 'satin')); cur = b.cur;
          } else if ((alone && area > (p.fine ? 0.3 : 0.6)) || (p.fine && onFill[c.id] && area > 0.3) || (p.fine && area > 0.5 && restW[c.id] * mmpx >= 0.3)) add.add(c.id);
        }
        if (add.size) for (let i = 0; i < N; i++) if (rest[i] && add.has(rc.lab[i])) fillMask[i] = 1;
      }
    }
    const { lab, comps } = labelComponents(fillMask, W, H);
    const left = comps.filter(c => c.count * mmpx * mmpx > 0.6);
    while (left.length) {
      left.sort((c1, c2) => boxDist(c1, cur, mmpx) - boxDist(c2, cur, mmpx));
      const c = left.shift();
      const r = fillComponent(fillMask, W, H, c, lab, mmpx, { angle: Number.isFinite(choice.angle) ? choice.angle : p.angle, density: Number.isFinite(choice.density) ? choice.density : p.density, stitchLen: 3.5, pattern: choice.pattern || p.pattern, underlay: choice.underlay || p.underlay || 'normal', pullMM: p.fillPull || 0 }, cur, laterIn);
      b.seq(r.seq);
      cur = b.cur || cur;
    }
    if (!b.cmds.slice(st0).some(c=>c[2]===STITCH)) {
      b.cmds.length=saved.n; b.cur=saved.cur; b.prev=saved.prev; b.needTie=saved.needTie; b.trims=saved.trims; b.hidden=saved.hidden; b.travel=saved.travel; threads.pop(); used.pop(); cur=b.cur || [0,0];
    } else summary.push({ color: j, commands: b.cmds.length - st0 });
  });
  if (b.cmds.length) b.end();
  // basting box: a running stitch around everything, sewn first in its own colour stop,
  // to hold fabric and stabilizer together; it is pulled out afterwards
  let basted = false;
  if ((p.basting || p.marks) && b.cmds.length) {
    const bb = new Builder();
    if (p.basting) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const c of b.cmds) if (c[2] === STITCH) { x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]); }
      const m = 2.5;
      x0 -= m; y0 -= m; x1 += m; y1 += m;
      bb.points(tagK(runPath([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], 4.0), 'basting'));
    }
    // placement lines for one part of a split design: two basting lines down the sides of
    // its sewing field. They make the part's outline exactly that field, so the machine
    // (which centres a design on its outline) puts the part exactly where it belongs; the
    // lines of one part lie on the same track as the next part's, a check that it lines up
    if (p.marks) {
      const { cx, cy, half } = p.marks;
      bb.points(tagK(runPath([[cx - half, cy - half], [cx - half, cy + half]], 4.0), 'basting'));
      bb.points(tagK(runPath([[cx + half, cy + half], [cx + half, cy - half]], 4.0), 'basting'));
    }
    bb.colorChange();
    b.cmds = bb.cmds.concat(b.cmds);
    threads.unshift(0xa8a8a8); used.unshift(-1);
    basted = true;
  }
  const res = finish(b, threads, summary);
  res.colorsUsed = used;
  res.basting = basted;
  if (p.coverage && !p.split && !p.marks) {
 res.coverage=coverageEstimate(res,labels,W,H,mmpx,stitched);
 if(p.rgba && p.colors.every(c=>Array.isArray(c.rgb))) {
 const reference=new Int16Array(N).fill(-1);
 for(let k=0;k<N;k++){if(p.rgba[k*4+3]<128)continue;let best=-1,bd=Infinity;for(let j=0;j<p.colors.length;j++){const c=p.colors[j].rgb,ds=(p.rgba[k*4]-c[0])**2+(p.rgba[k*4+1]-c[1])**2+(p.rgba[k*4+2]-c[2])**2;if(ds<bd){bd=ds;best=j;}}reference[k]=best;}
 applyRemovals(reference,W,H,{removeEdge:!!p.removeEdge,seeds:p.removeSeeds||[]});res.originalCoverage=coverageEstimate(res,reference,W,H,mmpx,stitched);
 }} 
  return res;
}
/* A design taller than the 4x4 field, split for a multi-position hoop (Brother SA434:
   100 x 172 mm, three positions 36 mm apart, each a 100 x 100 field). The design sits in
   the middle of the hoop. It is cut into the fewest parts that fit the positions, along
   lines that go around the shapes where they can (through empty fabric) and straight
   across where they must, and each part is digitized on its own. Each part gets placement
   lines (see digitize) so the machine puts it in the right spot. */
function digitizeSplit(p, labels, stitched, say) {
  const { W, H, mmpx } = p, N = W * H;
  const sp = p.split, sep = sp.sep || 36, field = sp.field || 100, half = field / 2 - 2.5, room = field / 2 - 5;
  const cx = W * mmpx / 2, cy = H * mmpx / 2;
  let top = H, bot = -1, left = W, right = -1;
  for (let i = 0; i < N; i++) if (stitched.has(labels[i])) { const y = (i / W) | 0, x = i % W; if (y < top) top = y; if (y > bot) bot = y; if (x < left) left = x; if (x > right) right = x; }
  // the placement lines run down the sides of each field, so the design stays inside them
  if (bot >= 0 && (left * mmpx < cx - room - 0.5 || (right + 1) * mmpx > cx + room + 0.5)) return { error: 'tooWide', cmds: [], threads: [], stitches: 0 };
  if (bot < 0) return digitize(Object.assign({}, p, { labels, split: null }), say);
  const y0 = top * mmpx - cy, y1 = (bot + 1) * mmpx - cy;          // design extent, mm from hoop centre
  // where to cut: a path across the picture inside the band [a, b] (mm from hoop centre)
  // that crosses the fewest stitches
  const seam = (a, b) => {
    const r0 = Math.max(0, Math.ceil((cy + a) / mmpx)), r1 = Math.min(H - 1, Math.floor((cy + b) / mmpx));
    if (r1 < r0) return null;
    const R = r1 - r0 + 1, cost = new Float64Array(R), prev = new Int32Array(R * W), next = new Float64Array(R);
    const at = (r, x) => stitched.has(labels[(r0 + r) * W + x]) ? 1 : 0;
    for (let r = 0; r < R; r++) cost[r] = at(r, 0) + 1e-3 * Math.abs(r - R / 2);
    for (let x = 1; x < W; x++) {
      for (let r = 0; r < R; r++) {
        let best = cost[r], br = r;
        if (r > 0 && cost[r - 1] + 0.02 < best) { best = cost[r - 1] + 0.02; br = r - 1; }
        if (r < R - 1 && cost[r + 1] + 0.02 < best) { best = cost[r + 1] + 0.02; br = r + 1; }
        next[r] = best + at(r, x); prev[x * R + r] = br;
      }
      cost.set(next);
    }
    let r = 0;
    for (let k = 1; k < R; k++) if (cost[k] < cost[r]) r = k;
    const total = cost[r], path = new Int32Array(W);
    for (let x = W - 1; x >= 0; x--) { path[x] = r0 + r; if (x) r = prev[x * R + r]; }
    return { path, cost: total * mmpx };            // about mm of stitching cut through
  };
  // which hoop positions and cuts: two positions if they reach the whole design; all three
  // give more room to cut around shapes, for one more move of the hoop
  const pos = [-sep, 0, sep];
  const plans = [];
  if (y0 >= -room && y1 <= room) plans.push({ use: [1], seams: [], cost: 0 });
  else {
    const fits = ids => y0 >= pos[ids[0]] - room && y1 <= pos[ids[ids.length - 1]] + room;
    for (const ids of [[0, 1], [1, 2], [0, 2], [0, 1, 2]]) {
      if (!fits(ids)) continue;
      const seams = [];
      let ok = true;
      for (let k = 0; k + 1 < ids.length; k++) {
        let a = pos[ids[k + 1]] - room, b = pos[ids[k]] + room;
        if (ids.length === 3) { if (k === 0) b = Math.min(b, -1); else a = Math.max(a, 1); }
        a = Math.max(a, y0 + 1); b = Math.min(b, y1 - 1);
        const s = seam(a, b);
        if (!s) { ok = false; break; }
        seams.push(s);
      }
      if (ok) plans.push({ use: ids, seams, cost: seams.reduce((t, s) => t + s.cost, 0) + 15 * (ids.length - 2) });
    }
  }
  if (!plans.length) return { error: 'tooTall', cmds: [], threads: [], stitches: 0 };
  plans.sort((a, b) => a.cost - b.cost);
  const plan = plans[0];
  const ov = Math.max(1, Math.round(0.3 / mmpx));                 // parts overlap by about 0.6 mm at a cut
  const parts = [], all = new Builder(), allThreads = [], allUsed = [], summary = [];
  plan.use.forEach((pi, k) => {
    say('part ' + (k + 1) + '/' + plan.use.length);
    const L = new Int16Array(labels);
    const up = k > 0 ? plan.seams[k - 1].path : null, dn = k < plan.seams.length ? plan.seams[k].path : null;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if ((up && y < up[x] - ov) || (dn && y > dn[x] + ov)) L[y * W + x] = -1;
    }
    const r = digitize(Object.assign({}, p, { labels: L, split: null, marks: plan.use.length > 1 ? { cx, cy: cy + pos[pi], half } : null }), say);
    parts.push({ cmds: r.cmds, threads: r.threads, stitches: r.stitches, colorsUsed: r.colorsUsed, position: ['top', 'middle', 'bottom'][pi], offset: r.offset, width: r.width, height: r.height });
    // the whole design for the preview: every part in place, one after the other
    for (const c of r.cmds) if (c[2] !== END) all.cmds.push([c[0] / 10 + r.offset[0], c[1] / 10 + r.offset[1], c[2], c[3]]);
    const last = all.cmds[all.cmds.length - 1];
    if (last) all.cmds.push([last[0], last[1], k < plan.use.length - 1 ? COLOR_CHANGE : END]);
    allThreads.push(...r.threads); allUsed.push(...r.colorsUsed);
    summary.push(...(r.summary || []));
  });
  const res = finish(all, allThreads, summary);
  res.colorsUsed = allUsed;
  res.basting = plan.use.length > 1 || !!p.basting;
  res.parts = parts;
  res.hoopCenter = [cx, cy];
  res.cuts = plan.seams.map(s => Array.from(s.path, (y, x) => [x * mmpx, y * mmpx]));
  return res;
}
function boxDist(c, p, mmpx) {
  const x = p[0] / mmpx, y = p[1] / mmpx;
  const dx = Math.max(c.minx - x, 0, x - c.maxx), dy = Math.max(c.miny - y, 0, y - c.maxy);
  return Math.hypot(dx, dy);
}
function boxBlur3(src, W, H, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[(y * W + Math.min(W - 1, Math.max(0, x))) * 3 + c];
    for (let x = 0; x < W; x++) {
      tmp[(y * W + x) * 3 + c] = acc / n;
      const xo = Math.max(0, x - r), xi = Math.min(W - 1, x + r + 1);
      acc += src[(y * W + xi) * 3 + c] - src[(y * W + xo) * 3 + c];
    }
  }
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[(Math.min(H - 1, Math.max(0, y)) * W + x) * 3 + c];
    for (let y = 0; y < H; y++) {
      out[(y * W + x) * 3 + c] = acc / n;
      const yo = Math.max(0, y - r), yi = Math.min(H - 1, y + r + 1);
      acc += tmp[(yi * W + x) * 3 + c] - tmp[(yo * W + x) * 3 + c];
    }
  }
  return out;
}
function propagateLabels(labels, un, W, H) {
  const N = W * H, q = new Int32Array(N);
  let h = 0, t = 0;
  for (let i = 0; i < N; i++) {
    if (un[i]) continue;
    const x = i % W, y = (i / W) | 0;
    if ((x > 0 && un[i - 1]) || (x < W - 1 && un[i + 1]) || (y > 0 && un[i - W]) || (y < H - 1 && un[i + W])) q[t++] = i;
  }
  while (h < t) {
    const i = q[h++];
    const x = i % W, y = (i / W) | 0;
    const nb = [];
    if (x > 0) nb.push(i - 1); if (x < W - 1) nb.push(i + 1); if (y > 0) nb.push(i - W); if (y < H - 1) nb.push(i + W);
    for (const j of nb) if (un[j]) { un[j] = 0; labels[j] = labels[i]; q[t++] = j; }
  }
}

/* shift so every coordinate is >= 0 (Brother machines treat the start point as the
   design's top-left corner), convert to 0.1 mm integers, count things */
function finish(b, threads, summary) {
  let minx = Infinity, miny = Infinity;
  for (const c of b.cmds) { if (c[0] < minx) minx = c[0]; if (c[1] < miny) miny = c[1]; }
  if (!isFinite(minx)) { minx = 0; miny = 0; }
  const cmds = b.cmds.map(c => c[3] ? [Math.round((c[0] - minx) * 10), Math.round((c[1] - miny) * 10), c[2], c[3]] : [Math.round((c[0] - minx) * 10), Math.round((c[1] - miny) * 10), c[2]]);
  let maxx = 0, maxy = 0, stitches = 0, colorChanges = 0, jumps = 0;
  for (const c of cmds) {
    if (c[0] > maxx) maxx = c[0]; if (c[1] > maxy) maxy = c[1];
    if (c[2] === STITCH) stitches++; else if (c[2] === COLOR_CHANGE) colorChanges++; else if (c[2] === JUMP) jumps++;
  }
  return { cmds, threads, width: maxx / 10, height: maxy / 10, stitches, colorChanges, trims: b.trims, jumps, summary, offset: [minx, miny] };
}

/* ------------------------------------------------------------ PES / PEC writer
   Port of pyembroidery's PES v1 + PEC writer (the format your Brother machine read). */
const PEC_PALETTE = [null, 0x0e1f7c, 0x0a55a3, 0x008777, 0x4b6baf, 0xed171f, 0xd15c00, 0x913697, 0xe49acb, 0x915fac, 0x9ed67d, 0xe8a900, 0xfeba35, 0xffff00, 0x70bc1f, 0xba9800, 0xa8a8a8, 0x7d6f00, 0xffffb3, 0x4f5556, 0x000000, 0x0b3d91, 0x770176, 0x293133, 0x2a1301, 0xf64a8a, 0xb27624, 0xfcbbc5, 0xfe370f, 0xf0f0f0, 0x6a1c8a, 0xa8ddc4, 0x2584bb, 0xfeb343, 0xfff36b, 0xd0a660, 0xd15400, 0x66ba49, 0x134a46, 0x878787, 0xd8ccc6, 0x435607, 0xfdd9de, 0xf993bc, 0x003822, 0xb2afd4, 0x686ab0, 0xefe3b9, 0xf73866, 0xb54b64, 0x132b1a, 0xc70156, 0xfe9e32, 0xa8deeb, 0x00673e, 0x4e2990, 0x2f7e20, 0xffcccc, 0xffd911, 0x095ba6, 0xf0f970, 0xe3f35b, 0xff9900, 0xfff08d, 0xffc8c8];
const PEC_NAMES = [null, 'Prussian Blue', 'Blue', 'Teal Green', 'Cornflower Blue', 'Red', 'Reddish Brown', 'Magenta', 'Light Lilac', 'Lilac', 'Mint Green', 'Deep Gold', 'Orange', 'Yellow', 'Lime Green', 'Brass', 'Silver', 'Russet Brown', 'Cream Brown', 'Pewter', 'Black', 'Ultramarine', 'Royal Purple', 'Dark Gray', 'Dark Brown', 'Deep Rose', 'Light Brown', 'Salmon Pink', 'Vermilion', 'White', 'Violet', 'Seacrest', 'Sky Blue', 'Pumpkin', 'Cream Yellow', 'Khaki', 'Clay Brown', 'Leaf Green', 'Peacock Blue', 'Gray', 'Warm Gray', 'Dark Olive', 'Flesh Pink', 'Pink', 'Deep Green', 'Lavender', 'Wisteria Violet', 'Beige', 'Carmine', 'Amber Red', 'Olive Green', 'Dark Fuchsia', 'Tangerine', 'Light Blue', 'Emerald Green', 'Purple', 'Moss Green', 'Flesh Pink', 'Harvest Gold', 'Electric Blue', 'Lemon Yellow', 'Fresh Green', 'Orange', 'Cream Yellow', 'Applique'];
function colorDist(c1, c2) {
  const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
  const r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
  const rm = Math.round((r1 + r2) / 2);
  const r = r1 - r2, g = g1 - g2, b = b1 - b2;
  return (((512 + rm) * r * r) >> 8) + 4 * g * g + (((767 - rm) * b * b) >> 8);
}
function nearestIndex(color, values) {
  let best = null, bd = Infinity;
  values.forEach((t, i) => { if (t === null || t === undefined) return; const d = colorDist(color, t); if (d <= bd) { bd = d; best = i; } });
  return best;
}
function brotherName(color) { return PEC_NAMES[nearestIndex(color, PEC_PALETTE)]; }
function pecThreadIndices(threads) {
  const pal = PEC_PALETTE.slice(), assigned = new Map();
  for (const t of threads) {
    if (assigned.has(t)) continue;
    let idx = nearestIndex(t, pal);
    if (idx === null) idx = nearestIndex(t, PEC_PALETTE);
    else pal[idx] = null;
    assigned.set(t, idx);
  }
  return threads.map(t => assigned.get(t));
}
function exportThreadNames(threads) { return pecThreadIndices(threads).map(i => PEC_NAMES[i]); }

// Validate the FINAL machine commands, not the nominal image size.
// Dimensions are in 0.1 mm in finished results. For a multi-position hoop,
// every exported part must fit a 100 mm field independently.
function inspectDesign(result, width, height) {
  const errors = new Set(), warnings = new Set();
  let stitches = 0, threadMM = 0, short = 0, jumps = 0;
  const parts = result && result.parts && result.parts.length ? result.parts.map(p => p.res || p) : [result];
  for (const part of parts) {
    if (!part || part.error || !part.cmds || !part.cmds.some(c => c[2] === STITCH)) { errors.add('empty'); continue; }
    const split=!!(result.parts&&result.parts.length); const maxW = split ? 100 : width, maxH = split ? 100 : height;
    const ext = bounds(part.cmds);
    if (ext[2] - ext[0] > maxW * 10 + 1e-6 || ext[3] - ext[1] > maxH * 10 + 1e-6) errors.add('size');
    if (part.cmds[part.cmds.length-1][2] !== END) errors.add('commands');
    let prev = [0,0], changes = 0, block = 0, sections = 0, kind = -1, colorStitches = 0;
    for (const c of part.cmds) {
      if (!Number.isInteger(c[0]) || !Number.isInteger(c[1]) || ![STITCH,JUMP,TRIM,END,COLOR_CHANGE].includes(c[2])) errors.add('commands');
      const dx = c[0]-prev[0], dy = c[1]-prev[1], len = Math.hypot(dx,dy)/10;
      if (c[2] === STITCH || c[2] === JUMP) {
        if (dx < -2048 || dx > 2047 || dy < -2048 || dy > 2047) errors.add('movement');
        if (c[2] === STITCH) { stitches++; colorStitches++; threadMM += len; if (len > 12) errors.add('movement'); if (len > 0 && len < 0.3 && c[3] !== 'tie') short++; }
        else jumps++;
      }
      if (c[2] === COLOR_CHANGE) { if (!colorStitches) errors.add('format'); colorStitches=0; changes++; }
      if (c[2] !== kind) { kind = c[2]; block = 0; if (kind === STITCH || kind === JUMP) sections++; }
      if (c[2] === STITCH && ++block > 65535) errors.add('format');
      prev = c;
    }
    if (!colorStitches || sections > 65535 || !part.threads || part.threads.length > 255 || part.threads.length !== changes + 1 || part.threads.some(t=>!Number.isInteger(t)||t<0||t>0xffffff)) errors.add('format');
  }
  if (short > 20 && short > stitches * 0.02) warnings.add('short');
  if (result && result.parts && result.parts.length) warnings.add('multi');
  return { ok: errors.size === 0, errors: [...errors], warnings: [...warnings], stitches, jumps, threadMM, short };
}

class ByteWriter {
  constructor() { this.buf = new Uint8Array(1 << 16); this.pos = 0; }
  ensure(n) { if (this.pos + n > this.buf.length) { let L = this.buf.length; while (this.pos + n > L) L *= 2; const nb = new Uint8Array(L); nb.set(this.buf); this.buf = nb; } }
  u8(v) { this.ensure(1); this.buf[this.pos++] = v & 255; }
  bytes(arr) { this.ensure(arr.length); for (const v of arr) this.buf[this.pos++] = v & 255; }
  u16(v) { this.u8(v); this.u8(v >> 8); }
  u24(v) { this.u8(v); this.u8(v >> 8); this.u8(v >> 16); }
  u32(v) { this.u8(v); this.u8(v >> 8); this.u8(v >> 16); this.u8(v >>> 24); }
  f32(v) { const b = new Uint8Array(new Float32Array([v]).buffer); this.bytes(b); }
  str(s) { for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); }
  patch16(at, v) { this.buf[at] = v & 255; this.buf[at + 1] = (v >> 8) & 255; }
  patch24(at, v) { this.buf[at] = v & 255; this.buf[at + 1] = (v >> 8) & 255; this.buf[at + 2] = (v >> 16) & 255; }
  patch32(at, v) { this.patch16(at, v & 0xffff); this.patch16(at + 2, (v >>> 16) & 0xffff); }
  result() { return this.buf.slice(0, this.pos); }
}
const PEC_BLANK = [0, 0, 0, 0, 0, 0, 240, 255, 255, 255, 255, 15, 8, 0, 0, 0, 0, 16, 4, 0, 0, 0, 0, 32].concat(
  [].concat(...Array(30).fill([2, 0, 0, 0, 0, 64])), [4, 0, 0, 0, 0, 32, 8, 0, 0, 0, 0, 16, 240, 255, 255, 255, 255, 15, 0, 0, 0, 0, 0, 0]);

function bounds(cmds) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const s of cmds) { if (s[0] > c) c = s[0]; if (s[0] < a) a = s[0]; if (s[1] > d) d = s[1]; if (s[1] < b) b = s[1]; }
  return [a, b, c, d];
}
function drawScaled(ext, pts, g, stride, buffer) {
  if (buffer === undefined) buffer = 5;
  let dw = ext[2] - ext[0], dh = ext[3] - ext[1];
  if (dw === 0) dw = 1; if (dh === 0) dh = 1;
  const gw = stride * 8, gh = g.length / stride;
  const scale = Math.min((gw - buffer) / dw, (gh - buffer) / dh);
  const cx = (ext[2] + ext[0]) / 2, cy = (ext[3] + ext[1]) / 2;
  const tx = -cx * scale + gw / 2, ty = -cy * scale + gh / 2;
  for (const p of pts) {
    const x = Math.floor(p[0] * scale + tx), y = Math.floor(p[1] * scale + ty);
    let idx = y * stride + Math.trunc(x / 8);
    if (idx < 0) idx += g.length;
    if (idx < 0 || idx >= g.length) continue;
    g[idx] |= 1 << (((x % 8) + 8) % 8);
  }
}
function pecValue(w, v, long, flag) {
  if (!long && -64 < v && v < 63) w.u8(v & 0x7f);
  else { v &= 0x0fff; v |= 0x8000; v |= flag << 8; w.u8((v >> 8) & 255); w.u8(v & 255); }
}
function pecEncode(w, cmds) {
  let colorTwo = true, jumping = true, init = true, xx = 0, yy = 0;
  for (const [x, y, c] of cmds) {
    const dx = x - xx, dy = y - yy;
    xx += dx; yy += dy;
    if (c === STITCH) {
      if (jumping) { if (dx !== 0 && dy !== 0) { pecValue(w, 0); pecValue(w, 0); } jumping = false; }
      pecValue(w, dx); pecValue(w, dy);
    } else if (c === JUMP) {
      jumping = true;
      const flag = init ? 0x10 : 0x20;
      pecValue(w, dx, true, flag); pecValue(w, dy, true, flag);
    } else if (c === COLOR_CHANGE) {
      if (jumping) { pecValue(w, 0); pecValue(w, 0); jumping = false; }
      w.u8(0xfe); w.u8(0xb0); w.u8(colorTwo ? 2 : 1);
      colorTwo = !colorTwo;
    } else if (c === END) { w.u8(0xff); break; }
    init = false;
  }
}
function writePec(w, cmds, threads, name) {
  const ext = bounds(cmds);
  const label = ('LA:' + (name.slice(0, 8) + '                ').slice(0, Math.max(16, name.slice(0, 8).length)) + '\r');
  w.str(label);
  w.bytes([32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 0xff, 0x00]);
  w.u8(6); w.u8(38);
  // unique palette
  const list = pecThreadIndices(threads);
  const count = list.length;
  if (count) { w.bytes(Array(12).fill(32)); w.bytes([count - 1].concat(list)); }
  else w.bytes([0x20, 0x20, 0x20, 0x20, 0x64, 0x20, 0x00, 0x20, 0x00, 0x20, 0x20, 0x20, 0xff]);
  for (let i = count; i < 463; i++) w.u8(0x20);
  // stitch block
  const start = w.pos;
  w.bytes([0, 0]); w.u24(0); w.bytes([0x31, 0xff, 0xf0]);
  w.u16(Math.round(ext[2] - ext[0])); w.u16(Math.round(ext[3] - ext[1]));
  w.u16(0x1e0); w.u16(0x1b0);
  pecEncode(w, cmds);
  w.patch24(start + 2, w.pos - start);
  // icons: whole design, then one per colour
  const g = PEC_BLANK.slice();
  for (const s of cmds) if (s[2] === STITCH) drawScaled(ext, [s], g, 6, 4);
  w.bytes(g);
  let block = [];
  const flush = () => { const gg = PEC_BLANK.slice(); drawScaled(ext, block.filter(s => s[2] === STITCH), gg, 6); w.bytes(gg); block = []; };
  cmds.forEach(s => { block.push(s); if (s[2] === COLOR_CHANGE) flush(); });
  if (block.length) flush();
  return list;
}
function writePES(cmds, threads, name) {
  name = name || 'Untitled';
  const w = new ByteWriter();
  w.str('#PES0001');
  const pecAt = w.pos; w.u32(0);
  const ext = bounds(cmds);
  const cx = (ext[2] + ext[0]) / 2, cy = (ext[3] + ext[1]) / 2;
  const left = ext[0] - cx, top = ext[1] - cy, right = ext[2] - cx, bottom = ext[3] - cy;
  w.u16(1); w.u16(1); w.u16(1);
  w.u16(0xffff); w.u16(0);
  // CEmbOne
  w.u16(7); w.str('CEmbOne');
  const width = right - left, height = bottom - top;
  for (let i = 0; i < 8; i++) w.u16(0);
  const tx = 350 + 1300 / 2 - width / 2, ty = 100 + height + 1800 / 2 - height / 2;
  w.f32(1); w.f32(0); w.f32(0); w.f32(1); w.f32(tx); w.f32(ty);
  w.u16(1); w.u16(0); w.u16(0); w.u16(Math.trunc(width)); w.u16(Math.trunc(height));
  w.bytes([0, 0, 0, 0, 0, 0, 0, 0]);
  const secAt = w.pos; w.u16(0);
  w.u16(0xffff); w.u16(0);
  // CSewSeg
  w.u16(7); w.str('CSewSeg');
  const adjX = left + cx, adjY = bottom + cy;
  let colorIndex = 0;
  const machineIndices = pecThreadIndices(threads);
  let code = machineIndices[colorIndex++] ?? nearestIndex(0, PEC_PALETTE);
  let sx = 0, sy = 0, section = 0, prevCode = -1, flag = -1;
  const colorlog = [];
  // command blocks: consecutive entries with the same command
  const blocks = [];
  for (const s of cmds) {
    if (blocks.length && blocks[blocks.length - 1][0][2] === s[2]) blocks[blocks.length - 1].push(s);
    else blocks.push([s]);
  }
  for (const blk of blocks) {
    const c = blk[0][2];
    let seg, f;
    if (c === JUMP) { const last = blk[blk.length - 1]; seg = [[sx - adjX, sy - adjY], [last[0] - adjX, last[1] - adjY]]; f = 1; }
    else if (c === COLOR_CHANGE) { code = machineIndices[colorIndex++] ?? nearestIndex(0, PEC_PALETTE); continue; }
    else if (c === STITCH) { seg = blk.map(s => { sx = s[0]; sy = s[1]; return [s[0] - adjX, s[1] - adjY]; }); f = 0; }
    else continue;
    if (flag !== -1) w.u16(0x8003);
    flag = f;
    if (prevCode !== code) { colorlog.push([section, code]); prevCode = code; }
    w.u16(f); w.u16(code); w.u16(seg.length);
    for (const [x, y] of seg) { w.u16(Math.trunc(x)); w.u16(Math.trunc(y)); }
    section++;
  }
  w.u16(colorlog.length);
  for (const [s, c] of colorlog) { w.u16(s); w.u16(c); }
  w.patch16(secAt, section);
  w.u16(0); w.u16(0);
  w.patch32(pecAt, w.pos);
  writePec(w, cmds, threads, name);
  return w.result();
}

/* ------------------------------------------------------------ zip (stored) */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(data) { let c = 0xffffffff; for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function makeZip(files) {
  const w = new ByteWriter();
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const central = [];
  for (const f of files) {
    const crc = crc32(f.data), off = w.pos;
    w.u32(0x04034b50); w.u16(20); w.u16(0); w.u16(0); w.u16(time); w.u16(date);
    w.u32(crc); w.u32(f.data.length); w.u32(f.data.length); w.u16(f.name.length); w.u16(0);
    w.str(f.name); w.bytes(f.data);
    central.push({ f, crc, off });
  }
  const cdStart = w.pos;
  for (const { f, crc, off } of central) {
    w.u32(0x02014b50); w.u16(20); w.u16(20); w.u16(0); w.u16(0); w.u16(time); w.u16(date);
    w.u32(crc); w.u32(f.data.length); w.u32(f.data.length); w.u16(f.name.length);
    w.u16(0); w.u16(0); w.u16(0); w.u16(0); w.u32(0); w.u32(off); w.str(f.name);
  }
  const cdSize = w.pos - cdStart;
  w.u32(0x06054b50); w.u16(0); w.u16(0); w.u16(files.length); w.u16(files.length); w.u32(cdSize); w.u32(cdStart); w.u16(0);
  return w.result();
}

/* ------------------------------------------------------------ reading .pes files
   Every PES version carries a PEC block (the part Brother machines read), so that is what
   we read. Returns stitches in 0.1 mm with the design's own thread colours. */
function readPES(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sig = String.fromCharCode(...u8.subarray(0, 8));
  let p0;
  if (sig === '#PEC0001') p0 = 8;
  else if (sig.startsWith('#PES')) p0 = (u8[8] | (u8[9] << 8) | (u8[10] << 16) | (u8[11] << 24)) >>> 0;
  else throw new Error('not-pes');
  if (!(p0 > 0) || p0 + 532 > u8.length) throw new Error('broken-pes');
  const label = String.fromCharCode(...u8.subarray(p0 + 3, p0 + 19)).replace(/[^\x20-\x7e]/g, '').trim();
  const cc = u8[p0 + 48];
  const count = cc === 0xff ? 1 : cc + 1;
  const colorIdx = Array.from(u8.subarray(p0 + 49, p0 + 49 + count));
  const blockLen = u8[p0 + 514] | (u8[p0 + 515] << 8) | (u8[p0 + 516] << 16);
  const end = p0 + 512 + blockLen;
  if (blockLen < 17 || end > u8.length) throw new Error('broken-pes');
  const s7 = b => (b > 63 ? b - 128 : b);
  const s12 = b => { b &= 0xfff; return b > 0x7ff ? b - 0x1000 : b; };
  const cmds = [];
  let i = p0 + 528, x = 0, y = 0, ended = false;
  while (i < end) {
    const v1 = u8[i], v2 = u8[i + 1];
    if (v1 === 0xff) { ended = true; break; }
    if (i + 1 >= end) throw new Error('broken-pes');
    if (v1 === 0xfe && v2 === 0xb0) { if (i + 2 >= end) throw new Error('broken-pes'); cmds.push([x, y, COLOR_CHANGE]); i += 3; continue; }
    let jump = false, trim = false, dx, dy;
    if (v1 & 0x80) { if (v1 & 0x20) trim = true; if (v1 & 0x10) jump = true; dx = s12((v1 << 8) | v2); i += 2; }
    else { dx = s7(v1); i += 1; }
    const w1 = u8[i];
    if (i >= end || w1 === undefined || ((w1 & 0x80) && i + 1 >= end)) throw new Error('broken-pes');
    if (w1 & 0x80) { if (w1 & 0x20) trim = true; if (w1 & 0x10) jump = true; dy = s12((w1 << 8) | u8[i + 1]); i += 2; }
    else { dy = s7(w1); i += 1; }
    if (trim && !jump) cmds.push([x, y, TRIM]);
    x += dx; y += dy;
    cmds.push([x, y, (jump || trim) ? JUMP : STITCH]);
  }
  if (!ended) throw new Error('broken-pes');
  // drop trailing non-stitch commands
  while (cmds.length && cmds[cmds.length - 1][2] !== STITCH) cmds.pop();
  const blocks = cmds.filter(c => c[2] === COLOR_CHANGE).length + 1;
  const threads = [];
  for (let k = 0; k < blocks; k++) {
    const idx = colorIdx[Math.min(k, colorIdx.length - 1)];
    const c = PEC_PALETTE[idx % PEC_PALETTE.length];
    threads.push(c === null || c === undefined ? 0x808080 : c);
  }
  let stitches = 0;
  for (const c of cmds) if (c[2] === STITCH) stitches++;
  return { label, cmds, threads, stitches };
}

/* Join several designs into one: parts = [{ cmds (mm, absolute), threads, kind, name }].
   Each part keeps its own stitches; a thread change separates the parts. */
function mergeDesigns(parts, opts) {
  let out = [];
  const threads = [], groups = [];
  for (const pt of parts) {
    const cmds = pt.cmds.filter(c => c[2] !== END);
    if (!cmds.some(c => c[2] === STITCH)) continue;
    if (out.length) { const l = out[out.length - 1]; out.push([l[0], l[1], TRIM], [l[0], l[1], COLOR_CHANGE]); }
    if (cmds[0][2] !== JUMP) out.push([cmds[0][0], cmds[0][1], JUMP]);
    let prev = null;
    for (const c of cmds) {
      // keep every stitch short enough for the machine (only matters for enlarged designs)
      if (c[2] === STITCH && prev) {
        const d = hyp(prev, c);
        if (d > 12) { const n = Math.ceil(d / 7); for (let k = 1; k < n; k++) out.push([prev[0] + (c[0] - prev[0]) * k / n, prev[1] + (c[1] - prev[1]) * k / n, STITCH, c[3] || pt.k || null]); }
      }
      out.push(c[3] || !pt.k ? c : [c[0], c[1], c[2], pt.k]);
      prev = c;
    }
    threads.push(...pt.threads);
    groups.push({ kind: pt.kind, name: pt.name || '', n: pt.threads.length });
  }
  if (!out.length) return null;
  const l = out[out.length - 1];
  out.push([l[0], l[1], TRIM], [l[0], l[1], END]);
  let basted = false;
  if (opts && opts.basting) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of out) if (c[2] === STITCH) { x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]); }
    const m = 2.5;
    const bb = new Builder();
    bb.points(tagK(runPath([[x0 - m, y0 - m], [x1 + m, y0 - m], [x1 + m, y1 + m], [x0 - m, y1 + m], [x0 - m, y0 - m]], 4.0), 'basting'));
    bb.colorChange();
    out = bb.cmds.concat(out);
    threads.unshift(0xa8a8a8); groups.unshift({ kind: 'basting', name: '', n: 1 });
    basted = true;
  }
  // jump threads to cut: jumps that leave a stitch within the same colour
  let cuts = 0, last = null;
  for (const c of out) {
    if (c[2] === JUMP && last === STITCH) cuts++;
    if (c[2] !== TRIM) last = c[2];
  }
  const res = finish({ cmds: out, trims: cuts }, threads, []);
  res.groups = groups; res.basting = basted;
  return res;
}

/* Fabric presets: density (lines per mm), satin and fill pull compensation (mm), underlay.
   Stretchy or thick fabrics get more pull compensation and underlay; denim gets less. */
const FABRICS = {
  cotton: { lines: 3.3, pull: 0.2, fillPull: 0.15, underlay: 'normal' },
  tshirt: { lines: 3.1, pull: 0.35, fillPull: 0.3, underlay: 'heavy' },
  polo: { lines: 3.0, pull: 0.35, fillPull: 0.3, underlay: 'heavy' },
  denim: { lines: 3.0, pull: 0.15, fillPull: 0.1, underlay: 'light' },
  towel: { lines: 3.6, pull: 0.3, fillPull: 0.25, underlay: 'heavy' },
  fleece: { lines: 3.6, pull: 0.3, fillPull: 0.25, underlay: 'heavy' }
};

function coverageEstimate(result, labels, W, H, mmpx, stitched) {
  const step = Math.max(1, Math.round(.3/mmpx)), w=Math.ceil(W/step), h=Math.ceil(H/step);
  const expected=new Int16Array(w*h).fill(-1), actual=new Int16Array(w*h).fill(-1);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const L=labels[Math.min(H-1,y*step+Math.floor(step/2))*W+Math.min(W-1,x*step+Math.floor(step/2))];
    if(stitched.has(L))expected[y*w+x]=L;
  }
  let last=null, ci=0;
  const off=result.offset||[0,0], scale=step*mmpx, used=result.colorsUsed||[];
  for(const c of result.cmds){
    const x=(c[0]/10+off[0])/scale-.5, y=(c[1]/10+off[1])/scale-.5;
    if(c[2]===COLOR_CHANGE){ci++;continue;}
    if(c[2]===JUMP){last=[x,y];continue;}
    if(c[2]!==STITCH)continue;
    const color=used[ci];
    if(last && color>=0 && !['underlay','tie','travel','basting'].includes(c[3])){
      const n=Math.max(1,Math.ceil(Math.hypot(x-last[0],y-last[1])*2));
      for(let k=0;k<=n;k++){
        const px=last[0]+(x-last[0])*k/n, py=last[1]+(y-last[1])*k/n;
        for(let yy=Math.floor(py-.7);yy<=Math.ceil(py+.7);yy++)for(let xx=Math.floor(px-.7);xx<=Math.ceil(px+.7);xx++)
          if(xx>=0&&yy>=0&&xx<w&&yy<h&&Math.hypot(xx-px,yy-py)<=.8)actual[yy*w+xx]=color;
      }
    }
    last=[x,y];
  }
  let total=0,miss=0,wrong=0,spill=0;
  for(let k=0;k<expected.length;k++){
    if(expected[k]>=0){total++; if(actual[k]<0)miss++;else if(actual[k]!==expected[k])wrong++;}
    else if(actual[k]>=0)spill++;
  }
  const map=new Uint8Array(w*h); for(let k=0;k<map.length;k++)map[k]=expected[k]>=0?(actual[k]<0?1:actual[k]!==expected[k]?2:0):(actual[k]>=0?3:0);
  return {total,miss,wrong,spill,map,w,h};
}

function pathObject(paths,color,bean=false){
  const b=new Builder();for(const p of paths)if(p.length>1)b.points(tagK(bean?beanLine(p,1.6):runLine(p,2),'run'));
  if(!b.cmds.some(c=>c[2]===STITCH))return null;b.end();return finish(b,[color],[]);
}
function appliqueRect(w,h,color,width=2.5){
 if(![w,h,width].every(Number.isFinite)||w<5||h<5||width<1||width>5||width>=Math.min(w,h)/2)throw Error('applique-size');
 const b=new Builder(),ring=[[0,0],[w,0],[w,h],[0,h],[0,0]];
 b.points(tagK(runPath(ring,2.5),'basting'));b.colorChange();b.points(tagK(runPath(ring,1.8),'run'));b.colorChange();
 const a=width/2,outer=[[-a,-a],[w+a,-a],[w+a,h+a],[-a,h+a]],inner=[[a,a],[w-a,a],[w-a,h-a],[a,h-a]],pts=[];
 for(let k=0;k<4;k++){const j=(k+1)%4,n=Math.ceil(hyp(outer[k],outer[j])/.4);for(let t=0;t<n;t++){const f=t/n,g=(t+.5)/n;pts.push([outer[k][0]+(outer[j][0]-outer[k][0])*f,outer[k][1]+(outer[j][1]-outer[k][1])*f],[inner[k][0]+(inner[j][0]-inner[k][0])*g,inner[k][1]+(inner[j][1]-inner[k][1])*g]);}}
 pts.push(outer[0]);b.points(tagK(pts,'satin'));b.end();return finish(b,[0x808080,0x808080,color],[]);
}
const STROKE_GLYPHS={
 A:'06 20 46/14 34',B:'06 00 30 41 32 02/32 43 45 36 06',C:'40 10 00 06 16 46',D:'06 00 30 41 45 36 06',E:'40 00 06 46/03 33',F:'06 00 40/03 33',G:'40 10 00 06 46 43 23',H:'00 06/40 46/03 43',I:'00 40/20 26/06 46',J:'40 45 36 16 05',K:'00 06/40 03 46',L:'00 06 46',M:'06 00 23 40 46',N:'06 00 46 40',O:'10 30 41 45 36 16 05 01 10',P:'06 00 30 41 42 33 03',Q:'10 30 41 45 36 16 05 01 10/34 46',R:'06 00 30 41 42 33 03/23 46',S:'40 10 01 12 33 44 45 36 06',T:'00 40/20 26',U:'00 05 16 36 45 40',V:'00 26 40',W:'00 16 23 36 40',X:'00 46/40 06',Y:'00 23 40/23 26',Z:'00 40 06 46',
 '0':'10 30 41 45 36 16 05 01 10','1':'10 20 26/06 46','2':'01 10 30 41 42 06 46','3':'00 40 23 43 45 36 06','4':'30 04 44/30 36','5':'40 00 03 33 44 45 36 06','6':'40 10 01 05 16 36 45 44 33 03','7':'00 40 16','8':'10 30 41 42 33 13 02 01 10/13 04 05 16 36 45 44 33','9':'43 13 02 01 10 30 41 45 36 06','-':'13 33','.':'25 26','!':'20 24/25 26','?':'01 10 30 41 23 24/25 26'
};
function nativeLettering(str,height,color,style='bean'){
 if(!Number.isFinite(height)||height<3||height>40||str.length>60)throw Error('lettering-size');
 const paths=[],sc=height/6;let x=0;
 for(const ch of str.toUpperCase()){if(ch===' '){x+=3*sc;continue;}const g=STROKE_GLYPHS[ch];if(!g)throw Error('lettering-character');
 for(const path of g.split('/'))paths.push(path.split(' ').map(p=>{const y=+p[1];return [x+(+p[0]+(style==='italic'?(6-y)*.24:0))*sc,y*sc];}));x+=5*sc;}
 return pathObject(paths,color,style!=='single');
}
// Clip stitch segments to disjoint horizontal bands and add placement marks.
// Changes the global sewing order. Treat as experimental until physically tested.
function splitStitchedDesign(result,cx,cy,sep=36){
 if(!result||!result.cmds||!result.offset)return null;
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const c of result.cmds)if(c[2]===STITCH){const x=c[0]/10+result.offset[0],y=c[1]/10+result.offset[1];x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 if(!Number.isFinite(x0)||x0<cx-45||x1>cx+45||y0<cy-sep-45||y1>cy+sep+45)return null;
 if(y0>=cy-45&&y1<=cy+45)return {parts:null,result};
 const centers=[cy-sep,cy,cy+sep],band=[cy-sep/2,cy+sep/2],out=[];
 const clip=(a,b,lo,hi)=>{let t0=0,t1=1,dy=b[1]-a[1];if(Math.abs(dy)<1e-9){if(a[1]<lo||a[1]>=hi)return null;}else{const p=(lo-a[1])/dy,q=(hi-a[1])/dy;t0=Math.max(0,Math.min(p,q));t1=Math.min(1,Math.max(p,q));if(t1-t0<1e-8)return null;}const pt=t=>[a[0]+(b[0]-a[0])*t,a[1]+dy*t];return [pt(t0),pt(t1)];};
 for(let k=0;k<3;k++){const lo=k===0?-Infinity:band[k-1],hi=k===2?Infinity:band[k],b=new Builder(),threads=[];let last=null,ci=0,active=-1,joined=false;
 for(const c of result.cmds){const q=[c[0]/10+result.offset[0],c[1]/10+result.offset[1]];if(c[2]===COLOR_CHANGE){ci++;joined=false;last=null;continue;}if(c[2]===JUMP||c[2]===TRIM){last=q;joined=false;continue;}if(c[2]!==STITCH)continue;
 const pair=last&&clip(last,q,lo,hi);last=q;if(!pair){joined=false;continue;}if(active!==ci){if(threads.length)b.colorChange();threads.push(result.threads[ci]??0);active=ci;joined=false;}if(!joined||!b.cur||hyp(b.cur,pair[0])>.11)b.jump(pair[0]);const end=pair[1];end.k=c[3]||'other';b.stitch(end);joined=true;}
 if(!b.cmds.some(c=>c[2]===STITCH))continue;b.end();const m=new Builder(),y=centers[k],a=47.5;
 m.points(tagK(runPath([[cx-a,y-a],[cx-a,y+a]],4),'basting'));m.points(tagK(runPath([[cx+a,y+a],[cx+a,y-a]],4),'basting'));m.colorChange();b.cmds=m.cmds.concat(b.cmds);threads.unshift(0xa8a8a8);
 const res=finish(b,threads,[]);res.basting=true;if(!inspectDesign(res,100,100).ok)return null;out.push({position:['top','middle','bottom'][k],res});}
 return out.length?{parts:out,result}:null;
}
const Emb = { pathObject, appliqueRect, nativeLettering, splitStitchedDesign, coverageEstimate, inspectDesign, exportThreadNames, readPES, mergeDesigns, FABRICS, logoToLayer, backgroundSet, contentBox, boldThinLines, colorChoices, _int: { beanLine, thin, skeletonGraph, pruneEdges, distIn, openMask, erode, dilate, labelComponents, networkBlocks, labelImage, debugLabels }, digitize, analyzeColors, writePES, makeZip, brotherName, nearestIndex, PEC_PALETTE, STITCH, JUMP, TRIM, END, COLOR_CHANGE };
if (typeof module !== 'undefined' && module.exports) module.exports = Emb;
root.Emb = Emb;

/* worker entry */
if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
  root.onmessage = (ev) => {
    const m = ev.data;
    try {
      if (m.type === 'digitize') {
        const res = digitize(m.params, (s) => root.postMessage({ type: 'progress', id: m.id, stage: s }));
        root.postMessage({ type: 'done', id: m.id, result: res });
      }
    } catch (err) {
      root.postMessage({ type: 'error', id: m.id, message: String(err && err.stack || err) });
    }
  };
}
})(typeof self !== 'undefined' ? self : globalThis);
