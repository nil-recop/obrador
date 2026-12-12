/* IA que treu feina (Claude, a través del servidor «obrador-ia» de Supabase: la clau no és mai a la pàgina).
   1) Oferta en PDF o foto → preus a les línies del comparatiu, abast homogeneïtzat, exclusions i condicions.
   2) Revisió d'amidaments i partides contra el plec (col·lecció «revisions»).
   3) Foto, full de parts o nota dictada → parts de treball i entrada del diari.
   4) Resum setmanal de desviacions al tauler (col·lecció «resums»).
   Col·leccions noves = valors nous de «coleccio» a la mateixa taula: no cal tocar la base de dades. */

const IA = (() => {
  const err = (msg) => Object.assign(new Error(msg), { msg });
  const b64 = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = ko; r.readAsDataURL(blob); });
  // Les fotos es redueixen (1600 px, JPEG): n'hi ha prou per llegir-les i van molt més ràpid.
  async function imatge(blob, max = 1600) {
    try {
      const bm = await createImageBitmap(blob), k = Math.min(1, max / Math.max(bm.width, bm.height));
      if (k === 1 && blob.size < 3.5e6 && /^image\/(jpeg|png|webp)$/.test(blob.type)) return { tipus: blob.type, b64: await b64(blob) };
      const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
      return { tipus: 'image/jpeg', b64: await b64(out) };
    } catch (e) { if (blob.size > 4.5e6) throw err('No s\'ha pogut reduir la foto.'); return { tipus: blob.type || 'image/jpeg', b64: await b64(blob) }; }
  }
  async function doc(blob, nom = '') {
    const t = blob.type || OKT[fext(nom)] || '';
    if (/^image\//.test(t)) return { nom, ...(await imatge(blob)) };
    if (t === 'application/pdf') { if (blob.size > 22 * 1048576) throw err(`«${nom}» supera 22 MB: divideix-lo o envia només les pàgines que calen.`); return { nom, tipus: t, b64: await b64(blob) }; }
    throw err(`«${nom || 'Aquest document'}»: la IA llegeix PDF i fotos (JPG, PNG, WebP).`);
  }
  async function docFitxer(fid) {
    const f = S.fitxers.find((x) => x.id === fid), v = f && curVer(f);
    if (!v || !v.asset) throw err('No s\'ha trobat el document.');
    const b = await baixaDoc(v.asset), nom = v.nom || f.nom;
    return doc(new File([b], nom, { type: v.tipus || b.type || OKT[fext(nom)] || '' }), nom);
  }
  async function crida(tasca, dades) {
    if (LOCAL || !window.ObradorFuncio) throw err('La IA només funciona amb l\'Obrador connectat al servidor.');
    let r; try { r = await window.ObradorFuncio('obrador-ia', { tasca, ...dades }); } catch (e) { throw err('No s\'ha pogut connectar amb el servidor de la IA. Comprova la connexió.'); }
    const txt = await r.text(); let j;
    try { j = JSON.parse(txt); } catch (e) { throw err(r.status === 404 ? 'El servidor de la IA encara no està instal·lat.' : 'El servidor de la IA ha tornat una resposta no vàlida.'); }
    if (!j || !j.ok) throw err((j && j.error) || 'La IA no ha pogut fer la feina.');
    return j.resultat;
  }
  const net = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const r2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
  const GRAV = { alta: 'bad', mitjana: 'warn', baixa: 'neu' };
  const gp = (g) => `<span class="pill t-${GRAV[g] || 'neu'}">${esc(g || '')}</span>`;
  // Per a altres mòduls: un fitxer o blob → { nom, tipus, b64 } a punt per enviar al servidor
  const fitxerB64 = (blob, nom) => doc(blob, nom || blob.name || '');
  return { b64, imatge, doc, docFitxer, fitxerB64, crida, net, r2, gp, err };
})();
window.ObradorIA = IA;
(() => {
  const s = document.createElement('style');
  s.textContent = `.iab{background:linear-gradient(135deg,#6d28d9,#2563eb);color:#fff;border-color:transparent}.iab:hover{filter:brightness(1.08)}.iab[disabled]{opacity:.6}
  .ianota{font-size:12px;color:var(--muted);border-left:3px solid #7c3aed;padding:2px 8px;margin:4px 0}.ianota b{color:inherit}
  .iainc{border:1px solid var(--line);border-radius:6px;padding:8px 10px;margin-bottom:8px}.iainc.fet{opacity:.55}.iainc h4{margin:0 0 4px;font-size:13.5px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .iainc p{margin:3px 0;font-size:13px}.iainc .ref{font-size:12px;color:var(--muted)}.iapt td{vertical-align:top}.iapt input,.iapt select{width:100%}
  .iamic.on{background:var(--bad);color:#fff;border-color:var(--bad)}.iaset li{margin:4px 0}.iawait{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--muted);padding:8px 0}
  .iawait:before{content:"";width:14px;height:14px;border:2px solid #7c3aed;border-right-color:transparent;border-radius:50%;animation:iarot .8s linear infinite}@keyframes iarot{to{transform:rotate(360deg)}}`;
  document.head.append(s);
})();
S.revisions = []; S.resums = [];
COLS.push('revisions', 'resums');

/* =====================================================================
   1) Ofertes → comparatiu amb abast homogeneïtzat
   ===================================================================== */
