/* Importació de pressupostos BC3 (FIEBDC-3), l'arxiu que exporten Presto, Arquímedes, TCQ, Menfis, Gest i la majoria de programes de pressupostos.
   Es llegeix al navegador. De cada partida en treu codi, capítol, unitat, resum, text llarg, amidament i preu,
   i de la descomposició, les hores i el cost de mà d'obra, materials i maquinària per unitat. */
const ObradorBC3 = (() => {
  const T850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';
  const T437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
  const dos = (b, t) => { let s = ''; for (let i = 0; i < b.length; i++) s += b[i] < 128 ? String.fromCharCode(b[i]) : t[b[i] - 128]; return s; };
  /* Joc de caràcters: el que diu el registre ~V (ANSI, 850, 437, UTF-8); si no en diu res, UTF-8 si és vàlid i, si no, ANSI */
  function text(buf) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const cap = String.fromCharCode(...b.slice(0, 600)), v = /~V\|[^|]*\|[^|]*\|[^|]*\|[^|]*\|([^|]*)\|/.exec(cap), jc = v ? v[1].trim().toUpperCase() : '';
    if (/UTF-?8/.test(jc)) return new TextDecoder('utf-8').decode(b);
    if (jc === '850') return dos(b, T850);
    if (jc === '437') return dos(b, T437);
    if (!jc) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { /* no és UTF-8 */ } }
    return new TextDecoder('windows-1252').decode(b);
  }
  const num = (s) => { const t = String(s == null ? '' : s).trim(); if (!t) return NaN; const n = +t.replace(',', '.'); return isFinite(n) ? n : NaN; };
  const net = (c) => String(c || '').trim().replace(/#+$/, '');
  const neteja = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  /* Dates del format: DDMMAAAA o DDMMAA; si hi falta el zero del dia, s'hi posa */
  function dataBc3(s) {
    let t = String(s || '').replace(/\D/g, ''); if (t.length % 2) t = '0' + t;
    if (t.length !== 8 && t.length !== 6) return '';
    const d = t.slice(0, 2), m = t.slice(2, 4), a = t.length === 8 ? t.slice(4) : (+t.slice(4) < 80 ? '20' : '19') + t.slice(4);
    return +d >= 1 && +d <= 31 && +m >= 1 && +m <= 12 ? `${a}-${m}-${d}` : '';
  }

  function llegeix(buf) {
    const tx = typeof buf === 'string' ? buf : text(buf);
    const C = new Map(), D = new Map(), Mm = new Map(), Tt = new Map(); let arrel = '', titol = '', prog = '', cert = null;
    for (const reg of tx.split('~')) {
      if (!reg.trim()) continue;
      const f = reg.replace(/[\r\n]+$/, '').split('|'), t = f[0].trim().toUpperCase();
      if (t === 'V') { prog = neteja(f[3]); titol = neteja((f[4] || '').split('\\')[0]); cert = { tipus: neteja(f[7]), num: parseInt(f[8], 10) || 0, data: dataBc3(f[9]) }; }
      else if (t === 'C') {
        const cods = (f[1] || '').split('\\').filter((x) => x.trim()), c0 = (cods[0] || '').trim(), k = net(c0);
        if (!k) continue;
        if (/##$/.test(c0) && !arrel) arrel = k;
        const preus = (f[4] || '').split('\\').map(num).filter((x) => isFinite(x));
        C.set(k, { k, cap: /#$/.test(c0), ut: neteja(f[2]), res: neteja(f[3]), preu: preus.length ? preus[0] : NaN, tipus: (f[6] || '').trim() });
      } else if (t === 'D') {
        const pare = net(f[1]); if (!pare) continue;
        const v = (f[2] || '').split('\\'), fills = [];
        for (let i = 0; i + 2 < v.length + 1; i += 3) { const c = net(v[i]); if (!c) continue; const fa = num(v[i + 1]), re = num(v[i + 2]); fills.push({ c, f: isFinite(fa) ? fa : 1, r: isFinite(re) ? re : 1 }); }
        D.set(pare, (D.get(pare) || []).concat(fills));
        if (/#$/.test((f[1] || '').trim()) && C.has(pare)) C.get(pare).cap = true;
        for (let i = 0; i < v.length; i += 3) if (/#$/.test((v[i] || '').trim())) { const c = net(v[i]); (C.get(c) || {}).cap = true; Mm.set('#' + c, 1); }
      } else if (t === 'M') {
        const [p, h] = (f[1] || '').includes('\\') ? (f[1] || '').split('\\') : ['', f[1]];
        const tot = num(f[3]), k = net(p) + '\\' + net(h);
        if (isFinite(tot) && !Mm.has(k)) Mm.set(k, tot);
      } else if (t === 'T') { const k = net(f[1]); if (k) Tt.set(k, (f[2] || '').replace(/\r?\n/g, '\n').trim()); }
    }
    if (!C.size) throw new Error('No és un arxiu BC3: no hi ha cap concepte (~C).');
    const capDe = (k) => { const c = C.get(k); return !!((c && c.cap) || Mm.has('#' + k)); };
    if (!arrel) { const fills = new Set([...D.values()].flat().map((x) => x.c)); arrel = [...D.keys()].find((k) => !fills.has(k)) || ''; }

    /* Descomposició d'una unitat de partida: cost per tipus i hores de mà d'obra */
    const esMO = (c) => c.tipus === '1' || (!c.tipus || c.tipus === '0') && /^(MO|A0)/i.test(c.k) && /^h/i.test(c.ut);
    const esMaq = (c) => c.tipus === '2' || (!c.tipus || c.tipus === '0') && /^(MQ|C\d)/i.test(c.k);
    function descomp(k, q, vist, o) {
      for (const x of D.get(k) || []) {
        const c = C.get(x.c); if (!c || vist.has(x.c) || /%/.test(x.c)) continue;
        const qq = q * x.f * x.r;
        if ((D.get(x.c) || []).length && !esMO(c)) { vist.add(x.c); descomp(x.c, qq, vist, o); vist.delete(x.c); continue; }
        const imp = qq * (isFinite(c.preu) ? c.preu : 0);
        if (esMO(c)) { o.mo += imp; if (/^h/i.test(c.ut)) o.hores += qq; } else if (esMaq(c)) o.maq += imp; else { o.mat += imp; if (o.noms && c.res && o.noms.length < 25 && !o.noms.includes(c.res)) o.noms.push(c.res); }
      }
      return o;
    }
    const preuDe = (k, vist = new Set()) => { const c = C.get(k); if (c && isFinite(c.preu) && (c.preu || !(D.get(k) || []).length)) return c.preu; if (vist.has(k)) return 0; vist.add(k); return (D.get(k) || []).reduce((s, x) => s + x.f * x.r * preuDe(x.c, vist), 0); };

    const out = [], caps = []; let importFull = 0;
    const r4 = (n) => Math.round(n * 10000) / 10000;
    function recorre(k, ruta, vist) {
      if (ruta.length && !caps.includes(ruta.join(' › '))) caps.push(ruta.join(' › '));
      for (const x of D.get(k) || []) {
        const c = C.get(x.c); if (!c || vist.has(x.c)) continue;
        if (capDe(x.c) || (!c.ut && (D.get(x.c) || []).some((y) => (D.get(y.c) || []).length))) {
          vist.add(x.c); recorre(x.c, ruta.concat(neteja(`${x.c} ${c.res}`)), vist); vist.delete(x.c); continue;
        }
        const m = Mm.get(k + '\\' + x.c), am = isFinite(m) ? m : x.f * x.r, pv = preuDe(x.c), cap = ruta.join(' › ');
        const d = descomp(x.c, 1, new Set([x.c]), { mo: 0, mat: 0, maq: 0, hores: 0, noms: [] });
        importFull += am * pv;
        out.push({ codi: x.c, descripcio: (c.res || Tt.get(x.c) || x.c).slice(0, 600), text: (Tt.get(x.c) || '').slice(0, 4000), unitat: c.ut, amidament: r4(am), ambAmid: isFinite(m), preuVenda: r4(pv), capitol: cap,
          horesUnit: r4(d.hores), moUnit: r4(d.mo), matUnit: r4(d.mat), maqUnit: r4(d.maq), materials: d.noms });
      }
    }
    recorre(arrel, [], new Set([arrel]));
    return { titol: titol || (C.get(arrel) || {}).res || '', programa: prog, cert, partides: out, capitols: caps.filter((c) => out.some((p) => p.capitol === c)), importFull: Math.round(importFull * 100) / 100 };
  }
  return { llegeix, text };
})();
if (typeof module !== 'undefined') module.exports = ObradorBC3;

/* ---------- Integració amb «Importa» de Partides i Contradictòries ---------- */
if (typeof document !== 'undefined') {
  const _openBc = openImport;
  openImport = function (oid, mk) {
    _openBc(oid, mk);
    const f = $('#ix-f'); if (!f) return;
    f.accept += ',.bc3';
    const l = document.querySelector('label[for="ix-f"]'); if (l) l.textContent = 'Arxiu d\'Excel (.xlsx, .xls, .ods, .csv) o pressupost BC3 (FIEBDC)';
    const h = document.querySelector('#drawerHost h3'); if (h) h.textContent = h.textContent.replace(/d'un Excel/, "d'un Excel o BC3");
  };
  const _llegBc = ixLlegeix;
  ixLlegeix = async function (f) {
    IMP.bc3 = null;
    if (!/\.bc3$/i.test(f.name)) return _llegBc(f);
    $('#ix-cos').innerHTML = '<div class="muted">Llegint el pressupost…</div>';
    try { IMP.bc3 = ObradorBC3.llegeix(await f.arrayBuffer()); } catch (e) { $('#ix-cos').innerHTML = `<div style="color:var(--bad)">No s'ha pogut llegir el BC3: ${esc(e.message || e)}</div>`; return; }
    IMP.nom = f.name; IMP.m = {};
    const b = IMP.bc3;
    $('#ix-cos').innerHTML = `<div><b>${esc(b.titol || f.name)}</b><div class="small">${b.partides.length} partides · ${b.capitols.length} capítols${b.programa ? ' · fet amb ' + esc(b.programa) : ''}</div></div>
    <div class="fld"><label for="ix-coef">Multiplica el preu del BC3 per</label><input id="ix-coef" type="number" step="any" min="0" value="1" class="imp-in" style="width:130px"><div class="small">Deixa-hi 1 si el preu ja és el de venda. Si és d'execució material (PEM), posa-hi despeses generals, benefici i baixa: 1,19 × (1 − baixa).</div></div>
    <div class="fld"><label for="ix-cost">Cost previst</label><select id="ix-cost" class="imp-in"><option value="">No el toquis (l'entraré jo o ve de l'estudi)</option><option value="desc">Suma de la descomposició (mà d'obra + materials + maquinària)</option><option value="pct">Un percentatge del preu del BC3</option></select>
    <input id="ix-costpct" type="number" step="any" min="0" value="75" class="imp-in" style="width:90px;margin-top:4px" hidden aria-label="Percentatge del preu"> <div class="small">Les hores de mà d'obra de la descomposició es guarden sempre: serveixen per comparar-les amb les hores fitxades a RèCOP.</div></div>
    <div id="ix-prev"></div>`;
    ixPrev();
  };
  const _calcBc = ixCalc;
  ixCalc = function () {
    if (!IMP || !IMP.bc3) return _calcBc();
    const oid = $('#ix-obra').value, coef = +$('#ix-coef').value || 0, mc = ($('#ix-cost') || {}).value || '', pc = (+($('#ix-costpct') || {}).value || 0) / 100;
    const b = IMP.bc3, ex = S[IMP.mk].filter((p) => p.obraId === oid), usats = new Set(), conta = {};
    b.partides.forEach((p) => { conta[p.codi] = (conta[p.codi] || 0) + 1; });
    const r = { partides: b.partides, capitols: b.capitols, importFull: b.importFull, crear: [], upd: [] };
    b.partides.forEach((p, i) => {
      const iguals = ex.filter((x) => x.codi === p.codi && !usats.has(x.id));
      let old = iguals.find((x) => (x.capitol || '') === p.capitol);
      if (!old && conta[p.codi] === 1 && iguals.length === 1) old = iguals[0];
      if (old) usats.add(old.id);
      const rec = { codi: p.codi, descripcio: p.descripcio, unitat: normU(p.unitat, p.unitat), amidament: p.amidament, preuVenda: Math.round(p.preuVenda * coef * 10000) / 10000, ordre: i,
        horesUnit: p.horesUnit, moUnit: p.moUnit, matUnit: p.matUnit, maqUnit: p.maqUnit, origen: 'BC3' };
      if (p.text && p.text !== p.descripcio) rec.text = p.text;
      if (p.capitol) rec.capitol = p.capitol;
      if ((p.materials || []).length) rec.materials = p.materials;
      if (mc === 'desc') rec.costUnit = Math.round((p.moUnit + p.matUnit + p.maqUnit) * 10000) / 10000;
      else if (mc === 'pct') rec.costUnit = Math.round(p.preuVenda * pc * 10000) / 10000;
      if (IMP.mk === 'modificats' && !old) Object.assign(rec, { estat: 'Proposat', data: today(), num: rec.codi, import: r2(rec.amidament * rec.preuVenda), cost: r2(rec.amidament * (rec.costUnit || 0)) });
      (old ? r.upd : r.crear).push({ old, rec: old ? rec : { capitol: '', costUnit: 0, ...rec } });
    });
    r.venda = sum([...r.crear, ...r.upd], (x) => x.rec.amidament * x.rec.preuVenda);
    return r;
  };
  const _prevBc = ixPrev;
  ixPrev = function () {
    if (!IMP || !IMP.bc3) return _prevBc();
    const el = $('#ix-prev'); if (!el) return;
    const r = ixCalc(), oid = $('#ix-obra').value, bt = document.querySelector('[data-act="ixDesa"]'), coef = +$('#ix-coef').value || 0;
    const cp = $('#ix-costpct'); if (cp) cp.hidden = ($('#ix-cost') || {}).value !== 'pct';
    bt.disabled = !oid || !r.partides.length; bt.textContent = r.partides.length ? `Importa ${r.partides.length} partides` : 'Importa';
    if (!r.partides.length) { el.innerHTML = '<div style="color:var(--warn)">El BC3 no té partides amb amidament. Potser només és un banc de preus.</div>'; return; }
    const h = sum(r.partides, (p) => p.amidament * p.horesUnit), mo = sum(r.partides, (p) => p.amidament * p.moUnit), senseDesc = r.partides.filter((p) => !(p.moUnit + p.matUnit + p.maqUnit)).length;
    el.innerHTML = `<div><b>${r.crear.length}</b> a crear · <b>${r.upd.length}</b> a actualitzar (mateix codi i capítol) · <b>${r.capitols.length}</b> capítols</div>
    <div class="small">Pressupost del BC3 ${MF2.format(r.importFull)}${coef !== 1 ? ` · venda amb el coeficient ${MF2.format(r.venda)}` : ''} · mà d'obra prevista ${fmtN(h, 0)} h (${MF2.format(mo)})</div>
    ${oid ? '' : '<div style="color:var(--warn)">Tria l\'obra per poder importar.</div>'}
    ${senseDesc ? `<div class="small">${senseDesc} partides no porten descomposició: no tindran hores previstes.</div>` : ''}
    <div class="tw" style="margin-top:8px;max-height:340px;overflow:auto"><table><thead><tr><th>Codi</th><th>Descripció</th><th>Ut</th><th class="num">Amid.</th><th class="num">Preu</th><th class="num">h/ut</th></tr></thead><tbody>${r.partides.slice(0, 80).map((p, i, a) => `${!i || a[i - 1].capitol !== p.capitol ? `<tr class="cap"><td colspan="6">${esc(p.capitol || SENSE_CAP)}</td></tr>` : ''}<tr style="cursor:default"><td class="code">${esc(p.codi)}</td><td>${esc(p.descripcio.slice(0, 90))}</td><td>${esc(p.unitat)}</td><td class="num">${fmtAm(p.amidament)}</td><td class="num">${MF2.format(p.preuVenda * coef)}</td><td class="num">${p.horesUnit ? fmtN(p.horesUnit, 3) : '—'}</td></tr>`).join('')}</tbody></table></div>${r.partides.length > 80 ? '<div class="small">Es mostren les 80 primeres.</div>' : ''}`;
  };
  const _listBc = listHtml;
  listHtml = function (mk, fo) { const h = _listBc(mk, fo); return ['partides', 'modificats'].includes(mk) ? h.replace(/Importa des d'Excel<\/button>/g, 'Importa Excel o BC3</button>') : h; };
  document.addEventListener('change', (e) => { if (e.target.id === 'ix-cost') ixPrev(); });
  document.addEventListener('input', (e) => { if (e.target.id === 'ix-costpct') ixPrev(); });
  /* Partida: mostra el text llarg i la mà d'obra prevista del BC3 */
  const _openBc2 = openForm;
  openForm = function (mk, id, def) {
    _openBc2(mk, id, def);
    if (!['partides', 'modificats'].includes(mk) || !id) return;
    const p = S[mk].find((x) => x.id === id), b = $('#drawerHost .body'); if (!p || !b || !(p.text || p.horesUnit || p.moUnit)) return;
    b.insertAdjacentHTML('beforeend', `<div><b>Del pressupost BC3</b>${p.horesUnit || p.moUnit ? `<div class="small" style="margin:2px 0 6px">Per unitat: ${fmtN(p.horesUnit || 0, 3)} h de mà d'obra (${MF2.format(p.moUnit || 0)}) · materials ${MF2.format(p.matUnit || 0)} · maquinària ${MF2.format(p.maqUnit || 0)}. Total previst: ${fmtN((p.horesUnit || 0) * (+p.amidament || 0), 1)} h.</div>` : ''}${p.text ? `<div class="small" style="white-space:pre-wrap;max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:5px;padding:6px 8px">${esc(p.text)}</div>` : ''}</div>`);
  };
}
