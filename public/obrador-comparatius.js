/* Comparatius de compres per partida (model «Comparatiu de compres»).
   Cada comparatiu: les partides de l'obra que es contracten, una columna per proveïdor amb preu i import,
   PEC + baixa (preu de venda de la partida) i cost objectiu (cost previst de la partida).
   Total del comparatiu = subtotal + ajudes / altres conceptes (no van al contracte). Millora = 1 − (total + financers) ÷ cost objectiu.
   K adjudicat = PEC ÷ total adjudicat. K planificat = cost objectiu ÷ total adjudicat. Coeficient = PEC ÷ cost objectiu.
   Import adjudicat (el de la comanda) = subtotal del proveïdor, sense les ajudes. */
const CP_ESTATS = ['En curs', 'Adjudicat', 'Anul·lat'];
TONE['Anul·lat'] = 'bad';
M.ofertes = { t: 'Comparatius', s: 'comparatiu', pref: 'CMP', tit: 'nom', camps: [{ k: 'num', l: 'Núm.', tp: 'code', req: 1 }, { k: 'nom', l: 'Activitat', tp: 'text', req: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1 }], cols: [] };
(() => {
  NAV.forEach((g) => g.items.forEach((i) => { if (i[0] === 'ofertes') i[1] = 'Comparatius'; }));
  const s = document.createElement('style');
  s.textContent = `.cpt{table-layout:auto}.cpt td,.cpt th{padding:4px 5px;vertical-align:top}.cpt .ed{min-width:0;width:100%}.cpt td.best{background:color-mix(in srgb,var(--ok) 16%,transparent)}.cpt td.falta{background:color-mix(in srgb,var(--warn) 12%,transparent)}.cpt .l2{display:block;font-size:11.5px;color:var(--muted);text-align:right;white-space:nowrap}.cpt .desc{font-size:12.5px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.cpt tr.tot td{font-weight:600;border-top:1px solid var(--line)}.cpt tr.sec td{background:var(--bg);font-weight:600;font-size:12px}.cpt th.pv{min-width:92px}.cpt input[data-cpl=am],.cpt input[data-cpa=am]{min-width:80px}.cpt input[data-cpl=ut],.cpt input[data-cpa=ut]{min-width:42px}.cpt input[data-cpl=codi]{min-width:70px}textarea[data-cp=comentaris]{min-height:38px;height:38px}.cpcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:10px}.cpcard{border:1px solid var(--line);border-radius:6px;padding:10px;display:flex;flex-direction:column;gap:6px}.cpcard.adj{border-color:var(--ok);box-shadow:0 0 0 1px var(--ok)}.cpcard label{display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--muted)}.cpcard .duo{display:grid;grid-template-columns:1fr 1fr;gap:6px}.cpsel tr.cap td{font-weight:600;background:var(--bg)}.cpt td.dubte{background:color-mix(in srgb,#f59e0b 20%,transparent);box-shadow:inset 0 0 0 2px #f59e0b}.cpt td.novaof{box-shadow:inset 0 0 0 2px var(--accent)}.cpt .marca{display:flex;gap:4px;align-items:center;flex-wrap:wrap;font-size:11px;color:#b45309;margin-top:2px}.cpt td.novaof .marca{color:var(--accent)}.cpt .marca .ok{border:1px solid currentColor;background:none;color:inherit;border-radius:3px;font:inherit;font-size:10.5px;padding:0 4px;cursor:pointer}.cpavis{border:1px solid #f59e0b;background:color-mix(in srgb,#f59e0b 10%,transparent);border-radius:6px;padding:8px 10px;margin:0 14px 10px;font-size:13px}`;
  document.head.append(s);
})();