const IA_ABAST = { inclos: 'inclòs', parcial: 'inclòs en part', no_inclos: 'no inclòs', opcional: 'opcional' };
const iaNum = (s) => { const m = String(s || '').match(/(\d+(?:[.,]\d+)?)/); return m ? +m[1].replace(',', '.') : null; };
async function cpIA(j, auto) {
  const d = CP && CP.d, p = d && d.prov[j]; if (!p) return;
  const msg = (s) => { CPMSG[p.id] = s; const m = document.querySelector(`[data-cpmsg="${j}"]`); if (m) m.textContent = s; };
  const fid = (p.docs || []).filter((id) => { const f = S.fitxers.find((x) => x.id === id), v = f && curVer(f); return v && /pdf|image/.test(v.tipus || OKT[fext(v.nom || f.nom)] || ''); }).pop();
  if (!fid) { if (!auto) toast('Adjunta primer l\'oferta en PDF o en foto.'); return; }
  if (!d.linies.length) { if (!auto) toast('Tria primer les partides del comparatiu.'); return; }
  try {
    msg('Preparant el document per a la IA…');
    const docu = await IA.docFitxer(fid), e = cfgEmp();
    msg('Claude està llegint l\'oferta i homogeneïtzant l\'abast… (sol trigar entre 30 segons i 2 minuts)');
    const linies = d.linies.map((l) => ({ id: l.id, codi: l.codi || '', descripcio: String(l.desc || '').slice(0, 800), unitat: l.ut || '', amidament: isNaN(evalua(l.am)) ? null : evalua(l.am) }));
    const r = await IA.crida('oferta', { documents: [docu], linies, activitat: d.nom || '', empresa: { nom: e.nom || '', nif: e.nif || '' } });
    if (!CP || CP.d !== d) { toast('La IA ha acabat, però ja no tens obert el comparatiu.'); return; }
    const R = cpIAAplica(d, p, r, fid); CP.brut = true; paint();
    msg(`IA: ${R.pos} preus posats, ${R.noI} partides no incloses, ${R.rev} per revisar (en taronja)${R.nov ? ` i ${R.nov} files noves` : ''}. Revisa-ho i desa.`);
  } catch (x) { console.error(x); msg(x.msg || 'La IA no ha pogut llegir l\'oferta.'); }
}
function cpIAAplica(d, p, r, fid) {
  p.pr = p.pr || {}; p.marca = p.marca || {};
  const ab = {}, ids = new Set(d.linies.map((l) => l.id)), R = { pos: 0, rev: 0, noI: 0, nov: 0 };
  (r.linies || []).forEach((x) => {
    if (!ids.has(x.liniaId)) return;
    ab[x.liniaId] = { a: x.abast, nota: x.nota || '' };
    if (x.preu != null && isFinite(x.preu)) { p.pr[x.liniaId] = Math.round(x.preu * 10000) / 10000; R.pos++; }
    else if (x.abast === 'no_inclos') { p.pr[x.liniaId] = 'no inclòs'; R.noI++; }
    if (x.abast !== 'inclos' || String(x.nota || '').trim()) { p.marca[x.liniaId] = { t: 'rev', msg: `Llegit amb IA · ${IA_ABAST[x.abast] || x.abast}${x.nota ? ': ' + x.nota : ''}`, doc: fid }; R.rev++; }
    else delete p.marca[x.liniaId];
  });
  (r.partidesNoves || []).forEach((o) => {
    const l = { id: newId('cl'), pid: '', mk: '', codi: o.codi || '', desc: String(o.descripcio || '').slice(0, 300), am: o.quantitat || 1, ut: o.unitat || 'ut', pem: '', obj: '', nova: p.id };
    d.linies.push(l); if (o.preu != null) p.pr[l.id] = o.preu;
    p.marca[l.id] = { t: 'nova', msg: 'Llegit amb IA · partida de l\'oferta que no és al comparatiu' + (o.nota ? ': ' + o.nota : ''), doc: fid };
    ab[l.id] = { a: 'inclos', nota: o.nota || '' }; R.nov++;
  });
  (r.ajudes || []).forEach((a) => {
    if (a.import == null || !String(a.concepte || '').trim()) return;
    let x = d.ajudes.find((y) => IA.net(y.desc) === IA.net(a.concepte));
    if (!x) { x = { id: newId('ca'), desc: a.concepte, am: 1, ut: 'u' }; d.ajudes.push(x); }
    (p.ajv = p.ajv || {})[x.id] = a.import;
  });
  const pv = r.proveidor || {};
  const posa = (k, v) => { if (v == null || v === '') return; if (!String(p[k] ?? '').trim() || (k === 'nom' && p.nomDoc)) { p[k] = v; if (k === 'nom') delete p.nomDoc; } };
  posa('nom', pv.nom); posa('nif', pv.nif); posa('email', pv.email); posa('tel', pv.telefon); posa('contacte', pv.contacte);
  if (pv.formaPagament) { const f = String(pv.formaPagament); posa('pagTipus', /pagar/i.test(f) ? 'PAGARÉ' : /conf/i.test(f) ? 'CONF.' : /transf/i.test(f) ? 'TRANSF.' : f.slice(0, 30)); const dies = f.match(/(\d{2,3})\s*d/i); if (dies) posa('pagDies', dies[1]); }
  if (pv.retencio) posa('ret', iaNum(pv.retencio));
  if (r.totalOferta != null) p.llegit = r.totalOferta;
  p.ia = { data: new Date().toISOString(), doc: fid, abast: ab, exclusions: r.exclusions || [], dubtes: r.dubtes || [], resum: r.resum || '',
    condicions: [...(r.condicions || []), pv.validesa && 'Validesa: ' + pv.validesa, pv.termini && 'Termini: ' + pv.termini, pv.dataOferta && 'Data de l\'oferta: ' + pv.dataOferta].filter(Boolean) };
  if (typeof cpOrdena === 'function') cpOrdena(d);
  return R;
}
/* Comparativa homogènia: el que un proveïdor no inclou es valora amb la mitjana dels que sí que ho inclouen (o amb el cost objectiu). */
function cpHomog(d) {
  const c = cpCalc(d), P = d.prov, ab = (p, id) => ((p.ia || {}).abast || {})[id];
  return P.map((p) => {
    const t = c.p[p.id], falten = [], parcials = [];
    let ajust = 0;
    d.linies.forEach((l) => {
      if (l.nova && l.nova !== p.id) return; // partida extra d'una altra oferta: només s'avisa
      const y = c.l[l.id].imp[p.id], a = ab(p, l.id);
      if (a && a.a === 'parcial') parcials.push({ l, nota: a.nota });
      if (y.i != null && y.i > 0) return;
      if (y.v && y.v.n === 0) return; // preu 0 explícit
      const altres = P.filter((q) => q.id !== p.id).map((q) => ({ y: c.l[l.id].imp[q.id], a: ab(q, l.id) })).filter((o) => o.y.i != null && o.y.i > 0 && (!o.a || o.a.a !== 'parcial'));
      const ref = altres.length ? IA.r2(altres.reduce((s, o) => s + o.y.i, 0) / altres.length) : c.l[l.id].obj || null;
      ajust += ref || 0; falten.push({ l, imp: ref, font: altres.length ? `mitjana de ${altres.length} ${altres.length > 1 ? 'ofertes' : 'oferta'}` : ref ? 'cost objectiu' : 'sense referència' });
    });
    const exc = ((p.ia || {}).exclusions || []).filter((x) => x.aCarrecNostre);
    return { p, total: t.total, ajust: IA.r2(ajust), homog: IA.r2(t.total + ajust), falten, parcials, exc };
  });
}
function cpHomogHtml(d) {
  if (d.prov.length < 1 || !d.linies.length) return '';
  const H = cpHomog(d), algun = d.prov.some((p) => p.ia);
  if (!algun && !H.some((h) => h.falten.length)) return '';
  const best = Math.min(...H.filter((h) => h.p.nom || h.total).map((h) => h.homog));
  const llista = (a, f) => (a.length ? `<ul style="margin:2px 0 0 16px;padding:0">${a.slice(0, 8).map(f).join('')}${a.length > 8 ? `<li>… i ${a.length - 8} més</li>` : ''}</ul>` : '<span class="muted">—</span>');
  return `<section class="panel" style="margin-bottom:14px"><h2>Abast homogeneïtzat<span class="sp"></span><span class="small">Per comparar el mateix: el que una oferta no inclou es valora amb la mitjana de les altres que sí que ho inclouen, o amb el cost objectiu.</span></h2>
  <div class="tw" style="border:0"><table><thead><tr><th>Proveïdor</th><th class="num">Total ofertat</th><th class="num">Afegit per homogeneïtzar</th><th class="num">Total homogeni</th><th>Partides que no inclou</th><th>Exclusions a càrrec nostre</th><th>Condicions i dubtes (IA)</th></tr></thead><tbody>
  ${H.map((h) => `<tr style="cursor:default"><td><b>${esc(h.p.nom || 'Sense nom')}</b>${h.p.ia ? `<div class="small">Llegida amb IA el ${fmtDT ? fmtDT(h.p.ia.data) : h.p.ia.data.slice(0, 10)}</div>` : ''}</td>
    <td class="num">${fmtM(h.total)}</td><td class="num">${h.ajust ? '+' + fmtM(h.ajust) : '—'}</td><td class="num" style="${h.homog === best && H.length > 1 ? 'color:var(--ok);font-weight:600' : ''}">${fmtM(h.homog)}${h.homog === best && H.length > 1 ? '<div class="small" style="color:var(--ok)">Millor</div>' : ''}</td>
    <td class="small">${llista(h.falten, (x) => `<li>${esc(x.l.codi || '')} ${esc(String(x.l.desc || '').slice(0, 60))} · ${x.imp ? fmtM(x.imp) : '—'} <span class="muted">(${esc(x.font)})</span></li>`)}${h.parcials.length ? `<div style="margin-top:4px">En part: ${h.parcials.map((x) => esc(x.l.codi || String(x.l.desc || '').slice(0, 30))).join(', ')}</div>` : ''}</td>
    <td class="small">${llista(h.exc, (x) => `<li>${esc(x.concepte)}${x.nota ? ` <span class="muted">· ${esc(x.nota)}</span>` : ''}</li>`)}</td>
    <td class="small">${h.p.ia ? llista([...(h.p.ia.condicions || []).map((x) => ['', x]), ...(h.p.ia.dubtes || []).map((x) => ['Dubte: ', x])], (x) => `<li>${x[0] ? `<b>${x[0]}</b>` : ''}${esc(x[1])}</li>`) : '<span class="muted">Sense lectura amb IA</span>'}</td></tr>`).join('')}
  </tbody></table></div></section>`;
}
{
  const _cpHtml = cpHtml;
  cpHtml = function () {
    let h = _cpHtml();
    if (!CP) return h;
    h = h.replace(/(<button class="btn sm" data-act="cpRellegeix" data-j="(\d+)"[^>]*>Llegeix les partides<\/button>)/g, '$1<button class="btn sm iab" data-act="iaOferta" data-j="$2" title="Claude llegeix l\'oferta, posa els preus a cada línia i separa el que no inclou">Llegeix amb IA</button>');
    h = h.replace(/(<div class="small" data-cpmsg="(\d+)" aria-live="polite">[^<]*<\/div>)/g, (m, a, j) => { const p = CP.d.prov[+j]; return a + (p && p.ia && p.ia.resum ? `<div class="ianota"><b>IA:</b> ${esc(p.ia.resum)}</div>` : ''); });
    return h.replace('<section class="panel" style="margin-bottom:14px"><h2>Resum</h2>', cpHomogHtml(CP.d) + '<section class="panel" style="margin-bottom:14px"><h2>Resum</h2>');
  };
  // En adjuntar una oferta en PDF o en foto, la IA la llegeix tota sola (es pot desactivar: localStorage «obrador-ia-auto» = 0)
  const _cpAdj = cpAdjunta;
  cpAdjunta = async function (on, files) {
    const d = CP && CP.d, abans = d ? new Map(d.prov.map((p) => [p.id, (p.docs || []).length])) : new Map();
    await _cpAdj(on, files);
    let auto = true; try { auto = localStorage.getItem('obrador-ia-auto') !== '0'; } catch (e) { /* */ }
    if (!auto || LOCAL || !window.ObradorFuncio || !CP || CP.d !== d || !CANWRITE) return;
    const nous = d.prov.map((p, j) => ({ p, j })).filter(({ p }) => (p.docs || []).length > (abans.get(p.id) || 0));
    await Promise.all(nous.map(({ j }) => cpIA(j, true)));
  };
}
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act="iaOferta"]'); if (!a) return;
  a.disabled = true; await cpIA(+a.dataset.j); a.disabled = false;
});

