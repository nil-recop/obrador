/* ASBUILT: recull de la documentació final de cada obra, organitzada per materials.
   - Materials: surten sols dels textos de les partides i contradictòries aprovades, i dels documents del projecte que es llegeixen aquí (obrador-materials.js).
     Un material és una sola línia encara que surti a moltes partides. Cadascun té fitxa tècnica, marcatge CE i garantia o certificat.
     Els que només surten al projecte queden per revisar; es poden afegir a mà, canviar de nom, ajuntar i treure.
   - Documentació general: projecte, plànols definitius, llibres, certificats, manuals…
   - Diari d'obra: hi entra tot sol, amb les fotos; es pot treure alguna entrada.
   - Actes de visita: col·lecció nova «actes». Les visites anotades al diari sense acta s'avisen.
   - «Demana el que falta» agrupa els documents per proveïdor i en prepara el text; «Genera l'ASBUILT» en fa un ZIP amb índex.
   Col·leccions noves, sense canvis a la base de dades: `actes` i `asbuilt`, amb l'id «<obra>~<ref>»:
     ref «m-<clau>»: un material { n, g, dd: documents per defecte, nom, marca, prov (si s'han canviat), ok: afegit del projecte o a mà, fora: tret, a: ajuntat a una altra clau, docs }
     ref «p»: el que s'ha llegit del projecte { docs: { <fitxer>: { data, mats } } }
     ref «g»: documentació general; ref «d»: dies del diari que no s'inclouen.
   docs[tipus] = { fs: [ids de fitxers], cal: true|false (si s'ha canviat el que toca per defecte), dem: { a, data, limit, per } } */
(() => { const s = document.createElement('style'); s.textContent = `
.ab-doc{border:1px solid var(--line);border-radius:6px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.ab-doc>header{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ab-doc>header b{flex:1;min-width:130px}
.ab-doc .peu{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ab-doc select{border:1px solid var(--line);background:var(--bg);border-radius:5px;padding:4px 8px;font-size:12.5px;max-width:190px}
.ab-bloc{display:flex;flex-direction:column;gap:8px}.ab-bloc>h4{margin:0;font-size:14px}
.ab-tria{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;padding:7px 10px;border-bottom:1px solid var(--line)}.ab-tria:last-child{border-bottom:0}.ab-tria small{display:block;color:var(--muted)}
.ab-tries{border:1px solid var(--line);border-radius:6px}.ab-tries.alt{max-height:280px;overflow:auto}
.ab-text{min-height:210px!important;font-size:13.5px}`; document.head.append(s); })();

const AB_TIPUS = [['ft', 'Fitxa tècnica'], ['ce', 'Marcatge CE'], ['ga', 'Garantia o certificat']];
const AB_GEN = [['planols', 'Plànols definitius (as built)'], ['projecte', 'Projecte i modificacions aprovades'], ['llicencia', "Llicència d'obres"], ['obertura', 'Obertura del centre de treball'], ['pss', 'Pla de seguretat i salut aprovat'],
  ['ordres', "Llibre d'ordres i assistències"], ['incidencies', "Llibre d'incidències"], ['assajos', 'Control de qualitat i assajos'], ['residus', 'Certificats de gestió de residus'], ['legal', "Legalitzacions i butlletins d'instal·lacions"],
  ['manual', "Manual d'ús i manteniment"], ['cfo', "Certificat final d'obra"], ['recepcio', 'Acta de recepció']];
const AB_CARP = { p: CARP_OBRA[4], g: CARP_OBRA[7], a: CARP_OBRA[6] };
S.asbuilt = []; S.actes = [];
COLS.push('asbuilt', 'actes');
Object.assign(TONE, { Falta: 'bad', Demanada: 'info', 'Fora de termini': 'bad', 'No cal': 'neu' });
TONE.Rebuda = 'ok';
M.actes = { t: 'Actes de visita', s: 'acta', tit: 'num', camps: [
  { k: 'num', l: 'Acta núm.', tp: 'text', req: 1 }, { k: 'data', l: 'Data', tp: 'date', req: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1, w: 1 },
  { k: 'assistents', l: 'Assistents', tp: 'area', w: 1 }, { k: 'temes', l: 'Temes tractats', tp: 'area', w: 1 }, { k: 'acords', l: 'Ordres i acords', tp: 'area', w: 1 },
  { k: 'autor', l: 'Redactada per', tp: 'text' }], cols: ['num', 'data', 'temes', 'acords'] };

/* ---------- Què cal i en quin estat és ---------- */
const abNet = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/·/g, '');
const abRec = (oid, ref) => S.asbuilt.find((x) => x.id === oid + '~' + ref) || { obraId: oid, ref, docs: {} };
const abFit = (id) => S.fitxers.find((f) => f.id === id && !f.paperera);
const abFits = (d) => ((d && d.fs) || []).map(abFit).filter(Boolean);
function abEstat(d, cal) {
  if (abFits(d).length) return 'Rebuda';
  if (!(d && d.cal != null ? d.cal : cal)) return 'No cal';
  return d && d.dem ? (d.dem.limit && d.dem.limit < today() ? 'Fora de termini' : 'Demanada') : 'Falta';
}
const abIts = (oid) => impPartides(oid).filter((x) => x.mk === 'partides' || ['Aprovat', 'Executat'].includes(x.p.estat));
/* Materials d'una partida; es recorden mentre no en canviï el text */
const AB_MEM = new Map();
function abMatsDe(p) {
  const v = [p.capitol, p.descripcio, p.text, ...(p.materials || [])].join('|'), m = AB_MEM.get(p.id); if (m && m.v === v) return m.l;
  const l = ObradorMaterials.dePartida(p); AB_MEM.set(p.id, { v, l }); return l;
}
const abLlegits = (oid) => Object.entries(abRec(oid, 'p').docs || {}).filter(([id]) => abFit(id));
/* { l: materials de l'obra, per: del projecte per revisar, fora: trets } */
function abMats(oid) {
  const m = new Map(), recs = new Map(S.asbuilt.filter((x) => x.obraId === oid && String(x.ref).startsWith('m-')).map((x) => [x.ref.slice(2), x])), proj = new Map();
  const cap = (k) => { const vist = new Set(); while (recs.has(k) && recs.get(k).a && !vist.has(k)) { vist.add(k); k = recs.get(k).a; } return k; };
  const posa = (on, k0, x) => {
    const k = cap(k0), r = recs.get(k) || {}; if (!on.has(k)) on.set(k, { k, ref: 'm-' + k, n: r.nom || r.n || x.n, n0: r.n || x.n, g: r.g || x.g, dd: r.dd != null ? r.dd : x.docs || '', car: [], marca: r.marca || '', prov: '', ps: [], pr: [], r });
    const o = on.get(k); (x.car || []).forEach((c) => { if (!o.car.includes(c)) o.car.push(c); }); if (!o.marca && r.marca == null) o.marca = x.marca || ''; return o;
  };
  abIts(oid).forEach(({ p, mk }) => abMatsDe(p).forEach((x) => { const o = posa(m, x.k, x); if (!o.ps.some((y) => y.p === p)) o.ps.push({ p, mk }); }));
  recs.forEach((r, k) => { if (!r.a && (r.ok || Object.values(r.docs || {}).some((d) => abFits(d).length))) posa(m, k, { n: r.n, g: r.g, docs: r.dd }); });
  abLlegits(oid).forEach(([fid, d]) => (d.mats || []).forEach((x) => { const o = posa(m.has(cap(x.k)) ? m : proj, x.k, x); o.pr.push({ fid, pgs: x.pgs || [], x: x.x }); }));
  const ord = Object.values(ObradorMaterials.G), l = [...m.values()].sort((a, b) => ord.indexOf(a.g) - ord.indexOf(b.g) || a.n.localeCompare(b.n, 'ca'));
  l.forEach((o) => { const is = [...new Set(o.ps.map((x) => abIndustrial(x.p)).filter(Boolean))]; o.prov = o.r.prov != null ? o.r.prov : is.length === 1 ? is[0] : ''; });
  const pl = [...proj.values()].sort((a, b) => ord.indexOf(a.g) - ord.indexOf(b.g) || a.n.localeCompare(b.n, 'ca'));
  return { l: l.filter((o) => !o.r.fora), per: pl.filter((o) => !o.r.fora), fora: [...l, ...pl].filter((o) => o.r.fora) };
}
const abMat = (oid, k) => { const t = abMats(oid); return [...t.l, ...t.per, ...t.fora].find((x) => x.k === k); };
const abDef = (o) => AB_TIPUS.map(([k]) => k).filter((k) => String(o.dd).includes(k[0]));
/* Industrial de la partida: el de la fitxa o, si no n'hi ha, el de les compres que hi van imputades */
function abIndustrial(p) {
  const n = String(p.industrial || '').trim(); if (n) return n;
  const l = [...new Set((impMapa().get(p.id) || []).filter((x) => x.mk === 'comandes' || x.mk === 'factures').map((x) => String(x.f.proveidor || x.f.tercer || '').trim()).filter(Boolean))];
  return l.length === 1 ? l[0] : '';
}
const abGenTipus = (oid) => [...AB_GEN, ...(abRec(oid, 'g').extra || []).map((x) => [x.k, x.l])];
/* Tots els documents previstos d'una obra, un per línia */
function abDocs(oid) {
  const out = [];
  abMats(oid).l.forEach((m) => { const def = abDef(m), docs = m.r.docs || {}; AB_TIPUS.forEach(([k, l]) => out.push({ ref: m.ref, k, l, m, d: docs[k], e: abEstat(docs[k], def.includes(k)) })); });
  const g = abRec(oid, 'g'); abGenTipus(oid).forEach(([k, l]) => out.push({ ref: 'g', k, l, d: g.docs[k], e: abEstat(g.docs[k], true) }));
  return out;
}
function abCompta(ds) {
  const n = (...e) => ds.filter((x) => e.includes(x.e)).length, reb = n('Rebuda'), tot = ds.length - n('No cal');
  return { reb, tot, falta: n('Falta'), dem: n('Demanada', 'Fora de termini'), tard: n('Fora de termini'), pct: tot ? Math.round(reb / tot * 100) : 0 };
}
const abDiari = (oid) => S.diari.filter((x) => x.obraId === oid).sort((a, b) => String(b.data).localeCompare(String(a.data)));
const abFora = (oid) => new Set(abRec(oid, 'd').fora || []);
const abActes = (oid) => S.actes.filter((x) => x.obraId === oid).sort((a, b) => String(b.data).localeCompare(String(a.data)));
const abSenseActa = (oid) => { const ds = new Set(abActes(oid).map((a) => a.data)); return abDiari(oid).filter((x) => String(x.visites || '').trim() && !ds.has(x.data)); };
async function abDesa(oid, ref, f) {
  const { id, ...r } = JSON.parse(JSON.stringify(abRec(oid, ref))); r.docs = r.docs || {}; f(r);
  await save('asbuilt', oid + '~' + ref, r);
}
/* El mateix per a un material: s'hi guarda el nom, el grup i els documents, perquè no es perdi si després canvia la partida */
const abDesaRef = (oid, ref, f) => { const m = ref.startsWith('m-') ? abMat(oid, ref.slice(2)) : null; return abDesa(oid, ref, (r) => { if (m) { r.n = m.n0; r.g = m.g; r.dd = m.dd; } f(r); }); };