/* ---------- Càlculs ---------- */
const cpVal = (raw, preus) => {
  if (typeof raw === 'number') return { n: raw };
  if (raw == null || String(raw).trim() === '') return { buit: 1, n: null };
  const s = String(raw).replace(/€/g, '').trim();
  if (/^[=\d+\-.,\s(]/.test(s)) { const n = evalua(s, preus); return isNaN(n) ? { mal: 1, n: null } : { n }; }
  return { t: String(raw).trim(), n: null }; // «inclòs», «no inclòs»…
};
function cpCalc(d) {
  const L = d.linies || [], A = d.ajudes || [], P = d.prov || [];
  const r = { l: {}, a: {}, p: {}, pem: 0, obj: 0, mal: 0, falten: 0 };
  L.forEach((l) => { const am = evalua(l.am), pe = cpVal(l.pem), ob = cpVal(l.obj); if (isNaN(am) || pe.mal || ob.mal) r.mal++;
    const x = { am: isNaN(am) ? 0 : am, pem: r2((isNaN(am) ? 0 : am) * (pe.n || 0)), obj: r2((isNaN(am) ? 0 : am) * (ob.n || 0)), imp: {}, best: null };
    r.pem = r2(r.pem + x.pem); r.obj = r2(r.obj + x.obj); r.l[l.id] = x; });
  P.forEach((p) => {
    const t = { sub: 0, aj: 0, falten: 0 };
    L.forEach((l) => { const v = cpVal((p.pr || {})[l.id]); if (v.mal) r.mal++; if (v.buit) t.falten++; const i = v.n == null ? null : r2(r.l[l.id].am * v.n); r.l[l.id].imp[p.id] = { v, i }; if (i != null) t.sub = r2(t.sub + i); });
    A.forEach((a) => { const am = evalua(a.am), v = cpVal((p.ajv || {})[a.id], [{ codi: 'SUBTOTAL', preu: t.sub }]); if (v.mal || isNaN(am)) r.mal++; const i = v.n == null || isNaN(am) ? null : r2(am * v.n); (r.a[a.id] = r.a[a.id] || {})[p.id] = { v, i }; if (i != null) t.aj = r2(t.aj + i); });
    t.total = r2(t.sub + t.aj); t.fin = nv(p.fin) || 0; t.totFin = r2(t.total + t.fin); t.millora = r.obj ? 1 - t.totFin / r.obj : null;
    r.p[p.id] = t;
  });
  L.forEach((l) => { const xs = P.map((p) => r.l[l.id].imp[p.id]).filter((y) => y.i != null && y.i > 0); if (xs.length > 1) r.l[l.id].best = Math.min(...xs.map((y) => y.i)); });
  const tots = P.map((p) => r.p[p.id].totFin); r.millor = tots.length ? Math.min(...tots) : null;
  const adj = P.find((p) => p.id === d.adj); r.adj = adj || null;
  if (adj) { const t = r.p[adj.id]; r.impAdj = t.sub; r.totAdj = t.total; r.kAdj = t.total ? r.pem / t.total : null; r.kPlan = t.total ? r.obj / t.total : null; }
  r.coef = r.obj ? r.pem / r.obj : null;
  return r;
}
const cpPct = (x) => (x == null || !isFinite(x) ? '—' : fmtN(x * 100) + '%');
const cpTxtV = (v) => (v.t ? v.t : v.n == null ? '' : fmtN(v.n));

/* ---------- Llista ---------- */
function cpLlista(fo) {
  const st = mv('ofertes'), all = S.ofertes.filter((r) => Array.isArray(r.linies) && (!fo || r.obraId === fo));
  let rows = all.slice();
  if (!fo && st.obra) rows = rows.filter((r) => r.obraId === st.obra);
  if (st.q) { const q = st.q.toLowerCase(); rows = rows.filter((r) => [r.num, r.nom, ...(r.prov || []).map((p) => p.nom), r.obraId ? obraTxt(r.obraId) : ''].some((v) => String(v || '').toLowerCase().includes(q))); }
  const tools = `<div class="tools"><input type="search" id="q-ofertes${fo ? 'o' : ''}" placeholder="Cerca comparatius o proveïdors…" value="${esc(st.q || '')}" data-bind="q" data-mk="ofertes" aria-label="Cerca">${fo ? '' : `<select id="fo-ofertes" data-bind="obra" data-mk="ofertes" aria-label="Filtra per obra"><option value="">Totes les obres</option>${obraOpts(st.obra)}</select>`}<span style="flex:1"></span>${CANWRITE ? `<button class="btn pri sm" data-act="new" data-mk="ofertes" data-def='${esc(JSON.stringify(fo ? { obraId: fo } : {}))}'>+ Nou comparatiu</button>` : ''}</div>`;
  const intro = '<div class="small" style="margin-bottom:8px">Un comparatiu per activitat: tries les partides de l\'obra, adjuntes les ofertes dels proveïdors i compares preu a preu amb el PEC i el cost objectiu.</div>';
  if (!all.length) return intro + emptyHtml('Encara no hi ha cap comparatiu', 'Crea\'n un, tria les partides i adjunta les ofertes rebudes.', 'ofertes', fo ? { obraId: fo } : null).replace(`+ Nova ${M.ofertes.s}`, '+ Nou comparatiu');
  if (!rows.length) return intro + tools + '<div class="empty">Cap resultat amb aquests filtres.</div>';
  rows.sort((a, b) => String(b.num).localeCompare(String(a.num), 'ca', { numeric: true }));
  return intro + tools + `<div class="tw"><table><thead><tr><th>Núm.</th><th>Activitat</th>${fo ? '' : '<th>Obra</th>'}<th class="num">Partides</th><th class="num">Ofertes</th><th>Millor oferta</th><th class="num">Cost objectiu</th><th>Adjudicat a</th><th class="num">Import adjudicat</th><th>Estat</th></tr></thead><tbody>
  ${rows.map((d) => { const c = cpCalc(d), P = d.prov || [], mp = P.length ? P.reduce((a, p) => (c.p[p.id].totFin < c.p[a.id].totFin ? p : a), P[0]) : null;
    return `<tr data-act="edit" data-mk="ofertes" data-id="${esc(d.id)}"><td class="code">${esc(d.num || '')}</td><td class="t-main">${esc(d.nom || '')}</td>${fo ? '' : `<td>${esc((obra(d.obraId) || {}).codi || '')}</td>`}<td class="num">${(d.linies || []).length}</td><td class="num">${P.length}</td><td>${mp ? `${esc(mp.nom || 'Sense nom')}<span class="l2" style="text-align:left">${fmtM(c.p[mp.id].totFin)}</span>` : '<span class="muted">—</span>'}</td><td class="num">${c.obj ? fmtM(c.obj) : '—'}</td><td>${c.adj ? esc(c.adj.nom || '') : '<span class="muted">—</span>'}</td><td class="num">${c.adj ? fmtM(c.impAdj) : '—'}</td><td>${pill(d.estat || 'En curs')}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const _listCP = listHtml;
listHtml = function (mk, fo) { return mk === 'ofertes' ? cpLlista(fo) : _listCP(mk, fo); };
const _pageCP = listPage;
listPage = function (mk) { const h = _pageCP(mk); return mk === 'ofertes' ? h.replace(`>+ Nova ${M.ofertes.s}</button>`, '>+ Nou comparatiu</button>').replace(/<button class="btn pri sm" data-act="new" data-mk="ofertes"[^>]*>\+ Nou comparatiu<\/button>/, '') : h; };

/* ---------- Nou comparatiu ---------- */
const _openCP = openForm;
openForm = function (mk, id, def) {
  if (mk !== 'ofertes') return _openCP(mk, id, def);
  if (id) { location.hash = 'comp-' + id; return; }
  if (!CANWRITE) return;
  const oid = (def && def.obraId) || '';
  drawer('Nou comparatiu', `<form id="cpnou" class="fgrid" novalidate><div class="fld w"><label for="cpn-nom">Activitat *</label><input id="cpn-nom" placeholder="Mòduls d'obra, estructura, bastida…" autocomplete="off"></div>
   <div class="fld w"><label for="cpn-obra">Obra *</label><select id="cpn-obra">${obraOpts(oid, '— Tria l\'obra —')}</select></div>
   <div class="fld"><label for="cpn-tipus">Tipus de compra</label><select id="cpn-tipus">${M.comandes.camps.find((f) => f.k === 'tipus').o.map((x) => `<option ${x === 'Subcontracta' ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></form>
   <div class="small">Després tries les partides de l'obra i adjuntes les ofertes.</div>`, '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="cpCrea">Crea el comparatiu</button>');
  setTimeout(() => { const n = $('#cpn-nom'); if (n) n.focus(); }, 30);
};
async function cpCrea() {
  const nom = $('#cpn-nom').value.trim(), oid = $('#cpn-obra').value, o = obra(oid);
  if (!nom) { toast('Falta l\'activitat.'); return; }
  if (!o) { toast('Tria l\'obra.'); return; }
  const id = newId('cmp'), d = { num: nextCode('ofertes'), nom, obraId: oid, tipus: $('#cpn-tipus').value, capObra: o.cap || '', data: today(), contracte: '', inici: '', final: '', penal: 'Segons contracte', comentaris: '', estat: 'En curs', linies: [], prov: [], ajudes: [], adj: '' };
  try { await save('ofertes', id, d); } catch (e) { return; }
  logA(`Nou comparatiu ${d.num}: ${nom}`); closeDrawer(); location.hash = 'comp-' + id;
  setTimeout(() => { if (CP && CP.id === id) cpTria(); }, 60);
}

/* ---------- Pantalla del comparatiu ---------- */
let CP = null; // {id, d, brut, v}
const CPMSG = {}; // missatges de lectura per proveïdor
const _routeCP = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); if (h.startsWith('comp-')) return { v: 'comp', id: h.slice(5) }; return _routeCP(); };
const _navCP = navHtml;
navHtml = function (r) { return _navCP(r.v === 'comp' ? { v: 'ofertes' } : r); };
const _viewCP = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'comp') return _viewCP(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant…</div>';
  const s = S.ofertes.find((x) => x.id === r.id);
  if (!s || !Array.isArray(s.linies)) return '<div class="empty"><b>No s\'ha trobat el comparatiu</b><div><a class="btn" href="#ofertes">Torna a Comparatius</a></div></div>';
  if (!CP || CP.id !== r.id || (!CP.brut && CP.v !== s.actualitzat)) CP = { id: r.id, d: JSON.parse(JSON.stringify((({ id, ...x }) => x)(s))), brut: false, v: s.actualitzat };
  if (!CP.brut) cpOrdena(CP.d);
  return cpHtml();
};
const cpBloc = () => !CANWRITE || CP.d.estat === 'Anul·lat';
const cpIn = (attrs, v, cls = '', extra = '') => `<input class="ed ${cls}" ${attrs} value="${esc(v ?? '')}" autocomplete="off" ${cpBloc() ? 'disabled' : ''} ${extra}>`;
function cpHtml() {
  const d = CP.d, o = obra(d.obraId) || {}, P = d.prov, dis = cpBloc() ? 'disabled' : '';
  const camp = (l, h, w) => `<div class="fld${w ? ' w' : ''}"><label>${l}</label>${h}</div>`;
  const hd = (k, l, t = '') => camp(l, cpIn(`data-cp="${k}" ${t ? `type="${t}"` : ''}`, d[k], 'txt'));
  const provTh = P.map((p, i) => `<th class="pv num">${esc(p.nom || 'Proveïdor ' + (i + 1))}</th>`).join('');
  const fila = (l, i) => `<tr style="cursor:default" data-cl="${i}"><td class="code" style="white-space:nowrap">${l.pid ? esc(l.codi || '') : cpIn(`data-cpl="codi" aria-label="Codi"`, l.codi, 'txt', 'style="width:84px"')}</td>
    <td style="min-width:180px">${l.pid ? `<span class="desc" title="${esc(l.desc || '')}">${esc(l.desc || '')}</span>` : cpIn(`data-cpl="desc" aria-label="Descripció"`, l.desc, 'txt')}${l.nova ? `<span class="l2" style="text-align:left;white-space:normal">Fila nova de l'oferta de ${esc((P.find((p) => p.id === l.nova) || {}).nom || 'un proveïdor')}</span>` : ''}</td>
    <td style="width:86px">${cpIn(`data-cpl="am" inputmode="decimal" aria-label="Amidament"`, typeof l.am === 'number' ? N3(l.am) : l.am)}</td><td style="width:54px">${cpIn(`data-cpl="ut" aria-label="Unitat"`, l.ut, 'txt')}</td>
    ${P.map((p, j) => { const mk = (p.marca || {})[l.id]; return `<td data-cc="${j}" class="${mk ? (mk.t === 'nova' ? 'novaof' : 'dubte') : ''}">${cpIn(`data-cpp="${j}" aria-label="Preu de ${esc(p.nom || 'proveïdor')}"`, (p.pr || {})[l.id])}<span class="l2" data-ci="${j}"></span>${mk ? `<span class="marca" title="${esc(mk.msg)}">${mk.t === 'nova' ? 'Fila nova' : 'Revisa'}<button type="button" class="ok" data-act="cpMarcaVeu" data-j="${j}" data-l="${esc(l.id)}" aria-label="Per què?">?</button>${dis ? '' : `<button type="button" class="ok" data-act="cpMarcaOk" data-j="${j}" data-l="${esc(l.id)}">D'acord</button>`}</span>` : ''}</td>`; }).join('')}
    <td>${cpIn(`data-cpl="pem" inputmode="decimal" aria-label="Preu PEC"`, typeof l.pem === 'number' ? fmtN(l.pem) : l.pem)}<span class="l2" data-cpem></span></td>
    <td>${cpIn(`data-cpl="obj" inputmode="decimal" aria-label="Preu cost objectiu"`, typeof l.obj === 'number' ? fmtN(l.obj) : l.obj)}<span class="l2" data-cobj></span></td>
    <td style="width:30px">${dis ? '' : `<button class="btn sm" data-act="cpTreuL" data-i="${i}" aria-label="Treu la línia">×</button>`}</td></tr>`;
  const ajF = (a, i) => `<tr style="cursor:default" data-ca="${i}"><td></td><td>${cpIn(`data-cpa="desc" aria-label="Concepte"`, a.desc, 'txt')}</td><td>${cpIn(`data-cpa="am" inputmode="decimal" aria-label="Quantitat"`, typeof a.am === 'number' ? N3(a.am) : a.am)}</td><td>${cpIn(`data-cpa="ut" aria-label="Unitat"`, a.ut, 'txt')}</td>
    ${P.map((p, j) => `<td>${cpIn(`data-cpav="${j}" aria-label="Preu de ${esc(p.nom || 'proveïdor')}"`, (p.ajv || {})[a.id])}<span class="l2" data-cai="${j}"></span></td>`).join('')}<td></td><td></td><td>${dis ? '' : `<button class="btn sm" data-act="cpTreuA" data-i="${i}" aria-label="Treu el concepte">×</button>`}</td></tr>`;
  const tot = (k, l, extra = '') => `<tr class="tot" style="cursor:default"><td colspan="4">${l}</td>${P.map((p, j) => `<td class="num" data-ct="${k}" data-j="${j}">${k === 'fin' ? cpIn(`data-cpv="fin" data-j="${j}" inputmode="decimal" aria-label="Financers de ${esc(p.nom || 'proveïdor')}"`, typeof p.fin === 'number' ? fmtN(p.fin) : p.fin) : ''}</td>`).join('')}<td class="num" data-ctp="${k}"></td><td class="num" data-cto="${k}"></td><td>${extra}</td></tr>`;
  const card = (p, j) => `<div class="cpcard ${d.adj === p.id ? 'adj' : ''}" data-cpc="${j}">
    <label>Empresa${cpIn(`data-cpv="nom" data-j="${j}"`, p.nom, 'txt')}</label>
    <div class="duo"><label>CIF / NIF${cpIn(`data-cpv="nif" data-j="${j}"`, p.nif, 'txt')}</label><label>Contacte${cpIn(`data-cpv="contacte" data-j="${j}"`, p.contacte, 'txt')}</label></div>
    <div class="duo"><label>Telèfon${cpIn(`data-cpv="tel" data-j="${j}"`, p.tel, 'txt')}</label><label>E-mail${cpIn(`data-cpv="email" data-j="${j}"`, p.email, 'txt')}</label></div>
    <div class="duo"><label>Pagament (tipus)${cpIn(`data-cpv="pagTipus" data-j="${j}" list="cp-pag"`, p.pagTipus, 'txt')}</label><label>Dies${cpIn(`data-cpv="pagDies" data-j="${j}" inputmode="numeric"`, p.pagDies, 'txt')}</label></div>
    <label>Retenció de garantia (%)${cpIn(`data-cpv="ret" data-j="${j}" inputmode="decimal"`, p.ret, 'txt')}</label>
    <label>Observacions<textarea class="ed txt" data-cpv="obs" data-j="${j}" rows="2" ${dis}>${esc(p.obs || '')}</textarea></label>
    <div class="small">${(p.docs || []).map((f, k) => { const x = S.fitxers.find((y) => y.id === f); return x ? `<div style="display:flex;gap:6px;align-items:center"><span style="flex:1;overflow-wrap:anywhere">${esc(x.nom)}</span><button class="btn sm" data-act="veuDoc" data-id="${esc(f)}">Veure</button>${dis ? '' : `<button class="btn sm" data-act="cpTreuDoc" data-j="${j}" data-k="${k}" aria-label="Treu el document">×</button>`}</div>` : ''; }).join('') || 'Sense oferta adjunta.'}</div>
    ${p.llegit != null ? `<div class="small" data-cpll="${j}"></div>` : ''}<div class="small" data-cpmsg="${j}" aria-live="polite">${esc(CPMSG[p.id] || '')}</div>
    ${dis ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap">${ASSETS ? `<label class="btn sm" for="cpf-${j}" style="display:inline-flex;flex-direction:row;color:inherit">Adjunta l'oferta</label><input type="file" id="cpf-${j}" data-cpfile="${j}" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.doc,.docx" multiple hidden>` : ''}${(p.docs || []).length ? `<button class="btn sm" data-act="cpRellegeix" data-j="${j}" title="Torna a llegir les partides del document i posa'n els preus">Llegeix les partides</button>` : ''}<span class="sp" style="flex:1"></span><button class="btn sm danger" data-act="cpTreuP" data-j="${j}">Treu</button></div>`}</div>`;
  const back = o.id ? `<a href="#obra-${esc(o.id)}" data-act="cpObra" data-id="${esc(o.id)}">${esc(o.codi || '')} · ${esc(o.nom || '')}</a> / Comparatius` : '<a href="#ofertes">Comparatius</a>';
  return `<div class="crumb">${back}</div>
  <div class="head"><div><div class="eyebrow">Comparatiu de compres · ${esc(d.num || '')}</div><h1>${esc(d.nom || 'Comparatiu')}</h1></div>${pill(d.estat)}<span class="sp"></span>${dis ? '' : '<button class="btn" data-act="cpTria">Tria partides</button>'}</div>
  <section class="panel" style="margin-bottom:14px"><div class="pb"><div class="fgrid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))">
   ${hd('nom', 'Activitat')}${camp('Obra', `<input class="ed txt" value="${esc((o.codi || '') + ' · ' + (o.nom || ''))}" disabled>`)}${hd('capObra', "Cap d'obra")}${hd('data', 'Data', 'date')}${hd('contracte', 'Núm. contracte')}
   ${camp('Tipus de compra', `<select class="ed txt" data-cp="tipus" ${dis}>${M.comandes.camps.find((f) => f.k === 'tipus').o.map((x) => `<option ${x === d.tipus ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`)}
   ${hd('inici', 'Inici', 'date')}${hd('final', 'Final', 'date')}${hd('penal', 'Penalització')}
   ${camp('Estat', `<select class="ed txt" data-cp="estat" ${CANWRITE ? '' : 'disabled'}>${CP_ESTATS.map((x) => `<option ${x === d.estat ? 'selected' : ''}>${x}</option>`).join('')}</select>`)}
   ${camp('Comentaris', `<textarea class="ed txt" data-cp="comentaris" rows="1" ${dis}>${esc(d.comentaris || '')}</textarea>`, 1)}
  </div></div></section>
  <section class="panel" style="margin-bottom:14px"><h2>Ofertes rebudes<span class="sp"></span>${dis ? '' : `${ASSETS ? '<label class="btn sm" for="cpf-nous" style="color:inherit">Afegeix ofertes (documents)</label><input type="file" id="cpf-nous" data-cpfile="nous" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.doc,.docx" multiple hidden>' : ''}<button class="btn sm" data-act="cpNouP">+ Proveïdor</button>`}</h2>
   <div class="pb">${P.length ? `<div class="small" style="margin-bottom:8px">Cada document que afegeixes crea un proveïdor i se'n llegeixen l'empresa, el NIF, el telèfon, el correu i el total. Els preus de cada partida s'entren a la taula (pots obrir l'oferta amb «Veure»).</div><div class="cpcards">${P.map(card).join('')}</div>` : '<div class="empty" style="padding:16px"><b>Encara no hi ha ofertes</b>Afegeix els documents de les ofertes: cada un crea un proveïdor.</div>'}</div></section>
  <section class="panel" style="margin-bottom:14px"><h2>Comparatiu<span class="sp"></span><span class="small">Preus en €/ut. Pots escriure «inclòs» o «no inclòs».</span></h2>${(() => { const ids = new Set(d.linies.map((l) => l.id)), ms = P.flatMap((p) => Object.entries(p.marca || {}).filter(([k]) => ids.has(k)).map(([, m]) => m)), rv = ms.filter((m) => m.t !== 'nova').length, nw = ms.filter((m) => m.t === 'nova').length; return ms.length ? `<div class="cpavis">${rv ? `<b>${rv}</b> preus per revisar (en taronja)` : ''}${rv && nw ? ' i ' : ''}${nw ? `<b>${nw}</b> files noves de les ofertes (vora de color)` : ''}. Clica «?» per veure d'on surt cada preu; «D'acord» treu la marca, i també es treu quan canvies el preu.</div>` : ''; })()}
  ${d.linies.length || d.ajudes.length ? `<div class="tw" style="border:0"><table class="cpt"><thead><tr><th>Codi</th><th>Descripció</th><th class="num">Amid.</th><th>Ut</th>${provTh}<th class="pv num">${+o.baixa ? 'PEC + baixa' : 'PEC'}</th><th class="pv num">Cost objectiu</th><th></th></tr></thead><tbody>
   ${d.linies.map(fila).join('')}
   ${tot('sub', 'Subtotal (import del contracte)')}
   <tr class="sec"><td colspan="${7 + P.length}">Ajudes / altres conceptes (no es redacten en el contracte)</td></tr>
   ${d.ajudes.map(ajF).join('')}
   ${dis ? '' : `<tr style="cursor:default"><td></td><td colspan="${6 + P.length}"><button class="btn sm" data-act="cpNouA">+ Concepte</button></td></tr>`}
   ${tot('aj', 'Suma d\'ajudes i altres conceptes')}${tot('total', 'TOTAL DEL COMPARATIU')}${tot('fin', 'Financers')}${tot('totFin', 'Total comparatiu inclòs financers')}${tot('millora', 'Millora segons planificat')}
   <tr class="tot" style="cursor:default"><td colspan="4">Adjudicatari</td>${P.map((p, j) => `<td class="num"><label style="display:inline-flex;gap:4px;align-items:center;font-weight:400"><input type="radio" name="cp-adj" data-cpadj="${j}" ${d.adj === p.id ? 'checked' : ''} ${dis}>Adjudica</label></td>`).join('')}<td colspan="3">${d.adj && !dis ? '<button class="btn sm" data-act="cpNoAdj">Treu l\'adjudicació</button>' : ''}</td></tr>
   </tbody></table></div>` : '<div class="empty"><b>Encara no hi ha partides</b>Tria les partides de l\'obra que entren en aquest comparatiu.</div>'}
   ${dis ? '' : '<div class="pb" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="cpTria">Tria partides</button><button class="btn sm" data-act="cpNovaL">+ Línia lliure</button></div>'}</section>
  <section class="panel" style="margin-bottom:14px"><h2>Resum</h2><div class="pb" id="cp-res"></div></section>
  <datalist id="cp-pag"><option value="CONF."><option value="TRANSF."><option value="PAGARÉ"></datalist>
  <div class="barra"><span id="cp-st" class="small"></span><span class="sp"></span>${CANWRITE ? '<button class="btn danger" data-act="cpDel">Elimina</button><button class="btn" data-act="cpDesfes">Desfés els canvis</button>' : ''}<button class="btn" data-act="cpDoc" data-t="xls">Excel</button><button class="btn" data-act="cpDoc" data-t="pdf">PDF</button>${CANWRITE ? '<button class="btn pri" data-act="cpDesa">Desa</button>' : ''}</div>`;
}
function cpPinta() {
  if (!CP || !$('#cp-st')) return;
  const d = CP.d, c = cpCalc(d), P = d.prov;
  document.querySelectorAll('tr[data-cl]').forEach((tr) => { const l = d.linies[+tr.dataset.cl], x = c.l[l.id];
    P.forEach((p, j) => { const y = x.imp[p.id], td = tr.querySelector(`td[data-cc="${j}"]`); tr.querySelector(`[data-ci="${j}"]`).textContent = y.v.t ? '' : y.i == null ? (y.v.mal ? 'error' : '—') : fmtM(y.i);
      td.classList.toggle('best', x.best != null && y.i === x.best); td.classList.toggle('falta', !!y.v.buit); td.querySelector('input').classList.toggle('mal', !!y.v.mal); });
    tr.querySelector('[data-cpem]').textContent = x.pem ? fmtM(x.pem) : ''; tr.querySelector('[data-cobj]').textContent = x.obj ? fmtM(x.obj) : '';
    tr.querySelector('[data-cpl="am"]').classList.toggle('mal', isNaN(evalua(l.am))); });
  document.querySelectorAll('tr[data-ca]').forEach((tr) => { const a = d.ajudes[+tr.dataset.ca], x = c.a[a.id] || {};
    P.forEach((p, j) => { const y = x[p.id]; if (!y) return; tr.querySelector(`[data-cai="${j}"]`).textContent = y.i == null ? (y.v.mal ? 'error' : '') : fmtM(y.i); tr.querySelector(`[data-cpav="${j}"]`).classList.toggle('mal', !!y.v.mal); }); });
  const fm = { sub: (t) => fmtM(t.sub), aj: (t) => fmtM(t.aj), total: (t) => fmtM(t.total), totFin: (t) => fmtM(t.totFin), millora: (t) => `<span style="color:${t.millora != null && t.millora < 0 ? 'var(--bad)' : 'var(--ok)'}">${cpPct(t.millora)}</span>` };
  document.querySelectorAll('[data-ct]').forEach((td) => { const k = td.dataset.ct; if (k === 'fin') return; const p = P[+td.dataset.j], t = c.p[p.id]; td.innerHTML = fm[k](t) + (k === 'totFin' && P.length > 1 && t.totFin === c.millor ? '<span class="l2" style="color:var(--ok)">Millor</span>' : ''); });
  const pt = { sub: c.pem, total: c.pem, totFin: c.pem }, ot = { sub: c.obj, total: c.obj, totFin: c.obj };
  document.querySelectorAll('[data-ctp]').forEach((td) => { const v = pt[td.dataset.ctp]; td.textContent = v ? fmtM(v) : ''; });
  document.querySelectorAll('[data-cto]').forEach((td) => { const v = ot[td.dataset.cto]; td.textContent = v ? fmtM(v) : ''; });
  P.forEach((p, j) => { const el = document.querySelector(`[data-cpll="${j}"]`); if (el) { const dif = r2(p.llegit - c.p[p.id].sub); el.innerHTML = `Total llegit del document: <b>${fmtM(p.llegit)}</b>${c.p[p.id].sub && Math.abs(dif) > 0.5 ? ` <span style="color:var(--warn)">(la taula suma ${fmtM(c.p[p.id].sub)})</span>` : ''}`; } });
  const f = (l, v, s) => `<tr style="cursor:default"><td>${l}${s ? `<div class="small">${s}</div>` : ''}</td><td class="num">${v}</td></tr>`, nn = (x) => (x == null || !isFinite(x) ? '—' : fmtN(x));
  const com = d.comandaId && S.comandes.find((x) => x.id === d.comandaId);
  $('#cp-res').innerHTML = `<div class="econ-g"><table><tbody>${f(+((obra(d.obraId) || {}).baixa) ? 'PEC + baixa' : 'PEC', fmtM(c.pem), 'Preu de venda de les partides')}${f('Cost objectiu', fmtM(c.obj), 'Cost previst de les partides')}${f('Coeficient PEC / planificat', nn(c.coef))}</tbody></table>
   <table><tbody>${c.adj ? f('Adjudicatari', esc(c.adj.nom || '')) + f('Import adjudicat', fmtM(c.impAdj), 'Subtotal del proveïdor: és l\'import de la comanda') + f('Total adjudicat amb ajudes', fmtM(c.totAdj)) + f('K adjudicat', nn(c.kAdj), 'PEC ÷ total adjudicat') + f('K planificat', nn(c.kPlan), 'Cost objectiu ÷ total adjudicat') : f('Adjudicatari', '<span class="muted">Encara no</span>', 'Marca «Adjudica» a la columna del proveïdor')}</tbody></table></div>
   ${c.adj && CANWRITE ? `<div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${com ? `<span class="small">Compra ${esc(com.num)} · ${esc(com.estat || '')} · ${fmtM(com.import)}</span><button class="btn sm" data-act="edit" data-mk="comandes" data-id="${esc(com.id)}">Obre la compra</button>` : ((ap) => `<button class="btn sm pri" data-act="cpComanda">${ap ? ap.bt : 'Crea la compra'}</button><span class="small">${ap ? esc(ap.tx) : "Es crea ja aprovada a Compres, amb l'import adjudicat i el mateix número."}</span>`)(apComparatiu(d, c.impAdj))}</div>` : ''}
   ${c.mal ? `<div class="small" style="color:var(--bad);margin-top:6px">Hi ha ${c.mal} valors que no es poden calcular (en vermell).</div>` : ''}`;
  $('#cp-st').textContent = CP.brut ? 'Canvis sense desar' : 'Tot desat';
  const b = document.querySelector('[data-act=cpDesa]'); if (b) b.disabled = !CP.brut;
}
const _paintCP = paint;
paint = function () { _paintCP(); cpPinta(); };
const cpBrut = () => { CP.brut = true; cpPinta(); };
document.addEventListener('input', (e) => {
  const t = e.target; if (!CP || !t.closest || !t.closest('#view') || !$('#cp-st')) return;
  const d = CP.d, ds = t.dataset;
  if (ds.cp) d[ds.cp] = t.value;
  else if (ds.cpl) d.linies[+t.closest('tr').dataset.cl][ds.cpl] = t.value;
  else if (ds.cpp != null) { const p = d.prov[+ds.cpp], lid = d.linies[+t.closest('tr').dataset.cl].id; (p.pr = p.pr || {})[lid] = t.value; if (p.marca && p.marca[lid]) { delete p.marca[lid]; const td = t.closest('td'); td.classList.remove('dubte', 'novaof'); const mk = td.querySelector('.marca'); if (mk) mk.remove(); } }
  else if (ds.cpa) d.ajudes[+t.closest('tr').dataset.ca][ds.cpa] = t.value;
  else if (ds.cpav != null) { const p = d.prov[+ds.cpav]; (p.ajv = p.ajv || {})[d.ajudes[+t.closest('tr').dataset.ca].id] = t.value; }
  else if (ds.cpv) d.prov[+ds.j][ds.cpv] = t.value;
  else return;
  cpBrut();
  if (ds.cpv === 'nom') { const th = document.querySelectorAll('.cpt thead th.pv')[+ds.j]; if (th) th.textContent = t.value || 'Proveïdor ' + (+ds.j + 1); }
});
document.addEventListener('change', async (e) => {
  const t = e.target; if (!CP || !t.closest || !t.closest('#view') || !$('#cp-st')) return;
  const ds = t.dataset;
  if (ds.cpadj != null) { CP.d.adj = CP.d.prov[+ds.cpadj].id; if (CP.d.estat === 'En curs') CP.d.estat = 'Adjudicat'; CP.brut = true; paint(); return; }
  if (ds.cp === 'estat') { CP.brut = true; paint(); return; }
  if (ds.cpfile) { const fs = [...t.files]; t.value = ''; if (fs.length) await cpAdjunta(ds.cpfile, fs); return; }
  // Format dels números en sortir del camp
  if (t.classList.contains('ed') && !t.classList.contains('txt') && (ds.cpl || ds.cpp != null || ds.cpa || ds.cpav != null || ds.cpv === 'fin')) {
    const v = t.value.trim(); if (v && v[0] !== '=' && /^[-\d.,\s€]+$/.test(v) && !isNaN(nv(v.replace('€', '')))) t.value = (ds.cpl === 'am' || ds.cpa === 'am') ? N3(nv(v)) : fmtN(nv(v.replace('€', '')));
  }
});

/* ---------- Partides ---------- */
const cpItems = (oid) => ordItems(oid, prodItems(oid).filter((x) => x.mk === 'partides' || ['Aprovat', 'Executat'].includes(x.p.estat)));
const cpGrup = (x) => (x.mk === 'modificats' ? 'Contradictòries · ' : '') + (x.p.capitol || SENSE_CAP);
/* Les línies amb partida, en l'ordre de Partides i Contradictòries; les lliures, al final */
function cpOrdena(d) {
  const ix = new Map(cpItems(d.obraId).map((x, i) => [x.p.id, i]));
  const k = (l) => (l.pid && ix.has(l.pid) ? ix.get(l.pid) : 1e9);
  d.linies = d.linies.map((l, i) => ({ l, i })).sort((a, b) => k(a.l) - k(b.l) || a.i - b.i).map((x) => x.l);
}
function cpTria() {
  const d = CP.d, its = cpItems(d.obraId), ja = new Set(d.linies.map((l) => l.pid).filter(Boolean));
  if (!its.length) { toast('L\'obra encara no té partides. Pots afegir línies lliures.'); return; }
  const caps = [...new Set(its.map(cpGrup))], inds = [...new Set(its.map((x) => x.p.industrial).filter(Boolean))].sort();
  const body = `<div class="tools" style="margin:0 0 8px"><input type="search" id="cps-q" placeholder="Cerca codi o descripció…" aria-label="Cerca partides">${inds.length ? `<select id="cps-ind" aria-label="Industrial"><option value="">Tots els industrials</option>${inds.map((x) => `<option>${esc(x)}</option>`).join('')}</select>` : ''}</div>
   <div class="tw"><table class="cpsel"><tbody>${caps.map((c) => `<tr class="cap" data-scap="${esc(c)}"><td style="width:30px"><input type="checkbox" data-cpscap aria-label="Tot el capítol ${esc(c)}"></td><td colspan="3">${esc(c)}</td></tr>` + its.filter((x) => cpGrup(x) === c).map((x) => `<tr style="cursor:default" data-sp="${esc(x.p.id)}" data-sc="${esc(c)}" data-si="${esc(x.p.industrial || '')}" data-st="${esc(((x.p.codi || '') + ' ' + (x.p.descripcio || '')).toLowerCase())}"><td><input type="checkbox" data-cps="${esc(x.p.id)}" ${ja.has(x.p.id) ? 'checked disabled' : ''} aria-label="${esc(x.p.codi || '')}"></td><td class="code">${esc(x.p.codi || '')}</td><td style="font-size:12.5px">${esc(String(x.p.descripcio || '').slice(0, 140))}${x.p.industrial ? `<span class="l2" style="text-align:left">${esc(x.p.industrial)}</span>` : ''}</td><td class="num" style="white-space:nowrap">${N3(+x.p.amidament || 0)} ${esc(x.p.unitat || '')}</td></tr>`).join('')).join('')}</tbody></table></div>`;
  drawer('Tria les partides', body, '<span class="small" id="cps-n"></span><span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="cpAfegeix">Afegeix</button>');
  $('#drawerHost .drawer').classList.add('ampla'); cpSelN();
}
function cpSelN() { const n = document.querySelectorAll('[data-cps]:checked:not(:disabled)').length, e = $('#cps-n'); if (e) e.textContent = n ? `${n} seleccionades` : ''; }
function cpSelFiltra() {
  const q = ($('#cps-q') || {}).value || '', ind = ($('#cps-ind') || {}).value || '';
  document.querySelectorAll('tr[data-sp]').forEach((tr) => { tr.hidden = (q && !tr.dataset.st.includes(q.toLowerCase())) || (ind && tr.dataset.si !== ind); });
  document.querySelectorAll('tr[data-scap]').forEach((tr) => { tr.hidden = ![...document.querySelectorAll(`tr[data-sc="${CSS.escape(tr.dataset.scap)}"]`)].some((x) => !x.hidden); });
}
document.addEventListener('input', (e) => { if (e.target.id === 'cps-q') cpSelFiltra(); });
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'cps-ind') cpSelFiltra();
  else if (t.dataset && t.dataset.cpscap != null) { const c = t.closest('tr').dataset.scap; document.querySelectorAll(`tr[data-sc="${CSS.escape(c)}"]`).forEach((tr) => { if (tr.hidden) return; const x = tr.querySelector('[data-cps]'); if (!x.disabled) x.checked = t.checked; }); cpSelN(); }
  else if (t.dataset && t.dataset.cps) cpSelN();
});
function cpAfegeix() {
  const ids = [...document.querySelectorAll('[data-cps]:checked:not(:disabled)')].map((x) => x.dataset.cps);
  if (!ids.length) { toast('No has triat cap partida.'); return; }
  const its = cpItems(CP.d.obraId);
  // en l'ordre de l'obra
  its.filter((x) => ids.includes(x.p.id)).forEach((x) => { const p = x.p; CP.d.linies.push({ id: newId('cl'), pid: p.id, mk: x.mk, codi: p.codi || '', desc: p.descripcio || '', am: amV(p), ut: p.unitat || '', pem: +p.preuVenda || 0, obj: +p.costUnit || 0 }); });
  cpOrdena(CP.d); closeDrawer(); CP.brut = true; paint(); toast(`${ids.length} partides afegides.`);
}

