// 書類の写真から紙の四隅を見つけて、紙だけをまっすぐに切り出す（通信はしない。全部この端末の中で行う）
(function () {
/** 計算だけの部分。画面が止まらないように、裏（Worker）で動かす。裏が使えない端末では、そのまま動かす */
const CORE = function (port) {
  const cl = (x, a, b) => x < a ? a : x > b ? b : x;
  /** 絵は {d: RGBA, w, h}。縮めるときは半分ずつ（一度に小さくすると線がつぶれる）。途中の大きさは覚えておいて使い回す */
  function scale(im, W, H) {
    const {d, w, h} = im, o = new Uint8ClampedArray(W * H * 4);
    if (w === W * 2 && h === H * 2) { for (let y = 0, t = 0; y < H; y++) for (let x = 0, i = y * 2 * w * 4, k = i + w * 4; x < W; x++, i += 8, k += 8, t += 4) { o[t] = (d[i] + d[i + 4] + d[k] + d[k + 4] + 2) >> 2; o[t + 1] = (d[i + 1] + d[i + 5] + d[k + 1] + d[k + 5] + 2) >> 2; o[t + 2] = (d[i + 2] + d[i + 6] + d[k + 2] + d[k + 6] + 2) >> 2; o[t + 3] = 255; } return {d: o, w: W, h: H}; }
    const X0 = new Int32Array(W), FX = new Float32Array(W); for (let x = 0; x < W; x++) { const u = cl((x + 0.5) * w / W - 0.5, 0, w - 1.001); X0[x] = u | 0; FX[x] = u - (u | 0); }
    for (let y = 0, t = 0; y < H; y++) { const v = cl((y + 0.5) * h / H - 0.5, 0, h - 1.001), y0 = v | 0, fy = v - y0, r = y0 * w * 4; for (let x = 0; x < W; x++, t += 4) { const i = r + X0[x] * 4, k = i + w * 4, fx = FX[x], a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy; o[t] = d[i] * a + d[i + 4] * b + d[k] * c + d[k + 4] * e; o[t + 1] = d[i + 1] * a + d[i + 5] * b + d[k + 1] * c + d[k + 5] * e; o[t + 2] = d[i + 2] * a + d[i + 6] * b + d[k + 2] * c + d[k + 6] * e; o[t + 3] = 255; } }
    return {d: o, w: W, h: H};
  }
  const half = im => im.half || (im.half = scale(im, Math.max(2, Math.round(im.w / 2)), Math.max(2, Math.round(im.h / 2))));
  function shrink(im, max) { const k = Math.min(1, max / Math.max(im.w, im.h)), W = Math.round(im.w * k), H = Math.round(im.h * k); while (im.w > W * 2) im = half(im); return im.w === W && im.h === H ? im : scale(im, W, H); }
  /** 色ごとの明るさ（少しぼかす） */
  function planes(c, times) {
    const W = c.w, H = c.h, n = W * H, d = c.d, P = [0, 1, 2].map(k => { const a = new Float32Array(n); for (let i = 0, j = k; i < n; i++, j += 4) a[i] = d[j]; return a; });
    const t = new Float32Array(n); for (const a of P) for (let r = 0; r < times; r++) blur(a, t, W, H); return {W, H, P};
  }
  function blur(a, t, W, H) {
    for (let y = 0; y < H; y++) { const s = y * W, e = s + W - 1; t[s] = (3 * a[s] + a[s + 1]) / 4; for (let i = s + 1; i < e; i++) t[i] = (a[i - 1] + 2 * a[i] + a[i + 1]) / 4; t[e] = (a[e - 1] + 3 * a[e]) / 4; }
    for (let y = 0; y < H; y++) { const s = y * W, u = y ? -W : 0, b = y < H - 1 ? W : 0; for (let i = s, e = s + W; i < e; i++) a[i] = (t[i + u] + 2 * t[i] + t[i + b]) / 4; }
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  /** 四隅を見つける。返す形: {q: [左上, 右上, 右下, 左下]（0〜1）, s: 確かさ 0〜1, ok: そのまま使ってよいか} か null */
  function find(im, fine, hint) { // hint: 撮る前の画面で見つかっていた見方（0 か 1）と四隅
    const t = [null, null]; if (hint && hint.way) { const f = look(im, fine, 1, hint.q, true); if (f && f.ok && f.i.mean > 0.8 && f.i.es < 0.3) return f; } // 撮る直前に見えていた四隅のまわりだけで決まれば、それがいちばん早い
    if (hint) { const f = t[hint.way] = look(im, fine, hint.way, hint.q); if (f && f.ok) return f; }
    const a = t[0] || look(im, fine, 0); if (a && a.ok) return a; const b = t[1] || look(im, fine, 1); return b && (b.ok || !a || b.i.mean > 0.8 && b.i.lo > 0.5) ? b : a;
  }
  /** 撮る画面: 見つかった紙を追いかける。見つからないあいだは、2つの見方をかわるがわる */
  let F = {}; function follow(im, first) {
    if (first) F = {way: 0, miss: 0, q: null, n: 0}; let f = null; if (F.q && F.way && ++F.n % 12) f = look(im, false, 1, F.q, true); if (!f || !f.ok) f = look(im, false, F.way, F.q);
    if (f && f.ok) { F.q = f.q; F.miss = 0; } else { F.way = 1 - F.way; if (++F.miss > 3) F.q = null; } return {q: F.q, way: F.miss ? 1 - F.way : F.way, ok: !F.miss};
  }
  /** thin = 0: 紙と机の色の差で見る。1: 白い机の上の白い紙のように色の差がないとき、ふちの細い影の線で見る */
  function look(src, fine, thin, pre, only) { // pre: さっきの四隅。only: そのまわりだけ見る
    const N = thin ? 640 : 300, im = planes(shrink(src, N), thin ? 1 : 2), {W, H, P} = im, n = W * H, M = new Float32Array(n), AX = new Float32Array(n), AY = new Float32Array(n); let tau = 0, nt = 0, Y = null, best = null; // AX, AY: 境目に直角な向き
    const cx = W / 2, cy = H / 2, mx = cx * 1.04, my = cy * 1.04, cand = [], L = [], mid = a => a.sort((x, y) => x - y)[a.length >> 1], X = (a, b) => { const d = a.c * b.s - a.s * b.c; if (Math.abs(d) < 0.3) return null; return [(a.r * b.s - b.r * a.s) / d, (b.r * a.c - a.r * b.c) / d]; };
    if (thin) { // 細い暗い線の強さと向き（向きが狂わないように、少しぼかしてから見る）
      Y = new Float32Array(n); for (let i = 0; i < n; i++) Y[i] = (P[0][i] + P[1][i] * 2 + P[2][i]) / 4; const G = Y.slice(), t = new Float32Array(n), s1 = [], s2 = [];
      if (only) { for (let y = 5; y < H - 5; y += 3) for (let x = 5 + y % 7; x < W - 5; x += 7) { const i = y * W + x; s2.push(Math.abs(Y[i - 2] + Y[i + 2] - 2 * Y[i])); } nt = Math.max(0.3, mid(s2) * 1.2); return faint(); }
      for (let r = 0; r < 3; r++) blur(G, t, W, H);
      for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) {
        const i = y * W + x, v = G[i] * 2, xx = G[i - 1] + G[i + 1] - v, yy = G[i - W] + G[i + W] - v, xy = (G[i - W - 1] + G[i + W + 1] - G[i - W + 1] - G[i + W - 1]) / 4, d = (xx - yy) / 2, q = Math.sqrt(d * d + xy * xy), l = (xx + yy) / 2 + q;
        M[i] = l > 0 ? l : 0; if (q > 0) { const c = d / q; AX[i] = Math.sqrt((1 + c) / 2); AY[i] = (xy < 0 ? -1 : 1) * Math.sqrt((1 - c) / 2); } else AX[i] = 1; if (!((x * 7 + y * 13) % 37)) { s1.push(M[i]); s2.push(Math.abs(Y[i - 2] + Y[i + 2] - 2 * Y[i])); }
      }
      tau = Math.max(0.12, mid(s1) * 3); nt = Math.max(0.3, mid(s2) * 1.2);
    } else
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { // 境目の強さと向き（いちばん差の大きい色で見る。白い机の上の色つき伝票のため）
      const i = y * W + x; let m = 0, gx = 0, gy = 0;
      for (const a of P) { const dx = (a[i - W + 1] + 2 * a[i + 1] + a[i + W + 1] - a[i - W - 1] - 2 * a[i - 1] - a[i + W - 1]) / 8, dy = (a[i + W - 1] + 2 * a[i + W] + a[i + W + 1] - a[i - W - 1] - 2 * a[i - W] - a[i - W + 1]) / 8, q = dx * dx + dy * dy; if (q > m) { m = q; gx = dx; gy = dy; } }
      if (m > 0) { const g = Math.sqrt(m); M[i] = g; AX[i] = gx / g; AY[i] = gy / g; }
    }
    const T = 180, R = Math.ceil(Math.hypot(W, H)), vote = new Float32Array(T * (2 * R + 1)), cs = [], sn = []; for (let t = 0; t < T; t++) { cs.push(Math.cos(t * Math.PI / T)); sn.push(Math.sin(t * Math.PI / T)); }
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x, m = M[i]; if (m < (thin ? tau : 1.6)) continue; const ux = Math.round(AX[i]), uy = Math.round(AY[i]); if (m < M[i + uy * W + ux] || m < M[i - uy * W - ux]) continue; // 山のてっぺんだけ
      const v = thin ? Math.min(m / tau, 2) * 2 : Math.min(m, 9) + 1; const t0 = Math.round(Math.atan2(AY[i], AX[i]) * T / Math.PI); for (let k = -5; k <= 5; k++) { const t = ((t0 + k) % T + T) % T, r = Math.round((x - cx) * cs[t] + (y - cy) * sn[t]) + R; vote[t * (2 * R + 1) + r] += v; }
    }
    // 長い線の候補
    const Q = 2 * R + 1, pk = [], lo = Math.min(W, H) * (thin ? 0.3 : 0.9); for (let t = 0; t < T; t++) for (let r = 1; r < Q - 1; r++) { const i = t * Q + r, v = vote[i] + (vote[i - 1] + vote[i + 1]) / 2; if (v > lo && vote[i] >= vote[i - 1] && vote[i] >= vote[i + 1]) pk.push([v, t, r - R]); }
    pk.sort((a, b) => b[0] - a[0]);
    for (const p of pk) { if (L.length >= (thin ? 130 : 34)) break; if (L.some(l => { let d = Math.abs(l.t - p[1]), r = l.r; if (d > 90) { d = 180 - d; r = -r; } return thin ? d <= 3 && Math.abs(r - p[2]) <= 3 + d : d <= 5 && Math.abs(r - p[2]) <= 4 + d; })) continue; L.push(line(p[1], p[2])); }
    if (thin) { for (const l of L) { let run = 0, top = 0, sum = 0; for (let j = 0; j <= 2 * l.z; j++) { const v = l.V[j]; sum += v; run = v > 0.25 ? run + v : Math.max(0, run - 0.6); if (run > top) top = run; } l.w = top + sum * 0.15; } L.sort((a, b) => b.w - a.w); L.length = Math.min(L.length, 48); }
    /** 線にそって「両側で色が違うか」を見る。罫線は両側が同じ紙なので 0 になり、紙のふちだけが残る */
    function line(t, r) {
      const c = cs[t], s = sn[t], z = R, S = new Float32Array(2 * z + 2), Br = new Float32Array(2 * z + 2), V = new Float32Array(2 * z + 2), C = [0, 1, 2].map(() => [new Float32Array(2 * z + 2), new Float32Array(2 * z + 2)]);
      for (let k = -z; k <= z; k++) {
        const x = cx + r * c - k * s, y = cy + r * s + k * c, j = k + z; let v = 0, br = 0; const m1 = [0, 0, 0], m2 = [0, 0, 0];
        if (x >= 1 && y >= 1 && x < W - 1 && y < H - 1) {
          let e = 0; for (let d = -2; d <= 2; d++) { const X = Math.round(x + d * c), Y = Math.round(y + d * s); if (X > 0 && Y > 0 && X < W - 1 && Y < H - 1) { const i = Y * W + X, m = M[i]; if (m > e && Math.abs(AX[i] * c + AY[i] * s) > 0.85) e = m; } }
          let n1 = 0, n2 = 0; for (const d of thin ? [7, 10, 13] : [4, 6, 8]) for (const g of [-1, 1]) { const X = Math.round(x + g * d * c), Y = Math.round(y + g * d * s); if (X >= 0 && Y >= 0 && X < W && Y < H) { const i = Y * W + X, o = g < 0 ? m1 : m2; for (let q = 0; q < 3; q++) o[q] += P[q][i]; g < 0 ? n1++ : n2++; } }
          if (n1 && n2) { let D = 0; for (let q = 0; q < 3; q++) { m1[q] /= n1; m2[q] /= n2; D = Math.max(D, Math.abs(m1[q] - m2[q])); br += (m2[q] - m1[q]) / 3; } v = thin ? cl((e / tau - 0.6) / 1.2, 0, 1) : cl((e - 1.2) / 2.5, 0, 1) * cl((D - 5) / 12, 0, 1); }
        }
        V[j] = v; S[j + 1] = S[j] + v; Br[j + 1] = Br[j] + br * v; for (let q = 0; q < 3; q++) { C[q][0][j] = m1[q]; C[q][1][j] = m2[q]; }
      }
      if (thin) { // 細い影の線は、線にそって平均すると、ざらつきと見分けられる
        const K = 7, B = new Float32Array(2 * z + 2); for (let d = -2; d <= 2; d++) {
          const q = new Float32Array(2 * z + 2), g = (x, y) => { const X = Math.round(x), Y1 = Math.round(y); return X >= 0 && Y1 >= 0 && X < W && Y1 < H ? Y[Y1 * W + X] : NaN; };
          for (let k = -z; k <= z; k++) { const x = cx + (r + d) * c - k * s, y = cy + (r + d) * s + k * c, v = g(x + 2 * c, y + 2 * s) + g(x - 2 * c, y - 2 * s) - 2 * g(x, y); q[k + z + 1] = q[k + z] + (v === v ? cl(v, -nt * 6, nt * 6) : 0); }
          for (let j = 0; j <= 2 * z; j++) { const a = Math.max(0, j - K), b = Math.min(2 * z + 1, j + K + 1); B[j] = Math.max(B[j], (q[b] - q[a]) / (b - a)); }
        }
        for (let j = 0; j <= 2 * z; j++) { const a0 = C[0][0][j] + C[1][0][j] + C[2][0][j], a1 = C[0][1][j] + C[1][1][j] + C[2][1][j]; V[j] = cl((B[j] / nt - 1) / 1.2, 0, 1) * (1 - 0.8 * cl((Math.abs(a0 - a1) / (Math.max(a0, a1) + 6) - 0.25) / 0.2, 0, 1)); S[j + 1] = S[j] + V[j]; }
      }
      return {t, r, c, s, S, Br, V, C, z, e: 0};
    }
    // 写真のはし（紙がはみ出しているとき用）
    [[0, -W / 2 + 1], [0, W / 2 - 1], [90, -H / 2 + 1], [90, H / 2 - 1]].forEach(([t, r]) => L.push({t, r, c: cs[t], s: sn[t], e: 1}));
    const seg = (l, p, q) => {
      const a = -p[0] * l.s + p[1] * l.c, b = -q[0] * l.s + q[1] * l.c, i = Math.round(Math.min(a, b)) + l.z, j = Math.round(Math.max(a, b)) + l.z, k = cl(i, 0, 2 * l.z), m = cl(j, 0, 2 * l.z); return [k, Math.max(k + 1, m), Math.max(1, j - i)]; };
    const PR = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { let d = Math.abs(L[i].t - L[j].t), r2 = L[j].r; if (d > 90) { d = 180 - d; r2 = -r2; } if (d <= 32 && Math.abs(L[i].r - r2) > Math.min(W, H) * 0.14 && !(L[i].e && L[j].e)) PR.push([L[i], L[j], (L[i].t + (Math.abs(L[i].t - L[j].t) > 90 ? L[j].t - 180 : L[j].t)) / 2]); }
    L.forEach((l, i) => { l.i = i; }); const LN = L.length, XT = new Array(LN * LN); for (let i = 0; i < LN; i++) for (let j = 0; j < LN; j++) if (i !== j) { const o = X(L[i], L[j]); XT[i * LN + j] = o && Math.abs(o[0]) <= mx && Math.abs(o[1]) <= my ? o : null; }
    for (let i = 0; i < PR.length; i++) for (let j = i + 1; j < PR.length; j++) {
      const a = PR[i], b = PR[j]; let d = Math.abs(a[2] - b[2]) % 180; if (d > 90) d = 180 - d; if (d < 58) continue;
      if (a[0] === b[0] || a[0] === b[1] || a[1] === b[0] || a[1] === b[1]) continue; const E = a[0].e + a[1].e + b[0].e + b[1].e; if (E > 2) continue;
      const i0 = a[0].i * LN, i1 = a[1].i * LN, j0 = b[0].i, j1 = b[1].i, p0 = XT[i0 + j0], p1 = XT[i0 + j1], p2 = XT[i1 + j1], p3 = XT[i1 + j0]; if (!p0 || !p1 || !p2 || !p3) continue; const p = [p0, p1, p2, p3];
      let ar = 0, ok = true, sg = 0; for (let k = 0; k < 4; k++) { const u = p[k], v = p[(k + 1) % 4], q = p[(k + 2) % 4], z = (v[0] - u[0]) * (q[1] - v[1]) - (v[1] - u[1]) * (q[0] - v[0]), nn = Math.hypot(v[0] - u[0], v[1] - u[1]) * Math.hypot(q[0] - v[0], q[1] - v[1]); if (Math.abs(z) < nn * 0.72 || sg && Math.sign(z) !== sg) { ok = false; break; } sg = Math.sign(z); ar += u[0] * v[1] - u[1] * v[0]; }
      if (!ok) continue; ar = Math.abs(ar) / 2 / n; if (ar < 0.05) continue;
      const Sd = [[a[0], p[0], p[1], a[1]], [b[1], p[1], p[2], b[0]], [a[1], p[2], p[3], a[0]], [b[0], p[3], p[0], b[1]]]; let lo1 = 1, tot = 0, len = 0, br = 0, bw = 0;
      for (const [l, u, v] of Sd) {
        const le = Math.hypot(u[0] - v[0], u[1] - v[1]); len += le; if (l.e) { tot += le * 0.32; lo1 = Math.min(lo1, 0.32); continue; }
        const [k, m, g] = seg(l, u, v), s = (l.S[m] - l.S[k]) / g; lo1 = Math.min(lo1, s); if (lo1 < 0.18) break; tot += s * le;
        const ctr = [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2], side = ctr[0] * l.c + ctr[1] * l.s > l.r ? 1 : 0, sm = l.S[m] - l.S[k]; br += (side ? 1 : -1) * (l.Br[m] - l.Br[k]); bw += sm;
      }
      if (lo1 < 0.18) continue; const mean = tot / len; br /= Math.max(1, bw);
      cand.push({sc: (mean * 0.6 + lo1 * 0.4) * Math.pow(ar, 0.22) * (br > 4 ? 1 : 0.86) * (1 - E * 0.06), p, Sd, lo: lo1, mean, ar, E, br});
    }
    cand.sort((a, b) => b.sc - a.sc); if (thin) return faint();
    // 上位の候補だけ、紙の色でくわしく比べる
    for (const o of cand.slice(0, 80)) {
      const cen = [0, 1].map(k => (o.p[0][k] + o.p[1][k] + o.p[2][k] + o.p[3][k]) / 4), I = [], Ou = [], ends = [], sd = []; let es = 0, en = 0;
      for (const [l, u, v] of o.Sd) if (!l.e) {
        const side = cen[0] * l.c + cen[1] * l.s > l.r ? 1 : 0, a = -u[0] * l.s + u[1] * l.c + l.z, b = -v[0] * l.s + v[1] * l.c + l.z, g = Math.sign(b - a), n = Math.abs(b - a), at = j => { j = Math.round(j); return j < 0 || j > 2 * l.z ? null : [l.V[j], [0, 1, 2].map(q => l.C[q][side][j]), [0, 1, 2].map(q => l.C[q][1 - side][j])]; };
        const me = [], ev = [0, 0]; for (let i = 0; i < 24; i++) { const x = at(a + g * n * (0.04 + 0.92 * i / 23)); if (x && x[1][0] + x[1][1] + x[1][2] > 0) { const it = [x[0], x[1]]; I.push(it); me.push(it); if (i < 5) ev[0] += x[0] / 5; if (i > 18) ev[1] += x[0] / 5; if (x[0] > 0.3) Ou.push(x[2]); } } sd.push(me); for (const e of ev) { en++; if (e < 0.25) es++; }
        for (const [e, d] of [[a, -g], [b, g]]) { const t = []; for (let i = 0; i < 8; i++) { const x = at(e + d * (5 + i * Math.max(2, n * 0.03))); if (x) t.push(x); } ends.push(t); }
      }
      const pc = [0, 1, 2].map(q => mid(I.filter(x => x[0] > 0.3).map(x => x[1][q]).concat(-1).filter(x => x >= 0))); if (pc.some(x => x === undefined)) continue; const lum = c => c[0] + c[1] + c[2] + 3, L0 = lum(pc);
      const same = (c, t) => { const k = lum(c) / L0; return k > 1 / (1 + t) && k < 1 + t && Math.max(...c.map((x, q) => Math.abs(x - pc[q] * k))) < 13; };
      o.fin = I.filter(x => same(x[1], 0.38)).length / Math.max(1, I.length); o.fm = Math.min(...sd.map(t => t.filter(x => same(x[1], 0.38)).length / Math.max(1, t.length))); o.es = es / Math.max(1, en); o.fo = Ou.filter(c => same(c, 0.1)).length / Math.max(1, Ou.length);
      o.ext = ends.reduce((s, t) => s + (t.length > 4 ? t.filter(x => x[0] > 0.3 && same(x[1], 0.25)).length / t.length : 0), 0);
      o.s2 = o.sc * (0.45 + 0.55 * o.fin) * (1 - 0.4 * o.fo) * (1 - 0.8 * o.es) * (1 - Math.min(0.6, 0.16 * o.ext)); if (!best || o.s2 > best.s2) best = o;
    }
    if (!best) return null; let q = order(best.p.map(o => [o[0] + cx, o[1] + cy])).map(o => [o[0] / W, o[1] / H]);
    if (fine) q = refine(src, q); return {q, s: best.lo, ok: best.lo > 0.5 && best.mean > 0.66 && best.fin > 0.5 && best.ext < 1.2 && !best.E, i: best};
    /** 細い影の線で見るとき: 上位の候補の4辺を線にぴったり合わせてから、くわしく比べる */
    function faint() {
      const at = (x, y) => { const a = x + cx + 0.5, b = y + cy + 0.5; return a >= 0 && b >= 0 && a < W && b < H ? Y[(b | 0) * W + (a | 0)] : NaN; };
      const evs = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, ex = v[0] - u[0], ey = v[1] - u[1], nx = -ey / l, ny = ex / l; return (t, o) => { const x = u[0] + ex * t + nx * o, y = u[1] + ey * t + ny * o, e = at(x + 2 * nx, y + 2 * ny) + at(x - 2 * nx, y - 2 * ny) - 2 * at(x, y); return e === e ? cl(e, -nt * 6, nt * 6) / nt : 0; }; };
      const P0 = new Float32Array(n), P1 = new Float32Array(n), bw = Math.ceil(W / 8), bh = Math.ceil(H / 8), BL = new Float32Array(bw * bh), bn = new Float32Array(bw * bh); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, b = (y >> 3) * bw + (x >> 3); P0[i] = im.P[0][i] - im.P[1][i]; P1[i] = im.P[2][i] - im.P[1][i]; BL[b] += Y[i]; bn[b]++; } for (let i = 0; i < BL.length; i++) BL[i] /= bn[i];
      const lim = nt * 6, sum = (u, v, m) => { // u から v までの線のはっきりさ
        const dx = (v[0] - u[0]) / m, dy = (v[1] - u[1]) / m, l = Math.hypot(dx, dy) || 1, ax = -dy / l * 2, ay = dx / l * 2; let x = u[0] + cx + dx / 2 + 0.5, y = u[1] + cy + dy / 2 + 0.5, s = 0;
        for (let k = 0; k < m; k++, x += dx, y += dy) { if (x < 3 || y < 3 || x > W - 3 || y > H - 3) continue; const e = Y[(y + ay | 0) * W + (x + ax | 0)] + Y[(y - ay | 0) * W + (x - ax | 0)] - 2 * Y[(y | 0) * W + (x | 0)]; s += e > lim ? 6 : e < -lim ? -6 : e / nt; } return s; };
      const memo = new Map(), fit = (l, u, v) => { // 両はしを少しずつ動かして、線がいちばんはっきりするところ
        const key = [u, v].map(o => o.map(x => Math.round(x / 3)).join()).join(':'), m = memo.get(key); if (m) return m; const n = 40, len = Math.hypot(v[0] - u[0], v[1] - u[1]), nx = -(v[1] - u[1]) / len, ny = (v[0] - u[0]) / len; let b = null;
        const go = (a0, b0, st, R) => { for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const p = a0 + i * st, q = b0 + j * st, U = [u[0] + nx * p, u[1] + ny * p], Z = [v[0] + nx * q, v[1] + ny * q]; const s = sum(U, Z, n) - (Math.abs(p) + Math.abs(q)) * 0.4; if (!b || s > b[0] + 0.01) b = [s, U, Z, p, q]; } };
        if (only) { go(0, 0, 4, 3); go(b[3], b[4], 2, 1); } else go(0, 0, 2, 3); go(b[3], b[4], 1, 1); memo.set(key, b); return b; };
      // 直角に出会う2本の線がはっきりしていれば、それぞれの切れ目から残りの2辺を決める（ふちの半分が見えない紙のため）
      const sg = [], mn = Math.min(W, H) * 0.16; for (const l of L) if (!l.e) { let a = -1, last = -99; for (let j = 0; j <= 2 * l.z + 1; j++) { const on = j <= 2 * l.z && l.V[j] > 0.3; if (on) { if (a < 0) a = j; last = j; } else if (a >= 0 && j - last > 14) { if (last - a > mn) sg.push([l, ...[a, last].map(j => [l.r * l.c - (j - l.z) * l.s, l.r * l.s + (j - l.z) * l.c])]); a = -1; } } }
      const D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), more = []; for (let i = 0; i < sg.length; i++) for (let j = i + 1; j < sg.length; j++) { let d = Math.abs(sg[i][0].t - sg[j][0].t); if (d > 90) d = 180 - d; if (d < 62) continue; const x = X(sg[i][0], sg[j][0]); if (!x) continue;
        for (const e of [1, 2]) for (const g of [1, 2]) { const w = Math.max(D2(sg[i][e], x), D2(sg[j][g], x)); if (w > 16) continue; const a = sg[i][3 - e], b = sg[j][3 - g], p = [x, a, [a[0] + b[0] - x[0], a[1] + b[1] - x[1]], b]; if (p.some(o => Math.abs(o[0]) > mx || Math.abs(o[1]) > my)) continue; const ar = Math.abs((a[0] - x[0]) * (b[1] - x[1]) - (a[1] - x[1]) * (b[0] - x[0])) / n; if (ar < 0.04) continue; more.push({p, ar, E: 0, w: D2(a, x) + D2(b, x) - w * 4, Sd: [0, 1, 2, 3].map(k => [{e: 0}, p[k], p[(k + 1) % 4]])}); } }
      more.sort((a, b) => b.w - a.w); const old = []; if (pre) { const p = pre.map(o => [o[0] * W - cx, o[1] * H - cy]); let ar = 0; p.forEach((u, k) => { const v = p[(k + 1) % 4]; ar += u[0] * v[1] - u[1] * v[0]; }); old.push({p, ar: Math.abs(ar) / 2 / n, E: 0, Sd: [0, 1, 2, 3].map(k => [{e: 0}, p[k], p[(k + 1) % 4]])}); }
      const top = o => 1.35 * Math.pow(o.ar, 0.45) * (1 - o.E * 0.12); // この候補が取れる点のいちばん上。もう負けているものは調べない
      for (const o of old.concat(more.slice(0, 80), cand.slice(0, 180))) { if (best && top(o) <= best.s2) continue;
        const ls = o.Sd.map(([l, u, v]) => l.e ? [0, u, v] : fit(l, u, v)), P = ls.map((l, k) => { const a = ls[(k + 3) % 4], d = [a[2][0] - a[1][0], a[2][1] - a[1][1]], e = [l[2][0] - l[1][0], l[2][1] - l[1][1]], z = d[0] * e[1] - d[1] * e[0], t = ((l[1][0] - a[1][0]) * e[1] - (l[1][1] - a[1][1]) * e[0]) / z; return Math.abs(z) < 1e-6 ? o.p[k] : [a[1][0] + d[0] * t, a[1][1] + d[1] * t]; });
        let lo1 = 1, tot = 0, len = 0, es = 0, ext = 0; const end = [];
        for (let k = 0; k < 4; k++) {
          const u = P[k], v = P[(k + 1) % 4], l = Math.hypot(v[0] - u[0], v[1] - u[1]); len += l; if (o.Sd[k][0].e) { tot += l * 0.3; lo1 = Math.min(lo1, 0.3); end.push([1, 1]); continue; }
          const n = 64, r = [], ev = evs(u, v); for (let i = -14; i < n + 14; i++) { const t = (i + 0.5) / n; r.push([ev(t, -1), ev(t, 0), ev(t, 1)]); }
          const sm = i => { let b = -9; for (let d = 0; d < 3; d++) { let s = 0, c = 0; for (let j = i - 4; j <= i + 4; j++) if (r[j + 14]) { s += r[j + 14][d]; c++; } b = Math.max(b, s / c); } return cl((b - 0.7) / 1.1, 0, 1); }, av = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += sm(i); return s / (b - a); };
          const c = av(3, n - 3), a = av(3, 13), b = av(n - 13, n - 3); tot += c * l; lo1 = Math.min(lo1, c); end.push([a, b]); for (const e of [0, 1]) { let m = -9; const L2 = Math.max(16, l * 0.16); for (let d = -1; d < 2; d++) { let s = 0; for (let i = 0; i < 16; i++) { const t = (9 + L2 * i / 15) / l; s += ev(e ? 1 + t : -t, d); } m = Math.max(m, s / 16); } ext += cl((m - 1) / 1.2, 0, 1); }
        }
        if (best && top(o) * (tot / len * 0.6 + lo1 * 0.4) * (1 - Math.min(0.5, 0.12 * ext)) <= best.s2) continue;
        // 紙と机のわずかな色みの差（4辺とも同じ向きか）、紙の中に大きな黒いものが入っていないか
        const cen = [0, 1].map(i => (P[0][i] + P[1][i] + P[2][i] + P[3][i]) / 4), dc = [], gr = []; for (let k = 0; k < 4; k++) if (!o.Sd[k][0].e) {
          const u = P[k], v = P[(k + 1) % 4], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; let nx = -(v[1] - u[1]) / l, ny = (v[0] - u[0]) / l; if ((cen[0] - u[0]) * nx + (cen[1] - u[1]) * ny < 0) { nx = -nx; ny = -ny; } let a = 0, b = 0, c = 0;
          for (let i = 0; i < 40; i++) for (const d of [5, 8, 11]) { const t = (i + 0.5) / 40, x = u[0] + (v[0] - u[0]) * t + cx, y = u[1] + (v[1] - u[1]) * t + cy, X1 = Math.round(x + nx * d), Y1 = Math.round(y + ny * d), X2 = Math.round(x - nx * d), Y2 = Math.round(y - ny * d); if (X1 < 0 || X2 < 0 || Y1 < 0 || Y2 < 0 || X1 >= W || X2 >= W || Y1 >= H || Y2 >= H) continue; const p = Y1 * W + X1, q = Y2 * W + X2; a += cl(P0[p] - P0[q], -9, 9); b += cl(P1[p] - P1[q], -9, 9); c++; } if (c > 20) dc.push([a / c, b / c]); }
        for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const a = (i + 0.5) / 12, b = (j + 0.5) / 12, q = [0, 1].map(k => (P[0][k] * (1 - a) + P[1][k] * a) * (1 - b) + (P[3][k] * (1 - a) + P[2][k] * a) * b), x = (q[0] + cx) / 8 | 0, y = (q[1] + cy) / 8 | 0; if (x >= 0 && y >= 0 && x < bw && y < bh) gr.push(BL[y * bw + x]); }
        const md = gr.slice().sort((a, b) => a - b)[Math.floor(gr.length * 0.6)] || 1, dk = gr.filter(v => v < md * 0.5).length / Math.max(1, gr.length), mc = [0, 1].map(k => dc.reduce((s, d) => s + d[k], 0) / Math.max(1, dc.length)), ml = Math.hypot(...mc), hue = ml && dc.length > 2 ? cl(Math.min(...dc.map(d => (d[0] * mc[0] + d[1] * mc[1]) / ml)) - 0.4, 0, 1.2) / 1.2 : 0;
        let ang = 0; for (let k = 0; k < 4; k++) { const u = P[(k + 3) % 4], v = P[k], z = P[(k + 1) % 4], a = Math.atan2(u[1] - v[1], u[0] - v[0]) - Math.atan2(z[1] - v[1], z[0] - v[0]); ang += Math.abs(90 - Math.acos(cl(Math.cos(a), -1, 1)) * 180 / Math.PI); es += Math.max(0, 0.5 - Math.max(end[k][0], end[(k + 3) % 4][1])) * 2 + Math.max(0, 0.4 - Math.min(end[k][0], end[(k + 3) % 4][1])); }
        const mean = tot / len; Object.assign(o, {P, lo: lo1, mean, es, ext, ang, dk, hue, s2: (1 + 0.35 * hue) * (1 - Math.min(0.7, dk * 3)) * (mean * 0.6 + lo1 * 0.4) * Math.pow(o.ar, 0.45) * (1 - o.E * 0.12) * (1 - Math.min(0.5, 0.12 * ext)) * (1 - Math.min(0.6, 0.2 * es)) * (1 - Math.min(0.6, ang / 110))}); if (!best || o.s2 > best.s2) best = o;
      }
      if (!best) return null; return {q: order(best.P.map(o => [o[0] + cx, o[1] + cy])).map(o => [cl(o[0] / W, 0, 1), cl(o[1] / H, 0, 1)]), s: best.lo, ok: best.lo > 0.3 && best.mean > 0.72 && best.es + best.ang / 60 < 0.95 && best.ext < 2 && best.dk < 0.12 && !best.E, i: best};
    }
  }
  /** 左上から時計回りに並べる */
  function order(p) { const c = [0, 1].map(k => p.reduce((a, o) => a + o[k], 0) / 4), a = p.slice().sort((u, v) => Math.atan2(u[1] - c[1], u[0] - c[0]) - Math.atan2(v[1] - c[1], v[0] - c[0])); let b = 0; a.forEach((o, i) => { if (o[0] + o[1] < a[b][0] + a[b][1]) b = i; }); return a.slice(b).concat(a.slice(0, b)); }
  /** 大きい絵で、ふちの線を合わせ直す */
  function refine(src, q0) {
    const im = planes(shrink(src, 1100), 1), {W, H, P} = im, q = q0.map(o => [o[0] * W, o[1] * H]), at = (a, x, y) => a[cl(Math.round(y), 0, H - 1) * W + cl(Math.round(x), 0, W - 1)], ls = [], rg = Math.max(W, H) / 300 * 2.6;
    for (let k = 0; k < 4; k++) {
      const u = q[k], v = q[(k + 1) % 4], L = Math.hypot(v[0] - u[0], v[1] - u[1]), dx = (v[0] - u[0]) / L, dy = (v[1] - u[1]) / L, nx = dy, ny = -dx; let pt = []; // n は外向き
      if (u[0] < 6 && v[0] < 6 || u[1] < 6 && v[1] < 6 || u[0] > W - 7 && v[0] > W - 7 || u[1] > H - 7 && v[1] > H - 7) { ls.push([u, [dx, dy]]); continue; }
      const cand = []; for (let i = 0; i < 60; i++) { const t = L * (0.05 + 0.9 * i / 59), x = u[0] + dx * t, y = u[1] + dy * t; let bs = 0, bd = null, sg = 0;
        for (let d = -rg; d <= rg; d += 1) { let m = 0, sn = 0; for (const a of P) { let s = 0; for (let e = 1; e <= 4; e++) s += at(a, x + nx * (d + e), y + ny * (d + e)) - at(a, x + nx * (d - e), y + ny * (d - e)); if (Math.abs(s) > m) { m = Math.abs(s); sn = Math.sign(s); } } if (m > bs) { bs = m; bd = d; sg = sn; } }
        if (bs > 24) cand.push([t, bd, sg, bs]); }
      const pos = cand.filter(c => c[2] > 0).length, sgn = pos > cand.length / 2 ? 1 : -1; pt = cand.filter(c => c[2] === sgn).map(c => [c[0], c[1]]); if (pt.length < 15) { ls.push([u, [dx, dy]]); continue; }
      let a = 0, b = 0; const md = pt.map(p => p[1]).sort((x, y) => x - y)[pt.length >> 1]; let use = pt.filter(p => Math.abs(p[1] - md) < rg * 0.8);
      for (let r = 0; r < 4 && use.length > 8; r++) { const mt = use.reduce((s, p) => s + p[0], 0) / use.length, mdv = use.reduce((s, p) => s + p[1], 0) / use.length, sxx = use.reduce((s, p) => s + (p[0] - mt) ** 2, 0), sxy = use.reduce((s, p) => s + (p[0] - mt) * (p[1] - mdv), 0); b = sxx ? sxy / sxx : 0; a = mdv - b * mt; const e = pt.map(p => Math.abs(p[1] - a - b * p[0])), lim = Math.max(1.2, e.slice().sort((x, y) => x - y)[Math.floor(e.length * 0.7)]); use = pt.filter((p, i) => e[i] <= lim); }
      a -= 1; const p1 = [u[0] + nx * a, u[1] + ny * a], p2 = [v[0] + nx * (a + b * L), v[1] + ny * (a + b * L)], l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); ls.push([p1, [(p2[0] - p1[0]) / l2, (p2[1] - p1[1]) / l2]]); // 1つ内側にして、机の色が残らないようにする
    }
    const o = ls.map((l, k) => { const [p, d] = ls[(k + 3) % 4], [r, e] = l, z = d[0] * e[1] - d[1] * e[0]; if (Math.abs(z) < 0.2) return q[k]; const t = ((r[0] - p[0]) * e[1] - (r[1] - p[1]) * e[0]) / z; return [p[0] + d[0] * t, p[1] + d[1] * t]; });
    return o.map((p, k) => Math.hypot(p[0] - q[k][0], p[1] - q[k][1]) < rg * 4 ? [p[0] / W, p[1] / H] : q0[k]);
  }
  /** 斜めから撮った紙の、本当の縦横の比（横÷縦） */
  function ratio(q, w, h) {
    const m = q.map(o => [o[0] - w / 2, o[1] - h / 2, 1]), [m1, m2, m4, m3] = m, k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3), k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2), n2 = m2.map((x, i) => k2 * x - m1[i]), n3 = m3.map((x, i) => k3 * x - m1[i]), D = Math.max(w, h);
    let f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]), f = f2 > 0 ? Math.sqrt(f2) : 0; if (!(f > D * 0.6 && f < D * 1.7)) f = D * 0.8; const len = v => (v[0] * v[0] + v[1] * v[1]) / (f * f) + v[2] * v[2];
    let r = Math.sqrt(len(n2) / len(n3)); const d = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]), r0 = (d(0, 1) + d(3, 2)) / (d(0, 3) + d(1, 2)); if (!(r > r0 * 0.6 && r < r0 * 1.7)) r = r0;
    const A4 = Math.SQRT2; for (const x of [A4, 1 / A4]) if (Math.abs(r / x - 1) < 0.06) r = x; return r;
  }
  /** 紙だけを切り出して、まっすぐな1枚の絵にする。turn: 右に90度ずつ回す数 */
  function cut(im, q, turn, max) {
    max = max || 2200; const pt = im => q.map(o => [o[0] * im.w, o[1] * im.h]), size = p => { const d = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]); return [Math.max(d(0, 1), d(3, 2)), Math.max(d(0, 3), d(1, 2))]; }, r = ratio(pt(im), im.w, im.h);
    while (Math.max(...size(pt(im))) > max * 2) im = half(im); const W = im.w, H = im.h, S = im.d, p = pt(im); let [ow, oh] = size(p); if (ow / oh > r) oh = ow / r; else ow = oh * r; const z = Math.min(1, max / Math.max(ow, oh)); ow = Math.max(8, Math.round(ow * z)); oh = Math.max(8, Math.round(oh * z));
    // 出来上がりの点 → 写真の点（射影）
    const [a, b, c, e] = p, sx = a[0] - b[0] + c[0] - e[0], sy = a[1] - b[1] + c[1] - e[1], x1 = b[0] - c[0], y1 = b[1] - c[1], x2 = e[0] - c[0], y2 = e[1] - c[1], dt = x1 * y2 - x2 * y1, g = (sx * y2 - x2 * sy) / dt, j = (x1 * sy - sx * y1) / dt;
    const m0 = b[0] - a[0] + g * b[0], m1 = e[0] - a[0] + j * e[0], m2 = a[0], m3 = b[1] - a[1] + g * b[1], m4 = e[1] - a[1] + j * e[1], m5 = a[1]; turn = ((turn || 0) % 4 + 4) % 4; const tw = turn % 2 ? oh : ow, th = turn % 2 ? ow : oh, T = new Uint8ClampedArray(tw * th * 4), O = {d: T, w: tw, h: th}, xm = W - 1.001, ym = H - 1.001, W4 = W * 4;
    for (let y = 0; y < oh; y++) { const v = (y + 0.5) / oh, n0 = m1 * v + m2, n1 = m4 * v + m5, n2 = j * v + 1, st = [4, tw * 4, -4, -tw * 4][turn]; let t = [y * tw, tw - 1 - y, (oh - 1 - y) * tw + tw - 1, (ow - 1) * tw + y][turn] * 4;
      for (let x = 0; x < ow; x++, t += st) {
        const u = (x + 0.5) / ow, z = 1 / (g * u + n2); let X = (m0 * u + n0) * z - 0.5, Y = (m3 * u + n1) * z - 0.5; X = X < 0 ? 0 : X > xm ? xm : X; Y = Y < 0 ? 0 : Y > ym ? ym : Y;
        const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, i = (yi * W + xi) * 4, k = i + W4, w4 = fx * fy, w2 = fx - w4, w3 = fy - w4, w1 = 1 - fx - w3;
        T[t] = S[i] * w1 + S[i + 4] * w2 + S[k] * w3 + S[k + 4] * w4; T[t + 1] = S[i + 1] * w1 + S[i + 5] * w2 + S[k + 1] * w3 + S[k + 5] * w4; T[t + 2] = S[i + 2] * w1 + S[i + 6] * w2 + S[k + 2] * w3 + S[k + 6] * w4; T[t + 3] = 255;
      } }
    if (!q.every(o => Math.min(o[0], 1 - o[0]) < 0.004 && Math.min(o[1], 1 - o[1]) < 0.004)) clean(O); return O;
  }
  /** 影をうすくして、紙を白くする。色つきの伝票や朱印の色は残す */
  function clean(O) {
    const W = O.w, H = O.h, D = O.d, B = Math.max(12, Math.round(Math.max(W, H) / 48)), gw = Math.ceil(W / B), gh = Math.ceil(H / B), bg = new Float32Array(gw * gh), pc = [[], [], []], hist = new Uint32Array(256);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) { // ますごとの紙の明るさ（明るい方から2割のところ）
      hist.fill(0); let n = 0; const sum = [0, 0, 0]; for (let y = gy * B; y < Math.min(H, gy * B + B); y += 2) for (let x = gx * B; x < Math.min(W, gx * B + B); x += 2) { const i = (y * W + x) * 4; hist[Math.max(D[i], D[i + 1], D[i + 2]) | 0]++; n++; }
      let c = 0, v = 255; while (v > 0 && (c += hist[v]) < n * 0.2) v--; bg[gy * gw + gx] = v;
      let k = 0; for (let y = gy * B; y < Math.min(H, gy * B + B); y += 4) for (let x = gx * B; x < Math.min(W, gx * B + B); x += 4) { const i = (y * W + x) * 4; if (Math.max(D[i], D[i + 1], D[i + 2]) >= v - 6) { sum[0] += D[i]; sum[1] += D[i + 1]; sum[2] += D[i + 2]; k++; } } if (k) for (let q = 0; q < 3; q++) pc[q].push(sum[q] / k / Math.max(1, v));
    }
    const mid = a => a.sort((x, y) => x - y)[a.length >> 1], hi = mid([...bg]); // 黒くぬられたところ（写真や塗りつぶし）は、まわりの紙に合わせる
    let g1 = new Float32Array(bg.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let m = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < gw && Y < gh) m = Math.max(m, bg[Y * gw + X]); } const v = bg[y * gw + x]; g1[y * gw + x] = v < m * 0.5 ? m * 0.85 : v; }
    for (let r = 0; r < 2; r++) { const t = new Float32Array(g1.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < gw && Y < gh) { s += g1[Y * gw + X]; c++; } } t[y * gw + x] = s / c; } g1 = t; }
    for (let i = 0; i < g1.length; i++) g1[i] = Math.max(g1[i], hi * 0.45, 40);
    const col = pc.map(mid), top = Math.max(...col), low = Math.min(...col), sat = 1 - low / top, lit = low === col[2] ? sat < 0.24 && col[1] / top > 0.94 - sat * 0.45 : sat < (low === col[0] ? 0.12 : 0.07), wb = col.map(c => lit ? top / c : 1); // 照明の色かぶり（電球の黄色、日かげの青）は白に直す。ピンクや黄色の伝票の色は残す
    const X0 = new Int32Array(W), X1 = new Int32Array(W), FX = new Float32Array(W), row = new Float32Array(gw); for (let x = 0; x < W; x++) { const X = cl((x + 0.5) / B - 0.5, 0, gw - 1); X0[x] = X | 0; X1[x] = Math.min(gw - 1, (X | 0) + 1); FX[x] = X - (X | 0); }
    const [w0, w1, w2] = wb.map(v => v * 255 / 0.8), of = 0.16 * 255 / 0.8;
    for (let y = 0, i = 0; y < H; y++) { const Y = cl((y + 0.5) / B - 0.5, 0, gh - 1), y0 = Y | 0, y1 = Math.min(gh - 1, y0 + 1), fy = Y - y0; for (let x = 0; x < gw; x++) row[x] = g1[y0 * gw + x] * (1 - fy) + g1[y1 * gw + x] * fy;
      for (let x = 0; x < W; x++, i += 4) { const f = FX[x], b = 1 / (row[X0[x]] * (1 - f) + row[X1[x]] * f); D[i] = D[i] * w0 * b - of; D[i + 1] = D[i + 1] * w1 * b - of; D[i + 2] = D[i + 2] * w2 * b - of; } }
  }
  // 仕事の受付。急ぐもの（探す・小さく切り出す）を先に、保存用の大きい絵は手のあいたときに作る
  const im = new Map(), job = [], RANK = {open: 0, find: 0, cut: 0, live: 1, page: 2, photo: 3, close: 4}; let on = false;
  const jpg = async (o, k) => { if (typeof OffscreenCanvas === 'undefined') return null; const c = new OffscreenCanvas(o.w, o.h), g = c.getContext('2d'); if (!g || !c.convertToBlob) return null; g.putImageData(new ImageData(o.d, o.w, o.h), 0, 0); return c.convertToBlob({type: 'image/jpeg', quality: k}); };
  const slim = f => f && {q: f.q, ok: f.ok, mean: f.i.mean}, DO = {
    open: m => { im.set(m.id, {d: m.d, w: m.w, h: m.h}); }, close: m => { im.delete(m.id); },
    live: m => follow({d: m.d, w: m.w, h: m.h}, m.first), find: m => slim(find(im.get(m.id), true, m.hint)), cut: m => cut(im.get(m.id), m.q, m.turn, m.max),
    page: async m => { const o = cut(im.get(m.id), m.q, m.turn), b = await jpg(o, 0.85); return b ? {b: await b.arrayBuffer(), w: o.w, h: o.h} : o; }, photo: async m => ({b: await jpg(im.get(m.id), 0.9)})
  };
  async function work() {
    if (on) return; on = true; while (job.length) {
      let k = 0; job.forEach((m, i) => { if (RANK[m.op] < RANK[job[k].op]) k = i; }); const m = job.splice(k, 1)[0], r = {n: m.n}; try { r.v = await DO[m.op](m); } catch (e) { r.err = String(e && e.message || e); }
      const v = r.v, tr = v && v.d ? [v.d.buffer] : v && v.b instanceof ArrayBuffer ? [v.b] : []; port.postMessage(r, tr); await new Promise(z => setTimeout(z)); // ここで次の仕事を受け取る
    } on = false;
  }
  port.onmessage = e => { job.push(e.data); work(); }; port.postMessage({hi: 1}); return {find, look, cut, shrink};
};
window.LHScan = (function () {
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }, cl = (x, a, b) => x < a ? a : x > b ? b : x, g2 = c => c.getContext('2d', {willReadFrequently: true});
  function small(src, w, h, max) {
    let k = Math.min(1, max / Math.max(w, h)), s = src, a = w, b = h; const W = Math.round(w * k), H = Math.round(h * k);
    while (a > W * 2) { const c = cv(a / 2, b / 2); g2(c).drawImage(s, 0, 0, c.width, c.height); s = c; a = c.width; b = c.height; }
    const c = cv(W, H); g2(c).drawImage(s, 0, 0, W, H); return c;
  }
  // ---- 裏とのやりとり ----
  // 裏は2つ。0: 紙を探す・小さく切り出す（すぐ見せるもの） 1: 保存用の大きい絵を作る（次を撮るのを待たせない）
  const boss = [null, null], wait = new Map(); let no = 0; const got = e => { const r = e.data, p = wait.get(r.n); if (!p) return; wait.delete(r.n); r.err ? p[1](r.err) : p[0](r.v); };
  const here = () => { const port = {postMessage: r => got({data: r})}; CORE(port); return {postMessage: d => port.onmessage({data: d})}; };
  const start = k => boss[k] || (boss[k] = new Promise(ok => { try {
    const w = new Worker(URL.createObjectURL(new Blob(['(' + CORE + ')(self)'], {type: 'text/javascript'}))); let up = false; w.onmessage = e => { if (e.data.hi) { up = true; ok(w); } else got(e); };
    w.onerror = () => { if (!up) return ok(here()); boss[k] = null; for (const [n, p] of wait) if (p[2] === k) { wait.delete(n); p[1]('もう一度お願いします'); } }; } catch (e) { ok(here()); } }));
  const ask = async (k, op, o, tr) => { const w = await start(k); return new Promise((ok, ng) => { const n = ++no; wait.set(n, [ok, ng, k]); w.postMessage({op, n, ...o}, tr || []); }); };
  const back = o => { const c = cv(o.w, o.h); c.getContext('2d').putImageData(new ImageData(o.d, o.w, o.h), 0, 0); return c; }, jpg = (c, k) => new Promise((ok, ng) => c.toBlob(b => b ? ok(b) : ng('写真が大きすぎます'), 'image/jpeg', k));
  /** 1枚の写真を裏にあずける。find: 四隅 {q: [左上, 右上, 右下, 左下]（0〜1）, ok: そのまま使ってよいか} か null、cut: 切り出した絵、page: 保存用のJPEG、photo: 元の写真のJPEG */
  function open(c) {
    const id = ++no, up = [0, 0], go = (k, op, o) => { if (!up[k]) { up[k] = 1; const w = c.width, h = c.height, d = g2(c).getImageData(0, 0, w, h).data; ask(k, 'open', {id, d, w, h}, [d.buffer]).catch(() => {}); } return ask(k, op, {id, ...o}); }, shut = k => { if (up[k]) ask(k, 'close', {id}).catch(() => {}); up[k] = 0; };
    return {find: hint => go(0, 'find', {hint}), cut: async (q, turn, max) => { try { return back(await go(0, 'cut', {q, turn, max})); } finally { shut(0); } }, close: () => { shut(0); shut(1); },
      page: async (q, turn) => { const o = await go(1, 'page', {q, turn}); return o.b ? {b: new Uint8Array(o.b), w: o.w, h: o.h} : {b: new Uint8Array(await (await jpg(back(o), 0.85)).arrayBuffer()), w: o.w, h: o.h}; }, photo: async () => (await go(1, 'photo')).b || jpg(c, 0.9)};
  }
  // ---- 画面 ----
  const css = document.createElement('style'); css.textContent = `
.lhl{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.lhp{position:absolute;inset:0;background:#000;display:flex;align-items:center;justify-content:center;padding:48px 14px calc(232px + env(safe-area-inset-bottom))}
.lhp canvas,.lhp img{max-width:100%;max-height:100%;box-shadow:0 0 0 2px var(--g)}
.lhe{position:absolute;inset:0;background:#000;z-index:5}
.lhe canvas{position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none}
.lhe .lp{width:132px;height:132px;top:calc(10px + env(safe-area-inset-top));border-radius:50%;border:2px solid var(--g);background:#000;display:none;pointer-events:none}
.lhe .bb{position:absolute;left:0;right:0;bottom:0;display:flex;gap:8px;padding:14px 12px calc(14px + env(safe-area-inset-bottom));background:#000}
.lhe .bb button{flex:1;font:inherit;font-weight:700;min-height:52px;border-radius:10px;border:1px solid var(--l);background:#111;color:var(--ink)}
.lhe .bb .go{flex:1.6;background:var(--gg);border-color:var(--g);color:#111}.lhe .bb .go:disabled{opacity:.4}`; document.head.appendChild(css);
  const GOLD = '#f0c75e', path = (g, p) => { g.beginPath(); p.forEach((o, i) => i ? g.lineTo(o[0], o[1]) : g.moveTo(o[0], o[1])); g.closePath(); };
  /** カメラに映っている紙を金色の線で囲み続ける。on() が偽のあいだは休む。off() で終わり、last() は今見つかっている紙 */
  function live(v, on) {
    const c = document.createElement('canvas'), b = document.createElement('canvas'); c.className = 'lhl'; v.after(c); const g = c.getContext('2d'), bg = b.getContext('2d', {willReadFrequently: false}); let end = false, to = null, cur = null, raf = 0, first = true, hint = null;
    const paint = () => { // 線は前の場所から次の場所へなめらかに動かす
      raf = 0; if (end) return; const r = devicePixelRatio || 1, cw = c.clientWidth, ch = c.clientHeight, W = v.videoWidth, H = v.videoHeight, k = Math.min(cw / W, ch / H); if (c.width !== Math.round(cw * r) || c.height !== Math.round(ch * r)) { c.width = Math.round(cw * r); c.height = Math.round(ch * r); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); if (!to) { cur = null; return; } let far = 0; if (cur) to.forEach((o, i) => { far = Math.max(far, Math.hypot(o[0] - cur[i][0], o[1] - cur[i][1])); });
      cur = !cur || far > 0.25 || far < 0.0015 ? to : cur.map((o, i) => [o[0] + (to[i][0] - o[0]) * 0.35, o[1] + (to[i][1] - o[1]) * 0.35]);
      g.scale(r, r); path(g, cur.map(o => [(cw - W * k) / 2 + o[0] * W * k, (ch - H * k) / 2 + o[1] * H * k])); g.fillStyle = 'rgba(240,199,94,.16)'; g.fill(); g.strokeStyle = GOLD; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); if (cur !== to) raf = requestAnimationFrame(paint);
    }, show = q => { to = q; if (!raf) raf = requestAnimationFrame(paint); };
    const tick = async () => { if (end) return; let ms = 160; if (on() && v.videoWidth) try {
      const t = performance.now(), k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k); if (b.width !== w || b.height !== h) { b.width = w; b.height = h; } bg.imageSmoothingQuality = 'medium'; bg.drawImage(v, 0, 0, w, h); const d = bg.getImageData(0, 0, w, h).data;
      const f = await ask(0, 'live', {d, w, h, first}, [d.buffer]); first = false; if (end) return; hint = on() && f.ok ? {way: f.way, q: f.q, at: performance.now()} : null; show(on() ? f.q : null); ms = Math.max(50, (performance.now() - t) * 0.4);
    } catch (e) { ms = 500; } else { first = true; show(null); } setTimeout(tick, ms); }; tick();
    return {off: () => { end = true; cancelAnimationFrame(raf); c.remove(); }, last: () => hint && performance.now() - hint.at < 1500 ? hint : null};
  }
  /** 切り出した紙を少しのあいだ大きく見せる。触ったら true（直したい）、そのままなら false */
  function peek(front, pic, ms) {
    return new Promise(done => { const el = document.createElement('div'); el.className = 'lhp'; el.appendChild(pic); front.before(el); let t = 0; const fin = x => { clearTimeout(t); el.remove(); peek.off = null; done(x); }; peek.off = () => fin(false); el.onclick = () => fin(true); t = setTimeout(() => fin(false), ms); });
  }
  /** 四隅を指で直す画面。返す形: {q, turn}。「消す」は null */
  function edit(box, src, w, h, q0, turn0) {
    return new Promise(done => {
      const el = document.createElement('div'); el.className = 'lhe'; el.innerHTML = '<canvas class="ph"></canvas><canvas class="lp"></canvas><div class="bb"><button type="button" data-e="x">消す</button><button type="button" data-e="r">回す</button><button type="button" data-e="a">全体</button><button type="button" class="go" data-e="ok">決定</button></div>'; box.appendChild(el);
      const [c, lp] = el.querySelectorAll('canvas'), g = c.getContext('2d'), lg = lp.getContext('2d'), go = el.querySelector('.go'), R = 64, Z = 2.6; let q = q0.map(o => o.slice()), turn = turn0 || 0, r, B, scr, drag = null;
      const to = o => { const [x, y] = o, u = turn === 0 ? [x, y] : turn === 1 ? [1 - y, x] : turn === 2 ? [1 - x, 1 - y] : [y, 1 - x]; return [B.x + u[0] * B.w, B.y + u[1] * B.h]; };
      const from = p => { const x = cl((p[0] - B.x) / B.w, 0, 1), y = cl((p[1] - B.y) / B.h, 0, 1); return turn === 0 ? [x, y] : turn === 1 ? [y, 1 - x] : turn === 2 ? [1 - x, 1 - y] : [1 - y, x]; };
      const photo = (g, s) => { g.save(); g.translate(B.x + B.w / 2, B.y + B.h / 2); g.rotate(turn * Math.PI / 2); const [a, b] = turn % 2 ? [B.h, B.w] : [B.w, B.h]; g.drawImage(s, -a / 2, -b / 2, a, b); g.restore(); };
      const good = () => { let s = 0; for (let k = 0; k < 4; k++) { const [u, v, z] = [0, 1, 2].map(i => { const o = q[(k + i) % 4]; return [o[0] * w, o[1] * h]; }), A = (v[0] - u[0]) * (z[1] - v[1]) - (v[1] - u[1]) * (z[0] - v[0]); if (A <= 0) return false; s += u[0] * v[1] - u[1] * v[0]; } return s / 2 > w * h * 0.01; };
      const draw = () => {
        const ok = good(), P = q.map(to), cw = c.width / r, ch = c.height / r; go.disabled = !ok; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, cw, ch); photo(g, scr);
        g.beginPath(); g.rect(0, 0, cw, ch); P.forEach((o, i) => i ? g.lineTo(o[0], o[1]) : g.moveTo(o[0], o[1])); g.closePath(); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill('evenodd');
        const line = (g, lw) => { path(g, P); g.strokeStyle = ok ? GOLD : '#ff5a4d'; g.lineWidth = lw; g.stroke(); }; line(g, 2.5);
        P.forEach((o, i) => { g.beginPath(); g.arc(o[0], o[1], drag && drag.i === i ? 17 : 12, 0, 7); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); g.strokeStyle = ok ? GOLD : '#ff5a4d'; g.lineWidth = 3; g.stroke(); });
        lp.style.display = drag ? 'block' : 'none'; if (!drag) return; const o = P[drag.i]; lp.style.left = drag.px > cw / 2 ? '10px' : 'auto'; lp.style.right = drag.px > cw / 2 ? 'auto' : '10px'; lp.width = lp.height = R * 2 * r;
        lg.setTransform(r, 0, 0, r, 0, 0); lg.translate(R, R); lg.scale(Z, Z); lg.translate(-o[0], -o[1]); photo(lg, src); line(lg, 1); lg.setTransform(r, 0, 0, r, 0, 0); lg.strokeStyle = '#fff'; lg.lineWidth = 1; lg.beginPath(); lg.moveTo(R - 9, R); lg.lineTo(R + 9, R); lg.moveTo(R, R - 9); lg.lineTo(R, R + 9); lg.stroke();
      };
      const lay = () => { r = devicePixelRatio || 1; const cw = el.clientWidth, ch = el.clientHeight, bb = el.querySelector('.bb').offsetHeight, m = 22, [a, b] = turn % 2 ? [h, w] : [w, h], k = Math.min((cw - m * 2) / a, (ch - bb - m * 2) / b); c.width = cw * r; c.height = ch * r; B = {w: a * k, h: b * k}; B.x = (cw - B.w) / 2; B.y = (ch - bb - B.h) / 2; scr = small(src, w, h, Math.max(a, b) * k * r); draw(); };
      const at = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
      c.onpointerdown = e => { const p = at(e), P = q.map(to); let i = 0; P.forEach((o, k) => { if (Math.hypot(o[0] - p[0], o[1] - p[1]) < Math.hypot(P[i][0] - p[0], P[i][1] - p[1])) i = k; }); drag = {i, dx: P[i][0] - p[0], dy: P[i][1] - p[1], px: p[0]}; try { c.setPointerCapture(e.pointerId); } catch (x) {} draw(); }; // 角から離れたところを持っても動かせる（指で角がかくれない）
      c.onpointermove = e => { if (!drag) return; const p = at(e); drag.px = p[0]; q[drag.i] = from([p[0] + drag.dx, p[1] + drag.dy]); draw(); }; c.onpointerup = c.onpointercancel = () => { drag = null; draw(); };
      const fin = x => { removeEventListener('resize', lay); el.remove(); done(x); }; addEventListener('resize', lay);
      el.querySelector('.bb').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.e; if (k === 'x') return fin(null); if (k === 'ok') return good() && fin({q, turn}); if (k === 'r') turn = (turn + 1) % 4; if (k === 'a') q = [[0, 0], [1, 0], [1, 1], [0, 1]]; lay(); };
      lay();
    });
  }
  return {open, small, live, peek, edit, core: () => CORE({postMessage() {}})};
})();
})();