/* ---------- Pantalla ---------- */
const AB = { tab: 'materials', q: '', estat: '' };
const abPot = () => !['encarregat', 'rrhh', 'tecnic_estudis'].includes(rolMeu());
ADMINISTRATIU_VEU.add('asbuilt');
if (typeof admPotMenu === 'function') { const _apmAb = admPotMenu; admPotMenu = function (k) { return k === 'asbuilt' ? abPot() : _apmAb(k); }; }
navAfegeix('Obres', ['asbuilt', 'ASBUILT', 'M4 5a2 2 0 0 1 2-2h9l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM14 3v6h6M8 14l3 3 5-5'], 'diari');
DEPT.asbuilt = 'Obres';
const _routeAb = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return h === 'asbuilt' ? { v: 'asbuilt' } : h.startsWith('asbuilt-') ? { v: 'asbuilt', id: h.slice(8) } : _routeAb(); };
const _viewAb = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'asbuilt') return _viewAb(r);
  if (!abPot()) return '<div class="head"><div><h1>Sense accés</h1></div></div><div class="empty">El teu rol no dona accés a aquesta part.</div>';
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  if (!r.id) return abLlista();
  const o = obra(r.id);
  return o && obraVisible(o) ? abObra(o) : '<div class="empty"><b>No s\'ha trobat aquesta obra</b><a class="btn" href="#asbuilt">Torna a ASBUILT</a></div>';
};
function abLlista() {
  const ord = ['Recepció provisional', 'En execució', 'Aturada', 'Preparació', 'Tancada'], obs = obresVisibles().filter((o) => o.estat !== 'Licitació' && !o.ute).sort((a, b) => ord.indexOf(a.estat) - ord.indexOf(b.estat) || String(a.codi).localeCompare(String(b.codi)));
  return `<div class="head"><div><div class="eyebrow">Obres</div><h1>ASBUILT</h1></div></div>
  ${obs.length ? `<div class="tw"><table><thead><tr><th>Obra</th><th>Estat</th><th>Documentació rebuda</th><th class="num">Falten</th><th class="num">Demanats</th><th class="num">Diari</th><th class="num">Actes</th></tr></thead><tbody>
  ${obs.map((o) => { const c = abCompta(abDocs(o.id)); return `<tr data-act="abObre" data-id="${esc(o.id)}"><td class="t-main"><div class="code">${esc(o.codi || '')}</div>${esc(o.nom || '')}</td><td>${pill(o.estat)}</td><td>${progHtml(c.pct)}</td><td class="num">${c.falta || '—'}</td><td class="num">${c.dem || '—'}${c.tard ? `<span class="l2" style="color:var(--bad)">${c.tard} fora de termini</span>` : ''}</td><td class="num">${abDiari(o.id).length || '—'}</td><td class="num">${abActes(o.id).length || '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty"><b>Cap obra</b>No tens cap obra assignada.</div>'}`;
}
function abObra(o) {
  const ds = abDocs(o.id), c = abCompta(ds), di = abDiari(o.id), fora = abFora(o.id), ac = abActes(o.id), fotos = sum(di.filter((x) => !fora.has(x.id)), (x) => (x.fotos || []).filter(abFit).length), sa = abSenseActa(o.id).length;
  const kp = (l, v, s, col) => `<div class="kpi"><div class="l">${l}</div><div class="v"${col ? ` style="color:var(--${col})"` : ''}>${v}</div><div class="s">${s}</div></div>`;
  const pend = (f) => ds.filter((x) => f(x) && !['Rebuda', 'No cal'].includes(x.e)).length;
  const tabs = [['materials', 'Materials', pend((x) => x.m)], ['general', 'Documentació general', pend((x) => !x.m)], ['diari', "Diari d'obra", 0], ['actes', 'Actes de visita', sa]];
  const cos = AB.tab === 'general' ? abGeneral(o) : AB.tab === 'diari' ? abDiariHtml(o) : AB.tab === 'actes' ? abActesHtml(o) : abMaterials(o);
  return `<div class="crumb"><a href="#asbuilt">ASBUILT</a> / <a href="#obra-${esc(o.id)}">Obra ${esc(o.codi || '')}</a></div>
  <div class="head"><div><h1>${esc(o.nom || '')}</h1></div>${pill(o.estat)}<span class="sp"></span>
   ${CANWRITE ? `<button class="btn" data-act="abDemana" data-id="${esc(o.id)}">Demana el que falta</button>` : ''}<button class="btn pri" data-act="abGenera" data-id="${esc(o.id)}">Genera l'ASBUILT</button></div>
  <div class="kpis">${kp('Documentació rebuda', c.pct + '%', `${c.reb} de ${c.tot} documents`)}${kp('Falten per demanar', c.falta, 'Documents', c.falta ? 'bad' : 'ok')}${kp('Demanats', c.dem, c.tard ? `${c.tard} fora de termini` : 'Pendents de rebre', c.tard ? 'bad' : '')}${kp('Diari i actes', `${di.length} · ${ac.length}`, `${di.length} dies de diari, ${fotos} fotos, ${ac.length} ${ac.length === 1 ? 'acta' : 'actes'}`)}</div>
  <div class="tabs" role="tablist">${tabs.map(([k, l, n]) => `<button role="tab" aria-selected="${k === AB.tab}" class="${k === AB.tab ? 'on' : ''}" data-act="abTab" data-v="${k}">${l}${n ? ` <span class="code">${n}</span>` : ''}</button>`).join('')}</div>${cos}`;
}
const abOrigen = (m) => { const c = m.ps.map((x) => x.p.codi || (x.mk === 'modificats' ? 'Contradictòria' : 'Sense codi')); return c.length ? esc(c.slice(0, 3).join(', ')) + (c.length > 3 ? ` i ${c.length - 3} més` : '') : '<span class="muted">—</span>'; };
const abPag = (r) => { const l = r.pgs || []; return l.length ? `pàg. ${l.slice(0, 5).join(', ')}${l.length > 5 ? '…' : ''}` : ''; };
const abProjDocs = (oid) => S.fitxers.filter((f) => f.owner === oid && !f.paperera && [CARP_OBRA[0], CARP_OBRA[1]].includes(f.carpeta) && /\.(pdf|bc3)$/i.test(f.nom)).sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca'));
function abMaterials(o) {
  const t = abMats(o.id), q = abNet(AB.q), tret = AB.estat === 'Trets', per = new Map(), llegit = abLlegits(o.id).length; abDocs(o.id).filter((x) => x.m).forEach((x) => { if (!per.has(x.ref)) per.set(x.ref, []); per.get(x.ref).push(x); });
  const ok = (tret ? t.fora : t.l).filter((m) => (!q || abNet([m.n, m.marca, m.g, m.prov, ...m.ps.map((x) => `${x.p.codi} ${x.p.descripcio}`)].join(' ')).includes(q)) && (tret || !AB.estat || per.get(m.ref).some((x) => x.e === AB.estat)));
  const avis = (tx, bt) => `<section class="panel" style="margin-bottom:14px"><ul class="alist"><li class="t-warn" style="cursor:default"><span class="dot"></span><div class="tx">${tx}</div>${bt}</li></ul></section>`;
  let g = null; const files = ok.map((m) => {
    const h = m.g !== g ? `<tr class="cap"><td colspan="${4 + AB_TIPUS.length}">${esc(m.g)}</td></tr>` : ''; g = m.g; const sub = [m.marca, m.car.slice(0, 4).join(' · ')].filter(Boolean).join(' · ');
    return h + `<tr data-act="abMat" data-k="${esc(m.k)}" data-o="${esc(o.id)}" tabindex="0"><td class="t-main">${esc(m.n)}${sub ? `<div class="muted small">${esc(sub)}</div>` : ''}</td><td>${abOrigen(m)}</td><td>${m.pr.length ? m.pr.map((r) => `<div>${esc(abTallaNom((abFit(r.fid) || {}).nom))}${abPag(r) ? `<span class="muted small"> ${abPag(r)}</span>` : ''}</div>`).slice(0, 2).join('') : '<span class="muted">—</span>'}</td><td>${esc(m.prov) || '<span class="muted">—</span>'}</td>${tret ? `<td colspan="${AB_TIPUS.length}"><span class="muted">Tret de la llista</span></td>` : per.get(m.ref).map((x) => `<td>${x.e === 'No cal' ? '<span class="muted">No cal</span>' : pill(x.e)}</td>`).join('')}</tr>`;
  }).join('');
  return `${CANWRITE && !llegit && abProjDocs(o.id).length ? avis('El projecte encara no s\'ha llegit', `<button class="btn sm" data-act="abLlegeix" data-o="${esc(o.id)}">Tria els documents</button>`) : ''}${CANWRITE && t.per.length ? avis(`${t.per.length} ${t.per.length === 1 ? 'material surt' : 'materials surten'} al projecte i a cap partida`, `<button class="btn sm" data-act="abRevisa" data-o="${esc(o.id)}">Revisa'ls</button>`) : ''}
  <div class="tools"><input type="search" id="ab-q" placeholder="Cerca material, partida o proveïdor…" value="${esc(AB.q)}" aria-label="Cerca"><select id="ab-e" aria-label="Filtra per estat"><option value="">Tots els estats</option>${['Falta', 'Demanada', 'Fora de termini', 'Rebuda', 'No cal', ...(t.fora.length ? ['Trets'] : [])].map((e) => `<option ${e === AB.estat ? 'selected' : ''}>${e}</option>`).join('')}</select><span style="flex:1"></span>${CANWRITE ? `<button class="btn sm" data-act="abLlegeix" data-o="${esc(o.id)}">Llegeix el projecte</button><button class="btn sm" data-act="abNou" data-o="${esc(o.id)}">+ Afegeix un material</button>` : ''}</div>
  <div class="tw"><table><thead><tr><th>Material</th><th>Partides</th><th>Projecte</th><th>Proveïdor</th>${AB_TIPUS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${files || `<tr><td colspan="${4 + AB_TIPUS.length}" class="empty">${t.l.length || tret ? 'Cap resultat.' : 'Encara no hi ha cap material. Entra les partides de l\'obra o llegeix-ne el projecte.'}</td></tr>`}</tbody></table></div>`;
}
const abTallaNom = (n) => { const s = String(n || '').replace(/\.\w+$/, ''); return s.length > 34 ? s.slice(0, 33) + '…' : s; };

/* ---------- Fitxa d'un material ---------- */
const abProvs = () => `<datalist id="ab-provs">${[...new Set(S.tercers.map((t) => t.nom).filter(Boolean))].sort().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
function abMatObre(oid, k) {
  const m = abMat(oid, k); if (!m) return; const at = `data-o="${esc(oid)}" data-k="${esc(k)}"`, fora = !!m.r.fora, alt = abMats(oid).l.filter((x) => x.k !== k), dis = CANWRITE ? '' : 'disabled';
  const orig = [...m.ps.map(({ p, mk }) => `<li><div class="tx">${esc([p.codi, p.descripcio].filter(Boolean).join(' · ').slice(0, 170))}</div><button class="btn sm" type="button" data-act="edit" data-mk="${mk}" data-id="${esc(p.id)}">Obre</button></li>`),
    ...m.pr.map((r) => `<li><div class="tx">${esc((abFit(r.fid) || {}).nom || '')}${abPag(r) ? ` · ${abPag(r)}` : ''}<div class="muted small">«${esc(r.x || '')}»</div></div><button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(r.fid)}">Veure</button></li>`)];
  drawer(m.n, `<div class="fgrid"><div class="fld w"><label for="abm-n">Material</label><input id="abm-n" value="${esc(m.n)}" ${dis}></div><div class="fld"><label for="abm-m">Marca i model</label><input id="abm-m" value="${esc(m.marca)}" ${dis}></div><div class="fld"><label for="abm-p">Proveïdor</label><input id="abm-p" list="ab-provs" value="${esc(m.prov)}" ${dis}>${abProvs()}</div></div>
   ${fora ? '' : abHost(oid, m.ref)}
   <div class="ab-bloc"><h4>On surt</h4>${orig.length ? `<ul class="vers">${orig.slice(0, 12).join('')}</ul>${orig.length > 12 ? `<div class="small">I ${orig.length - 12} llocs més.</div>` : ''}` : '<div class="muted">Afegit a mà.</div>'}</div>
   ${CANWRITE && !fora && alt.length ? `<div class="fld w"><label for="abm-a">És el mateix que</label><select id="abm-a" ${at}><option value="">—</option>${alt.map((x) => `<option value="${esc(x.k)}">${esc(x.n)}</option>`).join('')}</select></div>` : ''}`,
  CANWRITE ? `<button class="btn${fora ? '' : ' danger'}" data-act="abFora" data-v="${fora ? '' : 1}" ${at}>${fora ? 'Torna\'l a la llista' : 'Treu de la llista'}</button><span class="sp"></span><button class="btn pri" data-act="abMatDesa" ${at}>Desa</button>` : '<span class="sp"></span><button class="btn" data-act="close">Tanca</button>');
}

/* ---------- Lectura del projecte ---------- */
/* Per defecte, memòria, plec tècnic, amidaments, pressupost i BC3; ni clàusules administratives, ni plànols, ni seguretat */
const abProposa = (n) => { const t = abNet(n); return !/pcap|clausules|clausulas|administrati|planol|plano|\bess\b|seguretat|contracte|contrato/.test(t); };
function abLlegeix(oid) {
  const l = abProjDocs(oid), fets = abRec(oid, 'p').docs || {};
  drawer('Llegeix el projecte', `<div class="ab-tries">${l.map((f) => { const d = fets[f.id]; return `<label class="ab-tria"><input type="checkbox" data-abl="${esc(f.id)}" ${!d && abProposa(f.nom) ? 'checked' : ''}><span>${esc(f.nom)}<small>${esc(f.carpeta)}${d ? ` · llegit el ${fmtD(d.data)}, ${(d.mats || []).length} materials` : ''}</small></span></label>`; }).join('') || '<div class="ab-tria muted">No hi ha cap PDF ni BC3 a «Projecte i plànols» ni a «Contracte i pressupost».</div>'}</div>
   ${ASSETS ? `<div><label class="btn sm" for="abl-f">Adjunta un document del projecte</label><input type="file" id="abl-f" data-o="${esc(oid)}" accept=".pdf,.bc3" multiple hidden></div>` : ''}<div id="abl-st" class="small" aria-live="polite"></div>`,
  `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="ablFes" data-o="${esc(oid)}" ${l.length ? '' : 'disabled'}>Llegeix els triats</button>`);
}
async function abLlegeixDoc(f, avisa) {
  const v = curVer(f), b = await window.ObradorBaixa(v.asset);
  if (/\.bc3$/i.test(v.nom || f.nom)) {
    const m = new Map(); ObradorBC3.llegeix(await b.arrayBuffer()).partides.forEach((p) => ObradorMaterials.dePartida(p).forEach((x) => { if (!m.has(x.k)) m.set(x.k, { ...x, pgs: [] }); })); return { mats: [...m.values()] };
  }
  const doc = await ObradorLectura.obrePdf(b), ls = [], n = doc.numPages; let buides = 0;
  try {
    for (let i = 1; i <= n; i++) {
      if (i % 5 === 1) avisa(`${f.nom}: pàgina ${i} de ${n}…`);
      const pg = await doc.getPage(i), its = (await pg.getTextContent()).items; let tx = ''; its.forEach((t) => { tx += (t.str || '') + (t.hasEOL ? '\n' : ''); });
      if (tx.trim().length < 40) buides++; ls.push({ pg: i, text: tx }); pg.cleanup();
    }
  } finally { doc.destroy(); }
  return { mats: ObradorMaterials.deLinies(ls), escanejat: buides > n / 2 };
}
async function abLlegeixFes(oid, ids, avisa) {
  const mal = [], esc_ = []; let n = 0;
  for (const id of ids) {
    const f = abFit(id); if (!f) continue; avisa(`${f.nom}…`);
    try {
      const r = await abLlegeixDoc(f, avisa); if (r.escanejat) esc_.push(f.nom);
      await abDesa(oid, 'p', (x) => { x.docs[id] = { data: today(), mats: r.mats.slice(0, 250).map(({ k, n: nm, g, docs, car, marca, x: tx, pgs }) => ({ k, n: nm, g, docs, car: car.slice(0, 6), marca, x: String(tx || '').slice(0, 170), pgs: (pgs || []).slice(0, 12) })) }; }); n++;
    } catch (e) { mal.push(f.nom); }
  }
  return { n, mal, esc: esc_ };
}
function abRevisa(oid) {
  const l = abMats(oid).per; if (!l.length) { closeDrawer(); toast('No queda cap material per revisar.'); return; }
  drawer('Materials que surten al projecte', `<label class="ab-tria" style="border:0;padding:0"><input type="checkbox" id="abr-tots"><span>Tria'ls tots</span></label><div class="ab-tries">${l.map((m) => `<label class="ab-tria"><input type="checkbox" data-abr="${esc(m.k)}"><span>${esc(m.n)}${m.marca ? ` · ${esc(m.marca)}` : ''}<small>${m.pr.map((r) => esc((abFit(r.fid) || {}).nom || '') + (abPag(r) ? ', ' + abPag(r) : '')).join(' · ')}</small><small>«${esc((m.pr[0] || {}).x || '')}»</small></span></label>`).join('')}</div>`,
  `<button class="btn" data-act="abrFes" data-v="fora" data-o="${esc(oid)}">Descarta els triats</button><span class="sp"></span><button class="btn pri" data-act="abrFes" data-v="ok" data-o="${esc(oid)}">Afegeix els triats</button>`);
}
function abGeneral(o) {
  const g = abRec(o.id, 'g');
  return `${CANWRITE ? '<div class="tools"><span style="flex:1"></span><button class="btn sm" data-act="abExtra">+ Afegeix un document</button></div>' : ''}<div class="tw"><table><thead><tr><th>Document</th><th>Fitxers</th><th>Estat</th></tr></thead><tbody>
  ${abGenTipus(o.id).map(([k, l]) => { const e = abEstat(g.docs[k], true); return `<tr data-act="abGen" data-k="${esc(k)}" data-o="${esc(o.id)}" tabindex="0"><td class="t-main">${esc(l)}</td><td>${abFits(g.docs[k]).map((f) => esc(f.nom)).join('<br>') || '<span class="muted">—</span>'}</td><td>${e === 'No cal' ? '<span class="muted">No cal</span>' : pill(e)}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const abTall = (t, n = 110) => { const s = String(t || '').trim(); return s ? esc(s.slice(0, n)) + (s.length > n ? '…' : '') : '<span class="muted">—</span>'; };
function abDiariHtml(o) {
  const di = abDiari(o.id), fora = abFora(o.id); if (!di.length) return '<div class="empty"><b>El diari encara és buit</b>Les entrades del diari d\'obra apareixeran aquí soles.</div>';
  return `<div class="tw"><table><thead><tr><th>Inclou</th><th>Data</th><th>Feina feta</th><th>Material i albarans</th><th>Visites i ordres</th><th>Incidències</th><th class="num">Fotos</th></tr></thead><tbody>
  ${di.map((x) => `<tr data-act="edit" data-mk="diari" data-id="${esc(x.id)}"${fora.has(x.id) ? ' style="opacity:.55"' : ''}><td><input type="checkbox" data-act="abIncl" data-id="${esc(x.id)}" data-o="${esc(o.id)}" aria-label="Inclou el dia ${fmtD(x.data)}" ${fora.has(x.id) ? '' : 'checked'} ${CANWRITE ? '' : 'disabled'}></td><td>${fmtD(x.data)}</td><td class="t-main">${abTall(x.feina)}</td><td>${abTall(x.materials, 70)}</td><td>${abTall(x.visites, 70)}</td><td>${abTall(x.incidencies, 70)}</td><td class="num">${(x.fotos || []).filter(abFit).length || '—'}</td></tr>`).join('')}</tbody></table></div>`;
}
function abActesHtml(o) {
  const ac = abActes(o.id), sa = abSenseActa(o.id);
  return `${CANWRITE ? `<div class="tools"><span style="flex:1"></span><button class="btn pri sm" data-act="abActa" data-o="${esc(o.id)}">+ Nova acta</button></div>` : ''}
  ${sa.length ? `<section class="panel" style="margin-bottom:16px"><h2>Visites del diari sense acta<span class="sp"></span><span class="code">${sa.length}</span></h2><ul class="alist">${sa.map((x) => `<li class="t-warn" style="cursor:default"><span class="dot"></span><div class="tx">${fmtD(x.data)}<small>${abTall(x.visites, 180)}</small></div>${CANWRITE ? `<button class="btn sm" data-act="abActa" data-o="${esc(o.id)}" data-id="${esc(x.id)}">Fes-ne l'acta</button>` : ''}</li>`).join('')}</ul></section>` : ''}
  ${ac.length ? `<div class="tw"><table><thead><tr><th>Acta</th><th>Data</th><th>Temes tractats</th><th>Ordres i acords</th><th>Fitxers</th></tr></thead><tbody>${ac.map((a) => `<tr data-act="edit" data-mk="actes" data-id="${esc(a.id)}"><td class="code">${esc(a.num || '')}</td><td>${fmtD(a.data)}</td><td class="t-main">${abTall(a.temes)}</td><td>${abTall(a.acords)}</td><td>${(a.fitxers || []).map(abFit).filter(Boolean).map((f) => esc(f.nom)).join('<br>') || '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>Encara no hi ha cap acta</b></div>'}`;
}

/* ---------- Documents d'un material (o de la documentació general) ---------- */
function abBloc(oid, ref, nomes) {
  const g = ref === 'g', it = g ? null : abMat(oid, ref.slice(2)); if (!g && !it) return '';
  const r = abRec(oid, ref), def = g ? null : abDef(it), tp = (g ? abGenTipus(oid) : AB_TIPUS).filter(([k]) => !nomes || k === nomes), obs = S.fitxers.filter((f) => f.owner === oid && !f.paperera && f.carpeta !== CARP_OBRA[5]).sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca'));
  return tp.map(([k, l]) => {
    const d = r.docs[k] || {}, e = abEstat(d, g || def.includes(k)), id = `ab-f-${k}`, fs = abFits(d), lliures = obs.filter((f) => !(d.fs || []).includes(f.id)), at = `data-o="${esc(oid)}" data-ref="${esc(ref)}" data-k="${esc(k)}"`;
    return `<div class="ab-doc"><header><b>${esc(l)}</b>${pill(e)}</header>
    ${d.dem && !fs.length && e !== 'No cal' ? `<div class="small">Demanat ${d.dem.a ? 'a ' + esc(d.dem.a) + ' ' : ''}el ${fmtD(d.dem.data)}${d.dem.limit ? ' · per al ' + fmtD(d.dem.limit) : ''}</div>` : ''}
    ${fs.length ? `<ul class="vers">${fs.map((f) => `<li>${ficon(f.nom)}<div class="tx">${esc(f.nom)}</div><button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(f.id)}">Veure</button>${CANWRITE ? `<button class="btn sm" type="button" data-act="abTreu" data-id="${esc(f.id)}" ${at} aria-label="Treu ${esc(f.nom)}">×</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${CANWRITE ? `<div class="peu">${ASSETS ? `<label class="btn sm" for="${id}">Adjunta</label><input type="file" id="${id}" data-abup="1" ${at} multiple hidden>` : ''}${lliures.length ? `<select data-abtria="1" ${at} aria-label="Tria un document de l'obra"><option value="">Tria de Documents…</option>${lliures.map((f) => `<option value="${esc(f.id)}">${esc(f.nom)}</option>`).join('')}</select>` : ''}
      ${fs.length ? '' : `<button class="btn sm" type="button" data-act="abCal" data-v="${e === 'No cal' ? 1 : ''}" ${at}>${e === 'No cal' ? 'Sí que cal' : 'No cal'}</button>`}</div>` : ''}</div>`;
  }).join('');
}
const abPinta = () => { const h = $('#ab-host'); if (h) h.innerHTML = abBloc(h.dataset.o, h.dataset.ref, h.dataset.k); };
const abHost = (oid, ref, k) => `<div id="ab-host" class="ab-bloc" data-o="${esc(oid)}" data-ref="${esc(ref)}" data-k="${esc(k || '')}">${abBloc(oid, ref, k)}</div>`;
async function abPuja(files, oid, carpeta, etiqueta) {
  const ids = [];
  for (const file of files) {
    const type = OKT[fext(file.name)] || (fext(file.name) === 'bc3' ? 'application/octet-stream' : '');
    if (!type) { toast(`«${file.name}»: format no admès.`); continue; }
    if (file.size > 20 * 1048576) { toast(`«${file.name}» supera el límit de 20 MB.`); continue; }
    toast(`Pujant ${file.name}…`);
    try {
      const r = await ASSETS.upload(file, { type }), id = newId('f');
      await save('fitxers', id, { nom: file.name, owner: oid, carpeta, etiquetes: etiqueta, versions: [{ asset: r.id, nom: file.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] });
      ids.push(id);
    } catch (e) { toast(`No s'ha pogut pujar «${file.name}».`); }
  }
  return ids;
}
const abPosa = (oid, ref, k, ids) => abDesaRef(oid, ref, (r) => { const d = r.docs[k] || {}; r.docs[k] = { ...d, fs: [...new Set([...(d.fs || []), ...ids])] }; });

/* Els materials de la partida, a la seva fitxa lateral; i els fitxers de l'acta */
const ABA = { fs: [], puja: 0 };
const _openAb = openForm;
openForm = function (mk, id, def) {
  if (mk === 'actes' && !id) { const l = S.actes.filter((a) => a.obraId === (def || {}).obraId); def = { data: today(), autor: meuNom(), num: String(l.reduce((n, a) => Math.max(n, parseInt(a.num, 10) || 0), 0) + 1), ...(def || {}) }; }
  _openAb(mk, id, def);
  const b = $('#drawerHost .body'); if (!b) return;
  if (['partides', 'modificats'].includes(mk) && id && abPot()) {
    const p = S[mk].find((x) => x.id === id), ds = p ? abDocs(p.obraId).filter((x) => x.m && x.m.ps.some((y) => y.p.id === id)) : [], ms = [...new Set(ds.map((x) => x.m))];
    if (ms.length) b.insertAdjacentHTML('beforeend', `<div class="ab-bloc" id="ab-pm"><h4>Materials</h4>${ms.map((m) => `<div class="ab-doc"><header><b>${esc(m.n)}</b></header><div class="peu">${ds.filter((x) => x.m === m && x.e !== 'No cal').map((x) => `<span class="small">${esc(x.l)}</span>${pill(x.e)}`).join('')}</div></div>`).join('')}</div>`);
  } else if (mk === 'actes') {
    const r = id && S.actes.find((x) => x.id === id); ABA.fs = r ? (r.fitxers || []).slice() : [];
    b.insertAdjacentHTML('beforeend', `<div><div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><b style="flex:1">Acta signada i annexos</b>${CANWRITE && ASSETS ? '<label class="btn sm" for="ab-af">Adjunta</label><input type="file" id="ab-af" multiple hidden>' : ''}</div><ul class="vers" id="ab-afs"></ul></div>`); abaPinta();
  }
};
function abaPinta() { const u = $('#ab-afs'); if (u) u.innerHTML = ABA.fs.map(abFit).filter(Boolean).map((f) => `<li>${ficon(f.nom)}<div class="tx">${esc(f.nom)}</div><button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(f.id)}">Veure</button>${CANWRITE ? `<button class="btn sm" type="button" data-act="abaTreu" data-id="${esc(f.id)}" aria-label="Treu ${esc(f.nom)}">×</button>` : ''}</li>`).join('') || '<li class="muted">Sense fitxers.</li>'; }
const _readAb = readForm;
readForm = function () { const r = _readAb(); if (r.mk === 'actes') r.o.fitxers = ABA.fs.slice(); return r; };
const _saveAb = saveForm;
saveForm = async function () { const fm = $('#frm'); if (fm && fm.dataset.mk === 'actes' && ABA.puja) { toast('Espera que acabin de pujar els fitxers.'); return; } return _saveAb(); };

/* ---------- Demana el que falta ---------- */
const AD = { oid: '', qui: '', text: false };
const abGrups = (oid) => {
  const m = new Map();
  abDocs(oid).filter((x) => ['Falta', 'Fora de termini', 'Demanada'].includes(x.e)).forEach((x) => { const n = x.m ? x.m.prov || '~' : '~g'; if (!m.has(n)) m.set(n, []); m.get(n).push(x); });
  return [...m].sort(([a], [b]) => (a[0] === '~') - (b[0] === '~') || a.localeCompare(b, 'ca'));
};
const abGrupNom = (n) => (n === '~' ? 'Materials sense proveïdor' : n === '~g' ? 'Documentació general' : n);
function abDemana(oid, qui) {
  const gs = abGrups(oid); if (!gs.length) { toast('No falta cap document.'); return; }
  const g = gs.find(([n]) => n === qui) || gs[0]; AD.oid = oid; AD.qui = g[0]; AD.ds = g[1];
  const t = g[0][0] === '~' ? null : terDe(g[0]), lim = $('#abd-lim');
  const limit = (lim && lim.value) || addDays(10);
  drawer('Demana el que falta', `<div class="fgrid"><div class="fld w"><label for="abd-qui">A qui</label><select id="abd-qui">${gs.map(([n, l]) => `<option value="${esc(n)}" ${n === g[0] ? 'selected' : ''}>${esc(abGrupNom(n))} (${l.length})</option>`).join('')}</select></div>
   <div class="fld"><label for="abd-mail">Correu</label><input id="abd-mail" type="email" value="${esc((t && t.email) || '')}"></div><div class="fld"><label for="abd-lim">Per a quan</label><input id="abd-lim" type="date" value="${esc(limit)}"></div></div>
   <div class="ab-tries alt">${g[1].map((x, i) => `<label class="ab-tria"><input type="checkbox" data-abd="${i}" ${x.e === 'Demanada' ? '' : 'checked'}><span>${esc(x.l)}${x.m ? `<small>${esc([x.m.n, x.m.marca].filter(Boolean).join(' · '))}</small>` : ''}${x.d && x.d.dem ? `<small style="${x.e === 'Demanada' ? '' : 'color:var(--bad)'}">Demanat el ${fmtD(x.d.dem.data)}${x.d.dem.limit ? ', per al ' + fmtD(x.d.dem.limit) : ''}</small>` : ''}</span></label>`).join('')}</div>
   <div class="fld w"><label for="abd-text">Missatge</label><textarea id="abd-text" class="ab-text"></textarea></div>`,
  '<button class="btn" data-act="abdCopia">Copia el missatge</button><button class="btn" data-act="abdMail">Obre el correu</button><span class="sp"></span><button class="btn pri" data-act="abdMarca">Marca com a demanat</button>');
  abdText();
}
const abdTriats = () => [...document.querySelectorAll('[data-abd]')].filter((x) => x.checked).map((x) => AD.ds[+x.dataset.abd]);
function abdText() {
  const el = $('#abd-text'); if (!el) return; const o = obra(AD.oid), l = abdTriats(), per = new Map(); l.forEach((x) => { const k = x.m ? x.ref : x.k; if (!per.has(k)) per.set(k, []); per.get(k).push(x); });
  const minus = (s) => (s.startsWith('Marcatge') ? 'marcatge CE' : s[0].toLowerCase() + s.slice(1));
  el.value = `Bon dia,\n\nEstem preparant l'ASBUILT de l'obra ${o.nom || ''} (${o.codi || ''}) i ens falta aquesta documentació:\n\n${[...per.values()].map((xs) => '- ' + (xs[0].m ? `${[xs[0].m.n, xs[0].m.marca].filter(Boolean).join(', ')}${xs[0].m.car.length ? ` (${xs[0].m.car.slice(0, 4).join(', ')})` : ''}: ${xs.map((x) => minus(x.l)).join(', ')}` : xs[0].l)).join('\n')}\n\nEns la podeu fer arribar abans del ${fmtD($('#abd-lim').value)}?\n\nGràcies,\n${meuNom()}${cfgEmp().nom ? '\n' + cfgEmp().nom : ''}`;
}

/* ---------- Genera l'ASBUILT (ZIP) ---------- */
const AB_PARTS = [['g', 'Documentació general'], ['p', 'Fitxes tècniques, marcatges i garanties'], ['d', "Diari d'obra"], ['f', 'Fotos del diari'], ['a', 'Actes de visita']];
function abGenera(oid) {
  const ds = abDocs(oid), c = abCompta(ds), fora = abFora(oid), di = abDiari(oid).filter((x) => !fora.has(x.id)), n = { g: ds.filter((x) => !x.m).reduce((s, x) => s + abFits(x.d).length, 0), p: ds.filter((x) => x.m).reduce((s, x) => s + abFits(x.d).length, 0), d: di.length, f: sum(di, (x) => (x.fotos || []).filter(abFit).length), a: abActes(oid).length };
  const u = { g: 'fitxers', p: 'fitxers', d: 'dies', f: 'fotos', a: 'actes' };
  drawer("Genera l'ASBUILT", `${c.tot - c.reb ? `<div class="banner" style="margin:0"><p><b>Encara falten ${c.tot - c.reb} documents.</b></p></div>` : ''}
   <div class="ab-tries">${AB_PARTS.map(([k, l]) => `<label class="ab-tria"><input type="checkbox" data-abg="${k}" ${n[k] ? 'checked' : 'disabled'}><span>${l}<small>${n[k]} ${u[k]}</small></span></label>`).join('')}<label class="ab-tria"><input type="checkbox" data-abg="pend"><span>Posa a l'índex els documents pendents</span></label></div><div id="abg-st" class="small" aria-live="polite"></div>`,
  `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="abgFes" data-id="${esc(oid)}">Descarrega el ZIP</button>`);
}
async function abPdf(titol, o) {
  const J = await jsPdf(), logo = await capçalera(cfgEmp().logo), doc = new J({ unit: 'mm', format: 'a4', compress: true });
  if (!doc.autoTable) { const at = window.jspdf.autoTable || (window.jspdfAutoTable && window.jspdfAutoTable.default) || window.autoTable; doc.autoTable = (q) => at(doc, q); }
  let y = 18; if (logo) { const h = Math.min(18, 34 * logo.height / logo.width); doc.addImage(logo, 'PNG', 14, 12, h * logo.width / logo.height, h); y = 38; }
  doc.setFont('helvetica', 'bold').setFontSize(16).text(pdfT(titol), 14, y);
  doc.setFont('helvetica', 'normal').setFontSize(10); const l = doc.splitTextToSize(pdfT([o.codi, o.nom].filter(Boolean).join(' · ') + '\n' + [o.client, o.ubicacio].filter(Boolean).join(' · ')), 180); doc.text(l, 14, y + 7);
  return { doc, y: y + 9 + l.length * 5 };
}
const abTaula = (P, head, body) => { P.doc.autoTable({ startY: P.y, head: [head.map(pdfT)], body: body.map((r) => r.map((c) => (typeof c === 'string' ? pdfT(c) : c))), margin: { left: 14, right: 14 }, styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, overflow: 'linebreak' }, headStyles: { fillColor: [22, 32, 42] }, theme: 'grid' }); P.y = P.doc.lastAutoTable.finalY + 9; };
const abTit = (P, t) => { if (P.y > 262) { P.doc.addPage(); P.y = 18; } P.doc.setFont('helvetica', 'bold').setFontSize(12).text(pdfT(t), 14, P.y); P.y += 3; };
const abNom = (s, n = 60) => String(s || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[. ]+$/, '');
async function abZip(oid, vol, prog) {
  const JS = await carregaZip(), z = new JS(), o = obra(oid), ds = abDocs(oid), fora = abFora(oid), di = abDiari(oid).filter((x) => !fora.has(x.id)).reverse(), ac = abActes(oid).reverse(), cua = [], vists = new Set();
  const afegeix = (dir, f, pre) => { const v = curVer(f); if (!v || !v.asset) return; const n0 = abNom((pre || '') + (v.nom || f.nom), 120), m = n0.match(/^(.*?)(\.\w+)?$/); let n = `${dir}/${n0}`, i = 2; while (vists.has(n.toLowerCase())) n = `${dir}/${m[1]} (${i++})${m[2] || ''}`; vists.add(n.toLowerCase()); cua.push([n, v.asset]); };
  const G = '01 Documentació general', PP = '02 Fitxes tècniques i certificats', D = "03 Diari d'obra", A = '04 Actes de visita';
  const P = await abPdf('ASBUILT', o), llista = (x) => abFits(x.d).map((f) => f.nom).join('\n') || (x.e === 'No cal' ? '' : 'Pendent'), hi = (x) => x.e === 'Rebuda' || (vol.pend && x.e !== 'No cal');
  if (vol.g) { const l = ds.filter((x) => !x.m && hi(x)); if (l.length) { abTit(P, G); abTaula(P, ['Document', 'Fitxers'], l.map((x) => [x.l, llista(x)])); } l.forEach((x) => abFits(x.d).forEach((f) => afegeix(G, f, x.l + ' - '))); }
  if (vol.p) {
    const l = ds.filter((x) => x.m && hi(x)); if (l.length) { abTit(P, PP); abTaula(P, ['Material', 'Partides', 'Document', 'Fitxers'], l.map((x) => [[x.m.n, x.m.marca].filter(Boolean).join('\n'), x.m.ps.map((y) => y.p.codi).filter(Boolean).join(', '), x.l, llista(x)])); }
    l.forEach((x) => abFits(x.d).forEach((f) => afegeix(`${PP}/${abNom(x.m.g)}/${abNom([x.m.n, x.m.marca].filter(Boolean).join(' '), 80)}`, f, x.l + ' - ')));
  }
  if (vol.d && di.length) {
    abTit(P, D); abTaula(P, ['Dies', 'Del', 'Al'], [[String(di.length), fmtD(di[0].data), fmtD(di[di.length - 1].data)]]);
    const Q = await abPdf("Diari d'obra", o);
    abTaula(Q, ['Data', 'Resum del dia'], di.map((x) => [fmtD(x.data), [[x.temps, x.jornada, x.personal != null ? `${x.personal} persones` : '', x.hores ? fmtN(x.hores) + ' h' : ''].filter(Boolean).join(' · '), ...[['Subcontractes', x.subcontractes], ['Feina feta', x.feina], ['Material i albarans', x.materials], ['Visites i ordres', x.visites], ['Incidències', x.incidencies]].filter(([, v]) => String(v || '').trim()).map(([l, v]) => `${l}: ${v}`), (x.fotos || []).filter(abFit).length ? `Fotos: ${(x.fotos || []).filter(abFit).length}` : ''].filter(Boolean).join('\n')]));
    z.file(`${D}/Diari d'obra.pdf`, Q.doc.output('arraybuffer'));
  }
  if (vol.f) di.forEach((x) => (x.fotos || []).map(abFit).filter(Boolean).forEach((f) => afegeix(`${D}/Fotos/${x.data}`, f)));
  if (vol.a && ac.length) {
    abTit(P, A); abTaula(P, ['Acta', 'Data', 'Fitxers'], ac.map((a) => [String(a.num || ''), fmtD(a.data), [`Acta ${abNom(a.num, 20)} ${a.data || ''}.pdf`, ...(a.fitxers || []).map(abFit).filter(Boolean).map((f) => f.nom)].join('\n')]));
    for (const a of ac) {
      const Q = await abPdf(`Acta de visita núm. ${a.num || ''}`, o), n = `Acta ${abNom(a.num, 20)} ${a.data || ''}`;
      abTaula(Q, ['', ''], [['Data', fmtD(a.data)], ['Assistents', a.assistents || ''], ['Temes tractats', a.temes || ''], ['Ordres i acords', a.acords || ''], ['Redactada per', a.autor || '']]);
      z.file(`${A}/${n}.pdf`, Q.doc.output('arraybuffer')); (a.fitxers || []).map(abFit).filter(Boolean).forEach((f) => afegeix(A, f, n + ' - '));
    }
  }
  let i = 0; const mal = [];
  for (const [n, as] of cua) { prog(`Recollint fitxers: ${++i} de ${cua.length}…`); try { z.file(n, await window.ObradorBaixa(as)); } catch (e) { mal.push(n); } }
  if (mal.length) { abTit(P, "Fitxers que no s'han pogut recollir"); abTaula(P, ['Fitxer'], mal.map((n) => [n])); }
  z.file('00 Índex.pdf', P.doc.output('arraybuffer')); prog('Comprimint…');
  return { nom: `ASBUILT ${abNom([o.codi, o.nom].filter(Boolean).join(' '), 80)}.zip`, blob: await z.generateAsync({ type: 'blob' }), n: cua.length - mal.length, mal: mal.length };
}

/* ---------- Esdeveniments ---------- */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act, d = a.dataset;
  if (t === 'abObre') { AB.tab = 'materials'; AB.q = AB.estat = ''; location.hash = 'asbuilt-' + d.id; }
  else if (t === 'abTab') { AB.tab = d.v; paint(); }
  else if (t === 'abMat') abMatObre(d.o, d.k);
  else if (t === 'abMatDesa') {
    const m = abMat(d.o, d.k), n = $('#abm-n').value.trim(), ma = $('#abm-m').value.trim(), pr = $('#abm-p').value.trim(), al = ($('#abm-a') || {}).value; if (!n) { toast('Escriu el nom del material.'); return; }
    a.disabled = true;
    try {
      if (al) {
        const ds = m.r.docs || {}; await abDesaRef(d.o, 'm-' + al, (r) => { Object.entries(ds).forEach(([k, x]) => { if ((x.fs || []).length) r.docs[k] = { ...(r.docs[k] || {}), fs: [...new Set([...((r.docs[k] || {}).fs || []), ...x.fs])] }; }); if (r.ok == null && m.r.ok) r.ok = true; });
        await abDesaRef(d.o, m.ref, (r) => { r.a = al; r.docs = {}; });
      } else await abDesaRef(d.o, m.ref, (r) => { if (n !== m.n) r.nom = n; if (ma !== m.marca) r.marca = ma; if (pr !== m.prov) r.prov = pr; });
      closeDrawer(); toast(al ? 'Materials ajuntats.' : 'Material desat.');
    } catch (x) { a.disabled = false; }
  }
  else if (t === 'abFora') { try { await abDesaRef(d.o, 'm-' + d.k, (r) => { r.fora = !!d.v; if (!d.v && r.ok == null) r.ok = true; }); closeDrawer(); toast(d.v ? 'Tret de la llista. El trobaràs al filtre «Trets».' : 'Material recuperat.'); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abNou') drawer('Afegeix un material', `<div class="fgrid"><div class="fld w"><label for="abn-n">Material</label><input id="abn-n"></div><div class="fld w"><label for="abn-g">Grup</label><select id="abn-g">${Object.values(ObradorMaterials.G).map((g) => `<option>${esc(g)}</option>`).join('')}</select></div><div class="fld"><label for="abn-m">Marca i model</label><input id="abn-m"></div><div class="fld"><label for="abn-p">Proveïdor</label><input id="abn-p" list="ab-provs">${abProvs()}</div></div>`, `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="abNouOk" data-o="${esc(d.o)}">Afegeix</button>`);
  else if (t === 'abNouOk') {
    const n = $('#abn-n').value.trim(), k = ObradorMaterials.clau(n); if (!k) { toast('Escriu el nom del material.'); return; }
    if (abMats(d.o).l.some((x) => x.k === k)) { toast('Aquest material ja és a la llista.'); return; }
    const g = $('#abn-g').value, m = $('#abn-m').value.trim(), p = $('#abn-p').value.trim(); a.disabled = true;
    try { await abDesa(d.o, 'm-' + k, (r) => { delete r.a; Object.assign(r, { n, g, dd: r.dd != null ? r.dd : 'fc', ok: true, fora: false }); if (m) r.marca = m; if (p) r.prov = p; }); closeDrawer(); } catch (x) { a.disabled = false; }
  }
  else if (t === 'abLlegeix') abLlegeix(d.o);
  else if (t === 'ablFes') {
    const ids = [...document.querySelectorAll('[data-abl]')].filter((x) => x.checked).map((x) => x.dataset.abl); if (!ids.length) { toast('Tria almenys un document.'); return; }
    a.disabled = true; const st = (m) => { const n = $('#abl-st'); if (n) n.textContent = m; }, r = await abLlegeixFes(d.o, ids, st), n = abMats(d.o).per.length;
    if (r.mal.length || r.esc.length) { st([r.mal.length ? `No s'ha pogut llegir: ${r.mal.join(', ')}.` : '', r.esc.length ? `És un document escanejat i no se'n pot treure el text: ${r.esc.join(', ')}.` : ''].filter(Boolean).join(' ')); a.disabled = false; }
    else if (n) abRevisa(d.o); else { closeDrawer(); toast('Projecte llegit. No hi ha cap material nou.'); }
  }
  else if (t === 'abRevisa') abRevisa(d.o);
  else if (t === 'abrFes') {
    const ks = [...document.querySelectorAll('[data-abr]')].filter((x) => x.checked).map((x) => x.dataset.abr); if (!ks.length) { toast('Tria almenys un material.'); return; }
    a.disabled = true; try { for (const k of ks) await abDesaRef(d.o, 'm-' + k, (r) => { r[d.v] = true; }); abRevisa(d.o); toast(`${ks.length} ${ks.length === 1 ? 'material' : 'materials'} ${d.v === 'ok' ? 'a la llista' : 'descartats'}.`); } catch (x) { a.disabled = false; }
  }
  else if (t === 'abGen') { const x = abGenTipus(d.o).find(([k]) => k === d.k), ex = !AB_GEN.some(([k]) => k === d.k); if (x) drawer(x[1], abHost(d.o, 'g', d.k), `${ex && CANWRITE ? `<button class="btn danger" data-act="abExtraTreu" data-o="${esc(d.o)}" data-k="${esc(d.k)}">Treu de la llista</button>` : ''}<span class="sp"></span><button class="btn" data-act="close">Tanca</button>`); }
  else if (t === 'abExtra') drawer('Afegeix un document', '<div class="fld w"><label for="abx-l">Nom del document</label><input id="abx-l" type="text"></div>', '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="abExtraOk">Afegeix</button>');
  else if (t === 'abExtraOk') { const l = $('#abx-l').value.trim(), oid = route().id; if (!l || !oid) { toast('Escriu el nom del document.'); return; } a.disabled = true; try { await abDesa(oid, 'g', (r) => { r.extra = [...(r.extra || []), { k: newId('x'), l }]; }); closeDrawer(); } catch (x) { a.disabled = false; } }
  else if (t === 'abExtraTreu') { try { await abDesa(d.o, 'g', (r) => { r.extra = (r.extra || []).filter((x) => x.k !== d.k); delete r.docs[d.k]; }); closeDrawer(); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abTreu') { try { await abDesaRef(d.o, d.ref, (r) => { r.docs[d.k].fs = r.docs[d.k].fs.filter((x) => x !== d.id); }); abPinta(); toast("Tret de l'ASBUILT. El fitxer continua a Documents."); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abCal') { try { await abDesaRef(d.o, d.ref, (r) => { r.docs[d.k] = { ...(r.docs[d.k] || {}), cal: !!d.v }; }); abPinta(); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abIncl') { try { await abDesa(d.o, 'd', (r) => { const s = new Set(r.fora || []); if (a.checked) s.delete(d.id); else s.add(d.id); r.fora = [...s]; }); } catch (x) { paint(); } }
  else if (t === 'abActa') { const x = d.id && S.diari.find((y) => y.id === d.id); openForm('actes', null, { obraId: d.o, ...(x ? { data: x.data, temes: x.visites } : {}) }); }
  else if (t === 'abaTreu') { ABA.fs = ABA.fs.filter((x) => x !== d.id); abaPinta(); }
  else if (t === 'abDemana') abDemana(d.id);
  else if (t === 'abdCopia') { try { await navigator.clipboard.writeText($('#abd-text').value); toast('Missatge copiat.'); } catch (x) { $('#abd-text').select(); toast('Copia el text seleccionat.'); } }
  else if (t === 'abdMail') { const o = obra(AD.oid); location.href = `mailto:${encodeURIComponent($('#abd-mail').value.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(`Documentació per a l'ASBUILT · ${o.codi || ''} ${o.nom || ''}`)}&body=${encodeURIComponent($('#abd-text').value.replace(/\n/g, '\r\n'))}`; }
  else if (t === 'abdMarca') {
    const l = abdTriats(), dem = { a: AD.qui[0] === '~' ? '' : AD.qui, data: today(), limit: $('#abd-lim').value, per: meuNom() }; if (!l.length) { toast('Tria almenys un document.'); return; }
    a.disabled = true; const per = new Map(); l.forEach((x) => per.set(x.ref, [...(per.get(x.ref) || []), x.k]));
    try { for (const [ref, ks] of per) await abDesaRef(AD.oid, ref, (r) => ks.forEach((k) => { r.docs[k] = { ...(r.docs[k] || {}), dem }; })); } catch (x) { a.disabled = false; return; }
    logA(`ASBUILT ${obraTxt(AD.oid)}: ${l.length} documents demanats${dem.a ? ' a ' + dem.a : ''}`); closeDrawer(); toast(`${l.length} ${l.length === 1 ? 'document marcat' : 'documents marcats'} com a demanats.`);
  }
  else if (t === 'abGenera') abGenera(d.id);
  else if (t === 'abgFes') {
    const vol = {}; document.querySelectorAll('[data-abg]').forEach((x) => { vol[x.dataset.abg] = x.checked; }); a.disabled = true; const st = (m) => { const n = $('#abg-st'); if (n) n.textContent = m; };
    try { st('Preparant…'); const r = await abZip(d.id, vol, st); descarrega(r.nom, r.blob); st(`Descarregat: ${r.n} fitxers${r.mal ? `. ${r.mal} no s'han pogut recollir: són al final de l'índex.` : ' i l\'índex.'}`); logA(`ASBUILT generat: ${obraTxt(d.id)}`); } catch (x) { st("No s'ha pogut generar. Comprova la connexió i torna-ho a provar."); }
    a.disabled = false;
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-act="abMat"],tr[data-act="abGen"]') && !e.defaultPrevented) e.target.click(); });
document.addEventListener('input', (e) => { if (e.target.id === 'ab-q') { AB.q = e.target.value; paint(); } });
document.addEventListener('change', async (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === 'ab-e') { AB.estat = t.value; paint(); }
  else if (t.id === 'abd-qui') abDemana(AD.oid, t.value);
  else if (t.id === 'abd-lim' || d.abd != null) abdText();
  else if (d.abtria) { if (t.value) try { await abPosa(d.o, d.ref, d.k, [t.value]); abPinta(); } catch (x) { /* save ja avisa */ } }
  else if (d.abup) {
    const fs = [...t.files]; t.value = ''; const m = d.ref !== 'g' && abMat(d.o, d.ref.slice(2)), l = ((d.ref === 'g' ? abGenTipus(d.o) : AB_TIPUS).find(([k]) => k === d.k) || [])[1];
    const ids = await abPuja(fs, d.o, d.ref === 'g' ? AB_CARP.g : AB_CARP.p, [l, m && m.n].filter(Boolean).join(' · ')); if (!ids.length) return;
    try { await abPosa(d.o, d.ref, d.k, ids); abPinta(); toast(ids.length === 1 ? 'Document adjuntat.' : `${ids.length} documents adjuntats.`); } catch (x) { /* save ja avisa */ }
  } else if (t.id === 'abr-tots') document.querySelectorAll('[data-abr]').forEach((x) => { x.checked = t.checked; });
  else if (t.id === 'abl-f') { const fs = [...t.files]; t.value = ''; const ids = await abPuja(fs, d.o, CARP_OBRA[0], 'projecte'); if (ids.length && $('#abl-st')) abLlegeix(d.o); }
  else if (t.id === 'ab-af') {
    const fs = [...t.files], oid = $('#frm') && $('#frm').elements.obraId.value; t.value = ''; if (!oid) { toast("Tria primer l'obra."); return; }
    ABA.puja++; try { ABA.fs.push(...await abPuja(fs, oid, AB_CARP.a, 'acta de visita')); } finally { ABA.puja--; } abaPinta();
  }
});