/* ---------- Ofertes (documents) ---------- */
const cpNouProv = (nom = '') => ({ id: newId('cpp'), nom, nif: '', contacte: '', tel: '', email: '', pagTipus: '', pagDies: '', ret: '', obs: '', fin: '', docs: [], pr: {}, ajv: {} });
async function cpLlegeix(file) {
  const b = file.type ? file : new Blob([file], { type: OKT[fext(file.name)] });
  const { linies } = await ObradorLectura.linies(b);
  const e = cfgEmp(), r = ObradorLectura.interpreta(linies, { nif: e.nif, nom: e.nom }, coneguts()), T = linies.map((l) => String(l.text || ''));
  // Correus i telèfons: fora els nostres (el bloc de «client» de l'oferta) i millor els del domini del proveïdor
  const nrm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), paraules = (s) => nrm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const propis = paraules(e.nom), seus = paraules(r.nom).filter((w) => !['construcciones', 'construccions', 'alquiler', 'lloguer', 'maquinaria', 'modulares', 'serveis', 'servicios'].includes(w));
  const dom = (m) => nrm(m.split('@')[1] || '').split('.')[0], casa = (m, ws) => { const c = dom(m); return c.length >= 3 && ws.some((w) => w.includes(c) || c.includes(w)); };
  const nifP = ObradorLectura.nifNet(e.nif), mails = [], tels = [], nostres = new Set(), nifs = new Set();
  T.forEach((t, i) => { (t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach((m) => { m = m.toLowerCase(); if (casa(m, propis)) nostres.add(i); else mails.push({ m, i }); }); if (nifP && ObradorLectura.nifNet(t).includes(nifP)) nifs.add(i); // la línia del nostre NIF, però no les veïnes
    for (const x of t.matchAll(/(?<![\d,])(?<!\d\.)(?:\+34[\s.]?)?(?:([6789]\d{2})[\s.]?(\d{3})[\s.]?(\d{3})|([6789]\d{2})[\s.](\d{2})[\s.](\d{2})[\s.](\d{2})|([89]\d)[\s.](\d{3})[\s.](\d{2})[\s.](\d{2}))(?![\d.,])/g)) tels.push({ t: x.slice(1).filter(Boolean).join(' '), i }); });
  const lluny = (x) => !nifs.has(x.i) && ![...nostres].some((k) => Math.abs(k - x.i) <= 1), generic = (m) => /^(info|dpto|depto|departament|direcci|admin|contab|credit|factur|comercial@|rrhh|no-?reply)|rrhh|credit/.test(m);
  const ms = mails.filter(lluny).sort((a, b) => (casa(b.m, seus) - casa(a.m, seus)) || (generic(a.m) - generic(b.m)) || a.i - b.i);
  const mail = ms[0], ts = tels.filter(lluny).sort((a, b) => (mail ? Math.abs(a.i - mail.i) - Math.abs(b.i - mail.i) : 0));
  return { nom: r.nom || '', nif: r.nif || '', base: r.base, email: mail ? mail.m : '', tel: ts[0] ? ts[0].t : '' };
}
async function cpAdjunta(on, files) {
  if (!ASSETS) { toast('No tens permís per pujar documents.'); return; }
  const d = CP.d;
  for (const file of files) {
    let j = on === 'nous' ? -1 : +on;
    if (j < 0) { d.prov.push(cpNouProv(file.name.replace(/\.[^.]+$/, ''))); j = d.prov.length - 1; d.prov[j].nomDoc = true; }
    const p = d.prov[j]; CP.brut = true; paint();
    const msg = (s) => { CPMSG[p.id] = s; const m = document.querySelector(`[data-cpmsg="${j}"]`); if (m) m.textContent = s; };
    msg(`Pujant ${file.name}…`);
    let fid; try { fid = await pujaFitxer(file, d.obraId); } catch (x) { msg('No s\'ha pogut pujar el document.'); continue; }
    (p.docs = p.docs || []).push(fid); paint();
    const full = CP_FULLS.includes(fext(file.name));
    if (!LLEGIBLE.includes(fext(file.name)) && !full) { msg('Document desat. Aquest format no es llegeix: entra les dades a mà.'); continue; }
    const posats = [];
    if (!full) {
      msg('Llegint el document…');
      let r; try { r = await cpLlegeix(file); } catch (x) { r = {}; }
      if (r.nom && (!p.nom || p.nomDoc)) { p.nom = r.nom; delete p.nomDoc; posats.push('empresa'); }
      [['nif', 'NIF'], ['email', 'correu'], ['tel', 'telèfon']].forEach(([k, l]) => { if (r[k] && !p[k]) { p[k] = r[k]; posats.push(l); } });
      if (r.base != null) { p.llegit = r.base; posats.push('total'); }
      paint();
    }
    const R = await cpPartides(d, p, file, fid, msg);
    paint(); msg([posats.length ? `Dades: ${posats.join(', ')}.` : '', R ? cpResum(R) : 'No s\'han pogut llegir les partides: entra els preus a mà.'].filter(Boolean).join(' '));
  }
  logA(`Ofertes adjuntades al comparatiu ${d.num}`);
}

