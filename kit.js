// 伝票画面（desk.html）の部品: 登録番号の読み方・車検の法定費用・紙の伝票（見積書／請求書／作業指示書／領収書）・PDF。会社の情報と税額の表は、公開ページに置かず管理表から受け取る
(function () {
  const {num, yen, calc} = window.LHInvoice;
  const S = x => String(x == null ? '' : x), blank = x => S(x).trim() === '';
  /** 名前や登録番号をくらべるための形（Code.gs の nk_ と同じ） */
  const nk = s => S(s).normalize('NFKC').replace(/\s/g, '').replace(/(様|御中|さん)$/, '').toLowerCase();
  /** 登録番号の下の番号（Code.gs の plate_ と同じ）。無ければ null */
  const tail = s => { const m = S(s).normalize('NFKC').replace(/[-‐―ー−・.\s]/g, '').match(/(\d{1,4})$/); return m ? Number(m[1]) : null; };
  const jd = s => { const a = S(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return a ? a[1] + '年' + (+a[2]) + '月' + (+a[3]) + '日' : ''; };
  /** 中身の印（Code.gs の deskMark_ と同じ計算）。ほかの画面で書き直されていないかを、保存のときに確かめる */
  const mark = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return s ? s.length + '.' + (h >>> 0).toString(36) : ''; };

  // ===== 登録番号と法定費用（Code.gs の class_ から legal_ までと同じ。税額の表 tx は管理表から） =====
  const cls = no => { const m = S(no).normalize('NFKC').replace(/[\s\-‐ー・.]/g, '').match(/(\d[0-9A-Z]{1,2})[ぁ-んA-Z]\d{1,4}$/); return m ? m[1] : ''; };
  const kei = no => /^[4-7][89]./.test(cls(no)), cargo = no => /^[146]/.test(cls(no)) && !kei(no), hybrid = ty => /^[0-9A-Z][ACL][0-9A-Z]-/.test(S(ty).normalize('NFKC').toUpperCase());
  /** 登録番号を 地域・分類・かな・番号 に分ける。ナンバーの絵に使う */
  const plate = no => { const m = S(no).normalize('NFKC').replace(/[\s\-‐ー・.]/g, '').match(/^(\D{1,4}?)(\d[0-9A-Z]{1,2})([ぁ-んA-Z])(\d{1,4})$/); return m ? {a: m[1], k: m[2], h: m[3], n: m[4]} : null; };
  const pnum = n => { n = S(n); return n.length === 4 ? n.slice(0, 2) + '-' + n.slice(2) : '・・・・'.slice(n.length) + n; };
  function first(x) {
    const t = S(x).normalize('NFKC').replace(/\s/g, '').toUpperCase(), E = {R: 2018, H: 1988, S: 1925, '令和': 2018, '平成': 1988, '昭和': 1925}; let m = t.match(/^(令和|平成|昭和|[RHS])\.?(\d{1,2}|元)(?:[年.\/-](\d{1,2}))?/); if (m) return {y: E[m[1]] + (m[2] === '元' ? 1 : +m[2]), m: +m[3] || 0};
    m = t.match(/^((?:19|20)\d\d)(?:[年.\/-](\d{1,2}))?/); return m ? {y: +m[1], m: +m[2] || 0} : null;
  }
  const EKU = ['エコカー以外', 'エコカー', '免税'];
  const INSP = [['車検代行料', 'tx', '車検代行'], ['テスター代', 'tx', 'テスター'], ['印紙代', 'nt', '印紙'], ['重量税', 'nt', '重量税'], ['自賠責', 'nt', '自賠責']];
  function legal(v, sk, tx, today, addM) {
    const o = {'印紙': '', '重量税': '', '自賠責': '', need: ''}, k = cls(v.no), ke = kei(v.no), ca = cargo(v.no), car = /^[357]/.test(k) && !ke, d = v.d || today; if (!k) { o.need = '登録番号（水戸500あ1234 の形）'; return o; }
    if (!ke && !ca && !car) { o.need = 'この車種は手入力'; return o; } if (d > tx.end) { o.need = '税額の表が古いため手入力'; return o; }
    o['印紙'] = /^[13]/.test(k) && !ke ? 2600 : 2500; const late = !!sk && sk < d, yr = ca ? 1 : 2; o['自賠責'] = ke ? tx.ji.kei[late ? 25 : 24] : car ? tx.ji.car[late ? 25 : 24] : /^[46]/.test(k) && !late ? tx.ji.small[12] : '';
    const f = first(v.fr), at = sk && sk > d && sk <= addM(d, 3) ? sk : d, now = +at.slice(0, 4) * 12 + +at.slice(5, 7), w = num(S(v.wt).normalize('NFKC').replace(/kg/i, '')), hy = hybrid(v.ty), eco = v.eco || (hy ? EKU[1] : ''), miss = [];
    if (eco === EKU[2]) { o['重量税'] = 0; return o; } if (!ke && !(w > 0)) miss.push(ca ? '車両総重量' : '車両重量'); if (eco !== EKU[1] && (!f || (!ke && !f.m && [12, 13, 17, 18].indexOf(+at.slice(0, 4) - f.y) >= 0))) miss.push('初度登録'); if (miss.length) { o.need = miss.join('・'); return o; }
    const old = n => ke ? now >= (f.y + n) * 12 + 11 : now >= f.y * 12 + (f.m || 6) + n * 12 - 2, c = eco === EKU[1] ? 0 : old(18) ? 3 : old(13) ? 2 : 1;
    if (!ke && w > (ca ? 8000 : 5000)) { o.need = '重量を確認'; return o; }
    o['重量税'] = ke ? tx.kei[c] * 2 : car ? tx.car[c] * Math.ceil(w / 500) * 2 : (w <= 2500 ? tx.kei : tx.car)[c] * (c === 0 && w > 2000 && w <= 2500 ? 3 : Math.ceil(w / 1000)); return o;
  }

  // ===== 紙（単位は mm） =====
  const F = '"BIZ UDPGothic","Yu Gothic","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",IPAPGothic,sans-serif';
  const INK = '#1a1a1a', SUB = '#5d5a52', NAVY = '#0d2b52', GOLD = '#b8891f', SOFT = '#f6f1e3', LINE = '#c9c3b4', ZEB = '#faf8f2', L = 12, R = 198, W = R - L;
  function Paper(dpi) {
    const K = dpi / 25.4, pages = []; let x;
    const font = (mm, b) => { x.font = (b ? '700 ' : '400 ') + (mm * K).toFixed(2) + 'px ' + F; }, wide = s => x.measureText(s).width / K;
    const P = {
      pages, box: (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a * K, b * K, w * K, h * K); },
      rule: (a, b, w, c = LINE, t = .2) => P.box(a, b - t / 2, w, t, c), col: (a, b, h, c = LINE, t = .2) => P.box(a - t / 2, b, t, h, c),
      frame: (a, b, w, h, c = NAVY, t = .4, dash) => { x.save(); x.strokeStyle = c; x.lineWidth = t * K; if (dash) x.setLineDash([1.2 * K, 1 * K]); x.strokeRect(a * K, b * K, w * K, h * K); x.restore(); },
      img: (i, a, b, w, h) => x.drawImage(i, a * K, b * K, w * K, h * K),
      page: (w = 210, h = 297) => { const c = document.createElement('canvas'); c.width = Math.round(w * K); c.height = Math.round(h * K); x = c.getContext('2d'); x.textRendering = 'geometricPrecision'; P.box(0, 0, w, h, '#fff'); pages.push({c, w, h}); },
      on: i => { x = pages[i].c.getContext('2d'); },
      wide: (s, mm, b) => { font(mm, b); return wide(S(s)); },
      text: (s, a, b, mm, o = {}) => { s = S(s); if (!s) return; font(mm, o.b); x.fillStyle = o.c || INK; x.textAlign = o.al || 'left'; x.textBaseline = 'alphabetic';
        if (o.w) { let k = mm; while (wide(s) > o.w && k > mm * .62) font(k -= .1, o.b); while (s.length > 1 && wide(s) > o.w) s = s.slice(0, -2) + '…'; }
        x.fillText(s, a * K, b * K); },
      wrap: (s, w, mm, b) => { font(mm, b); const out = []; S(s).split('\n').forEach(p => { let t = ''; for (const ch of p) { if (t && wide(t + ch) > w) { out.push(t); t = ''; } t += ch; } out.push(t); }); return out; }
    };
    return P;
  }
  const who = v => S(v.h).replace(/\s*(様|御中|殿)$/, ''), kg = v => blank(v.wt) ? '' : S(v.wt).replace(/kg/i, '').trim() + ' kg', km = v => num(v.km) ? yen(num(v.km)) + ' Km' : '';
  const noQ = l => l.u && num(l.p) && blank(l.q), part = l => noQ(l) || !num(l.p) ? 0 : Math.round((blank(l.q) ? 1 : num(l.q)) * num(l.p)), used = l => !blank(l.n) || !blank(l.w) || num(l.p) || num(l.l);
  const top = (P, title, meta) => { P.box(0, 0, 210, 3, NAVY); P.box(0, 3, 210, .8, GOLD); P.text(title, L, 19, 8.5, {b: 1, c: NAVY}); meta.filter(m => m[1]).forEach((m, i) => { P.text(m[0], 138, 10.6 + i * 5, 3.3, {c: SUB}); P.text(m[1], R, 10.6 + i * 5, 3.6, {al: 'right', w: 44}); }); P.rule(L, 24, W, NAVY, .6); };
  /** 見出しと中身の表。cells: [[見出し, 中身, 見出し, 中身], …]。中身がひとつも無い段は出さない */
  const grid = (P, y, w, cells) => { const h = 5.8, half = w / 2, lb = 21;
    cells.filter(c => c[1] || c[3]).forEach(c => { (c.length > 2 ? [[c[0], c[1], L, half], [c[2], c[3], L + half, half]] : [[c[0], c[1], L, w]]).forEach(b => { P.box(b[2], y, lb, h, SOFT); P.text(b[0], b[2] + 1.5, y + 4, 2.9, {c: SUB, w: lb - 2}); P.text(b[1], b[2] + lb + 1.8, y + 4.1, 3.4, {w: b[3] - lb - 3}); }); P.rule(L, y + h, w); y += h; });
    return y; };
  const company = (P, co, x0, y, stamp, by) => { // by: 担当者（見積書だけ）
    const t = ['〒' + co.zip + '  ' + co.addr, 'TEL ' + co.tel + (co.fax ? '　FAX ' + co.fax : ''), co.mail, co.reg ? '登録番号  ' + co.reg : ''].filter(Boolean), w = R - x0;
    if (stamp && co.sealImg) P.img(co.sealImg, R - 21, y - 5, 21, 21); // 社印は文字の下に敷く（文字が読めるように）
    P.text(co.name, x0, y, 5, {b: 1, w: w}); y += 5.8; t.forEach(s => { P.text(s, x0, y, 3.1, {w: w}); y += 4.5; }); if (by) { P.text('担当　' + by, x0, y + .5, 3.7, {b: 1, w: w}); y += 5; } return y; };
  const foot = P => P.pages.forEach((p, i) => { if (P.pages.length < 2) return; P.on(i); P.text((i + 1) + ' / ' + P.pages.length, 105, 293, 3, {al: 'center', c: '#777'}); });

  /** 見積書・請求書。by: 担当者。見積書の会社名の下に出す */
  function slip(est, v, co, id, dpi, by) {
    if (v.cars) return window.LHInvoice.render(v, co, id, false).map(c => ({c, w: 210, h: 297})); // まとめ請求書は、アプリと同じ形
    const P = Paper(dpi), r = calc(v), name = est ? '見積書' : '請求書';
    P.page(); top(P, est ? '見　積　書' : '請　求　書', [['伝票No.', id], [est ? '見積日' : '請求日', jd(v.d)], [est ? '有効期限' : '支払期限', jd(v.due)]]);
    // 左: 宛名と車
    let y = 34; P.text(who(v) && who(v) + '  ' + (v.k || '様'), L, y, 5.6, {b: 1, w: 94}); P.rule(L, y + 2.2, 94, INK, .35); y += 7.2;
    if (v.z) { P.text('〒' + v.z, L, y, 3.3); y += 4.6; } if (v.a) P.wrap(v.a, 92, 3.3).slice(0, 2).forEach(t => { P.text(t, L, y, 3.3); y += 4.6; }); if (v.tel) { P.text('TEL ' + v.tel, L, y, 3.3); y += 4.6; }
    y = grid(P, y, 94, [['車名', v.car], ['登録番号', v.no, '初度登録', v.fr], ['車台番号', v.vin, '型式', v.ty], ['型式指定番号', v.ts, '類別区分番号', v.rb], [cargo(v.no) ? '総重量' : '車両重量', kg(v), '走行距離', km(v)], ...(est ? [] : [['入庫日', jd(v.in), '納車日', jd(v.out)]]), ['車検満了日', jd(v.sk)]]);
    // 右: 自社と金額
    let ry = company(P, co, 116, 34, !est, est && by) + 1.5; ry = Math.max(ry, 58);
    P.box(116, ry, 82, 22, SOFT); P.frame(116, ry, 82, 22); P.text(est ? 'お見積金額（税込）' : 'ご請求金額（税込）', 119, ry + 6.2, 3.6, {b: 1}); P.text('¥ ' + yen(r.pay) + ' -', R - 4, ry + 17.5, 10, {b: 1, al: 'right', w: 74}); ry += 22;
    y = Math.max(y, ry) + 4;
    // 明細
    const X = [12, 24, 91, 111, 122, 140, 159, 169.5, 198], hd = ['コード', '修理項目・部品名称・塗装項目', '修理方法', '数量', '部品単価', '部品価格', '工数', '工賃'], RH = 5.8, BOT = 287;
    const head = b => { P.box(L, b, W, 6.8, NAVY); hd.forEach((t, i) => P.text(t, i < 3 ? X[i] + 1.5 : X[i + 1] - 1.5, b + 4.7, 3, {c: '#fff', b: 1, al: i < 3 ? 'left' : 'right', w: X[i + 1] - X[i] - 2})); return b + 6.8; };
    const rows = []; const nw = X[2] - X[1] - 3; (v.lines || []).filter(used).forEach(l => (P.wide(l.n, 3.4) <= nw * 1.3 ? [l.n] : P.wrap(l.n, nw, 3.4)).forEach((t, i) => rows.push({t, l: i ? null : l}))); // 少し長いだけなら、小さい字で1行に入れる
    const fees = [['tx', '課税'], ['ti', '税込'], ['nt', '非課税']].flatMap(a => (v[a[0]] || []).filter(f => !blank(f.n) || num(f.v)).map(f => [f.n, a[1], num(f.v)]));
    const kv = [['部品計', r.pt], ['工賃計', r.lb]]; if (r.tx) kv.push(['課税諸費用', r.tx]); if (r.disc) kv.push(['値引き（税抜）', -r.disc]);
    if (r.ti) kv.push(['税込の費用', r.ti], ['10%対象（税込）', r.inc], ['うち消費税（10%）', r.tax]); else kv.push(['10%対象（税抜）', r.base], ['消費税（10%）', r.tax]); if (r.nt) kv.push(['非課税諸費用', r.nt]);
    const note = blank(v.note) ? [] : P.wrap(v.note, 86, 3.2).slice(0, 8), FN = Math.max(fees.length, 3), LH = 6.4 + FN * 5.4 + 3 + Math.max(15, 7.5 + note.length * 4.5), RT = kv.length * 5.6 + 11 + (r.dep ? 12.5 : 0), BANK = est ? 0 : 14, FOOT = Math.max(LH, RT) + 4 + BANK;
    let n = 0, y0;
    const row = o => { if (n % 2) P.box(L, y, W, RH, ZEB); P.text(o.t, X[1] + 1.5, y + 4.1, 3.4, {w: X[2] - X[1] - 2}); const l = o.l, rt = (s, i) => P.text(s, X[i + 1] - 1.5, y + 4.1, 3.4, {al: 'right', w: X[i + 1] - X[i] - 1.6});
      if (l) { P.text(l.k, X[0] + 1.5, y + 4.1, 3, {w: 9.5}); P.text(l.w, X[2] + 1.5, y + 4.1, 3.4, {w: 18}); if (num(l.p)) { rt(noQ(l) ? '' : blank(l.q) ? '1' : S(l.q), 3); rt(yen(num(l.p)), 4); rt(noQ(l) ? '' : yen(part(l)), 5); } if (num(l.h)) rt(S(l.h), 6); if (num(l.l)) rt(yen(num(l.l)), 7); }
      P.rule(L, y + RH, W); y += RH; n++; };
    const close = () => { X.slice(1, -1).forEach(a => P.col(a, y0, y - y0)); P.frame(L, y0 - 6.8, W, y - y0 + 6.8, NAVY, .3); };
    const next = () => { close(); P.text('次のページへ', R, y + 5, 3, {al: 'right', c: SUB}); P.page(); P.text(name + '  伝票No. ' + S(id) + '　' + who(v) + ' ' + (v.k || '様'), L, 14, 3.6, {b: 1}); y = y0 = head(18); n = 0; };
    y = y0 = head(y);
    rows.forEach(o => { if (y + RH > BOT - 8) next(); row(o); }); if (y > BOT - FOOT) next(); while (y + RH <= BOT - FOOT) row({t: ''}); close();
    // 下: 諸費用・備考と、合計
    y += 4; const t0 = y; P.box(L, y, 94, 6.4, NAVY); P.text('諸費用', L + 1.5, y + 4.4, 3, {c: '#fff', b: 1}); P.text('種類', 70, y + 4.4, 3, {c: '#fff', b: 1}); P.text('金額', 104.5, y + 4.4, 3, {c: '#fff', b: 1, al: 'right'}); y += 6.4;
    for (let i = 0; i < FN; i++) { const f = fees[i]; if (f) { P.text(f[0], L + 1.5, y + 3.9, 3.3, {w: 54}); P.text(f[1], 70, y + 3.9, 3.1); P.text(f[2] ? yen(f[2]) : '', 104.5, y + 3.9, 3.3, {al: 'right'}); } P.rule(L, y + 5.4, 94); y += 5.4; }
    P.col(68.5, t0 + 6.4, y - t0 - 6.4); P.col(83, t0 + 6.4, y - t0 - 6.4); P.frame(L, t0, 94, y - t0, NAVY, .3); y += 3;
    P.frame(L, y, 94, t0 + Math.max(LH, RT) - y, NAVY, .4); P.text('備考', L + 2, y + 4.4, 3, {b: 1, c: NAVY}); note.forEach((t, i) => P.text(t, L + 4, y + 9 + i * 4.5, 3.2));
    y = t0; kv.forEach(a => { P.text(a[0], 118, y + 4, 3.3); P.text((a[1] < 0 ? '-' : '') + yen(Math.abs(a[1])), R - 2, y + 4, 3.5, {al: 'right'}); P.rule(116, y + 5.6, 82); y += 5.6; });
    const big = (a, b) => { P.box(116, y, 82, 11, SOFT); P.frame(116, y, 82, 11); P.text(a, 119, y + 7.2, 3.8, {b: 1}); P.text('¥' + yen(b), R - 3, y + 7.9, 6.2, {b: 1, al: 'right', w: 50}); y += 11; };
    if (r.dep) { [['合計（税込）', yen(r.total)], ['預り金', '-' + yen(r.dep)]].forEach(a => { P.text(a[0], 118, y + 4, 3.3); P.text(a[1], R - 2, y + 4, 3.5, {al: 'right'}); P.rule(116, y + 5.6, 82); y += 5.6; }); y += 1.2; big(est ? 'お見積金額' : 'ご請求金額', r.pay); } else big('合計（税込）', r.total);
    if (!est) { y = BOT - 11; P.box(L, y, W, 11, SOFT); P.box(L, y, 1.4, 11, GOLD); P.text('お振込先', L + 5, y + 4.6, 3.3, {b: 1}); P.text(co.bank, L + 27, y + 4.6, 3.6, {w: 155}); P.text('口座名義', L + 5, y + 9.2, 3.3, {b: 1}); P.text(co.holder, L + 27, y + 9.2, 3.6, {w: 155}); }
    foot(P); return P.pages;
  }

  /** 作業指示書: 金額は出さない。j は案件（担当・予定・区分・メモ） */
  function work(v, co, id, j, dpi) {
    const P = Paper(dpi); j = j || {}; const mdt = (d, t) => d ? jd(d) + (t ? ' ' + t : '') : '';
    P.page(); top(P, '作　業　指　示　書', [['伝票No.', id], ['入庫日', jd(v.in || (j.dt || [])[2] || j.ie)], ['完成予定', mdt(j.ce, j.ct)]]);
    let y = 34; P.text(who(v) && who(v) + '  ' + (v.k || '様'), L, y, 5.6, {b: 1, w: 94}); P.rule(L, y + 2.2, 94, INK, .35); y += 5;
    y = grid(P, y, 94, [['車名', v.car], ['登録番号', v.no, '初度登録', v.fr], ['車台番号', v.vin, '型式', v.ty], ['型式指定番号', v.ts, '類別区分番号', v.rb], ['走行距離', km(v), '車検満了日', jd(v.sk)]]);
    const bx = (a, b, x0, w, mm) => { P.frame(x0, 28, w, 15, NAVY, .35); P.text(a, x0 + 2, 32.2, 2.9, {c: SUB}); P.text(b, x0 + w / 2, 40, mm, {b: 1, al: 'center', w: w - 4}); };
    bx('担当', j.t, 116, 34, 5.6); bx('区分', (j.g || []).join('・'), 152, 46, 4.6);
    P.frame(116, 46, 82, Math.max(y - 46, 26), NAVY, .35); P.text('指示・メモ', 118, 50.4, 2.9, {c: SUB}); P.wrap(j.x || '', 77, 3.6).slice(0, 5).forEach((t, i) => P.text(t, 118.5, 55.4 + i * 4.9, 3.6)); y = Math.max(y, 72) + 5;
    const X = [12, 20, 32, 112, 134, 147, 159, 172, 198], hd = ['No.', 'コード', '作業項目・部品名称', '方法', '数量', '工数', '完了', '作業者・備考'], RH = 8, BOT = 246;
    const head = b => { P.box(L, b, W, 6.8, NAVY); hd.forEach((t, i) => P.text(t, i === 4 || i === 5 ? X[i + 1] - 1.5 : i === 6 ? (X[6] + X[7]) / 2 : X[i] + 1.5, b + 4.7, 3, {c: '#fff', b: 1, al: i === 4 || i === 5 ? 'right' : i === 6 ? 'center' : 'left'})); return b + 6.8; };
    let n = 0, y0 = y = head(y); const ls = (v.lines || []).filter(used);
    const row = l => { if (l) { P.text(n + 1, X[1] - 1.5, y + 5.3, 3.1, {al: 'right', c: SUB}); P.text(l.k, X[1] + 1.5, y + 5.3, 3, {w: 9.5}); P.text(l.n, X[2] + 1.5, y + 5.4, 3.8, {w: 77}); P.text(l.w, X[3] + 1.5, y + 5.4, 3.6, {w: 19}); if (num(l.p) || !blank(l.q)) P.text(blank(l.q) ? (noQ(l) ? '' : '1') : l.q, X[5] - 1.5, y + 5.4, 3.6, {al: 'right'}); if (num(l.h)) P.text(l.h, X[6] - 1.5, y + 5.4, 3.6, {al: 'right'}); P.frame((X[6] + X[7]) / 2 - 2, y + 2, 4, 4, INK, .3); } P.rule(L, y + RH, W); y += RH; n++; };
    const close = () => { X.slice(1, -1).forEach(a => P.col(a, y0, y - y0)); P.frame(L, y0 - 6.8, W, y - y0 + 6.8, NAVY, .3); };
    ls.forEach(l => { if (y + RH > (P.pages.length > 1 || ls.length * RH + y0 > BOT ? 284 : BOT)) { close(); P.page(); P.text('作業指示書  伝票No. ' + S(id) + '　' + S(v.car), L, 14, 3.6, {b: 1}); y = y0 = head(18); } row(l); });
    if (y > BOT) { close(); P.page(); P.text('作業指示書  伝票No. ' + S(id) + '　' + S(v.car), L, 14, 3.6, {b: 1}); y = y0 = head(18); } while (y + RH <= BOT) row(null); close();
    y += 4; const h = 287 - y; P.frame(L, y, 118, h, NAVY, .35); P.text('追加作業・気づいたこと', L + 2, y + 4.6, 2.9, {c: SUB}); ['作業', '検査', '完了日時'].forEach((t, i) => { const x0 = 133 + i * 21.8; P.frame(x0, y, 21.4, h, NAVY, .35); P.text(t, x0 + 10.7, y + 4.6, 2.9, {c: SUB, al: 'center'}); });
    foot(P); return P.pages;
  }

  /** 領収書（A5横）。o: {h, k, d, y, kind, for, no, base, tax, nt}。現金と振込で、税抜5万円以上なら収入印紙の欄を出す */
  function receipt(o, co, dpi) {
    const P = Paper(dpi), r = 198, card = o.kind === 'カード'; P.page(210, 148.5); P.box(0, 0, 210, 3, NAVY); P.box(0, 3, 210, .8, GOLD);
    P.text('領　収　書', 105, 20, 8.5, {b: 1, al: 'center', c: NAVY}); P.text('No.  ' + S(o.no), r, 13, 3.3, {al: 'right'}); P.text(jd(o.d), r, 19, 3.6, {al: 'right'});
    P.text(who(o) + '  ' + (o.k || '様'), L, 36, 6.4, {b: 1, w: 110}); P.rule(L, 38.4, 112, INK, .35);
    P.box(L, 45, W, 18, SOFT); P.frame(L, 45, W, 18); P.text('金額', L + 5, 56, 4, {b: 1}); P.text('¥ ' + yen(o.y) + ' -', 105, 58.2, 11, {b: 1, al: 'center', w: 130});
    P.text('但し　' + S(o.for) + (card ? '（クレジットカード利用）' : ''), L + 5, 71.5, 4, {w: 176}); P.text('上記の金額を正に領収いたしました。', L + 5, 78, 3.5); P.rule(L, 82, W, NAVY, .4);
    const need = !card && o.kind !== '相殺・その他' && o.kind !== '手数料・調整' && o.base + o.nt >= 50000;
    if (need) { P.frame(L + 2, 90, 26, 32, SUB, .3, true); P.text('収入印紙', L + 15, 107.5, 3.4, {al: 'center', c: SUB}); }
    let y = 88; [['お支払方法', o.kind], ['10%対象（税抜）', yen(o.base)], ['消費税（10%）', yen(o.tax)], ...(o.nt ? [['非課税（法定費用など）', yen(o.nt)]] : [])].forEach(a => { P.text(a[0], 46, y + 4.2, 3.2, {c: SUB}); P.text(a[1], 104, y + 4.2, 3.5, {al: 'right'}); P.rule(45, y + 6.2, 60); y += 6.2; });
    company(P, co, 116, 94, true); return P.pages;
  }

  // ===== PDF と印刷 =====
  /** 紙の絵 → PDF（Uint8Array） */
  function pdf(pages) {
    const en = new TextEncoder(), parts = [], offs = []; let len = 0; const put = x => { const u = typeof x === 'string' ? en.encode(x) : x; parts.push(u); len += u.length; }, obj = (n, f) => { offs[n] = len; put(n + ' 0 obj\n'); f(); put('\nendobj\n'); }, pt = mm => (mm * 72 / 25.4).toFixed(2);
    put('%PDF-1.4\n'); obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => put('<</Type/Pages/Count ' + pages.length + '/Kids[' + pages.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + ']>>'));
    pages.forEach((p, i) => { const b = Uint8Array.from(atob(p.c.toDataURL('image/jpeg', .9).split(',')[1]), c => c.charCodeAt(0)), n = 3 + i * 3, cs = 'q ' + pt(p.w) + ' 0 0 ' + pt(p.h) + ' 0 0 cm /I Do Q';
      obj(n, () => put('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + pt(p.w) + ' ' + pt(p.h) + ']/Resources<</XObject<</I ' + (n + 2) + ' 0 R>>>>/Contents ' + (n + 1) + ' 0 R>>'));
      obj(n + 1, () => put('<</Length ' + cs.length + '>>stream\n' + cs + '\nendstream'));
      obj(n + 2, () => { put('<</Type/XObject/Subtype/Image/Width ' + p.c.width + '/Height ' + p.c.height + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + b.length + '>>stream\n'); put(b); put('\nendstream'); }); });
    const no = 3 + pages.length * 3, at = len; let t = 'xref\n0 ' + no + '\n0000000000 65535 f \n'; for (let i = 1; i < no; i++) t += String(offs[i]).padStart(10, '0') + ' 00000 n \n'; put(t + 'trailer\n<</Size ' + no + '/Root 1 0 R>>\nstartxref\n' + at + '\n%%EOF\n');
    const out = new Uint8Array(len); let o = 0; parts.forEach(u => { out.set(u, o); o += u.length; }); return out;
  }
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  /** 紙の絵をそのまま印刷する */
  async function print(pages) {
    const old = document.getElementById('kitprint'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'kitprint'; const s = document.createElement('style'), p0 = pages[0];
    s.textContent = '#kitprint{display:none}@media print{@page{size:' + p0.w + 'mm ' + p0.h + 'mm;margin:0}html,body{height:auto!important;overflow:visible!important;background:#fff!important}body>*:not(#kitprint){display:none!important}#kitprint{display:block}#kitprint img{display:block;width:' + p0.w + 'mm;height:' + (p0.h - .3) + 'mm;break-after:page}#kitprint img:last-child{break-after:auto}}';
    d.append(s); await Promise.all(pages.map(p => new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = p.c.toDataURL('image/png'); d.append(i); }))); document.body.append(d); window.print();
  }
  window.LHKit = {S, blank, nk, tail, jd, mark, cls, kei, cargo, hybrid, plate, pnum, first, legal, INSP, EKU, slip, work, receipt, pdf, b64, print, part, used, noQ, who};
})();
