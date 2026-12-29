// コグニセブンの見積書（PDF）を、伝票の行にする。使うのは、PDFに書いてある文字とその位置だけ。読んだ金額は、PDFに印刷された合計と1円まで合うかを必ず確かめる
window.LHCogni = (function () {
  const PART = 478.4, LAB = 546.4, near = (i, r) => Math.abs(i.x + i.w - r) < 5, MONEY = /^[-−▲△]?[\d,]+$/, yn = s => Number(s.replace(/[−▲△]/, '-').replace(/,/g, '')), NF = s => s.normalize('NFKC');
  /** 位置が同じ高さの文字を1行にまとめる（上から順） */
  const rowsOf = pg => { const R = []; pg.slice().sort((a, b) => b.y - a.y).forEach(i => { const r = R[R.length - 1]; if (r && r.y - i.y < 4) r.a.push(i); else R.push({y: i.y, a: [i]}); }); R.forEach(r => { r.a.sort((a, b) => a.x - b.x); r.t = r.a.map(i => i.s).join(''); }); return R; };

  // ===== 半角カナの名前を、読みやすい全角にする =====
  const SMALL = {ヤ: 'ャ', ユ: 'ュ', ヨ: 'ョ', ア: 'ァ', イ: 'ィ', エ: 'ェ', オ: 'ォ'}, KANJI = [['ミトソウ', '未塗装'], ['コウチン', '工賃'], ['ハンイショウ', '範囲使用'], ['ソザイショク', '素材色'], ['セツチャクザイ', '接着剤'], ['セッチャクザイ', '接着剤']];
  function kana(s) { // コグニは小さい字を大きく書く（ﾍﾂﾄﾞ → ヘッド）ので、部品の名前の並びから戻す
    s = NF(s.replace(/-/g, 'ｰ')).replace(/(ツキ|ツケ|リヤ|ギヤ|リユース|デイライト)/g, m => m[0] + '\u0001' + m.slice(1));
    s = s.replace(/([ァ-ヴ])ツ(?=[カクコサシスセソタチテトパピプペポドグジバブッ])/g, '$1ッ').replace(/([キシチニヒミリギジビピ])([ヤユヨ])/g, (m, a, b) => a + SMALL[b]).replace(/(^|[^ー])フ([アイエオ])/g, (m, a, b) => a + 'フ' + SMALL[b]).replace(/([シチ])エ/g, '$1ェ').replace(/デイ/g, 'ディ').replace(/\u0001/g, '');
    KANJI.forEach(k => { s = s.split(k[0]).join(k[1]); }); return s;
  }
  const name = s => { s = s.replace(/[ｦ-ﾟ][ｦ-ﾟ-]*/g, kana).replace(/([ァ-ヴー])-(?!\d)/g, '$1ー').replace(/[＊*]+/g, ' ').replace(/\\/g, '¥').replace(/\s+/g, ' ').trim(); const n = x => (s.match(x) || []).length; return n(/[(（]/g) > n(/[)）]/g) ? s + ')' : s; }; // 長い名前はPDFで切れるので、かっこだけ閉じる

  // ===== PDFの文字 → 見積書の中身 =====
  /** pages: ページごとの [{s: 文字, x, y, w}]。返す形は {rows, fees, nt, foot, head, inc}。コグニの見積書でなければ null */
  function read(pages) {
    const o = {rows: [], fees: [], nt: [], foot: {}, head: {}, inc: false, paint: ''}; let sec = 'work', hit = 0, last = null;
    pages.forEach((pg, n) => {
      const R = rowsOf(pg), h = R.findIndex(r => /部品価格\(/.test(NF(r.t)) && /工賃\(/.test(NF(r.t))); if (h < 0) return; hit++; if (/税込/.test(R[h].t)) o.inc = true;
      let e = R.findIndex((r, i) => i > h && /ページ小計/.test(r.t)); if (e < 0) e = R.length;
      if (n === 0) head(R.slice(0, h), o.head);
      R.slice(h + 1, e).forEach(r => {
        if (/【塗装明細】/.test(r.t)) { sec = 'paint'; last = null; return; } if (/【費用】/.test(r.t)) { sec = 'fee'; last = null; return; } if (/^【.*】$/.test(r.t)) { last = null; return; }
        const g = {code: '', n: '', w: '', ref: '', q: 0, p: 0, l: 0, sec}; let amt = false; const nm = [], ref = [], w = [];
        r.a.forEach(i => { const s = i.s.trim(); if (!s) return; if (i.x > 420 && MONEY.test(s) && near(i, PART)) { g.p += yn(s); amt = true; } else if (i.x > 480 && MONEY.test(s) && near(i, LAB)) { g.l += yn(s); amt = true; } else if (i.x > 547 || (i.x > 380 && /^[\d.]+$/.test(s))) return; else if (/^\(\s*\d+\)$/.test(s) && i.x > 330) g.q = +s.replace(/\D/g, ''); else if (i.x < 200) nm.push(s); else if (i.x < 250 && (sec !== 'paint' || !/円$/.test(s))) w.push(s); else ref.push(s); });
        let t = nm.join(sec === 'work' ? '' : ' '); const c = t.match(/^(\d{4})(?!\d)\s*/); if (c && r.a[0].x < 30) { g.code = c[1]; t = t.slice(c[0].length); } g.n = name(t.replace(/^([左右])\s+/, '$1')); g.w = name(w.join(' ')); g.ref = ref.join(' ');
        if (sec === 'paint') {
          if (/^(塗装費用計|＜内訳＞|塗装材料代計|追加塗装費用計)/.test(r.t) && !amt) return; if (/^材料代割合/.test(r.t)) return;
          if (!amt) { if (/^(塗料|塗膜|高機能塗装)/.test(g.n)) { o.paint += (o.paint ? '・' : '') + g.w; return; } if (g.n && !g.w && last && !g.code) { last.n += g.n; return; } }
          if (!g.n && g.w) { g.n = g.w; g.w = ''; }
        }
        if (!g.n && g.w) { g.n = g.w; g.w = ''; } if (!g.n && !amt) { const m = name(g.ref.replace(/^[-－]$/, '')); if (m && last && sec !== 'paint') last.ref += ' ' + m; return; } if (!amt && /^[＊*－\-\s]*$/.test(g.n)) return;
        if (!amt && sec === 'fee' && last && g.n && !g.w && !g.ref) { last.n += g.n; return; } g.amt = amt; (sec === 'fee' ? o.fees : o.rows).push(g); last = g;
      });
      foot(R.slice(e), o);
    });
    return hit && o.foot.total !== undefined ? o : null;
  }
  /** 上の欄: 車の情報 */
  function head(R, o) {
    const val = (l, a, b) => { for (const r of R) { const i = r.a.find(i => i.s.replace(/\s/g, '') === l); if (i) return r.a.filter(z => z !== i && z.x >= a && z.x < b).map(z => z.s).join(' ').trim(); } return ''; };
    o.no = val('登録番号', 80, 380); o.vin = NF(val('車台番号', 80, 380)); o.ts = NF(val('型式指定', 424, 465)); o.rb = NF(val('類別区分', 507, 600)); o.car = val('車名・型式', 80, 380); o.fr = NF(val('初度登録年月', 444, 600)); o.km = NF(val('走行キロ', 424, 600)).replace(/[^\d]/g, ''); o.col = val('カラーコード', 444, 600);
    const f = o.fr.match(/(令和|平成|昭和)\s*(元|\d+)年\s*(\d+)月/); o.fr = f ? ({令和: 2018, 平成: 1988, 昭和: 1925}[f[1]] + (f[2] === '元' ? 1 : +f[2])) + '-' + f[3].padStart(2, '0') : '';
    ['no', 'vin'].forEach(k => { if (/[*＊]/.test(o[k])) o[k + 'x'] = 1; });
  }
  /** 下の欄: 小計・値引き・消費税・調整金・非課税・合計 */
  function foot(R, o) {
    let free = false; R.forEach(r => {
      const z = r.t.replace(/\s/g, ''), l = r.a.filter(i => i.x > 290 && i.x < 440 && !MONEY.test(i.s)).map(i => i.s).join('').replace(/[\s　]/g, ''), a = r.a.filter(i => MONEY.test(i.s) && i.x > 380), p = a.filter(i => near(i, PART)).reduce((t, i) => t + yn(i.s), 0), b = a.filter(i => near(i, LAB)).reduce((t, i) => t + yn(i.s), 0), k = {小計: 'sub', '値引・割増': 'disc', 課税額計: 'base', 消費税: 'tax', 調整金: 'adj', 非課税額計: 'nt', 合計: 'total'}[l.replace(/\(.*|（.*/, '')];
      if (k) o.foot[k] = k === 'sub' ? [p, b] : p + b; if (/非課税項目/.test(z)) { free = true; return; }
      if (free) { const t = r.a.filter(i => i.x < 200).map(i => i.s).join(''), m = r.a.find(i => i.x > 200 && i.x < 295 && /^[\d,]+円?$/.test(i.s)); if (t && m) o.nt.push({n: name(t), v: yn(m.s.replace('円', ''))}); }
    });
  }

  // ===== 見積書の中身 → 伝票の行 =====
  // c: コグニから入れた印。印のある行は、料金表にもほかの車の候補にも出さない（その車だけの部品と工賃なので）
  const line = (n, w, q, p, l) => ({k: '', n, w: w || '', q: q ? String(q) : '', p: p ? String(p) : '', h: '', l: l ? String(l) : '', c: 1}), sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  /** 伝票の形にする: {lines, fees, disc, target, total}。読んだ金額が、印刷された小計と合わなければ err */
  function slip(o) {
    const all = o.rows.concat(o.fees), F = o.foot, s = {lines: [], fees: [], disc: '', target: '', total: F.total, err: ''};
    if (!F.sub || sum(all, 'p') !== F.sub[0] || sum(all, 'l') !== F.sub[1] || sum(o.nt, 'v') !== (F.nt || 0)) s.err = 'PDFの金額を最後まで読めませんでした';
    const note = g => name(g.ref.replace(/\d*d㎡.*$|\(\s*[\d./]+\)/g, '').replace(/(^|\s)[-－](?=\s|$)/g, '')), join = (...a) => a.filter(Boolean).join('　'); let head = false;
    if (o.inc) all.forEach(g => { if (g.p || g.l) s.fees.push({n: join(g.n, g.w, note(g)), v: String(g.p + g.l), t: 'ti', c: 1}); }); // 税込で書かれた見積書は、税込の費用として入れる
    else {
      o.rows.forEach(g => {
        let n = g.n; if (g.sec === 'paint') { if (!head) { head = true; if (o.paint) s.lines.push(line('塗装（' + o.paint + '）')); } if (!/^塗装/.test(n)) n = '塗装　' + n; if (/加算基礎|ブース加算/.test(n) && !g.l) return; }
        const q = g.q && g.p && g.p % g.q === 0 ? g.q : g.p ? 1 : 0; s.lines.push(line(join(n, g.q && q !== g.q ? note(g) + ' ' + g.q + '個' : note(g)), g.w, q, q ? g.p / q : 0, g.l));
      });
      o.fees.forEach(g => { if (g.p || g.l) s.fees.push({n: join(g.n, g.w, note(g)), v: String(g.p + g.l), t: 'tx', c: 1}); });
    }
    o.nt.forEach(g => s.fees.push({n: g.n, v: String(g.v), t: /レッカー|JAF|牽引/.test(g.n) ? 'ti' : 'nt', c: 1})); // レッカー代はJAFの税込の料金で決まっている
    if (F.disc) s.disc = String(-F.disc); if (F.adj) s.target = String(F.total); return s;
  }

  // ===== PDFを開く（pdf.js は、はじめて使うときだけ読み込む） =====
  let lib = null; const LIB = new URL('vendor/', document.baseURI).href;
  const load = () => lib || (lib = import(LIB + 'pdf.min.js').then(m => { m.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.js'; return m; }).catch(e => { lib = null; throw e; }));
  /** PDFの中身（Uint8Array）を読む。コグニの見積書でなければ null */
  async function open(data) {
    const L = await load(), job = L.getDocument({data, verbosity: 0, cMapUrl: LIB, cMapPacked: true, isEvalSupported: false}); let d; try { d = await job.promise; } catch (e) { throw new Error(/password/i.test(e.name + e.message) ? 'パスワードのついたPDFは読めません' : 'PDFを開けませんでした'); }
    try { const a = []; for (let i = 1; i <= Math.min(d.numPages, 20); i++) a.push((await (await d.getPage(i)).getTextContent({disableNormalization: true})).items.filter(x => x.str && x.str.trim()).map(x => ({s: x.str, x: x.transform[4], y: x.transform[5], w: x.width}))); return read(a); } finally { job.destroy(); }
  }
  return {read, slip, open, load, name};
})();