/* Partides de l'oferta: es relacionen amb les línies; el dubtós queda marcat i el que no casa va a una fila nova */
const CP_FULLS = ['xlsx', 'xls', 'xlsm', 'ods', 'csv'];
const cpResum = (R) => (R.total ? `Partides de l'oferta: ${R.total}. ${R.rel} posades al seu lloc, ${R.rev} per revisar (en taronja) i ${R.noves} en files noves.` : 'No s\'hi ha trobat cap partida amb preu: entra els preus a mà.');
async function cpPartides(d, p, file, fid, msg) {
  msg('Llegint les partides de l\'oferta…');
  let its; try { its = await OfertaLectura.llegeix(file, msg); } catch (x) { return null; }
  if (!its.length && p.llegit != null) {
    // Oferta sense detall: només hi ha l'import global
    const ls = d.linies.filter((l) => !l.nova);
    if (ls.length === 1 && !String((p.pr || {})[ls[0].id] ?? '').trim()) {
      const l = ls[0], am = evalua(l.am) || 1; (p.pr = p.pr || {})[l.id] = Math.round(p.llegit / am * 10000) / 10000;
      (p.marca = p.marca || {})[l.id] = { t: 'rev', msg: `L'oferta no detalla partides: l'import global (${fmtM(p.llegit)}) s'ha repartit per l'amidament. Revisa-ho.`, doc: fid };
      return { total: 1, rel: 0, rev: 1, noves: 0 };
    }
    its = [{ codi: '', desc: `Import global de l'oferta de ${p.nom || 'aquest proveïdor'}`, ut: 'ut', q: 1, p: p.llegit, imp: p.llegit, dubtes: ['l\'oferta no detalla partides'] }];
  }
  return OfertaLectura.relaciona(d, p, its, fid);
}
async function cpRellegeix(j) {
  const d = CP.d, p = d.prov[j], f = (p.docs || []).map((id) => S.fitxers.find((x) => x.id === id)).filter(Boolean).pop(), v = f && curVer(f);
  const msg = (s) => { CPMSG[p.id] = s; const m = document.querySelector(`[data-cpmsg="${j}"]`); if (m) m.textContent = s; };
  if (!v || !v.asset) { toast('Aquest proveïdor no té cap document adjunt.'); return; }
  msg('Baixant el document…');
  let b; try { b = await baixaDoc(v.asset); } catch (x) { msg('No s\'ha pogut baixar el document.'); return; }
  const file = new File([b], v.nom || f.nom, { type: v.tipus || b.type || OKT[fext(f.nom)] || '' });
  const R = await cpPartides(d, p, file, f.id, msg); CP.brut = true; paint(); msg(R ? cpResum(R) : 'No s\'han pogut llegir les partides.');
}

