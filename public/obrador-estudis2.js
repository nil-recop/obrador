/* Estudis (2): codi d'estudi, documents de l'estudi de costos amb lectura de partides (BC3, Excel i PDF),
   un sol estudi per licitació o pressupost, i fitxa lateral de cost indirecte detallat. */

/* ---------- Codi d'estudi a cada licitació o pressupost ---------- */
const estCodiNou = () => {
  const a = String(new Date().getFullYear()).slice(2), re = new RegExp(`^E${a}-(\\d+)$`);
  const n = Math.max(0, ...S.oportunitats.map((o) => { const m = re.exec(String(o.codiEstudi || '').trim()); return m ? +m[1] : 0; }));
  return `E${a}-${String(n + 1).padStart(3, '0')}`;
};
const estCodiDe = (l) => (l && l.codiEstudi ? String(l.codiEstudi) : '');
(() => {
  const c = M.oportunitats.camps, i = c.findIndex((f) => f.k === 'nom');
  c.splice(i, 0, { k: 'codiEstudi', l: "Codi d'estudi", tp: 'text', req: 1 });
  M.oportunitats.cols.unshift({ l: 'Codi', f: (o) => (o.codiEstudi ? `<span class="code">${esc(o.codiEstudi)}</span>` : '<span class="muted">—</span>') });
  M.estudis.cols.unshift({ l: 'Codi', f: (o) => { const l = S.oportunitats.find((x) => x.id === o.oportunitatId); return l && l.codiEstudi ? `<span class="code">${esc(l.codiEstudi)}</span>` : '<span class="muted">—</span>'; } });
})();
const _openEs2 = openForm;
openForm = function (mk, id, def) {
  if (mk === 'oportunitats' && !id) def = { ...(def || {}), codiEstudi: (def && def.codiEstudi) || estCodiNou() };
  if (mk === 'estudis' && !id) { toast("Cada estudi de costos es crea des de la seva licitació o pressupost."); return; }
  _openEs2(mk, id, def);
  const fm = $('#frm');
  if (mk === 'oportunitats' && id && fm && fm.elements.codiEstudi && !fm.elements.codiEstudi.value && CANWRITE) fm.elements.codiEstudi.value = estCodiNou();
};
const _saveEs2 = saveForm;
saveForm = async function () {
  const fm = $('#frm');
  if (fm && fm.dataset.mk === 'oportunitats' && fm.elements.codiEstudi) {
    const c = fm.elements.codiEstudi.value.trim(); fm.elements.codiEstudi.value = c;
    if (c && S.oportunitats.some((o) => o.id !== fm.dataset.id && String(o.codiEstudi || '').trim().toLowerCase() === c.toLowerCase())) { toast(`El codi d'estudi ${c} ja és d'una altra licitació o pressupost.`); fm.elements.codiEstudi.focus(); return; }
  }
  return _saveEs2();
};
/* Sense «+ Nou estudi»: cada licitació o pressupost té el seu, i només un */
const _pageEs2 = listPage;
listPage = function (mk) { const h = _pageEs2(mk); return mk === 'estudis' ? h.replace(/<button class="btn pri" data-act="new" data-mk="estudis">[^<]*<\/button>/, '') : h; };
const _creaEs2 = creaEstudi;
creaEstudi = async function (op) {
  if (!op) { toast("Cada estudi de costos es crea des de la seva licitació o pressupost."); return; }
  const ex = S.estudis.find((x) => x.oportunitatId === op.id); if (ex) { location.hash = 'estudi-' + ex.id; return; }
  return _creaEs2(op);
};

