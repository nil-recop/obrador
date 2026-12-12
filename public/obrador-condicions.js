/* Condicions fiscals i de cobrament/pagament de cada obra.
   A la fitxa de l'obra es marca com es cobra del client (IVA, ISP, exempta, retenció de garantia, forma i termini de cobrament, dies fixos de pagament)
   i com es paga als subcontractes i proveïdors d'aquesta obra. Aquests valors s'apliquen per defecte a certificacions, factures emeses,
   cobraments, factures rebudes, proformes i a la previsió de tresoreria. Tots els camps són opcionals: una obra sense res marcat es
   comporta com abans (IVA 21%, venciment a 30 dies, terminis generals de Tresoreria). */
const CO_ISP = 'ISP (inversió del subjecte passiu)';
const CO_IVA = ['21%', '10%', '4%', CO_ISP, 'Exempta'];
(() => {
  // Mateixa llista de tipus d'IVA a tot arreu (sense treure'n cap dels que ja hi havia)
  const posa = (l) => { if (l) l.splice(0, l.length, ...CO_IVA); };
  posa((M.factures.camps.find((f) => f.k === 'iva') || {}).o);
  if (typeof FE_IVA !== 'undefined') posa(FE_IVA);
  const c = M.obres.camps, treu = (k) => { const i = c.findIndex((f) => f.k === k); return i < 0 ? null : c.splice(i, 1)[0]; };
  const iva = treu('certIva') || { k: 'certIva', tp: 'sel' }, ret = treu('retGarantia') || { k: 'retGarantia', tp: 'pct' };
  Object.assign(iva, { l: 'IVA al client (certificacions i factures)', o: CO_IVA });
  Object.assign(ret, { l: 'Retenció de garantia del client (%)' });
  const formes = (typeof FE_FORMES !== 'undefined' ? FE_FORMES : ['Transferència', 'Confirming', 'Pagaré', 'Domiciliació', 'Xec', 'Altres']).map((x) => [x, x]);
  const i = c.findIndex((f) => f.k === 'certRol'), pos = i < 0 ? c.length : i + 1;
  c.splice(pos, 0,
    { k: 'sepCob', l: 'Cobrament del client', tp: 'sep' },
    iva, ret,
    { k: 'garMesos', l: 'Retorn de la garantia (mesos des de la fi de l\'obra)', tp: 'num' },
    { k: 'cobForma', l: 'Forma de cobrament', tp: 'opc', o: [['', '— Sense especificar —'], ...formes] },
    { k: 'cobDies', l: 'Termini de cobrament (dies des de la factura)', tp: 'num', ph: '30' },
    { k: 'cobDia', l: 'Dies fixos de pagament del client', tp: 'text', ph: 'p. ex. 25 o 10, 25' },
    { k: 'cobNotes', l: 'Altres condicions de cobrament', tp: 'text', w: 1, ph: 'Pagaré a 90 dies des de la conformitat de la certificació' },
    { k: 'sepPag', l: 'Pagaments a subcontractes i proveïdors d\'aquesta obra', tp: 'sep' },
    { k: 'pagIvaSub', l: 'IVA de les factures de subcontractes', tp: 'opc', o: [['', 'ISP (per defecte en obra)'], ...CO_IVA.filter((x) => x !== CO_ISP).map((x) => [x, x])] },
    { k: 'pagRetSub', l: 'Retenció de garantia als subcontractes (%)', tp: 'pct' },
    { k: 'pagForma', l: 'Forma de pagament', tp: 'opc', o: [['', '— Sense especificar —'], ...formes] },
    { k: 'pagDies', l: 'Termini de pagament (dies des de la factura)', tp: 'num', ph: 'General de Tresoreria' },
    { k: 'pagDia', l: 'Dies fixos de pagament', tp: 'text', ph: 'p. ex. 25' },
    { k: 'pagNotes', l: 'Altres condicions de pagament', tp: 'text', w: 1 });
  // Factura rebuda: venciment del pagament
  const fc = M.factures.camps, d = fc.findIndex((f) => f.k === 'data');
  if (!fc.some((f) => f.k === 'venciment')) fc.splice(d < 0 ? fc.length : d + 1, 0, { k: 'venciment', l: 'Venciment del pagament', tp: 'date' });
  const s = document.createElement('style');
  s.textContent = '.co-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:0 24px;padding:4px 14px 12px}.co-g dl.meta{margin:0}.co-av{margin:0 14px 12px;padding:8px 10px;border:1px solid var(--warn);border-radius:6px;font-size:13px;background:color-mix(in srgb,var(--warn) 10%,transparent)}.co-nota{font-size:12.5px;color:var(--muted);margin-top:8px}';
  document.head.append(s);
})();