/* ---------- Desa, comanda, documents ---------- */
async function cpDesa() {
  const d = CP.d, c = cpCalc(d), b = document.querySelector('[data-act=cpDesa]');
  if (!String(d.nom || '').trim()) { toast('Falta l\'activitat.'); return false; }
  if (c.mal) { toast('Hi ha valors que no es poden calcular (en vermell).'); return false; }
  if (d.prov.some((p) => p.nif && !ObradorLectura.nifValid(p.nif))) { toast('Hi ha un CIF / NIF de proveïdor que no és correcte.'); return false; }
  const net = JSON.parse(JSON.stringify(d)); net.linies.forEach((l) => { ['am', 'pem', 'obj'].forEach((k) => { const v = evalua(l[k]); if (typeof l[k] === 'string' && l[k].trim()[0] !== '=' && !isNaN(v)) l[k] = v; }); });
  net.ajudes.forEach((a) => { const v = evalua(a.am); if (typeof a.am === 'string' && a.am.trim()[0] !== '=' && !isNaN(v)) a.am = v; });
  net.prov.forEach((p) => { delete p.nomDoc; const v = nv(p.fin); if (typeof p.fin === 'string' && p.fin.trim() && !isNaN(v)) p.fin = v; if (c.p[p.id]) p.sub = c.p[p.id].sub; });
  net.pem = c.pem; net.obj = c.obj; net.impAdj = c.adj ? c.impAdj : null;
  if (b) b.disabled = true;
  try { await save('ofertes', CP.id, net); } catch (e) { if (b) b.disabled = false; return false; }
  CP.brut = false; CP.d = net; const s = S.ofertes.find((x) => x.id === CP.id); if (s) CP.v = s.actualitzat;
  logA(`Comparatiu ${d.num} desat: ${d.nom}`); paint(); return true;
}
async function cpComanda() {
  if (CP.brut && !(await cpDesa())) return;
  const d = CP.d, c = cpCalc(d), p = c.adj; if (!p) return;
  const id = newId('co'), num = nextCode('comandes');
  const det = d.linies.map((l) => { const y = c.l[l.id].imp[p.id]; return `${l.codi ? l.codi + ' ' : ''}${String(l.desc || '').slice(0, 60)}: ${y.v.t || (y.i == null ? '—' : fmtM(y.i))}`; }).join('\n');
  try { await save('comandes', id, { num, obraId: d.obraId, proveidor: p.nom || '', nif: p.nif || '', tipus: d.tipus || 'Subcontracta', concepte: d.nom, import: c.impAdj, estat: 'Aprovada', data: today(), comparatiuId: CP.id, imputacions: impCompra({ obraId: d.obraId, comparatiuId: CP.id }), notes: `Comparatiu ${d.num}.${p.pagTipus ? ` Pagament: ${p.pagTipus} ${p.pagDies || ''}.` : ''}${p.ret ? ` Retenció ${p.ret}%.` : ''}\n${det}` }); } catch (e) { return; }
  const { id: _, ...s } = S.ofertes.find((x) => x.id === CP.id);
  try { await save('ofertes', CP.id, { ...s, comandaId: id, estat: 'Adjudicat' }); } catch (e) { return; }
  CP.d.comandaId = id; CP.d.estat = 'Adjudicat';
  const nc = (S.comandes.find((x) => x.id === id) || {}).num || num; const cr = S.comandes.find((x) => x.id === id), pend = cr && apPendent(cr);
  logA(`Compra ${nc} creada ${pend ? 'i enviada a aprovar' : 'i aprovada'} des del comparatiu ${d.num} (${p.nom})`); toast(pend ? `Compra ${nc} enviada a ${apNoms(cr).join(' o ')} perquè l'aprovi.` : `Compra ${nc} creada i aprovada a Compres.`); paint();
}
function cpDades() {
  const d = CP.d, c = cpCalc(d), o = obra(d.obraId) || {}, P = d.prov;
  return { d, c, o, P, emp: cfgEmp(), pemL: +o.baixa ? 'PEC + baixa' : 'PEC', nom: `Comparatiu ${o.codi || ''} ${d.nom || ''}`.replace(/[\\/:*?"<>|]/g, '').trim() };
}
async function cpPdf() {
  const x = cpDades(), { d, c, o, P } = x, J = await jsPdf(), gran = P.length > 4, doc = new J({ unit: 'mm', format: gran ? 'a3' : 'a4', orientation: 'landscape', compress: true });
  const W = doc.internal.pageSize.getWidth(), MX = 10, eur = (n) => pdfT(fmtM(n)), neg = (b) => doc.setFont('helvetica', b ? 'bold' : 'normal'), logo = await capçalera(x.emp.logo);
  if (!doc.autoTable) { const at = window.jspdf.autoTable || (window.jspdfAutoTable && window.jspdfAutoTable.default) || window.autoTable; doc.autoTable = (q) => at(doc, q); }
  if (logo) { const h = Math.min(14, 40 * logo.height / logo.width); doc.addImage(logo, 'PNG', MX, 8, h * logo.width / logo.height, h); }
  neg(1); doc.setFontSize(14).text('COMPARATIU DE COMPRES', MX + 48, 17);
  doc.autoTable({ startY: 7, margin: { left: W - MX - 150 }, tableWidth: 150, theme: 'grid', styles: { fontSize: 7.5, cellPadding: 1, lineColor: 0, lineWidth: 0.2, textColor: 0 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 22 }, 2: { fontStyle: 'bold', cellWidth: 22 }, 3: { cellWidth: 24 } },
    body: [['ACTIVITAT', pdfT(d.nom || ''), 'DATA', fmtD(d.data)], ['OBRA', pdfT(o.nom || ''), 'N. OBRA', pdfT(o.codi || '')], ["CAP D'OBRA", pdfT(d.capObra || '-'), 'N. CONTRACTE', pdfT(d.contracte || '')], ['', '', 'BAIXA', +o.baixa ? pdfT(fmtN(o.baixa) + '%') : '—']] });
  const vC = (y) => (y.v.t ? pdfT(y.v.t) : y.i == null ? '' : fmtN(y.v.n)), iC = (y) => (y.v.t ? '' : y.i == null ? '-' : eur(y.i));
  const head = [[{ content: 'N. partida', rowSpan: 6 }, { content: 'Amid.', rowSpan: 6 }, { content: 'u', rowSpan: 6 }, { content: 'Descripció', rowSpan: 6 }, ...P.map((p) => ({ content: pdfT(p.nom || ''), colSpan: 2 })), { content: x.pemL, colSpan: 2, rowSpan: 5 }, { content: 'COST OBJECTIU', colSpan: 2, rowSpan: 5 }],
    ...['nif', 'contacte', 'tel', 'email'].map((k) => P.map((p) => ({ content: pdfT(p[k] || ''), colSpan: 2, styles: { fontStyle: 'normal', fontSize: 6.5 } }))),
    [...P.flatMap(() => ['Preu', 'Import']), 'Preu', 'Import', 'Preu', 'Import']];
  const body = d.linies.map((l) => { const z = c.l[l.id]; return [pdfT(l.codi || ''), N3(z.am), pdfT(l.ut || ''), pdfT(l.desc || ''), ...P.flatMap((p) => { const y = z.imp[p.id], b = z.best != null && y.i === z.best; const st = b ? { fillColor: [214, 239, 214] } : {}; return [{ content: vC(y), styles: st }, { content: iC(y), styles: { ...st, fontStyle: 'bold' } }]; }), nv(l.pem) ? fmtN(nv(l.pem)) : '', z.pem ? eur(z.pem) : '', nv(l.obj) ? fmtN(nv(l.obj)) : '', z.obj ? eur(z.obj) : '']; });
  const fil = (l, f, pem, obj, st = {}) => [{ content: l, colSpan: 4, styles: { fontStyle: 'bold', ...st } }, ...P.flatMap((p) => [{ content: f(c.p[p.id], p), colSpan: 2, styles: { halign: 'right', fontStyle: 'bold', ...st } }]), { content: pem, colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } }, { content: obj, colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } }];
  body.push(fil('SUBTOTAL (IMPORT DEL CONTRACTE)', (t) => eur(t.sub), eur(c.pem), eur(c.obj)));
  if (d.ajudes.length) { body.push([{ content: 'AJUDES / ALTRES CONCEPTES:', colSpan: 8 + 2 * P.length, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }]);
    d.ajudes.forEach((a) => { const am = evalua(a.am); body.push(['', isNaN(am) ? '' : fmtN(am), pdfT(a.ut || ''), pdfT(a.desc || ''), ...P.flatMap((p) => { const y = (c.a[a.id] || {})[p.id] || { v: {}, i: null }; return [vC(y), y.i == null ? '' : eur(y.i)]; }), '', '', '', '']); });
    body.push(fil('SUMA JUNTAMENT AMB ALTRES CONCEPTES (NO ES REDACTEN EN EL CONTRACTE)', (t) => eur(t.aj), '', '')); }
  body.push(fil('TOTAL DEL COMPARATIU', (t, p) => (d.adj === p.id ? '[X] ' : '') + eur(t.total), eur(c.pem), eur(c.obj), { fontSize: 8.5 }));
  body.push(fil('FINANCERS', (t) => (t.fin ? eur(t.fin) : ''), c.adj ? 'K adjudicat ' + (c.kAdj == null ? '—' : fmtN(c.kAdj)) : '', c.adj ? 'K planificat ' + (c.kPlan == null ? '—' : fmtN(c.kPlan)) : ''));
  body.push(fil('TOTAL COMPARATIU - INCLÒS FINANCERS', (t) => eur(t.totFin), '', ''));
  body.push(fil('MILLORA SEGONS PLANIFICAT', (t) => cpPct(t.millora), 'Coeficient PEC/planificat', c.coef == null ? '—' : fmtN(c.coef)));
  body.push(fil('CONDICIONS DE PAGAMENT', (t, p) => pdfT([p.pagTipus, p.pagDies].filter(Boolean).join(' ')), '', ''));
  body.push(fil('RETENCIÓ DE GARANTIA', (t, p) => (p.ret ? pdfT(p.ret + '%') : ''), '', ''));
  body.push(fil('OBSERVACIONS', (t, p) => pdfT(p.obs || ''), '', '', { fontStyle: 'normal', halign: 'left', fontSize: 6.5 }));
  const pw = W - 2 * MX, fixa = 18 + 12 + 9 + 4 * 17, dw = Math.max(40, pw - fixa - P.length * 2 * 17);
  const cs = { 0: { cellWidth: 18 }, 1: { cellWidth: 12, halign: 'right' }, 2: { cellWidth: 9 }, 3: { cellWidth: dw } }; for (let i = 4; i < 8 + 2 * P.length; i++) cs[i] = { halign: 'right', cellWidth: 17 };
  doc.autoTable({ startY: 30, margin: { left: MX, right: MX, bottom: 12 }, theme: 'grid', styles: { font: 'helvetica', fontSize: gran ? 7 : 6.5, textColor: 0, lineColor: [90, 90, 90], lineWidth: 0.15, cellPadding: 1, overflow: 'linebreak' }, headStyles: { fillColor: [235, 235, 235], textColor: 0, halign: 'center', valign: 'middle', fontStyle: 'bold' }, columnStyles: cs, head, body });
  let y = doc.lastAutoTable.finalY + 6; if (y > doc.internal.pageSize.getHeight() - 45) { doc.addPage(); y = 15; }
  const pa = c.adj;
  doc.autoTable({ startY: y, margin: { left: MX }, tableWidth: 120, theme: 'grid', styles: { fontSize: 7.5, cellPadding: 1.2, lineColor: 0, lineWidth: 0.2, textColor: 0 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 26 }, 2: { fontStyle: 'bold', cellWidth: 18 } },
    body: [['FORMA PAGAMENT', '', 'DATES', ''], ['DIES', pa ? pdfT(pa.pagDies || '') : '', 'INICI', d.inici ? fmtD(d.inici) : ''], ['TIPUS', pa ? pdfT(pa.pagTipus || '') : '', 'FINAL', d.final ? fmtD(d.final) : ''], ['RET.', pa && pa.ret ? pdfT(pa.ret + '%') : '', 'PENAL.', pdfT(d.penal || '')], ['COMENTARIS', { content: pdfT(d.comentaris || ''), colSpan: 3 }]] });
  doc.autoTable({ startY: y, margin: { left: MX + 125 }, tableWidth: 70, theme: 'grid', styles: { fontSize: 8, cellPadding: 1.5, lineColor: 0, lineWidth: 0.2, textColor: 0, halign: 'center' },
    body: [[{ content: 'ADJUDICATARI', styles: { fontStyle: 'bold' } }], [{ content: pa ? pdfT(pa.nom || '') : '—', styles: { fontStyle: 'bold', fontSize: 11, fillColor: [160, 50, 40], textColor: 255, minCellHeight: 12, valign: 'middle' } }], [{ content: 'IMPORT ADJUDICAT', styles: { fontStyle: 'bold' } }], [{ content: pa ? eur(c.impAdj) : '—', styles: { fontStyle: 'bold', fontSize: 11 } }]] });
  doc.autoTable({ startY: y, margin: { left: MX + 200 }, tableWidth: Math.min(90, W - MX - (MX + 200)), theme: 'grid', styles: { fontSize: 7.5, cellPadding: 1.2, lineColor: 0, lineWidth: 0.2, textColor: 0, halign: 'center' },
    body: [[{ content: 'VALIDACIÓ I SIGNATURES', colSpan: 3, styles: { fontStyle: 'bold' } }], [{ content: "CAP D'OBRA", styles: { fontStyle: 'bold' } }, { content: "CAP D'ÀREA", styles: { fontStyle: 'bold' } }, { content: 'DIRECCIÓ GENERAL', styles: { fontStyle: 'bold' } }], [{ content: '', styles: { minCellHeight: 18 } }, '', ''], ['DATA: ' + fmtD(d.data), 'DATA:', 'DATA:']] });
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); neg(0); doc.setFontSize(6.5).setTextColor(110).text(`Data d'impressió: ${fmtD(today())}   ${i} / ${n}`, MX, doc.internal.pageSize.getHeight() - 5); doc.setTextColor(0); }
  return { blob: doc.output('blob'), nom: x.nom + '.pdf' };
}
/* Excel amb el mateix format que el model de RèCOP (full COMP): com a mínim 4 columnes de proveïdor, 9 files de partides i 7 d'ajudes.
   Els càlculs són fórmules. La casella d'adjudicació (1 = adjudicat) de la fila del total fa sortir l'adjudicatari, l'import, la forma de pagament i les K. */
