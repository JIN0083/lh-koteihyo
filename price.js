// 料金表と整備セット（desk.html#price）。シートの行をそのまま直す。書いたらすぐ画面に出し、あとからまとめて送る（Code.gs の deskPrice・deskPack）
window.LHPrice = function (X) {
  const {M, $, esc, S, nk, fold, num, yen, money, rnd} = X, D = X.D;
  const KIND = ['作業', '部品', '課税の諸費用', '税込の費用', '非課税の諸費用', '値引き'], HIDE = '出さない', FEE = KIND.slice(2, 5), NUM = {h: 1, l: 1, p: 1}, LOCK = ['1年車検', '2年車検'];
  const COL = [['t', '種類'], ['n', '項目'], ['w', '方法'], ['h', '工数'], ['l', '工賃・金額'], ['p', '部品単価'], ['u', '単位'], ['m', 'メモ']], KEY = COL.map(c => c[0]);
  const G = {v: 'price', f: '', q: ''}; let rows = [], sets = [], pend = {}, fly = null, tm = 0, flash = '';
  const H = window.LHUndo(X.ub), wait = () => { X.toast('保存しているところです', true); return null; }; // 1つ前に戻す
  const nums = x => S(x).normalize('NFKC').replace(/[,¥円\s]/g, ''), low = window.matchMedia('(max-width:820px)');

  // ===== シートの中身と合わせる =====
  /** 送っていない直しは残して、シートの行に合わせる。行はコード、なければ名前で見分ける */
  function sync() {
    const raw = (D().price || {}).raw; if (!raw) return; const left = rows.slice(), take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
    const same = raw.map(r => take(o => o.b && r.k && o.b.k === r.k && o.b.n === r.n)), code = raw.map((r, i) => same[i] || take(o => o.b && r.k && o.b.k === r.k)), all = raw.map((r, i) => code[i] || take(o => !!o.sent === !o.b && nk(o.n) === nk(r.n) && nk(o.w) === nk(r.w)) || null);
    const out = raw.map((r, i) => { const o = all[i] || {id: rnd()}, w = Object.assign({}, fly && fly[o.id], pend[o.id]); KEY.forEach(k => o[k] = w[k] === undefined ? S(r[k]) : w[k]); o.k = r.k; o.b = {row: r.row, k: r.k, n: r.n, w: r.w}; delete o.sent; return o; });
    rows = left.filter(o => !o.b && !(o.sent && !fly)).concat(out); // まだ送っていない新しい行は、いちばん上に残す
    const S0 = (D().price || {}).sets || [], busy = s => s.dirty || s.fly; sets = S0.map(s => { const o = sets.find(x => x.was === s.n) || {id: rnd()}; if (busy(o)) return o; o.was = o.n = s.n; o.base = s.items.map(x => ({n: S(x.n), q: S(x.q)})); if (!same_(o.items, o.base)) o.items = o.base.map(x => ({...x})); o.h = shot(o); return o; }).concat(sets.filter(s => !S0.some(x => x.n === s.was) && (busy(s) || !s.was)));
  }
  const full = a => (a || []).filter(x => S(x.n).trim()), same_ = (a, b) => JSON.stringify(full(a).map(x => [x.n, nums(x.q)])) === JSON.stringify(full(b).map(x => [x.n, nums(x.q)]));
  const kick = ms => { clearTimeout(tm); tm = setTimeout(flush, ms); }, ready = o => o.b || S(o.n).trim();
  async function flush() {
    if (fly) return; const ids = Object.keys(pend).filter(id => { const o = rows.find(r => r.id === id); if (!o) { delete pend[id]; return false; } return ready(o) && (o.b || o.done); }), st = sets.find(s => s.dirty && full(s.items).length && S(s.n).trim() && (s.was || s.done));
    if (!ids.length && !st) return; fly = {}; let r;
    try {
      if (ids.length) {
        const list = ids.map(id => { const o = rows.find(x => x.id === id), v = pend[id]; fly[id] = v; delete pend[id]; if (v.del) return {...o.b, del: 1}; if (o.b) return {...o.b, set: v}; o.sent = 1; const n = {}; KEY.forEach(k => { if (S(o[k]) !== '') n[k] = o[k]; }); return {add: id, set: n, ...(o.code ? {code: o.code} : {})}; });
        r = await X.api('deskPrice', [list]); if (r.miss) X.toast('シートで変わっていた行があるので、読み直しました', true);
      } else { st.fly = 1; st.dirty = 0; const now = full(st.items).map(x => ({n: x.n.trim(), q: nums(x.q)})); r = await X.api('deskPack', [st.was || '', st.n.trim(), now, st.base || [], (!st.was && st.bf) || '']); st.was = st.n = st.n.trim(); st.base = now; }
      if (st) st.fly = 0; const was = fly; fly = null; X.off(false); X.apply(r); paint(Object.keys(was)); if (Object.keys(pend).length || sets.some(s => s.dirty)) kick(50);
    } catch (e) {
      const net = /通信/.test(e.message), was = fly; fly = null; if (/未申請|未承認|合言葉/.test(e.message)) return X.login(e.message);
      if (net) { Object.keys(was).forEach(id => { pend[id] = {...was[id], ...pend[id]}; const o = rows.find(x => x.id === id); if (o) delete o.sent; }); if (st && st.fly) { st.fly = 0; st.dirty = 1; } X.off(true); kick(8000); }
      else { X.toast(e.message, true); if (st && st.fly) { st.fly = 0; if (/書き直されて|消えて/.test(e.message)) { st.items = null; X.load(); } else st.dirty = 0; st.bad = 1; } Object.keys(was).forEach(id => { const o = rows.find(x => x.id === id); if (o && !o.b) { delete o.sent; delete o.done; } }); sync(); paint(); } // 断られたら、シートの内容に戻す
    }
  }
  const put = (o, k, v, quiet) => { if (S(o[k]) === v) return; if (!quiet) H.add(edit(o, k, S(o[k])), o.id + k); o[k] = v; (pend[o.id] = pend[o.id] || {})[k] = v; kick(250); };

  // ===== 1つ前に戻す =====
  const edit = (o, k, v) => Object.assign(() => { const was = S(o[k]); if (!rows.includes(o) || gone(o) || was === v) return; put(o, k, v, true); if (o.t === '設定' && k === 'l') { D().price.rate = Number(v); paint(); X.hot($('zh')); } else see(o, k); return edit(o, k, was); }, {of: o});
  const drop = o => { o.k0 = o.k; pend[o.id] = {del: 1}; const el = $('zb').querySelector(`[data-zr="${o.id}"]`); if (el) el.remove(); flush(); };
  /** 足した行を消す・消した行を足す（前のコードで足すので、元の場所に戻る） */
  const added = o => () => { if (!rows.includes(o) || gone(o)) return; if (!o.b || (fly && fly[o.id])) return wait(); drop(o); return dropped(o); };
  const dropped = o => () => { const v = {}; KEY.forEach(k => v[k] = S(o[k])); const n = {id: rnd(), ...v, k: '', code: o.k0 || '', done: 1}; H.cut(o); rows.unshift(n); pend[n.id] = {}; kick(50); see(n, 'n'); return added(n); };
  /** セットの、いまの中身（名前と項目） */
  const shot = s => JSON.stringify({n: S(s.n), items: full(s.items).map(x => ({n: x.n, q: S(x.q)}))}), note = s => { const w = s.h, now = shot(s); s.h = now; if (w !== undefined && w !== now) H.add(setTo(s, w)); };
  const setTo = (s, w) => async () => {
    const now = shot(s), o = JSON.parse(w); if (now === w) return; if (!o.items.length) { if (s.fly || (!s.was && s.dirty && s.done)) return wait(); return await kill(s) ? setTo(s, now) : false; }
    s.n = o.n; s.items = o.items; s.h = w; delete s.bad; if (!sets.includes(s)) { s.was = ''; s.base = []; s.done = 1; const i = sets.findIndex(x => x.was === s.bf); sets.splice(i < 0 ? sets.length : i, 0, s); } s.dirty = 1; kick(300); see(s); return setTo(s, now);
  };
  /** セットごと消す */
  async function kill(s) { const i = sets.indexOf(s); s.bf = (sets.slice(i + 1).find(x => x.was) || {}).was || ''; if (s.was && !await X.put('deskPack', [s.was, s.was, [], s.base], '消しました')) return false; sets = sets.filter(x => x !== s); s.was = ''; s.base = []; s.items = []; s.dirty = s.fly = 0; s.h = shot(s); sync(); paint(); return true; }
  function see(o, k) {
    const b = $('zb'); if (!b) return; const a = document.activeElement; if (b.contains(a)) a.blur(); G.v = k ? 'price' : 'set'; if (k && !hit(o)) { G.q = $('zq').value = ''; G.f = o.t === HIDE ? HIDE : ''; } paint(); setTimeout(() => { const e = $('zb') && $('zb').querySelector(k ? `[data-zr="${o.id}"] [data-zf="${k}"]` : `[data-zs="${o.id}"]`); X.hot(e); }, 150);
  }

  // ===== 描く =====
  const gone = o => !!((pend[o.id] || {}).del || (fly && fly[o.id] || {}).del), hit = o => { if (gone(o)) return false; if (!o.b && !o.sent) return true; if (G.f ? o.t !== G.f : o.t === HIDE) return false; const q = fold(G.q); return !q || fold(o.n + o.w + o.m).includes(q) || S(o.k) === S(G.q).trim(); };
  const hint = o => { const i = o.k && D().price.items.find(x => S(x.k) === S(o.k)); return S(o.h) !== '' ? yen(Math.round(num(o.h) * D().price.rate)) : i && i.l !== '' ? yen(i.l) : ''; };
  const inp = (o, c) => `<input class="${c[0]}${NUM[c[0]] ? ' r' : ''}" data-zf="${c[0]}" value="${esc(NUM[c[0]] ? money(o[c[0]]) : o[c[0]])}" placeholder="${esc(c[0] === 'l' && hint(o) || (low.matches ? c[1] : ''))}" aria-label="${c[1]}" autocomplete="off"${NUM[c[0]] ? ' inputmode="decimal"' : ''}>`;
  const line = o => `<div class="zr${o.b ? '' : ' nw'}${o.id === flash ? ' fl' : ''}" data-zr="${o.id}"><span class="c">${esc(o.k)}</span><select class="t" data-zf="t" aria-label="種類">${(KIND.concat(HIDE).includes(o.t) ? [] : [o.t]).concat(KIND, HIDE).map(k => `<option${k === o.t ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>${COL.slice(1).map(c => inp(o, c)).join('')}<button type="button" class="x" data-za="del" tabindex="-1" aria-label="この行を消す">×</button></div>`;
  const list = () => rows.filter(o => o.t !== '設定' && hit(o));
  const priceOf = n => { const it = D().price.items.find(i => !FEE.includes(i.t) && i.t !== '値引き' && nk(i.n + S(i.w)) === nk(n)); return it ? [it.p !== '' && yen(it.p) + (it.u ? '/' + it.u : ''), it.l !== '' && yen(it.l)].filter(Boolean).join(' ＋ ') : ''; };
  const card = s => `<section class="zs card" data-zs="${s.id}"><header>${LOCK.includes(s.was) ? `<b>${esc(s.n)}</b>` : `<input class="fi" data-zn value="${esc(s.n)}" placeholder="セットの名前" aria-label="セットの名前" autocomplete="off">`}<button type="button" class="bt sm red" data-za="delset">消す</button></header><div class="zi h"><span>項目</span><span></span><span>数量</span><span></span></div>${(s.items || []).map((x, i) => `<div class="zi" data-zi="${i}"><input data-zf="n" value="${esc(x.n)}" aria-label="項目" autocomplete="off"><span class="y">${esc(priceOf(x.n))}</span><input class="r" data-zf="q" value="${esc(x.q)}" aria-label="数量" inputmode="decimal" autocomplete="off"><button type="button" class="u" data-za="up" tabindex="-1" aria-label="上へ"${i ? '' : ' disabled'}>↑</button><button type="button" class="x" data-za="delitem" tabindex="-1" aria-label="消す">×</button></div>`).join('')}<button type="button" class="ad" data-za="additem">＋ 項目</button></section>`;
  function draw() {
    if (!X.live()) { M.innerHTML = '<div class="ld">読み込んでいます…</div>'; return; }
    sync(); if (!$('zz')) {
      M.innerHTML = `<div class="zz" id="zz"><div class="zt"><span class="tg"><button type="button" data-zv="price">料金表</button><button type="button" data-zv="set">整備セット</button></span><span class="zp"><input class="fi" id="zq" placeholder="さがす" autocomplete="off" spellcheck="false"><span class="chips" id="zc"></span></span><span class="sp"></span><label class="zp zh">レバレート（1時間）<input class="fi r" id="zh" inputmode="numeric" autocomplete="off">円</label><button type="button" class="bt go" data-za="add"></button></div><div class="zb" id="zb"></div></div>`;
      const z = $('zz'); z.onclick = click; z.onchange = change; z.oninput = input; z.onkeydown = key; z.addEventListener('focusout', out); $('zq').value = G.q;
    }
    paint();
  }
  /** 書いている欄には触らずに、画面を合わせる。書いていなければ、全部描き直す */
  function paint(ids) {
    const b = $('zb'); if (!b) return; const p = G.v === 'price', a = document.activeElement, on = a && b.contains(a) && a.matches('input,select'), z = $('zz'); z.classList.toggle('st', !p); z.querySelectorAll('[data-zv]').forEach(x => x.classList.toggle('on', x.dataset.zv === G.v)); z.querySelector('[data-za=add]').textContent = p ? '＋ 行を足す' : '＋ 新しいセット';
    if (p) { const n = k => rows.filter(o => o.t === k && !gone(o)).length; $('zc').innerHTML = [['', 'すべて', rows.filter(o => o.t !== '設定' && o.t !== HIDE && !gone(o)).length], ...KIND.concat(HIDE).filter(k => n(k)).map(k => [k, k, n(k)])].map(x => `<button type="button" class="chip${G.f === x[0] ? ' on' : ''}" data-zc="${x[0]}">${x[1]}<b>${x[2]}</b></button>`).join(''); if (a !== $('zh')) $('zh').value = money(D().price.rate); }
    if (!on) { const t = b.scrollTop; b.innerHTML = p ? `<div class="zr h"><span>コード</span>${COL.map(c => `<span class="${NUM[c[0]] ? 'r' : ''}">${c[1]}</span>`).join('')}<span></span></div>${list().map(line).join('') || '<div class="none">見つかりません</div>'}` : `<div class="zg">${sets.map(card).join('')}</div>`; b.scrollTop = t; if (flash && ids) { const f = b.querySelector('.fl'); if (f) f.scrollIntoView({block: 'nearest'}); flash = ''; } return; }
    if (p) b.querySelectorAll('[data-zr]').forEach(e => { const o = rows.find(r => r.id === e.dataset.zr); if (!o) return e.remove(); e.classList.toggle('nw', !o.b); e.firstChild.textContent = o.k || ''; e.querySelectorAll('[data-zf]').forEach(i => { const k = i.dataset.zf; if (k === 'l') i.placeholder = hint(o) || (low.matches ? '工賃・金額' : ''); if (i === a) return; const v = NUM[k] ? money(o[k]) : S(o[k]); if (i.value !== v) i.value = v; }); });
  }
  const soon = () => setTimeout(() => paint(), 0); // 欄を移っている途中に描き直すと、移った先が消えるので、移り終わってから
  let rt = 0; const later = () => { clearTimeout(rt); rt = setTimeout(() => { const a = document.activeElement; if ($('zb') && !($('zb').contains(a) && a.matches('input,select'))) paint(); }, 120); };

  // ===== 書く =====
  const rowAt = e => { const r = e.closest('[data-zr]'); return r && rows.find(o => o.id === r.dataset.zr); }, setAt = e => { const r = e.closest('[data-zs]'); return r && sets.find(o => o.id === r.dataset.zs); }, touch = s => { note(s); s.dirty = 1; delete s.bad; kick(500); };
  function change(e) {
    const t = e.target, k = t.dataset.zf, o = rowAt(t), s = setAt(t);
    if (t.id === 'zh') { const v = nums(t.value), r = rows.find(x => x.t === '設定'); if (!(Number(v) > 0)) { X.toast('数字を入れてください', true); return void (t.value = money(D().price.rate)); } if (Number(v) === D().price.rate) return; D().price.rate = Number(v); if (r) put(r, 'l', v); else { const n = {id: rnd(), t: '設定', n: 'レバレート（1時間）', w: '', h: '', l: v, p: '', u: '', m: '', done: 1}; rows.unshift(n); pend[n.id] = {l: v}; kick(100); } return soon(); }
    if (o && k) { let v = NUM[k] ? nums(t.value) : t.value.trim(); if (NUM[k] && v !== '' && !isFinite(Number(v))) { X.toast('数字を入れてください', true); return void (t.value = money(o[k])); } if (k === 'n' && !v && o.b) { X.toast('項目の名前を入れてください', true); return void (t.value = o.n); } if (NUM[k]) t.value = money(v); put(o, k, v); if (k === 'h') soon(); if (k === 't' && o.b) { flash = o.id; t.blur(); } return; }
    if (s && t.dataset.zn !== undefined) { const v = t.value.trim(); if (!v || sets.some(x => x !== s && nk(x.n) === nk(v))) { if (v) X.toast('「' + v + '」は、もうあります', true); else if (s.was) X.toast('セットの名前を入れてください', true); t.value = s.was || ''; s.n = t.value; return; } s.n = v; return touch(s); }
    if (s && k) { const i = +t.closest('[data-zi]').dataset.zi, v = k === 'q' ? nums(t.value) : t.value.trim(); if (k === 'q' && v !== '' && !isFinite(Number(v))) { X.toast('数字を入れてください', true); return void (t.value = s.items[i].q); } t.value = v; if (s.items[i][k] === v) return; s.items[i][k] = v; if (k === 'n') t.nextElementSibling.textContent = priceOf(v); touch(s); }
  }
  function input(e) {
    const t = e.target, k = t.dataset.zf; if (t.id === 'zq') { G.q = t.value; return paint(); } const q = fold(t.value);
    if (rowAt(t) && k === 'w') return X.sug(t, !q ? [] : X.words.filter(w => fold(w).includes(q) && w !== t.value).map(w => [`<span class="t">${esc(w)}</span>`, () => { t.value = w; t.dispatchEvent(new Event('change', {bubbles: true})); step(t, 1); }]));
    if (setAt(t) && k === 'n') X.sug(t, !q ? [] : X.find(q).filter(i => !FEE.includes(i.t) && i.t !== '値引き').map(i => [X.itemH(i), () => { t.value = i.n + S(i.w); t.dispatchEvent(new Event('change', {bubbles: true})); t.parentNode.querySelector('.r').focus(); }]));
  }
  /** 右の欄へ */
  const step = (t, d) => { const a = [...t.parentNode.querySelectorAll('[data-zf]')], n = a[a.indexOf(t) + d]; if (n) { n.focus(); if (n.select) n.select(); } };
  function key(e) {
    if (e.isComposing || e.keyCode === 229) return; const t = e.target, up = e.key === 'ArrowUp', k = t.dataset.zf; if (e.key === 'Escape' && k && t.matches('input')) { const o = rowAt(t), s = setAt(t); t.value = o ? NUM[k] ? money(o[k]) : S(o[k]) : s.items[+t.closest('[data-zi]').dataset.zi][k]; return t.blur(); }
    if (t.tagName !== 'INPUT' || !(e.key === 'Enter' || up || e.key === 'ArrowDown')) return; if (!k) { if (e.key === 'Enter') t.blur(); return; } e.preventDefault(); const r = t.closest('[data-zr],[data-zi]'); let n = up ? r.previousElementSibling : r.nextElementSibling;
    const s = setAt(t); if (s && e.key === 'Enter' && !(n && n.dataset.zi) && t.value.trim()) { t.dispatchEvent(new Event('change', {bubbles: true})); return addItem(s); } const o = rowAt(t); if (o && !o.b && e.key === 'Enter') return step(t, 1) || (k === 'm' ? t.blur() : undefined); // 新しい行は、右へ進む
    n = n && n.querySelector(`[data-zf="${k}"]`); if (n) { n.focus(); n.select(); } else t.blur();
  }
  /** 欄から出たとき: 新しい行は、名前があれば送る。何も書いていなければ消す */
  function out(e) {
    const o = rowAt(e.target), s = setAt(e.target), to = e.relatedTarget;
    if (o && !o.b && !o.sent && !(to && to.closest && to.closest(`[data-zr="${o.id}"]`))) setTimeout(() => { if (rowAt(document.activeElement || document.body) === o) return; if (S(o.n).trim()) { if (!o.done) { H.cut(o); H.add(added(o)); } o.done = 1; flash = o.id; pend[o.id] = pend[o.id] || {}; kick(50); } else if (KEY.every(k => k === 't' || S(o[k]) === '')) { rows = rows.filter(x => x !== o); delete pend[o.id]; } else X.toast('項目の名前を入れてください', true); }, 60);
    if (s && !s.was && !(to && to.closest && to.closest(`[data-zs="${s.id}"]`))) { if (full(s.items).length && S(s.n).trim()) { s.done = 1; if (s.dirty) kick(50); } } later();
  }
  function addItem(s) { s.items.push({n: '', q: ''}); const e = $('zb').querySelector(`[data-zs="${s.id}"]`); e.outerHTML = card(s); const a = $('zb').querySelectorAll(`[data-zs="${s.id}"] [data-zf=n]`); a[a.length - 1].focus(); }
  async function click(e) {
    const q = s => e.target.closest(s); let b; if (b = q('[data-zv]')) { G.v = b.dataset.zv; $('zb').scrollTop = 0; return paint(); } if (b = q('[data-zc]')) { G.f = b.dataset.zc; $('zb').scrollTop = 0; return paint(); } if (!(b = q('[data-za]'))) return; const a = b.dataset.za, o = rowAt(b), s = setAt(b);
    if (a === 'add' && G.v === 'price') { let n = rows.find(x => !x.b && !x.sent); if (!n) { n = {id: rnd(), t: KIND.includes(G.f) ? G.f : '作業'}; KEY.slice(1).forEach(k => n[k] = ''); rows.unshift(n); } document.activeElement.blur(); paint(); $('zb').scrollTop = 0; return $('zb').querySelector(`[data-zr="${n.id}"] [data-zf=n]`).focus(); }
    if (a === 'add') { const n = {id: rnd(), was: '', n: '', base: [], items: [{n: '', q: ''}]}; n.h = shot(n); sets = sets.filter(x => x.was || x.dirty); sets.unshift(n); document.activeElement.blur(); paint(); $('zb').scrollTop = 0; return $('zb').querySelector('[data-zn]').focus(); }
    if (a === 'del') { if (!o.b && !o.sent) { rows = rows.filter(x => x !== o); delete pend[o.id]; return paint(); } if (!await X.ask(`${o.k ? o.k + '　' : ''}${o.n}${o.w ? ' ' + o.w : ''}`, [['もどる', null], ['この行を消す', 1, 'red']])) return; if (!o.b) return wait(); drop(o); return H.add(dropped(o)); }
    if (a === 'additem') return addItem(s); if (a === 'up') { const i = +b.closest('[data-zi]').dataset.zi; s.items.splice(i - 1, 0, s.items.splice(i, 1)[0]); touch(s); return void (b.closest('[data-zs]').outerHTML = card(s)); }
    if (a === 'delitem') { const i = +b.closest('[data-zi]').dataset.zi, l = s.items.filter((x, n) => n !== i); if (s.was && !full(l).length) return X.toast('セットごと消すときは「消す」を押してください', true); s.items = l; touch(s); return void (b.closest('[data-zs]').outerHTML = card(s)); }
    if (a === 'delset') { if (!s.was) { sets = sets.filter(x => x !== s); return paint(); } if (!await X.ask(`整備セット「${s.n}」を消しますか？`, [['もどる', null], ['消す', 1, 'red']], LOCK.includes(s.was) ? '<div style="margin-bottom:12px">車検整備を選んだときに、このセットが自動で入らなくなります。</div>' : '')) return; b.disabled = true; const w = shot(s); if (await kill(s)) H.add(setTo(s, w)); else { sync(); paint(); } }
  }
  return {draw, hist: H, again: () => { sync(); if ($('zz')) paint(); }, wait: () => !!(fly || Object.keys(pend).length || rows.some(o => !o.b && S(o.n).trim()) || sets.some(s => s.dirty || s.fly || (!s.was && full(s.items).length)))};
};
