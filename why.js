// 原因をさがす: 依頼内容のボタンを押すと、その案件だけ、考えられる原因・作業・部品・工数を調べて出す。
// 携帯の LH管理システム（index.html）と、パソコンの管理表（desk.html）で同じものを使う。調べるのは Code.gs の whyGo。結果は案件ごとに残り、どの画面でも同じものを見る
(function () {
  const S = s => String(s ?? ''), nk = s => S(s).normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const mark = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return s ? s.length + '.' + (h >>> 0).toString(36) : ''; }; // Code.gs の deskMark_ と同じ
  const svg = (w, d) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const LENS = svg(2.3, '<circle cx="6.5" cy="6.5" r="4.6"/><path d="M10.2 10.2 14.4 14.4"/>'), DONE = svg(3, '<path d="M2.5 8.5 6.4 12.4 13.6 4"/>');
  const CSS = `.wy{flex:none;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer}.wy.go svg{animation:wyb 1s infinite alternate}@keyframes wyb{to{opacity:.25}}
.why{position:fixed;display:flex;flex-direction:column}.why *{box-sizing:border-box}.why button{font:inherit;cursor:pointer}.why header,.why footer{flex:none;display:flex;align-items:center}.why .bd{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}.why h4{margin:0}
.why .bx{flex:none}.why .fst button{display:flex;align-items:center;background:none;border:0;padding:0;color:inherit;text-align:left;width:100%}.why .fst em{font-style:normal;font-weight:700}
.why .cs{display:grid}.why .cs>.t{align-self:start;background:none;border:0;padding:0;line-height:0}.why .cs h4{display:flex;align-items:center;flex-wrap:wrap}.why .cs h4 em{font-style:normal;background:var(--c);white-space:nowrap}.why dl{display:grid;line-height:1.5}.why dd{margin:0;min-width:0;overflow-wrap:anywhere}.why dd a{text-decoration:underline;white-space:nowrap}.why dd s{text-decoration:none;font-weight:700;white-space:nowrap}
.why .old div{display:flex;gap:10px;line-height:1.7}.why .old span{flex:1}.why .old i{font-style:normal;font-weight:700;white-space:nowrap}.why .off{opacity:.42;pointer-events:none}
.why .wt{display:flex;align-items:center;gap:12px;font-weight:700}.why .wt:before{content:"";width:22px;height:22px;border-radius:50%;border:3px solid #8886;border-top-color:var(--gold,var(--g));animation:wys .9s linear infinite}@keyframes wys{to{transform:rotate(1turn)}}.why .er{font-weight:700;overflow-wrap:anywhere}
.why form{display:grid;gap:9px}.why form input{font:inherit;width:100%}`;
  const PC = `.gxb .wy{width:20px;height:20px;border:2px solid #41536f;border-radius:4px;background:#fff;color:#41536f;vertical-align:middle;margin:-2px 6px 0 0;position:relative}.gxb .wy:after{content:"";position:absolute;inset:-6px -7px}.gxb .wy svg{width:13px;height:13px}.gxb td.qq{padding-left:3px}.gxb .wy:hover{background:#e3ebfa}.gxb .wy.ok{background:#0b5d37;border-color:#0b5d37;color:#fff}.gxb .wy.go{border-color:#d9ab2a;color:#8a6410;background:#fff4cf}
.why{right:0;width:min(640px,100vw);background:var(--bg);border-left:3px solid var(--gold);box-shadow:-8px 0 24px #0005;z-index:40;font-size:14px}
.why header{background:var(--bar);color:#f3eee0;padding:8px 14px;gap:12px}.why header b{font-size:16px;color:#fff}.why header span{color:#c9c2ae;font-size:13px;flex:1}.why header button{color:#f3eee0;font-size:22px;line-height:1;padding:2px 8px}
.why .bd{padding:9px 12px}.why .rq{font-weight:700;font-size:15px;margin-bottom:8px;white-space:pre-line}
.why .fst,.why .old,.why .cs{background:var(--paper);border:1px solid var(--line);padding:7px 11px;margin-bottom:7px}.why .fst h4,.why .old h4{font-size:13px;color:var(--sub);margin-bottom:3px}.why .fst div{display:grid;grid-template-columns:1fr 1fr;gap:2px 14px}.why .fst button{gap:7px;min-height:24px;line-height:1.35}.why .fst em{color:var(--green);font-size:12.5px;white-space:nowrap}
.why .cs{border-left:5px solid var(--c);grid-template-columns:24px 1fr;column-gap:8px}.why .cs>.t{margin-top:4px}.why .cs h4{font-size:15.5px;gap:9px}.why .cs h4 em{font-size:12px;color:#fff;border-radius:3px;padding:1px 8px}.why .cs h4 .r{margin-left:auto;display:flex;gap:5px}.why .r button{font-size:12.5px;font-weight:700;border:1px solid #b9b09a;border-radius:3px;padding:2px 9px;color:#5b5547;background:#fff}.why .r button:hover{background:var(--soft)}.why .r .no{background:var(--red);border-color:var(--red);color:#fff}.why .r .yes{background:var(--green);border-color:var(--green);color:#fff}
.why .cs.x{border-left-color:#aaa;background:#efebe0}.why .cs.x h4 span,.why .cs.x dl{color:#8b8576}.why .cs.x h4 em{background:#aaa}
.why dl{margin:3px 0 0;grid-template-columns:34px 190px 34px 1fr;gap:1px 8px}.why dt{color:var(--sub);font-size:13px}.why dd.f{grid-column:2/-1}.why dd a{color:var(--blue);font-size:12.5px;margin-left:7px}.why dd s{color:#9a5b00;font-size:12.5px;margin-left:7px}.why dd small{color:var(--sub);font-size:12.5px;margin-left:5px}
.why .old .n{color:var(--red)}.why .old .y{color:var(--green)}.why footer{gap:8px;padding:8px 12px;background:#d5cfbe;border-top:1px solid #bfb7a2}.why footer span{flex:1;color:var(--sub);font-size:13px}
.why .wt{padding:14px 4px}.why .er{color:var(--red);padding:12px 2px}.why form{background:var(--paper);border:1px solid var(--line);padding:14px}.why form a{color:var(--blue)}.why form input{height:36px;border:1px solid var(--inl);background:#fff9e3;padding:0 9px}
@media (max-width:820px){.why .fst div{grid-template-columns:1fr}.why dl{grid-template-columns:34px 1fr}.why dd.f{grid-column:auto}}`;
  const PH = `.q.qq{display:flex;gap:10px;align-items:center}.q.qq>span{min-width:0;overflow-wrap:anywhere}.wy{width:44px;height:44px;border:2px solid var(--g);border-radius:9px;background:#1f1a0c;color:var(--g2)}.wy svg{width:23px;height:23px}.wy.ok{background:#1f7a48;border-color:#1f7a48;color:#fff}
.why{inset:0;background:var(--bg);z-index:60;font-size:15px;color:var(--ink)}
.why header{gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:#161616;border-bottom:3px solid var(--g)}.why header b{font-size:18px}.why header span{color:var(--mu);font-size:13px;flex:1;line-height:1.35;white-space:pre-line}.why header button{width:44px;height:44px;font-size:26px;line-height:1;background:none;border:1px solid var(--l);border-radius:8px;color:var(--ink)}
.why .bd{padding:10px 12px}.why .rq{font-weight:700;font-size:16px;margin-bottom:9px;line-height:1.45;white-space:pre-line}
.why .bx{display:inline-block;width:22px;height:22px;border:2px solid #8d8778;border-radius:5px;position:relative}.why .bx.on{background:var(--g);border-color:var(--g)}.why .bx.on:before{content:"";position:absolute;left:6px;top:1px;width:5px;height:11px;border:solid #111;border-width:0 3px 3px 0;transform:rotate(42deg)}
.why .fst{background:var(--p);border:1px solid var(--l);border-radius:8px;padding:9px 12px 5px;margin-bottom:9px}.why .fst h4{margin:0 0 2px;font-size:13px;color:var(--mu)}.why .fst button{gap:10px;min-height:40px;line-height:1.35;font-size:15px}.why .fst span+span{flex:1}.why .fst em{color:#8fd19b;font-size:13px;white-space:nowrap}
.why .cs{background:var(--p);border:1px solid var(--l);border-left:6px solid var(--c);border-radius:8px;padding:9px 12px;margin-bottom:9px;grid-template-columns:24px 1fr;column-gap:11px}.why .cs>.t{padding:3px 12px 12px;margin:-1px -12px -12px -12px}.why .cs h4{font-size:17px;gap:5px 9px}.why .cs h4 em{font-size:12px;color:#111;border-radius:20px;padding:2px 10px}
.why dl{margin:4px 0 0;grid-template-columns:36px 1fr;gap:2px 8px}.why dt{color:var(--mu);font-size:13px;padding-top:1px}.why dd a{color:#7db7ff;font-size:14px;margin-left:10px;padding:4px 0}.why dd s{color:#ffb36b;font-size:13px;margin-left:8px}.why dd small{color:var(--mu);font-size:13px;margin-left:6px}
.why .r{display:flex;gap:8px;margin-top:9px}.why .r button{flex:1;height:44px;border-radius:8px;border:1px solid #57523f;background:none;color:#cfc9ba;font-weight:700;font-size:15px}.why .r .no{background:#5a211c;border-color:#e05a4f;color:#ffc9c3}.why .r .yes{background:#1f7a48;border-color:#1f7a48;color:#fff}.why .cs.x{border-left-color:#666}.why .cs.x h4 span,.why .cs.x dl{color:#a39e92}.why .cs.x h4 em{background:#666;color:#eee}
.why .old{border-top:1px dashed #57523f;padding-top:8px;margin-top:2px}.why .old h4{margin:0 0 3px;font-size:13px;color:var(--mu)}.why .old i{font-size:13.5px}.why .old .n{color:#ff8a7a}.why .old .y{color:#8fd19b}
.why footer{gap:9px;padding:10px 12px calc(14px + env(safe-area-inset-bottom));background:#161616;border-top:1px solid var(--l)}.why footer button{height:50px;border-radius:9px;font-weight:700;font-size:16px;padding:0 6px}.why footer .a{flex:1;background:none;border:1px solid var(--g);color:var(--g2)}.why footer .g{flex:1.5;background:var(--gg);border:1px solid var(--g);color:#111}
.why .wt{padding:18px 4px}.why .er{color:#ff8a7a;padding:14px 2px}.why form{background:var(--p);border:1px solid var(--l);border-radius:8px;padding:14px 12px}.why form a{color:#7db7ff;padding:6px 0}`;
  const COL = [{'高い': '#b3341f', '中くらい': '#b8791a', '低い': '#4a6f96'}, {'高い': '#ff8a7a', '中くらい': '#e8b04a', '低い': '#8fb7d9'}];
  const sleep = ms => new Promise(r => setTimeout(r, ms)), NET = /^通信できませんでした/;

  /** X: {phone, esc, send(fn, args), toast(文字, だめ), job(id) → {q, m}, car(id) → {ty, km}, ix(id) → 調べてある印, got(id, 印), ready(id)（書いた依頼内容が届くまで待つ）, est(id, 選んだ作業)} */
  window.LHWhy = X => {
    const esc = X.esc, J = {}, of = id => J[id] = J[id] || {rec: null, ix: '', busy: 0, err: '', nokey: false, load: false, wait: 0, chain: Promise.resolve(), at: '', on: new Set(), ask: ''}; // J: 開いた案件。on: 見積書に入れる印
    let cur = '', el = null, tm = 0; { const s = document.createElement('style'); s.textContent = CSS + (X.phone ? PH : PC); document.head.append(s); }
    const q = id => S((X.job(id) || {}).q), done = id => { const a = S(X.ix(id)).split('~')[0]; return !!a && a === mark(q(id)); }, cls = id => J[id] && J[id].busy ? ' go' : done(id) ? ' ok' : '', face = id => cls(id) === ' ok' ? DONE : LENS;
    const btn = id => q(id).trim() ? `<button type="button" class="wy${cls(id)}" data-wy="${esc(id)}" aria-label="原因をさがす" title="原因をさがす"${X.phone ? '' : ' tabindex="-1"'}>${face(id)}</button>` : '';
    const paint = id => document.querySelectorAll('.wy').forEach(b => { if (b.dataset.wy === id) { b.className = 'wy' + cls(id); b.innerHTML = face(id); } });

    // ===== 調べる =====
    function take(id, r) { const o = of(id); if (r.rec) o.rec = r.rec; if (r.ix) { o.ix = r.ix; X.got(id, r.ix); } if (o.rec && o.at !== o.rec.at) { o.at = o.rec.at; o.ask = ''; const a = o.rec.causes, h = a.map((c, i) => c.lv === '高い' && c.st !== 'ng' ? i : -1).filter(i => i >= 0); o.on = new Set(h.length ? h : a.length ? [0] : []); } if (o.rec) o.rec.causes.forEach((c, i) => { if (c.st === 'ng') o.on.delete(i); }); }
    async function go(id) {
      const o = of(id), was = o.rec ? o.rec.at : ''; if (o.busy) return; o.busy = Date.now(); o.err = ''; o.nokey = false; paint(id); draw(id);
      try {
        if (X.ready) await X.ready(id); await o.chain; let r; try { r = await X.send('whyGo', [id, was]); } catch (e) { if (!NET.test(e.message)) throw e; r = {busy: 1}; }
        if (r.nokey) o.nokey = true; else take(id, r.busy ? await poll(id, was) : r);
      } catch (e) { o.err = S(e && e.message || e); }
      o.busy = 0; paint(id); if (cur === id) draw(id); else if (!o.nokey) X.toast(o.err ? id + ': ' + o.err : id + ' の原因を調べました', !!o.err);
    }
    /** ほかの画面で調べている途中か、通信が切れたとき: 結果が残るまで待つ */
    async function poll(id, was) {
      for (let n = 0, t = Date.now(); Date.now() - t < 370000;) {
        await sleep(4000); let r; try { r = await X.send('why', [id]); n = 0; } catch (e) { if (NET.test(e.message) && ++n < 8) continue; throw e; }
        if (r.busy) { of(id).busy = Date.now() - r.busy * 1000; continue; } if (r.rec && r.rec.at !== was) return r; throw new Error(r.err || '調べられませんでした。もう1度押してください');
      } throw new Error('時間がかかりすぎました。もう1度押してください');
    }
    /** 残してある結果を読む */
    async function read(id) {
      const o = of(id); if (o.load) return; o.load = true; draw(id); let r = null; try { r = await X.send('why', [id]); if (!o.wait) take(id, r); o.err = ''; } catch (e) { o.err = S(e.message); }
      o.load = false; if (r && r.busy && !o.busy) { o.busy = Date.now() - r.busy * 1000; paint(id); draw(id); try { take(id, await poll(id, o.rec ? o.rec.at : '')); } catch (e) { o.err = S(e.message); } o.busy = 0; paint(id); } draw(id);
    }
    function open(id) {
      if (!X.job(id)) return; const o = of(id); if (cur !== id) o.ask = ''; cur = id; mount(); if (o.busy) return draw(id); if (!done(id)) return go(id);
      if (o.rec && o.ix === X.ix(id)) return draw(id, true); read(id);
    }
    /** 印: 見て異常なし（first）、治った・治らなかった（cause）。画面はすぐ変えて、順番に送る */
    function set(id, k, i, v) {
      const o = of(id), at = o.rec.at, x = (k === 'first' ? o.rec.first : o.rec.causes)[i], f = k === 'first' ? 'ok' : 'st', was = x[f]; x[f] = v; o.ask = ''; if (k === 'cause') { if (v === 'ng') o.on.delete(i); if (v === 'ok') o.on.add(i); } draw(id); o.wait++;
      o.chain = o.chain.then(() => X.send('whyMark', [id, at, k, i, v])).then(r => { o.wait--; o.ix = r.ix; X.got(id, r.ix); }).catch(e => { o.wait--; if (o.rec && o.rec.at === at) x[f] = was; X.toast(S(e.message), true); if (!NET.test(e.message)) read(id); else draw(id); });
    }
    /** ほかの画面で印が付いたり、調べ直されたりしたとき */
    function again() { if (!cur) return; if (!X.job(cur)) return close(); const o = of(cur), ix = X.ix(cur); if (o.rec && ix && ix !== o.ix && !o.busy && !o.wait && !o.load) read(cur); }

    // ===== 画面 =====
    const pick = () => { const o = of(cur), a = o.rec.causes.filter((c, i) => o.on.has(i)); if (!a.length) return X.toast('見積書に入れるものを選んでください', true); const id = cur; close(); X.est(id, a.map(c => ({w: c.w || c.n, own: c.own, parts: c.parts}))); };
    function click(e) {
      const b = e.target.closest('[data-y]'); if (!b) return; const a = b.dataset.y, i = +b.dataset.i, o = of(cur), r = o.rec; if (a === 'x') return close(); if (o.busy) return;
      if (a === 'first') return set(cur, 'first', i, r.first[i].ok ? 0 : 1); if (a === 'ok' || a === 'ng') return set(cur, 'cause', i, r.causes[i].st === a ? '' : a);
      if (a === 'on') { if (o.on.has(i)) o.on.delete(i); else o.on.add(i); return draw(cur); } if (a === 'est') return pick();
      if (a === 'go') { if (r && r.q === q(cur) && !r.first.some(x => x.ok) && !r.causes.some(c => c.st) && o.ask !== r.at) { o.ask = r.at; return X.toast('治らなかったものに印を付けてください。印なしで調べるなら、もう1度押してください', true); } return go(cur); }
    }
    async function key(e) { e.preventDefault(); const f = e.target, i = f.querySelector('input'), b = f.querySelector('button'), id = cur; if (!i.value.trim()) return i.focus(); b.disabled = true; try { await X.send('whyKey', [i.value.trim()]); i.value = ''; go(id); } catch (x) { X.toast(S(x.message), true); b.disabled = false; i.focus(); } }
    function mount() { if (el) return; el = document.createElement('div'); el.className = 'why'; el.id = 'why'; el.addEventListener('click', click); el.addEventListener('submit', key); document.body.append(el); if (X.phone) document.body.style.overflow = 'hidden'; place(); clearInterval(tm); tm = setInterval(() => { const t = el && el.querySelector('.sec'); if (t) t.textContent = sec(of(cur).busy); }, 1000); }
    function close() { cur = ''; clearInterval(tm); if (!el) return; el.remove(); el = null; if (X.phone) document.body.style.overflow = ''; }
    function place() { if (!el || X.phone) return; const a = document.querySelector('.gxt'), b = document.querySelector('.gxi'); if (!a || !b) return close(); el.style.top = a.getBoundingClientRect().bottom + 'px'; el.style.bottom = innerHeight - b.getBoundingClientRect().top + 'px'; }
    const sec = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return Math.floor(s / 60) + ':' + S(s % 60).padStart(2, '0'); }, box = on => `<span class="bx${on ? ' on' : ''}"></span>`, day = at => { const d = new Date(parseInt(at, 36)); return isNaN(d) ? '' : d.getMonth() + 1 + '/' + d.getDate() + ' ' + d.getHours() + ':' + S(d.getMinutes()).padStart(2, '0'); };
    const num = s => (S(s).normalize('NFKC').match(/\d+(\.\d+)?/) || [''])[0], qty = p => { const n = num(p.q); return n && +n > 1 ? ' ' + (/^\d+(\.\d+)?$/.test(S(p.q).normalize('NFKC').trim()) ? '×' + n : esc(p.q)) : ''; };
    function parts(c) { return !c.parts.length ? 'なし' : c.parts.map(p => esc(p.n) + (p.no ? ' ' + esc(p.no) : '') + qty(p)).join(X.phone ? '<br>' : '、') + (c.parts.some(p => p.no) ? '<s>番号は要確認</s>' : ''); }
    function hours(c) { const a = [], o = c.own; if (o) a.push((S(o.h) !== '' ? esc(o.h) + '時間' : esc(Number(o.l).toLocaleString('ja-JP')) + '円') + `<small>自社 ${esc([o.n, o.w].filter(Boolean).join(' '))}</small>`); if (c.h) a.push('ネットでは ' + esc(c.h) + (/[時分]/.test(c.h) ? '' : '時間')); return a.join('<br>') || '不明'; }
    const links = c => c.src.map((s, i) => `<a href="${esc(s.u)}" target="_blank" rel="noopener noreferrer" title="${esc(s.t)}">${i ? i + 1 : '出典' + (c.src.length > 1 ? ' 1' : '')}</a>`).join('');
    function cause(c, i, o) {
      const x = c.st === 'ng', l = links(c), r = `<${X.phone ? 'div' : 'span'} class="r"><button type="button" data-y="ok" data-i="${i}" class="${c.st === 'ok' ? 'yes' : ''}">治った</button><button type="button" data-y="ng" data-i="${i}" class="${x ? 'no' : ''}">治らなかった</button></${X.phone ? 'div' : 'span'}>`;
      const w = `<dt>作業</dt><dd>${esc(c.w)}</dd>`, h = e => `<dt>工数</dt><dd>${hours(c)}${e}</dd>`, p = e => `<dt>部品</dt><dd class="f">${parts(c)}${e}</dd>`;
      return `<div class="cs${x ? ' x' : ''}" style="--c:${COL[X.phone ? 1 : 0][c.lv] || '#888'}"><button type="button" class="t" data-y="on" data-i="${i}" aria-pressed="${o.on.has(i)}" aria-label="見積書に入れる">${box(o.on.has(i))}</button><div><h4><span>${esc(c.n)}</span><em>${esc(c.lv)}</em>${X.phone ? '' : r}</h4><dl>${X.phone ? w + p('') + h(l) : w + h('') + p(l)}</dl>${X.phone ? r : ''}</div></div>`;
    }
    function tried(a) { const y = a.filter(o => o.r === '異常なし').map(o => o.t), n = a.filter(o => o.r !== '異常なし'); return !a.length ? '' : `<div class="old"><h4>試したこと</h4>${n.map(o => `<div><span>${esc(o.t)}</span><i class="${o.r === '治った' ? 'y' : 'n'}">${esc(o.r)}</i></div>`).join('')}${y.length ? `<div><span>${esc(y.join('、'))}</span><i class="y">異常なし</i></div>` : ''}</div>`; }
    function draw(id, top) {
      if (!el || cur !== id) return; const o = of(id), r = o.rec, j = X.job(id) || {}, c = (X.car && X.car(id)) || {}, nm = j.m || c.m || (r && r.m) || '', ty = c.ty || (r && r.ty) || '', n = num(S(c.km || (r && r.km)).replace(/,/g, '')), km = n ? Number(n).toLocaleString('ja-JP') + ' Km' : '', bd = el.querySelector('.bd'), y = bd && !top ? bd.scrollTop : 0, go = o.busy, had = el.querySelector('form input'), typed = had ? had.value : '';
      const head = X.phone ? [[nm, ty].filter(Boolean).join('　'), km].filter(Boolean).join('\n') : [nm, ty, km].filter(Boolean).join('　');
      const body = o.nokey ? `<form autocomplete="off"><b>APIキー</b><input type="password" placeholder="sk-ant-" autocomplete="off" spellcheck="false" aria-label="APIキー"><button class="${X.phone ? 'b go' : 'bt go'}">保存して調べる</button><a href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noopener noreferrer">キーを作るページ</a></form>`
        : (go ? `<div class="wt">調べています　<span class="sec">${sec(go)}</span></div>` : o.load && !r ? '<div class="wt">読み込んでいます</div>' : o.err ? `<div class="er">${esc(o.err)}</div>` : '') + (!r ? '' : `<div class="${go ? 'off' : ''}">${r.first.length ? `<div class="fst"><h4>先に見るところ</h4><div>${r.first.map((x, i) => `<button type="button" data-y="first" data-i="${i}" aria-pressed="${!!x.ok}">${box(x.ok)}<span>${esc(x.t)}</span>${x.ok ? '<em>異常なし</em>' : ''}</button>`).join('')}</div></div>` : ''}${r.causes.map((x, i) => cause(x, i, o)).join('')}${tried(r.old)}</div>`);
      const foot = o.nokey || (!r && (go || o.load)) ? '' : !r ? `<footer><span></span><button type="button" class="${X.phone ? 'a' : 'bt go'}" data-y="go">再検索</button></footer>` : `<footer>${X.phone ? '' : `<span>${day(r.at)}</span>`}<button type="button" class="${X.phone ? 'a' : 'bt sm'}" data-y="go"${go ? ' disabled' : ''}>再検索</button><button type="button" class="${X.phone ? 'g' : 'bt go'}" data-y="est"${go ? ' disabled' : ''}>見積書に入れる</button></footer>`;
      el.innerHTML = `<header><b>${esc(id)}</b><span>${esc(head)}</span><button type="button" data-y="x" aria-label="閉じる">×</button></header><div class="bd"><div class="rq">${esc(r && !go ? r.q : j.q)}</div>${body}</div>${foot}`;
      const b2 = el.querySelector('.bd'); b2.scrollTop = go ? 0 : y; const i = el.querySelector('form input'); if (i) { i.value = typed; if (!X.phone) i.focus(); }
    }
    addEventListener('keydown', e => { if (el && e.key === 'Escape' && !e.isComposing && !document.querySelector('.ov,.gxp,#gxe.on')) close(); }, true); addEventListener('resize', place);
    return {btn, open, again, close, place};
  };

  // ===== 見積書に入れる（携帯とパソコンで同じ決まり） =====
  const WORK = /交換|替|修理|修復|補修|点検|整備|車検|調整|脱着|付け|取付|外し|取外|清掃|洗浄|充填|充電|補充|給油|塗装|板金|研磨|加工|溶接|コーティング|レッカー|引取|納車|オイル/;
  const VB = '(?:交換|取り?替え?|調整|脱着|修理|点検|測定|清掃|分解|充填|補充|塗装|板金)', VR = new RegExp('^(.{2,}?)[のを]?(' + VB + '(?:[、,・と]' + VB + ')*)$');
  /** 「キャリパーの点検、交換」→ キャリパー / 点検、交換。いくつもの作業が並ぶ文は分けない */
  const part = s => { const t = S(s).trim(), m = t.match(VR); return m && !/[、,]/.test(m[1]) ? [m[1], m[2]] : [t, '']; };
  /** v: 伝票、picks: 選んだ作業、items: 料金表、mk(料金表の1件) → 明細の行。q: 依頼内容（新しい見積書のときだけ。症状だけの行は、作業に置き換える）。入れた行の最初の番号と数を返す */
  window.LHWhy.put = (v, picks, items, mk, q) => {
    const full = l => nk(S(l.n) + S(l.w)), zero = l => ['q', 'p', 'h', 'l'].every(k => S(l[k]).trim() === ''), sy = q ? new Set(S(q).split(/[\n、]+/).map(nk).filter(x => x && !WORK.test(x))) : new Set();
    v.lines = v.lines.filter(l => (full(l) || !zero(l)) && !(zero(l) && sy.has(full(l)))); const at = v.lines.length; let n = 0;
    const push = l => { const i = v.lines.findIndex(x => full(x) === full(l)); if (i >= 0 && !zero(v.lines[i])) return; if (i >= 0) v.lines[i] = l; else v.lines.push(l); n++; };
    picks.forEach(p => {
      const it = p.own && items.find(i => i.t === '作業' && i.n === p.own.n && S(i.w) === S(p.own.w)), a = part(p.w); push(it ? mk(it) : {n: a[0], w: a[1], u: 1});
      p.parts.forEach(x => push({n: x.n, q: (S(x.q).normalize('NFKC').match(/\d+(\.\d+)?/) || ['1'])[0], u: 1}));
    }); return {at: Math.min(at, v.lines.length - 1), n};
  };
})();