async function cpXls() {
  const X = await ObradorLectura.exceljs(), x = cpDades(), { d, c, o, P } = x, wb = new X.Workbook();
  const nP = Math.max(4, P.length), cPem = 6 + 2 * nP, cObj = cPem + 2, fi = cObj + 1, cVal = cPem - 2, js = [...Array(nP).keys()];
  const ws = wb.addWorksheet('COMP', { views: [{ state: 'frozen', xSplit: 5, ySplit: 11, zoomScale: 70, showGridLines: false }], pageSetup: { paperSize: 8, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '6:11', horizontalCentered: true, margins: { left: 0.13, right: 0.09, top: 0.23, bottom: 0.3, header: 0.13, footer: 0.1 } }, headerFooter: { oddFooter: "&L&8Data d'impressió: &D&R&8&P / &N" } });
  const L = (n) => ws.getColumn(n).letter, ref = (n, r) => L(n) + r, cp = (j) => 6 + 2 * j, dat = (s) => (/^\d{4}-\d\d-\d\d/.test(s || '') ? new Date(s.slice(0, 10) + 'T00:00:00Z') : s || null);
  const GR = 'FFF2F2F2', GT = 'FFE3E3E3', GF = 'FFD9D9D9', GC = 'FFFFFFCC', N2 = '#,##0.00', E = '#,##0.00\\ "€"', EC = '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-', DL = '[$-403]d\\ mmmm" de "yyyy;@', PR = P.some((p) => nv(p.ret) % 1) ? '0.0%' : '0%';
  const VORA = { t: 'thin', h: 'hair', m: 'medium' };
  // vora: esquerra, dreta, dalt i baix (t fina, h molt fina, m gruixuda, - cap)
  const pinta = (r1, c1, r2, c2, v, { sz = 12, b = 1, h, w = 'middle', wrap, fons, color, nf, vora = 'tttt', sangria, encongeix } = {}) => {
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2); // abans del format: en combinar, totes les caselles agafen l'estil de la primera
    for (let r = r1; r <= r2; r++) for (let k = c1; k <= c2; k++) {
      const bo = {};
      [['left', k === c1], ['right', k === c2], ['top', r === r1], ['bottom', r === r2]].forEach(([s, si], i) => { if (si && VORA[vora[i]]) bo[s] = { style: VORA[vora[i]] }; });
      ws.getCell(r, k).style = { font: { name: 'Calibri', size: sz, bold: !!b, color: { argb: color || 'FF000000' } }, border: bo,
        alignment: { vertical: w, ...(h ? { horizontal: h } : {}), ...(wrap ? { wrapText: true } : {}), ...(sangria ? { indent: sangria } : {}), ...(encongeix ? { shrinkToFit: true } : {}) },
        ...(fons ? { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: fons } } } : {}), ...(nf ? { numFmt: nf } : {}) };
    }
    if (v != null && v !== '') ws.getCell(r1, c1).value = v;
  };
  const F = (formula, result) => ({ formula, result: result == null ? '' : result }), alt = (r, h) => { ws.getRow(r).height = h; };
  const linies = (t, w) => String(t || '').split('\n').reduce((a, s) => a + Math.max(1, Math.ceil(s.length / w)), 0);
  [10.9, 10.8, 5.6, 50.8, 9.7, ...js.flatMap(() => [11.8, 13.8]), 11.8, 13.8, 11.8, 13.8].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  /* Capçalera */
  [20.1, 19.5, 19.5, 19.5, 15, 32.25, 12, 12, 12, 12, 33.6].forEach((h, i) => alt(i + 1, h));
  ws.mergeCells('A1:C5');
  const logo = await capçalera(x.emp.logo);
  if (logo && logo.width) try {
    const cv = document.createElement('canvas'), k = Math.min(1, 800 / logo.width); cv.width = Math.round(logo.width * k); cv.height = Math.round(logo.height * k); cv.getContext('2d').drawImage(logo, 0, 0, cv.width, cv.height);
    const z = Math.min(190 / cv.width, 104 / cv.height); ws.addImage(wb.addImage({ base64: cv.toDataURL('image/png'), extension: 'png' }), { tl: { col: 0.1, row: 0.2 }, ext: { width: cv.width * z, height: cv.height * z }, editAs: 'oneCell' });
  } catch (e) { console.warn('Logotip', e); }
  pinta(1, 4, 5, 5, 'COMPARATIU DE COMPRES', { sz: 22, h: 'center', vora: '----' });
  const pub = certPub(o), caps = [['ACTIVITAT', d.nom, 'DATA', dat(d.data), 'B.I.', pub ? pub.bi : null], ['OBRA', o.nom, 'N. OBRA', o.codi, 'D.G.', pub ? pub.dg : null], ["CAP D'OBRA", d.capObra, 'N. CONTRACTE', d.contracte, 'BAIXA', +o.baixa ? 1 - o.baixa / 100 : null]];
  caps.forEach((q, i) => { const r = i + 2, v = (i ? 'h' : 'm') + (i === 2 ? 'm' : 'h');
    pinta(r, 6, r, 7, q[0], { vora: 'mh' + v }); pinta(r, 8, r, cPem - 1, q[1], { vora: 'hm' + v, fons: GR });
    pinta(r, cPem, r, cPem, q[2], { vora: 'mm' + v, encongeix: 1 }); pinta(r, cPem + 1, r, cPem + 1, q[3], { vora: '-m' + v, fons: GR, h: 'center', nf: i ? undefined : 'dd/mm/yyyy;@' });
    pinta(r, cObj, r, cObj, q[4], { vora: 'mm' + v }); pinta(r, fi, r, fi, q[5], { vora: 'mm' + v, fons: GR, nf: i === 2 ? '0.0000' : '0.00' }); });
  ['N. partida', 'Amid.', 'u', 'Descripció'].forEach((t, i) => pinta(6, i + 1, 11, i + 1, t, { h: 'center' }));
  [['Empresa', 'nom'], ['C.I.F.', 'nif'], ['Contacte', 'contacte'], ['Telèfon', 'tel'], ['E-mail', 'email']].forEach(([t, k], i) => { pinta(6 + i, 5, 6 + i, 5, t, { h: 'left' });
    js.forEach((j) => pinta(6 + i, cp(j), 6 + i, cp(j) + 1, (P[j] || {})[k], { h: 'center', fons: GR, vora: 'tt' + (i ? 'h' : 't') + 'h', b: i < 4, wrap: !i, encongeix: i > 0 })); });
  pinta(11, 5, 11, 5, '', {});
  pinta(6, cPem, 10, cPem + 1, +o.baixa ? 'PEC amb baixa' : 'PEC', { sz: 14, h: 'center', wrap: 1 }); pinta(6, cObj, 10, fi, 'COST OBJECTIU', { sz: 14, h: 'center', wrap: 1 });
  for (let k = 6; k <= fi; k++) pinta(11, k, 11, k, k % 2 ? 'Import' : 'Preu', { h: 'center', fons: GT });

  /* Partides i ajudes. N() fa que un preu escrit amb text («inclòs») compti zero. */
  const imp = (k, r, v) => F(`ROUND(N(${ref(k, r)})*$B${r},2)`, v || 0), preu = (y) => (y ? y.v.t || y.v.n : null);
  const fila = (r, q, aj) => { const g = { b: 0, fons: GR, vora: 'tthh' }, nf = aj ? N2 : EC;
    pinta(r, 1, r, 1, q.codi, { ...g, h: 'center', encongeix: 1 }); pinta(r, 2, r, 2, q.am, { ...g, h: 'center', nf: N2 }); pinta(r, 3, r, 3, q.ut, { ...g, h: 'center' });
    pinta(r, 4, r, 4, q.desc, { ...g, w: 'top', wrap: 1, vora: 't-hh' }); pinta(r, 5, r, 5, '', { ...g, vora: '-thh' });
    js.forEach((j) => { const y = q.pr[j]; pinta(r, cp(j), r, cp(j), preu(y), { ...g, h: 'right', nf: N2, wrap: 1 }); pinta(r, cp(j) + 1, r, cp(j) + 1, imp(cp(j), r, y && y.i), { b: !aj, vora: 'tthh', nf }); });
    [[cPem, q.pem, q.iPem], [cObj, q.obj, q.iObj]].forEach(([k, p, i]) => { pinta(r, k, r, k, p, { b: 0, vora: 'tthh', nf: N2, fons: k === cObj && !aj ? GC : undefined }); pinta(r, k + 1, r, k + 1, imp(k, r, i), { b: !aj, vora: 'tthh', nf: aj ? N2 : E }); });
    alt(r, Math.min(405, 15.75 * Math.max(1, linies(q.desc, 48)))); };
  let r = 12; const buida = { pr: [] };
  const LL = d.linies.map((l) => { const z = c.l[l.id]; return { codi: l.codi, am: z.am, ut: l.ut, desc: l.desc, pr: P.map((p) => z.imp[p.id]), pem: preu({ v: cpVal(l.pem) }), iPem: z.pem, obj: preu({ v: cpVal(l.obj) }), iObj: z.obj }; });
  while (LL.length < 9) LL.push(buida);
  LL.forEach((q) => fila(r++, q));
  const rSub = r++, parells = [...js.map((j) => [cp(j), P[j] && c.p[P[j].id]]), [cPem, { sub: c.pem, aj: 0, total: c.pem }, 1], [cObj, { sub: c.obj, aj: 0, total: c.obj }, 1]], suma = (k, a, b) => `SUM(${ref(k + 1, a)}:${ref(k + 1, b)})`;
  alt(rSub, 24.75); pinta(rSub, 1, rSub, 5, '', { sz: 14 });
  parells.forEach(([k, t, g]) => pinta(rSub, k, rSub, k + 1, F(suma(k, 12, rSub - 1), t ? t.sub : 0), { sz: 14, h: 'right', nf: g ? E : EC, fons: g ? GR : undefined }));
  alt(r, 18); pinta(r, 1, r, 5, 'AJUDES / ALTRES CONCEPTES:', { h: 'center' }); pinta(r, 6, r, fi, '', { sz: 1 }); r++;
  const rA = r, AA = d.ajudes.map((a) => { const am = evalua(a.am); return { am: isNaN(am) ? 0 : am, ut: a.ut, desc: a.desc, pr: P.map((p) => (c.a[a.id] || {})[p.id]) }; });
  while (AA.length < 7) AA.push(buida);
  AA.forEach((q) => fila(r++, q, 1));
  const rAj = r++; alt(rAj, 23.25); pinta(rAj, 1, rAj, 5, ' SUMA JUNTAMENT AMB ALTRES CONCEPTES (NO ES REDACTEN EN EL CONTRACTE)', { sz: 14, encongeix: 1 });
  parells.forEach(([k, t, g]) => pinta(rAj, k, rAj, k + 1, F(suma(k, rA, rAj - 1), t ? t.aj : 0), { sz: 14, h: 'right', nf: N2, fons: g ? GR : undefined }));

  /* Totals. La fila amagada, com al model, porta el total de l'adjudicat per calcular les K. */
  const rTot = r++, rAd = r++, rFin = r++, rTf = r++, rMi = r++, adj = c.adj ? P.indexOf(c.adj) : -1, tAd = c.adj ? c.p[c.adj.id].total : null;
  alt(rTot, 25.5); pinta(rTot, 1, rTot, 5, 'TOTAL DEL COMPARATIU', { sz: 16, h: 'left' });
  parells.forEach(([k, t, g], j) => { const f = F(`${ref(k, rSub)}+${ref(k, rAj)}`, t ? t.total : 0);
    if (g) { pinta(rTot, k, rTot, k + 1, f, { sz: 16, h: 'right', nf: N2, fons: GF }); return; }
    pinta(rTot, k, rTot, k, j === adj ? 1 : 0, { sz: 16, h: 'center', nf: '[=1]"☒";"☐"', vora: 't-tt' }); pinta(rTot, k + 1, rTot, k + 1, f, { sz: 16, nf: EC, vora: '-ttt', encongeix: 1 });
    ws.getCell(rTot, k).dataValidation = { type: 'list', allowBlank: true, formulae: ['"0,1"'], showErrorMessage: true, errorTitle: 'Adjudicació', error: '1 = adjudicat, 0 = no adjudicat' };
    ws.getCell(rAd, k).value = F(`IF(${ref(k, rTot)}=1,${ref(k + 1, rTot)},"")`, j === adj ? tAd : ''); });
  ws.getRow(rAd).hidden = true;
  const totAd = `SUM(${ref(6, rAd)}:${ref(cPem - 1, rAd)})`;
  [rFin, rTf, rMi].forEach((q, i) => { alt(q, 25.5); pinta(q, 3, q, 5, ['FINANCERS', 'TOTAL COMPARATIU - INCLÒS FINANCERS', 'MILLORA SEGONS PLANIFICAT'][i], { h: 'left' }); });
  js.forEach((j) => { const k = cp(j), p = P[j], t = p && c.p[p.id];
    pinta(rFin, k, rFin, k + 1, t && t.fin ? t.fin : null, { sz: 14, h: 'right', nf: N2 }); pinta(rTf, k, rTf, k + 1, F(`${ref(k + 1, rTot)}+${ref(k, rFin)}`, t ? t.totFin : 0), { sz: 16, h: 'right', nf: N2 });
    pinta(rMi, k, rMi, k + 1, F(`IF(OR(${ref(k, rTf)}=0,${ref(cObj, rTot)}=0),"",1-${ref(k, rTf)}/${ref(cObj, rTot)})`, t && t.totFin && c.obj ? t.millora : ''), { sz: 16, h: 'center', nf: '0%' }); });
  [[cPem, 'K Adjudicat', c.kAdj], [cObj, 'K Planificat', c.kPlan]].forEach(([k, l, v]) => { pinta(rFin, k, rFin, k + 1, l, { h: 'center' }); pinta(rTf, k, rTf, k + 1, F(`IF(${totAd}=0,"",${ref(k, rTot)}/${totAd})`, v), { h: 'center', nf: '0.00' }); });
  pinta(rMi, cPem, rMi, fi, F(`IF(${ref(cObj, rTot)}=0,"",${ref(cPem, rTot)}/${ref(cObj, rTot)})`, c.coef), { sz: 20, h: 'center', nf: '0.00' });
  const cond = (rang, regles) => ws.addConditionalFormatting({ ref: rang, rules: regles.map(([f, color, fons], i) => ({ type: 'expression', priority: i + 1, formulae: [f], style: { font: { color: { argb: color } }, ...(fons ? { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: fons } } } : {}) } })) });
  const num = (q, op) => `AND(ISNUMBER(${q}),${q}${op})`, mi = ref(6, rMi), kk = ref(cPem, rTf), co = ref(cPem, rMi);
  cond(`${mi}:${ref(cPem - 1, rMi)}`, [[num(mi, '<0'), 'FF9C0006'], [num(mi, '>0'), 'FF00B050']]);
  cond(`${kk}:${ref(fi, rTf)}`, [[num(kk, '<1'), 'FFFF0000'], [num(kk, '>1'), 'FF00B050']]);
  cond(`${co}:${ref(fi, rMi)}`, [[num(co, '<0'), 'FF9C0006', 'FFFFC7CE'], [num(co, '=0'), 'FF9C5700', 'FFFFEB9C'], [num(co, '>0'), 'FF006100', 'FFC6EFCE']]);

  /* Condicions i observacions */
  alt(r++, 21.75); const rCo = r++, rRe = r++; alt(rCo, 24); alt(rRe, 24); alt(r++, 15.75); const rOb = r++;
  pinta(rCo, 3, rCo, 5, 'CONDICIONS DE PAGAMENT'); pinta(rRe, 3, rRe, 5, 'RETENCIÓ DE GARANTIA'); pinta(rOb, 3, rOb, 5, 'OBSERVACIONS', { sz: 10, h: 'left' });
  const diesN = (v) => (/^\s*\d+\s*$/.test(v ?? '') ? +v : v);
  js.forEach((j) => { const k = cp(j), p = P[j] || {}, a = { sz: 10, h: 'center', fons: GR };
    pinta(rCo, k, rCo, k, p.pagTipus, { ...a, encongeix: 1 }); pinta(rCo, k + 1, rCo, k + 1, diesN(p.pagDies), { ...a, encongeix: 1 }); pinta(rRe, k, rRe, k + 1, nv(p.ret) ? nv(p.ret) / 100 : null, { ...a, nf: PR });
    pinta(rOb, k, rOb, k + 1, p.obs, { sz: 10, b: 0, h: 'left', wrap: 1 }); });
  alt(rOb, Math.min(405, Math.max(66, 13.5 * Math.max(0, ...P.map((p) => linies(p.obs, 27))))));
  pinta(rCo, cPem, rRe, cPem + 1, 'COEFICIENT', { sz: 16, h: 'center', vora: 't-tt' }); pinta(rCo, cObj, rRe, fi, 'PEC/PLANIFICAT', { sz: 16, h: 'center', wrap: 1, vora: '-ttt' });

  /* Adjudicació i signatures */
  alt(r++, 15.75); const rF = r; [24, 5.25, 18.75, 18.75, 18.75, 15.75, 41.45, 15.75, 15.75].forEach((h) => alt(r++, h));
  const marques = js.map((j) => `${ref(cp(j), rTot)}=1`), quants = `(${marques.map((m) => `(${m})`).join('+')})`;
  const tria = (f, v) => F(`IF(${quants}>1,"ERROR",${js.reduceRight((a, j) => `IF(${marques[j]},${f(j)},${a})`, '"PER ADJUDICAR"')})`, c.adj ? v : 'PER ADJUDICAR'), pa = c.adj || {}, text = (q) => `IF(${q}="","",${q})`;
  pinta(rF, 1, rF, 2, 'FORMA PAGAMENT', { h: 'center' }); pinta(rF, 3, rF, 5, 'DATES', { h: 'center' }); pinta(rF, 6, rF, 10, 'ADJUDICATARI', { h: 'center' });
  [['DIES:', (j) => text(ref(cp(j) + 1, rCo)), diesN(pa.pagDies), 'INICI', dat(d.inici) || 'A concretar'], ['TIPUS:', (j) => text(ref(cp(j), rCo)), pa.pagTipus, 'FINAL', dat(d.final) || 'A concretar'], ['RET.:', (j) => text(ref(cp(j), rRe)), nv(pa.ret) ? nv(pa.ret) / 100 : '', 'PENAL.', d.penal || 'Segons contracte']].forEach(([l, f, v, l2, v2], i) => { const q = rF + 2 + i, b = i === 2 ? 't' : '-';
    pinta(q, 1, q, 1, l, { vora: 't-' + (i ? '-' : 't') + b }); pinta(q, 2, q, 2, tria(f, v), { h: 'center', nf: i === 2 ? PR : undefined, encongeix: 1 }); pinta(q, 3, q, 3, l2, { sz: 11, vora: 'tt' + (i ? '-' : 't') + b, encongeix: 1 }); pinta(q, 4, q, 5, v2, { h: 'center', fons: GR, nf: DL, encongeix: 1 }); });
  pinta(rF + 2, 6, rF + 4, 10, tria((j) => text(ref(cp(j), 6)), pa.nom || ''), { sz: 20, h: 'center', wrap: 1, fons: 'FF9E3223', color: 'FFFFFFFF' });
  pinta(rF + 6, 1, rF + 8, 2, 'COMENTARIS', { h: 'center' }); pinta(rF + 6, 3, rF + 8, 5, d.comentaris, { sz: 10, h: 'center', wrap: 1, fons: GR });
  alt(rF + 6, Math.max(41.45, 13.5 * linies(d.comentaris, 62) - 31.5));
  pinta(rF + 6, 6, rF + 6, 10, 'IMPORT ADJUDICAT', { h: 'center' }); pinta(rF + 7, 6, rF + 8, 10, tria((j) => ref(cp(j), rSub), c.impAdj), { sz: 18, h: 'center', nf: E });
  pinta(rF, cVal, rF + 2, fi, 'VALIDACIÓ I SIGNATURES', { h: 'center' });
  ["CAP D'OBRA", "CAP D'ÀREA", 'DIRECCIÓ GENERAL'].forEach((t, i) => { const k = cVal + 2 * i; pinta(rF + 3, k, rF + 3, k + 1, t, { h: 'center' }); pinta(rF + 4, k, rF + 7, k + 1, ''); pinta(rF + 8, k, rF + 8, k, 'DATA:', { h: 'left', sangria: 1, vora: 't-tt' }); pinta(rF + 8, k + 1, rF + 8, k + 1, i ? '' : dat(d.data), { h: 'right', sangria: 1, vora: '-ttt', nf: '[$-403]d\\ mmm\\ yyyy;@' }); });
  // A3 d'una sola pàgina, com el model, mentre es pugui llegir bé; si no, les pàgines que calguin amb la capçalera repetida
  let alt0 = 0, ample = 0; for (let q = 1; q <= rF + 8; q++) if (q !== rAd) alt0 += ws.getRow(q).height || 15; for (let k = 1; k <= fi; k++) ample += ws.getColumn(k).width * 5.6;
  if (alt0 / 810 <= 1.4 * Math.max(1, ample / 1174)) ws.pageSetup.fitToHeight = 1;
  ws.pageSetup.printArea = `A1:${ref(fi, rF + 8)}`;
  return { blob: new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nom: x.nom + '.xlsx' };
}
async function cpDoc(t) {
  if (CP.brut && CANWRITE && !(await cpDesa())) return;
  toast('Preparant el document…');
  let r; try { r = await (t === 'pdf' ? cpPdf() : cpXls()); } catch (e) { console.error(e); toast('No s\'ha pogut generar el document. Comprova la connexió.'); return; }
  if (t !== 'pdf') { baixaBlob(r.blob, r.nom); toast('Excel descarregat.'); return; }
  visor(r.nom, async () => r.blob);
}