/* ---------- Pantalla de l'estudi: capçalera, licitació fixa, documents i cost indirecte ---------- */
const EST_EXT_LLEGIR = ['pdf', 'bc3', 'xls', 'xlsx', 'xlsm', 'ods', 'csv'];
const EST_ACCEPT = '.pdf,.bc3,.xls,.xlsx,.xlsm,.ods,.csv,.pzh,.presto,.tcq,.arq,.mnf,.gst,.zip';
const estDocsLic = (d) => { const l = S.oportunitats.find((x) => x.id === d.oportunitatId); if (!l || typeof LD_KS === 'undefined') return []; return LD_KS.filter((k) => LD_DOCS[k].m === (esPrivat(l) ? 'priv' : 'pub')).map((k) => ({ k, d: ldFitxer(l[k]) })).filter((x) => x.d).map((x) => ({ f: x.d, de: LD_DOCS[x.k].l })); };
function estDocsHtml(d) {
  const propis = (d.docs || []).map((id) => S.fitxers.find((x) => x.id === id && !x.paperera)).filter(Boolean).map((f) => ({ f, de: '' })), lic = estDocsLic(d);
  const fila = ({ f, de }) => { const e = fext(f.nom); return `<li style="cursor:default">${typeof ficon === 'function' ? ficon(f.nom) : ''}<div class="tx"><div>${esc(f.nom)}</div><small>${esc(de || 'Document de l\'estudi')}</small></div>
    <span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" data-act="veuDoc" data-id="${esc(f.id)}">Veure</button>${CANWRITE && EST_EXT_LLEGIR.includes(e) ? `<button class="btn sm" data-act="esDocLlig" data-id="${esc(f.id)}">Llegeix les partides</button>` : ''}${CANWRITE && !de ? `<button class="btn sm" data-act="esDocTreu" data-id="${esc(f.id)}" aria-label="Treu">×</button>` : ''}</span></li>`; };
  return `<section class="panel" style="margin-bottom:14px"><h2>Documents del pressupost<span class="sp"></span>${CANWRITE && ASSETS ? `<label class="btn sm pri" for="es-docf">Adjunta</label><input type="file" id="es-docf" accept="${EST_ACCEPT}" multiple hidden>` : ''}</h2><div class="pb">
   ${propis.length || lic.length ? `<ul class="alist">${lic.map(fila).join('')}${propis.map(fila).join('')}</ul>` : '<div class="muted">Encara no hi ha cap document.</div>'}</div></section>`;
}
const _estHtml2 = estHtml;
estHtml = function () {
  let h = _estHtml2();
  const d = ED.d, lic = S.oportunitats.find((x) => x.id === d.oportunitatId), dis = CANWRITE ? '' : 'disabled';
  // Licitació fixa: cada licitació o pressupost té un sol estudi
  h = h.replace(/<div class="fld"><label>Licitació<\/label><select class="ed txt" data-ed="oportunitatId"[^]*?<\/select><\/div>/, `<div class="fld"><label>${lic && esPrivat(lic) ? 'Pressupost' : 'Licitació'}</label><div style="padding:8px 0">${lic ? `<a href="#lic-${esc(lic.id)}">${esc(lic.nom || '')}</a>` : '<span class="muted">—</span>'}</div></div>`);
  if (lic && lic.codiEstudi) h = h.replace('<div class="eyebrow">Estudis</div>', `<div class="eyebrow">Estudis · ${esc(lic.codiEstudi)}</div>`);
  // «Crea l'obra» fora de l'estudi
  h = h.replace(/<button class="btn" data-act="esObra">Crea l'obra<\/button>/, '');
  // Cost indirecte: es pot entrar una xifra o calcular amb el detall
  const det = (d.ciDet || []).length, tot = ciTotal(d);
  h = h.replace(/<div class="fld"><label>Cost indirecte \(€\)<\/label>[^]*?<\/div>/, `<div class="fld"><label>Cost indirecte (€) <button type="button" class="info-i" data-info="Es pot entrar una xifra o calcular-lo amb el detall: dedicacions, dietes, desplaçaments, grues, casetes…" aria-label="Informació">ⓘ</button></label><div style="display:flex;gap:6px">${det ? `<input class="ed" value="${esc(fmtN(tot))}" disabled style="flex:1">` : inpE('es-ci', 'data-ed="ci" inputmode="decimal" style="flex:1"', vE(d.ci))}<button type="button" class="btn sm" data-act="ciObre">${det ? 'Detall' : 'Calcula'}</button></div></div>`);
  // Documents del pressupost, sota les dades
  const k = '<section class="panel" style="margin-bottom:14px"><h2>Resum</h2>';
  return h.replace(k, estDocsHtml(d) + k);
};

/* Documents: adjuntar i llegir */
document.addEventListener('change', async (e) => {
  const t = e.target; if (t.id !== 'es-docf' || !ED) return;
  const fs = [...t.files]; t.value = ''; if (!fs.length) return;
  const d = ED.d, ow = d.oportunitatId ? 'lic:' + d.oportunitatId : 'est:' + ED.id;
  for (const f of fs) {
    if (f.size > 40 * 1048576) { toast(`«${f.name}» supera el límit de 40 MB.`); continue; }
    toast(`Pujant ${f.name}…`);
    try {
      const r = await ASSETS.upload(f, { type: f.type || OKT[fext(f.name)] || 'application/octet-stream' }), id = newId('f');
      await save('fitxers', id, { nom: f.name, owner: ow, carpeta: 'Estudi de costos', etiquetes: 'Pressupost', versions: [{ asset: r.id, nom: f.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] });
      (d.docs = d.docs || []).push(id);
    } catch (x) { toast(`No s'ha pogut pujar ${f.name}.`); }
  }
  ED.brut = true; paint();
  const ult = fs[fs.length - 1]; if (EST_EXT_LLEGIR.includes(fext(ult.name))) estLlegeixDoc(ult, ult.name); else toast("Document adjuntat. Aquest format no es pot llegir: exporta'l a BC3 des del programa de pressupostos per treure'n les partides.");
});
async function estLlegeixDoc(blob, nom) {
  const e = fext(nom);
  drawer("Partides del document", `<div class="small">${esc(nom)}</div><div id="ei-cos" style="display:flex;flex-direction:column;gap:10px">Llegint…</div>`, `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button>${ED.d.partides.length ? '<button class="btn" data-act="eiFesAfegeix" disabled>Afegeix</button>' : ''}<button class="btn pri" data-act="eiFesSubs" disabled>${ED.d.partides.length ? 'Substitueix' : 'Importa'}</button>`);
  EIMP = null;
  if (['xls', 'xlsx', 'xlsm', 'ods', 'csv'].includes(e)) { const f = blob instanceof File ? blob : new File([blob], nom); return estImporta(f); }
  let x;
  try {
    if (e === 'bc3') { const r = ObradorBC3.llegeix(await blob.arrayBuffer()); x = { nom: r.titol || nom, rows: [], pic: {}, p: { partides: r.partides, capitols: r.capitols }, extra: r.partides.map((p) => ({ h: p.horesUnit ? Math.round(p.horesUnit * p.amidament * 100) / 100 : '', mat: p.matUnit || '', llog: p.maqUnit || '' })), tipus: 'BC3' }; }
    else { const r = await estPdfPartides(blob, (t) => { const c = $('#ei-cos'); if (c) c.textContent = t; }); x = { nom, rows: [], pic: {}, p: r, tipus: 'PDF' }; }
  } catch (er) { const c = $('#ei-cos'); if (c) c.innerHTML = `<span style="color:var(--bad)">No s'ha pogut llegir: ${esc(er.message || 'format desconegut')}.</span>`; return; }
  if (!x.p.partides.length) { $('#ei-cos').innerHTML = '<span style="color:var(--warn)">No s\'hi ha trobat cap partida amb amidament i preu.</span>'; return; }
  EIMP = { res: [x], k: 0, preus: [] }; estImpPrev();
  const c = $('#ei-cos');
  if (c) c.insertAdjacentHTML('beforeend', x.tipus === 'BC3' ? '<div class="small" style="color:var(--ok)">BC3: també s\'importen les hores, el material i la maquinària (com a lloguer) de la descomposició de cada partida.</div>'
    : '<div class="small" style="color:var(--warn)">PDF: revisa les partides importades. Si tens el pressupost en BC3 o Excel, és més exacte.</div>');
  c && c.querySelectorAll('.small').forEach((s) => { if (/^Pressupost: s'importen/.test(s.textContent)) s.remove(); });
  if (c) c.insertAdjacentHTML('beforeend', `<div class="tw"><table><thead><tr><th>Codi</th><th>Descripció</th><th>Ut</th><th class="num">Amid.</th><th class="num">Preu</th></tr></thead><tbody>${x.p.partides.slice(0, 12).map((q) => `<tr style="cursor:default"><td class="code">${esc(q.codi)}</td><td>${esc(String(q.descripcio).slice(0, 70))}</td><td>${esc(q.unitat || '')}</td><td class="num">${fmtN(q.amidament)}</td><td class="num">${fmtN(q.preuVenda)}</td></tr>`).join('')}</tbody></table></div>${x.p.partides.length > 12 ? `<div class="small">… i ${x.p.partides.length - 12} partides més.</div>` : ''}`);
}
const _impFes2 = estImpFes;
estImpFes = function (mode) {
  const x = EIMP && EIMP.res[EIMP.k], n = x ? x.p.partides.length : 0;
  _impFes2(mode);
  if (x && x.extra && ED) { ED.d.partides.slice(-n).forEach((p, i) => { Object.entries(x.extra[i] || {}).forEach(([k, v]) => { if (v !== '' && v != null) p[k] = Math.round(v * 10000) / 10000; }); }); paint(); }
};
/* Partides d'un pressupost en PDF (Presto, Arquímedes, TCQ…): codi + unitat + descripció i, més avall, amidament × preu = import */
async function estPdfPartides(blob, avisa) {
  const L = ObradorLectura, doc = await L.obrePdf(blob), n = Math.min(doc.numPages, 300), ls = [];
  for (let i = 1; i <= n; i++) {
    if (avisa && i % 5 === 1) avisa(`Llegint la pàgina ${i} de ${doc.numPages}…`);
    const p = await doc.getPage(i), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
    const its = tc.items.filter((t) => t.str).map((t) => { const [x, y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]); return { s: t.str, x, y, w: t.width, h: Math.hypot(t.transform[2], t.transform[3]) || 8 }; });
    L.agrupa(its).forEach((l) => ls.push(l)); p.cleanup();
  }
  doc.destroy();
  return estPdfInterpreta(ls);
}
function estPdfInterpreta(ls) {
  const L = ObradorLectura, UTS = /^(m|ml|m2|m²|m3|m³|ut|u|ud|uds|un|h|kg|t|tn|pa|p\.a\.|l|mes|dia|km|jor|conj|cj|cjt|ha|%)\.?$/i;
  const esNum = (s) => /^-?\d{1,3}(?:[.\s]\d{3})*(?:,\d+)?$|^-?\d+(?:[.,]\d+)?$/.test(String(s).trim());
  const num = (s) => L.nombre(String(s).trim());
  const CODI = /^(?=[\w.\-]*\d)[A-Z0-9][\w.\-]{0,19}$/i;
  const out = [], caps = []; let cap = '', cur = null;
  const tanca = (am, pv) => { if (!cur) return; out.push({ codi: cur.codi, descripcio: cur.desc.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600) || cur.codi, unitat: cur.ut, amidament: am, preuVenda: pv, capitol: cap }); if (cap && !caps.includes(cap)) caps.push(cap); cur = null; };
  const triple = (cel) => { const ns = cel.filter((c) => esNum(c.s)).map((c) => num(c.s)); if (ns.length < 3) return null; const [a, b, c] = ns.slice(-3); if (!(a && b && c)) return null; return Math.abs(a * b - c) <= Math.max(0.06, Math.abs(c) * 0.002) ? { am: a, pv: b } : null; };
  for (const l of ls) {
    let cel = l.cel.map((c) => ({ ...c }));
    // Codi i unitat dins la primera cel·la («01.01 m2 Repicat…»)
    const m0 = /^([A-Z0-9][\w.\-]{0,19})\s+(\S+)\s+(.+)$/i.exec(cel[0].s);
    if (m0 && CODI.test(m0[1]) && UTS.test(m0[2])) cel = [{ s: m0[1] }, { s: m0[2] }, { s: m0[3] }, ...cel.slice(1)];
    const t0 = cel[0].s, tx = L.net(l.text);
    const capM = /^(cap[ií]tol|cap[ií]tulo|cap\.|subcap[ií]tol|subcap[ií]tulo)\s*([\w.]*)\s*(.*)$/i.exec(l.text.trim());
    if (capM && !/^total/.test(tx)) { tanca2(); cap = [capM[2], capM[3].replace(/[\d.,\s€]+$/, '')].filter(Boolean).join(' ').trim().slice(0, 140); continue; }
    if (/^(total|suma|resum|resumen)\b/.test(tx) && !cur) continue;
    const ini = CODI.test(t0) && cel[1] && UTS.test(cel[1].s) && cel.length >= 3;
    if (ini) {
      tanca2();
      cur = { codi: t0, ut: cel[1].s.replace(/\.$/, ''), desc: [] };
      const resta = cel.slice(2), tr = triple(resta);
      cur.desc.push(resta.filter((c) => !esNum(c.s)).map((c) => c.s).join(' '));
      if (tr) tanca(tr.am, tr.pv);
      continue;
    }
    if (!cur) {
      // Capítol sense paraula clau: «01  ENDERROCS» (codi curt + text en majúscules, sense unitat)
      if (cel.length <= 3 && /^\d{1,2}(\.\d{1,2})?$/.test(t0) && cel[1] && /^[A-ZÀ-Ý][A-ZÀ-Ý\s,'·\-]{3,}$/.test(cel[1].s)) cap = `${t0} ${cel[1].s}`.slice(0, 140);
      continue;
    }
    // Amidament × preu = import: a la línia «Total partida» o en una línia només de xifres (no a les línies d'amidament amb comentari)
    const tr = (/total/.test(tx) || cel.every((c) => esNum(c.s))) && triple(cel);
    if (tr) { tanca(tr.am, tr.pv); continue; }
    const nums = cel.filter((c) => esNum(c.s)).length;
    if (nums <= 1 && cur.desc.join(' ').length < 600) cur.desc.push(cel.filter((c) => !esNum(c.s)).map((c) => c.s).join(' '));
  }
  function tanca2() { if (cur) cur = null; }
  return { partides: out, capitols: caps };
}
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a || !ED) return; const t = a.dataset.act;
  if (t === 'esDocTreu') { ED.d.docs = (ED.d.docs || []).filter((x) => x !== a.dataset.id); ED.brut = true; paint(); }
  else if (t === 'esDocLlig') {
    const f = S.fitxers.find((x) => x.id === a.dataset.id), ver = f && curVer(f); if (!ver || !ver.asset) { toast('Aquest document no té cap fitxer.'); return; }
    toast('Baixant el document…');
    try { const b = await baixaDoc(ver.asset); estLlegeixDoc(fext(f.nom) === 'pdf' && b.type !== 'application/pdf' ? new Blob([b], { type: 'application/pdf' }) : b, f.nom); } catch (x) { toast("No s'ha pogut baixar el document."); }
  }
  else if (t === 'ciObre') ciDrawer();
  else if (t === 'ciMes') { ciLlegeix(); CID.push({ c: '', u: 'mes', q: '', p: '', ded: 100 }); ciDrawer(true); }
  else if (t === 'ciTipics') { ciLlegeix(); const ja = new Set(CID.map((x) => x.c)); CI_TIPICS(ED.d).forEach((x) => { if (!ja.has(x.c)) CID.push(x); }); ciDrawer(true); }
  else if (t === 'ciTreu') { ciLlegeix(); CID.splice(+a.dataset.i, 1); ciDrawer(true); }
  else if (t === 'ciOk') { ciLlegeix(); const l = CID.filter((x) => String(x.c).trim() || nv(String(x.q)) || nv(String(x.p))); ED.d.ciDet = l; if (!l.length) delete ED.d.ciDet; ED.brut = true; closeDrawer(); paint(); }
});

/* ---------- Cost indirecte detallat ---------- */
const CI_U = ['mes', 'setmana', 'dia', 'ut', 'km', 'viatge', 'h', 'PA'];
/* Import d'una línia: quantitat × preu × dedicació */
const ciImp = (x) => { const q = nv(String(x.q ?? '')), p = nv(String(x.p ?? '')), d = x.ded === '' || x.ded == null ? 100 : nv(String(x.ded)); return (isNaN(q) ? 0 : q) * (isNaN(p) ? 0 : p) * (isNaN(d) ? 1 : d / 100); };
const ciTotal = (d) => ((d.ciDet || []).length ? Math.round(d.ciDet.reduce((s, x) => s + ciImp(x), 0) * 100) / 100 : evalua(d.ci, d.preus) || 0);
const _resum2 = estResum;
estResum = function (d) { return (d.ciDet || []).length ? _resum2({ ...d, ci: ciTotal(d) }) : _resum2(d); };
const CI_TIPICS = (d) => {
  const l = S.oportunitats.find((x) => x.id === d.oportunitatId), m = l && +l.terminiMesos ? +l.terminiMesos : '';
  return [["Cap d'obra", 'mes', m, '', 50], ['Cap de producció', 'mes', m, '', 100], ['Encarregat', 'mes', m, '', 100], ['Tècnic de PRL', 'mes', m, '', 20], ["Administratiu d'obra", 'mes', m, '', 20],
    ['Dietes', 'dia', '', '', 100], ['Desplaçaments', 'km', '', 0.26, 100], ['Grua torre: lloguer', 'mes', m, '', 100], ['Grua torre: muntatge i desmuntatge', 'ut', 1, '', 100], ['Gruista', 'mes', m, '', 100],
    ["Casetes d'obra", 'mes', m, '', 100], ['Tancament i senyalització', 'PA', 1, '', 100], ['Subministraments provisionals (aigua i llum)', 'mes', m, '', 100], ['Contenidors i gestió de residus', 'ut', '', '', 100],
    ['Neteja d\'obra', 'mes', m, '', 100], ['Assaigs i control de qualitat', 'PA', 1, '', 100], ['Topografia', 'PA', 1, '', 100], ['Assegurances i avals', 'PA', 1, '', 100], ['Vehicle d\'obra', 'mes', m, '', 100]]
    .map(([c, u, q, p, ded]) => ({ c, u, q, p, ded }));
};
let CID = [];
(() => { const st = document.createElement('style'); st.textContent = `.ci-l{border-bottom:1px solid var(--line);padding:10px 0;display:flex;flex-direction:column;gap:6px}.ci-c{display:flex;gap:6px}.ci-c input{flex:1;font-weight:500}
.ci-n{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;align-items:end}.ci-n>div{display:flex;flex-direction:column;gap:2px}.ci-n input,.ci-n select{width:100%;text-align:right}.ci-n select{text-align:left}.ci-n b{padding:8px 0;text-align:right;font-variant-numeric:tabular-nums}.ci-n .small{text-align:right}.ci-n>div:first-child .small{text-align:left}`; document.head.append(st); })();
function ciLlegeix() { document.querySelectorAll('[data-ci]').forEach((i) => { const r = CID[+i.dataset.ci]; if (r) r[i.dataset.k] = i.value; }); }
function ciDrawer(seguir) {
  if (!seguir) CID = JSON.parse(JSON.stringify(ED.d.ciDet || []));
  const dis = CANWRITE ? '' : 'disabled', inp = (i, k, v, x = '') => `<input data-ci="${i}" data-k="${k}" value="${esc(v ?? '')}" ${dis} ${x}>`;
  const lab = (i, k, l) => `<label for="ci-${i}-${k}" class="small">${l}</label>`;
  const files = CID.map((x, i) => `<div class="ci-l"><div class="ci-c">${inp(i, 'c', x.c, `id="ci-${i}-c" aria-label="Concepte" placeholder="Concepte"`)}${CANWRITE ? `<button class="btn sm" data-act="ciTreu" data-i="${i}" aria-label="Treu">×</button>` : ''}</div>
    <div class="ci-n"><div>${lab(i, 'u', 'Unitat')}<select id="ci-${i}-u" data-ci="${i}" data-k="u" ${dis}>${CI_U.map((u) => `<option ${u === x.u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
    <div>${lab(i, 'q', 'Quantitat')}${inp(i, 'q', x.q, `id="ci-${i}-q" inputmode="decimal"`)}</div><div>${lab(i, 'p', 'Preu (€)')}${inp(i, 'p', x.p, `id="ci-${i}-p" inputmode="decimal"`)}</div>
    <div>${lab(i, 'ded', 'Dedicació (%)')}${inp(i, 'ded', x.ded ?? 100, `id="ci-${i}-ded" inputmode="decimal"`)}</div><div><span class="small">Import</span><b data-cimp="${i}">${fmtM(ciImp(x))}</b></div></div></div>`).join('');
  drawer('Cost indirecte', `${CID.length ? files : '<div class="muted">Encara no hi ha cap concepte. Comença amb els habituals o afegeix-los un a un.</div>'}
    <div class="calc"><span style="font-weight:600">Total cost indirecte</span><b id="ci-tot">${fmtM(CID.reduce((s, x) => s + ciImp(x), 0))}</b></div>`,
    `${CANWRITE ? '<button class="btn" data-act="ciTipics">Afegeix els habituals</button><button class="btn" data-act="ciMes">+ Concepte</button>' : ''}<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button>${CANWRITE ? '<button class="btn pri" data-act="ciOk">Aplica</button>' : ''}`);
}
document.addEventListener('input', (e) => {
  const t = e.target; if (!t.dataset || t.dataset.ci == null) return;
  const r = CID[+t.dataset.ci]; if (!r) return; r[t.dataset.k] = t.value;
  const c = document.querySelector(`[data-cimp="${t.dataset.ci}"]`); if (c) c.textContent = fmtM(ciImp(r));
  const tt = $('#ci-tot'); if (tt) tt.textContent = fmtM(CID.reduce((s, x) => s + ciImp(x), 0));
});

/* ---------- Tipus: «Obra privada» en lloc de «Pressupost privat» (el valor desat no canvia) ---------- */
const _fieldEs2 = fieldHtml;
fieldHtml = function (f, v) { const h = _fieldEs2(f, v); return f.k === 'modalitat' && f.tp === 'sel' ? h.replace(/>Pressupost privat<\/option>/, '>Obra privada</option>') : h; };
const _pageEs2b = listPage;
listPage = function (mk) { const h = _pageEs2b(mk); return mk === 'oportunitats' ? h.replace('Pressupostos privats', 'Obres privades') : h; };
const _licHtmlEs2 = licHtml;
licHtml = function (id) {
  const l = S.oportunitats.find((x) => x.id === id), c = estCodiDe(l);
  let h = _licHtmlEs2(id).replace('/ Pressupost privat', '/ Obra privada').replace('Estudis · Pressupost privat · ', 'Estudis · Obra privada · ');
  return c ? h.replace('<div class="eyebrow">Estudis · ', `<div class="eyebrow">Estudis · ${esc(c)} · `) : h;
};

/* ---------- L'obra es crea en adjudicar la licitació o el pressupost ---------- */
const licTeObra = (lid) => S.estudis.some((e) => e.oportunitatId === lid && e.obraId && obra(e.obraId));
let LIC_ADJ_OBERT = false;
async function licObraDrawer(lid) {
  const l = S.oportunitats.find((x) => x.id === lid); if (!l || !CANWRITE || licTeObra(lid) || LIC_ADJ_OBERT) return;
  let e = S.estudis.find((x) => x.oportunitatId === lid);
  if (!e) { const id = newId('es'); try { await save('estudis', id, nouEstudi(l)); } catch (x) { return; } e = S.estudis.find((x) => x.id === id); if (!e) return; }
  ED = { id: e.id, d: JSON.parse(JSON.stringify((({ id, ...x }) => x)(e))), brut: false, v: e.actualitzat };
  const r = estResum(ED.d), n = ED.d.partides.length;
  LIC_ADJ_OBERT = true;
  drawer("Crea l'obra adjudicada", `<div class="fld"><label for="eo-codi">Codi de l'obra *</label><input id="eo-codi" autocomplete="off"></div><div class="fld"><label for="eo-nom">Nom de l'obra *</label><input id="eo-nom" value="${esc(l.nom || '')}"></div>
    <dl class="meta"><dt>Tipus</dt><dd>${esPrivat(l) ? 'Obra privada' : 'Licitació pública'}</dd>${l.codiEstudi ? `<dt>Codi d'estudi</dt><dd>${esc(l.codiEstudi)}</dd>` : ''}<dt>Partides</dt><dd>${n}</dd><dt>Cost directe previst</dt><dd>${fmtM(r.cd)}</dd></dl>`,
    '<span class="sp"></span><button class="btn" data-act="close">Més tard</button><button class="btn pri" data-act="esObraFes">Crea l\'obra</button>');
  setTimeout(() => { LIC_ADJ_OBERT = false; const i = $('#eo-codi'); if (i) i.focus(); }, 50);
}
const _saveAdj = save;
save = async function (col, id, obj) {
  const ant = col === 'oportunitats' && S.oportunitats.find((x) => x.id === id), r = await _saveAdj(col, id, obj);
  if (col === 'oportunitats' && obj && obj.estat === 'Adjudicada' && (!ant || ant.estat !== 'Adjudicada') && !licTeObra(id)) setTimeout(() => licObraDrawer(id), 300);
  return r;
};
/* A la pàgina d'una licitació adjudicada sense obra: botó per crear-la */
const _licHtmlAdj = licHtml;
licHtml = function (id) {
  const h = _licHtmlAdj(id), l = S.oportunitats.find((x) => x.id === id);
  if (!l || l.estat !== 'Adjudicada' || licTeObra(id) || !CANWRITE) return h;
  return h.replace('<span class="sp"></span>', `<span class="sp"></span><button class="btn pri" data-act="licObra" data-id="${esc(id)}">Crea l'obra</button>`);
};
document.addEventListener('click', (e) => { const a = e.target.closest('[data-act="licObra"]'); if (a) licObraDrawer(a.dataset.id); });
