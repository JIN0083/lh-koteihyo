// 請求書・見積書: 車のカードから入力 → A4の請求書を描く → PDFで保存。会社の情報（口座など）は料金表の金額は公開ページに置かず、管理表のシートから読む
(function () {
  const num = v => { const n = Number(String(v ?? '').normalize('NFKC').replace(/[,¥\s]/g, '')); return isFinite(n) ? n : 0; };
  const yen = n => Math.round(n).toLocaleString('ja-JP');
  const jd = s => { const a = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return a ? a[1] + '年' + (+a[2]) + '月' + (+a[3]) + '日' : ''; };
  const sum = (a, f) => (a || []).reduce((t, x) => t + f(x), 0);
  const noQ = l => l.u && num(l.p) && String(l.q ?? '').trim() === ''; // u: 金額か数量をあとで入れる行（空のままでも先へ進める）
  const parts = l => noQ(l) ? 0 : Math.round((l.p ? (String(l.q ?? '').trim() === '' ? 1 : num(l.q)) : 0) * num(l.p));

  /** まだ空の数量・金額で、最初のもの → [どこ, 何番目, 欄, 名前] */
  const blank = x => String(x ?? '').trim() === '';
  function lack(v) {
    for (const [i, l] of (v.lines || []).entries()) if (l.u) { if (noQ(l)) return ['lines', i, 'q', l.n]; if (blank(l.p) && blank(l.l)) return ['lines', i, 'l', l.n]; }
    for (const a of ['tx', 'nt']) for (const [i, f] of (v[a] || []).entries()) if (f.u && blank(f.v)) return [a, i, 'v', f.n];
    return null;
  }
  /** 金額の計算。消費税は請求書1枚につき1回だけ四捨五入。target（税込合計）があるときは差額を値引きにして、ぴったり合わせる */
  function calc(v) {
    if (v.cars) { // まとめ請求書: 車ごとの税込金額を足し、消費税は全部まとめて1回だけ割り戻す（nt: そのうち非課税）
      const total = sum(v.cars, c => num(c.y)), nt = sum(v.cars, c => num(c.nt)), inc = total - nt, tax = Math.round(inc / 11), bad = v.cars.find(c => !(num(c.y) > 0) || num(c.nt) > num(c.y) || num(c.y) % 1);
      return {total, nt, inc, tax, base: inc - tax, pay: total, err: bad ? bad.id + ' の金額を確認してください' : ''};
    }
    const pt = sum(v.lines, parts), lb = sum(v.lines, l => num(l.l)), tx = sum(v.tx, x => num(x.v)), nt = sum(v.nt, x => num(x.v)), ti = sum(v.ti, x => num(x.v)); // ti: 税込で決まっている費用（JAF基準のレッカー代など）
    const sub = pt + lb + tx, r = {pt, lb, tx, nt, ti, sub, err: ''};
    if (String(v.target ?? '').trim() !== '') {
      const inc = Math.round(num(v.target)) - nt - ti;
      if (sub + Math.round(sub / 10) === inc) { r.disc = 0; r.base = sub; }
      else { r.tax = Math.round(inc / 11); r.base = inc - r.tax; r.disc = sub - r.base; }
      if (inc < 0) r.err = '税込合計が、非課税と税込の費用より小さくなっています';
      else if (r.disc < 0) r.err = '明細の合計（税込 ' + yen(sub + Math.round(sub / 10) + nt + ti) + '円）が、合わせたい金額より小さくなっています';
    } else {
      r.disc = Math.round(num(v.disc)); r.base = sub - r.disc;
      if (r.base < 0) r.err = '値引きが大きすぎます';
    }
    if (r.tax === undefined) r.tax = Math.round(r.base / 10);
    // 税込の費用があるときは、全部を税込にそろえてから消費税を1回だけ割り戻す
    if (ti) { r.inc = r.base + r.tax + ti; r.tax = Math.round(r.inc / 11); r.base = r.inc - r.tax; }
    r.total = r.base + r.tax + nt; r.dep = Math.round(num(v.dep)); r.pay = r.total - r.dep;
    if (!r.err && r.pay < 0) r.err = '預り金が合計より大きくなっています';
    return r;
  }

  const plus = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  /** 見積書 → 請求書。日付だけ請求書用に直す（見積書の due は有効期限なので消す） */
  const fromEst = (e, j, today) => ({...JSON.parse(JSON.stringify(e)), d: today, due: '', in: j.i || e.in, out: j.o || (j.dt || [])[5] || ''});
  /** 料金表の1件を明細や費用に足す。q: 数量（単位つきで空なら、あとで入れる印 u を付ける） */
  function put(v, it, q, rate) {
    q = String(q ?? '').trim(); const fee = {'課税の諸費用': 'tx', '税込の費用': 'ti', '非課税の諸費用': 'nt'}[it.t];
    if (fee) v[fee].push({n: it.n + (it.u ? '（' + num(q) + it.u + '）' : ''), v: String(Math.round(num(it.l) * (it.u ? num(q) : 1)))});
    else if (it.t === '値引き') { v.lines.push({n: it.n + (it.u ? ' ' + num(q) + it.u : ''), q: '', p: '', l: ''}); v.disc = String(num(v.disc) + Math.round(num(it.l) * (it.u ? num(q) : 1))); }
    else v.lines.push({n: it.n, q: it.p !== '' ? (q || (it.u ? '' : '1')) : '', p: String(it.p), l: String(laborOf(it, rate)), h: byH(it) ? String(it.h) : '', ...(it.p !== '' && it.u && !q ? {u: 1} : {})});
  }
  // 工数で決まる作業は、いまのレートで計算し直す。料金表に工数と違う金額が書いてあれば、その金額を使う
  const byH = it => it.h !== '' && num(it.l) === Math.round(num(it.h) * st.price.rate), laborOf = (it, rate) => byH(it) ? Math.round(num(it.h) * rate) : it.l;
  function putSet(v, s, price) { s.items.forEach(x => { const it = price.items.find(i => i.n === x.n && (i.t === '作業' || i.t === '部品')); put(v, it || {t: '作業', n: x.n, h: '', l: '', p: '', u: ''}, x.q, price.rate); }); }

  /** 管理表の内容から最初の形を作る。金額（税込）が入っていれば、それに合う1行を作る */
  function draft(j, addr, today, car) {
    const names = String(j.w || j.q || '').split(/[\n、]+/).map(s => s.trim()).filter(Boolean);
    const lines = names.map(n => ({n, q: '', p: '', l: ''}));
    const v = {h: (addr && addr.h) || j.c || '', k: (addr && addr.k) || '様', z: (addr && addr.z) || '', a: (addr && addr.a) || '', d: today, due: '',
      car: j.m || '', no: j.n || '', vin: '', km: '', in: j.i || '', out: j.o || (j.dt || [])[5] || '', sk: '', lines, tx: [], ti: [], nt: [], disc: '', target: '', dep: '', note: ''};
    // 台帳にある車: 登録番号・車台番号を入れる。車検の仕事では前の満了日を書かない
    if (car) { v.no = car.no || v.no; v.vin = car.vin; if (!(j.g || []).includes('車検')) v.sk = car.sk; }
    if (j.y > 0) {
      const base = j.y - Math.round(j.y / 11);
      if (lines.length > 1) lines.push({n: '上記作業 一式', q: '', p: '', l: String(base)});
      else if (lines.length) lines[0].l = String(base);
      else lines.push({n: '整備作業 一式', q: '', p: '', l: String(base)});
      v.target = String(j.y); v.auto = 1;
    }
    if (!lines.length) lines.push({n: '', q: '', p: '', l: ''});
    return v;
  }

  // ===== A4の絵を描く（単位mm、300dpi） =====
  const K = 300 / 25.4, F = '"Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",IPAPGothic,sans-serif';
  const INK = '#1a1a1a', GOLD = '#b8891f', SOFT = '#f6f1e3', LINE = '#c9c3b4';
  function render(v, co, id, est) {
    const r = calc(v), pages = [];
    let c, x;
    const font = (mm, b) => x.font = (b ? '700 ' : '400 ') + mm + 'px ' + F;
    const text = (s, px, py, mm, o = {}) => { s = String(s ?? ''); font(mm, o.b); x.fillStyle = o.c || INK; x.textAlign = o.al || 'left'; x.textBaseline = 'alphabetic';
      if (o.w) { let k = mm; while (x.measureText(s).width > o.w && k > mm * .55) { k -= .1; font(k, o.b); } while (s.length > 1 && x.measureText(s).width > o.w) s = s.slice(0, -2) + '…'; }
      x.fillText(s, px, py); };
    const wrap = (s, w, mm) => { font(mm); const out = []; String(s ?? '').split('\n').forEach(p => { let t = ''; for (const ch of p) { if (t && x.measureText(t + ch).width > w) { out.push(t); t = ''; } t += ch; } out.push(t); }); return out; };
    const box = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const rule = (a, b, w, col = LINE, t = .2) => box(a, b, w, t, col);
    const L = 12, R = 198, W = R - L;
    const page = () => { c = document.createElement('canvas'); c.width = Math.round(210 * K); c.height = Math.round(297 * K); x = c.getContext('2d'); x.scale(K, K); box(0, 0, 210, 297, '#fff'); pages.push(c); };
    // 明細の列: 内容 | 数量 | 部品単価 | 部品金額 | 技術料
    const cx = {q: 122, p: 143, a: 168, l: R - 2};
    const mh = [['管理番号', L + 3, 'left'], ['車・作業内容', L + 26, 'left'], ['金額（税込）', cx.l, 'right']];
    const head = y => { box(L, y, W, 7.5, INK); (v.cars ? mh : [['作業・部品', L + 3, 'left'], ['数量', cx.q, 'right'], ['単価', cx.p, 'right'], ['部品金額', cx.a, 'right'], ['技術料', cx.l, 'right']]).forEach(h => text(h[0], h[1], y + 5.1, 3.3, {c: '#fff', b: 1, al: h[2]})); return y + 7.5; };
    page();
    // ---- 上部 ----
    box(0, 0, 210, 3, INK); box(0, 3, 210, .8, GOLD);
    text(est ? '見　積　書' : '請　求　書', L, 19, 8.5, {b: 1});
    text('伝票No.  ' + id, R, 13, 3.4, {al: 'right'}); text((est ? '見積日  ' : '請求日  ') + jd(v.d), R, 18.5, 3.4, {al: 'right'});
    rule(L, 23, W, GOLD, .5);
    let y = 31;
    if (v.z) { text('〒' + v.z, L, y, 3.4); y += 5; }
    if (v.a) wrap(v.a, 92, 3.6).slice(0, 2).forEach(t => { text(t, L, y, 3.6); y += 5; });
    y += 4; text(v.h + '  ' + v.k, L, y, 6, {b: 1, w: 94}); rule(L, y + 2, 94, INK, .3);
    text(est ? '下記の通りお見積り申し上げます。' : '下記の通りご請求申し上げます。', L, y + 8, 3.3);
    let ry = 31; text(co.name, R, ry, 5, {b: 1, al: 'right', w: 84}); ry += 6;
    ['〒' + co.zip + '  ' + co.addr, 'TEL ' + co.tel + (co.fax ? '　FAX ' + co.fax : ''), co.mail, '登録番号  ' + co.reg].filter(Boolean).forEach(t => { text(t, R, ry, 3.3, {al: 'right', w: 86}); ry += 4.9; });
    y = Math.max(y + 13, ry + 2, 62);
    // 請求金額
    box(L, y, W, 15, SOFT); box(L, y, 1.4, 15, GOLD);
    text(est ? 'お見積金額（税込）' : 'ご請求金額（税込）', L + 6, y + 9.6, 4.2, {b: 1}); text('¥ ' + yen(r.pay) + ' -', R - 5, y + 11, 8.5, {b: 1, al: 'right'});
    if (v.due) text((est ? '有効期限  ' : 'お支払期限  ') + jd(v.due), L + 50, y + 9.4, 3.5);
    y += 19;
    // 車の情報（入っている項目だけ）
    const info = [['車名', v.car], ['登録番号', v.no], ['車台番号', v.vin], ['走行距離', v.km ? yen(num(v.km)) + ' km' : ''], ['入庫日', jd(v.in)], ['納車日', jd(v.out)], ['車検満了日', jd(v.sk)]].filter(a => a[1]);
    info.forEach((a, i) => { const px = L + (i % 3) * (W / 3), py = y + Math.floor(i / 3) * 7; box(px, py, 20, 6.4, '#ece7da'); text(a[0], px + 2, py + 4.4, 3.1); text(a[1], px + 22, py + 4.5, 3.5, {w: W / 3 - 24}); });
    y += Math.ceil(info.length / 3) * 7 + (info.length ? 3 : 0);
    // ---- 明細 ----
    y = head(y);
    const RH = 6.6, rows = [];
    (v.lines || []).forEach(l => { if (!String(l.n || '').trim() && !num(l.p) && !num(l.l)) return; wrap(l.n, 98, 3.5).forEach((t, i) => rows.push({t, l: i ? null : l})); });
    (v.cars || []).forEach(o => wrap([[o.car, o.no].filter(Boolean).join(' '), String(o.w || '').replace(/\s*\n\s*/g, '、')].filter(Boolean).join('　'), 118, 3.5).slice(0, 3).forEach((t, i) => rows.push({t, x: L + 26, c: i ? null : o})));
    const FOOT = 92, BOT = 287; // 最後のページに合計・振込先を置く高さ
    let n = 0;
    const row = o => { if (n % 2) box(L, y, W, RH, '#faf8f2');
      text(o.t, o.x || L + 3, y + 4.6, 3.5); if (o.c) { text(o.c.id, L + 3, y + 4.6, 3.5); text(yen(num(o.c.y)), cx.l, y + 4.6, 3.5, {al: 'right'}); } const l = o.l;
      if (l) { const a = parts(l); if (num(l.p)) { text(noQ(l) ? '' : blank(l.q) ? '1' : num(l.q), cx.q, y + 4.6, 3.5, {al: 'right'}); text(yen(num(l.p)), cx.p, y + 4.6, 3.5, {al: 'right'}); text(noQ(l) ? '' : yen(a), cx.a, y + 4.6, 3.5, {al: 'right'}); }
        if (num(l.l)) text(yen(num(l.l)), cx.l, y + 4.6, 3.5, {al: 'right'}); }
      rule(L, y + RH, W); y += RH; n++; };
    const next = () => { text('次のページへ続く', R, y + 5, 3, {al: 'right'}); page(); text((est ? '見積書' : '請求書') + '（続き）  伝票No. ' + id + '   ' + v.h + ' ' + v.k, L, 14, 3.6, {b: 1}); y = head(18); n = 0; };
    rows.forEach(o => { if (y + RH > BOT - 8) next(); row(o); });
    if (y > BOT - FOOT) next();
    if (n || pages.length === 1) while (y + RH <= BOT - FOOT) row({t: ''}); // 空の行で表の形をそろえる
    // ---- 合計 ----
    y += 3; const top = y, mx = 108;
    const kv = (a, b, o = {}) => { if (o.bg) box(mx, y, R - mx, 6.6, o.bg); text(a, mx + 2, y + 4.7, 3.5, {b: o.b, c: o.c}); text(b, R - 2, y + 4.8, o.b ? 4.1 : 3.6, {al: 'right', b: o.b, c: o.c}); rule(mx, y + 6.6, R - mx); y += 6.6; };
    if (v.cars) { kv('台数', v.cars.length + ' 台'); kv('10%対象（税込）', yen(r.inc)); kv('　うち消費税（10%）', yen(r.tax)); if (r.nt) kv('非課税（法定費用など）', yen(r.nt)); } else {
    kv('部品計', yen(r.pt)); kv('技術料計', yen(r.lb)); if (r.tx) kv('課税諸費用', yen(r.tx)); if (r.disc) kv('値引き', '-' + yen(r.disc));
    if (r.ti) { kv('税込の費用', yen(r.ti)); kv('10%対象（税込）', yen(r.inc)); kv('　うち消費税（10%）', yen(r.tax)); } else { kv('10%対象（税抜）', yen(r.base)); kv('消費税（10%）', yen(r.tax)); } if (r.nt) kv('非課税諸費用', yen(r.nt)); }
    if (r.dep) { kv('合計（税込）', yen(r.total)); kv('預り金', '-' + yen(r.dep)); }
    kv(est ? 'お見積金額' : 'ご請求金額', '¥' + yen(r.pay), {b: 1, bg: INK, c: '#fff'});
    // 諸費用の内訳
    y = top; const lw = 90, cap = [v.tx, v.ti, v.nt].filter(a => sum(a, f => num(f.v))).length > 2 ? 2 : 4, fee = (t, a) => { a = (a || []).filter(f => num(f.v)); if (!a.length) return; if (a.length > cap) a = a.slice(0, cap - 1).concat({n: 'ほか ' + (a.length - cap + 1) + '件', v: sum(a.slice(cap - 1), f => num(f.v))}); text(t, L, y + 4, 3.3, {b: 1}); y += 5.5; a.forEach(f => { text(f.n, L + 3, y + 3.8, 3.3, {w: 55}); text(yen(num(f.v)), L + lw - 2, y + 3.8, 3.3, {al: 'right'}); rule(L, y + 5, lw); y += 5; }); y += 1.5; };
    fee('課税諸費用の内訳（税抜）', v.tx); fee('税込の費用の内訳（消費税10%込み）', v.ti); fee('非課税諸費用の内訳（法定費用など）', v.nt);
    if (v.note) wrap('備考：' + v.note, lw, 3.2).slice(0, 3).forEach(t => { text(t, L, y + 4, 3.2); y += 4.6; });
    // 振込先
    if (!est) { y = BOT - 21; box(L, y, lw, 21, SOFT); box(L, y, 1.4, 21, GOLD);
    text('お振込先', L + 5, y + 5.6, 3.6, {b: 1}); text(co.bank, L + 5, y + 11.6, 3.8, {w: lw - 8}); text('口座名義  ' + co.holder, L + 5, y + 17.4, 3.5, {w: lw - 8}); }
    pages.forEach((p, i) => { x = p.getContext('2d'); text((i + 1) + ' / ' + pages.length, 105, 293, 3, {al: 'center', c: '#777'}); });
    return pages;
  }

  // ===== 入力画面 =====
  const css = `#inv{color-scheme:dark;position:fixed;inset:0;z-index:40;background:var(--bg);overflow:auto;display:none;overscroll-behavior:contain}#inv.show{display:block}
  #inv .in{max-width:720px;margin:0 auto;padding:12px 12px 130px}#inv h2{font-size:20px;margin:0;flex:1}#inv h3{font-size:16px;color:var(--g2);margin:20px 0 4px}
  #inv .ih{display:flex;align-items:center;gap:8px;position:sticky;top:0;background:var(--bg);padding:10px 0;border-bottom:2px solid var(--g);z-index:2}
  #inv .ln{background:var(--p);border:1px solid var(--l);padding:8px;margin-bottom:8px}#inv .ln .g{display:grid;grid-template-columns:56px 1fr 56px 1fr 44px;gap:6px;margin-top:6px;align-items:end}
  #inv .fe{display:grid;grid-template-columns:1fr 120px 44px;gap:6px;margin-bottom:6px}#inv .ln label{margin:0 0 2px;font-size:12px}#inv input,#inv select{padding:0 8px}#inv .rm{padding:0;color:#d88}
  #inv .chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}#inv .chips button{font:inherit;font-size:14px;min-height:40px;padding:0 12px;border:1px solid var(--g);border-radius:20px;background:none;color:var(--g2)}
  #inv .bar2{position:fixed;left:0;right:0;bottom:0;background:var(--p);border-top:2px solid var(--g);padding:10px 14px calc(10px + env(safe-area-inset-bottom));z-index:3}#inv .bar2>div{max-width:692px;margin:0 auto;display:flex;align-items:center;gap:12px}
  #inv .tot{flex:1;font-size:12px;color:var(--mu);line-height:1.35}#inv .tot b{display:block;font-size:22px;color:var(--ink)}#inv .tot.bad{color:#ff8a8a}#inv .pv img{width:100%;border:1px solid var(--l);margin-bottom:10px;background:#fff}
  #inv .pk{display:flex;gap:8px;margin-bottom:6px}#inv .pk button{font:inherit;flex:1;min-width:0;min-height:48px;padding:6px 12px;display:flex;align-items:center;gap:10px;text-align:left;background:var(--p);border:1px solid var(--l);border-radius:6px;color:var(--ink)}#inv .pk button span{flex:1}#inv .pk button b{color:var(--g2);white-space:nowrap}
  #inv .pk button[aria-pressed=true]{border-color:var(--g);box-shadow:inset 4px 0 0 var(--g)}#inv .pk small{display:block;color:var(--mu)}#inv .pk label{margin:0;display:flex;align-items:center;gap:4px;white-space:nowrap}#inv .pk label input{width:64px}
  #inv .big{display:grid;gap:10px;margin:14px 0}#inv .big button{font:inherit;min-height:76px;padding:10px 16px;text-align:left;background:var(--p);border:1px solid var(--g);border-radius:8px;color:var(--g2);font-size:20px;font-weight:700}#inv .big small{display:block;color:var(--mu);font-size:13px;font-weight:400;margin-top:2px}#inv .big.t3{grid-template-columns:repeat(3,1fr)}#inv .big.t3 button{text-align:center;padding:10px 4px;font-size:18px}
  #inv .seg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}#inv .seg button{font:inherit;min-height:48px;border:1px solid var(--l);border-radius:6px;background:var(--p);color:var(--mu);font-weight:700}#inv .seg button[aria-pressed=true]{border-color:var(--g);color:var(--g2);box-shadow:inset 0 -3px 0 var(--g)}
  .msg{z-index:70}body:has(#inv.show) .msg{bottom:96px;white-space:normal;width:max-content}
  #inv .ck{display:flex;gap:8px;align-items:center;color:var(--ink);font-size:15px}#inv .ck input{width:22px;min-height:22px}`;
  const FEES = {tx: ['車検代行料', 'テスター代', '再検査料', 'その他諸費用'], ti: ['レッカー基本料', 'レッカー牽引料', '高速代など'], nt: ['印紙代', '重量税', '自賠責']};
  let el, X, st;
  const W = () => st.est ? '見積書' : '請求書';
  function ui() { if (el) return; const s = document.createElement('style'); s.textContent = css; document.head.append(s); el = document.createElement('div'); el.id = 'inv'; document.body.append(el);
    el.addEventListener('click', click); el.addEventListener('input', input); }
  /** ctx: {job, est（true=見積書）, today, api(fn,args)→Promise, esc, toast, mkPdf, done(data)} */
  window.openInvoice = async function (ctx) {
    ui(); X = ctx; const me = st = {v: null, co: null, est: !!ctx.est, mark: true, dirty: false, view: 'edit'};
    el.classList.add('show'); document.body.style.overflow = 'hidden'; el.scrollTop = 0;
    el.innerHTML = '<div class="in"><div class="ih"><h2>' + W() + '</h2><button class="b sm" data-x="close">閉じる</button></div><p class="empty">読み込み中…</p></div>';
    try { const d = await X.api('invInfo', [X.job.id, X.job.c]); if (st !== me) return; st.co = d.co; st.price = d.price || {rate: 0, items: [], sets: []}; st.addr = d.addr; st.car = d.car; st.eo = d.est;
      const dr = d.draft && d.draft[st.est ? 'est' : 'inv'], old = dr || (st.est ? d.est : d.inv); st.src = dr ? 'draft' : old ? 'old' : !st.est && d.est ? 'est' : 'job';
      st.v = old || (st.src === 'est' ? fromEst(d.est, X.job, X.today) : fresh()); st.v.ti = st.v.ti || []; st.src === 'job' ? start() : edit(); }
    catch (e) { if (st === me) { X.toast(String(e && e.message || e), true); close(); } }
  };
  const R = () => num(st.v.rate) || st.price.rate;
  const rateF = () => st.price.rate ? `<div style="max-width:240px"><label for="iv_rate">レート（1時間・税抜・円）</label><input id="iv_rate" data-k="rate" value="${e_(st.v.rate || st.price.rate)}" ${N}></div>` : '';
  // ===== 最初に選ぶ: 車検か一般整備か =====
  function start() {
    st.view = 'start'; st.home = 'start'; el.scrollTop = 0;
    el.innerHTML = `<div class="in"><div class="ih"><h2>${W()} ${e_(X.job.id)}</h2><button class="b sm" data-x="close">閉じる</button></div><p style="margin:12px 0 0"><b>${e_(X.job.m)} ${e_(X.job.n)}</b>　${e_(X.job.c)}</p><p class="w">${e_(X.job.w || X.job.q || '')}</p>
      <div class="big"><button data-x="insp">車検</button><button data-x="pick">一般整備</button></div>${rateF()}
      <div class="chips" style="margin-top:22px"><button data-x="direct">選ばずに自分で書く（板金など）</button></div></div>`;
  }
  // ===== 車検: 2年か1年 → 軽・小型・普通 =====
  function insp() {
    st.view = 'insp'; el.scrollTop = 0; st.yr = st.yr || 2;
    el.innerHTML = `<div class="in"><div class="ih"><h2>車検</h2><button class="b sm" data-x="back">もどる</button></div><div class="seg">${[2, 1].map(y => `<button data-x="yr" data-n="${y}" aria-pressed="${y === st.yr}">${y}年車検</button>`).join('')}</div>
      <div class="big t3">${['軽自動車', '小型車', '普通車'].map(t => { const it = item(inspName(t)); return `<button data-x="type" data-n="${t}">${t}${it && it.l !== '' ? `<small>${yen(it.l)}円</small>` : ''}</button>`; }).join('')}</div></div>`;
  }
  const inspName = t => '車検整備（' + st.yr * 12 + 'ヵ月法定点検・' + t + '）', item = n => st.price.items.find(i => i.n === n);
  function setInsp(t) {
    const v = st.v, sets = st.price.sets.filter(s => /年車検$/.test(s.n)), old = new Set(sets.flatMap(s => s.items.map(i => i.n))), s = sets.find(s => s.n === st.yr + '年車検'), it = item(inspName(t));
    unAuto(v); v.cat = '車検'; v.lines = v.lines.filter(l => String(l.n).trim() && !old.has(l.n) && !/^車検整備（/.test(l.n) && !(/車検/.test(l.n) && !num(l.p) && !num(l.l)));
    v.lines = [{n: inspName(t), q: '', p: '', l: it && it.l !== '' ? String(laborOf(it, R())) : '', h: it && byH(it) ? String(it.h) : '', u: 1}, ...(s ? s.items.filter(i => !/^車検整備（/.test(i.n)).map(i => ({n: i.n, q: '', p: '', l: ''})) : []), ...v.lines];
    const fee = (k, n) => { if (!v[k].some(f => f.n === n)) { const p = item(n); v[k].push({n, v: p && p.l !== '' ? String(p.l) : '', u: 1}); } };
    ['車検代行料', 'テスター代'].forEach(n => fee('tx', n)); ['印紙代', '重量税', '自賠責'].forEach(n => fee('nt', n));
    st.dirty = true; edit(); el.scrollTop = 0; X.toast(t + 'の車検を入れました');
  }
  /** 管理表の金額から作った「一式」は、選んだ明細と二重になるので外す。外したら true */
  function unAuto(v) {
    if (!v.auto) return false;
    if (v.lines.length > 1 || /一式$/.test(v.lines[0].n)) v.lines = v.lines.filter(l => !/^(上記作業|整備作業) 一式$/.test(l.n)); else v.lines[0].l = '';
    v.target = ''; delete v.auto; return true;
  }
  function fresh() { const v = draft(X.job, st.addr, X.today, st.car); if (st.est) { v.out = ''; v.due = plus(X.today, 30); } return v; }
  function close() { st = null; el.classList.remove('show'); el.innerHTML = ''; document.body.style.overflow = ''; }
  const e_ = s => X.esc(s);
  const fld = (k, l, o = '') => `<div><label for="iv_${k}">${l}</label><input id="iv_${k}" data-k="${k}" value="${e_(st.v[k])}" ${o}></div>`;
  const N = 'inputmode="decimal" autocomplete="off"';
  function edit() {
    st.view = 'edit'; st.home = 'edit'; const v = st.v;
    const fee = (k, t) => `<h3>${t}</h3><div>${v[k].map((f, i) => `<div class="fe"><input aria-label="費用の名前" data-a="${k}" data-i="${i}" data-p="n" value="${e_(f.n)}" placeholder="名前"><input aria-label="金額" data-a="${k}" data-i="${i}" data-p="v" value="${e_(f.v)}" placeholder="円" ${N}><button class="b rm" data-x="del" data-a="${k}" data-i="${i}" aria-label="この費用を消す">✕</button></div>`).join('')}</div>
      <div class="chips">${FEES[k].map(n => `<button data-x="fee" data-a="${k}" data-n="${n}">＋ ${n}</button>`).join('')}</div>`;
    el.innerHTML = `<div class="in"><div class="ih"><h2>${W()} ${e_(X.job.id)}</h2><button class="b sm" data-x="close">閉じる</button></div>
    ${st.src === 'draft' ? '<div class="chips"><button data-x="drop">一時保存を消して、最初から作る</button></div>' : st.src === 'est' && X.job.y > 0 && calc(v).total !== X.job.y ? '<p style="color:#ff8a8a;font-weight:700">管理表の請求金額（' + yen(X.job.y) + '円）と違います</p>' : ''}
    ${!st.est && st.eo ? `<div class="chips">${st.src === 'est' ? '<button data-x="useJob">見積書を使わず、管理表から作り直す</button>' : '<button data-x="useEst">見積書の内容に置き換える</button>'}</div>` : ''}
    <h3>宛名</h3><div style="display:grid;grid-template-columns:1fr 84px;gap:8px">${fld('h', '名前')}<div><label for="iv_k">敬称</label><select id="iv_k" data-k="k">${['様', '御中'].map(k => `<option${k === v.k ? ' selected' : ''}>${k}</option>`).join('')}</select></div></div>
    <div style="display:grid;grid-template-columns:110px 1fr;gap:8px">${fld('z', '郵便番号', 'inputmode="numeric"')}${fld('a', '住所（次から自動で入ります）')}</div>
    <div class="row2">${fld('d', st.est ? '見積日' : '請求日', 'type="date"')}${fld('due', (st.est ? '有効期限' : '支払期限') + '（なしでもOK）', 'type="date"')}</div>
    <h3>作業・部品（税抜）</h3>
    <div class="btns" style="margin:0 0 8px"><button class="b go" data-x="pick">一般整備から選ぶ</button><button class="b alt" data-x="insp">車検を入れる</button></div>
    ${rateF()}<div style="height:8px"></div>
    ${v.lines.map((l, i) => { const f = (p, t, o = N) => `<div><label>${t}<input data-a="lines" data-i="${i}" data-p="${p}" value="${e_(l[p])}" ${o}></label></div>`;
      return `<div class="ln"><input aria-label="作業・部品の名前" data-a="lines" data-i="${i}" data-p="n" value="${e_(l.n)}" placeholder="例：エンジンオイル交換"><div class="g">${f('q', '数量')}${f('p', '部品の単価')}${f('h', '工数', N + (st.price.rate ? '' : ' disabled'))}${f('l', '技術料')}<button class="b rm" data-x="del" data-a="lines" data-i="${i}" aria-label="この行を消す">✕</button></div></div>`; }).join('')}
    <button class="b alt" style="width:100%" data-x="line">＋ 行を足す</button>
    ${fee('tx', '課税の諸費用（税抜）')}${fee('ti', '税込の費用（JAF基準のレッカー代など）')}${fee('nt', '非課税の諸費用')}
    <h3>金額の調整</h3>${fld('target', '税込の合計をこの金額にぴったり合わせる（差額は値引きになります）', N)}
    <div class="row2">${fld('disc', '値引き（税抜）', N)}${st.est ? '' : fld('dep', '預り金', N)}</div>
    <details${v.vin || v.km || v.sk || v.note ? ' open' : ''}><summary>車の情報・備考を直す</summary><div class="row2">${fld('car', '車名')}${fld('no', '登録番号')}</div><div class="row2">${fld('vin', '車台番号')}${fld('km', '走行距離（km）', N)}</div>
    <div class="row2">${fld('in', '入庫日', 'type="date"')}${fld('out', '納車日', 'type="date"')}</div><div class="row2">${fld('sk', '車検満了日', 'type="date"')}${fld('note', '備考')}</div></details></div>
    <div class="bar2"><div><div class="tot" id="ivT"></div><button class="b alt" data-x="hold" style="flex:none;padding:0 12px">一時保存</button><button class="b go" data-x="view" style="flex:none;padding:0 14px">確認</button></div></div>`;
    total();
  }
  // ===== 一般整備: 前にやった作業・部品から選ぶ =====
  function pick() {
    el.innerHTML = `<div class="in"><div class="ih"><h2>一般整備から選ぶ</h2><button class="b sm" data-x="back">もどる</button></div>
      <label for="iv_pq">名前で探す</label><input id="iv_pq" data-x="pq" autocomplete="off" placeholder="例：オイル"><div id="ivP"></div></div>
      <div class="bar2"><div><div class="tot"><b id="ivN"></b></div><button class="b go" data-x="add" style="flex:none">明細に入れる</button></div></div>`;
    el.scrollTop = 0; picks();
  }
  function picks() {
    const nk = s => String(s).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)), q = nk(st.pk.q).trim(), sel = st.pk.sel, P = st.price, rate = R(), ins = s => /車検|テスター代|再検査料/.test(s);
    const row = (k, n, sub, pr, unit) => `<div class="pk"><button data-x="pk" data-n="${k}" aria-pressed="${k in sel}"><span>${k in sel ? '✓ ' : ''}${e_(n)}${sub ? `<small>${e_(sub)}</small>` : ''}</span><b>${pr}</b></button>${k in sel && unit !== null ? `<label><input data-pn="${k}" aria-label="${e_(n)}の数量" value="${e_(sel[k])}" placeholder="数量" ${N}>${e_(unit)}</label>` : ''}</div>`;
    let h = ''; const sec = (t, a) => { if (a.length) h += `<h3>${t}</h3>` + a.join(''); };
    sec('セット', P.sets.map((s, i) => !ins(s.n) && nk(s.n + s.items.map(x => x.n).join()).includes(q) ? row('s' + i, s.n, s.items.map(x => x.n).join('、').slice(0, 60) + '…', s.items.length + '項目', null) : '').filter(Boolean));
    const past = it => it.c ? it.c + '回　前回 ' + it.d.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/') + (it.b && (num(it.b.l) !== num(it.l) || num(it.b.p) !== num(it.p)) ? ' ' + [it.b.p, it.b.l].filter(x => x !== '').map(x => yen(x) + '円').join(' ＋ ') : '') : '';
    ['作業', '部品', '課税の諸費用', '税込の費用', '非課税の諸費用', '値引き'].forEach(t => sec(t + (t === '税込の費用' ? '' : t === '非課税の諸費用' ? '' : '（税抜）'), P.items.map((it, i) => ({it, i})).filter(o => o.it.t === t && !ins(o.it.n) && nk(o.it.n).includes(q)).sort((a, b) => (b.it.c || 0) - (a.it.c || 0)).map(({it, i}) =>
      row('i' + i, it.n, [it.h !== '' ? '工数 ' + it.h : '', past(it), it.m].filter(Boolean).join('　'), [it.p, laborOf(it, rate)].filter(x => x !== '').map(x => yen(x) + '円').join(' ＋ ') + (it.u ? '/' + e_(it.u) : ''), it.p !== '' || it.u ? it.u : null))));
    const nq = st.pk.q.trim(); if (nq && !P.items.some(i => nk(i.n) === q)) h += `<div class="pk" style="margin-top:14px"><button data-x="newItem"><span>＋「${e_(nq)}」を新しい作業として足す</span></button></div>`;
    document.getElementById('ivP').innerHTML = h || '<p class="empty">見つかりません</p>'; document.getElementById('ivN').textContent = Object.keys(sel).length + '件';
  }
  function addPicks() {
    const v = st.v, P = st.price, ks = Object.keys(st.pk.sel); if (!ks.length) return X.toast('入れるものを選んでください', true);
    const its = ks.map(k => ({k, it: k[0] === 'i' ? P.items[+k.slice(1)] : null, s: k[0] === 's' ? P.sets[+k.slice(1)] : null, q: st.pk.sel[k]}));
    const bad = its.find(o => o.it && o.it.u && o.it.p === '' && num(o.q) <= 0); if (bad) return X.toast('「' + bad.it.n + '」の数量（' + bad.it.u + '）を入れてください', true);
    let msg = its.length + '件を入れました';
    if (unAuto(v)) msg = '管理表の金額（' + yen(X.job.y) + '円）を外して、選んだ明細の合計にしました';
    else if (String(v.target).trim() && its.some(o => o.it && o.it.t === '値引き')) return X.toast('「ぴったり合わせる」の金額が入っていると、値引きは自動で決まります。先に消してください', true);
    v.cat = v.cat || '一般整備'; const nm = new Set(its.flatMap(o => o.s ? o.s.items.map(x => x.n) : [o.it.n]));
    v.lines = v.lines.filter(l => num(l.p) || num(l.l) || l.u || (String(l.n).trim() && !nm.has(l.n))); // 管理表から入った同じ名前の空の行は、選んだ行に置き換える
    its.forEach(o => o.s ? putSet(v, o.s, {...P, rate: R()}) : put(v, o.it, o.q, R()));
    if (!v.lines.length) v.lines.push({n: '', q: '', p: '', l: ''});
    st.dirty = true; edit(); el.scrollTop = st.top; X.toast(msg);
    needQ();
  }
  function needQ() { const k = lack(st.v); if (k) { const b = el.querySelector(`[data-a=${k[0]}][data-i="${k[1]}"][data-p=${k[2]}]`); b.focus(); } return k; }
  function total() { const r = calc(st.v), t = document.getElementById('ivT'); if (!t) return; t.classList.toggle('bad', !!r.err);
    t.innerHTML = r.err ? e_(r.err) : `税抜 ${yen(r.base)}　税 ${yen(r.tax)}${r.nt ? '　非課税 ' + yen(r.nt) : ''}${r.disc ? '　値引き ' + yen(r.disc) : ''}<b>¥${yen(r.pay)}</b>`; }
  function input(e) { const t = e.target, d = t.dataset; if (!st) return; if (d.x === 'mark') { st.mark = t.checked; return; } if (d.x === 'pq') { st.pk.q = t.value; return picks(); } if (d.pn) { st.pk.sel[d.pn] = t.value; return; }
    if (d.k) { st.v[d.k] = t.value; if (d.k === 'rate') st.v.lines.forEach((l, i) => { if (!String(l.h ?? '').trim()) return; l.l = String(Math.round(num(l.h) * R())); const b = el.querySelector(`[data-a=lines][data-i="${i}"][data-p=l]`); if (b) b.value = l.l; }); } else if (d.a && d.p) { const o = st.v[d.a][+d.i]; o[d.p] = t.value;
      if (d.a === 'lines' && (d.p === 'h' || d.p === 'l')) { const to = d.p === 'h' ? 'l' : 'h'; o[to] = d.p === 'h' && t.value.trim() ? String(Math.round(num(t.value) * R())) : ''; el.querySelector(`[data-a=lines][data-i="${d.i}"][data-p=${to}]`).value = o[to]; } }
    else return; st.dirty = true; st.warn = false; st.okLack = 0; total(); }
  function preview() { const r = calc(st.v); if (r.err) return X.toast(r.err, true); if (!st.v.h.trim()) return X.toast('宛名を入れてください', true); if (!st.v.d) return X.toast(st.est ? '見積日を入れてください' : '請求日を入れてください', true); if (r.pay <= 0) return X.toast('金額を入れてください', true);
    const k = !st.est && !st.okLack && lack(st.v); if (k) { st.okLack = 1; needQ(); return X.toast('「' + k[3] + '」が空です。このままでよければ、もう一度「確認」', true); } // 請求書だけ、入れ忘れを1回だけ知らせる
    st.pages = render(st.v, st.co, X.job.id, st.est); st.view = 'pv'; el.scrollTop = 0;
    el.innerHTML = `<div class="in"><div class="ih"><h2>${W()} ${e_(X.job.id)}</h2><button class="b sm" data-x="edit">直す</button></div><div class="pv" style="margin-top:12px">${st.pages.map((p, i) => `<img alt="${W()} ${i + 1}ページ目" src="${p.toDataURL('image/jpeg', .8)}">`).join('')}</div>
    ${st.est ? '' : `<label class="ck"><input type="checkbox" data-x="mark"${st.mark ? ' checked' : ''}> 進捗を「請求」まで進める</label>`}</div>
    <div class="bar2"><div><div class="tot"><b>¥${yen(r.pay)}</b></div><button class="b go" data-x="save" style="flex:none">PDFで保存</button></div></div>`; }
  function pack(pages, mkPdf) {
    const pg = pages.map(p => { const bin = atob(p.toDataURL('image/jpeg', .9).split(',')[1]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return {b: u, w: p.width, h: p.height}; });
    const pdf = mkPdf(pg, 0); let s = ''; for (let i = 0; i < pdf.length; i += 32768) s += String.fromCharCode.apply(null, pdf.subarray(i, i + 32768));
    return {pdf, b64: btoa(s)};
  }
  /** 一時保存: PDFは作らず、書きかけの内容だけを置く。次に開くと続きから */
  async function hold(b) {
    const me = st, js = JSON.stringify(st.v); b.disabled = true; b.textContent = '保存中…';
    try { await X.api('saveDraft', [X.job.id, st.est, JSON.parse(js)]); if (X.held) X.held(true); if (st === me) { st.dirty = JSON.stringify(st.v) !== js; st.warn = false; } X.toast('一時保存しました'); }
    catch (e) { X.toast('一時保存できませんでした: ' + (e && e.message || e), true); }
    b.disabled = false; b.textContent = '一時保存';
  }
  async function save(b) {
    b.disabled = true; b.textContent = '保存中…'; const me = st, r = calc(st.v);
    try {
      const {pdf, b64} = pack(st.pages, X.mkPdf);
      const d = await X.api('saveInv', [X.job.row, X.job.id, {est: st.est, v: st.v, c: X.job.c, base: r.base, tax: r.tax, nt: r.nt, total: r.total, pay: r.pay, mark: st.mark}, b64]);
      if (d.data) X.done(d.data); if (X.held) X.held(false); if (st !== me) return; st.dirty = false; st.file = new File([pdf], d.name, {type: 'application/pdf'}); const url = URL.createObjectURL(st.file);
      const share = navigator.canShare && navigator.canShare({files: [st.file]});
      el.innerHTML = `<div class="in"><div class="ih"><h2>保存しました</h2><button class="b sm" data-x="close">閉じる</button></div><p>${e_(d.where)}の車のフォルダに入れました。</p><p class="w" style="word-break:break-all">${e_(d.name)}</p>
        <div class="btns">${share ? '<button class="b go" data-x="share">お客様に送る（LINE・メールなど）</button>' : ''}<a class="b alt" style="display:flex;align-items:center;justify-content:center;flex:1;min-height:48px;border:1px solid var(--g);border-radius:6px;color:var(--g2);font-weight:700;text-decoration:none" href="${url}" download="${e_(d.name)}">PDFをこの端末に保存</a></div>${st.est ? '<button class="b alt" style="width:100%;margin-top:10px" data-x="toInv">この内容で請求書を作る</button>' : ''}</div>`;
    } catch (e) { if (st === me) { b.disabled = false; b.textContent = 'PDFで保存'; } X.toast('保存できませんでした: ' + (e && e.message || e), true); }
  }
  function click(e) {
    const b = e.target.closest('button[data-x]'); if (!b || !st) return; const d = b.dataset, v = st.v;
    if (d.x === 'close') { if (st.dirty && !st.warn) { st.warn = true; return X.toast('まだ保存していません。もう一度「閉じる」で閉じます', true); } return close(); }
    if (d.x === 'edit') return edit(); if (d.x === 'view') return preview(); if (d.x === 'save') return save(b);
    if (d.x === 'share') return navigator.share({files: [st.file], title: W()}).catch(() => {});
    if (d.x === 'toInv') return window.openInvoice({...X, est: false});
    if (d.x === 'insp') { st.top = el.scrollTop; return insp(); } if (d.x === 'yr') { st.yr = +d.n; return insp(); } if (d.x === 'type') return setInsp(d.n);
    if (d.x === 'direct') return edit(); if (d.x === 'hold') return hold(b);
    if (d.x === 'drop') { if (!st.drop) { st.drop = 1; b.textContent = 'もう一度押すと消します'; return; } b.disabled = true; const x = X; return void X.api('saveDraft', [X.job.id, st.est, null]).then(() => { if (x.held) x.held(false); window.openInvoice(x); }).catch(e => { b.disabled = false; X.toast(String(e && e.message || e), true); }); }
    if (d.x === 'newItem') { unAuto(v); v.cat = v.cat || '一般整備'; v.lines = v.lines.filter(l => String(l.n).trim() || num(l.p) || num(l.l)); v.lines.push({n: st.pk.q.trim(), q: '', p: '', l: '', u: 1}); st.dirty = true; if (Object.keys(st.pk.sel).length) return addPicks(); edit(); return needQ(); }
    if (d.x === 'pick') { st.pk = {q: '', sel: {}}; st.top = el.scrollTop; st.price.items.forEach((it, i) => { if (v.lines.some(l => l.n === it.n && !num(l.p) && !num(l.l)) && it.t === '作業') st.pk.sel['i' + i] = it.p !== '' ? '1' : ''; }); return pick(); }
    if (d.x === 'pk') { const k = d.n; if (k in st.pk.sel) delete st.pk.sel[k]; else { const it = k[0] === 'i' && st.price.items[+k.slice(1)]; st.pk.sel[k] = it && it.p !== '' && !it.u ? '1' : ''; } picks(); const i = el.querySelector(`[data-pn="${k}"]`); if (i && !i.value) i.focus(); return; }
    if (d.x === 'back') { if (st.home === 'start') return start(); edit(); el.scrollTop = st.top; return; }
    if (d.x === 'add') return addPicks();
    if (d.x === 'useEst' || d.x === 'useJob') { st.v = d.x === 'useEst' ? fromEst(st.eo, X.job, X.today) : fresh(); st.v.ti = st.v.ti || []; st.src = d.x === 'useEst' ? 'est' : 'job'; st.dirty = true; edit(); el.scrollTop = 0; return; }
    const top = el.scrollTop; let f;
    if (d.x === 'line') { v.lines.push({n: '', q: '', p: '', l: ''}); f = `[data-a=lines][data-i="${v.lines.length - 1}"][data-p=n]`; }
    else if (d.x === 'fee') { v[d.a].push({n: d.n, v: ''}); f = `[data-a=${d.a}][data-i="${v[d.a].length - 1}"][data-p=v]`; }
    else if (d.x === 'del') v[d.a].splice(+d.i, 1); else return;
    st.dirty = true; edit(); el.scrollTop = top; if (f) el.querySelector(f).focus();
  }
  window.LHInvoice = {calc, draft, render, put, putSet, fromEst, num, yen, pack};
})();