/* ---------- Accions ---------- */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'cpCrea') { cpCrea(); return; }
  if (t === 'cpAfegeix') { cpAfegeix(); return; }
  if (!CP || !t.startsWith('cp')) return;
  const d = CP.d;
  if (t === 'cpObra') { e.preventDefault(); V.obraTab = 'ofertes'; location.hash = 'obra-' + a.dataset.id; }
  else if (t === 'cpTria') cpTria();
  else if (t === 'cpMarcaOk') { const p = d.prov[+a.dataset.j]; if (p && p.marca) delete p.marca[a.dataset.l]; CP.brut = true; paint(); }
  else if (t === 'cpMarcaVeu') { const p = d.prov[+a.dataset.j], m = p && (p.marca || {})[a.dataset.l], f = m && S.fitxers.find((x) => x.id === m.doc); if (!m) return; drawer(m.t === 'nova' ? 'Fila nova de l\'oferta' : 'Preu per revisar', `<div><b>${esc(p.nom || 'Proveïdor')}</b></div><div style="white-space:pre-wrap">${esc(m.msg)}</div>${f ? `<div><button class="btn sm" data-act="veuDoc" data-id="${esc(f.id)}">Obre l'oferta</button></div>` : ''}`, `<span class="sp"></span><button class="btn" data-act="close">Tanca</button>${cpBloc() ? '' : `<button class="btn pri" data-act="cpMarcaOk" data-j="${a.dataset.j}" data-l="${esc(a.dataset.l)}">D'acord</button>`}`); }
  else if (t === 'cpRellegeix') { a.disabled = true; await cpRellegeix(+a.dataset.j); }
  else if (t === 'cpNovaL') { d.linies.push({ id: newId('cl'), pid: '', codi: '', desc: '', am: 1, ut: 'u', pem: '', obj: '' }); CP.brut = true; paint(); }
  else if (t === 'cpTreuL') { d.linies.splice(+a.dataset.i, 1); CP.brut = true; paint(); }
  else if (t === 'cpNouA') { d.ajudes.push({ id: newId('ca'), desc: '', am: 1, ut: 'u' }); CP.brut = true; paint(); }
  else if (t === 'cpTreuA') { d.ajudes.splice(+a.dataset.i, 1); CP.brut = true; paint(); }
  else if (t === 'cpNouP') { d.prov.push(cpNouProv()); CP.brut = true; paint(); }
  else if (t === 'cpTreuP') { if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma'; return; } const p = d.prov.splice(+a.dataset.j, 1)[0]; if (d.adj === p.id) d.adj = ''; CP.brut = true; paint(); }
  else if (t === 'cpTreuDoc') { d.prov[+a.dataset.j].docs.splice(+a.dataset.k, 1); CP.brut = true; paint(); }
  else if (t === 'cpNoAdj') { d.adj = ''; if (d.estat === 'Adjudicat' && !d.comandaId) d.estat = 'En curs'; CP.brut = true; paint(); }
  else if (t === 'cpDesa') { if (await cpDesa()) toast('Comparatiu desat.'); }
  else if (t === 'cpDesfes') { CP = null; paint(); }
  else if (t === 'cpComanda') cpComanda();
  else if (t === 'cpDoc') cpDoc(a.dataset.t);
  else if (t === 'cpDel') { if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma: elimina'; return; } const nm = d.num; try { await remove('ofertes', CP.id); } catch (x) { return; } logA(`Eliminat el comparatiu ${nm}`); const oid = d.obraId; CP = null; toast('Comparatiu eliminat.'); if (oid) { V.obraTab = 'ofertes'; location.hash = 'obra-' + oid; } else location.hash = 'ofertes'; }
});
window.addEventListener('beforeunload', (e) => { if (CP && CP.brut) e.preventDefault(); });
window.addEventListener('hashchange', () => { if (CP && !CP.brut && !location.hash.startsWith('#comp-')) CP = null; });
