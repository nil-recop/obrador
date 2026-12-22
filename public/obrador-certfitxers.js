/* Certificacions fetes amb TCQ, Presto, Arquímedes (CYPE) o altres programes.
   S'adjunten a una certificació de l'obra i n'omplen els amidaments a origen:
   - BC3 (FIEBDC-3): és el format comú de tots tres. Una certificació porta al registre ~V el tipus 3, el número i la data,
     i als registres ~M els amidaments a origen.
   - Excel: es busca la columna d'amidament a origen (o la del mes) i es pot canviar.
   - PDF: es llegeix el que es pot (amidament × preu = import) i cal revisar-ho.
   Decisió del Nil (22-12-2026): només s'admeten PDF, BC3 i Excel, no els formats propis dels programes.
   Els preus sempre són els de l'obra: del fitxer només se n'agafen els amidaments.
   Res no es desa fins que es desa la certificació: camps `docs` (fitxers), `deFitxer` (nom del que n'ha omplert els amidaments) i `mapaFitxer` (partides relacionades a mà). */
const ObradorCertLectura = (() => {
  const net = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
  const pla = (s) => net(String(s || '').normalize('NFKC')).replace(/[^a-z0-9]/g, '');
  const codi = (s) => net(s).replace(/\s/g, '').replace(/#+$/, '');
  const clau = (f) => codi(f.codi) + '|' + net(f.capitol);
  const mots = (s) => new Set(net(s).split(/[^a-z0-9·]+/).filter((x) => x.length > 3));
  const semblen = (a, b) => { const A = mots(a), B = mots(b); if (!A.size || !B.size) return true; let n = 0; A.forEach((x) => { if (B.has(x)) n++; }); return n / Math.min(A.size, B.size) >= 0.25; };
  const UTN = { u: 'ut', ud: 'ut', uds: 'ut', uts: 'ut', un: 'ut', m2: 'm²', m3: 'm³', ml: 'm', 'p.a': 'pa', tn: 't' };
  const ut = (s) => { const n = net(s).replace(/\.$/, ''); return UTN[n] || n; };

  /* Relaciona cada partida del fitxer amb una línia de la certificació. Torna, per índex de fitxer, { id, com } */
  function relaciona(fs, ls, mapa) {
    const out = fs.map(() => null), lliure = (l) => !out.some((o) => o && o.id === l.id), idx = fs.map((_, i) => i);
    const posa = (i, l, com) => { out[i] = { id: l.id, com }; };
    idx.forEach((i) => { const id = (mapa || {})[clau(fs[i])], l = id && ls.find((x) => x.id === id); if (l) posa(i, l, 'mà'); });
    // Mateix codi i mateix capítol
    idx.forEach((i) => { if (out[i]) return; const c = codi(fs[i].codi), cap = net(fs[i].capitol), l = ls.find((x) => codi(x.codi) === c && net(x.cap) === cap && lliure(x)); if (c && l) posa(i, l, 'codi'); });
    // Mateix codi: un a un, tants com n'hi ha (per ordre) o diversos del fitxer cap a una sola partida de l'obra
    [...new Set(idx.filter((i) => !out[i]).map((i) => codi(fs[i].codi)))].forEach((c) => {
      if (!c) return;
      const a = idx.filter((i) => !out[i] && codi(fs[i].codi) === c), tots = ls.filter((x) => codi(x.codi) === c), b = tots.filter(lliure);
      if (a.length === b.length) a.forEach((i, k) => posa(i, b[k], 'codi'));
      else if (tots.length === 1) a.forEach((i) => posa(i, tots[0], 'suma'));
    });
    // Mateixa descripció i unitat: si n'hi ha de repetides, la del capítol més semblant i, si empaten, per ordre
    const pre = (s) => pla(s).slice(0, 80), arrel = (s) => new Set(net(s).split(/[^a-z0-9]+/).filter((x) => x.length > 3).map((x) => x.slice(0, 5)));
    const capSim = (a, b) => { if (net(a) === net(b)) return 1; const A = arrel(a), B = arrel(b), n = [...A].filter((x) => B.has(x)).length; return A.size && B.size ? 0.95 * n / Math.max(A.size, B.size) : 0; };
    const par = [], lp = ls.map((l) => pre(l.desc));
    idx.forEach((i) => {
      if (out[i] || pre(fs[i].descripcio).length < 8) return;
      const fp = pre(fs[i].descripcio);
      ls.forEach((l, j) => { if (lp[j] === fp && lliure(l) && ut(l.ut) === ut(fs[i].unitat)) par.push({ i, j, l, sencera: pla(l.desc).slice(0, 500) === pla(fs[i].descripcio).slice(0, 500), cap: capSim(l.cap, fs[i].capitol) }); });
    });
    const quants = (k, v) => par.filter((x) => x[k] === v).length, unic = new Set(par.filter((x) => quants('i', x.i) === 1 && quants('j', x.j) === 1));
    par.sort((a, b) => b.sencera - a.sencera || b.cap - a.cap || a.i - b.i || a.j - b.j).forEach((x) => {
      if (!out[x.i] && lliure(x.l)) posa(x.i, x.l, (x.sencera || x.cap >= 0.5) && (x.cap >= 0.5 && x.sencera || unic.has(x)) ? 'igual' : 'descripcio');
    });
    return out;
  }
  /* Relació entre els preus de l'obra i els del fitxer: les certificacions solen anar a preus d'execució material */
  function coeficient(parells) {
    const r = parells.filter(([o, f]) => o > 0 && f > 0).map(([o, f]) => o / f).sort((a, b) => a - b); if (!r.length) return 0;
    const m = r[Math.floor(r.length / 2)], ok = r.filter((x) => Math.abs(x / m - 1) < 0.005).length;
    return ok / r.length >= 0.6 ? m : 0;
  }
  const preuOk = (o, f, k) => !(o > 0 && f > 0) || Math.abs(o - f * (k || 1)) <= Math.max(0.011, o * 0.005);

  /* ---------- BC3 ---------- */
  function deBc3(r) {
    const amb = r.partides.some((p) => p.ambAmid), c = r.cert || {};
    return { tipus: 'BC3', programa: r.programa || '', num: c.num || 0, data: c.data || '', esCert: c.tipus === '3' || c.num > 0, pressupost: c.tipus === '1' || c.tipus === '2', origen: true,
      // Sense registre d'amidaments, un factor 1 és el valor per defecte del format i no vol dir que s'hagi certificat
      partides: r.partides.map((p) => { const dubte = amb && !p.ambAmid && p.amidament === 1; return { codi: p.codi, descripcio: p.descripcio, unitat: p.unitat, capitol: p.capitol, q: dubte ? 0 : p.amidament, pv: p.preuVenda, dubte }; }) };
  }

  /* ---------- Excel ---------- */
  const AM = /amid|medic|quantitat|cantidad|\bcant\b|\bquant/, NO = /import|preu|precio|€|%|cost|\bcert/, ORI = /origen|acumulat|acumulad/, MES = /\bmes\b|mensual|actual|parcial|periode|periodo/, ALT = /previst|projecte|proyecto|pressupost|presupuesto|contract|contrato|anterior|pendent|pendiente|total/;
  function columnesXls(rows, L) {
    const { m, ini } = L.columnes(rows), n = Math.max(0, ...rows.map((r) => r.length)), tx = (v) => (typeof v === 'number' || v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
    const omple = (r) => { let u = ''; return Array.from({ length: n }, (_, j) => { u = tx((r || [])[j]) || u; return u; }); };
    let i2 = ini; const sota = rows[ini] || [];
    const sub = sota.filter((v) => tx(v)).length > 1 && !sota.some((v) => tx(v) && isFinite(L.nombre(v)) || typeof v === 'number') && sota.some((v) => ORI.test(net(v)) || MES.test(net(v)));
    if (sub) i2++;
    const cap = ini ? rows[ini - 1] : [], capF = sub ? omple(cap) : Array.from({ length: n }, (_, j) => tx(cap[j])), dalt = ini > 1 && rows[ini - 2].filter((v) => tx(v)).length > 1 ? omple(rows[ini - 2]) : [];
    const etq = Array.from({ length: n }, (_, j) => [dalt[j], capF[j], sub ? tx(sota[j]) : ''].filter(Boolean).join(' · '));
    const numer = etq.map((_, j) => rows.slice(i2).filter((r) => typeof r[j] === 'number' || (tx(r[j]) && isFinite(L.nombre(r[j])))).length > 0);
    const punts = (j) => { const e = net(etq[j]); if (!numer[j] || !AM.test(e) || NO.test(e.replace(/certifica\w*/g, ''))) return -1; return ORI.test(e) ? 4 : /anterior/.test(e) ? 0 : MES.test(e) ? 3 : ALT.test(e) ? 1 : 2; };
    let am = -1, mil = -1; etq.forEach((_, j) => { const p = punts(j); if (p > mil) { mil = p; am = j; } });
    if (am < 0 && m.am != null) am = m.am;
    return { m, ini: i2, etq, numer, am, origen: am < 0 || !(MES.test(net(etq[am])) && !ORI.test(net(etq[am]))) };
  }
  function deXls(full, L, am) {
    const c = full.c || (full.c = columnesXls(full.rows, L)), col = am == null ? c.am : am, m = { ...c.m, am: col < 0 ? null : col, imp: null, cost: null };
    Object.keys(m).forEach((k) => { if (m[k] == null || (k !== 'am' && m[k] === col)) delete m[k]; });
    const e = net(c.etq[col] || '');
    return { tipus: 'Excel', programa: '', num: 0, data: '', esCert: true, origen: !(MES.test(e) && !ORI.test(e)), col,
      partides: m.am == null ? [] : L.partides(full.rows, m, c.ini).partides.map((p) => ({ codi: p.codi, descripcio: p.descripcio, unitat: p.unitat, capitol: p.capitol, q: p.amidament, pv: p.preuVenda })) };
  }

  /* ---------- PDF ---------- */
  const UTS = /^(m|ml|m2|m²|m3|m³|ut|u|ud|uds|un|h|kg|t|tn|pa|p\.a\.?|l|mes|dia|km|jor|conj|cj|cjt|ha|%)\.?$/i;
  const NUMR = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$|^-?\d+\.\d+$/;
  const CODI = /^(?=[\w.\-]*\d)[A-Z0-9][\w.\-]{0,19}$/i;
  /* Relació valorada amb el codi entre parèntesis: «1  m2  (CODI) Descripció  projecte  mes  a origen  preu  import».
     El número de davant és l'ordre dins del capítol, no el codi. Hi surten totes les partides, també les que van a zero. */
  const PARTP = /^(\d{1,4})\s+(\S+)\s+\(([^()\s]{2,24})\)\s*(.*)$/, FINUM = /\s(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2,3})$/;
  function dePdfParentesi(ls, L) {
    const out = [], caps = [], xs = ls.flatMap((l) => l.cel.filter((c) => /^\([^()\s]{2,24}\)\s/.test(c.s)).map((c) => c.x)).sort((a, b) => a - b), xd = xs[xs.length >> 1]; let cur = null;
    ls.forEach((l) => {
      const t = net(l.text), mc = /^(capitol|capitulo|subcapitol|subcapitulo|titol|titulo)(?:\s+(\d))?\s/.exec(t);
      if (mc && l.cel.length > 1) {
        const niv = /^cap/.test(mc[1]) ? 1 : /^sub/.test(mc[1]) ? 2 : +mc[2] || 2;
        caps.length = Math.min(caps.length, niv); caps[niv] = l.cel.slice(l.cel.length > 2 ? 2 : 1).map((c) => c.s).join(' '); cur = null; return;
      }
      const ns = [], c = l.cel.map((x) => x.s); while (c.length && NUMR.test(c[c.length - 1])) ns.unshift(L.nombre(c.pop()));
      let tx = c.join(' '); const m = PARTP.exec(tx);
      if (m && UTS.test(m[2]) && ns.length >= 2) {
        let d = m[4], f; if ((f = FINUM.exec(d))) { ns.unshift(L.nombre(f[1])); d = d.slice(0, f.index); }
        const n = ns.length, quadra = (a, b, x) => Math.abs(a * b - x) <= Math.max(0.006, Math.abs(x) * 0.0015), imp = ns[n - 1];
        let q = null, pv = 0;
        // Amb import: l'amidament i el preu que el donen, començant pels de més a la dreta. Sense import: amidament zero.
        if (imp) { for (let j = n - 2; j > 0 && q == null; j--) for (let i = j - 1; i >= 0 && q == null; i--) if (ns[i] && ns[j] && quadra(ns[i], ns[j], imp)) { q = ns[i]; pv = ns[j]; } }
        else { q = 0; pv = ns.slice(0, -1).filter((x) => x).pop() || 0; if (n > 3 && ns[n - 3] && pv === ns[n - 2] && ns[n - 3] * pv < 0.005) q = ns[n - 3]; }
        cur = { codi: m[3], descripcio: d.trim(), unitat: m[2].replace(/\.$/, ''), capitol: caps.filter(Boolean).join('. '), q: q == null ? 0 : q, pv, dubte: q == null };
        out.push(cur); return;
      }
      // Continuació de la descripció: només el text alineat amb la seva columna
      if (/^total\b/.test(t)) cur = null;
      else if (cur && Math.abs(l.cel[0].x - xd) < 4 && cur.descripcio.length < 1200) cur.descripcio += ' ' + l.cel.map((x) => x.s).join(' ');
    });
    return out;
  }
  /* Execució material a origen que diu el mateix PDF, per comprovar que s'ha llegit tot */
  const totalPdf = (ls, L) => { for (const l of ls) { const t = net(l.text), m = /execucio material.*origen/.test(t) && /(-?\d[\d.]*,\d{2})\s*(?:€|eur\w*)?$/.exec(t); if (m) return L.nombre(m[1]); } return null; };
  function dePdf(ls, L) {
    if (ls.filter((l) => PARTP.test(l.text.replace(/\s+/g, ' '))).length) {
      const partides = dePdfParentesi(ls, L);
      if (partides.length) {
        const T = ls.map((l) => net(l.text)).join('\n'), n = /certificacio\s*n[º°o.]*\s*:?\s*(\d{1,3})\b(?![/.,]\d)/.exec(T), f = /data certificacio\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(T);
        return { tipus: 'PDF', programa: /\btcq/.test(T) ? 'TCQ' : '', num: n ? +n[1] : 0, data: f ? `${f[3].length === 2 ? '20' + f[3] : f[3]}-${f[2].padStart(2, '0')}-${f[1].padStart(2, '0')}` : '', esCert: true, origen: true, total: totalPdf(ls, L), partides };
      }
    }
    const cels = (l) => l.cel.flatMap((c) => { const s = c.s.replace(/\s*(€|eur(os)?)\s*$/i, '').trim(), t = s.split(' '); return t.length > 1 && t.every((x) => NUMR.test(x)) ? t : [s]; }).filter(Boolean);
    const tot = ls.map((l) => net(l.text)), cap0 = tot.find((t) => /preu|precio/.test(t) && /amidament|medicio|quantitat|cantidad/.test(t)) || '';
    const preuPrimer = cap0 && cap0.search(/preu|precio/) < cap0.search(/amidament|medicio|quantitat|cantidad/), out = []; let cap = '', cur = null;
    const triple = (c) => {
      const ns = c.filter((x) => NUMR.test(x)).map(L.nombre); let r = null;
      for (let k = ns.length - 1; k >= 2; k--) for (let j = k - 1; j >= 1; j--) for (let i = j - 1; i >= 0; i--) { const [a, b, t] = [ns[i], ns[j], ns[k]]; if (a && b && t && Math.abs(a * b - t) <= Math.max(0.006, Math.abs(t) * 0.0015) && (!r || Math.abs(t) > Math.abs(r.t))) r = { a, b, t }; }
      return r;
    };
    const tanca = (r) => { out.push({ codi: cur.codi, descripcio: cur.desc.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600) || cur.codi, unitat: cur.ut, capitol: cap, q: preuPrimer ? r.b : r.a, pv: preuPrimer ? r.a : r.b, alt: 1 }); cur = null; };
    ls.forEach((l, n) => {
      const c = cels(l), t = tot[n]; if (!c.length) return;
      const mc = /^(?:titol|capitol|capitulo|subcapitol|subcapitulo)\s*:?\s*(.*)$/.exec(t);
      if (mc) { cur = null; cap = l.text.replace(/^\s*\S+\s*:?\s*/, '').replace(/[\d.,\s€]+$/, '').trim().slice(0, 140); return; }
      const nums = []; while (c.length && NUMR.test(c[c.length - 1])) nums.unshift(c.pop());
      const w = c.join(' ').split(' '), k = w.length > 2 && /^\d{1,3}$/.test(w[0]) && CODI.test(w[1]) && UTS.test(w[2]) ? 1 : 0;
      if (w.length > k + 2 && CODI.test(w[k]) && UTS.test(w[k + 1])) {
        cur = { codi: w[k], ut: w[k + 1].replace(/\.$/, ''), desc: [w.slice(k + 2).join(' ')] };
        const r = triple(nums); if (r) tanca(r); return;
      }
      if (!cur) return;
      const r = (/total/.test(t) || !c.length) && triple(nums);
      if (r) tanca(r); else if (nums.length < 2 && c.length) cur.desc.push(c.join(' '));
    });
    const T = tot.join('\n'), mn = /certificacio\w*\s*(?:num\w*\.?|n[º°o]\.?|:)?\s*:?\s*(\d{1,3})\b(?![/.,]\d)/.exec(T);
    return { tipus: 'PDF', programa: /\btcq/.test(T) ? 'TCQ' : /\bpresto\b/.test(T) ? 'Presto' : /arquimedes|\bcype/.test(T) ? 'Arquímedes' : '', num: mn ? +mn[1] : 0, data: '', esCert: true, origen: true, partides: out };
  }
  return { net, clau, relaciona, coeficient, preuOk, semblen, ut, deBc3, columnesXls, deXls, dePdf };
})();
if (typeof module !== 'undefined') module.exports = ObradorCertLectura;

