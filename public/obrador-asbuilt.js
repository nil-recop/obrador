/* ASBUILT: recull de la documentació final de cada obra.
   - Partides: fitxa tècnica, marcatge CE i garantia o certificat de cada partida i contradictòria aprovada. S'adjunten aquí o a la fitxa de la partida.
   - Documentació general: projecte, plànols definitius, llibres, certificats, manuals…
   - Diari d'obra: hi entra tot sol, amb les fotos; es pot treure alguna entrada.
   - Actes de visita: col·lecció nova «actes». Les visites anotades al diari sense acta s'avisen.
   - «Demana el que falta» agrupa els documents per industrial i en prepara el text; «Genera l'ASBUILT» en fa un ZIP amb índex.
   Col·leccions noves, sense canvis a la base de dades: `actes` i `asbuilt` (id «<obra>~<partida>», «<obra>~g» per a la general i «<obra>~d» per al que no s'inclou del diari).
   asbuilt.docs[tipus] = { fs: [ids de fitxers], cal: true|false (si s'ha canviat el que toca per defecte), dem: { a, data, limit, per } } */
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
/* Proposta segons el capítol i la descripció. Sempre es pot canviar a cada partida. */
function abDefecte(p) {
  const d = abNet(p.descripcio), t = abNet(p.capitol) + ' ' + d;
  if (/residu|abocador|deposicio controlada/.test(t)) return ['ga'];
  if (/enderroc|repicat|arrenca|desmunta|retirada|neteja|runa|implantacio|seguretat i salut|lloguer|bastida|mitjans auxiliars|transport|ajudes|partida alcada|imprevist|replanteig|excavaci/.test(d) || /enderroc|seguretat i salut|implantacio|mitjans auxiliars|bastid|moviment de terres/.test(abNet(p.capitol))) return [];
  if (/impermeab|fuster|finestra|instal|ascensor|caldera|bomba de calor|clima|fotovolt|electric|estuc|coberta|porta /.test(t)) return ['ft', 'ce', 'ga'];
  return ['ft', 'ce'];
}
const abRec = (oid, ref) => S.asbuilt.find((x) => x.id === oid + '~' + ref) || { obraId: oid, ref, docs: {} };
const abFit = (id) => S.fitxers.find((f) => f.id === id && !f.paperera);
const abFits = (d) => ((d && d.fs) || []).map(abFit).filter(Boolean);
function abEstat(d, cal) {
  if (abFits(d).length) return 'Rebuda';
  if (!(d && d.cal != null ? d.cal : cal)) return 'No cal';
  return d && d.dem ? (d.dem.limit && d.dem.limit < today() ? 'Fora de termini' : 'Demanada') : 'Falta';
}
const abIts = (oid) => impPartides(oid).filter((x) => x.mk === 'partides' || ['Aprovat', 'Executat'].includes(x.p.estat));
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
  abIts(oid).forEach(({ p, mk }) => { const r = abRec(oid, p.id), def = abDefecte(p); AB_TIPUS.forEach(([k, l]) => out.push({ ref: p.id, k, l, p, mk, d: r.docs[k], e: abEstat(r.docs[k], def.includes(k)) })); });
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

