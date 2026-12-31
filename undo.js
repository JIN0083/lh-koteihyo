// 「1つ前に戻す」: 直したことを新しい順に覚えておく。画面ごと、伝票ごとに1つずつ持つ（desk.js・price.js・ledger.js。管理表の表は grid.js の中）
// 覚えるのは「元に戻す関数」。戻したあと、やり直すための関数を返す。ほかに返すもの:
//   false だめだった（もう1回だけ押せるように残す）、null 「もどる」を押した（残す）、undefined もう戻すものが無い（1つ前のものへ進む）
// 関数に付ける印: of これが同じものは cut でまとめて忘れる、live false になったら忘れる
window.LHUndo = ping => {
  const un = [], re = []; let on = false;
  const sweep = a => { while (a.length && a[a.length - 1].live && !a[a.length - 1].live()) a.pop(); return a.length; }, off = (a, f) => { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  async function run(a, b) {
    if (on) return; on = true;
    try { while (sweep(a)) { const f = a[a.length - 1], g = await f(); if (g === null) return; if (g === false) { if (f.ng) off(a, f); f.ng = 1; return; } off(a, f); if (g) return void b.push(g); } } finally { on = false; ping(); }
  }
  return {
    n: () => sweep(un), r: () => sweep(re), back: () => run(un, re), fwd: () => run(re, un),
    /** tag: 同じ印のものが続けて来たら（日付を打っている途中など）、1つにまとめる */
    add(f, tag) { const l = un[un.length - 1], t = Date.now(); re.length = 0; if (tag && l && l.tag === tag && t - l.at < 1500) l.at = t; else { f.tag = tag; f.at = t; un.push(f); if (un.length > 100) un.shift(); } ping(); },
    more() { re.length = 0; ping(); }, cut(o) { un.slice().filter(f => f.of === o).forEach(f => off(un, f)); ping(); }
  };
};