/* =====================================================================
   2) Revisió d'amidaments contra el plec
   ===================================================================== */
const IA_TIPUS = { mancanca: 'Falta al pressupost', excedent: 'Sobra o duplicada', contradiccio: 'Contradicció', amidament: 'Amidament', unitat: 'Unitat', obligacio: 'Obligació sense partida' };
const IAREV = { obra: '', docs: [], nous: [], fent: false };
const iaDocsObra = (oid) => S.fitxers.filter((f) => f.owner === oid && !f.paperera).map((f) => ({ f, v: curVer(f) })).filter(({ f, v }) => v && /pdf|image/.test(v.tipus || OKT[fext(v.nom || f.nom)] || ''));
const iaRevisions = (oid) => S.revisions.filter((r) => r.obraId === oid).sort((a, b) => String(b.data).localeCompare(String(a.data)));
function iaRevPanel(oid) {
  const r = iaRevisions(oid)[0], n = S.partides.filter((p) => p.obraId === oid).length;
  const comp = r ? (r.incidencies || []).reduce((a, x, i) => { if (!(r.fetes || {})[i]) a[x.gravetat] = (a[x.gravetat] || 0) + 1; return a; }, {}) : {};
  return `<section class="panel" style="margin-bottom:12px"><h2>Revisió d'amidaments amb IA<span class="sp"></span>${r ? `<button class="btn sm" data-act="iaRevVeu" data-id="${esc(r.id)}">Veure la revisió</button>` : ''}${CANWRITE ? `<button class="btn sm iab" data-act="iaRevNova" data-id="${esc(oid)}" ${n ? '' : 'disabled title="Primer cal tenir partides"'}>${r ? 'Nova revisió' : 'Revisa contra el plec'}</button>` : ''}</h2>
  <div class="pb small">${r ? `Darrera revisió: ${fmtD(r.data.slice(0, 10))} amb ${esc((r.docs || []).map((x) => x.nom).join(', '))}. ${['alta', 'mitjana', 'baixa'].map((g) => (comp[g] ? `${IA.gp(g)} ${comp[g]}` : '')).filter(Boolean).join(' ') || 'Totes les incidències revisades.'}${r.resum ? `<div class="ianota">${esc(r.resum)}</div>` : ''}`
    : 'Claude compara les partides i amidaments d\'aquesta obra amb el plec de condicions (i plànols o memòria si els hi dones) i et llista el que falta, el que sobra i les contradiccions, amb la pàgina on surt.'}</div></section>`;
}
function iaRevNova(oid) {
  Object.assign(IAREV, { obra: oid, docs: [], nous: [], fent: false });
  const ds = iaDocsObra(oid), pre = /plec|pliego|ppt|pcap|condicions|condiciones|memori|amidament|medici|pressupost|presupuesto|projecte|proyecto/i;
  IAREV.docs = ds.filter(({ f }) => pre.test(f.nom)).map(({ f }) => f.id).slice(0, 4);
  drawer('Revisió d\'amidaments amb IA', `<p class="small">Tria el plec de condicions i, si vols, la memòria, els plànols o el pressupost del projecte (PDF o fotos, fins a 6 documents). Claude els compararà amb les ${S.partides.filter((p) => p.obraId === oid).length} partides d'aquesta obra.</p>
    <div id="iarev-docs">${iaRevDocsHtml(ds)}</div>
    ${ASSETS ? `<div style="margin-top:8px"><label class="btn sm" for="iarev-f" style="color:inherit">Afegeix un document de l'ordinador</label><input type="file" id="iarev-f" accept=".pdf,.png,.jpg,.jpeg,.webp" multiple hidden></div>` : ''}
    <div id="iarev-st" aria-live="polite"></div>`, '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri iab" data-act="iaRevFes">Revisa</button>');
}
function iaRevDocsHtml(ds) {
  const tots = [...ds.map(({ f }) => ({ id: f.id, nom: f.nom, carp: f.carpeta })), ...IAREV.nous.map((x, i) => ({ id: 'nou' + i, nom: x.name, carp: 'Nou (es desarà a 01 Projecte i plànols)' }))];
  if (!tots.length) return '<div class="empty" style="padding:12px">Aquesta obra no té cap PDF als documents. Afegeix-ne un.</div>';
  return tots.map((x) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:4px 0"><input type="checkbox" data-iarevdoc="${esc(x.id)}" ${IAREV.docs.includes(x.id) || x.id.startsWith('nou') ? 'checked' : ''}><span>${esc(x.nom)}<span class="small muted" style="display:block">${esc(x.carp || '')}</span></span></label>`).join('');
}
async function iaRevFes(b) {
  if (IAREV.fent) return;
  const oid = IAREV.obra, o = obra(oid) || {}, st = $('#iarev-st');
  const triats = [...document.querySelectorAll('[data-iarevdoc]')].filter((x) => x.checked).map((x) => x.dataset.iarevdoc);
  if (!triats.length) { toast('Tria almenys el plec.'); return; }
  if (triats.length > 6) { toast('Com a màxim 6 documents per revisió.'); return; }
  IAREV.fent = true; b.disabled = true;
  const pas = (t) => { st.innerHTML = `<div class="iawait">${esc(t)}</div>`; };
  try {
    const docs = [], noms = [];
    for (const id of triats) {
      if (id.startsWith('nou')) {
        const file = IAREV.nous[+id.slice(3)]; pas(`Pujant ${file.name}…`);
        const fid = newId('f'), r = await ASSETS.upload(file, { type: OKT[fext(file.name)] || file.type });
        await save('fitxers', fid, { nom: file.name, owner: oid, carpeta: CARP_OBRA[0], etiquetes: 'revisió amidaments', versions: [{ asset: r.id, nom: file.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] });
        docs.push(await IA.doc(file, file.name)); noms.push({ id: fid, nom: file.name });
      } else { const f = S.fitxers.find((x) => x.id === id); pas(`Preparant ${f.nom}…`); docs.push(await IA.docFitxer(id)); noms.push({ id, nom: f.nom }); }
    }
    const ps = S.partides.filter((p) => p.obraId === oid).sort((a, b) => String(a.codi).localeCompare(String(b.codi), 'ca', { numeric: true }));
    pas(`Claude està comparant ${ps.length} partides amb ${docs.length} document${docs.length > 1 ? 's' : ''}… Pot trigar uns minuts: pots seguir treballant en una altra pestanya.`);
    const r = await IA.crida('amidaments', { obra: `${o.codi || ''} ${o.nom || ''}`.trim(), documents: docs,
      partides: ps.map((p) => ({ id: p.id, codi: p.codi || '', capitol: p.capitol || '', descripcio: String(p.descripcio || '').slice(0, 1200), unitat: p.unitat || '', amidament: +p.amidament || 0, preuVenda: +p.preuVenda || 0 })) });
    const id = newId('rv'), rec = { obraId: oid, data: new Date().toISOString(), per: (ME && ME.name) || '', docs: noms, resum: r.resum || '', incidencies: r.incidencies || [], dubtes: r.dubtes || [], fetes: {} };
    await save('revisions', id, rec);
    logA(`Revisió d'amidaments amb IA de ${obraTxt(oid)}: ${rec.incidencies.length} incidències`);
    IAREV.fent = false; iaRevVeu(id, rec);
  } catch (x) { console.error(x); IAREV.fent = false; b.disabled = false; st.innerHTML = `<p style="color:var(--bad)">${esc(x.msg || 'No s\'ha pogut fer la revisió.')}</p>`; }
}
function iaRevVeu(id, rec) {
  const r = rec || S.revisions.find((x) => x.id === id); if (!r) return;
  const inc = (r.incidencies || []).map((x, i) => ({ x, i })), ord = { alta: 0, mitjana: 1, baixa: 2 };
  inc.sort((a, b) => (ord[a.x.gravetat] ?? 3) - (ord[b.x.gravetat] ?? 3));
  const pt = (x) => { const p = x.partidaId && S.partides.find((y) => y.id === x.partidaId); return p ? `<a href="#" data-act="edit" data-mk="partides" data-id="${esc(p.id)}">${esc(p.codi || '')}</a>` : x.codi ? esc(x.codi) : ''; };
  drawer('Revisió d\'amidaments', `<div class="small" style="margin-bottom:8px">${fmtD(String(r.data).slice(0, 10))} · ${esc(obraTxt(r.obraId))} · ${esc((r.docs || []).map((x) => x.nom).join(', '))}</div>
    ${r.resum ? `<div class="ianota" style="margin-bottom:10px">${esc(r.resum)}</div>` : ''}
    ${inc.length ? inc.map(({ x, i }) => `<div class="iainc ${(r.fetes || {})[i] ? 'fet' : ''}"><h4>${IA.gp(x.gravetat)}<span class="pill t-info">${esc(IA_TIPUS[x.tipus] || x.tipus)}</span>${pt(x)} ${esc(x.titol || '')}</h4>
      <p>${esc(x.detall || '')}</p>${x.amidamentProposat != null ? `<p>Amidament que en surt: <b>${fmtN(x.amidamentProposat)}</b></p>` : ''}${x.impacteEur != null ? `<p>Efecte aproximat: <b>${fmtM(x.impacteEur)}</b></p>` : ''}${x.accio ? `<p><b>Què fer:</b> ${esc(x.accio)}</p>` : ''}
      ${x.referencia ? `<div class="ref">On surt: ${esc(x.referencia)}</div>` : ''}
      ${CANWRITE ? `<label class="small" style="display:flex;gap:6px;align-items:center;margin-top:4px"><input type="checkbox" data-iarevfet="${esc(r.id || id)}" data-i="${i}" ${(r.fetes || {})[i] ? 'checked' : ''}>Revisada</label>` : ''}</div>`).join('') : '<div class="empty">No s\'ha trobat cap incidència.</div>'}
    ${(r.dubtes || []).length ? `<h4>Dubtes de la IA</h4><ul class="small">${r.dubtes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <p class="small muted">Revisió feta amb IA: comprova cada punt al document abans de prendre decisions.</p>`, `<span class="sp"></span><button class="btn" data-act="iaRevImp" data-id="${esc(r.id || id)}">Imprimeix</button><button class="btn pri" data-act="close">Tanca</button>`);
}
function iaRevImp(id) {
  const r = S.revisions.find((x) => x.id === id); if (!r) return;
  const w = window.open('', '_blank'); if (!w) { toast('El navegador ha bloquejat la finestra nova.'); return; }
  w.document.write(`<!doctype html><html lang="ca"><meta charset="utf-8"><title>Revisió d'amidaments</title><style>body{font:10.5pt/1.45 system-ui,sans-serif;max-width:820px;margin:24px auto;padding:0 18px}h1{font-size:17pt}article{border-top:1px solid #999;padding:6px 0;break-inside:avoid}h2{font-size:11.5pt;margin:0 0 3px}p{margin:2px 0}.m{color:#555;font-size:9.5pt}@media print{button{display:none}}</style>
  <button onclick="print()">Imprimeix o desa en PDF</button><h1>Revisió d'amidaments · ${esc(obraTxt(r.obraId))}</h1><p class="m">${fmtD(String(r.data).slice(0, 10))} · ${esc((r.docs || []).map((x) => x.nom).join(', '))}</p><p>${esc(r.resum || '')}</p>
  ${(r.incidencies || []).map((x, i) => `<article><h2>[${esc(x.gravetat)}] ${esc(IA_TIPUS[x.tipus] || x.tipus)} · ${esc(x.codi || '')} ${esc(x.titol || '')}${(r.fetes || {})[i] ? ' ✓' : ''}</h2><p>${esc(x.detall || '')}</p>${x.accio ? `<p><b>Què fer:</b> ${esc(x.accio)}</p>` : ''}<p class="m">${esc(x.referencia || '')}${x.impacteEur != null ? ' · efecte ' + fmtM(x.impacteEur) : ''}</p></article>`).join('')}</html>`);
  w.document.close();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'iaRevNova') iaRevNova(a.dataset.id);
  else if (t === 'iaRevVeu') iaRevVeu(a.dataset.id);
  else if (t === 'iaRevFes') iaRevFes(a);
  else if (t === 'iaRevImp') iaRevImp(a.dataset.id);
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'iarev-f') { IAREV.docs = [...document.querySelectorAll('[data-iarevdoc]')].filter((x) => x.checked && !x.dataset.iarevdoc.startsWith('nou')).map((x) => x.dataset.iarevdoc); IAREV.nous.push(...el.files); $('#iarev-docs').innerHTML = iaRevDocsHtml(iaDocsObra(IAREV.obra)); }
  else if (el.dataset.iarevfet) {
    const r = S.revisions.find((x) => x.id === el.dataset.iarevfet); if (!r) return;
    const { id, ...v } = r, fetes = { ...(r.fetes || {}) }; if (el.checked) fetes[el.dataset.i] = true; else delete fetes[el.dataset.i];
    el.closest('.iainc').classList.toggle('fet', el.checked);
    try { await save('revisions', r.id, { ...v, fetes }); } catch (x) { el.checked = !el.checked; }
  }
});

/* =====================================================================
   3) Foto o nota de veu → parts de treball i diari
   ===================================================================== */
const IAP = { fotos: [], res: null, oid: '', data: '', rec: null, fent: false };
const iaOficis = () => (M.parts.camps.find((f) => f.k === 'ofici') || { o: [] }).o;
const iaPersones = () => S.personal.filter((p) => p.estat !== 'Inactiu').sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca'));
const iaParla = () => window.SpeechRecognition || window.webkitSpeechRecognition;
function iaPartObre(oid, data) {
  Object.assign(IAP, { fotos: [], res: null, oid: oid || '', data: data || today(), fent: false });
  drawer('Part de treball amb IA', `<div class="fgrid" style="grid-template-columns:1fr 1fr"><div class="fld"><label for="iap-obra">Obra</label><select id="iap-obra"><option value="">— Que la IA la reconegui —</option>${obraOpts(IAP.oid)}</select></div>
    <div class="fld"><label for="iap-data">Data</label><input type="date" id="iap-data" value="${esc(IAP.data)}"></div>
    <div class="fld w"><label for="iap-text">Explica-ho com ho diries per telèfon</label><textarea id="iap-text" rows="5" placeholder="Avui a la façana de Gran Via hem estat en Joan i en Pere tot el dia repicant la planta tercera, 8 hores cadascú. L'Ahmed de 8 a 13 fent fons. Ha plogut a la tarda. Han portat 20 sacs de morter…"></textarea></div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0">${iaParla() ? '<button class="btn sm iamic" type="button" data-act="iapMic">🎤 Dicta</button>' : '<span class="small muted">Per dictar, fes servir el micròfon del teclat del mòbil.</span>'}
    <label class="btn sm" for="iap-f" style="color:inherit">📷 Fotos o full de parts</label><input type="file" id="iap-f" accept="image/*,.pdf" capture="environment" multiple hidden></div>
    <div id="iap-fotos" class="small"></div><div id="iap-res" aria-live="polite"></div>`,
  '<span class="sp"></span><button class="btn" data-act="close">Tanca</button><button class="btn pri iab" data-act="iapFes">Interpreta</button>');
}
const iapFotosPinta = () => { const el = $('#iap-fotos'); if (el) el.innerHTML = IAP.fotos.map((f, i) => `<span class="pill t-neu" style="margin:2px">${esc(f.name)} <button type="button" class="ok" style="border:0;background:none;cursor:pointer" data-act="iapTreu" data-i="${i}" aria-label="Treu">×</button></span>`).join(''); };
let IAMIC = null;
function iapMic(b) {
  if (IAMIC) { IAMIC.stop(); return; }
  const R = iaParla(); if (!R) return;
  const rec = new R(); rec.lang = 'ca-ES'; rec.continuous = true; rec.interimResults = true;
  const ta = $('#iap-text'), base = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
  let fixat = '';
  rec.onresult = (ev) => { let prov = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const t = ev.results[i][0].transcript; if (ev.results[i].isFinal) fixat += t + ' '; else prov += t; } ta.value = base + fixat + prov; };
  rec.onend = () => { IAMIC = null; b.classList.remove('on'); b.textContent = '🎤 Dicta'; };
  rec.onerror = (ev) => { if (ev.error === 'not-allowed') toast('Cal donar permís al micròfon.'); };
  rec.start(); IAMIC = rec; b.classList.add('on'); b.textContent = '■ Atura el dictat';
}
async function iapFes(b) {
  if (IAP.fent) return;
  const text = $('#iap-text').value.trim(); IAP.oid = $('#iap-obra').value; IAP.data = $('#iap-data').value || today();
  if (!text && !IAP.fotos.length) { toast('Escriu, dicta o afegeix alguna foto.'); return; }
  if (IAMIC) IAMIC.stop();
  IAP.fent = true; b.disabled = true; $('#iap-res').innerHTML = '<div class="iawait">Claude està preparant els parts…</div>';
  try {
    const docs = []; for (const f of IAP.fotos) docs.push(await IA.doc(f, f.name));
    const obs = S.obres.filter((o) => !['Tancada', 'Perduda', 'Anul·lada'].includes(o.estat)).map((o) => ({ id: o.id, codi: o.codi || '', nom: o.nom || '', adreca: o.adreca || o.municipi || '' }));
    const r = await IA.crida('part', { text, documents: docs, data: IAP.data, obraId: IAP.oid || null, obres: obs, personal: iaPersones().map((p) => ({ id: p.id, nom: p.nom, categoria: p.categoria || p.rol || '' })), oficis: iaOficis() });
    IAP.res = r; if (!IAP.oid && r.obraId && obra(r.obraId)) { IAP.oid = r.obraId; $('#iap-obra').value = r.obraId; }
    if (r.data && /^\d{4}-\d{2}-\d{2}$/.test(r.data) && r.data !== IAP.data && !text.includes(IAP.data)) { IAP.data = r.data; $('#iap-data').value = r.data; }
    iapPintaRes();
  } catch (x) { console.error(x); $('#iap-res').innerHTML = `<p style="color:var(--bad)">${esc(x.msg || 'La IA no ho ha pogut interpretar.')}</p>`; }
  IAP.fent = false; b.disabled = false;
}
function iapPintaRes() {
  const r = IAP.res, ps = r.parts || [], di = r.diari || {}, pers = iaPersones(), of = iaOficis();
  const pOpts = (sel) => `<option value="">— Sense fitxa —</option>${pers.map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.nom)}</option>`).join('')}`;
  const ar = (k, l) => `<div class="fld w"><label>${l}</label><textarea data-iapd="${k}" rows="2">${esc(di[k] || '')}</textarea></div>`;
  $('#iap-res').innerHTML = `<h4 style="margin:12px 0 4px">Parts de treball (${ps.length})</h4>
  ${ps.length ? `<div class="tw"><table class="iapt"><thead><tr><th></th><th>Persona</th><th>Ofici</th><th class="num">Hores</th><th>Feina</th></tr></thead><tbody>${ps.map((p, i) => `<tr style="cursor:default" data-iapr="${i}"><td><input type="checkbox" data-iapk="on" checked aria-label="Inclou"></td>
    <td><select data-iapk="personaId">${pOpts(p.personaId && pers.some((x) => x.id === p.personaId) ? p.personaId : '')}</select><input data-iapk="treballador" value="${esc(p.treballador || '')}" aria-label="Nom" style="margin-top:2px"></td>
    <td><select data-iapk="ofici"><option value=""></option>${of.map((o) => `<option ${o === p.ofici ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></td>
    <td><input data-iapk="hores" inputmode="decimal" value="${p.hores ?? ''}" style="width:60px"></td><td><input data-iapk="feina" value="${esc(p.feina || '')}"></td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">No s\'hi ha trobat cap persona amb hores.</p>'}
  <h4 style="margin:12px 0 4px">Diari d'obra</h4>
  <div class="fgrid" style="grid-template-columns:1fr 1fr"><div class="fld"><label>Temps</label><select data-iapd="temps"><option value=""></option>${DI_TEMPS.map((x) => `<option ${x === di.temps ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
  <div class="fld"><label>Jornada</label><select data-iapd="jornada"><option value=""></option>${DI_JORN.map((x) => `<option ${x === di.jornada ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
  ${ar('feina', 'Feina feta')}${ar('subcontractes', 'Subcontractes presents')}${ar('materials', 'Material i albarans rebuts')}${ar('visites', 'Visites i ordres de la DF')}${ar('incidencies', 'Incidències i riscos')}</div>
  ${(r.dubtes || []).length ? `<div class="ianota"><b>Dubtes:</b> ${r.dubtes.map(esc).join(' · ')}</div>` : ''}
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${CANWRITE ? `${ps.length ? '<button class="btn pri" data-act="iapParts">Crea els parts marcats</button>' : ''}<button class="btn" data-act="iapDiari">Desa al diari${IAP.fotos.some((f) => /^image\//.test(f.type)) ? ' (amb les fotos)' : ''}</button>` : ''}</div>`;
}
async function iapParts(b) {
  const oid = $('#iap-obra').value, data = $('#iap-data').value;
  if (!oid) { toast('Tria l\'obra.'); return; } if (!data) { toast('Tria la data.'); return; }
  const files = [...document.querySelectorAll('tr[data-iapr]')].filter((tr) => tr.querySelector('[data-iapk=on]').checked).map((tr) => {
    const g = (k) => tr.querySelector(`[data-iapk=${k}]`).value, pid = g('personaId'), pers = pid && S.personal.find((p) => p.id === pid);
    return { id: newId('pa'), dades: { data, obraId: oid, treballador: (pers && pers.nom) || g('treballador').trim(), personaId: pid || '', ofici: g('ofici'), hores: +String(g('hores')).replace(',', '.') || 0, preuHora: (pers && +pers.costHora) || '', dietes: '', desplacament: '', feina: g('feina').trim(), origen: 'IA' } };
  }).filter((x) => x.dades.treballador);
  if (!files.length) { toast('No hi ha cap part marcat.'); return; }
  const dup = files.filter((x) => S.parts.some((p) => p.obraId === oid && p.data === data && ((x.dades.personaId && p.personaId === x.dades.personaId) || IA.net(p.treballador) === IA.net(x.dades.treballador))));
  if (dup.length && !b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = `${dup.length} ja tenen part aquest dia: crea'ls igualment`; return; }
  b.disabled = true;
  try { await creaMolts('parts', files); } catch (x) { b.disabled = false; return; }
  logA(`${files.length} parts de treball creats amb IA a ${obraTxt(oid)} (${fmtD(data)})`); toast(`${files.length} parts creats.`);
  b.textContent = 'Parts creats ✓';
}
async function iapDiari(b) {
  const oid = $('#iap-obra').value, data = $('#iap-data').value;
  if (!oid) { toast('Tria l\'obra.'); return; }
  const v = {}; document.querySelectorAll('[data-iapd]').forEach((el) => { v[el.dataset.iapd] = el.value.trim(); });
  b.disabled = true;
  const fotos = [];
  if (ASSETS) for (const file of IAP.fotos.filter((f) => /^image\/(png|jpeg|gif|webp)$/.test(f.type) && f.size <= 20 * 1048576)) {
    try { const r = await ASSETS.upload(file, { type: file.type }), fid = newId('f'); await save('fitxers', fid, { nom: `Diari ${data} · ${file.name}`, owner: oid, carpeta: CARP_OBRA[5], etiquetes: 'diari d\'obra', versions: [{ asset: r.id, nom: file.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] }); fotos.push(fid); } catch (x) { toast(`No s'ha pogut pujar «${file.name}».`); }
  }
  const ps = S.parts.filter((p) => p.obraId === oid && p.data === data), ex = S.diari.find((x) => x.obraId === oid && x.data === data);
  const uneix = (a, c) => [String(a || '').trim(), String(c || '').trim()].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join('\n');
  const rec = ex ? { ...ex } : { data, obraId: oid, autor: (ME && ME.name) || '' };
  delete rec.id;
  ['feina', 'subcontractes', 'materials', 'visites', 'incidencies'].forEach((k) => { rec[k] = uneix(rec[k], v[k]); });
  if (v.temps && !rec.temps) rec.temps = v.temps; if (v.jornada && !rec.jornada) rec.jornada = v.jornada;
  if (ps.length) { rec.personal = new Set(ps.map((p) => String(p.personaId || p.treballador || '').toLowerCase())).size; rec.hores = Math.round(sum(ps, (p) => +p.hores) * 100) / 100; }
  rec.fotos = [...(rec.fotos || []), ...fotos];
  const id = ex ? ex.id : newId('di');
  try { await save('diari', id, rec); } catch (x) { b.disabled = false; return; }
  logA(`Diari d'obra ${ex ? 'completat' : 'creat'} amb IA: ${obraTxt(oid)} (${fmtD(data)})`); toast(ex ? 'Afegit al diari d\'aquest dia.' : 'Diari desat.');
  b.textContent = 'Desat al diari ✓';
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'iaPart') { e.preventDefault(); iaPartObre(a.dataset.id || (mv(a.dataset.mk || 'parts') || {}).obra || '', a.dataset.data); }
  else if (t === 'iapMic') iapMic(a);
  else if (t === 'iapFes') iapFes(a);
  else if (t === 'iapTreu') { IAP.fotos.splice(+a.dataset.i, 1); iapFotosPinta(); }
  else if (t === 'iapParts') iapParts(a);
  else if (t === 'iapDiari') iapDiari(a);
});
document.addEventListener('change', (e) => { if (e.target.id === 'iap-f') { IAP.fotos.push(...[...e.target.files].slice(0, 8 - IAP.fotos.length)); e.target.value = ''; iapFotosPinta(); } });

/* =====================================================================
   4) Resum setmanal de desviacions
   ===================================================================== */
const iaDilluns = (d = today()) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
function iaDadesSetmana() {
  const t = today(), des = addDays(-6), pDes = addDays(-13), pFins = addDays(-7), r = IA.r2, pc = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 10);
  const obs = S.obres.filter((o) => ['En execució', 'Preparació', 'Aturada', 'Recepció provisional'].includes(o.estat));
  return { avui: t, obres: obs.map((o) => {
    const k = ctlObra(o.id), e = econ(o.id), hs = (a, b) => S.parts.filter((p) => p.obraId === o.id && p.data >= a && p.data <= b);
    const pw = hs(des, t), pp = hs(pDes, pFins);
    const top = k.cs.filter((x) => x.c.desv != null && Math.abs(x.c.desv) > 1).sort((a, b) => Math.abs(b.c.desv) - Math.abs(a.c.desv)).slice(0, 6)
      .map((x) => ({ codi: x.p.codi || '', descripcio: String(x.p.descripcio || '').slice(0, 120), desviacioEur: r(x.c.desv), executatPct: r(x.c.pct), costReal: r(costRealDe(x.p)), costGuanyat: r(x.c.costGuanyat) }));
    return { obraId: o.id, codi: o.codi || '', nom: o.nom || '', estat: o.estat, cap: o.cap || '', contracteVigent: r(e.vigent), vendaPartides: r(k.venda), costPrevist: r(k.costPrev), costImputat: r(k.costImp),
      desviacioCost: r(k.desv), costFinalPrevist: r(k.eac), margePrevistPct: pc(k.margePrev), margeFinalPrevistPct: pc(k.marge), margeNetActualPct: pc(e.netPct),
      produitPendentDeCertificar: r(k.pendCert), partidesSenseCostImputat: k.untracked, avancPct: r(avancObra(o.id) || 0),
      horesSetmana: r(sum(pw, (p) => +p.hores)), costPartsSetmana: r(sum(pw, costPart)), horesSetmanaAnterior: r(sum(pp, (p) => +p.hores)),
      diarisSetmana: S.diari.filter((x) => x.obraId === o.id && x.data >= des && x.data <= t).length, incidenciesDiari: S.diari.filter((x) => x.obraId === o.id && x.data >= des && String(x.incidencies || '').trim()).map((x) => String(x.incidencies).slice(0, 200)),
      tasquesFora: S.tasques.filter((x) => x.obraId === o.id && x.estat !== 'Feta' && (x.fi || x.limit) && (x.fi || x.limit) < t).length,
      comandesPerAprovar: S.comandes.filter((x) => x.obraId === o.id && x.estat === 'Sol·licitada').length, desviacionsPartides: top };
  }) };
}
async function iaSetmana(b) {
  if (b) b.disabled = true; const st = $('#iaset-st'); if (st) st.innerHTML = '<div class="iawait">Claude està repassant les obres…</div>';
  try {
    const t = today(), dades = iaDadesSetmana();
    if (!dades.obres.length) throw IA.err('No hi ha obres actives.');
    const r = await IA.crida('setmana', { des: addDays(-6), fins: t, dades });
    await save('resums', 'set-' + iaDilluns(t), { tipus: 'setmana', des: addDays(-6), fins: t, data: new Date().toISOString(), per: (ME && ME.name) || '', ...r });
    logA('Resum setmanal de desviacions generat amb IA');
  } catch (x) { console.error(x); if (st) st.innerHTML = `<p style="color:var(--bad)">${esc(x.msg || 'No s\'ha pogut fer el resum.')}</p>`; if (b) b.disabled = false; }
}
function iaSetmanaHtml() {
  const r = S.resums.filter((x) => x.tipus === 'setmana').sort((a, b) => String(b.data).localeCompare(String(a.data)))[0], aquesta = r && r.id === 'set-' + iaDilluns();
  if (!r && !CANWRITE) return '';
  return `<section class="panel" style="margin-bottom:14px"><h2>Resum setmanal de desviacions<span class="sp"></span>${r ? `<span class="small">${fmtD(r.des)} – ${fmtD(r.fins)}</span>` : ''}${CANWRITE && !LOCAL ? `<button class="btn sm iab" data-act="iaSetmana">${aquesta ? 'Actualitza' : 'Fes el resum d\'aquesta setmana'}</button>` : ''}</h2><div class="pb">
  ${r ? `<p style="margin:0 0 8px;font-weight:600">${esc(r.titular || '')}</p><ul class="iaset" style="margin:0;padding-left:18px">${(r.punts || []).map((x) => `<li>${IA.gp(x.gravetat)} ${x.obraId && obra(x.obraId) ? `<a href="#obra-${esc(x.obraId)}">${esc(x.obra)}</a>` : esc(x.obra || '')}: ${esc(x.fet)}${x.accio ? ` <span class="muted">→ ${esc(x.accio)}</span>` : ''}</li>`).join('')}</ul>
    ${(r.bones || []).length ? `<div class="small" style="margin-top:8px"><b>Va bé:</b> ${r.bones.map(esc).join(' · ')}</div>` : ''}${aquesta ? '' : '<div class="small muted" style="margin-top:6px">És el resum de la setmana passada.</div>'}`
    : '<div class="small">Claude repassa cost, marge, hores, partides i diari de totes les obres actives i et diu on hi ha desviacions i què fer.</div>'}<div id="iaset-st" aria-live="polite"></div></div></section>`;
}
{
  const _dashIA = dashHtml;
  dashHtml = function () { const h = _dashIA(); try { const x = iaSetmanaHtml(), i = h.indexOf('<div class="kpis">'); return i < 0 ? x + h : h.slice(0, i) + x + h.slice(i); } catch (e) { console.error(e); return h; } };
}
document.addEventListener('click', (e) => { const a = e.target.closest('[data-act="iaSetmana"]'); if (a) iaSetmana(a); });

/* ---------- Botons a les llistes ---------- */
{
  const _listIA = listPage;
  listPage = function (mk) {
    const h = _listIA(mk);
    if ((mk === 'parts' || mk === 'diari') && CANWRITE && !LOCAL) return h.replace('<span class="sp"></span>', `<span class="sp"></span><button class="btn iab" data-act="iaPart" data-mk="${mk}">Part amb IA (foto o veu)</button>`);
    return h;
  };
  const _lhIA = listHtml;
  listHtml = function (mk, fo) {
    const h = _lhIA(mk, fo);
    if (!fo) return h;
    if (mk === 'partides') return iaRevPanel(fo) + h;
    if ((mk === 'parts' || mk === 'diari') && CANWRITE && !LOCAL) return `<div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button class="btn sm iab" data-act="iaPart" data-id="${esc(fo)}">Part amb IA (foto o veu)</button></div>` + h;
    return h;
  };
}