if (typeof document !== 'undefined') {
  const s = document.createElement('style');
  s.textContent = `.drawer.cf{width:min(980px,100%)}.cf-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:10px}.cf-k>div{border:1px solid var(--line);border-radius:6px;padding:8px 10px}.cf-k span{display:block;font-size:12.5px;color:var(--muted)}.cf-k b{font-size:17px;font-variant-numeric:tabular-nums}
.cf-o{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px}.cf-t{max-height:46vh;overflow:auto}.cf-t thead th{position:sticky;top:0;z-index:1}.cf-t td{cursor:default}.cf-t td .small{margin-top:2px}.cf-f{display:flex;flex-direction:column;gap:8px}.cf-f>div{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:10px;align-items:center;border-bottom:1px solid var(--line);padding-bottom:8px}.cf-f select{width:100%;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:5px;padding:7px 9px;font:inherit}
@media(max-width:600px){.cf-f>div{grid-template-columns:minmax(0,1fr) auto}.cf-f select{grid-column:1/-1}}`;
  document.head.append(s);
}
/* ---------- Fitxers adjunts ---------- */
const CF_EXT = ['pdf', 'bc3', 'xlsx', 'xls', 'xlsm', 'ods', 'csv'];
const CF_TIPUS = { pdf: 'application/pdf', csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12', ods: 'application/vnd.oasis.opendocument.spreadsheet' };
const CF_ACCEPT = CF_EXT.map((x) => '.' + x).join(',');
const CF_CARP = '03 Certificacions';
const cfTalla = (s, n) => { const t = String(s || ''); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; };
let CF = null; // lectura oberta: { oid, file, nom, fid, on, x, fulls, full, rel, origen, resta, err }

const certBotoFitxer = (cl) => (CANWRITE && ASSETS ? `<label class="btn ${cl || ''}" for="cf-file">Adjunta certificació</label><input type="file" id="cf-file" accept="${CF_ACCEPT}" hidden>` : '');
const certDocs = (c) => (c.docs || []).map((id) => S.fitxers.find((f) => f.id === id && !f.paperera)).filter(Boolean);
const certFitxerCell = (c) => { const d = certDocs(c); return d.length ? `<button class="btn sm" data-act="veuDoc" data-id="${esc(d[d.length - 1].id)}">Veure${d.length > 1 ? ` (${d.length})` : ''}</button>` : '<span class="muted">—</span>'; };
function certFitxersHtml(d) {
  const ds = certDocs(d), edita = CANWRITE && d.estat === 'Esborrany', llig = (n) => edita && CF_EXT.includes(fext(n));
  if (!ds.length && !CD.pend.length && !(CANWRITE && ASSETS)) return '';
  const fila = (nom, sub, bts) => `<li style="cursor:default">${typeof ficon === 'function' ? ficon(nom) : ''}<div class="tx"><div>${esc(nom)}</div><small>${esc(sub)}</small></div><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${bts}</span></li>`;
  return `<section class="panel" style="margin-bottom:14px"><h2>Fitxers de la certificació<span class="sp"></span>${certBotoFitxer('sm')}</h2>${ds.length || CD.pend.length ? `<ul class="alist">
    ${ds.map((f) => fila(f.nom, fmtD(String((curVer(f) || {}).data || '').slice(0, 10)), `<button class="btn sm" data-act="veuDoc" data-id="${esc(f.id)}">Veure</button>${llig(f.nom) ? `<button class="btn sm" data-act="cfLlig" data-id="${esc(f.id)}">Llegeix els amidaments</button>` : ''}${CANWRITE ? `<button class="btn sm" data-act="cfTreu" data-id="${esc(f.id)}" aria-label="Treu ${esc(f.nom)}">×</button>` : ''}`)).join('')}
    ${CD.pend.map((f, i) => fila(f.name, 'Es pujarà en desar la certificació', `<button class="btn sm" data-act="cfTreuP" data-i="${i}" aria-label="Treu ${esc(f.name)}">×</button>`)).join('')}</ul>` : '<div class="pb muted">Encara no hi ha cap fitxer.</div>'}</section>`;
}
/* Puja els fitxers pendents i els enllaça a la certificació que s'està desant */
async function certPujaFitxers(net) {
  for (const f of CD.pend.slice()) {
    toast(`Pujant ${f.name}…`);
    try {
      const r = await ASSETS.upload(f, { type: CF_TIPUS[fext(f.name)] || 'application/octet-stream' }), id = newId('f');
      await save('fitxers', id, { nom: f.name, owner: CD.obra, carpeta: CF_CARP, etiquetes: `Certificació ${net.num}`, versions: [{ asset: r.id, nom: f.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] });
      net.docs = [...(net.docs || []), id]; CD.d.docs = net.docs; CD.pend = CD.pend.filter((x) => x !== f);
    } catch (e) { toast(`No s'ha pogut pujar ${f.name}. La certificació no s'ha desat.`); return false; }
  }
  return true;
}

/* ---------- Lectura ---------- */
async function cfObre(file, fid) {
  const oid = CD.d ? CD.obra : qObra(), e = fext(file.name);
  if (!CF_EXT.includes(e)) { toast(`«${file.name}»: només s'hi poden adjuntar fitxers PDF, BC3 o Excel.`); return; }
  if (file.size > 20 * 1048576) { toast(`«${file.name}» supera el límit de 20 MB.`); return; }
  const cf = CF = { oid, file, nom: file.name, fid: fid || '', dins: !!CD.d, on: '', x: null, fulls: null, full: 0, rel: [], origen: true, resta: 'ant', err: '' };
  drawer('Certificació d\'un altre programa', `<div class="small">${esc(file.name)}</div><div id="cf-cos">Llegint…</div>`, `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button>${fid ? '' : '<button class="btn" data-act="cfNomes" disabled>Només adjunta</button>'}<button class="btn pri" data-act="cfFes" disabled>Omple la certificació</button>`);
  $('#drawerHost .drawer').classList.add('cf');
  const L = ObradorLectura, C = ObradorCertLectura;
  try {
    if (e === 'bc3') cf.x = C.deBc3(ObradorBC3.llegeix(await file.arrayBuffer()));
    else if (e === 'pdf') {
      const doc = await L.obrePdf(file), ls = [], n = Math.min(doc.numPages, 300);
      for (let i = 1; i <= n; i++) {
        if (i % 5 === 1 && CF === cf && $('#cf-cos')) $('#cf-cos').textContent = `Llegint la pàgina ${i} de ${doc.numPages}…`;
        const p = await doc.getPage(i), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
        ls.push(...L.agrupa(tc.items.filter((t) => t.str).map((t) => { const [x, y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]); return { s: t.str, x, y, w: t.width, h: Math.hypot(t.transform[2], t.transform[3]) || 8 }; })));
        p.cleanup();
      }
      doc.destroy(); cf.x = C.dePdf(ls, L);
    } else {
      cf.fulls = await L.llibre(file); if (!cf.fulls.length) throw new Error('el full és buit');
      const n = cf.fulls.map((f) => C.deXls(f, L).partides.length); cf.full = n.indexOf(Math.max(...n)); cf.x = C.deXls(cf.fulls[cf.full], L);
    }
  } catch (er) { cf.err = `No s'ha pogut llegir: ${er.message || 'format desconegut'}.`; }
  if (CF !== cf || !$('#cf-cos')) return;
  if (cf.x) { cf.origen = cf.x.origen; if (!cf.x.partides.length && !cf.fulls) { cf.x = null; cf.err = 'No s\'hi ha trobat cap partida amb amidament.'; } }
  cfTria(); cfRelaciona(); cfPinta();
}
/* On va: la certificació oberta; si no, la del mateix número o l'esborrany de l'últim mes; si no, una de nova */
function cfTria() {
  if (CF.dins) return;
  const cs = certsDe(CF.oid), n = CF.x && CF.x.num, m = n ? cs.find((c) => +c.num === n) : cs.filter((c) => c.estat === 'Esborrany').pop();
  CF.on = m ? m.id : '';
}
/* Còpia de la certificació de destí, amb les línies al dia, sense tocar la pantalla */
function cfDesti() {
  if (CF.dins) { const d = JSON.parse(JSON.stringify(CD.d)); if (!d.linies) certOmple(CF.oid, d, CD.id, true); return { id: CD.id, d, pend: CD.pend }; }
  if (CF.on) certObre(CF.on); else certNova(CF.oid);
  const r = { id: CD.id, d: CD.d, pend: [] }; certTanca();
  if (!r.id && CF.x) {
    if (CF.x.num) r.d.num = CF.x.num;
    if (CF.x.data) { r.d.mes = CF.x.data.slice(0, 7); r.d.des = r.d.mes + '-01'; r.d.fins = fiMes(r.d.mes); r.d.data = CF.x.data; }
    if (CF.x.num || CF.x.data) certOmple(CF.oid, r.d, '', true);
  }
  if (!r.d.linies) certOmple(CF.oid, r.d, r.id, true);
  return r;
}
function cfRelaciona() {
  if (!CF.x) return;
  const mapa = Object.assign({}, ...certsDe(CF.oid).map((c) => c.mapaFitxer || {}), CD.d && CD.d.mapaFitxer);
  CF.rel = ObradorCertLectura.relaciona(CF.x.partides, cfDesti().d.linies, mapa);
}
/* Amidament a origen que quedaria a cada línia, amb els avisos */
function cfCalcula() {
  const t = cfDesti(), C = ObradorCertLectura, x0 = CF.x, fs = x0.partides, per = new Map();
  fs.forEach((f, i) => { const r = CF.rel[i]; if (r) { if (!per.has(r.id)) per.set(r.id, []); per.get(r.id).push({ f, com: r.com }); } });
  const k = C.coeficient(t.d.linies.flatMap((l) => (per.get(l.id) || []).map(({ f }) => [l.pv, f.pv])));
  let faltaP = 0;
  const files = t.d.linies.map((l) => {
    const g = per.get(l.id), ant = nv(l.ant) || 0, ara = nv(l.or) || 0, av = [];
    if (!g) { faltaP++; const q = CF.resta === 'prod' ? ara : ant; return { l, ant, ara, q, hi: false, av }; }
    const s = g.reduce((a, { f }) => a + f.q, 0), q = Math.round((CF.origen ? s : ant + s) * 1000) / 1000;
    if (q < ant - 0.0005) av.push('Menys que el mes anterior');
    if (l.am && q > l.am * 1.0005) av.push(`${fmtN(q / l.am * 100, 0)}% de l'amidament vigent`);
    if (g.some(({ f }) => !C.preuOk(l.pv, f.pv, k))) av.push(`Preu diferent: ${fmtM(g[0].f.pv)} al fitxer`);
    if (g.some(({ f }) => f.unitat && l.ut && C.ut(f.unitat) !== C.ut(l.ut))) av.push(`Unitat diferent: ${g[0].f.unitat}`);
    if (g.some(({ com }) => com === 'suma')) av.push(`Suma de ${g.length} partides del fitxer`);
    if (g.some(({ com }) => com === 'descripcio')) av.push('Relacionada per la descripció');
    else if (g.some(({ f, com }) => com !== 'mà' && !C.semblen(f.descripcio, l.desc))) av.push('Mateix codi, descripció diferent');
    if (g.some(({ f }) => f.dubte)) av.push(x0.tipus === 'PDF' ? 'No s\'ha pogut llegir l\'amidament' : 'El fitxer no en porta l\'amidament');
    return { l, ant, ara, q, hi: true, av };
  });
  const sense = fs.map((f, i) => ({ f, i })).filter(({ f, i }) => !CF.rel[i] && f.q);
  const imp = (g) => r2(files.reduce((s, x) => s + impL(g(x), x.l), 0));
  return { t, k, files, sense, faltaP, fitxer: r2(fs.reduce((s, f) => s + (x0.total != null ? r2(f.q * f.pv) : f.q * f.pv), 0)), origen: imp((x) => x.q), ara: imp((x) => x.ara), ant: origenAnt(CF.oid, t.d.num, t.id) };
}
function cfPinta() {
  const c = $('#cf-cos'); if (!c || !CF) return;
  const bN = document.querySelector('[data-act="cfNomes"]'), bF = document.querySelector('[data-act="cfFes"]'), x = CF.x;
  const op = (v, l, s) => `<option value="${esc(v)}" ${s ? 'selected' : ''}>${esc(l)}</option>`, camp = (id, l, h) => `<div class="fld"><label for="${id}">${l}</label>${h}</div>`;
  const cs = certsDe(CF.oid), T = x && x.partides.length ? cfCalcula() : null, dt = T ? T.t.d : cfDesti().d, bloq = dt.estat !== 'Esborrany';
  const sel = CF.dins ? '' : camp('cf-on', 'Certificació', `<select id="cf-on">${op('', `Nova: certificació ${CF.on ? Math.max(0, ...cs.map((q) => +q.num || 0)) + 1 : dt.num}`, !CF.on)}${cs.slice().reverse().map((q) => op(q.id, `Certificació ${q.num} · ${q.estat}`, q.id === CF.on)).join('')}</select>`);
  const nomes = !x || bloq; bF.style.display = nomes ? 'none' : ''; bF.disabled = true; if (bN) { bN.disabled = false; bN.classList.toggle('pri', nomes); }
  if (!x) { c.innerHTML = `<div class="banner"><p>${esc(CF.err)}</p></div>${sel ? `<div class="cf-o">${sel}</div>` : ''}`; return; }
  const full = CF.fulls && CF.fulls[CF.full], cols = full ? full.c : null;
  const ops = `<div class="cf-o">${sel}
    ${CF.fulls && CF.fulls.length > 1 ? camp('cf-full', 'Full', `<select id="cf-full">${CF.fulls.map((f, i) => op(i, f.nom, i === CF.full)).join('')}</select>`) : ''}
    ${cols ? camp('cf-col', 'Columna dels amidaments', `<select id="cf-col">${x.col < 0 ? op(-1, 'Tria la columna', true) : ''}${cols.etq.map((l, i) => (cols.numer[i] ? op(i, l || `Columna ${i + 1}`, i === x.col) : '')).join('')}</select>`) : ''}
    ${camp('cf-ori', 'Els amidaments del fitxer són', `<select id="cf-ori">${op('1', 'A origen', CF.origen)}${op('0', 'Només del mes', !CF.origen)}</select>`)}
    ${T && T.faltaP ? camp('cf-resta', `Partides que no són al fitxer (${T.faltaP})`, `<select id="cf-resta">${op('ant', 'Com a la certificació anterior', CF.resta === 'ant')}${op('prod', 'Com les té ara l\'Obrador', CF.resta === 'prod')}</select>`) : ''}</div>`;
  if (!T) { c.innerHTML = ops + '<div class="banner"><p>No s\'hi ha trobat cap partida amb amidament.</p></div>'; return; }
  if (!T.files.length) { c.innerHTML = '<div class="banner"><p>Aquesta obra encara no té partides. Importa\'n primer el pressupost a la pestanya Partides.</p></div>'; return; }
  const amb = T.files.filter((f) => f.hi), av = amb.filter((f) => f.av.length), avis = [];
  if (bloq) avis.push(`La certificació ${esc(dt.num)} és «${esc(dt.estat)}» i té els amidaments fixats: el fitxer només s'hi pot adjuntar.`);
  if (x.pressupost || (x.tipus === 'BC3' && !x.esCert)) avis.push('El BC3 no diu que sigui una certificació. Comprova que no sigui el pressupost: els amidaments han de ser els certificats.');
  if (x.total != null && Math.abs(x.total - T.fitxer) > 0.05) avis.push(`El PDF diu ${fmtM(x.total)} d'execució material a origen i se n'han llegit ${fmtM(T.fitxer)}: revisa els amidaments.`);
  else if (x.tipus === 'PDF' && x.total == null) avis.push('És un PDF: revisa els amidaments. Amb el BC3 la lectura és exacta.');
  if (T.k && Math.abs(T.k - 1) > 0.005) avis.push(`Els preus de l'obra són els del fitxer × ${fmtN(T.k, 4)}. L'Obrador hi aplica els de l'obra.`);
  if (T.sense.length) avis.push(`${T.sense.length === 1 ? 'Hi ha 1 partida certificada del fitxer' : `Hi ha ${T.sense.length} partides certificades del fitxer`} sense relacionar: ${fmtM(sum(T.sense, ({ f }) => f.q * f.pv))} no hi entraran.`);
  const opl = T.t.d.linies.map((l) => op(l.id, `${l.codi} ${cfTalla(l.desc, 60)}`)).join('');
  const fila = (f) => `<tr><td><span class="code">${esc(f.l.codi)}</span> ${esc(cfTalla(f.l.desc, 90))}${f.av.length ? `<div class="small" style="color:var(--warn)">${f.av.map(esc).join(' · ')}</div>` : ''}</td><td>${esc(f.l.ut)}</td><td class="num">${N3(f.ant)}</td><td class="num">${N3(f.ara)}</td><td class="num"><b>${N3(f.q)}</b></td><td class="num">${fmtM(impL(f.q, f.l))}</td></tr>`;
  const ord = [...av, ...amb.filter((f) => !f.av.length)];
  c.innerHTML = `<div style="display:flex;flex-direction:column;gap:14px"><div><b>${esc([x.num ? `Certificació ${x.num}` : 'Certificació', x.data ? fmtD(x.data) : '', x.programa || x.tipus].filter(Boolean).join(' · '))}</b></div>
   ${ops}${avis.length ? `<div class="banner"><p>${avis.join('<br>')}</p></div>` : ''}
   <div class="cf-k"><div><span>Import del fitxer</span><b>${fmtM(T.fitxer)}</b></div><div><span>A origen amb els preus de l'obra</span><b>${fmtM(T.origen)}</b></div><div><span>Ara a l'Obrador</span><b>${fmtM(T.ara)}</b></div><div><span>Certificació mensual</span><b>${fmtM(r2(T.origen - T.ant))}</b></div></div>
   ${T.sense.length ? `<div><h4 style="margin:0 0 8px">Partides del fitxer sense relacionar</h4><div class="cf-f">${T.sense.map(({ f, i }) => `<div><span><span class="code">${esc(f.codi)}</span> ${esc(cfTalla(f.descripcio, 90))}</span><span class="num">${N3(f.q)} ${esc(f.unitat)}</span><select data-cfr="${i}" aria-label="Partida de l'obra per a ${esc(f.codi)}">${op('', 'No la posis', true)}${opl}</select></div>`).join('')}</div></div>` : ''}
   <div><h4 style="margin:0 0 8px">${amb.length} partides relacionades${av.length ? `, ${av.length} per revisar` : ''}</h4><div class="tw cf-t"><table><thead><tr><th>Partida</th><th>Ut</th><th class="num">Mes anterior</th><th class="num">Ara a l'Obrador</th><th class="num">Nou a origen</th><th class="num">Import a origen</th></tr></thead><tbody>${ord.map(fila).join('')}</tbody></table></div></div></div>`;
  bF.disabled = !amb.length;
}
/* Obre la certificació de destí i hi posa el fitxer i, si toca, els amidaments. Queda pendent de desar. */
function cfAplica(omple) {
  const cf = CF, T = omple ? cfCalcula() : null, t = T ? T.t : cfDesti(), d = t.d;
  if (T) {
    T.files.forEach((f) => { f.l.or = f.q; f.l.man = 1; });
    const mapa = { ...(d.mapaFitxer || {}) }; cf.x.partides.forEach((f, i) => { const r = cf.rel[i]; if (r && r.com === 'mà') mapa[ObradorCertLectura.clau(f)] = r.id; });
    if (Object.keys(mapa).length) d.mapaFitxer = mapa;
    d.deFitxer = cf.nom;
  } else if (cf.dins) { d.linies = CD.d.linies; if (!d.linies) delete d.linies; }
  Object.assign(CD, { obra: cf.oid, id: t.id, d, brut: true, pend: cf.fid ? t.pend : [...t.pend, cf.file] });
  CF = null; closeDrawer(); V.obraTab = 'certificacions'; paint();
  toast(T ? 'Amidaments posats. Revisa\'ls i desa la certificació.' : 'Fitxer adjuntat. Desa la certificació per pujar-lo.');
}
if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'cf-file') { const f = t.files[0]; t.value = ''; if (f) cfObre(f); return; }
    if (!CF || !$('#cf-cos')) return;
    if (t.id === 'cf-on') { CF.on = t.value; cfRelaciona(); }
    else if (t.id === 'cf-full' || t.id === 'cf-col') { if (t.id === 'cf-full') CF.full = +t.value; CF.x = ObradorCertLectura.deXls(CF.fulls[CF.full], ObradorLectura, t.id === 'cf-col' ? +t.value : null); CF.origen = CF.x.origen; cfRelaciona(); }
    else if (t.id === 'cf-ori') CF.origen = t.value === '1';
    else if (t.id === 'cf-resta') CF.resta = t.value;
    else if (t.dataset.cfr != null) CF.rel[+t.dataset.cfr] = t.value ? { id: t.value, com: 'mà' } : null;
    else return;
    cfPinta();
  });
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
    if (t === 'cfFes' && CF) cfAplica(true); else if (t === 'cfNomes' && CF) cfAplica(false);
    else if (t === 'cfTreu' && CD.d) { CD.d.docs = (CD.d.docs || []).filter((x) => x !== a.dataset.id); CD.brut = true; paint(); }
    else if (t === 'cfTreuP' && CD.d) { CD.pend = CD.pend.filter((_, i) => i !== +a.dataset.i); paint(); }
    else if (t === 'cfLlig' && CD.d) {
      const f = S.fitxers.find((x) => x.id === a.dataset.id), v = f && curVer(f); if (!v || !v.asset) { toast('Aquest document no té cap fitxer.'); return; }
      toast('Baixant el fitxer…'); let b; try { b = await baixaDoc(v.asset); } catch (x) { toast('No s\'ha pogut baixar el fitxer.'); return; }
      cfObre(new File([b], f.nom, { type: v.tipus || b.type }), f.id);
    }
  });
}
