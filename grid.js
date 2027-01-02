// 伝票画面の「管理表」: 「2026」などの年のシートと同じ表を、画面の中で見て、そのまま書く。
// 書いたものは deskGrid（Code.gs）へまとめて送る。向こうでは、管理表を手で直したときと同じ処理が動く
window.LHGrid = X => {
  const {M, $, esc, S, fold, md, sl, K} = X, D = () => X.D(), KEY = 'lhgrid';
  const SC = {'受付': '#9a9a9a', '入庫待ち': '#b49a6c', '入庫': '#c9a24a', '部品待': '#e0864a', '作業中': '#5fa8d3', '完成': '#7cc489', '納車待': '#5fc4b8', '納車': '#e6c877', '請求': '#d98bb0', '入金': '#a993d6'};
  const TC = ['#4da3ff', '#ff8f1f', '#3ddc6e', '#ff6fb5', '#b388ff', '#ffe03d', '#1fd6d6', '#c4ccd6', '#c98a5a'], tc = t => { const i = D().staff.indexOf(t); return i < 0 ? '' : TC[i % TC.length]; };
  // 列は管理表と同じ並び。w 幅（広い画面 / せまい画面。なければ残りを分ける）、t 種類: s 文字 d 日付 n 数字 h 時刻 b チェック t 担当 g 区分 p 進捗 i 見るだけ
  const COLS = [['u', '受付日時', 'd', 62, 52], ['c', '依頼者', 's', 166, 104], ['n', '車番', 's', 60, 48], ['m', '車名', 's', 124, 92], ['t', '担当', 't', 66, 54], ['fd', 'フォルダ作成', 'b', 42, 36], ['g', '作業区分', 'g', 96, 78], ['q', '依頼内容', 's'], ['w', '作業内容', 's'], ['pr', '進捗', 'p', 188, 148],
    ['ie', '入庫予定', 'd', 58, 52], ['wd', '作業日', 'd', 58, 52], ['wo', '順番', 'n', 40, 32], ['ce', '完成予定', 'd', 58, 52], ['ct', '完成時刻', 'h', 58, 46], ['oe', '納車予定', 'd', 58, 52], ['y', '請求金額', 'n', 96, 76], ['ck', '入金チェック', 'b', 42, 36], ['id', '管理番号', 'i', 62, 52], ['x', 'メモ', 's']].map(a => ({k: a[0], h: a[1], t: a[2], w: a[3], n: a[4]}));
  const STEP = i => ({k: 's' + i, h: D().steps[i], t: 'd', w: 58, n: 52}), LONG = {q: 1, w: 1, x: 1}, PLAN = {ie: 1, wd: 1, ce: 1, oe: 1}, OUT = 7, BILL = 8, PAY = 9, ALL = COLS.map(c => c.k).filter(k => k !== 'pr' && k !== 'id').concat(Array.from({length: 10}, (_, i) => 's' + i));
  const G = {q: '', t: '', g: '', f: 'all', y: '', steps: false, sort: null, ord: null, hold: {}, cur: null, anc: null, sig: '', top: 0, left: 0}; try { G.steps = !!JSON.parse(localStorage.getItem(KEY) || '{}').steps; } catch (e) {}
  let C = [], R = [], H = [], W = [], tmp = [], ed = null, P = null, ta = null, touch = false, drag = null;

  // ===== 値 =====
  const isT = id => /^t/.test(id), blankJob = () => ({id: 't' + X.rnd(), row: 1e9, u: '', c: '', n: '', m: '', t: '', g: [], q: '', w: '', x: '', y: null, ie: '', ce: '', ct: '', oe: '', wd: '', wo: '', fd: false, ck: false, k: '0000000000', dt: Array(10).fill('')});
  const jobOf = id => isT(id) ? tmp.find(j => j.id === id) : X.byJob(id), empty = j => ALL.every(k => { const v = get(j, k); return v === '' || v === false; }), named = j => !!(S(j.c).trim() || S(j.n).trim() || S(j.m).trim()), bare = j => !isT(j.id) && ALL.every(k => { const v = get(j, k); return v === '' || v === false || /^(u|fd|s\d)$/.test(k); }); // bare: 中身がなく、番号と進捗だけが残った行
  /** 書くときの形: 日付は 2026-12-28、区分は「車検,板金」、金額は数、チェックは true / false。工程は日付（日付でない文字が入っていれば 1） */
  const get = (j, k) => k[0] === 's' && k.length === 2 ? j.dt[k[1]] || (j.k[k[1]] === '1' ? '1' : '') : k === 'g' ? (j.g || []).join(',') : k === 'y' ? (j.y == null ? '' : j.y) : k === 'fd' || k === 'ck' ? j[k] === true : S(j[k]);
  function put(j, k, v) {
    if (k[0] === 's' && k.length === 2) { const a = j.k.split(''); a[k[1]] = v ? '1' : '0'; j.k = a.join(''); j.dt = j.dt.slice(); j.dt[k[1]] = v === '1' ? '' : v; } else if (k === 'g') j.g = v ? v.split(',') : []; else if (k === 'y') j.y = v === '' ? null : v; else j[k] = v;
  }
  const fill = (j, i, d) => { for (let n = 0; n < i; n++) if (j.k[n] !== '1') put(j, 's' + n, d); };
  /** 管理表で直したときと同じ: 請求金額→請求日、入金チェック→入金日、工程の日付→手前の空きを埋める */
  function rules(j, ks) {
    const T = D().today, has = k => ks.includes(k), st = ks.filter(k => /^s\d$/.test(k)).map(k => +k[1]).sort((a, b) => b - a);
    if (isT(j.id) && named(j)) { if (!j.u) put(j, 'u', T); if (j.k[0] !== '1') put(j, 's0', j.u); }
    if (has('y') && j.y !== null) { if (j.k[BILL] !== '1') put(j, 's' + BILL, T); fill(j, BILL, j.dt[BILL] || T); }
    if (has('ck')) { if (j.ck) { if (j.k[PAY] !== '1') put(j, 's' + PAY, T); fill(j, PAY, j.dt[PAY] || T); } else if (j.k[PAY] === '1') put(j, 's' + PAY, ''); }
    const top = st.find(i => j.k[i] === '1'); if (top !== undefined) fill(j, top, j.dt[top] || T); if (st.includes(PAY)) j.ck = j.k[PAY] === '1';
  }
  const pad = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), day = s => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); }, plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return ymd(d); };
  const real = (y, m, d) => { const x = new Date(y, m - 1, d); return m >= 1 && m <= 12 && x.getMonth() === m - 1 && x.getDate() === d ? ymd(x) : null; };
  const near = (m, d) => { const y = +D().today.slice(0, 4), a = [y - 1, y, y + 1].map(n => real(n, m, d)).filter(Boolean), t = +day(D().today); return a.sort((p, q) => Math.abs(day(p) - t) - Math.abs(day(q) - t))[0] || null; }; // 年を書かないときは、今日に近いほうの年
  /** 日付: 12/28、28（日だけ）、1228、2026/12/28、今日・明日、+3 */
  function toDate(s, k) {
    s = S(s).normalize('NFKC').replace(/\s/g, ''); if (!s) return ''; const T = D().today, w = {'今日': 0, 'きょう': 0, '明日': 1, 'あした': 1, 'あす': 1, '明後日': 2, 'あさって': 2, '昨日': -1, 'きのう': -1}[s]; let m; if (w !== undefined) return plus(T, w);
    if (m = s.match(/^\+(\d{1,3})$/)) return plus(T, +m[1]); if (m = s.match(/^(\d{4}|\d{2})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})日?$/)) return real(+(m[1].length === 2 ? '20' + m[1] : m[1]), +m[2], +m[3]); if (m = s.match(/^(20\d\d)(\d\d)(\d\d)$/)) return real(+m[1], +m[2], +m[3]);
    if (m = s.match(/^(\d{1,2})[\/\-.月](\d{1,2})日?(\(.\))?$/)) return near(+m[1], +m[2]); if (m = s.match(/^(\d{1,2})(\d{2})$/)) return near(+m[1], +m[2]);
    if (m = s.match(/^(\d{1,2})日?$/)) { const t = day(T), a = [0, PLAN[k] ? 1 : -1].map(n => { const x = new Date(t.getFullYear(), t.getMonth() + n, 1); return real(x.getFullYear(), x.getMonth() + 1, +m[1]); }); return a[0] && (PLAN[k] ? a[0] >= T : a[0] <= T) ? a[0] : a[1] || a[0]; } return null;
  }
  function toTime(s) { s = S(s).normalize('NFKC').replace(/\s/g, ''); if (!s) return ''; const pm = /^(午後|pm)/i.test(s), m = s.replace(/^(午前|午後|am|pm)/i, '').match(/^(\d{1,2})(?:[:時](\d{1,2})?分?|(\d{2}))?$/) || null; if (!m) return null; const h = +m[1] + (pm && +m[1] < 12 ? 12 : 0), n = +(m[2] || m[3] || 0); return h < 24 && n < 60 ? pad(h) + ':' + pad(n) : null; }
  /** 書かれた文字を、列の種類に合わせた値にする。だめなら null */
  function parse(c, s) {
    s = S(s).replace(/\r/g, ''); if (c.t === 'd') return toDate(s, c.k); if (c.t === 'h') return toTime(s); if (c.t === 'b') return /^(true|1|済|はい|[○◯✓✔☑レ])$/i.test(s.trim()) ? true : /^(false|0|いいえ|□|☐)?$/i.test(s.trim()) ? false : null;
    if (c.t === 'n') { const t = s.normalize('NFKC').replace(/[,¥\\円番\s]/g, ''); return t === '' ? '' : isFinite(Number(t)) ? (c.k === 'y' ? Math.round(Number(t)) : String(Math.round(Number(t)))) : null; }
    if (c.t === 'g') { const t = s.normalize('NFKC'), a = D().kinds.filter(x => t.includes(x) || (x === '一般整備' && /一般/.test(t))); return a.length || !t.trim() ? a.join(',') : null; }
    if (c.t === 't') { const t = s.trim(), a = t ? D().staff.filter(x => x.startsWith(t)) : []; return D().staff.includes(t) ? t : a.length === 1 ? a[0] : t; }
    if (c.k === 'n') return s.normalize('NFKC').trim(); return LONG[c.k] ? s.replace(/\s+$/, '') : s.replace(/\n/g, ' ').trim();
  }
  const BAD = {d: '日付を 12/28 のように入れてください', h: '時刻を 15:00 のように入れてください', n: '数字を入れてください', g: '車検・一般整備・板金から選んでください', b: ''};
  const text = (j, c) => { if (c.t === 'p') { const i = j.k.lastIndexOf('1'); return i < 0 ? '' : X.stage(j) + (j.dt[i] ? ' ' + sl(j.dt[i]) : ''); } const v = c.k === 'id' ? (isT(j.id) ? '' : j.id) : get(j, c.k); return c.t === 'd' ? (v === '1' ? '●' : sl(v)) : c.t === 'b' ? (v ? 'TRUE' : 'FALSE') : S(v); };

  // ===== 書く・戻す・送る =====
  let pend = {}, fly = null, tm = 0, held = false, bad = 0, undo = [], redo = [], stuck = {}, gone = {}, going = false; // undo・redo: 1つは {h: 欄の前の値, mk: このとき足した行, gone: 消した行, kill: 戻した行}。stuck: 断られた新しい行。次に直すまで送らない。gone: 消している途中の行
  const snap = j => { const o = {}; ALL.forEach(k => o[k] = get(j, k)); return o; };
  /** list: [{id, k, v}]。画面はすぐ変えて、あとからまとめて送る。back: 「1つ前に戻す」に覚えずに、ここへ入れる */
  function set(list, back) {
    const B = {}, by = {}; list = list.filter(o => { const j = jobOf(o.id); if (!j || o.v === null || o.v === undefined || get(j, o.k) === o.v) return false; if (!B[o.id]) { B[o.id] = snap(j); by[o.id] = []; } put(j, o.k, o.v); by[o.id].push(o.k); return true; }); if (!list.length) return 0;
    const h = [], mk = Object.keys(B).filter(id => isT(id) && ALL.every(k => B[id][k] === '' || B[id][k] === false)).map(id => ({id})); Object.keys(B).forEach(id => { const j = jobOf(id); rules(j, by[id]); const a = snap(j); ALL.forEach(k => { if (a[k] !== B[id][k]) h.push({id, k, v: B[id][k], n: a[k]}); }); G.hold[id] = 1; });
    list.forEach(o => { (pend[o.id] = pend[o.id] || {})[o.k] = o.v; delete stuck[o.id]; }); if (back) back.push({h, mk}); else log({h, mk}); kick(120); if ($('gx')) draw(); return list.length;
  }
  const log = e => { undo.push(e); if (undo.length > 100) undo.shift(); redo = []; X.ub(); }, lists = e => [e.h, e.mk, e.gone, e.kill].filter(Boolean);
  const ren = (a, b) => { const sw = o => { if (o && o.id === a) o.id = b; }; [undo, redo].forEach(s => s.forEach(e => lists(e).forEach(l => l.forEach(sw)))); [G.cur, G.anc, ed].forEach(sw); };
  /** 1つ分を元に戻す。返すもの: やり直すための1つ、null（だめだった。まだ残す）、undefined（戻すものがもう無い） */
  async function turn(e) {
    const D0 = D(), had = (e.gone || []).slice(), ids = l => (l || []).map(o => o.id); if (had.length) X.toast('戻しています…');
    for (const o of had) { const id = o.id, r = await X.put('deskBack', [id]); if (!r) { if (e.ng) { [undo, redo].forEach(s => s.forEach(x => lists(x).forEach(l => l.splice(0, l.length, ...l.filter(q => q.id !== id))))); return undefined; } e.ng = 1; return null; } if (r.back !== id) { ren(id, r.back); o.id = r.back; X.toast(id + ' は使われていたので、' + r.back + ' で戻しました'); X.load(); } else X.toast(id + ' を戻しました'); G.hold[r.back] = 1; }
    const l = (e.h || []).filter(o => o.v !== '1' && jobOf(o.id)).map(o => ({id: o.id, k: o.k, v: o.v})), after = o => { const s = snap(jobOf(o.id)); l.forEach(x => { if (x.id === o.id) s[x.k] = x.v; }); return ALL.every(k => s[k] === '' || s[k] === false || /^(u|fd|s\d)$/.test(k)); };
    const kill = [...new Set(ids(e.kill).concat(ids(e.mk).filter(id => !isT(id) && jobOf(id) && !D0.docs[id] && after({id}))))].filter(id => jobOf(id)), at = l.find(o => !kill.includes(o.id)) || (had[0] && {id: had[0].id, k: 'c'}), inv = []; if (kill.length) wipe(kill); // 足した行は、番号だけ残さずに消す
    if (e.h && e.h.length) set(l.filter(o => !kill.includes(o.id)), inv); if (!kill.length && !had.length && !inv.length) return undefined;
    if (at && jobOf(at.id) && $('gx')) { if (!isT(at.id)) { G.hold[at.id] = 1; if (G.y !== yr(jobOf(at.id))) G.y = ''; } G.cur = G.anc = {id: at.id, k: C.some(c => c.k === at.k) ? at.k : /^s\d/.test(at.k) ? 'pr' : 'c'}; draw(); paint(true); } else if ($('gx')) draw();
    return {h: inv[0] ? inv[0].h : [], mk: inv[0] ? inv[0].mk : [], gone: kill.map(id => ({id})), kill: had.map(o => ({id: o.id}))};
  }
  async function step(a, b) {
    if (going) return; if (ed) { const o = ed, j = jobOf(o.id), c = C.find(x => x.k === o.k) || STEP(+o.k[1]), same = j && ta.value === text(j, c); end(); paint(); if (!same) return X.ub(); } shut(); going = true; // 書いている途中なら、その字をやめるだけ
    try { while (a.length) { const e = a[a.length - 1]; for (let i = 0; i < 200 && fly && (e.mk || []).some(o => isT(o.id) && fly[o.id]); i++) await new Promise(r => setTimeout(r, 100)); const r = await turn(e); if (r === null) return; const i = a.indexOf(e); if (i >= 0) a.splice(i, 1); if (r) return void b.push(r); } } finally { going = false; X.ub(); }
  }
  const hist = {n: () => undo.length || (ed ? 1 : 0), r: () => redo.length, back: () => step(undo, redo), fwd: () => step(redo, undo), typing: () => !!ed};
  const ready = id => !isT(id) || (jobOf(id) && named(jobOf(id))), left = () => Object.keys(pend).filter(id => ready(id) && !stuck[id]);
  function kick(ms) { clearTimeout(tm); tm = setTimeout(flush, ms); if (!held && X.live() && left().length) { held = true; X.hold(1); } }
  const free = () => { if (held && !fly && !left().length) { held = false; X.hold(-1); } };
  async function flush() {
    if (fly) return; if (!X.live()) return void (tm = setTimeout(flush, 400)); const ids = left(), list = []; if (!ids.length) return free(); fly = {};
    ids.forEach(id => { if (list.length > 400) return; fly[id] = pend[id]; delete pend[id]; Object.keys(fly[id]).forEach(k => list.push({id, k, v: fly[id][k]})); }); let r;
    try { r = await X.api('deskGrid', [list]); } catch (e) {
      const f = fly; fly = null; if (/通信|混み合|タイムアウト|時間がかか|timed? ?out|lock/i.test(e.message)) { Object.keys(f).forEach(id => pend[id] = {...f[id], ...pend[id]}); if (!bad) X.toast('つながりません。つながったら自動で保存します', true); bad++; X.off(true); return kick(Math.min(30000, 1500 * 2 ** bad)); }
      Object.keys(f).filter(isT).forEach(id => { pend[id] = {...f[id], ...pend[id]}; stuck[id] = 1; }); clearTimeout(tm); if (held) { held = false; X.hold(-1); } if (/未申請|未承認|合言葉/.test(e.message)) return X.login(e.message); X.toast('保存できませんでした: ' + e.message, true); return X.load(); // 書けなかったものは、読み直して元に戻す
    }
    const f = fly; fly = null; if (bad) { bad = 0; X.off(false); }
    Object.keys(r.map || {}).forEach(t => { const id = r.map[t]; tmp = tmp.filter(j => j.id !== t); if (pend[t]) { pend[id] = pend[t]; delete pend[t]; } ren(t, id); G.hold[id] = 1; f[id] = f[t]; });
    X.apply(r); again(); (r.jobs || []).forEach(j => { if (f[j.id] && f[j.id].fd === true && !j.fd) X.toast('フォルダを作れませんでした', true); }); if ((r.miss || []).filter(id => !isT(id)).length) { X.toast(r.miss.join('、') + ' が見つかりません', true); setTimeout(X.load, 50); }
    if (left().length) kick(0); else free(); if ($('gx')) draw();
  }
  /** 読み直したあと: まだ送っていない分を、もう一度のせる */
  function again() { [fly, pend].forEach(q => q && Object.keys(q).forEach(id => { const j = jobOf(id); if (!j || isT(id)) return; Object.keys(q[id]).forEach(k => put(j, k, q[id][k])); rules(j, Object.keys(q[id])); })); }

  // ===== 表 =====
  const over = j => j.ck && !(j.dt[PAY] && j.dt[PAY] >= D().today), FL = [['all', 'すべて'], ['on', '入庫中'], ['wait', '入庫待ち'], ['bill', '未請求'], ['due', '入金待ち'], ['paid', '入金済み']], pass = (j, f) => f === 'all' ? !over(j) : f === 'paid' ? j.ck || j.k[PAY] === '1' : X.IS[f](j), yr = j => '20' + j.id.slice(0, 2), inY = j => (!G.y || yr(j) === G.y) && !gone[j.id], now = () => !G.y || G.y === D().today.slice(0, 4); // 年は選ばなければ全部の年（1つの表）
  const SORT = (j, k) => k === 'pr' ? j.k.lastIndexOf('1') * 1e9 + (+(j.dt[j.k.lastIndexOf('1')] || '').replace(/-/g, '') || 0) : k === 'id' ? X.no5(j.id) : k === 't' ? (D().staff.indexOf(j.t) + 1 || 99) : k === 'n' ? +(K.tail(j.n) || 0) : k === 'y' || k === 'wo' ? Number(get(j, k) || 0) : k === 'ck' || k === 'fd' ? +!!j[k] : fold(get(j, k));
  function rows() {
    const w = S(G.q).normalize('NFKC').trim().split(/\s+/).map(fold).filter(Boolean), hit = j => !w.length || (s => w.every(x => s.includes(x)))(fold([j.id, j.c, j.n, j.m, j.t, (j.g || []).join(' '), j.q, j.w, j.x, X.stage(j), j.y].join(' ')));
    const a = D().jobs.filter(j => inY(j) && (G.hold[j.id] || (pass(j, w.length && G.f === 'all' ? 'any' : G.f) && (!G.t || (G.t === '−' ? !j.t : j.t === G.t)) && (!G.g || (j.g || []).includes(G.g)) && hit(j))));
    a.sort((p, q) => (p.u || '9') < (q.u || '9') ? -1 : (p.u || '9') > (q.u || '9') ? 1 : (X.no5(p.id) || 1e9) - (X.no5(q.id) || 1e9) || p.row - q.row);
    if (G.sort) { const {k, d} = G.sort; if (!G.ord) { G.ord = {}; a.slice().sort((p, q) => { const x = SORT(p, k), y = SORT(q, k), e = z => z === '' || z === 0 || z === 99; return e(x) !== e(y) ? (e(x) ? 1 : -1) : (x < y ? -1 : x > y ? 1 : 0) * d; }).forEach((j, i) => G.ord[j.id] = i); } a.sort((p, q) => (G.ord[p.id] ?? 1e6) - (G.ord[q.id] ?? 1e6)); }
    if (!now()) return a; if (!tmp.length || !empty(tmp[tmp.length - 1])) tmp.push(blankJob()); return a.concat(tmp);
  }
  X.IS.any = () => true;
  const box = on => `<i class="bx${on ? ' on' : ''}"></i>`;
  const my = d => d ? (d.slice(0, 4) === (G.y || D().today.slice(0, 4)) ? '' : d.slice(2, 4) + '/') + +d.slice(5, 7) + '/' + +d.slice(8, 10) : ''; // 今年（年を選んだときは、その年）の日付には年を書かない（年をまたいでも、列の幅に入る）
  function td(j, c, i) {
    const f = i < 5 ? ' fx x' + i : '', paid = j.ck; let s = '', h = '', cl = c.t; const v = c.t === 'p' || c.k === 'id' ? '' : get(j, c.k);
    if (c.t === 'd') { h = v === '1' ? '●' : esc(my(v)); if (h.length > 6) cl += ' yy'; } else if (c.t === 'b') h = box(v); else if (c.k === 'y') h = v === '' ? '' : Number(v).toLocaleString('ja-JP'); else if (c.t === 'g') h = (j.g || []).map(x => `<b class="kb k${D().kinds.indexOf(x)}">${esc(x)}</b>`).join('');
    else if (c.t === 't') { h = esc(v); const b = tc(v); if (b && !paid) s = `background-color:${b};color:#111`; } else if (c.k === 'id') h = !isT(j.id) ? esc(j.id) : empty(j) ? '' : named(j) && !stuck[j.id] ? '…' : '<s>未保存</s>';
    else if (c.t === 'p') { const n = j.k.lastIndexOf('1'); if (n >= 0) { const st = D().steps[n]; h = `<span class="pb" style="--n:${n + 1}"></span>${esc(X.stage(j))}<small${my(j.dt[n]).length > 6 ? ' class="yy"' : ''}>${esc(my(j.dt[n]))}</small>`; if (!paid) { s = `--c:${SC[st]};background-color:${SC[st]};color:#111`; cl += ' mt'; } } } else h = c.k === 'x' && bare(j) ? '<button type="button" class="rm" tabindex="-1">この行を消す</button>' : (c.k === 'q' && v && !isT(j.id) ? X.why.btn(j.id) : '') + esc(v), cl += c.k === 'q' && v && !isT(j.id) ? ' lg qq' : LONG[c.k] ? ' lg' : c.k === 'n' ? ' ct' : '';
    return `<td class="${cl}${f}"${s ? ` style="${s}"` : ''}${LONG[c.k] && v.length > 9 ? ` title="${esc(v)}"` : ''}>${h}</td>`;
  }
  const line = j => C.map((c, i) => td(j, c, i)).join(''), cls = j => (j.ck ? 'pd' : '') + (isT(j.id) ? ' nw' : '');
  function skeleton() {
    M.innerHTML = `<div class="gx" id="gx"><div class="gxt"><input class="fi" id="gxq" placeholder="さがす" autocomplete="off" spellcheck="false"><span class="chips" id="gxf"></span><select class="fi" id="gxy" aria-label="年"></select><select class="fi" id="gxs" aria-label="担当"></select><select class="fi" id="gxg" aria-label="作業区分"></select><button type="button" class="bt sm" data-g="steps" id="gxst">工程の日付</button><span class="sp"></span><span id="gxn"></span><button type="button" class="bt go" data-g="add">＋ 行を足す</button></div>
      <div class="gxs" id="gxs1"><div class="gxl" id="gxl"><i></i></div><table class="gxb"><colgroup id="gxc"></colgroup><thead><tr id="gxh"></tr></thead><tbody id="gxr"></tbody></table></div><div class="gxi" id="gxi"></div><textarea id="gxe" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="セルに書く"></textarea></div>`;
    ta = $('gxe'); G.sig = ''; G.hold = {}; ed = null; $('gxq').value = G.q; $('gxq').oninput = e => { G.q = e.target.value; reset(); }; $('gxq').onkeydown = e => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); if (R.length) to(0, 1); ta.focus({preventScroll: true}); } else if (e.key === 'Escape' && G.q) { e.target.value = G.q = ''; reset(); } };
    const pick = (id, k) => $(id).onchange = e => { G[k] = e.target.value; reset(); e.target.blur(); ta.focus({preventScroll: true}); }; pick('gxy', 'y'); pick('gxs', 't'); pick('gxg', 'g'); wire(); const s = $('gxs1'); s.onscroll = () => { G.top = s.scrollTop; G.left = s.scrollLeft; if (ed) place(); else if (Date.now() - G.auto > 200) shut(); }; // 自分で動かしたときは、窓を閉じない
  }
  function reset() { G.hold = {}; G.ord = null; draw(); $('gxs1').scrollTop = 0; paint(); }
  function draw() {
    const nw = !$('gx'); G.auto = Date.now(); if (nw) skeleton(); const ys = [...new Set(D().jobs.map(yr).concat(D().today.slice(0, 4)))].sort(); if (!ys.includes(G.y)) G.y = '';
    const narrow = innerWidth < 1700, sw = $('gxs1').clientWidth; C = COLS.slice(); if (G.steps) C.splice(16, 0, ...D().steps.map((_, i) => STEP(i))); const wd = C.map(c => c.w ? (narrow ? c.n : c.w) : 0), fix = wd.reduce((a, b) => a + b, 0), fl = Math.max(narrow ? 94 : 130, Math.floor((sw - fix) / 3)); W = wd.map(w => w || fl);
    R = rows(); const cs = W.join() + '|' + C.length + '|' + JSON.stringify(G.sort), sig = cs + '|' + R.map(j => j.id).join(), tb = $('gxr');
    if (G.cs !== cs || nw) { G.cs = cs; const t = document.querySelector('.gxb'); t.style.width = W.reduce((a, b) => a + b, 0) + 'px'; t.classList.toggle('na', narrow); t.classList.toggle('nf', innerWidth < 900); let l = 0; W.slice(0, 5).forEach((w, i) => { t.style.setProperty('--l' + i, l + 'px'); l += w; }); const p = C.findIndex(c => c.t === 'p'); $('gxl').firstChild.style.cssText = `left:${W.slice(0, p).reduce((a, b) => a + b, 0)}px;width:${W[p]}px`; $('gxc').innerHTML = W.map(w => `<col style="width:${w}px">`).join(''); $('gxh').innerHTML = C.map((c, i) => `<th class="${(i < 5 ? 'fx x' + i : '') + (c.t === 'b' ? ' b' : '')}" data-h="${c.k}">${esc(c.h)}${G.sort && G.sort.k === c.k ? (G.sort.d > 0 ? '▲' : '▼') : ''}</th>`).join(''); }
    if (sig !== G.sig || nw) { G.sig = sig; H = R.map(line); tb.innerHTML = R.map((j, i) => `<tr class="${cls(j)}">${H[i]}</tr>`).join(''); } else R.forEach((j, i) => { const h = line(j), t = tb.rows[i], k = cls(j); if (h !== H[i]) { H[i] = h; t.innerHTML = h; } if (t.className !== k) t.className = k; });
    $('gxl').firstChild.style.maxHeight = R.length * 28 + 'px';
    if (nw) { $('gxs1').scrollTop = G.top; $('gxs1').scrollLeft = G.left; if (!G.cur && R.length) G.cur = G.anc = {id: R[0].id, k: 'c'}; }
    const y = D().jobs.filter(inY); $('gxf').innerHTML = FL.map(a => `<button type="button" class="chip${G.f === a[0] ? ' on' : ''}" data-f="${a[0]}">${a[1]}<b>${y.filter(j => pass(j, a[0])).length}</b></button>`).join(''); const sel = (e, a, v) => { const h = a.map(o => `<option value="${esc(o[0])}"${o[0] === v ? ' selected' : ''}>${esc(o[1])}</option>`).join(''); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; } };
    sel($('gxy'), [['', '年：すべて'], ...ys.map(v => [v, v + '年'])], G.y); $('gxy').hidden = ys.length < 2; sel($('gxs'), [['', '担当：全員'], ...D().staff.map(t => [t, t]), ['−', '担当なし']], G.t); sel($('gxg'), [['', '区分：すべて'], ...D().kinds.map(t => [t, t])], G.g); $('gxst').classList.toggle('go', G.steps); X.ub();
    const a = R.filter(j => !isT(j.id)); $('gxn').innerHTML = `<b>${a.length}</b>台　請求 <b>${X.yen(a.reduce((t, j) => t + (j.y || 0), 0))}</b>円`; paint(); if (ed) place(); if (nw && !touch) ta.focus({preventScroll: true});
  }

  // ===== 選ぶ =====
  const ri = o => o ? R.findIndex(j => j.id === o.id) : -1, ci = o => o ? C.findIndex(c => c.k === o.k) : -1;
  let rect = null, on = [];
  function paint(show) {
    on.forEach(e => e.classList.remove('cur', 'rg', 'sel')); on = []; rect = null; let r = ri(G.cur), c = ci(G.cur); if (!R.length) return info(); if (r < 0) { r = Math.min(G.r0 || 0, R.length - 1); G.cur = G.anc = {id: R[r].id, k: c < 0 ? 'c' : G.cur.k}; } if (c < 0) { G.cur = {id: G.cur.id, k: 'pr'}; c = ci(G.cur); } G.r0 = r;
    let a = ri(G.anc), b = ci(G.anc); if (a < 0 || b < 0) { G.anc = G.cur; a = r; b = c; } rect = {r0: Math.min(a, r), r1: Math.max(a, r), c0: Math.min(b, c), c1: Math.max(b, c)}; const tb = $('gxr'), add = (e, k) => { if (e) { e.classList.add(k); on.push(e); } };
    if (a !== r || b !== c) for (let i = rect.r0; i <= rect.r1; i++) for (let k = rect.c0; k <= rect.c1; k++) add(tb.rows[i].cells[k], 'rg'); add(tb.rows[r].cells[c], 'cur'); add(tb.rows[r], 'sel');
    if (show) { G.auto = Date.now(); const s = $('gxs1'), t = tb.rows[r], hh = $('gxh').offsetHeight, fx = innerWidth < 900 ? 0 : W.slice(0, 5).reduce((x, y) => x + y, 0), l = W.slice(0, c).reduce((x, y) => x + y, 0); if (t.offsetTop - hh < s.scrollTop) s.scrollTop = t.offsetTop - hh; else if (t.offsetTop + t.offsetHeight > s.scrollTop + s.clientHeight) s.scrollTop = t.offsetTop + t.offsetHeight - s.clientHeight; if (c >= 5 || !fx) { if (l - fx < s.scrollLeft) s.scrollLeft = l - fx; else if (l + W[c] > s.scrollLeft + s.clientWidth) s.scrollLeft = l + W[c] - s.clientWidth; } }
    if (!ed) { ta.readOnly = !/[sdnht]/.test(C[c].t); place(); } info();
  }
  const cellEl = () => { const r = ri(G.cur), c = ci(G.cur); return r < 0 || c < 0 ? null : $('gxr').rows[r].cells[c]; };
  function to(r, c, ext) { r = Math.max(0, Math.min(R.length - 1, r)); c = Math.max(0, Math.min(C.length - 1, c)); G.cur = {id: R[r].id, k: C[c].k}; if (!ext) G.anc = G.cur; shut(); paint(true); }
  const move = (dr, dc, ext) => to(ri(G.cur) + dr, ci(G.cur) + dc, ext);
  function info() {
    const e = $('gxi'), j = G.cur && jobOf(G.cur.id), c = C[ci(G.cur)]; if (!e) return; if (!j || !c) { e.innerHTML = ''; return; } let t = c.t === 'b' ? '' : text(j, c); const nw = isT(j.id), n = rect ? (rect.r1 - rect.r0 + 1) * (rect.c1 - rect.c0 + 1) : 1;
    if (n > 1) { const v = []; for (let i = rect.r0; i <= rect.r1; i++) for (let k = rect.c0; k <= rect.c1; k++) if (C[k].k === 'y' && R[i].y) v.push(R[i].y); t = n + 'マス' + (v.length ? '　合計 ' + X.yen(v.reduce((a, b) => a + b, 0)) + '円' : ''); }
    const B = (a, s, k) => `<button type="button" class="${k || ''}" data-a="${a}">${s}</button>`, p = j.ck || j.k[PAY] === '1', nb = X.none(j); e.innerHTML = `<span class="v"><b>${esc(c.h)}</b><span>${esc(t)}</span></span>${nw ? '' : `<span class="w"><b>${esc(j.id)}</b>　${esc(X.samaC(j.c))}　${esc([j.n, j.m].filter(Boolean).join('　'))}</span><span class="db">${B('est', '見積書', X.docSt(j.id, 'est'))}${B('work', '指示書')}${B('inv', '請求書', X.docSt(j.id, 'inv'))}${nb ? '' : B('pay', p ? '入金済' : '入金', p ? 'p' : '')}${nbOk(j) ? B('nobill', '請求なし', nb ? 'p' : '') : ''}${B('car', '車の履歴')}${B('gone', '行を消す', 'rd')}</span>`}`;
  }
  async function act(a, id) {
    const j = jobOf(id); if (!j || isT(id)) return; if (a === 'pay') return X.go('pay/' + id); if (a === 'car') return X.car(id); if (a === 'nobill') return nobill(id).then(back); if (a !== 'gone') return X.go('slip/' + id + '/' + a);
    const n = ri({id}), l = rect && n >= rect.r0 && n <= rect.r1 ? R.slice(rect.r0, rect.r1 + 1).filter(q => !isT(q.id)) : [j]; if (l.length > 20) return X.toast('一度に消せるのは20行までです', true);
    if (l.every(q => bare(q) && !X.docSt(q.id, 'est') && !X.docSt(q.id, 'inv')) || await sure(l, 'もどる')) remove(l.map(q => q.id)); // 中身のない行は、聞かずに消す
  }
  const back = () => { if (ta) ta.focus({preventScroll: true}); }, head = q => [q.id, X.samaC(q.c), q.n, q.m].filter(Boolean).join('　');
  async function sure(l, no) { const n = l.length, v = await X.ask(n > 1 ? n + '行' : head(l[0]), [[no, null], [n > 1 ? n + '行を消す' : 'この行を消す', 1, 'red']], n > 1 ? `<div class="rl">${l.map(q => `<div>${esc(head(q))}</div>`).join('')}</div>` : ''); back(); return v; }
  /** 「請求なし」を出す車: まだ請求も入金もしていないか、0円の車 */
  const nbOk = j => X.none(j) || (j.k[PAY] !== '1' && !j.ck && (j.y === 0 || (j.y === null && j.k[BILL] !== '1')));
  /** 請求なし: 請求金額を0円にして、入金まで終わりにする。もう一度押すと取り消す。変えたときは true。st: 「1つ前に戻す」を、呼んだ画面のほうで覚えるとき */
  async function nobill(id, st) {
    let j = jobOf(id); if (!j || !nbOk(j)) return false; const off = X.none(j), out = j.k[OUT] === '1';
    if (off ? !await X.ask(head(j) + '　請求なしを取り消しますか？', [['もどる', null], ['取り消す', 1, 'go']]) : !out && !await X.ask('まだ納車になっていません。今日の納車にして、請求なしで終わりにしますか？', [['もどる', null], ['請求なしにする', 1, 'go']])) return false;
    j = jobOf(id); if (!j || !nbOk(j) || X.none(j) !== off) return false; // 聞いている間に、ほかの画面で変わったとき
    set(off ? [{id, k: 'y', v: ''}, {id, k: 'ck', v: false}, {id, k: 's' + BILL, v: ''}] : [{id, k: 'y', v: 0}, {id, k: 'ck', v: true}], st); X.toast(id + (off ? ' の請求なしを取り消しました' : ' を請求なしで終わりにしました')); return true;
  }
  /** 行を消す（受付の取り消し。「取消履歴」に残る）。画面からはすぐ消して、管理表はあとから。だめなら元に戻す */
  function remove(ids) { const e = {gone: ids.map(id => ({id}))}; log(e); wipe(ids, e); back(); }
  function wipe(ids, e) {
    const was = {}; ids.forEach(id => { gone[id] = 1; was[id] = pend[id]; delete pend[id]; }); G.anc = G.cur; if ($('gx')) draw();
    ids.forEach(id => X.put('deskGone', [id], id + ' を消しました').then(r => { delete gone[id]; if (!r) { if (e) { e.gone = e.gone.filter(o => o.id !== id); if (!e.gone.length) [undo, redo].forEach(s => { const i = s.indexOf(e); if (i >= 0) s.splice(i, 1); }); X.ub(); } if (was[id]) { pend[id] = {...was[id], ...pend[id]}; again(); kick(0); } } if ($('gx')) draw(); })); free();
  }

  // ===== セルに書く =====
  function place() {
    const e = cellEl(); if (!e || !ta) return; const r = e.getBoundingClientRect(), c = C[ci(G.cur)], s = ta.style; s.left = r.left + 'px'; s.top = r.top + 'px'; if (!ed) { ta.className = ''; s.width = Math.min(60, r.width) + 'px'; s.height = r.height + 'px'; return; }
    ta.className = 'on' + (c.t === 'n' ? ' r' : ''); const w = Math.max(r.width, LONG[c.k] ? 380 : c.t === 'd' ? 104 : c.k === 'n' ? 70 : r.width); s.width = w + 'px'; s.height = '0px'; const h = Math.min(Math.max(r.height, ta.scrollHeight + 4), 260); s.height = h + 'px'; s.left = Math.max(2, Math.min(r.left, innerWidth - w - 4)) + 'px'; s.top = Math.max(2, Math.min(r.top, innerHeight - h - 4)) + 'px';
  }
  /** m: r 書きかえる（打ちはじめ）、e 続きを書く（F2・ダブルクリック） */
  function begin(m) {
    const j = jobOf(G.cur.id), c = C[ci(G.cur)]; if (!j || !/[sdnht]/.test(c.t)) return false; if (c.k === 'x' && !X.live()) { X.toast('読み込んでいます…'); ta.value = ''; return false; } shut(); G.anc = G.cur; ed = {id: j.id, k: c.k, m}; ta.readOnly = false; if (m === 'e') { ta.value = c.t === 'd' && get(j, c.k) === '1' ? '' : text(j, c); } paint(true); place(); ta.focus({preventScroll: true}); if (m === 'e') ta.setSelectionRange(ta.value.length, ta.value.length); hint(); return true;
  }
  function end() { ed = null; X.sug(null); if (ta) { ta.value = ''; place(); } }
  /** 書いたものを確かめて入れる。だめなら書いたまま残す */
  function commit(dr, dc, quiet) {
    if (!ed) return true; const o = ed, c = C.find(x => x.k === o.k) || STEP(+o.k[1]), v = parse(c, ta.value); if (v === null) { X.toast(BAD[c.t], true); if (quiet) end(); else ta.select(); return false; }
    end(); set([{id: o.id, k: o.k, v}]); if (dr || dc) move(dr, dc); else paint(); return true;
  }
  /** 打っている途中の候補: 依頼者（お客様台帳）、車番（車両台帳）、担当、前に書いた依頼内容 */
  function hint() {
    if (!ed) return; const k = ed.k, q = fold(ta.value), id = ed.id; requestAnimationFrame(() => {
      if (!ed || ed.k !== k) return; if (!q || ed.m === 'e' && k !== 'c' && k !== 't') return X.sug(null); const pick = (l, d) => () => { end(); set(l.map(a => ({id, k: a[0], v: a[1]}))); move(0, d || 1); };
      if (k === 'c') return X.cliSug(ta, c => pick([['c', X.who(c.c)]])()); if (k === 't') return X.sug(ta, D().staff.filter(t => fold(t).includes(q)).map(t => [`<span class="t">${esc(t)}</span>`, pick([['t', t]])]));
      if (k === 'n' && /^\d+$/.test(q)) { const j = jobOf(id); return X.sug(ta, X.cars().filter(c => c.row && S(K.tail(c.no)).startsWith(String(+q))).slice(0, 8).map(c => [`${X.pl(c.no)}<span class="t">${esc(c.m)}<small>${esc(c.c)}</small></span>`, pick([['n', S(K.tail(c.no))], ['m', c.m], ...(S(j.c).trim() ? [] : [['c', X.who(c.c)]])], 2)])); }
      if (k === 'q') { const n = {}; D().jobs.forEach(j => { const s = S(j.q).trim(); if (s && s.length < 40 && fold(s).includes(q) && s !== ta.value) n[s] = (n[s] || 0) + 1; }); return X.sug(ta, Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 7).map(s => [`<span class="t">${esc(s)}</span>`, pick([['q', s]])])); } X.sug(null);
    });
  }

  // ===== 選ぶ窓（担当・区分・進捗・日付・時刻・右クリック） =====
  function shut() { if (P) { P.el.remove(); P = null; } }
  function pop(cl, html, click, key, at, first) {
    shut(); const el = document.createElement('div'); el.className = 'gxp ' + cl; el.innerHTML = html; document.body.append(el); P = {el, key, i: -1}; if (first !== undefined) { const b = el.querySelectorAll('button[data-v]'); P.i = Math.max(0, Math.min(b.length - 1, first)); b[P.i].classList.add('fo'); } el.onmousedown = e => { e.preventDefault(); const b = e.target.closest('button'); if (b && e.button === 0) click(b, e); };
    const r = at || cellEl().getBoundingClientRect(), h = el.offsetHeight, w = el.offsetWidth; el.style.left = Math.max(4, Math.min(r.left, innerWidth - w - 6)) + 'px'; el.style.top = (r.bottom + h + 4 > innerHeight && r.top - h - 2 > 0 ? r.top - h - 2 : Math.max(4, Math.min(r.bottom + 2, innerHeight - h - 4))) + 'px';
  }
  /** 上下（と左右）で動かして Enter で決める */
  const keys = (cols, go) => e => {
    const b = [...P.el.querySelectorAll('button[data-v]')], d = {ArrowDown: cols, ArrowUp: -cols, ArrowRight: cols > 1 ? 1 : 0, ArrowLeft: cols > 1 ? -1 : 0}[e.key]; if (d) { P.i = Math.max(0, Math.min(b.length - 1, P.i + d)); b.forEach((x, i) => x.classList.toggle('fo', i === P.i)); b[P.i].scrollIntoView({block: 'nearest'}); return true; }
    if ((e.key === 'Enter' || e.key === ' ') && b[P.i]) { go(b[P.i]); return true; } return false;
  };
  const cells = k => { const a = []; if (rect && rect.c0 === rect.c1 && rect.r1 > rect.r0) for (let i = rect.r0; i <= rect.r1; i++) a.push(R[i].id); else a.push(G.cur.id); return a.filter(id => !isT(id) || id === G.cur.id || !empty(jobOf(id))).map(id => ({id, k})); }; // 縦に選んであれば、まとめて同じにする
  function open() {
    const j = jobOf(G.cur.id), c = C[ci(G.cur)]; if (!j) return; const one = v => { shut(); set(cells(c.k).map(o => ({...o, v}))); };
    if (c.t === 'b') return toggle(); if (c.t === 'i') return;
    if (c.t === 't') { const go = b => one(b.dataset.v); return pop('st', D().staff.map(t => `<button type="button" data-v="${esc(t)}" class="${j.t === t ? 'on' : ''}" style="background:${tc(t)}">${esc(t)}</button>`).join('') + '<button type="button" data-v="">なし</button>', go, keys(2, go), null, D().staff.indexOf(j.t)); }
    if (c.t === 'g') { const go = b => { const x = b.dataset.v, l = cells('g').map(o => { const g = jobOf(o.id).g || []; return {...o, v: D().kinds.filter(k => k === x ? !(jobOf(G.cur.id).g || []).includes(x) : g.includes(k)).join(',')}; }); b.classList.toggle('on'); set(l); }; return pop('kd', D().kinds.map((x, i) => `<button type="button" data-v="${esc(x)}" class="k${i}${(j.g || []).includes(x) ? ' on' : ''}">${esc(x)}</button>`).join(''), go, keys(1, go), null, 0); }
    if (c.t === 'h') { const go = b => one(b.dataset.v), a = Array.from({length: 24}, (_, i) => pad(8 + (i >> 1)) + ':' + (i % 2 ? '30' : '00')); return pop('tm', a.map(t => `<button type="button" data-v="${t}" class="${j.ct === t ? 'on' : ''}">${t}</button>`).join('') + '<button type="button" data-v="" class="cl">消す</button>', go, keys(4, go), null, a.includes(j.ct) ? a.indexOf(j.ct) : 16); }
    if (c.t === 'd') return cal(get(j, c.k), v => one(v)); if (c.t === 'p') return steps(); begin('e');
  }
  function toggle() { const c = C[ci(G.cur)], j0 = jobOf(G.cur.id), v = !get(j0, c.k), l = cells(c.k); if (c.k === 'fd' && !v) return; if (isT(j0.id) && !named(j0)) return X.toast('依頼者・車番・車名のどれかを入れてください', true); if (c.k === 'fd') { const n = l.filter(o => { const j = jobOf(o.id); return S(j.c).trim() || S(j.m).trim(); }); if (!n.length) return X.toast('依頼者か車名を入れてください', true); if (set(n.map(o => ({...o, v})))) X.toast('フォルダを作っています…'); return; } set(l.map(o => ({...o, v}))); }
  function cal(v, done, back) {
    const T = D().today; let m = (v && v !== '1' ? v : T).slice(0, 7), f = v && v !== '1' ? v : T; const html = () => { const a = day(m + '-01'), s = plus(m + '-01', -a.getDay()), n = 42; return `<div class="hd2">${back ? '<button type="button" data-b="1">←</button>' : ''}<button type="button" data-m="-1" aria-label="前の月">‹</button><b>${+m.slice(0, 4)}年${+m.slice(5)}月</b><button type="button" data-m="1" aria-label="次の月">›</button></div><div class="dy">${[...'日月火水木金土'].map(x => `<i>${x}</i>`).join('')}${Array.from({length: n}, (_, i) => { const d = plus(s, i); return `<button type="button" data-v="${d}" class="${d.slice(0, 7) !== m ? 'ot' : ''}${d === v ? ' on' : ''}${d === T ? ' td' : ''}${d === f ? ' fo' : ''}">${+d.slice(8)}</button>`; }).join('')}</div><div class="qk"><button type="button" data-v="${T}">今日</button><button type="button" data-v="${plus(T, 1)}">明日</button><button type="button" data-v="${plus(T, 2)}">あさって</button><button type="button" data-v="">消す</button></div>`; };
    const go = b => { if (b.dataset.b) return back(); if (b.dataset.m) { const a = day(m + '-01'); a.setMonth(a.getMonth() + +b.dataset.m); m = ymd(a).slice(0, 7); f = ''; P.el.innerHTML = html(); return; } done(b.dataset.v); };
    pop('ca', html(), go, e => { const d = {ArrowDown: 7, ArrowUp: -7, ArrowLeft: -1, ArrowRight: 1}[e.key]; if (d) { f = f ? plus(f, d) : m + '-01'; m = f.slice(0, 7); P.el.innerHTML = html(); return true; } if (e.key === 'PageDown' || e.key === 'PageUp') { go({dataset: {m: e.key === 'PageDown' ? 1 : -1}}); return true; } if (e.key === 'Enter' && f) { done(f); return true; } return false; });
  }
  /** 進捗: 押したところまで進める。もう済んでいる工程を押すと、そこまで戻す（最後の工程なら取り消す）。日付を押すと直せる */
  function steps() {
    const j = jobOf(G.cur.id), id = j.id, n = j.k.lastIndexOf('1'); if (isT(id) && !named(j)) return X.toast('依頼者・車番・車名のどれかを入れてください', true);
    const go = b => { if (b.dataset.d) return cal(j.dt[b.dataset.d], v => { set([{id, k: 's' + b.dataset.d, v}]); steps(); }, steps); const i = +b.dataset.v; shut(); set(cells('').flatMap(o => { const q = jobOf(o.id), z = q.k.lastIndexOf('1'), l = []; if (j.k[i] !== '1') return [{id: o.id, k: 's' + i, v: get(q, 's' + i) || D().today}]; for (let x = i === n && z === i ? i : i + 1; x < 10; x++) if (q.k[x] === '1') l.push({id: o.id, k: 's' + x, v: ''}); return l; })); };
    pop('sp', D().steps.map((s, i) => `<div><button type="button" data-v="${i}" class="${i === n ? 'on' : ''}${j.k[i] === '1' ? ' mt' : ''}" style="${j.k[i] === '1' ? `--c:${SC[s]};background-color:${SC[s]}` : ''}">${esc(s)}</button><button type="button" data-d="${i}" class="dt" ${j.k[i] === '1' ? '' : 'disabled'}>${j.k[i] === '1' ? esc(md(j.dt[i])) || '●' : ''}</button></div>`).join(''), go, keys(1, go), null, n + 1);
  }
  function menu(e) { const id = G.cur.id, go = b => { shut(); act(b.dataset.v, id); }; if (isT(id)) return; pop('mn', [['est', '見積書'], ['work', '作業指示書'], ['inv', '請求書'], ...(X.none(jobOf(id)) ? [] : [['pay', '入金']]), ...(nbOk(jobOf(id)) ? [['nobill', X.none(jobOf(id)) ? '請求なしを取り消す' : '請求なし']] : []), ['car', '車の履歴'], ['gone', 'この行を消す']].map(a => `<button type="button" data-v="${a[0]}">${a[1]}</button>`).join(''), go, keys(1, go), {left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY}, 0); }

  // ===== コピー・貼り付け =====
  const q1 = s => /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s, tsv = () => { const a = []; for (let i = rect.r0; i <= rect.r1; i++) a.push(C.slice(rect.c0, rect.c1 + 1).map(c => q1(text(R[i], c))).join('\t')); return a.join('\n'); };
  function untsv(s) { const a = [[]]; let i = 0; s = s.replace(/\r\n?/g, '\n').replace(/\n$/, ''); while (i <= s.length) { let v = ''; if (s[i] === '"' && /^"(?:[^"]|"")*"(?=[\t\n]|$)/.test(s.slice(i))) { const m = s.slice(i).match(/^"((?:[^"]|"")*)"/); v = m[1].replace(/""/g, '"'); i += m[0].length; } else { const m = s.slice(i).match(/^[^\t\n]*/); v = m[0]; i += v.length; } a[a.length - 1].push(v); if (i >= s.length) break; if (s[i] === '\n') a.push([]); i++; } return a; }
  const can = c => c.t !== 'p' && c.t !== 'i';
  function clear(cut) { const w = rect.c1 > rect.c0, a = R.slice(rect.r0, rect.r1 + 1).filter(j => !isT(j.id)); if (!w && C[rect.c0].t === 'i') return a.length && act('gone', a[0].id); const full = a.filter(j => !bare(j)), l = []; for (let i = rect.r0; i <= rect.r1; i++) for (let k = rect.c0; k <= rect.c1; k++) if (can(C[k]) && C[k].k !== 'fd') l.push({id: R[i].id, k: C[k].k, v: C[k].t === 'b' ? false : ''}); const e = set(l) ? undo[undo.length - 1] : null, z = w && !cut ? full.filter(bare) : []; if (!z.length || z.length > 20) return; clearTimeout(tm); sure(z, '行は残す').then(v => { if (v) { const ids = z.map(j => j.id); if (e) { e.h = e.h.filter(o => !ids.includes(o.id)); if (!e.h.length && undo.includes(e)) undo.splice(undo.indexOf(e), 1); } remove(ids); } kick(0); }); } // 返事を待つ間は送らない（消すなら「取消履歴」に中身が残る）
  function paste(s) {
    const a = untsv(s), h = a.length, w = Math.max(...a.map(x => x.length)), one = h === 1 && w === 1, r0 = rect.r0, c0 = rect.c0, nh = one || (rect.r1 - r0 + 1) % h === 0 ? Math.max(h, rect.r1 - r0 + 1) : h, nw = one || (rect.c1 - c0 + 1) % w === 0 ? Math.max(w, rect.c1 - c0 + 1) : w, l = []; let ng = 0;
    if (h > 500) return X.toast('一度に貼れるのは500行までです', true); const more = r0 + nh - R.length; if (more > 0 && now()) { for (let i = 0; i < more; i++) tmp.push(blankJob()); draw(); }
    for (let i = 0; i < nh && r0 + i < R.length; i++) for (let k = 0; k < nw && c0 + k < C.length; k++) { const c = C[c0 + k], t = a[i % h][k % w]; if (t === undefined || !can(c)) continue; const v = parse(c, t); if (v === null) ng++; else if (!(c.k === 'fd' && !v)) l.push({id: R[r0 + i].id, k: c.k, v}); }
    set(l); G.anc = {id: R[r0].id, k: C[c0].k}; G.cur = {id: R[Math.min(R.length, r0 + nh) - 1].id, k: C[Math.min(C.length, c0 + nw) - 1].k}; paint(); if (ng) X.toast(ng + 'マスは、形が違うので貼っていません', true);
  }
  function down() { if (rect.r1 === rect.r0) return; const l = []; for (let k = rect.c0; k <= rect.c1; k++) if (can(C[k]) && C[k].k !== 'fd') for (let i = rect.r0 + 1; i <= rect.r1; i++) l.push({id: R[i].id, k: C[k].k, v: get(R[rect.r0], C[k].k)}); set(l.filter(o => o.v !== '1')); }

  // ===== キーとマウス =====
  function wire() {
    ta.addEventListener('compositionstart', () => { if (!ed) begin('r'); }); ta.addEventListener('compositionend', () => { if (ed && ed.m === 'r' && !ta.value) { end(); paint(); } });
    ta.addEventListener('input', e => { if (!ed) { if (!ta.value) return; const v = ta.value; if (!begin('r')) { ta.value = ''; return; } ta.value = v; } place(); if (!e.isComposing || /^[ct]$/.test(ed.k)) hint(); });
    ta.addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus() || document.activeElement === ta) return; if (ed) commit(0, 0, true); shut(); }, 0));
    ta.addEventListener('copy', e => { if (ed || !rect) return; e.preventDefault(); e.clipboardData.setData('text/plain', tsv()); }); ta.addEventListener('cut', e => { if (ed || !rect) return; e.preventDefault(); e.clipboardData.setData('text/plain', tsv()); clear(true); });
    ta.addEventListener('paste', e => { if (ed || !rect) return; e.preventDefault(); const s = e.clipboardData.getData('text/plain'); if (s) paste(s); });
    ta.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return; const k = e.key, md1 = e.ctrlKey || e.metaKey, A = {ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]}[k], no = () => e.preventDefault(); if (md1 && k.toLowerCase() === 's') { no(); if (ed) commit(0, 0); return; }
      if (ed) {
        if (k === 'Escape') { no(); end(); return paint(); } if (k === 'Enter' && (e.altKey || md1)) { no(); if (LONG[ed.k]) { const a = ta.selectionStart; ta.setRangeText('\n', a, ta.selectionEnd, 'end'); place(); } return; } if (k === 'Enter') { no(); return commit(e.shiftKey ? -1 : 1, 0); } if (k === 'Tab') { no(); return commit(0, e.shiftKey ? -1 : 1); }
        if (k === 'F2') { no(); ed.m = ed.m === 'r' ? 'e' : 'r'; return; } if (A && ed.m === 'r' && !e.shiftKey && !md1) { no(); return commit(A[0], A[1]); } return;
      }
      if (!R.length) return; if (P) { if (k === 'Escape') { no(); return shut(); } if (P.key && P.key(e)) return no(); }
      const r = ri(G.cur), c = ci(G.cur), pg = Math.max(1, Math.floor($('gxs1').clientHeight / 28) - 3);
      if (A) { no(); return md1 ? to(A[0] ? (A[0] > 0 ? R.length - 1 : 0) : r, A[1] ? (A[1] > 0 ? C.length - 1 : 0) : c, e.shiftKey) : move(A[0], A[1], e.shiftKey); }
      if (k === 'Tab') { no(); return e.shiftKey ? (c ? to(r, c - 1) : r && to(r - 1, C.length - 1)) : c < C.length - 1 ? to(r, c + 1) : to(r + 1, 0); } if (k === 'Enter') { no(); return e.shiftKey ? move(-1, 0) : open(); } if (k === 'F2') { no(); return begin('e') || open(); }
      if (k === ' ' && !/[sn]/.test(C[c].t)) { no(); return open(); } if (k === 'Delete' || k === 'Backspace') { no(); return clear(); } if (k === 'Escape') { G.anc = G.cur; return paint(); } if (k === 'PageDown' || k === 'PageUp') { no(); return move(k === 'PageDown' ? pg : -pg, 0, e.shiftKey); } if (k === 'Home') { no(); return to(md1 ? 0 : r, 0, e.shiftKey); } if (k === 'End') { no(); return to(md1 ? R.length - 1 : r, C.length - 1, e.shiftKey); }
      if (md1) { const q = k.toLowerCase(); if (q === 'd') { no(); return down(); } if (q === 'a') { no(); G.anc = {id: R[0].id, k: C[0].k}; G.cur = {id: R[R.length - 1].id, k: C[C.length - 1].k}; return paint(); } }
    });
    const s = $('gxs1'), at = e => { const t = e.target.closest('td'); return t ? [t.parentNode.rowIndex - 1, t.cellIndex] : null; };
    s.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; });
    s.addEventListener('mousedown', e => {
      const p = at(e); if (!p || e.button > 2) return; e.preventDefault(); if (ed && !commit(0, 0)) return; if (!e.button && e.target.closest('.rm')) { to(p[0], p[1]); return act('gone', R[p[0]].id); } if (!e.button && e.target.closest('.wy')) { to(p[0], p[1]); drag = null; return X.why.open(R[p[0]].id); } const same = ri(G.cur) === p[0] && ci(G.cur) === p[1], was = !!P && same; if (e.button === 2) { if (!rect || p[0] < rect.r0 || p[0] > rect.r1) to(p[0], p[1]); return; }
      to(p[0], p[1], e.shiftKey); if (!touch || same) ta.focus({preventScroll: true}); drag = null; if (!e.shiftKey && !was && e.target.closest('.bx')) return toggle(); const c = C[p[1]], dh = /[dh]/.test(c.t), ch = /[tgp]/.test(c.t) && !e.shiftKey && !was; if (!touch) drag = {p, moved: false, open: ch}; else if (ch || (dh && same && !was)) open(); else if (same && !dh) begin('e'); // 日付と時刻は、2回押したときだけ開く（選んだだけで変わらないように）
    });
    s.addEventListener('mousemove', e => { if (!drag || !(e.buttons & 1)) return; const p = at(e); if (!p || (p[0] === drag.l0 && p[1] === drag.l1)) return; if (!drag.moved && p[0] === drag.p[0] && p[1] === drag.p[1]) return; drag.moved = true; drag.l0 = p[0]; drag.l1 = p[1]; to(p[0], p[1], true); });
    s.addEventListener('mouseup', () => { const d = drag; drag = null; if (d && d.open && !d.moved) open(); }); s.addEventListener('dblclick', e => { const p = at(e); if (!p || e.target.closest('.bx,.wy')) return; const t = C[p[1]].t; if (/[sn]/.test(t)) { to(p[0], p[1]); begin('e'); } else if (/[dh]/.test(t) && !touch) { to(p[0], p[1]); open(); } });
    s.addEventListener('contextmenu', e => { if (!at(e)) return; e.preventDefault(); ta.focus({preventScroll: true}); menu(e); });
    $('gxh').onclick = e => { const h = e.target.closest('[data-h]'); if (!h) return; const k = h.dataset.h; G.sort = !G.sort || G.sort.k !== k ? {k, d: 1} : G.sort.d > 0 ? {k, d: -1} : null; G.ord = null; draw(); };
    $('gx').addEventListener('click', e => {
      const q = x => e.target.closest(x); let b; if (b = q('[data-f]')) { G.f = b.dataset.f; reset(); } else if (b = q('[data-a]')) return act(b.dataset.a, G.cur.id); else if (b = q('[data-g]')) { const g = b.dataset.g; if (g === 'steps') { G.steps = !G.steps; try { localStorage.setItem(KEY, JSON.stringify({steps: G.steps})); } catch (x) {} draw(); paint(true); } if (g === 'add') { if (!now()) { G.y = ''; reset(); } to(R.length - 1, 1); } } else return; ta.focus({preventScroll: true});
    });
  }
  addEventListener('mousedown', e => { if (P && !P.el.contains(e.target) && !e.target.closest('#gxs1')) shut(); }, true); addEventListener('resize', () => { if ($('gx')) { shut(); draw(); } });
  return {draw, nbOk, nobill, hist, snap, turn, diff: (id, b, a) => ({h: ALL.filter(k => a[k] !== b[k]).map(k => ({id, k, v: b[k], n: a[k]}))}), again: () => { again(); if (left().length) kick(0); }, off: () => { if (ed && ta) commit(0, 0, true); shut(); ed = null; ta = null; }, sent: id => !pend[id] && !(fly && fly[id]), wait: () => !!(ed || fly || left().length || tmp.some(j => !empty(j)))};
};
