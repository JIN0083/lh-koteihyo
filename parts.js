// 車の図から部品を選ぶ見積。図は自社で描いたもの。工数と部品代は、この画面で前に入れた自社の数字だけを候補に出す（コグニの指数や部品代は使わない）
// 伝票の行に c: 2（図から入れた印。料金表には足さない）と b: '部品.作業'（どの部品の何の作業か）を付けて残すので、開き直しても図に色がつき、次の車の候補にもなる
window.LHParts = (function () {
  const S = s => String(s ?? ''), esc = s => S(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])), num = x => { const n = Number(S(x).normalize('NFKC').replace(/[,¥\s]/g, '')); return isFinite(n) ? n : 0; }, blank = x => S(x).trim() === '', yen = n => Math.round(n).toLocaleString('ja-JP'), f1 = n => S(Math.round(n * 10) / 10);
  const money = x => blank(x) || !isFinite(Number(S(x).replace(/,/g, ''))) ? S(x) : Number(S(x).replace(/,/g, '')).toLocaleString('ja-JP', {maximumFractionDigits: 3});

  // ===== 部品と作業 =====
  const OP = {re: ['取替', '#d8452e'], rr: ['脱着', '#2f9e5b'], bk: ['板金', '#e8921c'], fx: ['修理', '#e8921c'], fr: ['修正', '#e8921c'], pt: ['塗装', '#2b74cf'], wk: ['作業', '#7a5bc7']}, A = ['re', 'rr', 'bk', 'pt'], B = ['re', 'rr', 'fx', 'pt'], G = ['re', 'rr'], F = ['re', 'fr', 'pt'], W = ['wk'];
  // [名前, できる作業, 左右があるか]
  const P = {
    fbp: ['フロントバンパー', B], rbp: ['リヤバンパー', B], hood: ['ボンネット', A], roof: ['ルーフ', A], gate: ['バックドア', A], trunk: ['トランクリッド', A], grl: ['フロントグリル', B], ws: ['フロントガラス', G], rg: ['リヤガラス', G],
    ffen: ['フロントフェンダー', A, 1], fdoor: ['フロントドア', A, 1], rdoor: ['リヤドア', A, 1], sdoor: ['スライドドア', A, 1], qtr: ['クォーターパネル', A, 1], sill: ['サイドシル', A, 1], lamp: ['ヘッドランプ', G, 1], tail: ['テールランプ', G, 1], mir: ['ドアミラー', B, 1], fgl: ['フロントドアガラス', G, 1], rgl: ['リヤドアガラス', G, 1], qgl: ['クォーターガラス', G, 1], fwh: ['フロントホイール', B, 1], rwh: ['リヤホイール', B, 1], fog: ['フォグランプ', G, 1],
    rad: ['ラジエーター', G], cond: ['コンデンサー', G], finn: ['フロントインナーフェンダー', B, 1],
    // 内板骨格
    csup: ['コアサポート', ['re', 'rr', 'fr', 'pt']], frein: ['フロントバンパー補強材', G], rrein: ['リヤバンパー補強材', G], fmem: ['フロントサイドメンバー', F, 1], apr: ['フロントエプロン', F, 1], dash: ['ダッシュパネル', F], fpil: ['フロントピラー', F, 1], cpil: ['センターピラー', F, 1], rpil: ['リヤピラー', F, 1], rail: ['ルーフサイドレール', F, 1], sili: ['サイドシルインナー', F, 1], ffl: ['フロントフロア', F], xmem: ['クロスメンバー', F], rflr: ['リヤフロア', F], whs: ['リヤホイールハウス', F, 1], rmem: ['リヤサイドメンバー', F, 1], bpan: ['バックパネル', F],
    fix: ['フレーム修正機 固定', W], meas: ['ボデー計測', W], algn: ['4輪アライメント', W], aim: ['エーミング', W], diag: ['故障診断', W]
  };
  const INNER = ['rad', 'cond', 'finn'], WORK = ['fix', 'meas', 'algn', 'aim', 'diag'], SH = {h: '軽・コンパクト', s: 'セダン', v: 'ミニバン・バン'}, BONE = {}; 'csup frein rrein fmem apr dash fpil cpil rpil rail sili ffl xmem rflr whs rmem bpan'.split(' ').forEach(k => BONE[k] = 1);
  const of = id => { const [a, s] = id.split('_'); return P[a] && {a, s: s || '', n: P[a][0] + (s ? s === 'L' ? ' 左' : ' 右' : ''), ops: P[a][1]}; }, cut = b => { const i = S(b).lastIndexOf('.'); return i < 0 ? ['', ''] : [b.slice(0, i), b.slice(i + 1)]; };

  // ===== 車の図 =====
  const SHAPE = {
    h: {nose: [20, 128], hf: [34, 88], cowl: [130, 65], ra: [180, 25], rb: [380, 22], back: [428, 80], tail: [440, 128], xf: 88, xr: 372, xd: 131, xp: 236, xq: 336, xt: 330, qg: 1, w: [62, 80], gx: 398},
    s: {nose: [16, 126], hf: [30, 92], cowl: [146, 71], ra: [206, 31], rb: [296, 30], deck: [368, 70], back: [436, 78], tail: [446, 126], xf: 86, xr: 368, xd: 143, xp: 240, xq: 332, xt: 290, w: [57, 80], gx: 0},
    v: {nose: [18, 126], hf: [26, 86], cowl: [88, 60], ra: [142, 15], rb: [424, 14], back: [441, 76], tail: [445, 128], xf: 80, xr: 370, xd: 122, xp: 222, xq: 326, xt: 326, qg: 1, w: [72, 82], gx: 420}
  }, SY = 149, WY = 146, R = 35, BY = 114;
  const dx = y => Math.sqrt(R * R - (WY - y) * (WY - y)), n1 = a => a.map(x => typeof x === 'number' ? Math.round(x * 10) / 10 : x).join(' ');
  /** 横から見た図（前が左）。[部品, 線, 種類]。種類: g=ガラス、l=ランプ */
  function side(k) {
    const t = SHAPE[k], [cx, cy] = t.cowl, by = cy + 3, br = cy + 1, sd = k === 'v' ? 'sdoor' : 'rdoor', o = [], ry = t.ra[1], ax = x => { const u = (x - cx) / (t.ra[0] - cx); return cy + (ry - cy) * u; }, ex = t.xr - R * Math.cos(0.75), ey = WY - R * Math.sin(0.75), lx = t.hf[0] + 34, ly = t.hf[1] + (cy - t.hf[1]) * 34 / (cx - t.hf[0]);
    const cq = t.deck ? `L${n1(t.rb)} Q${n1([t.rb[0] + 14, t.rb[1] + 2, t.deck[0] - 22, t.deck[1] - 22])} L${n1(t.deck)} Q${n1([t.deck[0] + 30, t.deck[1] - 3, t.back[0] - 6, t.back[1]])}` : `L${n1([t.rb[0] - 4, t.rb[1]])} Q${n1([t.rb[0] + 9, t.rb[1] + 1, t.rb[0] + 14, t.rb[1] + 12])} L${n1([t.back[0] - 3, t.back[1]])}`, tx = t.back[0];
    o.body = `M${n1(t.nose)} C${n1([t.nose[0] - 2, 108, t.hf[0] - 10, t.hf[1] + 12, ...t.hf])} C${n1([t.hf[0] + 26, t.hf[1] - 12, cx - 34, cy + 3, cx, cy])} L${n1([t.ra[0] - 8, ry + 6])} Q${n1([...t.ra, t.ra[0] + 14, ry - 2])} ${cq} C${n1([t.back[0] + 8, t.back[1] + 14, t.tail[0], 108, ...t.tail])} L${n1([t.tail[0] - 4, SY + 3])} L${n1([t.nose[0] + 6, SY + 3])} Z`;
    o.push(['fbp', `M${n1([t.nose[0] + 3, BY - 4])} Q${n1([t.nose[0] - 3, 128, t.nose[0] + 4, SY + 1])} Q${n1([t.nose[0] + 8, SY + 5, t.nose[0] + 18, SY + 5])} L${n1([t.xf - R, SY + 5])} L${n1([t.xf - R, WY])} A${n1([R, R, 0, 0, 1, t.xf - dx(BY), BY])} Z`]);
    o.push(['ffen', `M${n1([lx, ly + 3])} C${n1([lx + 20, ly - 5, cx - 30, cy + 8, t.xd, by])} L${n1([t.xd, SY])} L${n1([t.xf + dx(SY), SY])} A${n1([R, R, 0, 0, 0, t.xf - dx(BY), BY])} L${n1([t.nose[0] + 5, BY - 5])} L${n1([lx + 3, t.hf[1] + 14])} Z`]);
    o.push(['lamp', `M${n1([t.hf[0] - 5, t.hf[1] + 7])} Q${n1([t.hf[0] + 12, t.hf[1] - 6, lx, ly + 3])} L${n1([lx + 3, t.hf[1] + 13])} Q${n1([t.hf[0] + 14, t.hf[1] + 21, t.nose[0] + 5, t.hf[1] + 20])} Z`, 'l']);
    o.push(['sill', `M${n1([t.xf + dx(SY), SY])} L${n1([t.xr - dx(SY), SY])} L${n1([t.xr - R, SY + 7])} L${n1([t.xf + R, SY + 7])} Z`]);
    o.push(['fdoor', `M${n1([t.xd, SY])} L${n1([t.xd, by])} L${n1([t.xd + 5, ax(t.xd + 5) + 5])} L${n1([t.ra[0] - 4, ry + 9])} Q${n1([t.ra[0] + 4, ry + 4, t.ra[0] + 16, ry + 4])} L${n1([t.xp, ry + 3])} L${n1([t.xp, SY])} Z`]);
    o.push([sd, `M${n1([t.xp, SY])} L${n1([t.xp, ry + 3])} L${n1([t.xt - 8, ry + 3])} Q${n1([t.xt, ry + 3, t.xt + 3, ry + 9])} L${n1([t.xq, br])} L${n1([t.xq, ey - 8])} Q${n1([t.xq, ey - 2, ex, ey])} A${n1([R, R, 0, 0, 0, t.xr - dx(SY), SY])} Z`]);
    o.push(['qtr', `M${n1([t.xq, br])} L${n1([t.xt + 3, ry + 9])} L${n1([t.xt - 1, ry + 3])} ${cq} Q${n1([tx + 3, t.back[1] + 6, tx + 3, BY - 2])} L${n1([t.xr + dx(BY), BY])} A${n1([R, R, 0, 0, 0, ex, ey])} Q${n1([t.xq, ey - 2, t.xq, ey - 8])} Z`]);
    o.push(['rbp', `M${n1([t.xr + dx(BY), BY])} L${n1([t.tail[0] - 4, BY - 3])} Q${n1([t.tail[0] + 4, 130, t.tail[0] - 3, SY + 1])} Q${n1([t.tail[0] - 6, SY + 5, t.tail[0] - 14, SY + 5])} L${n1([t.xr + R, SY + 5])} L${n1([t.xr + R, WY])} A${n1([R, R, 0, 0, 0, t.xr + dx(BY), BY])} Z`]);
    o.push(['tail', k === 's' ? `M${n1([tx - 30, t.back[1] + 5])} L${n1([tx + 1, t.back[1] + 4])} Q${n1([tx + 6, t.back[1] + 14, tx + 6, t.back[1] + 25])} L${n1([tx - 22, t.back[1] + 23])} Z` : `M${n1([tx - 15, t.back[1] - (k === 'v' ? 14 : 2)])} L${n1([tx - (k === 'v' ? 3 : 2), t.back[1] - (k === 'v' ? 14 : 2)])} Q${n1([tx + 6, t.back[1] + 12, tx + 7, t.back[1] + 29])} L${n1([tx - 11, t.back[1] + 28])} Z`, 'l']);
    const gy = by - 3, gt = ry + 10; o.push(['fgl', `M${n1([t.xd + 15, gy])} L${n1([t.ra[0] + 2, gt + 2])} Q${n1([t.ra[0] + 6, gt, t.ra[0] + 14, gt])} L${n1([t.xp - 6, gt])} L${n1([t.xp - 6, gy])} Z`, 'g']);
    o.push(['rgl', `M${n1([t.xp + 6, gy])} L${n1([t.xp + 6, gt])} L${n1([t.xt - 9, gt])} Q${n1([t.xt - 5, gt, t.xt - 4, gt + 3])} L${n1([t.xq - 8, gy - 1])} Z`, 'g']);
    if (t.qg) o.push(['qgl', `M${n1([t.xt + 12, gt])} L${n1([t.rb[0] - 6, gt])} Q${n1([t.rb[0] + 1, gt, t.rb[0] + 3, gt + 7])} L${n1([t.gx, gy - 4])} L${n1([t.xq + 9, gy - 1])} Z`, 'g']);
    o.push(['mir', `M${n1([t.xd + 9, by - 2])} q-3 -13 7 -14 l11 1 q5 1 4 7 l-2 6 Z`]);
    o.push(['fwh', t.xf, 'w'], ['rwh', t.xr, 'w']);
    o.deco = `M${n1([t.xp - 22, by + 13])} h14 M${n1([t.xq - 22, by + 13])} h14 M${n1([t.xd + 8, 116])} C${n1([t.xp - 40, 111, t.xq - 40, 111, t.xq - 8, 109])}`; return o;
  }
  /** 前から見た図・後ろから見た図 */
  function ends(k, rear) {
    const t = SHAPE[k], [w1, w2] = t.w, c = 100, X = (a, y) => [[c - a, y], [c + a, y]], ry = t.ra[1], cy = t.cowl[1], W3 = 86, o = [], q = (...p) => 'M' + p.map(n1).join(' L') + ' Z', hy = t.hf[1];
    o.body = `M${n1([c - W3, SY + 3])} L${n1([c - W3, cy + 26])} Q${n1([c - W3, cy + 6, c - w2, cy + 1])} L${n1([c - w1, ry + 5])} Q${n1([c - w1 + 5, ry - 4, c - w1 + 20, ry - 5])} L${n1([c + w1 - 20, ry - 5])} Q${n1([c + w1 - 5, ry - 4, c + w1, ry + 5])} L${n1([c + w2, cy + 1])} Q${n1([c + W3, cy + 6, c + W3, cy + 26])} L${n1([c + W3, SY + 3])} Z`;
    o.push(['roof', `M${n1([c - w1 + 1, ry + 6])} Q${n1([c - w1 + 6, ry - 4, c - w1 + 20, ry - 5])} L${n1([c + w1 - 20, ry - 5])} Q${n1([c + w1 - 6, ry - 4, c + w1 - 1, ry + 6])} Q${n1([c, ry + 1, c - w1 + 1, ry + 6])} Z`]);
    const two = (id, d, z) => { o.push([id + (rear ? '_L' : '_R'), d(1), z]); o.push([id + (rear ? '_R' : '_L'), d(-1), z]); }, m = (s, a, y) => n1([c - s * a, y]);
    if (!rear) {
      two('ffen', s => `M${m(s, w2 - 3, cy + 3)} Q${m(s, W3, cy + 8)} ${m(s, W3, cy + 26)} L${m(s, W3, BY)} L${m(s, 70, BY)} L${m(s, 72, cy + 12)} Z`);
      o.push(['ws', `M${n1([c - w1 + 6, ry + 9])} Q${n1([c, ry + 4, c + w1 - 6, ry + 9])} L${n1([c + w2 - 9, cy - 2])} Q${n1([c, cy + 5, c - w2 + 9, cy - 2])} Z`, 'g']);
      o.push(['hood', `M${n1([c - w2 + 7, cy + 3])} Q${n1([c, cy + 9, c + w2 - 7, cy + 3])} Q${n1([c + 74, hy - 2, c + 66, hy + 3])} Q${n1([c, hy + 10, c - 66, hy + 3])} Q${n1([c - 74, hy - 2, c - w2 + 7, cy + 3])} Z`]);
      o.push(['fbp', `M${n1([c - W3, BY - 6])} L${n1([c - 40, BY - 3])} L${n1([c + 40, BY - 3])} L${n1([c + W3, BY - 6])} L${n1([c + W3, SY - 4])} Q${n1([c + W3 - 2, SY + 5, c + W3 - 16, SY + 6])} L${n1([c - W3 + 16, SY + 6])} Q${n1([c - W3 + 2, SY + 5, c - W3, SY - 4])} Z`]);
      two('lamp', s => `M${m(s, 83, hy + 2)} Q${m(s, 64, hy + 3)} ${m(s, 45, hy + 9)} L${m(s, 42, hy + 19)} Q${m(s, 66, hy + 23)} ${m(s, 85, hy + 18)} Z`, 'l');
      o.push(['grl', q([c - 40, hy + 10], [c + 40, hy + 10], [c + 37, BY - 5], [c - 37, BY - 5]), 'd']); two('fog', s => `M${m(s, 74, SY - 16)} h${s * 13} v8 h${-s * 13} Z`, 'l');
      o.deco = `M${n1([c - 26, SY - 3])} h52`; o.plate = [c - 19, SY - 22];
    } else {
      two('qtr', s => `M${m(s, w1, ry + 7)} L${m(s, w2, cy + 1)} Q${m(s, W3, cy + 6)} ${m(s, W3, cy + 26)} L${m(s, W3, BY - 4)} L${m(s, 70, BY - 4)} L${m(s, 70, cy + 6)} L${m(s, w1 - 7, ry + 9)} Z`);
      if (k === 's') { o.push(['rg', q([c - w1 + 7, ry + 9], [c + w1 - 7, ry + 9], [c + 66, cy - 4], [c - 66, cy - 4]), 'g']); o.push(['trunk', `M${n1([c - 68, cy + 1])} Q${n1([c, cy - 4, c + 68, cy + 1])} L${n1([c + 66, BY - 4])} L${n1([c - 66, BY - 4])} Z`]); }
      else { o.push(['gate', `M${n1([c - w1 + 6, ry + 7])} Q${n1([c, ry + 2, c + w1 - 6, ry + 7])} L${n1([c + 69, cy + 5])} L${n1([c + 67, BY - 1])} L${n1([c - 67, BY - 1])} L${n1([c - 69, cy + 5])} Z`]); o.push(['rg', q([c - w1 + 13, ry + 12], [c + w1 - 13, ry + 12], [c + 60, cy - 1], [c - 60, cy - 1]), 'g']); }
      o.push(['rbp', `M${n1([c - W3, BY - 6])} L${n1([c - 40, BY + 1])} L${n1([c + 40, BY + 1])} L${n1([c + W3, BY - 6])} L${n1([c + W3, SY - 4])} Q${n1([c + W3 - 2, SY + 5, c + W3 - 16, SY + 6])} L${n1([c - W3 + 16, SY + 6])} Q${n1([c - W3 + 2, SY + 5, c - W3, SY - 4])} Z`]);
      two('tail', s => k === 's' ? `M${m(s, 84, cy + 11)} L${m(s, 50, cy + 13)} L${m(s, 52, cy + 29)} L${m(s, 86, cy + 31)} Z` : `M${m(s, 81, cy - (k === 'v' ? 8 : -5))} L${m(s, 69, cy - (k === 'v' ? 8 : -5))} L${m(s, 68, cy + 36)} L${m(s, 86, cy + 36)} Z`, 'l');
      o.deco = `M${n1([c - 60, SY - 8])} h120`; o.plate = [c - 19, BY - 21];
    }
    two('mir', s => rear ? `M${m(s, w2 + 1, cy - 1)} h${-s * 11} q${-s * 4} 0 ${-s * 3} -5 l${s} -6 h${s * 12} Z` : `M${m(s, w2 + 1, cy - 1)} h${-s * 11} q${-s * 4} 0 ${-s * 3} -5 l${s} -6 h${s * 12} Z`); return o;
  }
  /** 上から見た図（前が左、下が車の左側） */
  function top(k) {
    const t = SHAPE[k], c = 95, h = 78, o = [], q = (...p) => 'M' + p.map(n1).join(' L') + ' Z', x0 = t.nose[0], x1 = t.tail[0], cx = t.cowl[0], rh = t.w[0], ra = t.ra[0], rb = t.rb[0], rs = k === 's' ? t.deck[0] : t.back[0] - 2, two = (id, d, z) => { o.push([id + '_L', d(1), z]); o.push([id + '_R', d(-1), z]); }, m = (s, x, a) => n1([x, c + s * a]);
    o.body = `M${n1([x0 + 16, c - h + 12])} Q${n1([x0 + 30, c - h, x0 + 62, c - h])} L${n1([x1 - 46, c - h])} Q${n1([x1 - 14, c - h, x1 - 8, c - h + 14])} Q${n1([x1 + 1, c, x1 - 8, c + h - 14])} Q${n1([x1 - 14, c + h, x1 - 46, c + h])} L${n1([x0 + 62, c + h])} Q${n1([x0 + 30, c + h, x0 + 16, c + h - 12])} Q${n1([x0 - 4, c, x0 + 16, c - h + 12])} Z`;
    o.push(['fbp', `M${n1([x0 + 16, c - h + 12])} Q${n1([x0 - 4, c, x0 + 16, c + h - 12])} L${n1([x0 + 27, c + h - 22])} Q${n1([x0 + 10, c, x0 + 27, c - h + 22])} Z`]);
    two('ffen', s => `M${m(s, x0 + 48, h - 14)} L${m(s, x0 + 58, h)} L${m(s, t.xd, h)} L${m(s, t.xd, h - 6)} L${m(s, cx, h - 13)} Z`); two('lamp', s => `M${m(s, x0 + 17, h - 13)} Q${m(s, x0 + 32, h)} ${m(s, x0 + 57, h)} L${m(s, x0 + 47, h - 14)} L${m(s, x0 + 27, h - 23)} Z`, 'l');
    o.push(['hood', `M${n1([x0 + 28, c - h + 23])} L${n1([x0 + 47, c - h + 15])} L${n1([cx, c - h + 14])} Q${n1([cx - 13, c, cx, c + h - 14])} L${n1([x0 + 47, c + h - 15])} L${n1([x0 + 28, c + h - 23])} Q${n1([x0 + 12, c, x0 + 28, c - h + 23])} Z`]);
    o.push(['ws', `M${n1([cx + 3, c - h + 14])} L${n1([ra - 2, c - rh + 5])} Q${n1([ra - 12, c, ra - 2, c + rh - 5])} L${n1([cx + 3, c + h - 14])} Q${n1([cx - 9, c, cx + 3, c - h + 14])} Z`, 'g']);
    o.push(['roof', `M${n1([ra + 1, c - rh + 4])} L${n1([rb, c - rh + 4])} Q${n1([rb + 6, c, rb, c + rh - 4])} L${n1([ra + 1, c + rh - 4])} Q${n1([ra - 9, c, ra + 1, c - rh + 4])} Z`]);
    const g2 = k === 's' ? rs - 4 : Math.min(rs - 6, rb + (k === 'v' ? 10 : 36)); o.push(['rg', `M${n1([rb + 3, c - rh + 6])} L${n1([g2, c - 64])} Q${n1([g2 + 6, c, g2, c + 64])} L${n1([rb + 3, c + rh - 6])} Q${n1([rb + 9, c, rb + 3, c - rh + 6])} Z`, 'g']);
    o.push([k === 's' ? 'trunk' : 'gate', `M${n1([g2 + 3, c - 64])} L${n1([x1 - 17, c - 62])} Q${n1([x1 - 9, c, x1 - 17, c + 62])} L${n1([g2 + 3, c + 64])} Q${n1([g2 + 9, c, g2 + 3, c - 64])} Z`]);
    o.push(['rbp', `M${n1([x1 - 14, c - 64])} L${n1([x1 - 8, c - h + 14])} Q${n1([x1 + 1, c, x1 - 8, c + h - 14])} L${n1([x1 - 14, c + 64])} Q${n1([x1 - 6, c, x1 - 14, c - 64])} Z`]);
    two('fdoor', s => q([t.xd + 2, c + s * h], [t.xp - 1, c + s * h], [t.xp - 1, c + s * (h - 7)], [t.xd + 2, c + s * (h - 7)])); two(k === 'v' ? 'sdoor' : 'rdoor', s => q([t.xp + 1, c + s * h], [t.xq - 1, c + s * h], [t.xq - 1, c + s * (h - 7)], [t.xp + 1, c + s * (h - 7)])); two('qtr', s => `M${m(s, t.xq + 1, h)} L${m(s, x1 - 46, h)} Q${m(s, x1 - 16, h)} ${m(s, x1 - 10, h - 12)} L${m(s, x1 - 24, h - 10)} L${m(s, t.xq + 1, h - 7)} Z`); two('mir', s => `M${m(s, t.xd + 8, h)} l-4 ${s * 12} h14 l4 ${-s * 12} Z`); return o;
  }
  const DEFS = `<defs><linearGradient id="lpb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdfdfb"/><stop offset="1" stop-color="#d3d2cb"/></linearGradient><linearGradient id="lpg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c3d4de"/><stop offset="1" stop-color="#8fa7b5"/></linearGradient><pattern id="lpt" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.6" height="8" fill="${OP.pt[1]}"/></pattern></defs>`;
  // ----- 内板骨格 -----
  const poly = (...p) => 'M' + p.map(n1).join(' L') + ' Z', bar = (x, y, w, h) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
  function bone(k) {
    const t = SHAPE[k], [cx, cy] = t.cowl, ry = t.ra[1], by = cy + 3, x0 = t.nose[0], x1 = t.tail[0], a = [], ly = t.hf[1] + 18, ar = (x, r, y) => Math.sqrt(Math.max(0, r * r - (WY - y) * (WY - y)));
    a.push(['dash', bar(t.xd - 12, by + 6, 7, SY - by - 8)]);
    a.push(['apr', `M${n1([x0 + 36, ly])} L${n1([t.xd - 14, by + 10])} L${n1([t.xd - 14, 118])} L${n1([t.xf + ar(0, R + 2, 118), 118])} A${n1([R + 2, R + 2, 0, 0, 0, t.xf - ar(0, R + 2, 118), 118])} L${n1([x0 + 36, 118])} Z`]);
    a.push(['fmem', poly([x0 + 18, 119], [t.xd - 6, 119], [t.xd + 26, 137], [t.xd + 26, 147], [t.xd - 12, 132], [x0 + 18, 132])]);
    a.push(['csup', bar(x0 + 22, ly, 9, SY - ly - 2)], ['frein', bar(x0 + 5, 115, 11, 22)]);
    a.push(['rail', poly([t.ra[0] - 4, ry + 5], [t.ra[0] + 8, ry + 1], [t.rb[0] - 4, t.rb[1] + 2], [t.rb[0] + (k === 's' ? 6 : 0), t.rb[1] + 11], [t.ra[0] + 8, ry + 11])]);
    a.push(['fpil', poly([t.xd - 2, SY - 4], [t.xd - 2, by + 4], [t.ra[0] - 7, ry + 8], [t.ra[0] + 6, ry + 12], [t.xd + 12, by + 6], [t.xd + 12, SY - 4])]);
    a.push(['cpil', poly([t.xp - 5, ry + 12], [t.xp + 5, ry + 12], [t.xp + 6, by], [t.xp + 12, SY - 4], [t.xp - 12, SY - 4], [t.xp - 6, by])]);
    a.push(['rpil', k === 's' ? poly([t.rb[0] - 6, t.rb[1] + 13], [t.rb[0] + 8, t.rb[1] + 11], [t.deck[0] - 4, t.deck[1] + 2], [t.deck[0] - 4, t.deck[1] + 16], [t.xq + 2, t.deck[1] + 16]) : poly([t.rb[0] - 16, t.rb[1] + 12], [t.rb[0], t.rb[1] + 12], [t.back[0] - 7, t.back[1]], [t.back[0] - 7, 108], [t.back[0] - 24, 108], [t.back[0] - 24, t.back[1]])]);
    a.push(['whs', `M${n1([t.xr - ar(0, R + 14, SY - 8), SY - 8])} A${n1([R + 14, R + 14, 0, 0, 1, t.xr + ar(0, R + 14, SY - 8), SY - 8])} L${n1([t.xr + ar(0, R + 2, SY - 8), SY - 8])} A${n1([R + 2, R + 2, 0, 0, 0, t.xr - ar(0, R + 2, SY - 8), SY - 8])} Z`]);
    a.push(['sili', bar(t.xf + R + 4, SY - 4, t.xr - t.xf - 2 * R - 20, 11)]);
    a.push(['rmem', poly([t.xq - 26, 137], [t.xr - 22, 121], [x1 - 20, 121], [x1 - 20, 133], [t.xr - 18, 133], [t.xq - 26, 147])]);
    a.push(['bpan', bar(x1 - 18, t.back[1] + 30, 8, SY - t.back[1] - 32)], ['rrein', bar(x1 - 8, 116, 9, 20)]); a.body = side(k).body; return a;
  }
  function boneEnds(k, rear) {
    const t = SHAPE[k], o = ends(k, rear), a = [], c = 100, w1 = t.w[0], w2 = t.w[1], ry = t.ra[1], cy = t.cowl[1], y = t.hf[1] + 12; const two = (id, d) => { a.push([id + (rear ? '_L' : '_R'), d(1)]); a.push([id + (rear ? '_R' : '_L'), d(-1)]); };
    two(rear ? 'rpil' : 'fpil', s => poly([c - s * (w1 - 2), ry + 6], [c - s * (w1 - 11), ry + 6], [c - s * (w2 - 11), cy + 2], [c - s * (w2 - 1), cy + 2]));
    if (!rear) { a.push(['dash', bar(c - w2 + 6, cy + 5, 2 * w2 - 12, Math.max(6, y - cy - 9))]); two('apr', s => poly([c - s * 80, y], [c - s * 66, y], [c - s * 66, SY - 12], [c - s * 80, SY - 12])); a.push(['csup', `M${n1([c - 63, y])} h126 V${SY + 2} h-126 Z M${n1([c - 53, y + 9])} V${SY - 6} h48 V${y + 9} Z M${n1([c + 5, y + 9])} V${SY - 6} h48 V${y + 9} Z`]); a.push(['frein', bar(c - 72, 117, 144, 10)]); two('fmem', s => bar(c - s * 45 - 7, 114, 14, 17)); }
    else { a.push(['bpan', poly([c - 72, cy + 30], [c + 72, cy + 30], [c + 74, SY], [c - 74, SY])]); a.push(['rrein', bar(c - 70, 121, 140, 10)]); two('rmem', s => bar(c - s * 50 - 7, 118, 14, 17)); }
    a.body = o.body; return a;
  }
  function boneTop(k) {
    const t = SHAPE[k], c = 95, a = [], x0 = t.nose[0], x1 = t.tail[0], cx = t.xd - 8, two = (id, d) => { a.push([id + '_L', d(1)]); a.push([id + '_R', d(-1)]); }, sb = (s, x, y0, y1, w) => bar(x, s > 0 ? c + y0 : c - y1, w, y1 - y0);
    a.push(['ffl', bar(cx + 10, c - 64, t.xq - cx - 24, 128)], ['rflr', bar(t.xq - 12, c - 54, x1 - 24 - t.xq + 10, 108)]); two('apr', s => sb(s, x0 + 40, 48, 70, cx - x0 - 40)); two('fmem', s => sb(s, x0 + 18, 32, 43, cx - x0 + 16)); a.push(['dash', bar(cx, c - 70, 9, 140)], ['csup', bar(x0 + 26, c - 62, 10, 124)], ['frein', bar(x0 + 9, c - 62, 9, 124)], ['xmem', bar(t.xp - 8, c - 63, 14, 126)]);
    two('sili', s => sb(s, t.xd - 2, 65, 76, t.xr - R - t.xd)); two('whs', s => sb(s, t.xr - R + 2, 55, 76, 2 * R - 4)); two('rmem', s => sb(s, t.xq - 20, 37, 48, x1 - t.xq - 2)); two('cpil', s => sb(s, t.xp - 7, 63, 79, 13)); a.push(['bpan', bar(x1 - 25, c - 66, 9, 132)], ['rrein', bar(x1 - 13, c - 60, 8, 120)]); a.body = top(k).body; a.deco = [1, -1].map(s => `M${n1([t.xf + 9, c + s * 59])} a9 9 0 1 0 -18 0 a9 9 0 1 0 18 0`).join(' '); return a;
  }
  function bones(k) {
    if (VIEW['b' + k]) return VIEW['b' + k]; const shp = (a, sd) => a.map(([id, d]) => `<g class="pz" data-pz="${P[id] && P[id][2] ? id + '_' + sd : id}"><path class="f" fill-rule="evenodd" d="${d}"/><path class="s" fill-rule="evenodd" d="${d}"/></g>`).join(''), wh = [SHAPE[k].xf, SHAPE[k].xr].map(x => `<circle class="gh" cx="${x}" cy="${WY}" r="28.5"/>`).join('');
    const box = (x, y, a, sd, flip, w, lb, up) => `<g transform="translate(${x} ${y})"><text x="${up ? 456 : w / 2}" y="186" class="lb">${lb}</text><g${flip ? ` transform="translate(${w} 0) scale(-1 1)"` : ''}><path class="gh bg" d="${a.body}"/>${sd ? wh : ''}${shp(a, sd)}${a.deco ? `<path class="dc" d="${a.deco}"/>` : ''}</g></g>`, s = bone(k);
    return VIEW['b' + k] = `<svg viewBox="0 0 936 392" class="car" role="group" aria-label="骨格の図">${DEFS}${box(2, 0, s, 'R', true, 460, '右')}${box(474, 0, s, 'L', false, 460, '左')}${box(10, 200, boneEnds(k), '', false, 200, '前')}${box(238, 200, boneTop(k), '', false, 460, '上', 1)}${box(726, 200, boneEnds(k, true), '', false, 200, '後ろ')}</svg>`;
  }
  const VIEW = {};
  function views(k) {
    if (VIEW[k]) return VIEW[k]; const shp = (a, sd) => a.map(([id, d, z]) => { const full = P[id] && P[id][2] ? id + '_' + sd : id; return z === 'w' ? `<g class="pz w" data-pz="${full}"><circle cx="${d}" cy="${WY}" r="28.5" class="ty"/><circle cx="${d}" cy="${WY}" r="18.5" class="f"/><circle cx="${d}" cy="${WY}" r="18.5" class="s"/><path class="sp" d="${[0, 1, 2, 3, 4].map(i => { const r = i * 1.2566 - 1.57; return `M${n1([d + 4 * Math.cos(r), WY + 4 * Math.sin(r)])} L${n1([d + 16.5 * Math.cos(r), WY + 16.5 * Math.sin(r)])}`; }).join(' ')}"/><circle cx="${d}" cy="${WY}" r="3.6" class="hub"/></g>` : `<g class="pz ${z || ''}" data-pz="${full}"><path class="f" d="${d}"/><path class="s" d="${d}"/></g>`; }).join('');
    const box = (x, y, o, sd, flip, w, lb, r, up) => `<g transform="translate(${x} ${y})"><text x="${up ? 456 : w / 2}" y="186" class="lb">${lb}</text><g${flip ? ` transform="translate(${w} 0) scale(-1 1)"` : ''}>${r || ''}<path class="bd0" d="${o.body}"/>${sd ? wheel : ''}${shp(o, sd)}${o.deco ? `<path class="dc" d="${o.deco}"/>` : ''}${o.plate ? `<rect class="np" x="${o.plate[0]}" y="${o.plate[1]}" width="38" height="16" rx="2"/>` : ''}</g></g>`;
    const wheel = [SHAPE[k].xf, SHAPE[k].xr].map(x => `<circle cx="${x}" cy="${WY}" r="${R}" fill="#3a3934"/>`).join(''), arch = `<rect x="${SHAPE[k].xf - R}" y="${WY - 6}" width="${R * 2}" height="14" fill="#2a2925"/><rect x="${SHAPE[k].xr - R}" y="${WY - 6}" width="${R * 2}" height="14" fill="#2a2925"/>`, tyre = '<rect x="20" y="140" width="24" height="35" rx="4" class="ty"/><rect x="156" y="140" width="24" height="35" rx="4" class="ty"/>', s = side(k);
    return VIEW[k] = `<svg viewBox="0 0 936 392" class="car" role="group" aria-label="車の図">${DEFS}${box(2, 0, s, 'R', true, 460, '右', arch)}${box(474, 0, s, 'L', false, 460, '左', arch)}${box(10, 200, ends(k), '', false, 200, '前', tyre)}${box(238, 200, top(k), '', false, 460, '上', '', 1)}${box(726, 200, ends(k, true), '', false, 200, '後ろ', tyre)}</svg>`;
  }

  // ===== 前に入れた数字 =====
  const VAN = /アルファード|ヴェルファイア|ノア|ヴォクシー|ボクシー|エスクァイア|グランエース|エスティマ|シエンタ|ポルテ|スペイド|ルーミー|タンク|トール|ハイエース|レジアス|タウンエース|ライトエース|セレナ|エルグランド|ラフェスタ|キャラバン|バネット|NV|ルークス|クリッパー|ステップ|フリード|オデッセイ|N-?BOX|N-?VAN|バモス|アクティ|タント|ウェイク|アトレー|ハイゼット|スペーシア|パレット|ソリオ|エブリ|ランディ|デリカ|サンバー|ビアンテ|プレマシー|MPV|ボンゴ|フレア ?ワゴン/i;
  const SED = /クラウン|カムリ|マーク|チェイサー|クレスタ|セルシオ|アリスト|アルテッツァ|プレミオ|アリオン|アクシオ|コロナ|カリーナ|センチュリー|スカイライン|セドリック|グロリア|ローレル|シーマ|フーガ|ティアナ|サニー|ブルーバード|シルビア|フェアレディ|GT-?R|アコード|レジェンド|グレイス|インスパイア|B4|G4|アテンザ|ランサー|ギャラン|LS|GS|ES\d|IS\d|セダン/i;
  const guess = car => { const m = S(car).normalize('NFKC'); return VAN.test(m) ? 'v' : SED.test(m) ? 's' : 'h'; }, model = t => S(t).normalize('NFKC').toUpperCase().replace(/^.*-/, '').trim(), nk = s => S(s).normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  /** これまでの伝票から、図で入れた行を集める（新しい順）。list: [{id, v}] */
  const collect = list => list.flatMap(o => (o.v && o.v.lines || []).filter(l => l.c === 2 && l.b).map(l => ({id: o.id, car: S(o.v.car), ty: model(o.v.ty), ts: S(o.v.ts), rb: S(o.v.rb), gr: S(o.v.gr), l})));
  const code = o => blank(o.ts) || blank(o.rb) ? '' : S(num(o.ts)) + '/' + S(num(o.rb));
  /** グレードが同じか: 1=同じ、0=わからない、-1=違う。書いてあるグレードを先に見て、なければ型式指定と類別で見る */
  const grade = (a, b) => { const x = nk(a.gr), y = nk(b.gr), c = code(a), d = code(b); return x && y ? (x === y ? 1 : -1) : c && d ? (c === d ? 1 : -1) : 0; };
  /** 前の伝票から、この車のグレードを思い出す（同じナンバー、または同じ型式指定と類別） */
  const gradeOf = (list, v) => { const c = code(v), n = nk(v.no), o = list.find(o => o.v && !blank(o.v.gr) && ((n && nk(o.v.no) === n && nk(o.v.car) === nk(v.car)) || (c && code(o.v) === c))); return o ? S(o.v.gr) : ''; };
  /** この車に使える前の数字。自動で入れるのは、同じ車種で、グレードが違わないものだけ。グレード違い・型式違い・ほかの車は、参考（ref）として見せるだけ */
  function recall(M, v, b) {
    const [pt, op] = cut(b), key = x => { const [p, o] = cut(x); return p.split('_')[0] + '.' + o; }, k = key(b), ty = model(v.ty), nm = nk(v.car), has = l => !blank(l.h) || !blank(l.l), o = {h: '', l: '', p: '', t: ''};
    const own = v.lines.find(l => l.c === 2 && l.b !== b && l.b && key(l.b) === k && has(l)), rank = m => { const same = nm && nk(m.car) === nm, g = grade(v, m); return ty && m.ty ? (ty === m.ty ? (g > 0 ? 0 : g < 0 ? 2 : 1) : same ? 3 : 4) : same ? (g > 0 ? 0 : g < 0 ? 2 : 1) : 4; };
    const a = M.filter(m => key(m.l.b) === k).map((m, i) => ({m, r: rank(m), i})).sort((x, y) => x.r - y.r || x.i - y.i), w = a.find(x => has(x.m.l)), pp = op === 're' && a.find(x => x.r < 2 && x.m.l.b === b && !blank(x.m.l.p)), nmOf = m => m.id + '　' + m.car + (m.gr ? ' ' + m.gr : ''), ask = 'グレードを確かめてください';
    if (own) { o.h = S(own.h); o.l = S(own.l); o.t = '反対側と同じ'; } else if (w && w.r < 2) { o.h = S(w.m.l.h); o.l = S(w.m.l.l); o.t = '前回 ' + nmOf(w.m) + (w.r ? '　' + ask : ''); o.far = w.r > 0; } else if (w) o.ref = {h: S(w.m.l.h), l: S(w.m.l.l), t: ['グレード違い', '型式違い', 'ほかの車'][w.r - 2] + ' ' + nmOf(w.m)};
    if (pp) { o.p = S(pp.m.l.p); o.pt = '部品代は前回 ' + pp.m.id + (pp.r && !o.far ? '　' + ask : ''); o.far = o.far || pp.r > 0; } return o;
  }
  /** 塗装材料代: 塗装の工賃の何%か。行が変わったら true */
  function mat(v) {
    const l = v.lines && v.lines.find(l => l.c === 2 && /^mat\.\d/.test(S(l.b))); if (!l) return false; const pc = num(l.b.slice(4)), t = v.lines.reduce((t, x) => t + (x.c === 2 && cut(x.b)[1] === 'pt' ? num(x.l) : 0), 0), p = S(Math.round(t * pc / 100) || ''); if (l.p === p) return false; l.p = p; l.q = p ? '1' : ''; return true;
  }

  // ===== 画面 =====
  /** host に重ねて開く。x: {v: 伝票の中身を返す, rate, docs, used, change: 書き換えたあと, calc, close} */
  function open(host, x) {
    const el = document.createElement('div'), list0 = x.docs(), M = collect(list0), v = x.v, hint = {}; let curP = '', mode = 'o', shape = v().bz || guess(v().car); el.className = 'pc'; host.append(el); if (blank(v().gr)) { const g = gradeOf(list0, v()); if (g) v().gr = g; } // グレードは伝票といっしょに残る
    const lines = () => v().lines.filter(l => l.c === 2 && l.b), L = b => lines().find(l => l.b === b), opsOf = pt => lines().filter(l => cut(l.b)[0] === pt).map(l => cut(l.b)[1]), pct = () => { const l = lines().find(l => /^mat/.test(l.b)); return l ? l.b.slice(4) : null; };
    const chip = id => `<button type="button" class="ch" data-pz="${id}">${esc(of(id).n)}</button>`, both = a => a.flatMap(id => P[id][2] ? [id + '_L', id + '_R'] : [id]);
    el.innerHTML = `<div class="pcl"><div class="pct"><span class="tg md0"><button type="button" data-mode="o">外側</button><button type="button" data-mode="k">骨格</button></span><span class="tg">${Object.keys(SH).map(k => `<button type="button" data-shape="${k}">${SH[k]}</button>`).join('')}</span><label class="gd0">${esc(v().car)}${v().ty ? '　' + esc(model(v().ty)) : ''}　グレード<input class="fi" data-k="gr" value="${esc(v().gr)}" list="pcgr" autocomplete="off"></label><datalist id="pcgr">${[...new Set(M.filter(m => m.gr && (m.ty ? m.ty === model(v().ty) : nk(m.car) === nk(v().car))).map(m => m.gr))].map(g => `<option value="${esc(g)}">`).join('')}</datalist><b class="nm"></b></div><div class="pcv"></div><div class="pcc"><h4>部品</h4><div>${both(INNER).map(chip).join('')}</div><h4>作業</h4><div>${WORK.map(chip).join('')}</div></div></div><div class="pcr"><div class="pcb"></div><div class="pcf"></div></div>`;
    const q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)];
    function paint() {
      const by = {}; lines().forEach(l => { const [p, o] = cut(l.b); (by[p] = by[p] || []).push(o); });
      qa('[data-pz]').forEach(g => { const a = by[g.dataset.pz] || [], m = a.find(o => o !== 'pt'), pt = a.includes('pt'), f = g.querySelector('.f'), s = g.querySelector('.s'); g.classList.toggle('cur', g.dataset.pz === curP); if (!f) { g.style.background = m ? OP[m][1] : pt ? OP.pt[1] : ''; g.style.color = m || pt ? '#fff' : ''; return; } f.style.fill = m ? OP[m][1] : ''; s.style.fill = pt ? 'url(#lpt)' : ''; });
      qa('[data-shape]').forEach(b => b.classList.toggle('on', b.dataset.shape === shape)); const nb = new Set(lines().map(l => cut(l.b)[0]).filter(p => BONE[p.split('_')[0]])).size; qa('[data-mode]').forEach(b => { b.classList.toggle('on', b.dataset.mode === mode); if (b.dataset.mode === 'k') b.textContent = '骨格' + (nb ? ' ' + nb : ''); });
    }
    const drawCar = () => { q('.pcv').innerHTML = mode === 'k' ? bones(shape) : views(shape); paint(); };
    const row = (id, o) => { const b = id + '.' + o, l = L(b), h = hint[b]; return `<div class="ro" style="--c:${OP[o][1]}"><i>${OP[o][0]}</i><label>工数<input data-b="${b}" data-k="h" inputmode="decimal" value="${esc(money(l.h))}" autocomplete="off"></label><label>工賃<input data-b="${b}" data-k="l" inputmode="numeric" value="${esc(money(l.l))}" autocomplete="off"></label>${o === 're' ? `<label>部品代<input data-b="${b}" data-k="p" inputmode="numeric" value="${esc(money(l.p))}" autocomplete="off"></label>` : ''}${h && (h.t || h.pt) ? `<small class="${h.far ? 'far' : ''}">${esc([h.t, h.pt].filter(Boolean).join('、'))}</small>` : ''}${h && h.ref && blank(l.h) && blank(l.l) ? `<small class="far">${esc(h.ref.t)}　${h.ref.h ? '工数 ' + esc(h.ref.h) : '工賃 ' + esc(money(h.ref.l))}<button type="button" class="bt sm" data-ref="${b}">使う</button></small>` : ''}</div>`; };
    function list() {
      const ids = [...new Set(lines().map(l => cut(l.b)[0]).filter(p => of(p)))]; if (curP && !ids.includes(curP)) ids.push(curP); const e = q('.pcb'), t = e.scrollTop;
      e.innerHTML = ids.map(id => { const p = of(id), a = opsOf(id); return `<section class="pk${id === curP ? ' on' : ''}" data-card="${id}"><header><b>${esc(p.n)}</b><span>${p.ops.map(o => `<button type="button" data-op="${o}" class="${a.includes(o) ? 'on' : ''}" style="--c:${OP[o][1]}">${OP[o][0]}</button>`).join('')}</span></header>${p.ops.filter(o => a.includes(o)).map(o => row(id, o)).join('')}</section>`; }).join('') || '<div class="none">車の図で部品を押してください</div>'; e.scrollTop = t; foot();
    }
    function foot() {
      const r = x.calc(), a = lines(), pt = a.some(l => cut(l.b)[1] === 'pt'), m = a.find(l => /^mat/.test(l.b)), f = q('.pcf'), h = a.reduce((t, l) => t + num(l.h), 0), keep = document.activeElement && document.activeElement.dataset.k === 'mat';
      if (keep) { const o = q('.mt b'); if (o) o.textContent = '¥' + yen(m ? num(m.p) : 0); q('.tt').innerHTML = tot(r, h); return; }
      f.innerHTML = `${pt || m ? `<div class="mt"><label>塗装材料代　塗装工賃の<input data-k="mat" inputmode="decimal" value="${esc(pct() || '')}" autocomplete="off">%</label><b>¥${yen(m ? num(m.p) : 0)}</b></div>` : ''}<div class="tt">${tot(r, h)}</div><button type="button" class="bt go" data-pcx>見積にもどる</button>`;
    }
    const tot = (r, h) => `<span>工数 ${f1(h)}</span><span>工賃 ${yen(r.lb)}</span><span>部品 ${yen(r.pt)}</span><b>¥${yen(r.total)}</b>`;
    /** 行を足す場所: 塗装は塗装のうしろ、材料代はいちばん下、ほかは塗装の前 */
    function add(b, n, w, o) {
      const d = v(), A = d.lines = d.lines.filter(x.used), cl = l => l.c !== 2 || !l.b ? -1 : /^mat/.test(l.b) ? 2 : cut(l.b)[1] === 'pt' ? 1 : 0, k = cl({c: 2, b}); let at = -1; A.forEach((l, i) => { const c = cl(l); if (c >= 0 && c <= k) at = i; }); if (at < 0) { const i = A.findIndex(l => cl(l) > k); at = i < 0 ? A.length - 1 : i - 1; }
      A.splice(at + 1, 0, {k: '', n, w, q: o.p ? '1' : '', p: S(o.p), h: S(o.h), l: S(o.l), c: 2, b});
    }
    const drop = b => { const d = v(); d.lines = d.lines.filter(l => !(l.c === 2 && l.b === b)); delete hint[b]; }, done = () => { mat(v()); x.change(); };
    const setMat = pc => { const l = lines().find(l => /^mat/.test(l.b)); if (l) l.b = 'mat.' + pc; else add('mat.' + pc, '塗装材料代', '', {}); if (!num(pc)) { const d = v(); d.lines = d.lines.filter(z => !(z.c === 2 && /^mat/.test(S(z.b)))); } };
    function toggle(id, o) {
      const b = id + '.' + o, p = of(id); if (L(b)) { drop(b); if (o === 'pt' && !lines().some(l => cut(l.b)[1] === 'pt')) setMat(0); }
      else { if (o !== 'pt') p.ops.filter(z => z !== 'pt' && z !== o).forEach(z => drop(id + '.' + z)); // 取替・脱着・板金・修正は、どれか1つ
        const r = recall(M, v(), b), h = !blank(r.h), l = h ? Math.round(num(r.h) * x.rate()) : r.l; const first = o === 'pt' && !lines().some(l => cut(l.b)[1] === 'pt'); add(b, p.n, OP[o][0] === '作業' ? '' : OP[o][0], {h: r.h, l, p: r.p}); if (r.t || r.pt || r.ref) hint[b] = r; if (first && pct() === null) { const m = M.find(m => /^mat\.\d/.test(m.l.b)); if (m) setMat(m.l.b.slice(4)); } }
      done(); list(); paint(); const i = q(`[data-b="${b}"][data-k="h"]`); if (i) { i.focus(); i.select(); }
    }
    function pick(id) { curP = id; const bn = BONE[id.split('_')[0]] ? 'k' : q(`.pcv [data-pz="${id}"]`) || !P[id.split('_')[0]] || INNER.concat(WORK).includes(id.split('_')[0]) ? mode : 'o'; if (bn !== mode) { mode = bn; drawCar(); } const p = of(id); if (p.ops === W && !L(id + '.wk')) return toggle(id, 'wk'); list(); paint(); const c = q(`[data-card="${id}"]`); if (c) c.scrollIntoView({block: 'nearest'}); }
    const end = () => { removeEventListener('keydown', esck, true); el.remove(); x.close(); }, esck = e => { if (!el.isConnected) return removeEventListener('keydown', esck, true); if (e.key === 'Escape' && !e.isComposing && !document.querySelector('.ov')) { e.stopPropagation(); end(); } };
    el.addEventListener('click', e => {
      const c = s => e.target.closest(s); let b; if (c('[data-pcx]')) return end(); if (b = c('[data-mode]')) { mode = b.dataset.mode; return drawCar(); } if (b = c('[data-shape]')) { shape = b.dataset.shape; v().bz = shape; x.change(); return drawCar(); }
      if (b = c('[data-ref]')) { const k = b.dataset.ref, l = L(k), f = hint[k].ref; l.h = f.h; l.l = blank(f.h) ? f.l : S(Math.round(num(f.h) * x.rate())); hint[k] = {t: f.t, far: true}; done(); return list(); }
      if (b = c('[data-op]')) { curP = c('[data-card]').dataset.card; return toggle(curP, b.dataset.op); } if (b = c('[data-pz]')) return pick(b.dataset.pz); if ((b = c('[data-card]')) && !c('input') && b.dataset.card !== curP) pick(b.dataset.card);
    });
    el.addEventListener('mouseover', e => { const g = e.target.closest('.pcv [data-pz]'); q('.nm').textContent = g ? of(g.dataset.pz).n : ''; });
    el.addEventListener('focusin', e => { const t = e.target; if (t.dataset.b) { t.value = t.value.replace(/,/g, ''); t.select(); const id = cut(t.dataset.b)[0]; if (id !== curP) { curP = id; paint(); qa('.pk').forEach(s => s.classList.toggle('on', s.dataset.card === id)); } } });
    el.addEventListener('focusout', e => { const t = e.target; if (t.dataset.b) { const l = L(t.dataset.b); if (l) t.value = money(l[t.dataset.k]); } });
    el.addEventListener('input', e => {
      e.stopPropagation(); const t = e.target, k = t.dataset.k, z = t.value.normalize('NFKC').replace(/[,\s]/g, ''); if (k === 'gr') { v().gr = t.value.trim(); return x.change(); } if (k === 'mat') { setMat(/^\d+(\.\d+)?$/.test(z) ? S(num(z)) : '0'); done(); return foot(); } const l = L(t.dataset.b); if (!l) return; l[k] = z; // 数字は、伝票の表に書いたときと同じ形
      const o = q(`[data-b="${t.dataset.b}"][data-k="${k === 'h' ? 'l' : 'h'}"]`); if (k === 'h') { l.l = blank(z) ? '' : S(Math.round(num(z) * x.rate())); o.value = money(l.l); } if (k === 'l' && !blank(l.h) && num(z) !== Math.round(num(l.h) * x.rate())) { l.h = ''; o.value = ''; } if (k === 'p') l.q = blank(z) ? '' : l.q || '1';
      delete hint[l.b]; t.closest('.ro').querySelectorAll('small').forEach(s => s.remove()); done(); foot();
    });
    el.addEventListener('change', e => { if (e.target.dataset.k !== 'gr') return; Object.keys(hint).forEach(b => { const l = L(b); if (!l || hint[b].t === '反対側と同じ') return; l.h = l.l = ''; if (hint[b].pt) l.p = l.q = ''; const r = recall(M, v(), b); l.h = r.h; l.l = blank(r.h) ? r.l : S(Math.round(num(r.h) * x.rate())); if (r.p) { l.p = r.p; l.q = '1'; } if (r.t || r.pt || r.ref) hint[b] = r; else delete hint[b]; }); done(); list(); }); // グレードを直したら、前の数字から入れたところだけ選び直す
    el.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input')) return; e.preventDefault(); e.stopPropagation(); const a = qa('.pcr input'), n = a[a.indexOf(e.target) + (e.shiftKey ? -1 : 1)]; if (n) n.focus(); else e.target.blur(); });
    addEventListener('keydown', esck, true); drawCar(); list(); return {again() { list(); paint(); }};
  }
  return {open, mat, recall, collect, guess, views, bones};
})();
