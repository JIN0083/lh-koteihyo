// お客様台帳と車両台帳の一覧（desk.html#list）。シートの行をそのまま直す。書いたらすぐ画面に出し、あとから1行ずつ送る（Code.gs の deskCli・deskCar・deskDrop）
window.LHLedger = function (X) {
  const {M, $, esc, S, nk, fold, yen, money, rnd, sl} = X, D = X.D, MAX = 200;
  const FROM = ['紹介', 'Google', 'Instagram', 'TikTok', '看板・通りがかり', '前からのお客様', 'その他'], day = s => s ? sl(s).slice(2) : '';
  // [項目, 見出し, 形]。形: 配列=選ぶ、n=数字、d=日付、=で始まるものは計算（書けない）
  const V = {
    cli: {t: 'お客様台帳', one: 'お客様', u: '人', fn: 'deskCli', key: 'c', need: 'お客様の名前を入れてください', src: () => D().clients, C: [['c', 'お客様'], ['k', '敬称', () => ['様', '御中', 'さん', '殿']], ['tel', '電話'], ['z', '郵便番号'], ['a', '住所'], ['mail', 'メール'], ['from', 'きっかけ', () => ['', ...FROM]], ['x', 'メモ'], ['cars', '台数', '='], ['n', '入庫', '='], ['d0', '初回', '='], ['d1', '最終', '='], ['y', '売上（税込）', '='], ['due', '未入金', '='], ['sk', '車検満了', '=']]},
    car: {t: '車両台帳', one: '車', u: '台', fn: 'deskCar', key: 'no', need: '登録番号を入れてください', src: () => X.cars().filter(c => c.row).sort((a, b) => a.row - b.row), C: [['no', '登録番号'], ['m', '車名'], ['c', 'お客様'], ['mk', 'メーカー'], ['fr', '初度登録'], ['sk', '車検満了日', 'd'], ['st', '車検の案内', () => D().carst], ['km', '走行距離', 'n'], ['ty', '型式'], ['ts', '指定番号'], ['rb', '類別'], ['wt', '重量kg', 'n'], ['gw', '総重量kg', 'n'], ['eco', '重量税区分', () => ['', ...X.eku]], ['vin', '車台番号'], ['x', 'メモ']]}};
  Object.values(V).forEach(v => { v.F = v.C.filter(c => c[2] !== '=').map(c => c[0]); v.ty = {}; v.C.forEach(c => v.ty[c[0]] = c[2]); v.rows = []; });
  const G = {v: 'cli', q: '', s: null, all: false}, nums = x => S(x).normalize('NFKC').replace(/[,\s]|km|kg/gi, ''); let pend = {}, fly = null, tm = 0, flash = '';
  const H = window.LHUndo(X.ub), wait = () => { X.toast('保存しているところです', true); return null; }; // 1つ前に戻す
  const cur = () => V[G.v], rowOf = id => { for (const k in V) { const o = V[k].rows.find(r => r.id === id); if (o) return [V[k], o]; } return []; };

  // ===== シートの中身と合わせる =====
  function sync() {
    if (!X.live()) return; const T = stat();
    Object.values(V).forEach(v => {
      const src = v.src(), left = v.rows.slice(), take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; }, id = r => nk(r[v.key]);
      const p1 = src.map(r => take(o => o.b && o.b.row === r.row && (nk(o.b.was) === id(r) || nk(o[v.key]) === id(r)))), p2 = src.map((r, i) => p1[i] || take(o => o.b && nk(o.b.was) === id(r)) || take(o => !o.b && o.sent && nk(o[v.key]) === id(r)));
      const out = src.map((r, i) => { const o = p2[i] || {id: rnd()}, w = Object.assign({}, fly && fly[o.id], pend[o.id]); v.F.forEach(k => o[k] = w[k] === undefined ? S(r[k]) : w[k]); o.b = {row: r.row, was: S(r[v.key])}; delete o.sent; if (v === V.cli) Object.assign(o, T[id(r)] || {cars: 0, n: 0, d0: '', d1: '', y: 0, due: 0, sk: ''}); else o.n = r.jobs.length; return o; });
      v.rows = left.filter(o => !o.b && !(o.sent && !fly)).concat(out);
    });
  }
  /** お客様ごとの台数・入庫・売上など。シートの自動の欄と同じ数え方（売上は請求の日付があるもの） */
  function stat() {
    const T = {}, at = c => { const k = nk(c); return k && (T[k] = T[k] || {P: new Set(), cars: 0, n: 0, d0: '', d1: '', y: 0, due: 0, sk: ''}); };
    D().jobs.forEach(j => { const o = at(j.c); if (!o) return; const p = X.tail(j.n); if (p !== null) o.P.add(p); o.n++; if (j.u) { if (!o.d0 || j.u < o.d0) o.d0 = j.u; if (j.u > o.d1) o.d1 = j.u; } if (X.billed(j)) { o.y += j.y || 0; o.due += X.rest(j); } });
    V.car.src().forEach(c => { const o = at(c.c); if (!o) return; const p = X.tail(c.no); if (p !== null) o.P.add(p); if (c.sk && (!o.sk || c.sk < o.sk)) o.sk = c.sk; }); Object.values(T).forEach(o => { o.cars = o.P.size; delete o.P; }); return T;
  }
  const kick = ms => { clearTimeout(tm); tm = setTimeout(flush, ms); }, put = (o, k, v, quiet) => { if (S(o[k]) === v) return; if (!quiet) H.add(edit(o, k, S(o[k])), o.id + k); o[k] = v; (pend[o.id] = pend[o.id] || {})[k] = v; if (o.b || o.done) kick(350); };
  async function flush() {
    if (fly) return; const id = Object.keys(pend).find(i => { const [v, o] = rowOf(i); if (!o) { delete pend[i]; return false; } return (o.b || o.done) && S(o[v.key]).trim(); }); if (!id) return; const [v, o] = rowOf(id), was = pend[id], send = {}; v.F.forEach(k => send[k] = S(o[k])); fly = {[id]: was}; delete pend[id]; if (!o.b) o.sent = 1;
    try { const r = await X.api(v.fn, [o.b ? o.b.row : 0, o.b ? o.b.was : '', send]); if (o.b) o.b.was = send[v.key].trim(); fly = null; X.off(false); X.apply(r); paint(true); if (r.n) X.toast('案件と車両台帳の名前も合わせました（' + r.n + '件）'); if (Object.keys(pend).length) kick(30); }
    catch (e) {
      fly = null; if (/未申請|未承認|合言葉/.test(e.message)) return X.login(e.message); delete o.sent; if (/通信/.test(e.message)) { pend[id] = {...was, ...pend[id], again: 1}; X.off(true); return kick(8000); }
      if (!o.b && was.again && /もう台帳/.test(e.message)) { o.sent = 1; return X.load(); } X.toast(e.message, true); if (!o.b) delete o.done; if (/変更されました/.test(e.message)) X.load(); sync(); paint(); // 断られたら、シートの内容に戻す
    }
  }

  // ===== 1つ前に戻す =====
  const edit = (o, k, v) => Object.assign(() => { const [w] = rowOf(o.id), was = S(o[k]); if (!w || was === v) return; put(o, k, v, true); see(w, o, k); return edit(o, k, was); }, {of: o});
  /** 足した行を消す・消した行を足す（シートでは、いちばん下に入る） */
  const added = (v, o) => async () => { if (!v.rows.includes(o)) return; if (!o.b || (fly && fly[o.id])) return wait(); delete pend[o.id]; if (!await X.put('deskDrop', [v === V.cli ? 'cli' : 'car', o.b.row, o.b.was], '消しました')) return false; paint(); return dropped(v, o); };
  const dropped = (v, o) => () => { delete o.b; delete o.sent; o.done = 1; v.rows = [o].concat(v.rows.filter(x => x !== o)); pend[o.id] = {}; kick(30); see(v, o, v.key); return added(v, o); };
  function see(v, o, k) {
    const b = $('lb'); if (!b) return; const a = document.activeElement; if (b.contains(a)) a.blur(); if (cur() !== v) { G.v = v === V.cli ? 'cli' : 'car'; G.s = null; } let i = list(v).indexOf(o); if (i < 0) { G.q = $('lq').value = ''; i = list(v).indexOf(o); } if (i >= MAX) G.all = true; paint();
    setTimeout(() => X.hot($('lb') && $('lb').querySelector(`[data-lr="${o.id}"] [data-lf="${k}"]`)), 150); // 欄から出たあとの描き直しが済んでから
  }

  // ===== 描く =====
  const val = (v, o, k) => v.ty[k] === 'n' ? money(o[k]) : v.ty[k] !== '=' ? S(o[k]) : k === 'y' || k === 'due' ? (o[k] ? yen(o[k]) : '') : /^(d0|d1|sk)$/.test(k) ? day(o[k]) : S(o[k] || '');
  const cell = (v, o, c) => {
    const [k, l, t] = c, x = val(v, o, k), a = `data-lf="${k}" aria-label="${l}"`; if (t === '=') return `<span class="lc e f-${k}" data-l="${l}"><span>${esc(x)}</span></span>`;
    if (typeof t === 'function') { const L = t(); return `<label class="lc f-${k}" data-l="${l}"><select ${a}>${(L.includes(x) ? L : [x, ...L]).map(q => `<option${q === x ? ' selected' : ''}>${esc(q)}</option>`).join('')}</select></label>`; }
    return `<label class="lc f-${k}" data-l="${l}"><input ${a} class="${t === 'n' ? 'r' : ''}${t === 'd' && !x ? ' em' : ''}" ${t === 'd' ? 'type="date"' : t === 'n' ? 'inputmode="numeric"' : k === 'tel' ? 'inputmode="tel"' : ''} value="${esc(x)}" title="${/^(c|a|x|m|mail|vin)$/.test(k) ? esc(x) : ''}" autocomplete="off" spellcheck="false"></label>`;
  };
  const line = (v, o) => `<div class="lr${o.b ? '' : ' nw'}${o.id === flash ? ' fl' : ''}" data-lr="${o.id}"><button type="button" class="op" data-la="open" tabindex="-1"${o.b ? '' : ' disabled'}>履歴</button>${v.C.map(c => cell(v, o, c)).join('')}<button type="button" class="x" data-la="del" tabindex="-1" aria-label="消す">×</button></div>`;
  function list(v) {
    const w = G.q.normalize('NFKC').trim().split(/\s+/).map(fold).filter(Boolean), a = v.rows.filter(o => !o.b || (w.every(x => fold(v.F.map(k => o[k]).join(' ')).includes(x)))); if (!G.s) return a; const [k, d] = G.s, n = v.ty[k] === 'n' || (v.ty[k] === '=' && !/^(d0|d1|sk)$/.test(k)), g = o => n ? Number(nums(o[k])) || 0 : S(o[k]);
    return a.sort((p, q) => { if (!p.b !== !q.b) return p.b ? 1 : -1; const x = g(p), y = g(q); if (!x !== !y) return x ? -1 : 1; return (n ? x - y : x < y ? -1 : x > y ? 1 : 0) * d; }); // 空の欄は、いつも下
  }
  function draw() {
    if (!X.live()) { M.innerHTML = '<div class="ld">読み込んでいます…</div>'; return; }
    sync(); if (!$('lz')) {
      M.innerHTML = `<div class="zz" id="lz"><div class="zt"><span class="tg"><button type="button" data-lv="cli">お客様台帳</button><button type="button" data-lv="car">車両台帳</button></span><input class="fi" id="lq" placeholder="さがす" autocomplete="off" spellcheck="false"><span class="sp"></span><span id="ln"></span><button type="button" class="bt go" data-la="add"></button></div><div class="zb" id="lb"></div></div>`;
      const z = $('lz'); z.onclick = click; z.onchange = change; z.oninput = input; z.onkeydown = key; z.addEventListener('focusout', out); $('lq').value = G.q;
    }
    paint();
  }
  /** 書いている欄には触らずに合わせる。書いていなければ、全部描き直す */
  function paint(show) {
    const b = $('lb'); if (!b) return; const v = cur(), z = $('lz'), a = document.activeElement, on = a && b.contains(a) && a.matches('input,select'), L = list(v), n = L.filter(o => o.b).length; z.querySelectorAll('[data-lv]').forEach(x => x.classList.toggle('on', x.dataset.lv === G.v)); z.querySelector('[data-la=add]').textContent = G.v === 'cli' ? '新規顧客登録' : '＋ ' + v.one + 'を足す'; $('ln').innerHTML = `<b>${n}</b>${v.u}`;
    if (!on) {
      const t = b.scrollTop, m = G.all ? L : L.slice(0, MAX); b.className = 'zb lv-' + G.v; b.innerHTML = `<div class="lr h"><span></span>${v.C.map(c => `<button type="button" data-ls="${c[0]}" class="f-${c[0]} ${c[2] === 'n' || c[2] === '=' ? 'r' : ''}">${c[1]}${G.s && G.s[0] === c[0] ? (G.s[1] > 0 ? '▲' : '▼') : ''}</button>`).join('')}<span></span></div>${m.map(o => line(v, o)).join('') || '<div class="none">見つかりません</div>'}${L.length > m.length ? `<button type="button" class="ad" data-la="more">ほか ${L.length - m.length}${v.u}も出す</button>` : ''}`; b.scrollTop = t;
      if (flash && show) { const f = b.querySelector('.fl'); if (f) f.scrollIntoView({block: 'nearest'}); flash = ''; } return;
    }
    b.querySelectorAll('[data-lr]').forEach(e => { const o = v.rows.find(r => r.id === e.dataset.lr); if (!o) return e.remove(); e.classList.toggle('nw', !o.b); e.firstChild.disabled = !o.b; v.C.forEach(c => { const i = e.querySelector('.f-' + c[0]).firstElementChild, x = val(v, o, c[0]); if (i === a) return; if (c[2] === '=') { if (i.textContent !== x) i.textContent = x; } else if (i.value !== x) i.value = x; }); });
  }
  let rt = 0; const later = () => { clearTimeout(rt); rt = setTimeout(() => { const a = document.activeElement; if ($('lb') && !($('lb').contains(a) && a.matches('input,select'))) paint(); }, 120); };

  // ===== 書く =====
  const rowAt = e => { const r = e && e.closest && e.closest('[data-lr]'); return r ? cur().rows.find(o => o.id === r.dataset.lr) : null; };
  function change(e) {
    const t = e.target, k = t.dataset.lf, o = rowAt(t), v = cur(); if (!o || !k) return; let x = v.ty[k] === 'n' ? nums(t.value) : t.value.trim();
    if (v.ty[k] === 'n' && x !== '' && !isFinite(Number(x))) { X.toast('数字を入れてください', true); return void (t.value = val(v, o, k)); } if (k === v.key && !x && o.b) { X.toast(v.need, true); return void (t.value = o[k]); }
    if (k === v.key && v.rows.some(r => r !== o && nk(r[k]).replace(/[-‐―ー−・.]/g, '') === nk(x).replace(/[-‐―ー−・.]/g, ''))) { X.toast('「' + x + '」は、もう台帳にあります', true); return void (t.value = o.b ? o[k] : ''); }
    t.classList.toggle('em', v.ty[k] === 'd' && !x); if (v.ty[k] !== 'd') t.value = v.ty[k] === 'n' ? money(x) : x; put(o, k, x);
  }
  function input(e) {
    const t = e.target; if (t.id === 'lq') { G.q = t.value; G.all = false; return paint(); }
    if (G.v === 'car' && t.dataset.lf === 'c') X.cliSug(t, c => { t.value = X.who(c.c); t.dispatchEvent(new Event('change', {bubbles: true})); step(t, 1); });
  }
  const step = (t, d) => { const a = [...t.closest('[data-lr]').querySelectorAll('[data-lf]')], n = a[a.indexOf(t) + d]; if (n) { n.focus(); if (n.select) n.select(); } return !!n; };
  function key(e) {
    if (e.isComposing || e.keyCode === 229) return; const t = e.target, k = t.dataset.lf, up = e.key === 'ArrowUp'; if (!k) { if (t.id === 'lq' && e.key === 'Enter') t.blur(); return; } const o = rowAt(t);
    if (e.key === 'Escape') { t.value = val(cur(), o, k); return t.blur(); } if (t.tagName !== 'INPUT' || !(e.key === 'Enter' || ((up || e.key === 'ArrowDown') && t.type !== 'date'))) return; e.preventDefault();
    if (!o.b && e.key === 'Enter') { if (!step(t, 1)) t.blur(); return; } // 新しい行は、右へ進む
    const r = t.closest('[data-lr]'), m = up ? r.previousElementSibling : r.nextElementSibling, n = m && m.querySelector(`[data-lf="${k}"]`); if (n) { n.focus(); n.select(); } else t.blur();
  }
  /** 新しい行は、欄から出たときに名前（登録番号）があれば送る。何も書いていなければ消す */
  function out(e) {
    const o = rowAt(e.target), v = cur(), to = e.relatedTarget; if (o && !o.b && !o.sent && rowAt(to) !== o) setTimeout(() => {
      if (rowAt(document.activeElement) === o) return; if (S(o[v.key]).trim()) { if (!o.done) { H.cut(o); H.add(added(v, o)); } o.done = 1; flash = o.id; pend[o.id] = pend[o.id] || {}; kick(30); } else if (v.F.every(k => typeof v.ty[k] === 'function' || S(o[k]) === '')) { v.rows = v.rows.filter(x => x !== o); delete pend[o.id]; } else X.toast(v.need, true); }, 60);
    later();
  }
  async function click(e) {
    const q = s => e.target.closest(s), v = cur(); let b; if (b = q('[data-lv]')) { if (G.v === b.dataset.lv) return; G.v = b.dataset.lv; G.s = null; G.all = false; paint(); $('lb').scrollTop = 0; return; }
    if (b = q('[data-ls]')) { const k = b.dataset.ls, n = v.ty[k] === '=' && !/^sk$/.test(k) ? -1 : 1; G.s = !G.s || G.s[0] !== k ? [k, n] : G.s[1] === n ? [k, -n] : null; paint(); return void ($('lb').scrollTop = 0); }
    if (!(b = q('[data-la]'))) return; const a = b.dataset.la, o = rowAt(b);
    if (a === 'more') { G.all = true; return paint(); }
    if (a === 'add') { let n = v.rows.find(x => !x.b && !x.sent); if (!n) { n = {id: rnd()}; v.F.forEach(k => n[k] = typeof v.ty[k] === 'function' ? v.ty[k]()[0] : ''); v.rows.unshift(n); } document.activeElement.blur(); paint(); $('lb').scrollTop = 0; return $('lb').querySelector(`[data-lr="${n.id}"] [data-lf="${v.key}"]`).focus(); }
    if (a === 'open') return v === V.car ? X.car(o.b.row) : X.cli(o.c);
    if (a === 'del') {
      if (!o.b && !o.sent) { v.rows = v.rows.filter(x => x !== o); delete pend[o.id]; return paint(); } if (!o.b || (fly && fly[o.id])) return X.toast('保存しているところです', true);
      if (v === V.cli && (o.n || V.car.rows.some(c => nk(c.c) === nk(o.c)))) return X.toast(o.n ? '案件があるお客様は消せません' : '車両台帳に車があるお客様は消せません', true);
      if (!await X.ask(`「${o[v.key]}${v === V.car && o.m ? '　' + o.m : ''}」を${v.t}から消しますか？`, [['もどる', null], ['消す', 1, 'red']])) return; delete pend[o.id]; b.disabled = true; if (await X.put('deskDrop', [G.v, o.b.row, o.b.was], '消しました')) { H.add(dropped(v, o)); paint(); } else b.disabled = false;
    }
  }
  return {draw, hist: H, again: () => { sync(); if ($('lz')) paint(); }, wait: () => !!(fly || Object.keys(pend).length || Object.values(V).some(v => v.rows.some(o => !o.b && S(o[v.key]).trim())))};
};