/* ---------- Pantalla ---------- */
const AB = { tab: 'partides', q: '', estat: '' };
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
  const tabs = [['partides', 'Partides', pend((x) => x.p)], ['general', 'Documentació general', pend((x) => !x.p)], ['diari', "Diari d'obra", 0], ['actes', 'Actes de visita', sa]];
  const cos = AB.tab === 'general' ? abGeneral(o) : AB.tab === 'diari' ? abDiariHtml(o) : AB.tab === 'actes' ? abActesHtml(o) : abPartides(o);
  return `<div class="crumb"><a href="#asbuilt">ASBUILT</a> / <a href="#obra-${esc(o.id)}">Obra ${esc(o.codi || '')}</a></div>
  <div class="head"><div><h1>${esc(o.nom || '')}</h1></div>${pill(o.estat)}<span class="sp"></span>
   ${CANWRITE ? `<button class="btn" data-act="abDemana" data-id="${esc(o.id)}">Demana el que falta</button>` : ''}<button class="btn pri" data-act="abGenera" data-id="${esc(o.id)}">Genera l'ASBUILT</button></div>
  <div class="kpis">${kp('Documentació rebuda', c.pct + '%', `${c.reb} de ${c.tot} documents`)}${kp('Falten per demanar', c.falta, 'Documents', c.falta ? 'bad' : 'ok')}${kp('Demanats', c.dem, c.tard ? `${c.tard} fora de termini` : 'Pendents de rebre', c.tard ? 'bad' : '')}${kp('Diari i actes', `${di.length} · ${ac.length}`, `${di.length} dies de diari, ${fotos} fotos, ${ac.length} ${ac.length === 1 ? 'acta' : 'actes'}`)}</div>
  <div class="tabs" role="tablist">${tabs.map(([k, l, n]) => `<button role="tab" aria-selected="${k === AB.tab}" class="${k === AB.tab ? 'on' : ''}" data-act="abTab" data-v="${k}">${l}${n ? ` <span class="code">${n}</span>` : ''}</button>`).join('')}</div>${cos}`;
}
function abPartides(o) {
  const its = abIts(o.id); if (!its.length) return '<div class="empty"><b>Encara no hi ha partides</b>Entra o importa les partides de l\'obra.</div>';
  const q = abNet(AB.q), per = new Map(); abDocs(o.id).filter((x) => x.p).forEach((x) => { if (!per.has(x.ref)) per.set(x.ref, []); per.get(x.ref).push(x); });
  const ok = its.filter(({ p }) => (!q || abNet([p.codi, p.descripcio, p.capitol, abIndustrial(p)].join(' ')).includes(q)) && (!AB.estat || per.get(p.id).some((x) => x.e === AB.estat)));
  let cap = null; const files = ok.map(({ p, mk }) => {
    const c = mk === 'modificats' ? 'Contradictòries' : p.capitol || SENSE_CAP, h = c !== cap ? `<tr class="cap"><td colspan="${3 + AB_TIPUS.length}">${esc(c)}</td></tr>` : ''; cap = c;
    return h + `<tr data-act="abPartida" data-id="${esc(p.id)}" data-o="${esc(o.id)}" tabindex="0"><td class="code">${esc(p.codi || '')}</td><td class="t-main">${esc(p.descripcio || '')}</td><td>${esc(abIndustrial(p)) || '<span class="muted">—</span>'}</td>${per.get(p.id).map((x) => `<td>${x.e === 'No cal' ? '<span class="muted">No cal</span>' : pill(x.e)}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="tools"><input type="search" id="ab-q" placeholder="Cerca partida o industrial…" value="${esc(AB.q)}" aria-label="Cerca"><select id="ab-e" aria-label="Filtra per estat"><option value="">Tots els estats</option>${['Falta', 'Demanada', 'Fora de termini', 'Rebuda', 'No cal'].map((e) => `<option ${e === AB.estat ? 'selected' : ''}>${e}</option>`).join('')}</select></div>
  <div class="tw"><table><thead><tr><th>Codi</th><th>Partida</th><th>Industrial</th>${AB_TIPUS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${files || `<tr><td colspan="6" class="empty">Cap resultat.</td></tr>`}</tbody></table></div>`;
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

/* ---------- Documents d'una partida (o de la documentació general) ---------- */
function abBloc(oid, ref, nomes) {
  const g = ref === 'g', it = g ? null : abIts(oid).find((x) => x.p.id === ref); if (!g && !it) return '';
  const r = abRec(oid, ref), def = g ? null : abDefecte(it.p), tp = (g ? abGenTipus(oid) : AB_TIPUS).filter(([k]) => !nomes || k === nomes), obs = S.fitxers.filter((f) => f.owner === oid && !f.paperera && f.carpeta !== CARP_OBRA[5]).sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca'));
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
    const type = OKT[fext(file.name)];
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
const abPosa = (oid, ref, k, ids) => abDesa(oid, ref, (r) => { const d = r.docs[k] || {}; r.docs[k] = { ...d, fs: [...new Set([...(d.fs || []), ...ids])] }; });

/* La mateixa documentació, a la fitxa lateral de la partida; i els fitxers de l'acta */
const ABA = { fs: [], puja: 0 };
const _openAb = openForm;
openForm = function (mk, id, def) {
  if (mk === 'actes' && !id) { const l = S.actes.filter((a) => a.obraId === (def || {}).obraId); def = { data: today(), autor: meuNom(), num: String(l.reduce((n, a) => Math.max(n, parseInt(a.num, 10) || 0), 0) + 1), ...(def || {}) }; }
  _openAb(mk, id, def);
  const b = $('#drawerHost .body'); if (!b) return;
  if (['partides', 'modificats'].includes(mk) && id && abPot()) {
    const p = S[mk].find((x) => x.id === id), h = p && abBloc(p.obraId, id);
    if (h) b.insertAdjacentHTML('beforeend', `<div class="ab-bloc"><h4>Documentació</h4>${abHost(p.obraId, id)}</div>`);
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
  abDocs(oid).filter((x) => ['Falta', 'Fora de termini', 'Demanada'].includes(x.e)).forEach((x) => { const n = x.p ? abIndustrial(x.p) || '~' : '~g'; if (!m.has(n)) m.set(n, []); m.get(n).push(x); });
  return [...m].sort(([a], [b]) => (a[0] === '~') - (b[0] === '~') || a.localeCompare(b, 'ca'));
};
const abGrupNom = (n) => (n === '~' ? 'Partides sense industrial' : n === '~g' ? 'Documentació general' : n);
function abDemana(oid, qui) {
  const gs = abGrups(oid); if (!gs.length) { toast('No falta cap document.'); return; }
  const g = gs.find(([n]) => n === qui) || gs[0]; AD.oid = oid; AD.qui = g[0]; AD.ds = g[1];
  const t = g[0][0] === '~' ? null : terDe(g[0]), lim = $('#abd-lim');
  const limit = (lim && lim.value) || addDays(10);
  drawer('Demana el que falta', `<div class="fgrid"><div class="fld w"><label for="abd-qui">A qui</label><select id="abd-qui">${gs.map(([n, l]) => `<option value="${esc(n)}" ${n === g[0] ? 'selected' : ''}>${esc(abGrupNom(n))} (${l.length})</option>`).join('')}</select></div>
   <div class="fld"><label for="abd-mail">Correu</label><input id="abd-mail" type="email" value="${esc((t && t.email) || '')}"></div><div class="fld"><label for="abd-lim">Per a quan</label><input id="abd-lim" type="date" value="${esc(limit)}"></div></div>
   <div class="ab-tries alt">${g[1].map((x, i) => `<label class="ab-tria"><input type="checkbox" data-abd="${i}" ${x.e === 'Demanada' ? '' : 'checked'}><span>${esc(x.l)}${x.p ? `<small>${esc(x.p.codi || '')} · ${esc(x.p.descripcio || '')}</small>` : ''}${x.d && x.d.dem ? `<small style="${x.e === 'Demanada' ? '' : 'color:var(--bad)'}">Demanat el ${fmtD(x.d.dem.data)}${x.d.dem.limit ? ', per al ' + fmtD(x.d.dem.limit) : ''}</small>` : ''}</span></label>`).join('')}</div>
   <div class="fld w"><label for="abd-text">Missatge</label><textarea id="abd-text" class="ab-text"></textarea></div>`,
  '<button class="btn" data-act="abdCopia">Copia el missatge</button><button class="btn" data-act="abdMail">Obre el correu</button><span class="sp"></span><button class="btn pri" data-act="abdMarca">Marca com a demanat</button>');
  abdText();
}
const abdTriats = () => [...document.querySelectorAll('[data-abd]')].filter((x) => x.checked).map((x) => AD.ds[+x.dataset.abd]);
function abdText() {
  const el = $('#abd-text'); if (!el) return; const o = obra(AD.oid), l = abdTriats(), per = new Map(); l.forEach((x) => { const k = x.p ? x.ref : x.k; if (!per.has(k)) per.set(k, []); per.get(k).push(x); });
  const minus = (s) => (s.startsWith('Marcatge') ? 'marcatge CE' : s[0].toLowerCase() + s.slice(1));
  el.value = `Bon dia,\n\nEstem preparant l'ASBUILT de l'obra ${o.nom || ''} (${o.codi || ''}) i ens falta aquesta documentació:\n\n${[...per.values()].map((xs) => '- ' + (xs[0].p ? `${xs[0].p.codi ? xs[0].p.codi + ' ' : ''}${xs[0].p.descripcio || ''}: ${xs.map((x) => minus(x.l)).join(', ')}` : xs[0].l)).join('\n')}\n\nEns la podeu fer arribar abans del ${fmtD($('#abd-lim').value)}?\n\nGràcies,\n${meuNom()}${cfgEmp().nom ? '\n' + cfgEmp().nom : ''}`;
}

/* ---------- Genera l'ASBUILT (ZIP) ---------- */
const AB_PARTS = [['g', 'Documentació general'], ['p', 'Fitxes tècniques, marcatges i garanties'], ['d', "Diari d'obra"], ['f', 'Fotos del diari'], ['a', 'Actes de visita']];
function abGenera(oid) {
  const ds = abDocs(oid), c = abCompta(ds), fora = abFora(oid), di = abDiari(oid).filter((x) => !fora.has(x.id)), n = { g: ds.filter((x) => !x.p).reduce((s, x) => s + abFits(x.d).length, 0), p: ds.filter((x) => x.p).reduce((s, x) => s + abFits(x.d).length, 0), d: di.length, f: sum(di, (x) => (x.fotos || []).filter(abFit).length), a: abActes(oid).length };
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
  if (vol.g) { const l = ds.filter((x) => !x.p && hi(x)); if (l.length) { abTit(P, G); abTaula(P, ['Document', 'Fitxers'], l.map((x) => [x.l, llista(x)])); } l.forEach((x) => abFits(x.d).forEach((f) => afegeix(G, f, x.l + ' - '))); }
  if (vol.p) {
    const l = ds.filter((x) => x.p && hi(x)); if (l.length) { abTit(P, PP); abTaula(P, ['Codi', 'Partida', 'Document', 'Fitxers'], l.map((x) => [x.p.codi || '', x.p.descripcio || '', x.l, llista(x)])); }
    l.forEach((x) => abFits(x.d).forEach((f) => afegeix(`${PP}/${abNom(x.mk === 'modificats' ? 'Contradictòries' : x.p.capitol || SENSE_CAP)}/${abNom([x.p.codi, x.p.descripcio].filter(Boolean).join(' '))}`, f, x.l + ' - ')));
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
  if (t === 'abObre') { AB.tab = 'partides'; AB.q = AB.estat = ''; location.hash = 'asbuilt-' + d.id; }
  else if (t === 'abTab') { AB.tab = d.v; paint(); }
  else if (t === 'abPartida') { const it = abIts(d.o).find((x) => x.p.id === d.id); if (it) drawer([it.p.codi, it.p.descripcio].filter(Boolean).join(' · '), abHost(d.o, d.id), `<button class="btn" data-act="edit" data-mk="${it.mk}" data-id="${esc(d.id)}">Obre la partida</button><span class="sp"></span><button class="btn" data-act="close">Tanca</button>`); }
  else if (t === 'abGen') { const x = abGenTipus(d.o).find(([k]) => k === d.k), ex = !AB_GEN.some(([k]) => k === d.k); if (x) drawer(x[1], abHost(d.o, 'g', d.k), `${ex && CANWRITE ? `<button class="btn danger" data-act="abExtraTreu" data-o="${esc(d.o)}" data-k="${esc(d.k)}">Treu de la llista</button>` : ''}<span class="sp"></span><button class="btn" data-act="close">Tanca</button>`); }
  else if (t === 'abExtra') drawer('Afegeix un document', '<div class="fld w"><label for="abx-l">Nom del document</label><input id="abx-l" type="text"></div>', '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="abExtraOk">Afegeix</button>');
  else if (t === 'abExtraOk') { const l = $('#abx-l').value.trim(), oid = route().id; if (!l || !oid) { toast('Escriu el nom del document.'); return; } a.disabled = true; try { await abDesa(oid, 'g', (r) => { r.extra = [...(r.extra || []), { k: newId('x'), l }]; }); closeDrawer(); } catch (x) { a.disabled = false; } }
  else if (t === 'abExtraTreu') { try { await abDesa(d.o, 'g', (r) => { r.extra = (r.extra || []).filter((x) => x.k !== d.k); delete r.docs[d.k]; }); closeDrawer(); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abTreu') { try { await abDesa(d.o, d.ref, (r) => { r.docs[d.k].fs = r.docs[d.k].fs.filter((x) => x !== d.id); }); abPinta(); toast("Tret de l'ASBUILT. El fitxer continua a Documents."); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abCal') { try { await abDesa(d.o, d.ref, (r) => { r.docs[d.k] = { ...(r.docs[d.k] || {}), cal: !!d.v }; }); abPinta(); } catch (x) { /* save ja avisa */ } }
  else if (t === 'abIncl') { try { await abDesa(d.o, 'd', (r) => { const s = new Set(r.fora || []); if (a.checked) s.delete(d.id); else s.add(d.id); r.fora = [...s]; }); } catch (x) { paint(); } }
  else if (t === 'abActa') { const x = d.id && S.diari.find((y) => y.id === d.id); openForm('actes', null, { obraId: d.o, ...(x ? { data: x.data, temes: x.visites } : {}) }); }
  else if (t === 'abaTreu') { ABA.fs = ABA.fs.filter((x) => x !== d.id); abaPinta(); }
  else if (t === 'abDemana') abDemana(d.id);
  else if (t === 'abdCopia') { try { await navigator.clipboard.writeText($('#abd-text').value); toast('Missatge copiat.'); } catch (x) { $('#abd-text').select(); toast('Copia el text seleccionat.'); } }
  else if (t === 'abdMail') { const o = obra(AD.oid); location.href = `mailto:${encodeURIComponent($('#abd-mail').value.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(`Documentació per a l'ASBUILT · ${o.codi || ''} ${o.nom || ''}`)}&body=${encodeURIComponent($('#abd-text').value.replace(/\n/g, '\r\n'))}`; }
  else if (t === 'abdMarca') {
    const l = abdTriats(), dem = { a: AD.qui[0] === '~' ? '' : AD.qui, data: today(), limit: $('#abd-lim').value, per: meuNom() }; if (!l.length) { toast('Tria almenys un document.'); return; }
    a.disabled = true; const per = new Map(); l.forEach((x) => per.set(x.ref, [...(per.get(x.ref) || []), x.k]));
    try { for (const [ref, ks] of per) await abDesa(AD.oid, ref, (r) => ks.forEach((k) => { r.docs[k] = { ...(r.docs[k] || {}), dem }; })); } catch (x) { a.disabled = false; return; }
    logA(`ASBUILT ${obraTxt(AD.oid)}: ${l.length} documents demanats${dem.a ? ' a ' + dem.a : ''}`); closeDrawer(); toast(`${l.length} ${l.length === 1 ? 'document marcat' : 'documents marcats'} com a demanats.`);
  }
  else if (t === 'abGenera') abGenera(d.id);
  else if (t === 'abgFes') {
    const vol = {}; document.querySelectorAll('[data-abg]').forEach((x) => { vol[x.dataset.abg] = x.checked; }); a.disabled = true; const st = (m) => { const n = $('#abg-st'); if (n) n.textContent = m; };
    try { st('Preparant…'); const r = await abZip(d.id, vol, st); descarrega(r.nom, r.blob); st(`Descarregat: ${r.n} fitxers${r.mal ? `. ${r.mal} no s'han pogut recollir: són al final de l'índex.` : ' i l\'índex.'}`); logA(`ASBUILT generat: ${obraTxt(d.id)}`); } catch (x) { st("No s'ha pogut generar. Comprova la connexió i torna-ho a provar."); }
    a.disabled = false;
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-act="abPartida"],tr[data-act="abGen"]') && !e.defaultPrevented) e.target.click(); });
document.addEventListener('input', (e) => { if (e.target.id === 'ab-q') { AB.q = e.target.value; paint(); } });
document.addEventListener('change', async (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === 'ab-e') { AB.estat = t.value; paint(); }
  else if (t.id === 'abd-qui') abDemana(AD.oid, t.value);
  else if (t.id === 'abd-lim' || d.abd != null) abdText();
  else if (d.abtria) { if (t.value) try { await abPosa(d.o, d.ref, d.k, [t.value]); abPinta(); } catch (x) { /* save ja avisa */ } }
  else if (d.abup) {
    const fs = [...t.files]; t.value = ''; const p = d.ref !== 'g' && abIts(d.o).find((x) => x.p.id === d.ref), l = ((d.ref === 'g' ? abGenTipus(d.o) : AB_TIPUS).find(([k]) => k === d.k) || [])[1];
    const ids = await abPuja(fs, d.o, d.ref === 'g' ? AB_CARP.g : AB_CARP.p, [l, p && p.p.codi].filter(Boolean).join(' · ')); if (!ids.length) return;
    try { await abPosa(d.o, d.ref, d.k, ids); abPinta(); toast(ids.length === 1 ? 'Document adjuntat.' : `${ids.length} documents adjuntats.`); } catch (x) { /* save ja avisa */ }
  } else if (t.id === 'ab-af') {
    const fs = [...t.files], oid = $('#frm') && $('#frm').elements.obraId.value; t.value = ''; if (!oid) { toast("Tria primer l'obra."); return; }
    ABA.puja++; try { ABA.fs.push(...await abPuja(fs, oid, AB_CARP.a, 'acta de visita')); } finally { ABA.puja--; } abaPinta();
  }
});
