// 伝票画面: 車をさがす → 見積書・作業指示書・請求書 → 入金。読み書きするのは管理表と同じデータ（Code.gs の desk〜）
(function () {
  const K = window.LHKit, V = window.LHInvoice, {num, yen, calc, cut, addM, fromEst} = V, {S, blank, nk, tail, mark} = K;
  const API = 'https://script.google.com/macros/s/AKfycbyCZjx04FKrK279SqTNrMIPXLadQ4Q5IIyCdlX_wYX-XoHdAB0T-Q1Te93D7fmV_q17/exec', KEEP = 'lhdesk', BUF = 'lhdeskb';
  const $ = id => document.getElementById(id), M = $('main'), esc = s => S(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const rnd = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
  const sl = d => S(d).replace(/-/g, '/'), md = d => d ? (d.slice(0, 4) === D.today.slice(0, 4) ? '' : d.slice(2, 4) + '/') + (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : '', days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const who = s => S(s).replace(/\s*(様|御中|さん|殿)$/, ''), sama = (h, k) => h ? who(h) + ' ' + (k || '様') : '';
  const fold = s => nk(s).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[-‐―ー−・.]/g, '');
  const money = x => blank(x) || !isFinite(Number(S(x).replace(/,/g, ''))) ? S(x) : Number(S(x).replace(/,/g, '')).toLocaleString('ja-JP', {maximumFractionDigits: 3});
  let D = null, live = false, busy = 0, off = false, pin = ''; // D: 管理表から読んだもの。live: 前回の控えではなく、いま読んだもの
  try { pin = localStorage.getItem('lhdev') || ''; if (!/^dev-/.test(pin)) localStorage.setItem('lhdev', pin = 'dev-' + [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('')); } catch (e) {}

  // ===== 知らせ・窓・候補 =====
  function toast(t, err) { const e = $('ts'); e.textContent = t; e.className = err === true ? 'e' : ''; e.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => e.style.display = 'none', err ? 5000 : 2600); }
  /** 窓を出す。bs: [[文字, 返す値, 見た目], …]。背景を押すか Esc で null */
  function ask(title, bs, body) {
    return new Promise(ok => {
      const o = document.createElement('div'); o.className = 'ov'; o.innerHTML = `<div class="wn" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${body || ''}<div class="sv">${bs.map((b, i) => `<button type="button" class="bt ${b[2] || ''}" data-i="${i}">${esc(b[0])}</button>`).join('')}</div></div>`;
      const end = v => { removeEventListener('keydown', key, true); const f = {}; o.querySelectorAll('[data-w]').forEach(i => f[i.dataset.w] = i.type === 'checkbox' ? i.checked : i.classList.contains('on') ? '1' : i.value); o.remove(); ok(v === null || !body ? v : {v, f}); };
      const key = e => { if (e.isComposing) return; if (e.key === 'Escape') { e.stopPropagation(); end(null); } };
      o.onclick = e => { if (e.target === o) return end(null); const b = e.target.closest('[data-i]'); if (b) return end(bs[b.dataset.i][1]); const t = e.target.closest('.tg button'); if (t) { if (t.parentNode.dataset.one !== undefined) t.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === t)); else t.classList.toggle('on'); } };
      addEventListener('keydown', key, true); document.body.append(o); (o.querySelector('.fi') || o.querySelector('.go') || o.querySelector('button')).focus();
    });
  }
  const SG = {a: [], i: -1, inp: null};
  /** 入力欄の下に候補を出す。a: [[表示, 選んだときにすること], …] */
  function sug(inp, a) {
    let e = $('sg'); if (!a || !a.length) { if (e) e.remove(); SG.a = []; SG.inp = null; return; }
    if (!e) { e = document.createElement('div'); e.id = 'sg'; document.body.append(e); e.onmousedown = x => { x.preventDefault(); const b = x.target.closest('button'); if (b) take(+b.dataset.i); }; }
    SG.a = a; SG.i = -1; SG.inp = inp; e.innerHTML = a.map((x, i) => `<button type="button" data-i="${i}" tabindex="-1">${x[0]}</button>`).join('');
    const r = inp.getBoundingClientRect(); e.style.width = Math.max(r.width, 330) + 'px'; e.style.left = Math.min(r.left, innerWidth - Math.max(r.width, 330) - 8) + 'px'; const h = Math.min(e.scrollHeight, 310), up = r.bottom + h > innerHeight - 6 && r.top > h; e.style.top = (up ? r.top - h - 2 : r.bottom + 1) + 'px'; e.scrollTop = 0;
  }
  const take = i => { const f = SG.a[i] && SG.a[i][1], k = keyOf(SG.inp); sug(null); if (!f) return; ik = k; f(); ik = ''; const d = E && E.ready && cur(); if (d) d.uk = ''; }; // 候補を選んだら、書いた文字と合わせて1つ分
  addEventListener('keydown', e => {
    if (!SG.a.length || e.isComposing || e.keyCode === 229) return; const L = $('sg').children, mv = d => { SG.i = (SG.i + d + L.length + (SG.i < 0 && d < 0 ? 1 : 0)) % L.length; [...L].forEach((x, i) => x.classList.toggle('on', i === SG.i)); L[SG.i].scrollIntoView({block: 'nearest'}); };
    if (e.key === 'ArrowDown') { mv(1); e.preventDefault(); e.stopPropagation(); } else if (e.key === 'ArrowUp' && SG.i >= 0) { mv(-1); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'Enter' && SG.i >= 0) { e.preventDefault(); e.stopPropagation(); take(SG.i); } else if (e.key === 'Escape') { sug(null); e.stopPropagation(); } else if (e.key === 'Tab' || e.key === 'Enter') sug(null);
  }, true);
  addEventListener('focusout', () => setTimeout(() => { if (SG.inp && document.activeElement !== SG.inp) sug(null); }, 80)); addEventListener('scroll', () => { if (SG.a.length) sug(null); }, true);

  // ===== 管理表とのやりとり =====
  const post = (fn, args, signal) => fetch(API, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({fn, args: [pin, ...args]}), signal}).then(r => r.json()).then(r => { if (r.mv) toDbx(r.mv); return r; });
  // 請求か入金が変わった車: Dropbox のフォルダと請求書の控えを移してもらう。画面は待たない（届かなかった分は夜に移る）
  const toDbx = ids => fetch(API, {method: 'POST', keepalive: true, headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({fn: 'moved', args: [pin, ids]})}).catch(() => {});
  let chain = Promise.resolve(), chain2 = Promise.resolve(), wr = 0; // wr: 書いた回数
  async function send(fn, args, signal) { let r; try { r = await post(fn, args || [], signal); } catch (e) { throw new Error('通信できませんでした'); } if (!r.ok) throw new Error(r.error || '保存できませんでした'); return r.data; }
  /** 書くもの: 順番に1つずつ送る。だめなときは Error */
  function api(fn, args) { wr++; busy++; unwatch(); state(); const p = chain.then(() => send(fn, args)).finally(() => { busy--; state(); watch(0); }); chain = p.catch(() => {}); return p; }
  /** 保存や受付のあとの仕事（台帳・料金表・フォルダ）。画面は待たない。返ってくるまでにほかを書いていたら、一覧は読み直す */
  function after(id, v, learn) {
    chain2 = chain2.then(async () => { const w = wr; let r; try { r = await send('deskAfter', [id, v, !!learn]); } catch (e) { return console.warn(e.message); } if (!D) return; if (w === wr && !busy) { apply(r); if (!E && !typing()) render(); } else lastAt = 0; if (r.add && r.add.length) { lastAt = 0; toast('料金表に追加: ' + r.add.join('、')); } });
  }
  /** 書いて、返ってきた分だけ画面のデータを入れ替える */
  async function put(fn, args, ok) { try { const r = await api(fn, args); apply(r); if (ok) toast(ok); return r; } catch (e) { if (/未申請|未承認|合言葉/.test(e.message)) login(e.message); else toast(e.message, true); return null; } }
  let loading = false, lastAt = 0;
  async function load() {
    if (loading) return; loading = true; state(); const w = wr;
    try { const d = await send('desk'); if (w !== wr || busy) { lastAt = 0; return; } lastAt = Date.now(); D = d; live = true; index(); T1.again(); T2.again(); T3.again(); V.seal(D.co); keep(); Why.again(); bar(); if (E) { if (!E.ready) render(); } else if (!typing()) render(); else late = true; }
    catch (e) { if (/未申請|未承認|合言葉/.test(e.message)) return login(e.message); if (D) toast(e.message + (live ? '' : '。前回の内容を出しています'), true); else { M.innerHTML = `<div class="ld"><span>${esc(e.message)}　<button class="bt" id="re">もう一度</button></span></div>`; $('re').onclick = load; } }
    finally { loading = false; state(); watch(0); }
  }

  // ===== ほかの画面（携帯・ほかのパソコン・シート）で書かれたら、すぐ取り込む =====
  // sync は、どこかで書かれるまで返ってこない（長くて25秒）。返ってきたら、変わったところだけ入れ替えて、また待つ
  const ME = rnd(); let ear = null, earT = 0, fail = 0, late = false, down = false, touchAt = 0; // late: 新しくなったのに、まだ描き直していない
  const unwatch = () => { clearTimeout(earT); if (ear) { ear.abort(); ear = null; } };
  function watch(ms) { clearTimeout(earT); earT = setTimeout(async () => {
    if (ear || !live || !D || !D.v || busy || loading || document.hidden) return; const a = ear = new AbortController(), w = wr, t = Date.now(); let next = 0;
    try { const r = await send('sync', ['desk', D.v, ME], a.signal); if (ear !== a) return; fail = 0; if (w === wr && !busy && !loading && !r.end) take1(r); next = Math.max(0, 400 - (Date.now() - t)); }
    catch (e) { if (ear !== a) return; if (/未申請|未承認|合言葉/.test(e.message)) { ear = null; return login(e.message); } next = Math.min(60000, 2000 * 2 ** fail++); }
    ear = null; watch(next);
  }, ms); }
  /** 変わったところだけ入れ替える。中身が同じなら、画面はさわらない */
  function take1(r) {
    D.v = r.v; if (!r.ch) return; D.at = r.at; D.today = r.today; state(); if (r.jobs) r.jobs.sort((a, b) => no5(b.id) - no5(a.id)); let ch = 0;
    ['jobs', 'cars', 'clients', 'pay', 'price', 'docs', 'ph', 'why'].forEach(k => { if (r[k] && JSON.stringify(r[k]) !== JSON.stringify(D[k])) { D[k] = r[k]; ch = 1; } }); if (/F/.test(r.ch)) Pic.fresh(); if (!ch) return;
    index(); T1.again(); if (r.price) T2.again(); T3.again(); keep(); bar(); show(); Why.again();
  }
  addEventListener('focusin', e => { if (e.target.matches('input,textarea,select')) e.target._v = e.target.value; }); M.addEventListener('change', e => { e.target._w = e.target._v; e.target._v = e.target.value; }); // _v: 決まった値（書いている途中なら、書く前の値）。_w: その1つ前
  ['keydown', 'pointerdown', 'wheel'].forEach(k => addEventListener(k, () => { touchAt = Date.now(); if (k === 'pointerdown') down = true; }, {capture: true, passive: true})); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, () => { down = false; }, true)); addEventListener('blur', e => { if (e.target === window) down = false; });
  const picking = a => { try { return a.matches(':open'); } catch (e) { return false; } }; // 選ぶ窓を開いているところ
  /** 描き直す。ボタンを押している途中や、書いている途中なら、手が離れてから。欄を選んだままのときは、選び直しておく */
  function show() {
    if (E) return; const a = document.activeElement, idle = a && a.id && M.contains(a) && a._v === a.value && Date.now() - touchAt > 3000 && !document.querySelector('.ov,.dirty') && !picking(a);
    if (down || (typing() && !idle)) { late = true; return; } late = false; const p = M.querySelector('.pg'), y = p ? p.scrollTop : 0, back = idle && typing() ? a.id : ''; render(); const q = M.querySelector('.pg'); if (q && y) q.scrollTop = y;
    if (back && $(back)) $(back).focus({preventScroll: true});
  }
  setInterval(() => { if (late && D) show(); }, 400);
  document.addEventListener('visibilitychange', () => { if (document.hidden) unwatch(); else { fail = 0; watch(0); } }); addEventListener('online', () => { fail = 0; watch(0); });
  /** この端末には、すぐ出すための一覧（番号・車名・お客様・進み具合）だけを置く。住所や電話、伝票の中身は置かない */
  function keep() { store(KEEP, {v: 1, t: Date.now(), d: {at: D.at, today: D.today, staff: D.staff, kinds: D.kinds, steps: D.steps, paykind: D.paykind, carst: D.carst, url: D.url, jobs: D.jobs.map(j => ({...j, x: ''})), cars: D.cars.map(c => ({row: c.row, no: c.no, m: c.m, c: c.c, sk: c.sk, st: c.st})), clients: [], pay: [], docs: {}, old: [], price: {rate: 0, items: [], sets: []}, tax: null, co: {}, why: D.why}}); }
  function apply(r) {
    if (!r) return; if (r.cars) D.cars = r.cars; if (r.clients) D.clients = r.clients; if (r.pay) D.pay = r.pay; if (r.price) { D.price = r.price; T2.again(); }
    if (r.jobs) { const m = {}; D.jobs.forEach(j => m[j.id] = j); r.jobs.forEach(j => m[j.id] = j); D.jobs = Object.values(m); } if (r.gone) D.jobs = D.jobs.filter(j => !r.gone.includes(j.id)); index(); T3.again(); keep(); bar();
  }
  const typing = () => { const a = document.activeElement; return !!(a && a.matches('input:not([type=checkbox]),textarea,select') && !/^(q|gxq|gxe|lq)$/.test(a.id)) || !!document.querySelector('.ov,.dirty'); };

  // ===== データの見出し =====
  let cars = [], byJob = {}, carOf = {}, byCli = {}, old = [], oldId = {};
  const no5 = id => { const m = S(id).match(/^(\d+)-(\d+)$/); return m ? m[1] * 1e5 + +m[2] : 0; }, ST = s => D.steps.indexOf(s), did = (j, s) => j.k[ST(s)] === '1', on = (j, s) => j.dt[ST(s)] || '';
  const none = j => j.y === 0 && did(j, '入金'); // 請求なし: 0円で終わりにした車（請求金額 0 と入金の印）
  const stage = j => none(j) ? '請求なし' : D.steps[j.k.lastIndexOf('1')] || '未受付', cli = n => byCli[nk(n)] || null, samaC = n => sama(n, (cli(n) || {}).k), day0 = j => on(j, '入庫') || j.ie || j.u;
  const IS = {on: j => did(j, '入庫') && !did(j, '納車'), wait: j => !did(j, '入庫') && !did(j, '納車'), bill: j => did(j, '納車') && !did(j, '請求') && !did(j, '入金'), due: j => did(j, '請求') && !did(j, '入金')};
  const CHIP = [['on', '入庫中'], ['wait', '入庫待ち'], ['bill', '未請求'], ['due', '入金待ち'], ['all', '全部']];
  const paid = id => D.pay.reduce((t, p) => t + (p.id === id ? p.y : 0), 0), rest = j => did(j, '入金') ? 0 : Math.max(0, (j.y || 0) - paid(j.id));
  const like = (a, b) => { a = fold(a); b = fold(b); return !a || !b || a.startsWith(b) || b.startsWith(a) || a.slice(0, 3) === b.slice(0, 3); };
  function index() {
    const P = {}, X = {}; cars = D.cars.map(c => ({mk: '', vin: '', fr: '', km: '', x: '', ty: '', ts: '', rb: '', wt: '', gw: '', eco: '', ...c, key: 'c' + c.row, jobs: []})); byJob = {}; carOf = {}; byCli = {};
    cars.forEach(c => { const p = tail(c.no); if (p !== null) (P[p] = P[p] || []).push(c); }); D.clients.forEach(c => byCli[nk(c.c)] = c);
    D.jobs.sort((a, b) => no5(b.id) - no5(a.id)).forEach(j => {
      const p = tail(j.n), a = p === null ? [] : P[p] || [], w = a.filter(c => nk(c.c) && nk(c.c) === nk(j.c) && like(c.m, j.m)), m = a.filter(c => nk(c.m) && nk(c.m) === nk(j.m)), b = w.filter(c => m.includes(c));
      let c = b.length === 1 ? b[0] : w.length === 1 ? w[0] : m.length === 1 && !w.length ? m[0] : !blank(j.m) || a.length !== 1 ? null : a[0]; // 台帳の車: お客様と番号（同じ番号で違う車名なら別の車）→ 車名と番号 → 番号だけ
      if (!c) { const k = 'x' + [j.n, j.c, j.m].map(nk).join('|'); c = X[k] = X[k] || {row: 0, no: j.n, mk: '', m: j.m, c: who(j.c), vin: '', fr: '', sk: '', km: '', st: '', x: '', ty: '', ts: '', rb: '', wt: '', gw: '', eco: '', key: k, jobs: []}; }
      c.jobs.push(j); carOf[j.id] = c; byJob[j.id] = j;
    });
    old = (D.old || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(o => o && o.v && o.v.lines); oldId = {}; old.forEach(o => { if (byJob[o.id]) oldId[o.id] = o; });
    cars = cars.concat(Object.values(X)); cars.forEach(c => { const l = cli(c.c) || {}; c.f = fold([c.no, c.m, c.mk, c.c, c.vin, c.ty, l.tel, l.a, l.k === '様' ? '' : l.k].join(' ')) + ' ' + c.jobs.map(j => fold(j.id + j.m + j.c)).join(' '); c.at = c.jobs.length ? day0(c.jobs[0]) : ''; });
    cars.sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
  }

  // ===== 絵 =====
  function pl(no) { const p = K.plate(no), n = S(no).normalize('NFKC').match(/(\d[\d-]*)\D*$/); return p ? `<span class="pl${K.kei(no) ? ' k' : ''}"><u>${esc(p.a)} ${esc(p.k)}</u><b><s>${esc(p.h)}</s>${K.pnum(p.n)}</b></span>` : `<span class="pl n"><b>${n ? esc(n[1].replace(/-/g, '')) : '−'}</b></span>`; }
  const COL = ['#2f7fd6', '#e07a12', '#1f9a4c', '#d64a93', '#8558d6', '#b39a00', '#0f9f9f', '#7c8694', '#a86f3e'], wh = t => t ? `<span class="wh" style="--c:${COL[D.staff.indexOf(t) % COL.length] || '#999'}">${esc(t)}</span>` : '';
  const kb = g => (g || []).map(x => `<span class="kb k${D.kinds.indexOf(x)}">${esc(x)}</span>`).join(' '), sb = j => `<span class="sb">${esc(stage(j))}</span>`;
  const skT = c => { if (!c.sk) return ''; const n = days(D.today, c.sk); return `<span class="sk ${n < 0 ? 'x' : n <= 60 ? 'w' : ''}">車検 ${esc(sl(c.sk))}${n < 0 ? '（切れ）' : n <= 60 ? '（あと' + n + '日）' : ''}</span>`; };
  const opt = (a, v) => a.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
  const NAV = [['grid', '管理表'], ['', '車・お客様'], ['list', '台帳'], ['price', '料金表'], ['pay', '入金'], ['sales', '売上'], ['due', '車検の案内']];
  function bar() {
    const h = location.hash.slice(1).split('/')[0], n = D ? D.jobs.filter(j => IS.due(j) && j.y > 0).length : 0;
    $('bar').innerHTML = `<div class="logo"><small>（株）</small><b>ライヴヘリテージ</b>管理システム</div><nav>${NAV.map(a => `<button type="button" data-nav="${a[0]}" class="${h === a[0] || (!a[0] && /^(slip|new)$/.test(h)) ? 'on' : ''}">${a[1]}${a[0] === 'pay' && n ? `<i>${n}</i>` : ''}</button>`).join('')}</nav><span class="us"><button type="button" class="ub" id="ub" title="Ctrl+Z"><i>↩</i>1つ前に戻す</button><button type="button" class="ub" id="rb" title="Ctrl+Y" aria-label="やり直す" hidden><i>↪</i></button></span><span class="sp"></span><span class="st" id="st"></span><button type="button" class="bt gold" style="align-self:center" data-nav="new/est">＋ 新しい見積書</button>`; state();
  }
  function state() { const e = $('st'); if (!e) return; ubtn(); e.className = 'st' + (off ? ' ng' : busy || loading ? ' on' : ''); e.textContent = off ? '保存できていません' : busy ? '保存中…' : loading ? '更新中…' : D ? D.at + ' 更新' : ''; }
  $('bar').onclick = e => { const b = e.target.closest('[data-nav]'); if (b) return go(b.dataset.nav); if (e.target.closest('#ub')) undo(); else if (e.target.closest('#rb')) undo(true); };
  $('bar').onmousedown = e => { if (e.target.closest('.ub')) e.preventDefault(); }; // 書いている欄から離れないように

  // ===== 1つ前に戻す =====
  // 画面ごとに別々に覚える。管理表・料金表・台帳は、それぞれのファイルの hist。伝票は、見積書と請求書で別々（d.hs）
  const J = JSON.stringify, Undo = () => window.LHUndo(() => ubtn()), HS = {'': Undo(), pay: Undo(), due: Undo()}, page = () => location.hash.slice(1).split('/')[0], SEEK = /^(q|gxq|zq|lq|sq|nm)$/;
  let lost = null, ik = ''; // lost: 「保存しない」で閉じた伝票（すぐあとなら戻せる）。ik: いま書いている欄
  const hist = () => { const h = page(); return !D ? null : E ? (!E.ready ? null : E.tab === 'work' ? E.hw : (cur() || {}).hs || null) : h === 'grid' ? T1.hist : h === 'price' ? T2.hist : h === 'list' ? T3.hist : HS[h] || null; };
  const keyOf = t => !t || !t.dataset ? '' : t.dataset.v ? 'v' + t.dataset.v : t.dataset.l ? 'l' + t.dataset.r + t.dataset.l : t.dataset.x ? 'x' + t.dataset.r + t.dataset.x : '';
  /** 書いている途中で、まだ決まっていない欄（伝票の中は1字ずつ覚えているので、のぞく） */
  const half = () => { const a = document.activeElement; return a && M.contains(a) && a.matches('input:not([type=checkbox]),textarea') && a.id !== 'gxe' && !SEEK.test(a.id) && !(E && keyOf(a)) && a._v !== undefined && a.value !== a._v ? a : null; };
  function ubtn() { const b = $('ub'), r = $('rb'); if (!b) return; const h = hist(), n = !!(h && h.n()); if (lost && lost.n === null && h && !E) lost.n = h.n(); b.classList.toggle('no', !(n || lost || half())); b.setAttribute('aria-disabled', b.classList.contains('no')); r.hidden = !(h && h.r()); }
  async function undo(re) {
    if (!D) return; const h = hist(), a = half(); sug(null); if (re) { if (h) await h.fwd(); return ubtn(); }
    if (a) { a.value = a._v; a.dispatchEvent(new Event('input', {bubbles: true})); const f = a.closest('form[data-form]'); if (f) dirtyF(f); return ubtn(); }
    if (lost && (!h || h.n() <= (lost.n || 0))) { const l = lost; lost = null; E = l.e; hash = l.h; history.pushState(null, '', '#' + hash); bar(); render(); return keepBuf(); } // 保存しないで閉じた伝票を、書きかけのまま開き直す
    if (!h || !h.n()) return toast('戻せるものはありません'); await h.back(); ubtn();
  }
  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || e.defaultPrevented || !D || document.querySelector('.ov')) return; const k = e.key.toLowerCase(), re = k === 'y' || (k === 'z' && e.shiftKey), a = document.activeElement; if (k !== 'z' && !re) return;
    if (a && (half() || (SEEK.test(a.id) && a.value) || (a.id === 'gxe' && T1.hist.typing()))) return; e.preventDefault(); if (!e.repeat) undo(re); // 書いている途中の文字は、ブラウザーの取り消しにまかせる
  });
  M.addEventListener('input', e => { ik = keyOf(e.target); }, true); addEventListener('input', () => { ik = ''; ubtn(); }); addEventListener('focusin', e => { const d = E && E.ready && cur(); if (d && keyOf(e.target) !== d.uk) d.uk = ''; ubtn(); }); addEventListener('focusout', () => setTimeout(ubtn));
  /** 戻したところを光らせる */
  function hot(e) { if (!e) return; e.classList.remove('hot'); void e.offsetWidth; e.classList.add('hot'); e.scrollIntoView({block: 'nearest'}); setTimeout(() => e.classList.remove('hot'), 1800); }

  // --- 伝票 ---
  /** 伝票の1枚を覚え始める。hs: 戻すもの、s: いまの中身、s0: 保存してある中身、uk: 続けて書いている欄 */
  const ini = d => { if (d && !d.hs) { d.hs = Undo(); d.s = J(d.v); d.s0 = d.rev === d.done ? d.s : ''; d.uk = ''; d.ut = 0; d.kd = E.kind; } };
  /** 書き換えたあと: 前の中身を覚える。同じ欄に続けて書いている間は、まとめて1つ（長い文は、4秒休んだら次の1つ） */
  function note(d) {
    if (!d.hs) return; const now = J(d.v), was = d.s, kd = d.kd, t = Date.now(), more = ik && d.uk === ik && (ik !== 'vnote' || t - d.ut < 4000); d.kd = E.kind; if (now === was) return; d.s = now; d.uk = ik; d.ut = t; if (more) d.hs.more(); else d.hs.add(() => turn(d, was, kd));
  }
  function turn(d, was, kd) {
    const now = d.s, k0 = E.kind, a = d.v, b = JSON.parse(was), f = document.activeElement, cgk = a.cg && (!b.cg || b.cg.k !== a.cg.k) ? a.cg.k : ''; if (now === was) return; if (f && M.contains(f)) f.blur();
    if (cgk) store(CGN, [cgk, ...cgNo().filter(x => x !== cgk)].slice(0, 60)); d.v = b; d.s = was; d.uk = ''; if (!E.id) E.kind = d.kd = kd; d.rev++; if (was === d.s0 && !E.saving) d.done = d.rev; // 自動で入ったコグニを戻したら、もう自動では入れない
    E.tax = legal(); drawLeft(); grid(); fees(); head(); total(); sideLater(); keepBuf(); const e = changed(a, b); e.forEach(hot); if (e.length === 1 && e[0].focus && e[0].matches('input,textarea,select')) e[0].focus({preventScroll: true}); return () => turn(d, now, k0);
  }
  /** 変わったところの欄 */
  function changed(a, b) {
    const q = s => M.querySelector(s), e = VF.filter(k => S(a[k]) !== S(b[k])).map(k => q(`[data-v="${k}"]`));
    [['lines', LN, 'l'], ['fees', ['n', 't', 'v'], 'x']].forEach(([w, K, t]) => { const x = a[w], y = b[w], n = Math.min(x.length, y.length); let i = 0, j = 0; while (i < n && J(x[i]) === J(y[i])) i++; while (j < n - i && J(x[x.length - 1 - j]) === J(y[y.length - 1 - j])) j++; const m = Math.max(y.length - i - j, x.length - i - j ? 1 : 0); for (let r = i; r < i + m; r++) { const ks = K.filter(k => S((x[r] || {})[k]) !== S((y[r] || {})[k])), c = q(`[data-r="${r}"][data-${t}="${m === 1 && ks.length ? ks[0] : 'n'}"]`); if (c) e.push(m === 1 && ks.length === 1 ? c : c.parentNode); } });
    return e.filter(Boolean);
  }
  /** 伝票の画面の、担当・区分・予定・メモ（管理表の案件に入る。番号がまだ無い伝票では、この画面が覚えておく） */
  const eGet = k => { const j = job(); return j ? (k === 'g' ? j.g.slice() : S(j[k])) : k === 'g' ? (E.kind ? [E.kind] : []) : S(E[k]); };
  function eSet(k, x) { const j = job(), was = eGet(k); if (J(was) === J(x)) return was; if (j) { j[k] = x; put('deskSet', [j.id, {[k]: x}]); } else if (k === 'g') { E.kind = x[0] || ''; if (cur()) cur().kd = E.kind; } else E[k] = x; if (E.tab === 'work' || (E.tab === 'est' && k === 't')) sideLater(); return was; }
  const eTurn = (k, x) => () => { const was = eSet(k, x); if (J(was) === J(x)) return; if (E.tab === 'work') drawSlip(); else drawLeft(); hot(M.querySelector(`[data-e="${k}"]`)); return eTurn(k, was); };
  function eLog(k, was) { const d = cur(); if (E.tab !== 'work' && d) d.uk = ''; const h = hist(); if (h) h.add(eTurn(k, was), k === 'g' ? '' : 'e' + k); }

  // --- 車・お客様、入金、車検の案内 ---
  const here = k => !E && page() === k, redraw = () => { if (!E && !typing()) render(); };
  /** 車のページで、その案件を開いて見せる */
  function seeJob(id, k) { if (!here('') || !carOf[id]) return; const a = document.activeElement; if (a && M.contains(a) && a.id !== 'q') a.blur(); U.car = carOf[id].key; U.job = id; U.tab = 'his'; drawCars(); if (k) hot(M.querySelector(`[data-j="${k}"]`)); }
  const jobBack = (id, o) => () => { const j = byJob[id], was = {}; if (!j) return; Object.keys(o).forEach(k => was[k] = k === 'g' ? (j.g || []).slice() : S(j[k])); if (J(was) === J(o)) return; Object.assign(j, o); setJob(j, o).then(redraw); seeJob(id, Object.keys(o)[0]); return jobBack(id, was); };
  /** 進み具合・請求なし: 管理表の表と同じ形で戻す */
  const gridBack = e => async () => { const r = await T1.turn(e), o = r && (r.h[0] || r.kill[0]); if (!r) return r; if (o) seeJob(o.id); return gridBack(r); };
  const askGone = (id, m) => async () => { if (!byJob[id]) return; if (!await ask(`${id}　${m} の受付を取り消しますか？`, [['もどる', null], ['取り消す', 1, 'go']])) return null; await chain2; if (!await put('deskGone', [id], id + ' を取り消しました')) return false; redraw(); return askBack(id, m); };
  const askBack = (id, m) => async () => { const r = await put('deskBack', [id], id + ' を戻しました'); if (!r) return false; if (r.back !== id) toast(id + ' は使われていたので、' + r.back + ' で戻しました'); if (here('')) seeJob(r.back); else redraw(); return askGone(r.back, m); };
  const vals = (c, L) => { const o = {}; L.forEach(a => o[a[0]] = S(c[a[0]])); o.c = who(c.c); return o; }, diffO = (a, b) => { const o = {}; Object.keys(b).forEach(k => { if (S(a[k]) !== S(b[k])) o[k] = S(a[k]); }); return o; };
  /** 車両台帳の1台: o の欄だけ前の値にする */
  const carBack = (no, o) => () => { const c = cars.find(x => x.row && nk(x.no) === nk(no)); if (!c) return; const now = vals(c, CARF), to = {...now, ...o}, was = diffO(now, o); if (!Object.keys(was).length) return; const n0 = c.no; Object.assign(c, o); put('deskCar', [c.row, n0, to], here('due') ? '' : '元に戻しました').then(r => { if (!r) index(); if (!E && (here('due') || here(''))) render(); }); if (here('')) { U.car = c.key; U.tab = 'car'; drawCars(); Object.keys(o).forEach(k => hot($('f_' + k))); } else if (here('due')) { drawDue(); hot(M.querySelector(`[data-sta="${c.key}"]`)); } return carBack(to.no, was); };
  const cliBack = (nm, o) => async () => { const l = cli(nm); if (!l) return; const now = vals(l, CLIF), to = {...now, ...o}, was = diffO(now, o); if (!Object.keys(was).length) return; if (!await put('deskCli', [l.row, l.c, to], '元に戻しました')) return false; const c = here('') && cars.find(x => nk(x.c) === nk(to.c)); if (c) { if (nk((theCar() || {}).c) !== nk(to.c)) U.car = c.key; U.tab = 'cli'; drawCars(); Object.keys(o).forEach(k => hot($('f_' + k))); } return cliBack(to.c, was); };
  /** 足した車・お客様を消す。new: そのとき台帳に増えたお客様の名前 */
  const madeBack = (k, o, nw) => async () => { const c = k === 'car' ? cars.find(x => x.row && nk(x.no) === nk(o.no)) : cli(o.c); if (!c) return; if (k === 'car' && c.jobs.length && !await ask(`${c.no} を車両台帳から消しますか？`, [['もどる', null], ['消す', 1, 'go']])) return null; if (!await put('deskDrop', [k, c.row, k === 'car' ? c.no : c.c], '消しました')) return false; const l = nw && cli(nw); if (l && !cars.some(x => nk(x.c) === nk(nw)) && !D.jobs.some(j => nk(j.c) === nk(nw))) await put('deskDrop', ['cli', l.row, l.c]); if (here('')) { if (k === 'car') U.car = U.job = ''; drawCars(); } return () => madeAgain(k, o, nw); };
  const madeAgain = async (k, o, nw) => { if (!await put(k === 'car' ? 'deskCar' : 'deskCli', [0, '', o], '戻しました')) return false; const c = k === 'car' && cars.find(x => x.row && nk(x.no) === nk(o.no)); if (here('')) { if (c) { U.car = c.key; U.tab = 'car'; U.chip = 'all'; } drawCars(); } return madeBack(k, o, nw); };
  /** 台帳の用紙（まだ保存していない欄） */
  const fldBack = (f, k, v) => Object.assign(() => { const t = f.querySelector(`[data-f="${k}"]`), was = t.value; if (was === v) return; t.value = t._v = v; dirtyF(f); hot(t); return fldBack(f, k, was); }, {of: f, live: () => f.isConnected});
  function dirtyF(f) { const y = [...f.querySelectorAll('[data-f]')].some(t => t.matches('select') ? t.selectedIndex !== Math.max(0, [...t.options].findIndex(o => o.defaultSelected)) : t.value !== t.defaultValue); f.classList.toggle('dirty', y); f.querySelector('.go').disabled = !y; }
  /** 入金: 記録を取り消す（書いた中身は用紙に戻す）・もう一度記録する */
  const payOff = L => async () => { const a = L.filter(p => D.pay.some(x => x.key === p.key)); if (!a.length) return; for (const p of a) if (!await put('deskUnpay', [p.key])) return false; toast('入金の記録を取り消しました'); P.sel = {}; a.forEach(p => { if (byJob[p.id]) P.sel[p.id] = S(p.y); P.d = p.d; P.k = p.k; P.x = p.x; }); if (here('pay')) drawPay(); return payOn(a); };
  const payOn = L => async () => { if (!await put('deskPay', [L.map(p => ({id: p.id, d: p.d, k: p.k, y: p.y, x: p.x, key: p.key}))], '入金の記録を戻しました')) return false; L.forEach(p => delete P.sel[p.id]); if (!Object.keys(P.sel).length) P.x = ''; if (here('pay')) { drawPay(); hot((M.querySelector(`[data-un="${L[0].key}"]`) || M).closest('tr')); } return payOff(L); };

  // ===== 画面の行き来 =====
  let E = null, hash = null, skip = false, from = ''; // E: 書いている伝票
  const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
  async function route() {
    if (skip) { skip = false; return; } lost = null; const h = decodeURIComponent(location.hash.slice(1)), a = h.split('/');
    if (E && !(a[0] === 'slip' && a[1] === E.id)) { if (!await leave()) { skip = true; location.hash = hash; return; } E = null; }
    hash = h; sug(null); if (plus && h !== 'slip/' + plus.id + '/est') plus = null; if (!/^(slip|new)$/.test(a[0])) from = h; if (a[0] === 'slip' && (!E || E.id !== a[1])) open_(a[1], a[2] || 'est'); else if (a[0] === 'new') open_('', a[1] || 'est', a[2]); else if (a[0] === 'slip' && a[2] && E.tab !== a[2]) tab(a[2]);
    if (D) { bar(); render(); }
  }
  function render() { if (!D) return; late = false; const h = location.hash.slice(1).split('/')[0]; if (!E && h === 'grid') { T1.draw(); return Why.place(); } T1.off(); Why.close(); if (E) return drawSlip(); if (h === 'pay') return drawPay(); if (h === 'due') return drawDue(); if (h === 'sales') return drawSales(); if (h === 'price') return T2.draw(); if (h === 'list') return T3.draw(); drawCars(); }
  addEventListener('hashchange', route);
  function login(t) {
    const w = /未承認/.test(t); store(KEEP, null); D = null; E = null; $('bar').innerHTML = '<div class="logo"><small>（株）</small><b>ライヴヘリテージ</b>管理システム</div>';
    M.innerHTML = `<form class="lg"><h1>${w ? '承認待ちです' : '利用申請'}</h1>${w ? '<p>管理表の「利用者」で許可すると使えます。</p>' : '<div class="fr"><label for="nm">名前</label><input class="fi" id="nm" autocomplete="name"></div>'}<div class="sv"><button class="bt go">${w ? 'もう一度ひらく' : '利用申請する'}</button></div></form>`;
    M.firstChild.onsubmit = async e => { e.preventDefault(); if (w) { M.innerHTML = '<div class="ld">読み込んでいます…</div>'; return load(); } const n = $('nm').value.trim(); if (!n) return toast('名前を入れてください', true); try { await api('requestAccess', [n]); login('未承認'); } catch (x) { toast(x.message, true); } };
  }

  // ===== 車・お客様 =====
  const U = {q: '', chip: 'on', car: '', job: '', tab: 'his'};
  function drawCars() {
    const buf = store(BUF); if (!$('q')) {
      M.innerHTML = `<div class="cars"><aside><div class="find"><input class="fi" id="q" placeholder="番号・車名・お客様・電話" autocomplete="off" spellcheck="false"></div><div class="chips" id="chips"></div><div id="bf"></div><div class="list" id="list"></div><div class="find"><button type="button" class="bt" style="flex:1" data-c="newcar">＋ 車とお客様を登録</button></div></aside><section id="car"></section></div>`;
      $('q').value = U.q; $('q').oninput = e => { U.q = e.target.value; drawList(1); }; $('q').onkeydown = e => { if (e.isComposing || e.keyCode === 229) return; const r = [...$('list').querySelectorAll('.rw')], i = r.findIndex(x => x.classList.contains('on')); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = r[Math.max(0, Math.min(r.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) pick(n); } else if (e.key === 'Enter' && r.length) { const n = r[i < 0 ? 0 : i]; pick(n); } };
      if (innerWidth > 820) $('q').focus();
    }
    $('chips').innerHTML = CHIP.map(a => `<button type="button" class="chip${!U.q && U.chip === a[0] ? ' on' : ''}" data-chip="${a[0]}">${a[1]}<b>${a[0] === 'all' ? cars.length : D.jobs.filter(IS[a[0]]).length}</b></button>`).join('');
    $('bf').innerHTML = buf ? `<div class="bf"><span>保存していない${buf.tab === 'inv' ? '請求書' : '見積書'}：${esc([buf.id, buf.v.car].filter(Boolean).join('　'))}</span><button type="button" class="bt sm go" data-c="bufo">ひらく</button><button type="button" class="bt sm" data-c="bufx">消す</button></div>` : '';
    drawList(); drawCar();
  }
  function rowsOf() {
    if (U.q.trim()) { const w = U.q.normalize('NFKC').trim().split(/\s+/).map(fold).filter(Boolean), n = /^\d{1,4}$/.test(w[0] || '') && w.length === 1 ? Number(w[0]) : null, a = cars.filter(c => w.every(x => c.f.includes(x))); return (n === null ? a : a.sort((x, y) => (tail(y.no) === n) - (tail(x.no) === n))).map(c => [c, c.jobs[0]]); }
    if (U.chip === 'all') return cars.map(c => [c, null]); return D.jobs.filter(IS[U.chip]).map(j => [carOf[j.id], j]);
  }
  function drawList(top) {
    const a = rowsOf(), n = 250; if ((top ? !a.some(x => x[0].key === U.car && (!x[1] || !byJob[U.job] || x[1].id === U.job)) : !theCar()) && a.length && U.car !== 'new') { U.car = a[0][0].key; U.job = a[0][1] && !U.q ? a[0][1].id : ''; drawCar(); }
    $('list').innerHTML = (a.length ? '' : `<div class="none">${U.q ? '見つかりません' : 'ありません'}</div>`) + a.slice(0, n).map(([c, j]) => `<button type="button" class="rw${c.key === U.car && (!j || !byJob[U.job] || U.q || j.id === U.job) ? ' on' : ''}" data-car="${esc(c.key)}" data-job="${j && !U.q ? esc(j.id) : ''}">${pl(c.no)}<span class="tx"><div class="t1">${esc(c.m || (j && j.m) || '（車名なし）')}</div><div class="t2">${esc(who(c.c))}${j && !U.q && j.q ? '　' + esc(j.q) : ''}</div></span><span class="ed">${j ? sb(j) + '<br>' + (U.chip === 'due' && !U.q ? yen(rest(j)) + '円' : esc(j.ce && IS.on(j) ? md(j.ce) + ' 完成' : md(day0(j)))) : c.sk ? '車検<br>' + esc(sl(c.sk).slice(2)) : ''}</span></button>`).join('') + (a.length > n ? `<div class="none">ほか ${a.length - n}台</div>` : '');
  }
  function pick(r) { U.car = r.dataset.car; U.job = r.dataset.job || ''; if (U.tab !== 'his') U.tab = 'his'; drawList(); drawCar(); const s = $('list').querySelector('.rw.on'); if (s) s.scrollIntoView({block: 'nearest'}); $('car').scrollTop = 0; document.querySelector('.cars').classList.add('v'); }
  const blankCar = () => ({row: 0, no: '', mk: '', m: '', c: '', vin: '', fr: '', sk: '', km: '', st: '', x: '', ty: '', ts: '', rb: '', wt: '', gw: '', eco: '', key: 'new', jobs: []}), theCar = () => U.car === 'new' ? blankCar() : cars.find(c => c.key === U.car);
  const docSt = (id, k) => { const o = D.docs[id] || {}; return k === 'est' ? (o.de ? 'h' : o.est ? 'f' : '') : o.di ? 'h' : o.inv ? 'f' : ''; };
  function drawCar() {
    const c = theCar(), e = $('car'); if (!e) return; if (!c) { e.innerHTML = ''; return; } const l = cli(c.c) || {}, nw = c.key === 'new', T = nw ? [['car', '車とお客様']] : [['his', '整備履歴'], ['pic', '写真'], ['car', '車の情報'], ['cli', 'お客様']]; if (nw) U.tab = 'car';
    e.innerHTML = `<div class="hd">${pl(c.no)}<div class="nm"><h1>${esc(nw ? '新しい車' : c.m || '（車名なし）')}</h1><div class="in">${c.c ? `<b>${esc(sama(c.c, l.k))}</b>` : ''}${l.tel ? `<span>${esc(l.tel)}</span>` : ''}${[c.ty, c.fr, c.km ? money(c.km) + ' Km' : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}${skT(c)}</div></div>${nw ? '' : `<div class="ac"><button type="button" class="bt" data-c="add">受付</button><button type="button" class="bt go" data-c="est">見積書をつくる</button></div>`}</div>
      <div class="tabs">${T.map(t => `<button type="button" data-tab="${t[0]}" class="${U.tab === t[0] ? 'on' : ''}">${t[1]}${t[0] === 'his' ? '（' + (c.jobs.length + oldOf(c).length) + '）' : t[0] === 'pic' && Pic.count(c) ? '（' + Pic.count(c) + '）' : ''}</button>`).join('')}</div>${U.tab === 'his' ? his(c) : U.tab === 'pic' ? Pic.page(c) : U.tab === 'car' ? carForm(c) : cliForm(c)}`; Pic.need();
  }
  function his(c) {
    const a = c.jobs.map(j => { const o = j.id === U.job; return [day0(j), `<tr class="jb${o ? ' on' : ''}" data-job="${esc(j.id)}">${jobTd(j)}</tr>${o ? `<tr class="ex"><td colspan="8">${jobForm(j)}</td></tr>` : ''}`]; }).concat(oldOf(c).map(g => { const k = 'g' + old.indexOf(g), o = k === U.job; return [S(g.v.d), `<tr class="jb${o ? ' on' : ''}" data-job="${k}"><td>${esc(md(g.v.d))}</td><td>GATCH</td><td>${kb(g.g)}</td><td class="q">${esc(g.v.lines.concat(g.v.ti || []).map(x => S(x.n) + S(x.w)).slice(0, 5).join('、'))}</td><td></td><td><span class="sb">${esc(g.no)}</span></td><td class="r">${g.t ? yen(g.t) : ''}</td><td></td></tr>${o ? `<tr class="ex"><td colspan="8">${linesT(g.v, {total: g.t})}</td></tr>` : ''}`]; }));
    return a.length ? `<div class="card hs"><table><thead><tr><th>日付</th><th>番号</th><th>区分</th><th>内容</th><th>担当</th><th>進み</th><th class="r">金額</th><th></th></tr></thead><tbody>${a.sort((x, y) => x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : 0).map(x => x[1]).join('')}</tbody></table></div>` : '<div class="card none">まだありません</div>';
  }
  function jobTd(j) {
    const b = (k, t) => `<button type="button" class="${docSt(j.id, k)}" data-go="${k}">${t}</button>`, p = did(j, '入金');
    return `<td>${esc(md(day0(j)))}</td><td>${esc(j.id)}</td><td>${kb(j.g)}</td><td class="q">${esc(j.q || j.w)}</td><td>${wh(j.t)}</td><td>${sb(j)}</td><td class="r">${j.y ? yen(j.y) : ''}</td><td><span class="db">${b('est', '見積書')}<button type="button" data-go="work">指示書</button>${b('inv', '請求書')}${none(j) ? '<button type="button" class="p" data-nb>請求なし</button>' : `<button type="button" class="${p ? 'p' : paid(j.id) ? 'h' : ''}" data-go="pay">${p ? '入金済' : '入金'}</button>`}</span></td>`;
  }
  /** 案件の欄を書き換えたとき: 書いている欄はそのままで、見出しの行と左の一覧だけ直す */
  const rowSync = j => { const r = document.querySelector('tr.jb.on'); if (r && r.dataset.job === j.id) r.innerHTML = jobTd(j); drawList(); };
  /** GATCH に残っていた伝票のうち、この車のもの */
  const oldOf = c => { const p = tail(c.no); return p === null ? [] : old.filter(o => !oldId[o.id] && (K.plate(o.car) && K.plate(c.no) ? fold(o.car) === fold(c.no) : tail(o.car) === p && like(o.m, c.m))); };
  const docOf = id => { const o = D.docs[id] || {}, x = [o.di, o.inv, o.de, o.est].find(d => d && d.v); try { return x ? JSON.parse(x.v) : oldId[id] ? oldId[id].v : null; } catch (e) { return null; } };
  function jobForm(j) {
    const v = docOf(j.id), r = v && calc(v), f = (n, l, h) => `<label class="${/textarea/.test(h) ? 'tp' : ''}" for="j_${n}">${l}</label>${h}`;
    return `<div class="g"><div class="fr">${f('t', '担当', `<select class="fi" id="j_t" data-j="t"><option></option>${opt(D.staff.concat(j.t && !D.staff.includes(j.t) ? [j.t] : []), j.t)}</select>`)}<span class="lb">区分</span><span class="tg" data-j="g">${D.kinds.map(x => `<button type="button" class="${(j.g || []).includes(x) ? 'on' : ''}">${esc(x)}</button>`).join('')}</span>
      ${f('q', '内容', `<input class="fi" id="j_q" data-j="q" value="${esc(j.q)}">`)}${f('w', '作業・部品', `<textarea class="fi" id="j_w" data-j="w" rows="3">${esc(j.w)}</textarea>`)}${f('ie', '入庫予定', `<input class="fi" type="date" id="j_ie" data-j="ie" value="${esc(j.ie)}">`)}${f('ce', '完成予定', `<span class="two"><input class="fi" type="date" id="j_ce" data-j="ce" value="${esc(j.ce)}"><input class="fi" type="time" data-j="ct" value="${esc(j.ct)}"></span>`)}${f('oe', '納車予定', `<input class="fi" type="date" id="j_oe" data-j="oe" value="${esc(j.oe)}">`)}${f('x', 'メモ', `<textarea class="fi" id="j_x" data-j="x" rows="2">${esc(j.x)}</textarea>`)}</div>
      <div><div class="steps">${D.steps.map((s, i) => `<button type="button" class="${j.k[i] === '1' ? 'on' : ''}" data-st="${esc(s)}">${esc(s)}<small>${esc(md(j.dt[i]))}</small></button>`).join('')}</div>${T1.nbOk(j) && !none(j) ? '<div class="nb"><button type="button" class="bt sm" data-nb>請求なし</button></div>' : ''}${v && !v.cars ? linesT(v, r) : ''}</div></div>${Pic.strip(j.id)}`;
  }
  const linesT = (v, r) => `<table class="mini"><thead><tr><th>項目</th><th>方法</th><th class="r">数量</th><th class="r">部品</th><th class="r">工賃</th></tr></thead><tbody>${(v.lines || []).filter(K.used).map(l => `<tr><td>${esc(l.n)}</td><td>${esc(l.w)}</td><td class="r">${num(l.p) ? esc(l.q || '1') : ''}</td><td class="r">${K.part(l) ? yen(K.part(l)) : ''}</td><td class="r">${num(l.l) ? yen(num(l.l)) : ''}</td></tr>`).join('')}${['tx', 'ti', 'nt'].flatMap(k => v[k] || []).filter(f => num(f.v)).map(f => `<tr><td colspan="4">${esc(f.n)}</td><td class="r">${yen(num(f.v))}</td></tr>`).join('')}${num(v.disc) ? `<tr><td colspan="4">値引き</td><td class="r">−${yen(num(v.disc))}</td></tr>` : ''}<tr><td colspan="4"><b>合計（税込）</b></td><td class="r"><b>${yen(r.total)}</b></td></tr></tbody></table>`;
  const F = (o, a) => a.map(([k, l, t, x]) => `<div class="fr"><label class="${t === 'area' ? 'tp' : ''}" for="f_${k}">${l}</label>${t === 'area' ? `<textarea class="fi" id="f_${k}" data-f="${k}" rows="2">${esc(o[k])}</textarea>` : Array.isArray(t) ? `<select class="fi" id="f_${k}" data-f="${k}">${opt(t.includes(o[k]) ? t : t.concat(o[k]), o[k])}</select>` : t === 'km' || t === 'kg' ? `<span class="sfx" data-s="${t === 'km' ? 'Km' : 'kg'}"><input class="fi r n" id="f_${k}" data-f="${k}" inputmode="numeric" value="${esc(money(S(o[k]).replace(/kg|km/i, '')))}"></span>` : `<input class="fi" id="f_${k}" data-f="${k}" ${t === 'date' ? 'type="date"' : ''} ${x || ''} value="${esc(o[k])}" autocomplete="off">`}</div>`).join('');
  const CARF = [['no', '登録番号'], ['c', 'お客様'], ['m', '車名'], ['mk', 'メーカー'], ['fr', '初度登録'], ['vin', '車台番号'], ['ty', '型式'], ['ts', '型式指定番号'], ['rb', '類別区分番号'], ['wt', '車両重量', 'kg'], ['gw', '車両総重量', 'kg'], ['eco', '重量税区分', ['', ...K.EKU]], ['km', '走行距離', 'km'], ['sk', '車検満了日', 'date'], ['st', '車検の案内', null], ['x', 'メモ', 'area']];
  const CLIF = [['c', '名前'], ['k', '敬称', ['様', '御中', 'さん', '殿']], ['z', '郵便番号'], ['a', '住所'], ['tel', '電話番号'], ['mail', 'メール'], ['from', 'きっかけ'], ['x', 'メモ', 'area']];
  const carForm = c => `<form class="card" data-form="car"><div class="f2">${F({...c, c: who(c.c)}, CARF.map(a => a[0] === 'st' ? [a[0], a[1], D.carst] : a))}</div><div class="sv"><button class="bt go" disabled>保存</button></div></form>`;
  function cliForm(c) {
    const l = cli(c.c) || {row: 0, c: who(c.c), k: '様', z: '', a: '', tel: '', mail: '', from: '', x: ''}, a = cars.filter(x => nk(x.c) && nk(x.c) === nk(c.c)), js = D.jobs.filter(j => nk(j.c) === nk(c.c)), due = js.filter(IS.due).reduce((t, j) => t + rest(j), 0), tot = js.filter(j => did(j, '請求') || did(j, '入金')).reduce((t, j) => t + (j.y || 0), 0);
    return `<form class="card" data-form="cli"><div class="f2">${F({...l, c: who(l.c)}, CLIF)}</div><div class="sv"><button class="bt go" disabled>保存</button></div></form><div class="card" style="margin-top:14px"><table><thead><tr><th></th><th>車名</th><th>登録番号</th><th>車検満了日</th><th class="r">整備</th></tr></thead><tbody>${a.map(x => `<tr class="jb" data-to="${esc(x.key)}" style="cursor:pointer"><td style="width:90px">${pl(x.no)}</td><td>${esc(x.m)}</td><td>${esc(x.no)}</td><td>${skT(x).replace('車検 ', '')}</td><td class="r">${x.jobs.length}回</td></tr>`).join('')}</tbody></table><div class="sum"><span>これまでの請求</span><b>${yen(tot)}円</b></div>${due ? `<div class="sum" style="border:0;margin-top:0;padding:0"><span>入金待ち</span><b style="color:var(--red)">${yen(due)}円</b></div>` : ''}</div>`;
  }
  M.addEventListener('click', async e => {
    if (E) return; const q = s => e.target.closest(s); let b;
    if (b = q('[data-chip]')) { U.chip = b.dataset.chip; U.q = ''; $('q').value = ''; U.car = U.job = ''; drawCars(); $('list').scrollTop = 0; return; }
    if (b = q('.rw')) return pick(b); if (b = q('[data-tab]')) { U.tab = b.dataset.tab; return drawCar(); } if (b = q('[data-to]')) { U.car = b.dataset.to; U.job = ''; U.tab = 'his'; drawList(); return drawCar(); }
    if (b = q('[data-nb]')) { const r = b.closest('tr'), st = []; return T1.nobill(r.dataset.job || U.job, st).then(ok => { if (st[0]) HS[''].add(gridBack(st[0])); if (ok && !E && $('car')) drawCars(); }); }
    if (b = q('[data-go]')) { const id = b.closest('tr').dataset.job; return go(b.dataset.go === 'pay' ? 'pay/' + id : 'slip/' + id + '/' + b.dataset.go); }
    if (b = q('[data-st]')) return step(byJob[U.job], b.dataset.st); if (b = q('.tg[data-j] button')) { const j = byJob[U.job], x = b.textContent, g = D.kinds.filter(k => (j.g.includes(k)) !== (k === x)); HS[''].add(jobBack(j.id, {g: j.g.slice()})); j.g = g; b.classList.toggle('on'); rowSync(j); return setJob(j, {g}); }
    if (b = q('[data-c]')) { const c = theCar(), u = store(BUF); if (b.dataset.c === 'bufx') { const sw = v => () => { const w = store(BUF); if (v && w) return; store(BUF, v); drawCars(); hot(M.querySelector('.bf')); return sw(w); }; HS[''].add(sw(u)); store(BUF, null); return drawCars(); } if (b.dataset.c === 'bufo') return go(u.id ? 'slip/' + u.id + '/' + u.tab : 'new/' + u.tab + (u.car ? '/' + u.car : '')); if (b.dataset.c === 'newcar') { U.car = 'new'; U.job = ''; drawList(); drawCar(); document.querySelector('.cars').classList.add('v'); return $('f_no').focus(); } if (b.dataset.c === 'add') return recept(c); if (b.dataset.c === 'est') return newEst(c); }
    if (b = q('tr.jb[data-job]')) { U.job = U.job === b.dataset.job ? '' : b.dataset.job; return drawCar(); }
  });
  M.addEventListener('change', e => {
    if (E) return; const t = e.target; if (t.dataset.j && t.dataset.j !== 'g') { const j = byJob[U.job], k = t.dataset.j; if (j) { if (S(j[k]) !== t.value) HS[''].add(jobBack(j.id, {[k]: S(j[k])}), j.id + k); j[k] = t.value; rowSync(j); setJob(j, {[k]: t.value}); } }
    const f = t.dataset.f && t.closest('form[data-form]'), was = t._w === undefined ? t.defaultValue : t._w; if (f && was !== undefined && was !== t.value) HS[''].add(fldBack(f, t.dataset.f, was), f.dataset.form + t.dataset.f);
  });
  M.addEventListener('input', e => {
    if (E) return; const t = e.target, f = t.closest('form[data-form]'); if (!f) return; dirtyF(f);
    if (t.id === 'f_c' && f.dataset.form === 'car') cliSug(t, c => { t.value = who(c.c); t.dispatchEvent(new Event('change', {bubbles: true})); dirtyF(f); });
  });
  const setJob = (j, o) => put('deskSet', [j.id, o]);
  M.addEventListener('submit', async e => {
    const f = e.target; if (!f.dataset.form) return; e.preventDefault(); const c = theCar(), o = {}; f.querySelectorAll('[data-f]').forEach(i => o[i.dataset.f] = i.classList.contains('n') ? S(i.value).replace(/,/g, '').trim() : i.value.trim()); const b = f.querySelector('.go'); b.disabled = true; let r; const l0 = cli(c.c), was = f.dataset.form === 'car' ? (c.row ? diffO(vals(c, CARF), o) : null) : l0 ? diffO(vals(l0, CLIF), o) : null, nw = o.c && !cli(o.c) ? o.c : '';
    if (f.dataset.form === 'car') r = await put('deskCar', [c.row, c.row ? c.no : '', o], '保存しました'); else { const l = cli(c.c); r = await put('deskCli', [l ? l.row : 0, l ? l.c : '', o], '保存しました'); }
    if (!r) { b.disabled = false; return; } f.classList.remove('dirty'); HS[''].cut(f); if (!was) HS[''].add(madeBack(f.dataset.form, o, f.dataset.form === 'car' ? nw : '')); else if (Object.keys(was).length) HS[''].add(f.dataset.form === 'car' ? carBack(o.no, was) : cliBack(o.c, was)); const h = f.dataset.form === 'car' ? cars.find(x => x.row && nk(x.no) === nk(o.no)) : c; if (h) U.car = h.key; if (c.key === 'new') { U.q = $('q').value = ''; U.chip = 'all'; U.job = ''; } drawCars();
  });
  async function step(j, s) {
    const i = ST(s), last = j.k.lastIndexOf('1'); let m = true; if (j.k[i] === '1') { if (i === last) m = false; else { if (!await ask(`「${s}」まで戻しますか？`, [['もどる', null], ['戻す', 1, 'go']])) return; m = 'back'; } }
    const b4 = T1.snap(j), k = j.k.split(''); D.steps.forEach((x, n) => { if (m === true ? n <= i && k[n] === '0' : false) { k[n] = '1'; j.dt[n] = D.today; } if (m === true ? false : m === 'back' ? n > i : n >= i) { k[n] = '0'; j.dt[n] = ''; } }); j.k = k.join(''); const df = T1.diff(j.id, b4, T1.snap(j)); if (df.h.length) HS[''].add(gridBack(df)); drawCars(); await put('deskStep', [j.id, s, m]); if (!E && !typing()) render();
  }
  /** 受付: 管理表に1行足す（フォルダと台帳は、番号が出たあとに作る） */
  async function recept(c) {
    const a = await ask(`受付　${c.m}`, [['もどる', null], ['受付する', 1, 'go']], `<div class="fr" style="width:420px"><span class="lb">区分</span><span class="tg">${D.kinds.map(x => `<button type="button" data-w="g_${esc(x)}">${esc(x)}</button>`).join('')}</span><label>内容</label><input class="fi" data-w="q"><label>担当</label><select class="fi" data-w="t"><option></option>${opt(D.staff, '')}</select><span class="lb">入庫</span><span class="tg" data-one><button type="button" class="on" data-w="now">いま入庫</button><button type="button" data-w="wait">予約</button></span><label>入庫予定</label><input class="fi" type="date" data-w="ie"><label class="tp">メモ</label><textarea class="fi" data-w="x" rows="2"></textarea></div>`); if (!a) return;
    const f = a.f, n = S(c.no).normalize('NFKC').replace(/[-‐―ー−・.\s]/g, '').match(/(\d{1,4})$/), wait = f.wait === '1' || !!f.ie; const r = await put('deskAdd', [{c: who(c.c), n: n ? n[1] : S(c.no), m: c.m, q: f.q, t: f.t, x: f.x, g: D.kinds.filter(x => f['g_' + x] === '1'), inNow: !wait, ie: f.ie, key: rnd()}], '受付しました'); if (!r) return; (HS[page()] || HS['']).add(askGone(r.id, c.m));
    U.job = r.id; U.car = carOf[r.id].key; U.chip = wait ? 'wait' : 'on'; U.q = ''; U.tab = 'his'; if ($('q')) $('q').value = ''; if (!E) render(); after(r.id, null);
  }
  async function newEst(c) {
    const j = c.jobs.find(j => !did(j, '納車') && !did(j, '請求')); if (j) { const a = await ask('どちらに書きますか？', [['もどる', null], ['新しい番号でつくる', 'new'], [`${j.id}（${j.q || stage(j)}）の見積書`, 'job', 'go']]); if (!a) return; if (a === 'job') return go('slip/' + j.id + '/est'); }
    go('new/est/' + c.key);
  }

  // ===== 伝票を書く =====
  const LN = ['k', 'n', 'w', 'q', 'p', 'h', 'l'], VF = ['h', 'k', 'z', 'a', 'tel', 'car', 'no', 'vin', 'ty', 'ts', 'rb', 'km', 'fr', 'wt', 'eco', 'd', 'due', 'in', 'out', 'sk', 'disc', 'target', 'dep', 'note', 'rate'], FK = [['tx', '課税'], ['ti', '税込'], ['nt', '非課税']];
  const WORDS = ['取替', '交換', '調整', '点検', '脱着', '修理', '清掃', '給油', '補充', '充電', '分解', '取付', '取外', '締付', '測定', '研磨', '溶接', '加工', '板金', '塗装', 'O/H'];
  /** 保存してある中身を、この画面で書ける形にそろえる（諸費用は種類つきの1列にする） */
  function norm(v) { const o = {...v}; if (v.cars) return o; VF.forEach(k => o[k] = S(o[k])); o.k = o.k || '様'; o.lines = (v.lines || []).map(l => { const n = {}; LN.forEach(k => n[k] = S(l[k])); if (l.u) n.u = l.u; if (l.c) n.c = 1; return n; }); o.fees = FK.flatMap(a => (v[a[0]] || []).map(f => ({n: S(f.n), v: S(f.v), t: a[0], ...(f.u ? {u: f.u} : {}), ...(f.c ? {c: 1} : {})}))); return o; }
  const used = l => LN.some(k => !blank(l[k]));
  /** 保存する形に戻す: 空の行を除き、数字は区切りなしにする */
  function pack(v) {
    if (v.cars) return v; const o = JSON.parse(JSON.stringify(v)), nn = x => blank(x) ? '' : isFinite(Number(S(x).normalize('NFKC').replace(/[,¥\s]/g, ''))) ? S(num(x)) : S(x).trim(); delete o.fees;
    o.lines = v.lines.filter(used).map(l => ({...l, n: l.n.trim(), w: l.w.trim(), k: l.k.trim(), q: nn(l.q), p: nn(l.p), h: nn(l.h), l: nn(l.l)})); FK.forEach(a => o[a[0]] = v.fees.filter(f => f.t === a[0] && (!blank(f.n) || !blank(f.v))).map(f => ({n: f.n.trim(), v: nn(f.v), ...(f.u ? {u: f.u} : {}), ...(f.c ? {c: 1} : {})})));
    ['km', 'disc', 'target', 'dep', 'rate'].forEach(k => o[k] = nn(o[k])); o.h = who(o.h.trim()); o.cat = o.lines.some(l => /^\s*車検/.test(l.n)) ? '車検' : o.cat || '一般整備'; return o;
  }
  function docIn(id, k) { const o = D.docs[id] || {}, d = k === 'est' ? o.de : o.di, s = k === 'est' ? o.est : o.inv, c = d || s; if (!c) return null; if (!c.v) return {need: 1}; const v = norm(JSON.parse(c.v)); if (!v.cars && blank(v.rate)) v.rate = S(D.price.rate); return {v, base: mark(c.v), src: d ? 'draft' : 'saved', at: c.at, rev: 0, done: 0}; }
  /** 新しい伝票の最初の形: 台帳の車とお客様、管理表の内容から */
  function fresh(j, c, est) {
    c = c || blankCar(); const l = cli(j ? j.c : c.c) || cli(c.c) || {}, T = D.today, no = c.no || (j ? j.n : ''), g = j ? j.g : [], v = {h: who(l.c || (j ? j.c : c.c)), k: l.k, z: l.z, a: l.a, tel: l.tel, car: (j && j.m) || c.m, no, vin: c.vin, ty: c.ty, ts: c.ts, rb: c.rb, km: '', fr: c.fr, wt: K.cargo(no) ? c.gw : c.wt, eco: c.eco || (K.hybrid(c.ty) ? K.EKU[1] : ''), d: T, due: est ? addM(T, 3) : '', in: j ? on(j, '入庫') : '', out: j && !est ? on(j, '納車') : '', sk: g.includes('車検') ? '' : c.sk, rate: D.price.rate, tx: [], ti: [], nt: []};
    v.lines = j ? S(j.w || j.q).split(/[\n、]+/).map(x => x.trim()).filter(x => x && x !== '車検').map(x => { const a = cut(x); return {n: a[0], w: a[1]}; }) : []; if (g.includes('車検')) v.cat = '車検'; return norm(v);
  }
  const cur = () => E.tab === 'inv' ? E.inv : E.est || E.inv, dirty = () => !!E && ['est', 'inv'].some(k => E[k] && E[k].rev !== E[k].done), job = () => byJob[E.id] || null, theC = () => (E.id && carOf[E.id]) || cars.find(c => c.key === E.car) || null;
  function open_(id, t, car) { E = {id: id || '', tab: t, car: car || '', key: rnd(), kind: '', t: '', x: '', side: 'pv', est: null, inv: null, cu: 0, ready: false, hw: Undo()}; }
  /** 伝票の中身をそろえる。まだ無いものは、見積書や案件から作る */
  async function prep() {
    const j = job(); if (E.id && !j) { if (!live) return false; toast(E.id + ' が見つかりません', true); E = null; go(''); return false; } if (!live) return false;
    let a = E.id ? docIn(E.id, 'est') : null, b = E.id ? docIn(E.id, 'inv') : null; if ((a && a.need) || (b && b.need)) { const me = E; try { const r = await api('deskOne', [E.id]), o = D.docs[E.id]; [['est', 'de', r.est], ['inv', 'di', r.inv]].forEach(x => { const d = o[x[1]] || o[x[0]]; if (d) d.v = x[2]; }); } catch (e) { toast(e.message, true); return false; } if (E !== me) return false; a = docIn(E.id, 'est'); b = docIn(E.id, 'inv'); }
    E.est = a; E.inv = b; const u = store(BUF); if (u && u.id === E.id && (E.id || u.car === E.car) && !(E[u.tab] && E[u.tab].v.cars)) { E[u.tab] = {v: norm(u.v), base: u.base, src: E[u.tab] ? E[u.tab].src : 'new', rev: 1, done: 0}; E.kind = u.kind || ''; E.t = u.t || ''; }
    if (!E.est && E.tab !== 'inv') E.est = E.inv && E.tab === 'work' ? null : {v: fresh(j, theC(), true), base: '', src: 'new', rev: 0, done: 0}; if (E.tab === 'inv' && !E.inv) copyInv(); E.ready = true; E.tax = legal(); return true;
  }
  function copyInv() { const j = job(), e = E.est, i = j ? {i: on(j, '入庫'), o: on(j, '納車'), dt: j.dt} : {dt: []}; E.inv = {v: e && !e.v.cars ? norm(fromEst(pack(e.v), i, D.today)) : fresh(j, theC(), false), base: E.inv ? E.inv.base : '', src: e ? 'copy' : 'new', rev: 0, done: 0}; }
  function tab(t) {
    if (t === E.tab) return; E.tab = t; if (t === 'inv' && (!E.inv || (E.inv.src === 'copy' && E.inv.rev === E.inv.done))) copyInv(); if (t === 'est' && !E.est) E.est = {v: fresh(job(), theC(), true), base: '', src: 'new', rev: 0, done: 0};
    E.cu = 0; E.tax = legal(); hash = E.id ? 'slip/' + E.id + '/' + t : 'new/' + t + (E.car ? '/' + E.car : ''); history.replaceState(null, '', '#' + hash); drawSlip();
  }
  const legal = () => { const d = cur(); if (!d || d.v.cars || !D.tax) return {}; const c = cars.find(x => x.row && nk(x.no) === nk(d.v.no)); return K.legal(d.v, d.v.sk || (c && c.sk) || '', D.tax, D.today, addM); };
  const stText = d => !d ? '' : d.rev !== d.done ? '未保存' : d.src === 'draft' ? '一時保存 ' + S(d.at).slice(5) : d.src === 'saved' ? 'PDF保存済み ' + S(d.at).slice(5) : d.src === 'copy' ? '見積書の写し' : '';
  async function drawSlip() {
    if (!E.ready) { M.innerHTML = '<div class="ld">読み込んでいます…</div>'; const me = E; if (!await prep() || E !== me) return; ini(E.est); ini(E.inv); if (plus && plus.id === E.id && E.tab === 'est') addWhy(); }
    ini(E.est); ini(E.inv); const d = cur(), v = d.v, j = job(), T = [['est', '見積書'], ['work', '作業指示書'], ['inv', '請求書']], tg = k => { const x = E[k]; return !x ? '' : x.src === 'saved' ? '<i>済</i>' : x.src === 'draft' ? '<i>書きかけ</i>' : ''; }, w = E.tab === 'work';
    M.innerHTML = `<div class="slip"><div class="sh"><button type="button" class="bt sm bk" data-s="back">← もどる</button><div class="id" id="sid"></div><div class="ft">${T.map(t => `<button type="button" data-s="tab" data-t="${t[0]}" class="${E.tab === t[0] ? 'on' : ''}">${t[1]}${tg(t[0])}</button>`).join('')}</div><span class="sp"></span><span class="ss" id="ss"></span><div class="ab">${E.tab === 'inv' && E.est && E.inv.src !== 'copy' && !v.cars ? '<button type="button" class="bt" data-s="copy">見積書から写し直す</button>' : ''}${E.tab === 'est' && !v.cars ? `<button type="button" class="bt gold" data-cg="b" id="cgb"></button>` : ''}${w || v.cars ? '' : '<button type="button" class="bt" data-s="hold" title="Ctrl+S">一時保存</button>'}<button type="button" class="bt go" data-s="pdf">PDFで保存</button><button type="button" class="bt" data-s="print">印刷</button>${E.tab === 'inv' && E.id && j && did(j, '請求') ? '<button type="button" class="bt" data-s="pay">入金</button>' : ''}</div></div>
      ${w ? workView() : v.cars ? '<div class="wk"><div class="pv" id="pv"></div></div>' : `<div class="sbd"><div class="lf">${leftF(d)}</div><div class="md"><div class="wb">${WORDS.map(x => `<button type="button" data-wd="${x}" tabindex="-1">${x}</button>`).join('')}</div><div class="gd" id="gd"></div><div class="bm"><div class="fe" id="fe"></div><div class="to" id="to"></div></div></div><div class="rt"><div class="tb">${[['pv', 'プレビュー'], ['set', 'セット'], ['price', '料金表'], ['past', '履歴から写す']].map(x => `<button type="button" data-side="${x[0]}" class="${E.side === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div><div class="bo" id="bo"></div></div></div>`}</div>`;
    head(); ubtn(); if (w || v.cars) return preview(true); grid(); fees(); total(); side(); if (!E.id && !E.shown && blank(v.no)) $('v_no').focus(); E.shown = 1; if (E.id && !E.cg) cgLook(); else cgAuto(); if (E.id && !E.sv) svSoon(.4);
  }
  function head() { const v = cur().v, c = theC(), e = $('sid'); if (!e) return; e.innerHTML = `${pl(v.no || (c && c.no) || '')}<div><div class="n1">${esc(v.car || (E.id ? '' : '新しい伝票'))}</div><div class="n2">${E.id ? esc(E.id) + '　' : ''}${esc(v.h ? sama(v.h, v.k) : '')}</div></div>`; const s = $('ss'), t = E.tab === 'work' ? '' : stText(cur()); s.textContent = t; s.classList.toggle('d', t === '未保存'); cgBtn(); }
  const fi = (k, l, v, o = {}) => `<label class="${o.area ? 'tp' : ''}" for="v_${k}">${l}</label>${o.s ? `<span class="sfx" data-s="${o.s}">` : ''}${o.area ? `<textarea class="fi" id="v_${k}" data-v="${k}">${esc(v[k])}</textarea>` : o.a ? `<select class="fi" id="v_${k}" data-v="${k}">${opt(o.a.includes(v[k]) ? o.a : o.a.concat(v[k]), v[k])}</select>` : `<input class="fi${o.n ? ' r n' : ''}" id="v_${k}" data-v="${k}" ${o.d ? 'type="date"' : ''} ${o.n ? 'inputmode="numeric"' : ''} value="${esc(o.n ? money(v[k]) : v[k])}" autocomplete="off" spellcheck="false">`}${o.s ? '</span>' : ''}`;
  function leftF(d) {
    const v = d.v, est = E.tab === 'est', j = job(), hl = '<div class="hl"></div>', g = j ? j.g : E.kind ? [E.kind] : [];
    return `<div class="fr"><label for="v_h">宛名</label><span class="two"><input class="fi" id="v_h" data-v="h" value="${esc(v.h)}" autocomplete="off"><select class="fi" style="width:74px;padding-left:4px" data-v="k">${opt(['様', '御中', '殿', 'さん'], v.k)}</select></span>${fi('z', '郵便番号', v)}${fi('a', '住所', v)}${fi('tel', '電話番号', v)}${hl}${est ? `<button type="button" class="bt gold" id="svb"${E.svt ? ' disabled' : ''}>${esc(E.svt || '車検証取り込み')}</button>` : ''}${fi('car', '車名', v)}${fi('no', '登録番号', v)}${fi('fr', '初度登録', v)}${fi('vin', '車台番号', v)}${fi('ty', '型式', v)}<label for="v_ts">型式指定</label><span class="two"><input class="fi" style="flex:1.15" id="v_ts" data-v="ts" value="${esc(v.ts)}" autocomplete="off"><span class="lb" style="align-self:center;white-space:nowrap">類別</span><input class="fi" style="flex:1" data-v="rb" value="${esc(v.rb)}" autocomplete="off"></span>${fi('wt', K.cargo(v.no) ? '総重量' : '車両重量', v, {n: 1, s: 'kg'})}${fi('eco', '重量税区分', v, {a: ['', ...K.EKU]})}${fi('km', '走行距離', v, {n: 1, s: 'Km'})}${hl}${fi('d', est ? '見積日' : '請求日', v, {d: 1})}${fi('due', est ? '有効期限' : '支払期限', v, {d: 1})}${est ? '' : fi('in', '入庫日', v, {d: 1}) + fi('out', '納車日', v, {d: 1})}${fi('sk', '車検満了日', v, {d: 1})}${hl}<label>担当</label><select class="fi" data-e="t"><option></option>${opt(D.staff, j ? j.t : E.t)}</select><span class="lb">区分</span><span class="tg" data-e="g">${D.kinds.map(x => `<button type="button" class="${g.includes(x) ? 'on' : ''}">${esc(x)}</button>`).join('')}</span>${fi('rate', 'レート', v, {n: 1, s: '円'})}${fi('note', '備考', v, {area: 1})}</div>`;
  }
  const NC = {q: 1, p: 1, h: 1, l: 1}, rowsN = () => Math.max(cur().v.lines.length + 1, 14);
  const delX = (l, i) => used(l) ? `<button type="button" class="x" data-s="del" data-r="${i}" tabindex="-1" aria-label="行を消す">×</button>` : '<span></span>';
  /** 明細の表。行を足す・消す・動かすときだけ描き直す（書いている途中の文字を消さないため） */
  function grid() {
    const v = cur().v, n = rowsN(), g = $('gd'), t = g.scrollTop; g.innerHTML = `<div class="gr h"><span></span><span>コード</span><span>修理項目・部品名称・塗装項目</span><span>修理方法</span><span class="r">数量</span><span class="r">部品単価</span><span class="r">部品価格</span><span class="r">工数</span><span class="r">工賃</span><span></span></div>` + Array.from({length: n}, (_, i) => { const l = v.lines[i] || {}, c = k => `<input data-r="${i}" data-l="${k}" class="${NC[k] ? 'r' : ''}${k === 'q' && K.noQ(l) ? ' lk' : ''}" ${NC[k] ? 'inputmode="decimal"' : ''} value="${esc(NC[k] ? money(l[k]) : l[k])}" autocomplete="off" spellcheck="false">`; return `<div class="gr${i === E.cu ? ' cu' : ''}" data-i="${i}"><button type="button" class="no" data-s="row" data-r="${i}" tabindex="-1" aria-label="${i + 1}行目">${i + 1}</button>${c('k')}${c('n')}${c('w')}${c('q')}${c('p')}<span class="am">${K.part(l) ? yen(K.part(l)) : ''}</span>${c('h')}${c('l')}${delX(l, i)}</div>`; }).join(''); g.scrollTop = t;
  }
  function fees() {
    const v = cur().v, f = v.fees, n = Math.max(f.length + 1, 6), g = $('fe'), old = g.querySelector('.bd'), t = old ? old.scrollTop : 0, nd = E.tax && E.tax.need && f.some(x => /重量税|自賠責|印紙/.test(x.n) && blank(x.v)) ? E.tax.need : '';
    g.innerHTML = `<div class="ge h"><span>諸費用<button type="button" data-s="insp" tabindex="-1">車検の諸費用</button></span><span>種類</span><span style="text-align:right">金額</span><span></span></div><div class="bd">${Array.from({length: n}, (_, i) => { const x = f[i] || {n: '', v: '', t: 'tx'}; return `<div class="ge"><input data-r="${i}" data-x="n" value="${esc(x.n)}" autocomplete="off"><select data-r="${i}" data-x="t"${f[i] ? '' : ' class="em"'}>${FK.map(a => `<option value="${a[0]}"${a[0] === x.t ? ' selected' : ''}>${a[1]}</option>`).join('')}</select><input data-r="${i}" data-x="v" class="r" inputmode="numeric" value="${esc(money(x.v))}" autocomplete="off">${f[i] ? `<button type="button" class="x" data-s="fx" data-r="${i}" tabindex="-1" aria-label="消す">×</button>` : '<span></span>'}</div>`; }).join('')}</div>${nd ? `<div class="nd">重量税: ${esc(nd)}</div>` : ''}`; g.querySelector('.bd').scrollTop = t;
  }
  function total() {
    const e = $('to'); if (!e) return; const p = pack(cur().v), r = calc(p), inv = E.tab === 'inv', a = document.activeElement, k = a && e.contains(a) ? a.dataset.v : '', l = (t, x, c = '') => `<div class="l ${c}"><span>${t}</span>${x}</div>`, inp = (n, dis) => `<input class="fi r n" data-v="${n}" inputmode="numeric" value="${esc(money(cur().v[n]))}" ${dis ? 'disabled' : ''} autocomplete="off">`, tg = !blank(p.target);
    if (k) { [['tpt', r.pt], ['tlb', r.lb], ['ttx', r.tx], ['tti', r.ti], ['ttax', r.tax], ['tnt', r.nt], ['ttot', r.total], ['tpay', r.pay]].forEach(x => { const o = $(x[0]); if (o) o.textContent = yen(x[1]); }); $('tbig').classList.toggle('bad', !!r.err); return; } // 値引きなどを書いている間は、数字だけ直す
    e.innerHTML = l('部品計', `<b id="tpt">${yen(r.pt)}</b>`) + l('工賃計', `<b id="tlb">${yen(r.lb)}</b>`) + l('課税諸費用', `<b id="ttx">${yen(r.tx)}</b>`) + l('値引き（税抜）', tg ? `<b>${r.disc > 0 ? '-' + yen(r.disc) : 0}</b>` : inp('disc')) + (r.ti ? l('税込の費用', `<b id="tti">${yen(r.ti)}</b>`) : '') + l('消費税（10%）', `<b id="ttax">${yen(r.tax)}</b>`) + l('非課税諸費用', `<b id="tnt">${yen(r.nt)}</b>`) + l('税込合計を決める', inp('target')) + (inv ? l('預り金', inp('dep')) : '') + (r.err ? `<div class="er">${esc(r.err)}</div>` : '') + `<div class="big${r.err ? ' bad' : ''}" id="tbig"><span>${inv && r.dep ? 'ご請求金額' : '合計（税込）'}</span><b>¥<span id="${inv && r.dep ? 'tpay' : 'ttot'}">${yen(inv && r.dep ? r.pay : r.total)}</span></b></div>`;
  }
  /** 書き換えたあと: 未保存の印、控え、合計、プレビュー */
  let pvT = 0, bufT = 0;
  function touch(what) {
    const d = cur(); note(d); d.rev++; head(); total(); if (what !== 'keep') sideLater(); keepBuf();
  }
  /** 書きかけの控えをこの端末に残す。保存したときの中身に戻っていれば、控えは要らない */
  function keepBuf() {
    clearTimeout(bufT); if (!dirty()) return unbuf(E.id); const me = E, t = E.tab === 'inv' ? 'inv' : 'est'; bufT = setTimeout(() => { if (E === me && dirty()) store(BUF, {id: E.id, car: E.car, tab: t, v: pack(E[t].v), base: E[t].base, kind: E.kind, t: E.t, at: Date.now()}); }, 700);
  }
  const sideLater = () => { clearTimeout(pvT); pvT = setTimeout(() => { if (E && (E.side === 'pv' || E.tab === 'work')) preview(); }, 260); };
  function pages(dpi) { const d = cur(), v = pack(d.v), j = job(); return E.tab === 'work' ? K.work(v, D.co, E.id, j || {t: E.t, g: E.kind ? [E.kind] : [], x: E.x, dt: []}, dpi) : K.slip(E.tab === 'est', v, D.co, E.id, dpi, j ? j.t : E.t); }
  function preview() { const e = $('pv') || ($('bo') && ($('bo').innerHTML = '<div class="pv" id="pv"></div>', $('pv'))); if (!e) return; const w = Math.max(300, e.clientWidth), t = e.parentNode.scrollTop, p = pages(w * Math.max(1.6, devicePixelRatio || 1) / 210 * 25.4); e.replaceChildren(...p.map(x => x.c)); e.parentNode.scrollTop = t; }
  function side() {
    const e = $('bo'); if (!e) return; document.querySelectorAll('[data-side]').forEach(b => b.classList.toggle('on', b.dataset.side === E.side)); if (E.side === 'pv') { e.innerHTML = '<div class="pv" id="pv"></div>'; return preview(); }
    if (E.side === 'set') { e.innerHTML = D.price.sets.map((s, i) => `<section class="se"><header><b>${esc(s.n)}</b><button type="button" class="bt sm go" data-set="${i}">入れる</button></header><ul class="${s.items.length > 7 ? 'c2' : ''}">${s.items.map(x => `<li>${esc(x.n)}</li>`).join('')}</ul></section>`).join('') || '<div class="none">ありません</div>'; return; }
    e.innerHTML = `<input class="fi" id="sq" placeholder="${E.side === 'price' ? '作業・部品・コード' : '作業・車名・お客様'}" style="margin-bottom:9px" autocomplete="off"><div id="sl"></div>`; $('sq').oninput = sideList; sideList();
  }
  function sideList() {
    const q = fold($('sq').value); if (E.side === 'price') { const a = q ? find(q, 80) : D.price.items.slice().sort((x, y) => (S(x.k) || '9999') < (S(y.k) || '9999') ? -1 : 1); $('sl').innerHTML = a.map(it => `<button type="button" class="pi" data-it="${D.price.items.indexOf(it)}">${itemH(it)}</button>`).join('') || '<div class="none">見つかりません</div>'; return; }
    const c = theC(), all = q ? Object.keys(D.docs).sort((a, b) => no5(b) - no5(a)).map(id => ({id, v: docOf(id), c: carOf[id]})).filter(o => o.v && o.v.lines && fold(o.v.lines.map(l => l.n + l.w).join(' ') + ' ' + [o.v.car, o.v.no, o.v.h].join(' ')).includes(q)).slice(0, 30) : c ? c.jobs.filter(j => j.id !== E.id).map(j => ({id: j.id, v: docOf(j.id), c})).filter(o => o.v && o.v.lines) : [];
    const gs = (q ? old.filter(o => fold(o.v.lines.concat(o.v.ti || []).map(l => S(l.n) + S(l.w)).join(' ') + ' ' + [o.car, o.m, o.c].join(' ')).includes(q)) : c ? oldOf(c) : []).map(o => ({id: 'GATCH ' + o.no, v: o.v, c: {m: o.m}})); E.past = all.concat(gs);
    $('sl').innerHTML = E.past.map((o, i) => `<section class="se"><header><b>${esc(o.id)}${o.v.d ? '　' + esc(sl(o.v.d)) : ''}${q ? '　' + esc((o.c && o.c.m) || '') : ''}</b>${yen(calc(o.v).total)}円<button type="button" class="bt sm" data-pa="${i}">全部写す</button></header>${o.v.lines.map((l, n) => K.used(l) ? `<button type="button" class="pi" data-pl="${i}/${n}"><span class="t">${esc(l.n)}<small>${esc(l.w)}</small></span><span class="y">${[K.part(l) && yen(K.part(l)), num(l.l) && yen(num(l.l))].filter(Boolean).join(' ＋ ')}</span></button>` : '').join('')}</section>`).join('') || `<div class="none">${q ? '見つかりません' : 'この車の伝票はまだありません'}</div>`;
  }
  const FEE = {'課税の諸費用': 'tx', '税込の費用': 'ti', '非課税の諸費用': 'nt'}, itemH = it => `<span class="c">${esc(it.k)}</span><span class="t">${esc(it.n)}<small>${esc(it.w || (FEE[it.t] || it.t === '値引き' ? it.t : ''))}</small></span><span class="y">${[it.p !== '' && yen(it.p) + (it.u ? '/' + esc(it.u) : ''), it.l !== '' && yen(it.l)].filter(Boolean).join(' ＋ ')}</span>`;
  /** 料金表と、前に書いた作業・部品から探す。コード → 頭から同じ → 途中に含む、の順。同じ順ならよく使うものから */
  function find(q, n) { return D.price.items.map(it => { const f = fold(it.n + it.w), i = f.indexOf(q); return {it, s: S(it.k) === q ? 0 : i === 0 ? 1 : i > 0 ? 2 : S(it.k).indexOf(q) === 0 ? 3 : 9}; }).filter(x => x.s < 9).sort((a, b) => a.s - b.s || (b.it.c || 0) - (a.it.c || 0)).slice(0, n || 12).map(x => x.it); }
  const rate = () => num(cur().v.rate) || D.price.rate;
  function lineOf(it, q) { const h = it.h !== '' && num(it.l) === Math.round(num(it.h) * D.price.rate), l = {k: S(it.k), n: it.n, w: S(it.w), q: it.p !== '' ? S(q || (it.u ? '' : '1')) : '', p: S(it.p), h: h ? S(it.h) : '', l: S(h ? Math.round(num(it.h) * rate()) : it.l)}; if (it.p !== '' && it.u && !q) l.u = 1; return l; }
  /** 料金表の1件を i 行目に入れる。諸費用と値引きは、下の欄へ */
  function useItem(it, i) {
    const v = cur().v; if (FEE[it.t]) { v.fees.push({n: it.n, v: S(it.l), t: FEE[it.t]}); if (v.lines[i]) v.lines.splice(i, 1); } else if (it.t === '値引き') { v.disc = S(num(v.disc) + num(it.l)); if (v.lines[i]) v.lines.splice(i, 1); } else { while (v.lines.length < i) v.lines.push(norm({lines: [{}]}).lines[0]); v.lines[i] = lineOf(it); }
    const m = S(it.n).normalize('NFKC'); let t = ''; if (/^\s*車検整備/.test(m)) t = addSet(D.price.sets.find(s => nk(s.n) === nk(!/24|2年/.test(m) && /12|1年/.test(m) ? '1年車検' : '2年車検')), i + 1); grid(); fees(); touch(); if (t) toast(t); return !FEE[it.t] && it.t !== '値引き';
  }
  /** 整備セットを入れる。もう書いてある項目は足さない。車検のセットなら、車検の諸費用も入れる */
  function addSet(s, at) {
    if (!s) return ''; const v = cur().v, full = o => nk(o.n + S(o.w)), a = s.items.filter(x => !v.lines.some(l => full(l) === nk(x.n) || nk(l.n) === nk(x.n))).map(x => { const it = D.price.items.find(i => (i.t === '作業' || i.t === '部品') && full(i) === nk(x.n)); return it ? lineOf(it, S(x.q)) : {k: '', n: x.n, w: '', q: '', p: '', h: '', l: ''}; });
    v.lines = v.lines.filter(used); v.lines.splice(at === undefined ? v.lines.length : Math.min(at, v.lines.length), 0, ...a); if (/車検/.test(s.n)) { inspFees(); if (!E.id && !E.kind) { E.kind = '車検'; drawLeft(); } } return s.n + 'のセットを' + a.length + '行入れました';
  }
  // ===== コグニセブンの見積書（PDF）を入れる =====
  const CG = window.LHCogni, CGN = 'lhdeskcg', cgNo = () => store(CGN) || [], cgT = [], cgHas = v => v.lines.some(l => l.c) || v.fees.some(f => f.c), cgSum = p => { const r = calc(p); return r.pt + r.lb + r.tx + r.ti + r.nt; };
  // E.cg = {a: フォルダのPDF, k: いちばん新しいPDFの印, f: その1枚, o: 読んだ中身, r: {印: 読んだ中身。コグニでなければ null}, see: 見せたことのある印, at: 見た時刻}
  const cgL = c => c ? c.a.filter(x => c.r[x.k] !== null) : [], cgN = c => cgL(c).filter(x => c.r[x.k] || /見積り/.test(x.n)), cgOpen = f => CG.open(Uint8Array.from(atob(f.pdf), x => x.charCodeAt(0)));
  /** 車のフォルダを見る。新しいコグニのPDFがあれば読んで、見積書に入れる */
  function cgLook() {
    const me = E; if (!me || !me.id) return Promise.resolve(); if (me.cgb) return me.cgb; const c = me.cg || {a: [], k: '', o: null, r: {}, w: {}, see: null, at: 0};
    return me.cgb = (async () => {
      try { const r = await send('cogni', [me.id, '', c.k]); c.a = r.a.filter((x, i) => r.a.findIndex(y => y.k === x.k) === i); c.at = Date.now(); c.er = ''; if (r.f) { c.k = r.f.k; c.f = c.a.find(x => x.k === c.k); c.o = null; c.o = c.r[c.k] = await cgOpen(r.f); } } catch (e) { c.er = e.message; console.warn('コグニ: ' + e.message); }
      me.cgb = null; me.cg = c; c.see = c.see || c.a.map(x => x.k); if (E !== me) return; cgBtn(); cgAuto();
    })();
  }
  /** 一覧の1枚を読む */
  function cgGet(me, f) { const c = me.cg, k = f.k; if (c.r[k] !== undefined) return Promise.resolve(c.r[k]); return c.w[k] || (c.w[k] = send('cogni', [me.id, f.p, '']).then(r => cgOpen(r.f)).then(o => c.r[k] = o).finally(() => { delete c.w[k]; })); }
  function cgBtn() { const b = $('cgb'), n = E && cgN(E.cg).length; if (b && !b.disabled) b.innerHTML = 'コグニ取り込み' + (n > 1 || (n && !cur().v.cg) ? `<i>${n}</i>` : ''); }
  /** フォルダに新しいコグニのPDFがあるとき: 金額がまだ無ければすぐ入れる。あれば、伝票を保存したあとに出たPDFのときだけ聞く。2枚以上あるときは、開いている間に増えた1枚だけ（あとはボタンの一覧で選ぶ） */
  async function cgAuto() {
    const me = E, c = me && me.cg, d = me && me.ready && cur(); if (!c || !c.o || me.tab === 'work' || !d || d.v.cars) return; const v = d.v, no = tail(v.no), pn = tail(c.o.head.no); if ((v.cg && v.cg.k === c.k) || cgNo().includes(c.k)) return; const j = job(); if ((me.inv && me.inv.src === 'saved') || (j && (did(j, '請求') || did(j, '入金')))) return; // 請求が済んだ車には、自動では入れない
    if (cgN(c).length > 1 && c.see.includes(c.k)) return;
    if (Date.now() - (cgT.k || 0) < 3000 || document.querySelector('.ov')) { clearTimeout(cgT.w); cgT.w = setTimeout(cgAuto, 1500); return; } if (no && pn && no !== pn) return; if (cgSum(pack(v)) === 0) return cgPut(c.o, c.f, 'first', true); if (me.tab !== 'est' || (d.src !== 'new' && S(d.at) >= c.f.t)) return; cgUse(c.o, c.f);
  }
  /** 選んだPDFを入れる。もう金額があるときは、入れ方を聞く */
  async function cgUse(o, f) {
    const me = E, d = cur(), v = d.v; if (!o) return toast('コグニセブンの見積書ではありません', true); const no = tail(v.no), pn = tail(o.head.no); if (no && pn && no !== pn && !await ask(`このPDFは【${pn}】の車です`, [['もどる', null], ['入れる', 1, 'go']])) return;
    let m = 'first'; if (cgSum(pack(v))) { m = await ask('コグニの見積　¥' + yen(CG.slip(o).total), [['もどる', null], ['下に足す', 'add'], ['入れ替える', 'swap', 'go']]); if (!m) { store(CGN, [f.k, ...cgNo().filter(x => x !== f.k)].slice(0, 60)); return; } } if (E === me && cur() === d) cgPut(o, f, m);
  }
  /** 伝票に入れる。m: first 金額がまだ無い、swap 入れ替える（コグニの行があれば、そこだけ）、add 下に足す。quiet: 自動で入れたとき（未保存にしない） */
  function cgPut(o, f, m, quiet) {
    const d = cur(), v = d.v, s = CG.slip(o), had = cgHas(v), was = JSON.stringify(v); if (s.err) return toast(s.err + '。入れていません', true); let L = v.lines.filter(used), F = v.fees.filter(x => !blank(x.n) || !blank(x.v)), at = L.length;
    if (m === 'swap') { const i = L.findIndex(l => l.c); at = had ? (i < 0 ? L.length : i) : 0; L = had ? L.filter(l => !l.c) : []; F = had ? F.filter(x => !x.c) : []; } const other = cgSum({lines: L, ...Object.fromEntries(FK.map(a => [a[0], F.filter(x => x.t === a[0])]))}) !== 0;
    L.splice(at, 0, ...s.lines); v.lines = norm({lines: L}).lines; v.fees = F.concat(s.fees); if (!other) { v.disc = s.disc; v.target = s.target; if (calc(pack(v)).total !== s.total) v.target = S(s.total); if (calc(pack(v)).total !== s.total) { d.v = JSON.parse(was); return toast('PDFの合計と合いませんでした。入れていません', true); } } else { v.target = ''; v.disc = S(num(m === 'add' ? v.disc : 0) + num(s.disc) || ''); }
    const h = o.head, set = {ts: h.ts, rb: h.rb, fr: h.fr, vin: h.vinx ? '' : h.vin, km: +h.km ? h.km : '', car: CG.name(h.car), no: h.nox || !/^\D+\d+\D+\d+$/.test(h.no) ? '' : h.no}; Object.keys(set).forEach(k => { if (set[k] && blank(v[k])) v[k] = S(set[k]); }); v.cg = {k: f.k, n: f.n}; E.tax = legal();
    grid(); fees(); drawLeft(); if (quiet) { note(d); head(); total(); sideLater(); } else touch(); toast('コグニの見積を入れました　¥' + yen(s.total));
  }
  /** 「コグニ取り込み」: フォルダに1枚だけならすぐ入れる。2枚以上なら一覧から選ぶ */
  async function cgGo(b) {
    const me = E, was = cur().v.cg; if (!me.id) return cgPick(); if (cgN(me.cg).length > 1) return cgWin();
    if (!me.cg || Date.now() - me.cg.at > 5000) { b.disabled = true; b.textContent = '読み込んでいます…'; await cgLook(); b.disabled = false; if (E !== me || me.tab !== 'est') return; cgBtn(); if (document.querySelector('.ov') || cur().v.cg !== was) return; }
    const c = me.cg, a = cgN(c), f = a[0], u = cur().v.cg; if (c.er && !c.a.length) return toast(c.er, true); if (a.length === 1 && c.r[f.k] && !(u && u.k === f.k)) return cgUse(c.r[f.k], f); cgWin();
  }
  /** 一覧の窓 */
  function cgWin() {
    const me = E, c = me.cg, w = document.createElement('div'); w.className = 'ov'; w.innerHTML = '<div class="wn cgw" role="dialog" aria-modal="true"><h2>コグニ取り込み</h2><div class="l"></div><div class="sv"><button type="button" class="bt" data-cg="f">PDFを選ぶ</button><span></span><button type="button" class="bt" data-cg="q">とじる</button></div></div>';
    const end = () => { removeEventListener('keydown', key, true); w.remove(); }, key = e => { if (e.key === 'Escape' && !e.isComposing && !document.querySelector('.ov~.ov')) { e.stopPropagation(); end(); } }, live = () => E === me && w.isConnected;
    const row = (x, on) => { const o = c.r[x.k], s = o && CG.slip(o); return `<section class="se cg${on ? ' on' : ''}"><header><b>${esc(x.n)}${x.t ? `<small>${esc(x.t.slice(5))}</small>` : ''}</b><span class="y">${s && !s.err ? '¥' + yen(s.total) : x.p && o === undefined && !x.er ? '…' : ''}</span><button type="button" class="bt sm${on ? '' : ' go'}" data-cg="${on ? 'x' : esc(x.k)}">${on ? '外す' : '入れる'}</button></header></section>`; };
    const draw = () => { if (!live()) return; const u = cur().v.cg, a = cgL(c); c.see = c.a.map(x => x.k); cgBtn(); w.querySelector('.l').innerHTML = (u && !a.some(x => x.k === u.k) ? row(u, true) : '') + a.map(x => row(x, u && u.k === x.k)).join('') + (me.cgb ? '<div class="ld">読み込んでいます…</div>' : !a.length && !u ? '<div class="none">この車のフォルダに、コグニのPDFはまだありません</div>' : ''); };
    const read = async () => { const q = cgL(c).filter(x => c.r[x.k] === undefined && !x.er); await Promise.all([0, 1, 2].map(async () => { for (let f; live() && (f = q.shift());) { try { await cgGet(me, f); } catch (e) { f.er = 1; } draw(); } })); };
    w.onclick = async e => {
      if (e.target === w) return end(); const b = e.target.closest('[data-cg]'); if (!b) return; const k = b.dataset.cg; if (k === 'q' || E !== me) return end(); if (k === 'f') { end(); return cgPick(); } if (k === 'x') { cgOff(); return draw(); }
      const f = c.a.find(x => x.k === k); if (!f) return; b.disabled = true; try { const o = await cgGet(me, f); if (!live()) return; end(); cgUse(o, f); } catch (x) { toast(x.message, true); b.disabled = false; }
    };
    addEventListener('keydown', key, true); document.body.append(w); const old = Date.now() - c.at > 5000, p = old && cgLook(); draw(); read(); w.querySelector('.go,.bt').focus(); if (p) p.then(() => { draw(); read(); });
  }
  /** コグニから入れた行を外す */
  function cgOff() { const v = cur().v; store(CGN, [v.cg.k, ...cgNo().filter(x => x !== v.cg.k)].slice(0, 60)); v.lines = v.lines.filter(l => !l.c); v.fees = v.fees.filter(x => !x.c); if (!cgSum(pack(v))) v.disc = v.target = ''; delete v.cg; grid(); fees(); touch(); }
  function cgPick() { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,.pdf'; i.onchange = () => cgFile(i.files[0]); i.click(); }
  /** 手で選んだPDF・画面に落としたPDF */
  async function cgFile(x) { if (!x || !E || !E.ready) return; if (E.tab === 'work') tab('est'); const me = E; if (cur().v.cars) return; let o; try { o = await CG.open(new Uint8Array(await x.arrayBuffer())); } catch (e) { return toast(e.message, true); } if (E === me) cgUse(o, {k: 'f' + x.size + '.' + x.lastModified, n: x.name.replace(/\.pdf$/i, '')}); }
  M.addEventListener('click', e => { const b = E && e.target.closest('[data-cg]'); if (b) cgGo(b); });
  addEventListener('keydown', () => { cgT.k = Date.now(); }, true); // 書いている途中には入れない
  addEventListener('dragover', e => { if (E && E.ready && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); M.classList.add('drop'); clearTimeout(cgT.d); cgT.d = setTimeout(() => M.classList.remove('drop'), 300); } });
  addEventListener('drop', e => { if (!E || !e.dataTransfer.files.length) return; e.preventDefault(); M.classList.remove('drop'); const F = [...e.dataTransfer.files], p = F.find(x => /\.pdf$/i.test(x.name)), g = F.find(x => /^image\//.test(x.type)); if (p ? /車検証|検査証/.test(p.name.normalize('NFC')) : g) svFile(p || g); else cgFile(p); });
  // コグニでPDFを保存して戻ってきたら、フォルダを見直す（Dropbox に上がるまで少しかかるので、30秒のあいだ何回か）
  addEventListener('blur', () => { cgT.at = Date.now(); }); addEventListener('focus', () => { if (!E || !E.id || !E.cg || Date.now() - (cgT.at || 0) < 4000) return; cgT.splice(0).forEach(clearTimeout); const me = E; [0, 6, 15, 30].forEach(s => cgT.push(setTimeout(() => { if (E === me && me.tab !== 'work' && !document.hidden) cgLook(); }, s * 1000))); if (!E.sv || !E.sv.r.o) svSoon(4); });

  // ===== 車検証取り込み: 車のフォルダに入れた写真やPDFの車検証を読んで、車の情報の欄に入れる =====
  // E.sv = {r: スクリプトの carDoc が返したもの, at: 見た時刻}
  const svT = {}, svNo = s => nk(s).replace(/[-・･.]/g, '').replace(/([^\d])0+(\d+)$/, '$1$2'), svDue = v => ['fr', 'vin', 'ty', 'ts', 'wt'].some(k => blank(v[k])) || !K.cls(v.no);
  /** フォルダを見る。quick: 見積書を開いたときに、先に少しだけ見ておく */
  function svLook(quick) {
    const me = E; if (me.svp) return me.svp; return me.svp = send('carDoc', [me.id, null, quick ? 1 : 0]).then(r => { me.sv = {r, at: Date.now()}; return r; }).finally(() => { me.svp = null; });
  }
  const svBtn = (me, t) => { me.svt = t || ''; const b = $('svb'); if (b && E === me) { b.disabled = !!t; b.textContent = t || '車検証取り込み'; } };
  function svSoon(s) { clearTimeout(svT.q); const me = E; svT.q = setTimeout(() => { if (E !== me || me.tab !== 'est' || !me.ready || document.hidden || me.svp || cur().v.cars || !svDue(cur().v)) return; svLook(1).catch(e => console.warn('車検証: ' + e.message)); }, s * 1000); }
  async function svGo() {
    const me = E; if (!me.id) return svPick(); svBtn(me, '読み込んでいます…');
    try { let r = me.svp && await me.svp.catch(() => null) || (me.sv && Date.now() - me.sv.at < 60000 ? me.sv.r : null); if (!r || !r.o) r = await svLook(); if (E !== me || me.tab !== 'est') return; if (r.o) svPut(r.o); else svWin(r); }
    catch (e) { if (E === me) toast(e.message, true); } finally { svBtn(me); }
  }
  /** 書いてあることを欄に入れる。車検証から分からないもの（車名、電話）と、前の車検のときの走行距離は入れない */
  function svPut(o) {
    const v = cur().v, was = {...v}, raw = S(o.n).replace(/(\D)0+(\d+)$/, '$1$2'), area = /^\D/.test(raw), no = !raw || svNo(raw) === svNo(v.no) || (!area && K.cls(v.no) && tail(v.no) === tail(raw)) ? v.no : raw, c = cars.find(x => x.row && ((o.vin && nk(x.vin) === nk(o.vin)) || (area && svNo(x.no) === svNo(raw)))) || {}, h = c.c || o.u, l = h && blank(v.h) ? cli(h) || {c: h, k: '様', a: h === o.u ? o.a : ''} : null; // 台帳にある車なら、車名とお客様も台帳から
    const set = {no, car: blank(v.car) ? c.m : '', fr: JSON.stringify(K.first(o.fr)) === JSON.stringify(K.first(v.fr)) ? v.fr : o.fr, vin: o.vin, ty: o.ty, ts: o.ts, rb: o.rb, wt: K.cargo(no) ? o.gw : o.wt, sk: o.sk, eco: K.hybrid(o.ty) && blank(v.eco) ? K.EKU[1] : '', ...(l ? {h: who(l.c), k: l.k || '様', z: l.z, a: l.a, tel: l.tel} : blank(v.a) && o.a && nk(o.u) === nk(v.h) ? {a: o.a} : {})};
    Object.keys(set).forEach(k => { if (blank(set[k])) delete set[k]; }); const ch = Object.keys(set).filter(k => S(set[k]) !== S(was[k])), ng = [['no', '登録番号'], ['fr', '初度登録'], ['vin', '車台番号'], ['ty', '型式'], ['ts', '型式指定'], ['rb', '類別'], ['wt', '重量'], ['sk', '満了日']].filter(a => blank(set[a[0]]) && blank(v[a[0]])).map(a => a[1]); if (!/^\D/.test(S(set.no || v.no)) && !ng.includes('登録番号')) ng.unshift(K.cls(set.no || v.no) ? '登録番号の地名' : '登録番号');
    if (o.sk) v.sv = {sk: o.sk}; setV(set); ch.forEach(k => { const e = document.querySelector(`.lf [data-v="${k}"]`); if (e) e.classList.add('svf'); }); retax(); if (ch.length) touch(); toast((ch.length ? '車検証を入れました' : '車検証と同じです') + (ng.length ? '。読めなかった欄: ' + ng.join('、') : ''), ng.length > 0 && 'w');
  }
  /** 一覧の窓: 車番の違う車検証しか無いとき、何台分もあるとき、見つからないとき */
  function svWin(r) {
    const me = E, w = document.createElement('div'); w.className = 'ov'; w.innerHTML = `<div class="wn cgw" role="dialog" aria-modal="true"><h2>車検証取り込み</h2><div class="l">${r.a.map((a, i) => `<section class="se cg"><header><b>${esc(a.o.n.replace(/(\D)0+(\d+)$/, '$1$2') || a.o.vin)}<small>${esc([a.o.u, a.o.sk && '満了日 ' + sl(a.o.sk), a.n].filter(Boolean).join('　'))}</small></b><span class="y"></span><button type="button" class="bt sm go" data-i="${i}">入れる</button></header></section>`).join('') || '<div class="none">この車のフォルダに、車検証が見つかりません</div>'}</div><div class="sv"><button type="button" class="bt" data-i="f">ファイルを選ぶ</button>${r.left ? '<button type="button" class="bt" data-i="m">もっと探す</button>' : ''}<span></span><button type="button" class="bt" data-i="q">とじる</button></div></div>`;
    const end = () => { removeEventListener('keydown', key, true); w.remove(); }, key = e => { if (e.key === 'Escape' && !e.isComposing && !document.querySelector('.ov~.ov')) { e.stopPropagation(); end(); } };
    w.onclick = e => { if (e.target === w) return end(); const b = e.target.closest('[data-i]'); if (!b) return; const i = b.dataset.i; end(); if (i === 'q' || E !== me) return; if (i === 'f') return svPick(); if (i === 'm') { me.sv = null; return svGo(); } svUse(r.a[i]); };
    addEventListener('keydown', key, true); document.body.append(w); w.querySelector('.go,.bt').focus();
  }
  async function svUse(a) { const me = E, pn = tail(cur().v.no), n = tail(a.o.n); if (pn && n && pn !== n && !await ask(`この車検証は【${n}】の車です`, [['もどる', null], ['入れる', 1, 'go']])) return; if (E === me && me.tab === 'est') svPut(a.o); }
  function svPick() { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,application/pdf,.pdf'; i.onchange = () => svFile(i.files[0]); i.click(); }
  /** 手で選んだ・画面に落とした1枚。写真は小さくしてから送る */
  async function svFile(x) {
    if (!x || !E || !E.ready) return; if (E.tab !== 'est') tab('est'); const me = E; if (cur().v.cars) return; svBtn(me, '読み込んでいます…');
    try {
      let b = x, t = 'application/pdf'; if (!/\.pdf$/i.test(x.name)) { let g; try { g = await createImageBitmap(x); } catch (e) { throw new Error('この写真は開けません'); } const k = Math.min(1, 2600 / Math.max(g.width, g.height)), c = document.createElement('canvas'); c.width = Math.round(g.width * k); c.height = Math.round(g.height * k); c.getContext('2d').drawImage(g, 0, 0, c.width, c.height); b = await new Promise(f => c.toBlob(f, t = 'image/jpeg', .88)); }
      if (b.size > 8e6) throw new Error('ファイルが大きすぎます（8MBまで）'); const u = await new Promise((f, n) => { const r = new FileReader(); r.onload = () => f(r.result); r.onerror = () => n(new Error('ファイルを開けません')); r.readAsDataURL(b); }), r = await send('carDoc', [me.id, {t, b: u.slice(u.indexOf(',') + 1), n: x.name}]);
      if (E !== me || me.tab !== 'est') return; if (r.a.length) await svUse(r.a[0]); else toast('車検証を読み取れませんでした', true);
    } catch (e) { if (E === me) toast(e.message, true); } finally { svBtn(me); }
  }
  M.addEventListener('click', e => { if (E && e.target.closest('#svb')) svGo(); });

  /** 「原因をさがす」で選んだ作業と部品を、見積書に入れる */
  function addWhy() {
    const p = plus.p, d = E.est, j = job(); plus = null; if (d.v.cars) return toast('この見積書には入れられません', true);
    const r = window.LHWhy.put(d.v, p, D.price.items, it => lineOf(it), d.src === 'new' && j && !S(j.w).trim() ? j.q : ''); d.v.lines = norm({lines: d.v.lines}).lines; if (!r.n) return toast('もう入っています'); d.rev++; E.cu = r.at; toast(r.n + '行入れました'); setTimeout(() => { if (cur() === d && $('gd')) { touch(); const e = $('gd').children[r.at + 1]; if (e) e.scrollIntoView({block: 'nearest'}); } });
  }
  /** 車検の諸費用: 料金表に金額があればそれを、なければ印紙代・重量税・自賠責は車から計算して入れる */
  function inspFees() {
    const v = cur().v, t = E.tax = legal(), L = D.price.items.filter(i => FEE[i.t]), has = (n, w) => nk(n).includes(nk(w)); v.fees = v.fees.filter(f => !blank(f.n) || !blank(f.v)); let n = 0;
    K.INSP.forEach(a => { if (v.fees.some(f => has(f.n, a[2]))) return; const c = L.filter(i => has(i.n, a[2])), it = c.find(i => nk(i.n) === nk(a[0])) || (c.length === 1 ? c[0] : null); v.fees.push({n: it ? it.n : a[0], t: it ? FEE[it.t] : a[1], v: S(it && it.l !== '' ? it.l : t[a[2]] === undefined ? '' : t[a[2]])}); n++; }); return n;
  }
  /** 車の情報を直したとき: 計算で入れた印紙代・重量税・自賠責だけを直す（手で入れた金額は変えない） */
  function retax() { const v = cur().v, was = E.tax || {}, now = E.tax = legal(); let n = 0; v.fees.forEach(f => { const a = K.INSP.slice(2).find(a => nk(f.n).includes(nk(a[2]))); if (!a) return; if ((blank(f.v) || S(num(f.v)) === S(was[a[2]])) && S(now[a[2]]) !== S(f.v)) { f.v = S(now[a[2]]); n++; } }); if (n || S(was.need) !== S(now.need)) fees(); }
  const cliSug = (inp, f) => { const q = fold(inp.value); sug(inp, !q ? [] : D.clients.filter(c => fold(c.c + S(c.tel)).includes(q)).slice(0, 9).map(c => [`<span class="t">${esc(c.c)}<small>${esc(c.tel)}</small></span>`, () => f(c)])); };
  const setV = o => { const v = cur().v; Object.keys(o).forEach(k => v[k] = S(o[k])); drawLeft(); }, drawLeft = () => { const e = document.querySelector('.lf'); if (!e) return; const t = e.scrollTop, a = document.activeElement, id = a && e.contains(a) ? a.id : ''; e.innerHTML = leftF(cur()); e.scrollTop = t; if (id && $(id)) $(id).focus(); };
  const fillCar = c => { const l = cli(c.c) || {}, v = cur().v; setV({car: c.m, no: c.no, vin: c.vin, ty: c.ty, ts: c.ts, rb: c.rb, fr: c.fr, wt: K.cargo(c.no) ? c.gw : c.wt, eco: c.eco || (K.hybrid(c.ty) ? K.EKU[1] : ''), sk: c.sk, ...(blank(v.h) ? {h: who(l.c || c.c), k: l.k || '様', z: l.z, a: l.a, tel: l.tel} : {})}); if (!E.id) E.car = c.key; retax(); touch(); };
  M.addEventListener('input', e => {
    if (!E) return; const t = e.target, d = E.tab === 'work' ? null : cur(); if (!d) return; const v = d.v;
    if (t.dataset.v) { const k = t.dataset.v, was = v[k]; v[k] = t.classList.contains('n') ? t.value.replace(/,/g, '') : t.value; if (k === 'd' && E.tab === 'est' && v.d && (!v.due || (was && v.due === addM(was, 3)))) { v.due = addM(v.d, 3); $('v_due').value = v.due; }
      if (k === 'rate' && num(v.rate)) { const o = num(was) || D.price.rate; v.lines.forEach((l, i) => { if (!blank(l.h) && num(l.l) === Math.round(num(l.h) * o)) { l.l = S(Math.round(num(l.h) * num(v.rate))); const c = $('gd').querySelector(`[data-r="${i}"][data-l="l"]`); if (c) c.value = money(l.l); } }); }
      if (/^(no|fr|wt|ty|eco|d|sk)$/.test(k)) retax(); if (k === 'h') cliSug(t, c => { setV({h: who(c.c), k: c.k || '様', z: c.z, a: c.a, tel: c.tel}); touch(); }); if (k === 'no') { const q = fold(t.value); sug(t, q.length < 2 ? [] : cars.filter(c => c.row && fold(c.no).includes(q)).slice(0, 9).map(c => [`${pl(c.no)}<span class="t">${esc(c.m)}<small>${esc(who(c.c))}</small></span>`, () => fillCar(c)])); } return touch(); }
    if (t.dataset.l) { const i = +t.dataset.r, k = t.dataset.l, L = v.lines, grew = i >= L.length; while (L.length <= i) L.push(blankLine()); const l = L[i]; l[k] = NC[k] ? t.value.normalize('NFKC').replace(/,/g, '') : t.value; const r = t.closest('.gr');
      if (k === 'h') { l.l = blank(l.h) ? l.l : S(Math.round(num(l.h) * rate())); r.querySelector('[data-l="l"]').value = money(l.l); } if (k === 'q' || k === 'p') { r.querySelector('.am').textContent = K.part(l) ? yen(K.part(l)) : ''; r.querySelector('[data-l="q"]').classList.toggle('lk', !!K.noQ(l)); }
      if (used(l) !== !!r.querySelector('.x')) r.lastElementChild.outerHTML = delX(l, i); // 手で書いた行にも、すぐ「×」を出す
      if (grew && L.length >= $('gd').children.length - 1) more(); if (k === 'n' || k === 'k') { const q = fold(t.value); sug(t, !q ? [] : find(q).map(it => [itemH(it), () => { const ln = useItem(it, i); cell(ln ? i + (it.p !== '' && it.u ? 0 : 1) : i, ln && it.p !== '' && it.u ? 'q' : 'n'); }])); } return touch(); }
    if (t.dataset.x) { const i = +t.dataset.r, f = v.fees, grew = i >= f.length; while (f.length <= i) f.push({n: '', v: '', t: 'tx'}); f[i][t.dataset.x] = t.dataset.x === 'v' ? t.value.replace(/,/g, '') : t.value; if (grew) { const g = $('fe').querySelector('.bd'), a = t.dataset.x, p = t.selectionStart; if (!e.isComposing) { fees(); const n = $('fe').querySelector(`[data-r="${i}"][data-x="${a}"]`); n.focus(); if (a !== 't') n.setSelectionRange(p, p); } }
      if (t.dataset.x === 'n') { const q = fold(t.value); sug($('fe').querySelector(`[data-r="${i}"][data-x="n"]`), !q ? [] : D.price.items.filter(x => FEE[x.t] && fold(x.n).includes(q)).slice(0, 9).map(it => [itemH(it), () => { f[i] = {n: it.n, v: S(it.l), t: FEE[it.t]}; fees(); touch(); const n = $('fe').querySelector(`[data-r="${i}"][data-x="v"]`); n.focus(); n.select(); }])); } return touch(); }
  });
  /** いちばん下まで書いたら、空の行を足す */
  function more() { const i = $('gd').children.length - 1, d = document.createElement('div'); d.className = 'gr'; d.dataset.i = i; d.innerHTML = $('gd').lastChild.innerHTML; const b = d.querySelector('.no'), z = d.querySelector('.x'); b.textContent = i + 1; b.dataset.r = i; if (z) z.replaceWith(document.createElement('span')); d.querySelector('.am').textContent = ''; d.querySelectorAll('input').forEach(x => { x.dataset.r = i; x.value = ''; x.classList.remove('lk'); }); $('gd').append(d); }
  const cell = (i, k) => { const e = $('gd') && $('gd').querySelector(`[data-r="${i}"][data-l="${k}"]`); if (e) { e.focus(); if (e.select) e.select(); } };
  M.addEventListener('focusin', e => { if (!E) return; const t = e.target; if (t.dataset.l) { E.cu = +t.dataset.r; $('gd').querySelectorAll('.cu').forEach(x => x.classList.remove('cu')); t.closest('.gr').classList.add('cu'); } if ((t.dataset.l && NC[t.dataset.l]) || t.dataset.x === 'v' || t.classList.contains('n')) { t.value = t.value.replace(/,/g, ''); t.select(); } });
  M.addEventListener('focusout', e => { const t = e.target; if (!t.dataset) return; if ((t.dataset.l && NC[t.dataset.l]) || t.dataset.x === 'v' || (t.classList && t.classList.contains('n'))) { const z = t.value.normalize('NFKC'); t.value = money(z); if (E && t.dataset.v && $('to') && $('to').contains(t)) setTimeout(() => { if (E && !($('to') && $('to').contains(document.activeElement))) total(); }, 0); } });
  M.addEventListener('keydown', e => {
    if (!E || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return; const t = e.target; if (t.dataset.l) { const i = +t.dataset.r, x = ['n', 'w', 'q', 'p', 'h', 'l'], c = x.indexOf(t.dataset.l), n = $('gd').children.length - 1;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (e.ctrlKey) return move(i, e.key === 'ArrowDown' ? 1 : -1); return cell(Math.max(0, Math.min(n - 1, i + (e.key === 'ArrowDown' ? 1 : -1))), t.dataset.l); }
      if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) return c > 0 ? cell(i, x[c - 1]) : cell(Math.max(0, i - 1), 'l'); if (c === 0 && blank(t.value)) return; if (c === x.length - 1) { if (i + 1 >= n) more(); return cell(i + 1, 'n'); } return cell(i, x[c + 1]); } return; }
    if (e.key === 'Enter' && t.matches('.lf input,.lf select,.fe input,.fe select,.to input')) { e.preventDefault(); const a = [...t.closest('.lf,.fe,.to').querySelectorAll('input:not(:disabled),select,textarea')], n = a[a.indexOf(t) + (e.shiftKey ? -1 : 1)]; if (n) { n.focus(); if (n.select) n.select(); } else if (t.closest('.lf')) cell(0, 'n'); else t.blur(); }
  });
  addEventListener('keydown', e => { if (!E || document.querySelector('.ov')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (E.tab !== 'work' && !cur().v.cars) hold(); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); out('print'); } });
  M.addEventListener('mousedown', e => { if (E && e.target.closest('.wb button')) e.preventDefault(); }); // 書いている欄から離れないように
  M.addEventListener('click', async e => {
    if (!E) return; const q = s => e.target.closest(s); let b, v = cur() && cur().v; const i = E.cu;
    if (b = q('[data-wd]')) { const L = v.lines; while (L.length <= i) L.push(blankLine()); L[i].w = b.dataset.wd; const c = $('gd').querySelector(`[data-r="${i}"][data-l="w"]`); if (c) c.value = L[i].w; if (i >= $('gd').children.length - 2) more(); touch(); return cell(i, 'q'); }
    if (b = q('[data-side]')) { E.side = b.dataset.side; return side(); } if (b = q('[data-set]')) { const t = addSet(D.price.sets[b.dataset.set]); grid(); fees(); touch(); return toast(t); }
    if (b = q('[data-it]')) { useItem(D.price.items[b.dataset.it], v.lines.filter(used).length === v.lines.length ? v.lines.length : v.lines.findIndex(l => !used(l))); return flash(b); }
    if (b = q('[data-pa]')) { const o = norm(E.past[b.dataset.pa].v); v.lines = v.lines.filter(used).concat(o.lines.filter(used).map(l => ({...l}))); o.fees.forEach(f => { if (!v.fees.some(x => nk(x.n) === nk(f.n))) v.fees.push({...f, v: /重量税|自賠責|印紙/.test(f.n) ? '' : f.v}); }); E.tax = {}; retax(); grid(); fees(); touch(); return toast(o.lines.filter(used).length + '行写しました'); }
    if (b = q('[data-pl]')) { const [a, n] = b.dataset.pl.split('/'); v.lines = v.lines.filter(used).concat([norm(E.past[a].v).lines[n]].map(l => ({...l}))); grid(); touch(); return flash(b); }
    if (b = q('.pv canvas')) { if (E.tab === 'work' || v.cars) return; const o = document.createElement('div'); o.className = 'ov zm'; o.innerHTML = '<div class="pv"></div>'; o.firstChild.append(...pages(150).map(x => x.c)); o.onclick = () => o.remove(); return document.body.append(o); }
    if (b = q('.tg[data-e] button')) { const g = eGet('g'), x = b.textContent; eLog('g', eSet('g', job() ? D.kinds.filter(k => g.includes(k) !== (k === x)) : g[0] === x ? [] : [x])); const n = eGet('g'); return b.parentNode.querySelectorAll('button').forEach(k => k.classList.toggle('on', n.includes(k.textContent))); }
    if (!(b = q('[data-s]'))) return; const s = b.dataset.s, L = v.lines;
    if (s === 'back') return go(from); if (s === 'tab') return tab(b.dataset.t); if (s === 'hold') return hold(); if (s === 'pdf' || s === 'print') return out(s); if (s === 'pay') return go('pay/' + E.id);
    if (s === 'copy') { if (!await ask('見積書の内容で書き直しますか？', [['もどる', null], ['写し直す', 1, 'go']])) return; const o = E.inv; copyInv(); o.v = E.inv.v; E.inv = o; E.tax = legal(); drawSlip(); return touch(); }
    if (s === 'insp') { E.tax = legal(); const n = inspFees(); fees(); touch(); return n ? null : toast('もう入っています'); } if (s === 'fx') { v.fees.splice(+b.dataset.r, 1); fees(); return touch(); }
    if (s === 'del') { const r = +b.dataset.r; if (r < L.length) { L.splice(r, 1); E.cu = r; grid(); touch(); } return cell(r, 'n'); }
    if (s === 'row') { const r = +b.dataset.r; E.cu = r; return sug(b, [['<span class="t">↑ 上へ動かす</span>', () => move(r, -1)], ['<span class="t">↓ 下へ動かす</span>', () => move(r, 1)], ['<span class="t">ここに行を入れる</span>', () => { while (L.length < r) L.push(blankLine()); L.splice(r, 0, blankLine()); grid(); touch(); cell(r, 'n'); }], ...(r < L.length ? [['<span class="t">この行を消す</span>', () => { L.splice(r, 1); grid(); touch(); cell(r, 'n'); }]] : [])]); }
  });
  const blankLine = () => ({k: '', n: '', w: '', q: '', p: '', h: '', l: ''});
  function move(i, d) { const L = cur().v.lines, n = i + d; if (n < 0 || i >= L.length || n >= L.length) return; [L[i], L[n]] = [L[n], L[i]]; E.cu = n; grid(); touch(); cell(n, 'n'); }
  const flash = b => { b.classList.add('ad'); const c = b.querySelector('.c'); if (c) c.textContent = '＋'; };
  M.addEventListener('change', e => { if (!E) return; const t = e.target, k = t.dataset.e; if (!k) return; const was = eSet(k, t.value); if (was !== t.value) eLog(k, was); });
  function workView() {
    const j = job() || {t: E.t, g: E.kind ? [E.kind] : [], x: E.x, ie: '', ce: '', ct: '', oe: ''}, d = (k, l, x = '') => `<label for="e_${k}">${l}</label>${x ? '<span class="two">' : ''}<input class="fi" type="date" id="e_${k}" data-e="${k}" value="${esc(j[k])}" ${job() ? '' : 'disabled'}>${x}${x ? '</span>' : ''}`;
    return `<div class="sbd" style="grid-template-columns:318px 1fr"><div class="lf"><div class="fr"><label for="e_t">担当</label><select class="fi" id="e_t" data-e="t"><option></option>${opt(D.staff, j.t)}</select><span class="lb">区分</span><span class="tg" data-e="g">${D.kinds.map(x => `<button type="button" class="${j.g.includes(x) ? 'on' : ''}">${esc(x)}</button>`).join('')}</span>${d('ie', '入庫予定')}${d('ce', '完成予定', `<input class="fi" type="time" data-e="ct" value="${esc(j.ct)}" ${job() ? '' : 'disabled'}>`)}${d('oe', '納車予定')}<label class="tp" for="e_x">指示・メモ</label><textarea class="fi" id="e_x" data-e="x" style="height:150px">${esc(j.x)}</textarea></div></div><div class="wk"><div class="pv" id="pv"></div></div></div>`;
  }
  /** 一時保存。新しい伝票なら番号が付いて、管理表に案件が入る。だめなら false */
  async function hold(force, more) { // more: このあと続けてPDFを作るとき（台帳などの仕事は、そのあとにまとめて）
    const me = E, k = E.tab === 'inv' ? 'inv' : 'est', d = E[k] || cur(), est = d === E.est, v = pack(d.v), s = J(d.v), rev = d.rev; if (!E.id && (blank(v.h) || (blank(v.car) && blank(v.no)))) { toast('宛名と、車名か登録番号を入れてください', true); const f = $(blank(v.h) ? 'v_h' : 'v_car'); if (f) f.focus(); return false; }
    if (E.saving) { toast('保存しています…'); return false; } E.saving = true; const nw = !E.id; let r = null, err = ''; try { r = await api('deskHold', [E.id, est, v, {key: E.key, was: nw || force ? null : d.base, kind: E.kind}]); } catch (e) { err = e.message; } me.saving = false;
    if (!r) { if (/書き直されています/.test(err)) return clash(me, k, () => hold(true)); if (/未申請|未承認|合言葉/.test(err)) login(err); else toast(err, true); return false; }
    apply(r); const o = D.docs[r.id] = D.docs[r.id] || {}; o[est ? 'de' : 'di'] = {v: JSON.stringify(v), at: r.at}; d.base = r.mark; d.done = rev; d.s0 = s; d.src = 'draft'; d.at = r.at; if (!dirtyOf(me)) unbuf(me.id); me.id = r.id; if (nw && E === me) { hash = 'slip/' + r.id + '/' + E.tab; history.replaceState(null, '', '#' + hash); const t = {}; if (E.t) t.t = E.t; if (E.x) t.x = E.x; if (Object.keys(t).length) put('deskSet', [r.id, t]); }
    if (E === me) { head(); if (E.side === 'pv' && nw) sideLater(); tabsMark(); } if (!more) { toast((nw ? r.id + ' で' : '') + '一時保存しました'); after(r.id, v, true); } return true;
  }
  const unbuf = id => { const u = store(BUF); if (u && u.id === id) store(BUF, null); }, dirtyOf = e => ['est', 'inv'].some(k => e[k] && e[k].rev !== e[k].done), tabsMark = () => document.querySelectorAll('.ft button').forEach(b => { const x = E[b.dataset.t], i = b.querySelector('i'), t = !x || b.dataset.t === 'work' ? '' : x.src === 'saved' ? '済' : x.src === 'draft' ? '書きかけ' : ''; if (i) i.remove(); if (t) b.insertAdjacentHTML('beforeend', `<i>${t}</i>`); });
  async function clash(me, k, again) { const a = await ask('この伝票は、ほかの画面で書き直されています', [['もどる', null], ['書き直された内容をひらく', 'new'], ['いまの内容で上書きする', 'mine', 'go']]); if (!a || E !== me) return false; if (a === 'mine') return again(); clearTimeout(bufT); unbuf(me.id); await load(); if (E === me) { E.ready = false; E.est = E.inv = null; drawSlip(); } return false; }
  /** PDFで保存・印刷 */
  async function out(s) {
    if (E.saving) return toast('保存しています…'); const me = E, w = E.tab === 'work', inv = E.tab === 'inv', d = cur(), v = pack(d.v), r = calc(v);
    if (!w && s === 'pdf') { const bad = r.err || (blank(v.h) && !v.cars ? '宛名を入れてください' : !v.d ? (inv ? '請求日' : '見積日') + 'を入れてください' : !(r.total > 0) ? '金額を入れてください' : ''); if (bad) return toast(bad, true); const q = (v.lines || []).findIndex(l => K.noQ(l)); if (q >= 0 && !await ask(`「${v.lines[q].n}」の数量が空です`, [['もどる', null], ['このまま保存', 1, 'go']])) return cell(d.v.lines.findIndex(l => K.noQ(l)), 'q'); }
    const nw = !E.id; if (nw && !await hold(false, s === 'pdf' && !w)) return; if (E !== me) return; await V.seal(D.co); if (s === 'print') return K.print(pages(240)); const j = job(), rev = d.rev, s0 = J(d.v); E.saving = true; toast('PDFを保存しています…'); let x = null, err = '';
    try { const b = K.b64(K.pdf(pages(240))); x = w ? await api('addDoc', [j.row, E.id, '作業指示書', b, true]) : await api('deskSave', [E.id, !inv, v, b, {was: me.force ? null : d.base, total: r.total}]); } catch (e) { err = e.message; } me.saving = false; me.force = false;
    if (!x) { if (nw && !w) after(me.id, v, true); if (/書き直されています/.test(err)) return clash(me, inv ? 'inv' : 'est', () => { me.force = true; return out(s); }); if (/未申請|未承認|合言葉/.test(err)) return login(err); return toast(err, true); }
    if (!w) { apply(x); const o = D.docs[E.id] = D.docs[E.id] || {}; o[inv ? 'inv' : 'est'] = {v: JSON.stringify(v), t: r.total, at: x.at, f: x.name}; delete o[inv ? 'di' : 'de']; d.base = x.mark; d.done = rev; d.s0 = s0; d.src = 'saved'; d.at = x.at; if (!dirtyOf(me)) unbuf(me.id); if (E === me) { if (inv) drawSlip(); else { head(); tabsMark(); } } after(me.id, v, false); if (x.add && x.add.length) lastAt = 0; }
    toast((x.where || '') + 'に保存しました\n' + x.name + (x.add && x.add.length ? '\n料金表に追加: ' + x.add.join('、') : ''));
  }
  async function leave() {
    if (!dirty()) return true; const a = await ask('まだ保存していません', [['もどる', null], ['保存しない', 'no', 'red'], ['一時保存', 'yes', 'go']]); if (!a) return false; if (a === 'no') { clearTimeout(bufT); unbuf(E.id); lost = {e: E, h: hash, n: null}; return true; }
    for (const k of ['est', 'inv']) if (E[k] && E[k].rev !== E[k].done) { E.tab = k; if (!await hold()) return false; } return true;
  }
  addEventListener('beforeunload', e => { if (dirty() || busy || T1.wait() || T2.wait() || T3.wait()) e.preventDefault(); });

  // ===== 入金 =====
  const P = {sel: {}, d: '', k: '', x: ''};
  function drawPay() {
    const h = location.hash.slice(1).split('/')[1]; if (h && byJob[h]) { P.sel = {[h]: rest(byJob[h]) || byJob[h].y || ''}; hash = 'pay'; history.replaceState(null, '', '#pay'); } P.d = P.d || D.today; P.k = P.k || D.paykind[1];
    const a = D.jobs.filter(j => IS.due(j) || P.sel[j.id] !== undefined).sort((x, y) => (on(x, '請求') || '9') < (on(y, '請求') || '9') ? -1 : 1), t = Object.values(P.sel).reduce((s, x) => s + num(x), 0), n = Object.keys(P.sel).length, R = D.pay.slice().reverse().sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0).slice(0, 60);
    M.innerHTML = `<div class="pg"><div class="pay"><div><h2>入金待ち　${yen(D.jobs.filter(IS.due).reduce((s, j) => s + rest(j), 0))}円</h2><div class="card"><table><thead><tr><th></th><th>請求日</th><th>番号</th><th>お客様</th><th>車</th><th class="r">請求額</th><th class="r">残り</th><th class="r">入金額</th></tr></thead><tbody>${a.map(j => { const s = P.sel[j.id] !== undefined, c = carOf[j.id], o = on(j, '請求'), old = o && days(o, D.today) > 40; return `<tr class="${s ? 's' : ''}" data-p="${esc(j.id)}"><td><input type="checkbox" class="ck" ${s ? 'checked' : ''} aria-label="選ぶ"></td><td class="${old ? 'sk x' : ''}">${esc(md(o))}</td><td>${esc(j.id)}</td><td>${esc(samaC(j.c))}</td><td>${esc(c.m || j.m)}　<span class="dt">${esc(j.n)}</span></td><td class="r">${j.y ? yen(j.y) : '−'}</td><td class="r"><b>${yen(rest(j))}</b></td><td class="r">${s ? `<input class="fi r n" data-y="${esc(j.id)}" inputmode="numeric" value="${esc(money(P.sel[j.id]))}">` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="none">ありません</td></tr>'}</tbody></table></div>
      <h2 style="margin-top:24px">入金の記録</h2><div class="card"><table><thead><tr><th>入金日</th><th>番号</th><th>お客様</th><th>種別</th><th>メモ</th><th class="r">金額</th><th></th></tr></thead><tbody>${R.map(p => `<tr style="cursor:default"><td>${esc(md(p.d))}</td><td>${esc(p.id)}</td><td>${esc(samaC(p.c))}</td><td>${esc(p.k)}</td><td>${esc(p.x)}</td><td class="r">${yen(p.y)}</td><td class="r"><button type="button" class="bt sm" data-rc="${esc(p.key)}">領収書</button> <button type="button" class="bt sm red" data-un="${esc(p.key)}">取消</button></td></tr>`).join('') || '<tr><td colspan="7" class="none">まだありません</td></tr>'}</tbody></table></div></div>
      <div class="card fm"><div class="fr"><label for="p_d">入金日</label><input class="fi" type="date" id="p_d" value="${esc(P.d)}"><span class="lb">種別</span><span class="tg" id="p_k" style="flex-wrap:wrap">${D.paykind.map(k => `<button type="button" class="${P.k === k ? 'on' : ''}">${esc(k)}</button>`).join('')}</span><label for="p_x">メモ</label><input class="fi" id="p_x" value="${esc(P.x)}"></div><div class="sum"><span>${n}件</span><b id="p_t">${yen(t)}円</b></div><button type="button" class="bt go" id="p_go" style="width:100%;padding:12px" ${n && t ? '' : 'disabled'}>入金を記録する</button></div></div></div>`;
  }
  M.addEventListener('click', async e => {
    if (E || !document.querySelector('.pay')) return; const q = s => e.target.closest(s); let b; if (q('[data-y]')) return;
    if (b = q('[data-p]')) { const id = b.dataset.p; if (P.sel[id] === undefined) P.sel[id] = S(rest(byJob[id]) || byJob[id].y || ''); else delete P.sel[id]; return drawPay(); }
    if (b = q('#p_k button')) { P.k = b.textContent; return drawPay(); }
    if (b = q('#p_go')) { b.disabled = true; const L = Object.keys(P.sel).map(id => ({id, d: P.d, k: P.k, y: num(P.sel[id]), x: P.x, key: rnd()})), r = await put('deskPay', [L], '入金を記録しました'); if (r) { P.sel = {}; P.x = ''; HS.pay.add(payOff(L)); } if (here('pay')) drawPay(); return; }
    if (b = q('[data-un]')) { const p = D.pay.find(x => x.key === b.dataset.un); if (!await ask(`${samaC(p.c)}　${yen(p.y)}円の入金を取り消しますか？`, [['もどる', null], ['取り消す', 1, 'go']])) return; b.disabled = true; if (await put('deskUnpay', [p.key], '取り消しました')) HS.pay.add(payOn([p])); if (here('pay')) drawPay(); return; }
    if (b = q('[data-rc]')) return receipt(D.pay.find(x => x.key === b.dataset.rc));
  });
  M.addEventListener('input', e => { if (E) return; const t = e.target; if (t.dataset.y) { P.sel[t.dataset.y] = t.value.replace(/,/g, ''); const s = Object.values(P.sel).reduce((a, x) => a + num(x), 0); $('p_t').textContent = yen(s) + '円'; $('p_go').disabled = !s; } if (t.id === 'p_d') P.d = t.value; if (t.id === 'p_x') P.x = t.value; });
  function receipt(p) {
    const j = byJob[p.id], v = docOf(p.id), r = v ? calc(v) : null, c = carOf[p.id] || {}, l = cli(p.c) || {}, o = {h: v && v.h ? v.h : who(p.c), k: (v && v.k) || l.k || '様', d: p.d, y: p.y, kind: p.k, no: p.id, for: `${c.m || (j && j.m) || ''}${c.no ? '（' + c.no + '）' : ''}　${j && j.g.includes('車検') ? '車検整備' : '整備'}代として`};
    const nt = r && r.total ? Math.round(r.nt * p.y / r.total) : 0; o.nt = nt; o.tax = r && p.y === r.total ? r.tax : Math.round((p.y - nt) / 11); o.base = p.y - nt - o.tax; // 一部だけの入金は、請求書の割合で分ける
    const w = document.createElement('div'); w.className = 'ov'; w.innerHTML = `<div class="wn"><h2>領収書</h2><div class="rc"><div class="fr" style="align-content:start"><label>宛名</label><span class="two"><input class="fi" data-o="h" value="${esc(o.h)}"><select class="fi" style="width:74px;padding-left:4px" data-o="k">${opt(['様', '御中', '殿'], o.k)}</select></span><label>日付</label><input class="fi" type="date" data-o="d" value="${esc(o.d)}"><label class="tp">但し</label><textarea class="fi" rows="3" data-o="for">${esc(o.for)}</textarea></div><div class="pv" id="rp"></div></div><div class="sv"><button type="button" class="bt" data-i="0">とじる</button><button type="button" class="bt" data-i="1">印刷</button><button type="button" class="bt go" data-i="2">PDFで保存</button></div></div>`;
    const draw = async () => { await V.seal(D.co); $('rp').replaceChildren(...K.receipt(o, D.co, 620 * 1.7 / 210 * 25.4).map(x => x.c)); }; w.oninput = e => { const k = e.target.dataset.o; if (k) { o[k] = e.target.value; draw(); } };
    w.onclick = async e => { if (e.target === w) return w.remove(); const b = e.target.closest('[data-i]'); if (!b) return; if (b.dataset.i === '0') return w.remove(); if (b.dataset.i === '1') { w.remove(); return K.print(K.receipt(o, D.co, 240)); } b.disabled = true; try { const x = await api('addDoc', [j.row, p.id, '領収書', K.b64(K.pdf(K.receipt(o, D.co, 240))), true]); w.remove(); toast(x.where + 'に保存しました\n' + x.name); } catch (x) { b.disabled = false; toast(x.message, true); } }; document.body.append(w); draw();
  }

  // ===== 車検の案内 =====
  const Q = {k: 'sk', m: ''}, ym = (y, n) => { const a = y.split('-').map(Number), t = a[0] * 12 + a[1] - 1 + n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
  function drawDue() {
    const t0 = D.today.slice(0, 7); Q.m = Q.m || t0; const one = c => K.cargo(c.no), dueOf = (c, m) => { if (!c.sk) return ''; if (Q.k === 'sk') return c.sk.slice(0, 7) === m ? c.sk : ''; const n = Q.k === '12' ? (one(c) ? 0 : 12) : one(c) ? 6 : 0; return n && ym(c.sk, -n) === m ? ym(c.sk, -n) + c.sk.slice(7) : ''; };
    const L = m => cars.filter(c => c.row && dueOf(c, m)).sort((a, b) => dueOf(a, m) < dueOf(b, m) ? -1 : 1), ms = Array.from({length: 7}, (_, i) => ym(t0, i - 1)), past = Q.k === 'sk' ? cars.filter(c => c.row && c.sk && c.sk < D.today && c.sk.slice(0, 7) < ms[0] && c.st !== '知らせない') : [], a = Q.m === 'past' ? past : L(Q.m);
    M.innerHTML = `<div class="pg"><div class="mo"><span class="tg">${[['sk', '車検'], ['12', '12ヶ月点検'], ['6', '6ヶ月点検']].map(x => `<button type="button" data-k="${x[0]}" class="${Q.k === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</span><span class="sp"></span>${past.length ? `<button type="button" class="chip${Q.m === 'past' ? ' on' : ''}" data-m="past">それより前<b>${past.length}</b></button>` : ''}${ms.map(m => `<button type="button" class="chip${Q.m === m ? ' on' : ''}" data-m="${m}">${m.slice(0, 4) === t0.slice(0, 4) ? '' : m.slice(0, 4) + '年'}${+m.slice(5)}月<b>${L(m).length}</b></button>`).join('')}</div><div class="card" style="padding:0"><table><thead><tr><th>${Q.k === 'sk' ? '満了日' : '点検の時期'}</th><th></th><th>車名</th><th>お客様</th><th>電話</th><th>前回の整備</th><th>対応</th><th></th></tr></thead><tbody>${a.map(c => { const d = Q.m === 'past' ? c.sk : dueOf(c, Q.m), n = days(D.today, d), l = cli(c.c) || {}, o = c.jobs.find(j => !did(j, '納車') && (Q.k !== 'sk' || j.g.includes('車検'))); return `<tr><td class="sk ${n < 0 ? 'x' : n <= 30 ? 'w' : ''}">${esc(sl(d))}<br><span class="dt" style="font-weight:400">${n < 0 ? -n + '日すぎ' : 'あと' + n + '日'}</span></td><td style="width:92px">${pl(c.no)}</td><td><button type="button" data-open="${esc(c.key)}" style="font-weight:700">${esc(c.m)}</button></td><td>${esc(sama(c.c, l.k))}</td><td>${esc(l.tel)}</td><td>${c.jobs[0] ? esc(md(day0(c.jobs[0])) + '　' + c.jobs[0].q) : ''}</td><td><select class="fi" style="width:120px" data-sta="${esc(c.key)}">${D.carst.map(s => `<option value="${esc(s)}"${s === c.st ? ' selected' : ''}>${esc(s || '未連絡')}</option>`).join('')}</select></td><td class="r">${o ? `<span class="sb">${esc(o.id)} ${esc(stage(o))}</span>` : `<button type="button" class="bt sm" data-rcp="${esc(c.key)}">受付</button>`}</td></tr>`; }).join('') || '<tr><td colspan="8" class="none">ありません</td></tr>'}</tbody></table></div></div>`;
  }
  M.addEventListener('click', e => {
    if (E) return; const q = s => e.target.closest(s); let b; if ((b = q('[data-k]')) && b.closest('.mo')) { Q.k = b.dataset.k; if (Q.m === 'past') Q.m = ''; return drawDue(); } if (b = q('[data-m]')) { Q.m = b.dataset.m; return drawDue(); }
    if (b = q('[data-open]')) { U.car = b.dataset.open; U.job = ''; U.q = ''; U.chip = 'all'; U.tab = 'his'; return go(''); } if (b = q('[data-rcp]')) return recept(cars.find(c => c.key === b.dataset.rcp)); if (b = q('[data-y0]')) { Y.y = b.dataset.y0; Y.m = ''; return drawSales(); } if (b = q('[data-mo]')) { Y.m = Y.m === b.dataset.mo ? '' : b.dataset.mo; return drawSales(); }
  });
  M.addEventListener('change', e => { const t = e.target; if (E || !t.dataset.sta) return; const c = cars.find(x => x.key === t.dataset.sta), o = vals(c, CARF); HS.due.add(carBack(c.no, {st: o.st})); o.st = c.st = t.value; put('deskCar', [c.row, c.no, o]); });

  // ===== 売上 =====
  const Y = {y: '', m: ''};
  /** 集計シートと同じ: 受付は受付日時の月、売上は請求の日付の月 */
  function drawSales() {
    const a = D.jobs.filter(j => j.y > 0 && (did(j, '請求') || did(j, '入金'))).map(j => ({j, d: on(j, '請求') || on(j, '入金') || j.u})), u = D.jobs.filter(j => j.u).map(j => ({j, d: j.u})), ys = [...new Set(a.concat(u).map(x => x.d.slice(0, 4)))].sort().reverse(); Y.y = Y.y || ys[0] || D.today.slice(0, 4);
    const of = (l, p) => l.filter(x => x.d.startsWith(p)), y = of(a, Y.y), v = of(u, Y.y), sum = (l, f) => l.filter(f || (() => true)).reduce((t, x) => t + x.j.y, 0), n = x => x ? yen(x) : '', ms = [...new Set(y.concat(v).map(x => x.d.slice(0, 7)))].sort().reverse(), P = Y.m || Y.y, z = of(y, P), w = of(v, P), kd = k => x => x.j.g.includes(k), R = (t, c) => `<td class="r${c ? ' ' + c : ''}">${t}</td>`;
    const by = f => { const o = {}; z.forEach(x => { const k = f(x.j) || '（なし）'; (o[k] = o[k] || {n: 0, y: 0}).n++; o[k].y += x.j.y; }); return Object.entries(o).sort((p, q) => q[1].y - p[1].y); };
    const T = (h, l) => `<div class="card" style="padding:0"><table><thead><tr><th>${h}</th><th class="r">請求</th><th class="r">売上（税込）</th></tr></thead><tbody>${l.map(x => `<tr><td>${esc(x[0])}</td>${R(x[1].n)}${R(yen(x[1].y))}</tr>`).join('') || '<tr><td colspan="3" class="none">ありません</td></tr>'}</tbody></table></div>`;
    const st = (l, all) => [...D.staff, ''].filter(t => all.some(x => who1(x.j) === t)).map(t => [t, l.filter(x => who1(x.j) === t)]), who1 = j => D.staff.includes(j.t) ? j.t : '', nm = t => t ? wh(t) : '<span class="dt">担当なし</span>';
    const row = (h, l, m) => `<tr${m ? ` class="jb" data-mo="${m}" style="cursor:pointer${Y.m === m ? ';background:var(--soft)' : ''}"` : ''}><td><b>${h}</b></td>${R(n(of(v, m || Y.y).length))}${R(n(l.length))}${R(`<b>${n(sum(l))}</b>`)}${R(n(sum(l) - l.reduce((t, x) => t + rest(x.j), 0)))}${R(n(l.reduce((t, x) => t + rest(x.j), 0)))}${D.kinds.map(k => R(n(sum(l, kd(k))), 'om')).join('')}</tr>`;
    const line = (h, p, q) => `<tr><td>${h}</td>${R(n(p.length))}${D.kinds.map(k => R(n(p.filter(kd(k)).length))).join('')}${R(n(q.length))}${R(n(sum(q)))}</tr>`, zs = st(z, z.concat(w)), mu = ms.slice().reverse(), old = i => mu.length - i > 4 ? 'om' : '';
    const M12 = (h, all, f) => `<div class="card" style="padding:0"><table class="m12"><thead><tr><th>${h}</th>${mu.map((m, i) => `<th class="r ${old(i)}">${+m.slice(5)}月</th>`).join('')}<th class="r">合計</th></tr></thead><tbody>${st(all, all).map(x => `<tr><td>${nm(x[0])}</td>${mu.map((m, i) => R(n(f(of(x[1], m))), old(i))).join('')}${R(`<b>${n(f(x[1]))}</b>`)}</tr>`).join('')}<tr><td><b>合計</b></td>${mu.map((m, i) => R(`<b>${n(f(of(all, m)))}</b>`, old(i))).join('')}${R(`<b>${n(f(all))}</b>`)}</tr></tbody></table></div>`;
    M.innerHTML = `<div class="pg sa"><div class="mo">${ys.map(v => `<button type="button" class="chip${v === Y.y ? ' on' : ''}" data-y0="${v}">${v}年</button>`).join('')}</div><div class="card" style="padding:0"><table><thead><tr><th>月</th><th class="r">受付</th><th class="r">請求</th><th class="r">売上（税込）</th><th class="r">入金済み</th><th class="r">入金待ち</th>${D.kinds.map(k => `<th class="r om">${esc(k)}</th>`).join('')}</tr></thead><tbody>${ms.map(m => row(+m.slice(5) + '月', of(y, m), m)).join('')}${row('合計', y)}</tbody></table></div>
      <h2 style="margin-top:22px">${Y.m ? +Y.m.slice(5) + '月' : Y.y + '年'}の担当ごと</h2><div class="card" style="padding:0"><table class="tt"><thead><tr><th>担当</th><th class="r">受付</th>${D.kinds.map(k => `<th class="r">${esc(k)}</th>`).join('')}<th class="r">請求</th><th class="r">売上（税込）</th></tr></thead><tbody>${zs.map(x => line(nm(x[0]), w.filter(q => who1(q.j) === x[0]), x[1])).join('')}${line('<b>合計</b>', w, z)}</tbody></table></div>
      <div class="two2"><div><h2>担当ごとの受付台数</h2>${M12('担当', v, l => l.length)}</div><div><h2>担当ごとの売上（税込）</h2>${M12('担当', y, sum)}</div></div>
      <h2 style="margin-top:22px">${Y.m ? +Y.m.slice(5) + '月' : Y.y + '年'}の内訳</h2><div class="two2" style="margin-top:0">${T('お客様', by(j => who(j.c)).slice(0, 30))}${T('区分', by(j => (j.g || []).join('・')))}</div></div>`;
  }

  // ===== 原因をさがす（管理表の「依頼内容」のボタン。why.js） =====
  let plus = null; // 見積書を開いたら入れるもの
  const Why = window.LHWhy({esc, send, toast, job: id => byJob[id], car: id => carOf[id], ix: id => ((D && D.why) || {})[id] || '', got: (id, ix) => { if (D) { D.why = {...D.why, [id]: ix}; keep(); } }, est: (id, p) => { plus = {id, p}; go('slip/' + id + '/est'); },
    ready: async id => { for (let t = Date.now(); !T1.sent(id) && Date.now() - t < 20000;) await new Promise(r => setTimeout(r, 150)); if (!T1.sent(id)) throw new Error('依頼内容をまだ保存できていません。つながってから押してください'); }});

  // ===== 管理表（「2026」の表。grid.js） =====
  const T1 = window.LHGrid({why: Why, ub: () => ubtn(), M, $, esc, S, fold, md, sl, K, yen, rnd, sug, cliSug, who, samaC, pl, stage, none, docSt, IS, no5, toast, ask, api, put, apply, load, login, go, D: () => D, live: () => live, byJob: id => byJob[id], cars: () => cars, hold: n => { busy += n; if (n > 0) { wr++; unwatch(); } else watch(0); state(); }, off: v => { off = v; state(); }, car: id => { U.car = carOf[id].key; U.job = id; U.q = ''; U.chip = 'all'; U.tab = 'his'; go(''); }});

  // ===== 料金表と整備セット（price.js） =====
  const T2 = window.LHPrice({ub: () => ubtn(), hot, M, $, esc, S, nk, fold, num, yen, money, rnd, sug, toast, ask, api, put, apply, load, login, find, itemH, words: WORDS, D: () => D, live: () => live, off: v => { off = v; state(); }});

  // ===== 車のページの写真（pics.js） =====
  const Pic = window.LHPics({M, esc, md, day0, send, toast, D: () => D, car: () => theCar(), count: () => { const c = theCar(), b = document.querySelector('[data-tab="pic"]'); if (c && b) b.textContent = '写真' + (Pic.count(c) ? '（' + Pic.count(c) + '）' : ''); }});

  // ===== お客様台帳と車両台帳（ledger.js） =====
  const openCar = (key, q) => { U.car = key; U.job = ''; U.q = q; U.chip = 'all'; U.tab = 'his'; go(''); if ($('car')) document.querySelector('.cars').classList.add('v'); };
  const T3 = window.LHLedger({ub: () => ubtn(), hot, M, $, esc, S, nk, fold, yen, money, rnd, sl, cliSug, who, toast, ask, api, put, apply, load, login, rest, tail, eku: K.EKU, billed: j => !!on(j, '請求'), D: () => D, live: () => live, cars: () => cars, off: v => { off = v; state(); }, car: row => openCar('c' + row, ''), cli: n => { const c = cars.find(x => nk(x.c) === nk(n) || x.jobs.some(j => nk(j.c) === nk(n))); if (c) openCar(c.key, who(n)); else toast('車も案件も、まだありません'); }});

  // ===== はじめ =====
  const k0 = store(KEEP); if (k0 && k0.v === 1 && Date.now() - k0.t < 3 * 864e5) { D = k0.d; index(); } bar(); if (location.hash) route(); else if (D) render(); hash = location.hash.slice(1); load();
  setInterval(() => { if (!document.hidden && live && !busy && Date.now() - lastAt > (fail > 2 ? 90000 : 600000)) load(); }, 5000); addEventListener('focus', () => { if (!ear) { fail = 0; watch(0); } }); // 全部の読み直しは10分ごと。すぐ取り込めないときだけ90秒ごと
  if ('serviceWorker' in navigator && location.protocol === 'https:') { // 新しい版が出たら、触っていないとき（1分）に自分で入れ替える。開いたままの画面も新しくなる
    const sw = navigator.serviceWorker, IDLE = 60000, CHECK = 600000; let had = !!sw.controller, last = 0, fresh = false, at = Date.now(), reg = null;
    ['pointerdown', 'keydown', 'wheel'].forEach(k => addEventListener(k, () => { last = Date.now(); }, {capture: true, passive: true}));
    const swap = () => { if (fresh && !busy && !loading && !dirty() && !typing() && !T1.wait() && !T2.wait() && !T3.wait() && (!last || Date.now() - last > (lost || (hist() && hist().n()) ? 600000 : IDLE))) { fresh = false; location.reload(); } };
    const check = () => { if (reg && Date.now() - at > CHECK) { at = Date.now(); reg.update().catch(() => {}); } swap(); };
    sw.addEventListener('controllerchange', () => { if (had) { fresh = true; swap(); } had = true; }); sw.register('sw.js').then(r => { reg = r; }).catch(() => {}); setInterval(check, 5000); addEventListener('focus', check);
  }
})();
