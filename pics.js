// 車のページの写真: 携帯で撮った写真と書類（PDF）を、案件ごとに小さく並べる。押すと大きく見る。写真はこの端末には残さない
window.LHPics = function (X) {
  const {M, esc, md} = X, L = {}, LINK = 3 * 36e5; let tm = 0, run = false, bad = 0; // L: {番号: {a: [{p, t, d, s}], old: 読み直すか}}
  const has = id => (X.D().ph || []).includes(id), at = o => o.t ? md(o.t.slice(0, 10)) + ' ' + o.t.slice(11).replace(/^0/, '') : '';
  const tiles = id => L[id] ? L[id].a.map((o, i) => `<button type="button" class="pt${o.d ? ' f' : ''}" data-pt="${i}" aria-label="${esc(o.d || '写真')} ${esc(at(o))}">${o.s ? `<img src="${esc(o.s)}" alt="">` : `<b>${esc(o.d || '写真')}</b>`}<small>${esc(at(o))}</small></button>`).join('') : has(id) ? '<span class="dt">写真を読み込み中…</span>' : '';
  /** 案件1件の写真の並び。無ければ何も出さない */
  const strip = id => `<div class="phs" data-ph="${esc(id)}">${tiles(id)}</div>`;
  const show = id => L[id] ? L[id].a.length > 0 : has(id), jobs = c => c.jobs.slice(0, 40);
  /** 「写真」のタブ: この車の全部の案件の写真 */
  const page = c => `<div class="card phx">${jobs(c).map(j => `<section ${show(j.id) ? '' : 'hidden'}><h3>${esc(md(X.day0(j)))}　${esc(j.id)}　${esc(j.q || (j.g || []).join('・'))}</h3>${strip(j.id)}</section>`).join('')}<div class="none" ${jobs(c).some(j => show(j.id)) ? 'hidden' : ''}>${jobs(c).every(j => L[j.id]) ? '写真はまだありません' : '読み込んでいます…'}</div></div>`;
  const count = c => { const a = jobs(c); return a.every(j => L[j.id] || !has(j.id)) ? a.reduce((t, j) => t + (L[j.id] ? L[j.id].a.length : 0), 0) : 0; };
  const spots = () => [...M.querySelectorAll('[data-ph]')];
  const want = () => { const c = M.querySelector('[data-tab="pic"]') && X.car(); return [...new Set(spots().map(e => e.dataset.ph).concat(c ? jobs(c).map(j => j.id).filter(has) : []))].filter(id => !L[id] || L[id].old); };
  /** 画面に出ている案件と、この車の写真がある案件の、まだ読んでいない写真を読む */
  function need(ms) {
    clearTimeout(tm); const ids = want(); if (!ids.length) return;
    tm = setTimeout(async () => {
      if (run) return need(300); run = true; ids.forEach(id => { if (L[id]) L[id].old = 0; });
      try { const r = await X.send('photos', [ids]), k = id => id.normalize('NFKC').replace(/[‐―ー−]/g, '-'); ids.forEach(id => { L[id] = {a: r[id] || r[k(id)] || [], old: L[id] ? L[id].old : 0}; }); bad = 0; paint(ids); }
      catch (e) { ids.forEach(id => { if (L[id]) L[id].old = 1; }); if (++bad < 4) setTimeout(need, 3000 * bad); else { X.toast('写真を読めませんでした', true); ids.forEach(id => { if (!L[id]) L[id] = {a: [], old: 1}; }); paint(ids); bad = 0; } }
      finally { run = false; } if (want().length && !bad) need(200);
    }, ms != null ? ms : ids.some(has) ? 120 : 800);
  }
  function paint(ids) {
    spots().filter(e => ids.includes(e.dataset.ph)).forEach(e => { const h = tiles(e.dataset.ph); if (e._h !== h) { e._h = h; e.innerHTML = h; } const s = e.closest('.phx section'); if (s) s.hidden = !h; });
    const n = M.querySelector('.phx>.none'); if (n) { n.hidden = spots().some(e => e.childElementCount); n.textContent = '写真はまだありません'; } X.count();
  }
  /** どこかで写真が増えた: 出ているものは読み直し、ほかは次に出すときに読む */
  const fresh = () => { Object.keys(L).forEach(id => { L[id].old = 1; }); need(0); };

  // ===== 大きく見る =====
  async function full(x) { // 1枚の中身。Dropbox のリンクは4時間で切れるので、3時間たったら取り直す
    const o = x.o; if (o.u && Date.now() - o.ut < LINK) return o; const r = await X.send('photo', [x.id, o.p]); o.ut = Date.now();
    if (r.pdf) { const b = atob(r.pdf), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); if (o.u) URL.revokeObjectURL(o.u); o.u = URL.createObjectURL(new Blob([u], {type: 'application/pdf'})); o.pdf = 1; } else o.u = r.u; return o;
  }
  function view(list, i) {
    const w = document.createElement('div'), prev = document.activeElement; w.className = 'ov vw'; w.tabIndex = -1; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
    w.innerHTML = '<header><b></b><span></span><i></i><button type="button" class="bt sm" data-v="x">とじる</button></header><button type="button" class="nv" data-v="-1" aria-label="前">‹</button><div class="im"></div><button type="button" class="nv" data-v="1" aria-label="次">›</button>';
    const im = w.querySelector('.im'), q = s => w.querySelector(s), end = () => { removeEventListener('keydown', key, true); w.remove(); if (prev && prev.isConnected) prev.focus({preventScroll: true}); };
    async function go(n) {
      if (n < 0 || n >= list.length) return; i = n; const x = list[i], o = x.o; q('b').textContent = x.id + (o.d ? '　' + o.d : ''); q('span').textContent = at(o); q('i').textContent = (i + 1) + ' / ' + list.length; q('[data-v="-1"]').disabled = !i; q('[data-v="1"]').disabled = i === list.length - 1;
      im.classList.remove('z'); im.innerHTML = o.s ? `<img src="${esc(o.s)}" alt="" class="th">` : '<p>読み込んでいます…</p>'; const mine = () => w.isConnected && list[i] === x;
      try {
        await full(x); if (!mine()) return; if (o.pdf) { const f = document.createElement('iframe'); f.title = o.d || '書類'; f.src = o.u; return im.replaceChildren(f); }
        const g = new Image(); g.alt = '写真 ' + (i + 1); g.referrerPolicy = 'no-referrer'; g.src = o.u; await g.decode(); if (mine()) im.replaceChildren(g);
        const nx = list[i + 1]; if (nx && !nx.o.d) full(nx).then(o2 => { const p = new Image(); p.referrerPolicy = 'no-referrer'; p.src = o2.u; }).catch(() => {}); // 次の1枚は先に読んでおく
      } catch (e) { if (mine()) { o.ut = 0; if (!o.s) im.innerHTML = '<p>読めませんでした</p>'; X.toast('写真を読めませんでした', true); } }
    }
    const key = e => { const k = e.key; if (k === 'Escape') end(); else if (k === 'ArrowLeft') go(i - 1); else if (k === 'ArrowRight') go(i + 1); else return; e.preventDefault(); e.stopPropagation(); };
    w.onclick = e => { const b = e.target.closest('[data-v]'); if (b) return b.dataset.v === 'x' ? end() : go(i + Number(b.dataset.v)); if (e.target.matches('.im img:not(.th)')) return im.classList.toggle('z'); if (e.target === w || e.target === im) end(); };
    addEventListener('keydown', key, true); document.body.append(w); w.focus({preventScroll: true}); go(i);
  }
  M.addEventListener('click', e => {
    const b = e.target.closest('[data-pt]'); if (!b) return; e.stopPropagation(); const list = [], me = b.closest('[data-ph]').dataset.ph; let n = 0;
    spots().forEach(s => (L[s.dataset.ph] || {a: []}).a.forEach((o, i) => { if (s.dataset.ph === me && i === Number(b.dataset.pt)) n = list.length; list.push({id: s.dataset.ph, o}); })); view(list, n);
  });
  return {strip, page, need, fresh, count};
};