const _fieldCo = fieldHtml;
fieldHtml = function (f, v) {
  if (f.tp !== 'opc') return _fieldCo(f, v);
  const id = 'fld-' + f.k, o = f.o.some(([x]) => x === v) ? f.o : [[v, v], ...f.o];
  return `<div class="fld ${f.w ? 'w' : ''}"><label for="${id}">${esc(f.l)}</label><select id="${id}" name="${f.k}" ${CANWRITE ? '' : 'disabled'}>${o.map(([x, l]) => `<option value="${esc(x)}" ${x === (v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
};

/* ---------- Condicions resoltes d'una obra ---------- */
const coI = (n) => (+n).toLocaleString('ca-ES', { maximumFractionDigits: 2 });
const coN = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
function condObra(oid) {
  const o = (oid && obra(oid)) || {};
  return {
    o,
    cli: { iva: o.certIva || '21%', ret: coN(o.retGarantia), garMesos: coN(o.garMesos), forma: o.cobForma || '', dies: coN(o.cobDies), dia: o.cobDia || '', notes: o.cobNotes || '' },
    sub: { iva: o.pagIvaSub || CO_ISP, ret: coN(o.pagRetSub), forma: o.pagForma || '', dies: coN(o.pagDies), dia: o.pagDia || '', notes: o.pagNotes || '' }
  };
}
/* Data + dies; si hi ha dies fixos de pagament (p. ex. «10, 25»), el primer d'aquests dies a partir d'aquella data */
function coVenc(data, dies, dia) {
  if (!/^\d{4}-\d\d-\d\d$/.test(String(data || ''))) return '';
  const d = diesMes(data, +dies || 0), ds = String(dia || '').split(/[^\d]+/).map(Number).filter((n) => n >= 1 && n <= 31).sort((a, b) => a - b);
  if (!ds.length) return d;
  let y = +d.slice(0, 4), m = +d.slice(5, 7) - 1;
  const fi = (yy, mm) => new Date(yy, mm + 1, 0).getDate(), fmt = (yy, mm, dd) => `${yy}-${String(mm + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  for (let k = 0; k < 2; k++) {
    for (const n of ds) { const x = fmt(y, m, Math.min(n, fi(y, m))); if (x >= d) return x; }
    m++; if (m > 11) { m = 0; y++; }
  }
  return d;
}
const coDiesCli = (oid) => condObra(oid).cli.dies ?? 30;
const coVencCli = (oid, data) => { const c = condObra(oid).cli; return coVenc(data, c.dies ?? 30, c.dia); };
const coVencPag = (oid, data, dp) => { const c = condObra(oid).sub; return coVenc(data, c.dies ?? dp, c.dia); };
const coForma = (oid) => condObra(oid).cli.forma || 'Transferència';
const coIvaTxt = (iva) => (/^ISP/.test(iva || '') ? 'ISP (sense IVA repercutit)' : /^Exempt/.test(iva || '') ? 'Exempta d\'IVA' : 'IVA ' + (iva || '21%'));
function coTermTxt(c, gen) {
  const t = [c.forma, c.dies != null ? `a ${coI(c.dies)} dies de la factura` : gen ? `a ${gen} dies (per defecte)` : ''].filter(Boolean).join(' ') + (c.dia ? `, dies de pagament ${c.dia}` : '');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}
function coResumCli(oid) {
  const c = condObra(oid).cli;
  return [coIvaTxt(c.iva), c.ret ? `retenció de garantia ${coI(c.ret)}%` : '', coTermTxt(c, 30), c.notes].filter(Boolean).join(' · ');
}
/* Text per a les proformes a subcontractes */
function coPagamentTxt(oid) {
  const c = condObra(oid).sub, t = coTermTxt(c);
  return [t, c.notes].filter(Boolean).join('. ');
}
/* Valors per defecte d'una factura o proforma de proveïdor d'aquesta obra */
function coDefPag(oid, tipus) {
  const c = condObra(oid).sub, sub = tipus === 'Subcontracta';
  return { iva: sub ? c.iva : '21%', retencio: sub && c.ret != null ? c.ret : null, sub };
}

/* Tresoreria: cobrament previst d'una certificació encara sense factura (base + IVA − garantia, pel termini de l'obra) */
function coCobCert(c, dc) {
  const x = condObra(c.obraId).cli, base = certPer(c), iva = c.iva || x.iva, pct = /^(ISP|Exempt)/.test(iva) ? 0 : parseFloat(iva) || 0;
  return { d: coVenc(c.data || today(), x.dies ?? dc, x.dia), imp: base + base * pct / 100 - base * (x.ret || 0) / 100 };
}
/* Retorn previst de la garantia d'una factura emesa: fi de l'obra (o data de factura) + mesos de garantia */
function coVencGar(f) {
  const x = condObra(f.obraId), m = x.cli.garMesos, b = x.o.fi || f.data; if (m == null || !b) return '';
  const d = new Date(b + 'T12:00:00'); d.setMonth(d.getMonth() + m); return d.toISOString().slice(0, 10);
}

/* ---------- Panell a la pàgina general de l'obra ---------- */
function coPanel(id) {
  const x = condObra(id), o = x.o, e = cfgEmp(), dp = +e.diesPagament || 60, ex = today();
  const dd = (l, v) => `<dt>${l}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`;
  const av = [];
  if (o.certRol === 'Subcontractista' && !/^ISP/.test(x.cli.iva)) av.push('Hi sou com a subcontractista: en obres d\'urbanització, construcció o rehabilitació d\'edificis la factura al contractista principal normalment va amb inversió del subjecte passiu (ISP).');
  if (o.certRol !== 'Subcontractista' && /^ISP/.test(x.cli.iva)) av.push('Hi sou com a contractista principal amb ISP al client: amb el promotor normalment no s\'aplica ISP. Reviseu-ho amb l\'assessoria.');
  if (/^Exempt/.test(x.cli.iva) && !x.cli.notes) av.push('Factures exemptes d\'IVA: indiqueu el motiu de l\'exempció a «Altres condicions de cobrament» perquè consti a les factures.');
  const garTx = x.cli.ret ? `${coI(x.cli.ret)}%${x.cli.garMesos != null ? ` · es retorna ${coI(x.cli.garMesos)} mesos després de la fi de l'obra` : ''}` : '';
  return `<section class="panel" style="margin-bottom:16px"><h2>Condicions de cobrament i pagament<span class="sp"></span>${CANWRITE ? `<button class="btn sm" data-act="edit" data-mk="obres" data-id="${esc(id)}">Canvia-les</button>` : ''}</h2>
  ${av.map((a) => `<div class="co-av">${esc(a)}</div>`).join('')}
  <div class="co-g"><div><b>Amb el client</b><dl class="meta">
   ${dd('IVA', esc(coIvaTxt(x.cli.iva)) + (o.certIva ? '' : ' <span class="small">(per defecte)</span>'))}
   ${dd('Retenció de garantia', esc(garTx))}
   ${dd('Cobrament', esc(coTermTxt(x.cli, 30)))}
   ${x.cli.notes ? dd('Altres', esc(x.cli.notes)) : ''}
  </dl><div class="co-nota">Una factura feta avui venç el ${fmtD(coVencCli(id, ex))}.</div></div>
  <div><b>Amb subcontractes i proveïdors</b><dl class="meta">
   ${dd('IVA subcontractes', esc(coIvaTxt(x.sub.iva)) + (o.pagIvaSub ? '' : ' <span class="small">(per defecte)</span>'))}
   ${dd('IVA materials', 'IVA 21% <span class="small">(es pot canviar a cada factura)</span>')}
   ${dd('Retenció de garantia', x.sub.ret != null ? coI(x.sub.ret) + '%' : '')}
   ${dd('Pagament', esc(coTermTxt(x.sub, dp)))}
   ${x.sub.notes ? dd('Altres', esc(x.sub.notes)) : ''}
  </dl><div class="co-nota">Una factura rebuda avui venç el ${fmtD(coVencPag(id, ex, dp))}.</div></div></div>
  <div class="co-nota" style="padding:0 14px 12px;margin:0">S'apliquen per defecte a les certificacions, factures emeses, cobraments, factures rebudes, proformes i a la Tresoreria d'aquesta obra. A cada document es poden canviar.</div></section>`;
}
const _panelCo = econPanel;
econPanel = function (id) { return _panelCo(id) + coPanel(id); };

/* ---------- Factura rebuda: IVA, retenció i venciment segons l'obra ---------- */
function coFacRebuda(k) {
  const fm = $('#frm'); if (!fm || fm.dataset.mk !== 'factures') return;
  const e = fm.elements; if (!e.sentit || e.sentit.value !== 'Rebuda' || !e.obraId || !e.obraId.value) return;
  if (k === 'venciment') { fm.dataset.coV = '1'; return; }
  if (k === 'iva' || k === 'retencio') { fm.dataset.coI = '1'; return; }
  const oid = e.obraId.value, com = e.comandaId && e.comandaId.value && S.comandes.find((c) => c.id === e.comandaId.value);
  const tipus = com ? com.tipus : e.tipusDespesa ? e.tipusDespesa.value : '', nou = !fm.dataset.id;
  if (nou && !fm.dataset.coI && e.iva && (k == null || ['obraId', 'comandaId', 'tipusDespesa'].includes(k))) {
    const d = coDefPag(oid, tipus);
    if (d.sub || e.iva.value === fm.dataset.coIva) { e.iva.value = d.iva; fm.dataset.coIva = d.iva; }
    if (d.retencio != null && e.retencio) e.retencio.value = d.retencio;
  }
  if (e.venciment && e.data && e.data.value && !fm.dataset.coV && (nou || !e.venciment.value) && (k == null || ['obraId', 'data'].includes(k))) e.venciment.value = coVencPag(oid, e.data.value, +cfgEmp().diesPagament || 60);
  if (typeof calcF === 'function') calcF();
}
const _openCo = openForm;
openForm = function (mk, id, def) { _openCo(mk, id, def); if (mk === 'factures') coFacRebuda(null); };
document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest('#frm')) coFacRebuda(e.target.name); });

/* ---------- Proformes a subcontractes ---------- */
const _pfNovaCo = pfNova;
pfNova = function (def) { const d = _pfNovaCo(def); coPf(d, true); return d; };
function coPf(d, nova) {
  if (!d.obraId) return;
  const com = d.comandaId && S.comandes.find((c) => c.id === d.comandaId), x = coDefPag(d.obraId, com ? com.tipus : d.tipusDespesa);
  d.iva = x.iva; if (x.retencio != null) d.retencio = x.retencio; else if (!nova && !x.sub) d.retencio = '';
  const p = coPagamentTxt(d.obraId); if (p) d.pagament = p;
}
document.addEventListener('change', (e) => {
  const t = e.target; if (typeof PF === 'undefined' || !PF || PF.id || !t.dataset || !['obraId', 'comandaId', 'tipusDespesa'].includes(t.dataset.pf) || !t.closest('#drawerHost')) return;
  coPf(PF.d, false); pfPinta();
});
