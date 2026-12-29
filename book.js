// 台帳（車・お客様・整備履歴・車検満了日）と、請求・入金（未請求／入金待ち／まとめ請求書）
(function () {
  const LI = window.LHInvoice, num = LI.num, yen = LI.yen;
  const nk = s => String(s ?? '').normalize('NFKC').replace(/\s/g, '').replace(/(様|御中|さん)$/, '').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
  const plate = s => { const m = String(s ?? '').normalize('NFKC').replace(/[-‐―ー−・.\s]/g, '').match(/(\d{1,4})$/); return m ? Number(m[1]) : null; };
  const css = `.bk .r{display:flex;gap:8px;margin-bottom:6px;align-items:stretch}.bk .r>button.i{font:inherit;flex:1;min-width:0;text-align:left;min-height:52px;padding:8px 12px;background:var(--p);border:1px solid var(--l);border-left:5px solid var(--c,var(--l));border-radius:6px;color:var(--ink);cursor:pointer}
  .bk .r b{font-size:17px}.bk .r small{display:block;color:var(--mu);font-size:13px}.bk h3{font-size:16px;color:var(--g2);margin:18px 0 6px}.bk .bad{color:#ff8a8a}.bk .soon{color:#f0b27a}
  .bk .ck{display:flex;gap:10px;align-items:center;flex:1;min-width:0;margin:0;padding:8px 12px;background:var(--p);border:1px solid var(--l);border-radius:6px;color:var(--ink);font-size:15px}.bk .ck input{flex:none;width:24px;min-height:24px}.bk .ck>span{flex:1;min-width:0}.bk .ck>b{white-space:nowrap}
  .bk .seg{margin-bottom:10px}.bk .row2{margin:0}.bk .act{position:sticky;bottom:0;background:var(--bg);padding:8px 0 14px;border-top:2px solid var(--g);z-index:2}.bk .hi{background:var(--p);border:1px solid var(--l);padding:8px 12px;margin-bottom:6px}.bk .pv img{width:100%;margin-bottom:10px;background:#fff}
  .bk .am{display:grid;grid-template-columns:1fr 120px;gap:8px;align-items:center;margin-bottom:6px}`;
  let D = null, X = null, el = null, tab = '', V = {}, busy = false; // V: いま開いている画面
  const e_ = s => X.esc(s), day = s => Math.round((Date.UTC(...X.today.split('-').map((n, i) => +n - (i === 1 ? 1 : 0))) - Date.UTC(...s.split('-').map((n, i) => +n - (i === 1 ? 1 : 0)))) / 864e5), md = s => s ? s.slice(0, 4) + '/' + (+s.slice(5, 7)) + '/' + (+s.slice(8, 10)) : '';
  const sk = c => { if (!c.sk) return '<small>車検満了日 未入力</small>'; const d = -day(c.sk); return `<small class="${c.st === '知らせない' ? '' : d < 0 ? 'bad' : d <= 60 ? 'soon' : ''}">車検満了 ${md(c.sk)}${d < 0 ? '（' + -d + '日過ぎ）' : d <= 60 ? '（あと' + d + '日）' : ''}${c.st ? '　' + e_(c.st) : ''}</small>`; };
  const same = (c, j) => plate(c.no) !== null && plate(c.no) === plate(j.n) && ((nk(c.c) && nk(c.c) === nk(j.c)) || (nk(c.m) && nk(c.m) === nk(j.m)));
  // 車名が空の受付は、その番号の車が台帳に1台だけなら、その車のものとする（依頼者の名前だけ違うとき）
  const mine = (c, j) => same(c, j) || (plate(c.no) !== null && plate(c.no) === plate(j.n) && !nk(j.m) && D.cars.filter(x => plate(x.no) === plate(j.n)).length === 1);
  const late = (a, b) => (b.i || b.u).localeCompare(a.i || a.u), hist = c => D.jobs.filter(j => mine(c, j)).sort(late);
  // お客様の整備履歴: 依頼者がその人のものと、その人の車のもの
  const carsOf = o => D.cars.map((c, i) => ({c, i})).filter(a => nk(a.c.c) === nk(o.c)), histCli = o => { const cs = carsOf(o); return D.jobs.filter(j => nk(j.c) === nk(o.c) || cs.some(a => mine(a.c, j))).sort(late); };

  /** 画面を出す。同じ画面が出ているときは作り直さない（入力中の文字を消さないため） */
  window.LHBook = {show(t, ctx) {
    X = ctx; if (el && el.isConnected && tab === t) return;
    if (!document.getElementById('bkcss')) { const s = document.createElement('style'); s.id = 'bkcss'; s.textContent = css; document.head.append(s); }
    tab = t; V = {q: '', sel: {}, k: t === 'book' ? 'cars' : 'pay'}; el = document.createElement('div'); el.className = 'bk'; ctx.root.replaceChildren(el);
    el.addEventListener('click', click); el.addEventListener('input', input); const me = el, had = D; if (had) draw(); else el.innerHTML = '<p class="empty">読み込み中…</p>'; // 前に読んだ内容をすぐ出して、後ろで新しくする
    X.api('getBook', []).then(d => LI.seal(d.co).then(() => d)).then(d => { if (had && D !== had) return; if (!had) { D = d; if (el === me) draw(); return; } if (busy || V.car || V.cli || V.sum) return; const df = JSON.stringify(d) !== JSON.stringify(D); D = d; if (el === me && df && !(document.activeElement && el.contains(document.activeElement) && document.activeElement.matches('input,textarea'))) draw(); }).catch(e => { if (el === me && !had) el.innerHTML = `<p class="empty">${e_(e && e.message || e)}</p>`; });
  }, fresh() { // ほかの画面で変わったとき: 開いている一覧だけ、後ろで新しくする
    const me = el; if (!X || !D || !me || !me.isConnected) return; X.api('getBook', []).then(d => LI.seal(d.co).then(() => { if (el !== me || busy || V.car || V.cli || V.sum) return; const df = JSON.stringify(d) !== JSON.stringify(D); D = d; if (df && !(document.activeElement && el.contains(document.activeElement) && document.activeElement.matches('input,textarea'))) draw(); })).catch(() => {});
  }, cli(n, from) { // 受付のカードの「電話・住所を直す」から。もどる・保存のあとは、そのカードへ
    const me = el, at = () => { const c = D.clients.find(x => nk(x.c) === nk(n)), o = c ? {...c} : {row: 0, c: n, k: '様', z: '', a: '', tel: '', x: ''}; go({k: 'clients', cli: o, was: c ? c.c : '', car: null, cv: 'info', from}); return JSON.stringify(o); };
    let was = D ? at() : ''; X.api('getBook', []).then(d => LI.seal(d.co).then(() => { if (el !== me || busy || (was && (!V.cli || V.from !== from || JSON.stringify(V.cli) !== was || el.contains(document.activeElement)))) return; D = d; at(); })).catch(() => {});
  }, warm(api) { if (!D) api('getBook', []).then(d => LI.seal(d.co).then(() => { if (!D) D = d; })).catch(() => {}); }};
  const go = p => { V = {...V, ...p}; draw(); scrollTo(0, 0); };
  function draw() { if (V.car) return carForm(); if (V.cli) return cliForm(); if (V.sum) return V.pages ? sumView() : sumForm(); (tab === 'book' ? book : money)(); }

  // ===== 台帳 =====
  function book() {
    el.innerHTML = `<div class="seg">${[['cars', '車 ' + D.cars.length], ['clients', 'お客様 ' + D.clients.length]].map(([k, l]) => `<button data-bk="k" data-v="${k}" aria-pressed="${V.k === k}">${l}</button>`).join('')}</div>
    <input data-q aria-label="探す" placeholder="番号・車名・お客様で探す" autocomplete="off" value="${e_(V.q)}" style="width:100%"><div id="bkL"></div><button class="b alt" style="width:100%;margin-top:8px" data-bk="${V.k === 'cars' ? 'car' : 'cli'}" data-i="-1">＋ ${V.k === 'cars' ? '車' : 'お客様'}を足す</button>`; list();
  }
  const carRow = ({c, i}) => `<div class="r" style="--c:${c.sk && c.st !== '知らせない' && -day(c.sk) <= 60 ? (day(c.sk) > 0 ? '#c0392b' : '#e0864a') : 'var(--l)'}"><button class="i" data-bk="car" data-i="${i}"><b>${e_(c.m || '車名なし')}</b> ${e_(c.no)}<small>${e_(c.c)}${(h => h.length ? '　整備 ' + h.length + '回（最後 ' + md(h[0].i || h[0].u) + '）' : '')(hist(c))}</small>${sk(c)}</button></div>`;
  function list() {
    const q = nk(V.q), hit = o => nk(Object.values(o).join(' ')).includes(q), L = document.getElementById('bkL');
    if (V.k === 'clients') { L.innerHTML = '<div style="height:8px"></div>' + (D.clients.map((c, i) => hit(c) || carsOf(c).some(a => hit(a.c)) ? `<div class="r"><button class="i" data-bk="cli" data-i="${i}"><b>${e_(c.c)}</b> ${e_(c.k)}<small>車 ${carsOf(c).length}台${(h => h.length ? '　整備 ' + h.length + '回（最後 ' + md(h[0].i || h[0].u) + '）' : '')(histCli(c))}${c.tel ? '　' + e_(c.tel) : ''}</small></button></div>` : '').join('') || '<p class="empty">見つかりません</p>'); return; }
    const a = D.cars.map((c, i) => ({c, i})).filter(o => hit(o.c)).sort((x, y) => (x.c.sk || '9').localeCompare(y.c.sk || '9')), near = a.filter(o => o.c.sk && o.c.st !== '知らせない' && -day(o.c.sk) <= 60), no = a.filter(o => !o.c.sk && o.c.st !== '知らせない'), rest = a.filter(o => !near.includes(o) && !no.includes(o));
    L.innerHTML = (near.length ? `<h3>車検が近い車・過ぎた車（${near.length}）</h3>` + near.map(carRow).join('') : '') + (no.length ? `<h3>満了日がまだ入っていない車（${no.length}）</h3>` + no.map(carRow).join('') : '') + (rest.length ? `<h3>${near.length || no.length ? 'そのほか' : '車'}（満了日の早い順）</h3>` + rest.map(carRow).join('') : '') || '<p class="empty">見つかりません</p>';
  }
  const f = (o, k, l, a = '') => `<div><label for="bk_${k}">${l}</label><input id="bk_${k}" data-f="${k}" value="${e_(o[k])}" autocomplete="off" ${a} style="width:100%"></div>`;
  const top = t => `<div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0;font-size:20px">${t}</h2><button class="b sm" data-bk="back" style="flex:none">もどる</button></div>`;
  const histRow = j => `<div class="hi">${V.car ? '' : `<div><b>${e_(j.m || (D.cars.find(c => mine(c, j)) || {}).m || '')}</b> ${e_(j.n)}</div>`}<b>${md(j.i || j.u)}</b>　${e_(j.id)}${j.y != null ? `<span style="float:right">¥${yen(j.y)}</span>` : ''}${j.g ? `<div class="w">${e_(j.g)}</div>` : ''}<div>${e_([j.q, j.w].filter((x, i, a) => x && a.indexOf(x) === i).join('　／　') || (j.ws ? '' : '（内容なし）'))}</div>${j.ws ? `<div>${e_(j.ws)}</div>` : ''}<small class="w">${e_([j.t && '担当 ' + j.t, j.km && num(j.km) ? yen(num(j.km)) + 'km' : '', nk(j.c) !== nk((V.car || V.cli).c) ? j.c : '', j.o ? '納車 ' + md(j.o) : '納車前'].filter(Boolean).join('　'))}</small></div>`;
  function carForm() {
    const o = V.car, h = o.row ? hist(o) : [], v = o.row ? V.ct || 'hist' : 'info';
    const seg = o.row ? `<div class="seg" style="margin-top:10px">${[['hist', '整備履歴 ' + h.length], ['info', '車の情報']].map(([k, l]) => `<button data-bk="ct" data-v="${k}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>` : '';
    if (v === 'hist') { el.innerHTML = `${top(e_(o.m || o.no))}<div>${e_(o.no)}　${e_(o.c)}</div>${sk(o)}${seg}${h.map(histRow).join('') || '<p class="empty">まだありません</p>'}<div class="btns"><button class="b alt" data-bk="recv">この車で受付</button></div>`; return; }
    el.innerHTML = `${top(o.row ? e_(o.m || o.no) : '車を足す')}${seg}<div class="row2">${f(o, 'no', '登録番号（車番だけでもOK）')}${f(o, 'm', '車名')}</div><div class="row2">${f(o, 'mk', 'メーカー')}${f(o, 'c', 'お客様', 'list="bkc"')}</div><datalist id="bkc">${D.clients.map(c => `<option value="${e_(c.c)}">`).join('')}</datalist>
    <div class="row2">${f(o, 'sk', '車検満了日', 'type="date"')}<div><label for="bk_st">お知らせ</label><select id="bk_st" data-f="st" style="width:100%">${D.st.map(s => `<option value="${s}"${s === o.st ? ' selected' : ''}>${s || '知らせる'}</option>`).join('')}</select></div></div>
    <div class="row2">${f(o, 'vin', '車台番号')}${f(o, 'fr', '初度登録')}</div><div class="row2">${f(o, 'km', '走行距離', 'inputmode="numeric"')}${f(o, 'x', 'メモ')}</div>
    <div class="btns"><button class="b go" data-bk="saveCar">保存</button></div>`;
  }
  function cliForm() {
    const o = V.cli, cs = o.row ? carsOf(o) : [], h = o.row ? histCli(o) : [], v = o.row ? V.cv || 'cars' : 'info', un = o.row ? D.jobs.filter(j => nk(j.c) === nk(o.c) && j.kb && !j.kp) : [];
    const call = o.tel ? `<a class="b alt" style="display:flex;align-items:center;justify-content:center;flex:1;min-height:48px;border:1px solid var(--g);border-radius:6px;color:var(--g2);font-weight:700;text-decoration:none" href="tel:${e_(o.tel.replace(/[^\d+]/g, ''))}">電話する</a>` : '';
    const seg = o.row ? `<div class="seg" style="margin-top:10px">${[['cars', '車 ' + cs.length], ['hist', '整備履歴 ' + h.length], ['info', '連絡先']].map(([k, l]) => `<button data-bk="cv" data-v="${k}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>` : '';
    const head = `${top(o.row ? e_(o.c) + ' ' + e_(o.k) : 'お客様を足す')}${un.length ? `<p class="bad" style="margin:6px 0 0">入金待ち ${un.length}件　¥${yen(un.reduce((t, j) => t + (j.y || 0), 0))}</p>` : ''}${seg}`;
    if (v !== 'info') { el.innerHTML = head + ((v === 'cars' ? cs.map(carRow) : h.map(histRow)).join('') || '<p class="empty">まだありません</p>') + (call ? `<div class="btns">${call}</div>` : ''); return; }
    el.innerHTML = `${head}<div style="display:grid;grid-template-columns:1fr 90px;gap:8px">${f(o, 'c', '名前')}<div><label for="bk_k">敬称</label><select id="bk_k" data-f="k" style="width:100%">${['様', '御中'].map(k => `<option${k === o.k ? ' selected' : ''}>${k}</option>`).join('')}</select></div></div>
    <div class="row2">${f(o, 'z', '郵便番号', 'inputmode="numeric"')}${f(o, 'tel', '電話', 'type="tel"')}</div>${f(o, 'a', '住所（見積書・請求書に入ります）')}${f(o, 'x', 'メモ')}
    <div class="btns"><button class="b go" data-bk="saveCli">保存</button>${call}</div>`;
  }

  // ===== 請求・入金 =====
  const pick = () => D.jobs.filter(j => V.sel[j.id]);
  function money() {
    const js = D.jobs.filter(j => V.k === 'pay' ? j.kb && !j.kp : j.ko && !j.kb && !j.kp), total = a => a.reduce((t, j) => t + (j.y || 0), 0), g = new Map();
    js.forEach(j => { const k = nk(j.c); if (!g.has(k)) g.set(k, []); g.get(k).push(j); });
    const n = k => D.jobs.filter(j => k === 'pay' ? j.kb && !j.kp : j.ko && !j.kb && !j.kp).length;
    el.innerHTML = `<div class="seg">${[['pay', '入金待ち ' + n('pay')], ['bill', '未請求 ' + n('bill')]].map(([k, l]) => `<button data-bk="k" data-v="${k}" aria-pressed="${V.k === k}">${l}</button>`).join('')}</div>
    <div class="sum"><span>${V.k === 'pay' ? '入金待ち' : '未請求'}の合計 <b>¥${yen(total(js))}</b></span>${js.some(j => j.y == null) ? `<span class="r">金額なし <b>${js.filter(j => j.y == null).length}件</b></span>` : ''}</div>
    ${[...g.values()].sort((a, b) => total(b) - total(a)).map(a => { a.sort((x, y) => (x.b || x.o || x.u).localeCompare(y.b || y.o || y.u)); return `<h3 style="display:flex;align-items:center;gap:8px"><span style="flex:1">${e_(a[0].c || '依頼者なし')}　¥${yen(total(a))}（${a.length}件）</span><button class="b sm" data-bk="all" data-c="${e_(nk(a[0].c))}" style="flex:none">全部選ぶ</button></h3>` + a.map(j => { const d = V.k === 'pay' ? j.b : j.o, n = d ? day(d) : 0;
      return `<div class="r"><label class="ck"><input type="checkbox" data-s="${e_(j.id)}"${V.sel[j.id] ? ' checked' : ''}><span><b>${e_(j.m || j.n || '車番なし')}</b> ${j.m ? e_(j.n) : ''}<small>${e_(j.id)}　${d ? (V.k === 'pay' ? '請求 ' : '納車 ') + md(d) + (n > 0 ? `<span class="${n > 30 ? 'bad' : ''}">（${n}日前）</span>` : '') : '日付なし'}</small></span><b class="${j.y == null ? 'bad' : ''}">${j.y == null ? '金額なし' : '¥' + yen(j.y)}</b></label></div>`; }).join(''); }).join('') || '<p class="empty">ありません</p>'}
    <div class="act" id="bkA"></div>`; act();
  }
  function act() { V.sure = 0; const a = pick(), A = document.getElementById('bkA'); A.hidden = !a.length; A.innerHTML = `<b>${a.length}台　¥${yen(a.reduce((t, j) => t + (j.y || 0), 0))}</b><div class="btns" style="margin-top:6px">${V.k === 'pay' ? '<button class="b alt" data-bk="paid">入金済みにする</button>' : ''}<button class="b go" data-bk="sum">まとめて請求書</button></div>`; }
  function startSum() {
    const a = pick(); if (new Set(a.map(j => nk(j.c))).size > 1) return X.toast('同じお客様の車だけを選んでください', true);
    const c = D.clients.find(c => nk(c.c) === nk(a[0].c)) || {c: a[0].c, k: '様', z: '', a: ''};
    a.sort((x, y) => (x.o || x.u).localeCompare(y.o || y.u));
    go({sum: {h: c.c, k: c.k || '様', z: c.z, a: c.a, d: X.today, due: '', note: '', lines: [], cars: a.map(j => ({id: j.id, car: j.m, no: j.n, w: j.w || j.q, y: j.y == null ? '' : String(j.y), nt: j.nt == null ? '' : String(j.nt), known: j.nt != null}))}, pages: null});
  }
  function sumForm() {
    const v = V.sum;
    el.innerHTML = `${top('まとめ請求書 ' + e_(D.no))}<div style="display:grid;grid-template-columns:1fr 90px;gap:8px">${f(v, 'h', '宛名')}<div><label for="bk_k">敬称</label><select id="bk_k" data-f="k" style="width:100%">${['様', '御中'].map(k => `<option${k === v.k ? ' selected' : ''}>${k}</option>`).join('')}</select></div></div>
    <div class="row2">${f(v, 'z', '郵便番号', 'inputmode="numeric"')}${f(v, 'a', '住所')}</div><div class="row2">${f(v, 'd', '請求日', 'type="date"')}${f(v, 'due', '支払期限（なしでもOK）', 'type="date"')}</div>${f(v, 'note', '備考')}
    <h3>車ごとの金額（${v.cars.length}台）</h3>
    ${v.cars.map((c, i) => `<div class="hi"><b>${e_(c.car || c.no)}</b> ${c.car ? e_(c.no) : ''}　<span class="w">${e_(c.id)}</span><div class="w">${e_(c.w)}</div><div class="row2"><div><label for="bs_y${i}">金額（税込）</label><input id="bs_y${i}" data-ci="${i}" data-cp="y" value="${e_(c.y)}" inputmode="numeric" autocomplete="off" style="width:100%"></div><div><label for="bs_n${i}">うち非課税（重量税・自賠責・印紙）</label><input id="bs_n${i}" data-ci="${i}" data-cp="nt" value="${e_(c.nt)}" inputmode="numeric" autocomplete="off" style="width:100%"></div></div></div>`).join('')}
    <div class="act"><div id="bkT"></div><div class="btns" style="margin-top:6px"><button class="b go" data-bk="view">請求書を見る</button></div></div>`; sumTotal();
  }
  function sumTotal() { const r = LI.calc(V.sum); document.getElementById('bkT').innerHTML = r.err ? `<b class="bad">${e_(r.err)}</b>` : `<b style="font-size:20px">¥${yen(r.total)}</b>　<span class="w">うち消費税 ${yen(r.tax)}${r.nt ? '　非課税 ' + yen(r.nt) : ''}</span>`; }
  function sumView() {
    el.innerHTML = `${top('まとめ請求書 ' + e_(D.no))}<div class="pv" style="margin-top:12px">${V.pages.map((p, i) => `<img alt="まとめ請求書 ${i + 1}ページ目" src="${p.toDataURL('image/jpeg', .8)}">`).join('')}</div>
    <div class="act"><button class="b go" style="width:100%" data-bk="saveSum">PDFで保存</button></div>`;
  }
  async function saveSum(b) {
    const v = JSON.parse(JSON.stringify(V.sum)); v.cars.forEach(c => { c.y = num(c.y); c.nt = num(c.nt); });
    const r = LI.calc(v), {pdf, b64} = LI.pack(V.pages, X.mkPdf);
    await run(b, () => X.api('saveSum', [{no: D.no, v, base: r.base, tax: r.tax, nt: r.nt, total: r.total}, b64]), d => {
      D = d.data; X.refresh(); V = {q: '', sel: {}, k: 'pay'}; const file = new File([pdf], d.name, {type: 'application/pdf'}), url = URL.createObjectURL(file), share = navigator.canShare && navigator.canShare({files: [file]});
      V.file = file; el.innerHTML = `${top('保存しました')}<p>${e_(d.where)}の「まとめ請求書」フォルダに入れました。</p><p class="w" style="word-break:break-all">${e_(d.name)}</p><div class="btns">${share ? '<button class="b go" data-bk="share">お客様に送る（LINE・メールなど）</button>' : ''}<a class="b alt" style="display:flex;align-items:center;justify-content:center;flex:1;min-height:48px;border:1px solid var(--g);border-radius:6px;color:var(--g2);font-weight:700;text-decoration:none" href="${url}" download="${e_(d.name)}">PDFをこの端末に保存</a></div>`; scrollTo(0, 0); });
  }
  /** 保存の間はボタンを止める。失敗したら入力はそのまま残す */
  async function run(b, fn, ok) { if (busy) return; busy = true; const t = b.textContent, me = el; b.disabled = true; b.textContent = '保存中…';
    try { const d = await fn(); if (el === me) ok(d); } catch (e) { X.toast('保存できませんでした: ' + (e && e.message || e), true); } finally { busy = false; b.disabled = false; b.textContent = t; } }

  function input(e) {
    const t = e.target, d = t.dataset;
    if ('q' in d) { V.q = t.value; return list(); }
    if (d.s) { if (t.checked) V.sel[d.s] = 1; else delete V.sel[d.s]; return act(); }
    if (d.ci) { V.sum.cars[+d.ci][d.cp] = t.value; return sumTotal(); }
    if (d.f) (V.car || V.cli || V.sum)[d.f] = t.value;
  }
  function click(e) {
    const b = e.target.closest('[data-bk]'); if (!b || busy) return; const d = b.dataset, a = d.bk;
    if (a === 'ct') return go({ct: d.v}); if (a === 'cv') return go({cv: d.v});
    if (a === 'k') return go({k: d.v, sel: {}, q: ''});
    if (a === 'car') return go({car: {...(D.cars[+d.i] || {row: 0, no: '', mk: '', m: '', c: '', vin: '', fr: '', sk: '', km: '', st: '', x: ''})}, was: (D.cars[+d.i] || {}).no || '', cli: null, ct: '', up: V.cli || null});
    if (a === 'cli') return go({cli: {...(D.clients[+d.i] || {row: 0, c: '', k: '様', z: '', a: '', tel: '', x: ''})}, was: (D.clients[+d.i] || {}).c || '', car: null, cv: ''});
    if (a === 'back') { if (V.from && V.cli) return X.card(V.from); if (V.pages) return go({pages: null}); if (V.up) return go({car: null, cli: V.up, was: V.up.c, up: null}); return go({car: null, cli: null, sum: null, up: null}); }
    if (a === 'saveCar' || a === 'saveCli') { const o = V.car || V.cli; return run(b, () => X.api(a === 'saveCar' ? 'saveCar' : 'saveClient', [o.row, V.was, o]), r => { D = r; X.toast('保存しました'); X.refresh(); if (V.from && V.cli) return X.card(V.from); go({car: null, cli: null, up: null}); }); }
    if (a === 'recv') return X.receive({c: V.car.c, n: String(V.car.no).normalize('NFKC').match(/\d{1,4}$/)?.[0] || V.car.no, m: V.car.m});
    if (a === 'all') { const js = D.jobs.filter(j => nk(j.c) === d.c && (V.k === 'pay' ? j.kb && !j.kp : j.ko && !j.kb && !j.kp)), on = !js.every(j => V.sel[j.id]); js.forEach(j => { if (on) V.sel[j.id] = 1; else delete V.sel[j.id]; }); return money(); }
    if (a === 'paid') { const p = pick(); if (!V.sure) { V.sure = 1; b.textContent = p.length + '台を入金済みにする（もう一度押す）'; return; } V.sure = 0; return run(b, () => X.api('payMany', [p.map(j => j.id)]), r => { D = r; X.toast(p.length + '台を入金済みにしました'); X.refresh(); go({sel: {}}); }); }
    if (a === 'sum') return startSum();
    if (a === 'view') { const r = LI.calc(V.sum); if (r.err) return X.toast(r.err, true); if (!V.sum.h.trim() || !V.sum.d) return X.toast('宛名と請求日を入れてください', true); return go({pages: LI.render(V.sum, D.co, D.no)}); }
    if (a === 'saveSum') return saveSum(b);
    if (a === 'share') return navigator.share({files: [V.file], title: '請求書'}).catch(() => {});
  }
})();
