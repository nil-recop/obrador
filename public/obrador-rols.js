/* Rols d'obra i menú lateral per rols.
   Rols: gerent (totes les obres), cap d'àrea (les obres que el gerent li assigna), cap de grup, cap d'obra i cap de producció
   (les obres on el cap d'àrea els ha posat), encarregat i només lectura.
   - Tauler: gerent, caps d'àrea, de grup, d'obra i de producció, cadascun amb les seves obres. «Requereix atenció» només per als caps d'obra i de producció.
   - «Les meves obres» passa dins d'«Obres»: fitxes de cada obra agrupades segons el rol i, al final, les acabades i tancades en un desplegable.
   - Partides, contradictòries i certificacions es porten des de dins de cada obra (pestanyes de l'obra), no des del menú.
   - Parts de treball i Diari d'obra al menú: només caps d'obra i de producció.
   - Licitacions i pressupostos: cada estudi pot ser una licitació pública o un pressupost per a un client privat.
   Les obres de cadascú surten del nom que consta a la fitxa de l'obra (Cap d'àrea, Cap de grup, Cap d'obra, Cap de producció),
   que s'ha de correspondre amb el nom de l'usuari. */
(() => { const s = document.createElement('style'); s.textContent = `
.grid2.una{grid-template-columns:minmax(0,1fr)}
.ob-grup{margin:0 0 22px}
.ob-grup>h2{display:flex;align-items:baseline;gap:10px;font-family:var(--f-disp);font-size:18px;font-weight:700;margin:0 0 10px;padding-bottom:6px;border-bottom:2px solid var(--line)}
.ob-grup>h2 small{font-family:var(--f-body);font-size:12.5px;font-weight:500;color:var(--muted)}
.ob-sub{margin:0 0 14px 0;padding-left:12px;border-left:3px solid var(--line)}
.ob-sub>h3{font-size:14px;margin:0 0 8px;display:flex;gap:8px;align-items:baseline}
.ob-sub>h3 small{color:var(--muted);font-weight:500;font-size:12px}
.ob-sub .ob-sub>h3{font-size:13px;color:var(--muted)}
.ob-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:14px;align-items:start;margin-bottom:10px}
.ob-tancades{margin-top:26px;border:1px solid var(--line);border-radius:var(--r);background:var(--surface)}
.ob-tancades>summary{cursor:pointer;padding:12px 16px;font-weight:600;list-style:none;display:flex;gap:8px;align-items:center}
.ob-tancades>summary::before{content:'▸';transition:transform .15s}.ob-tancades[open]>summary::before{transform:rotate(90deg)}
.ob-tancades>summary::-webkit-details-marker{display:none}
.ob-tancades .tw{border-top:1px solid var(--line)}
.ob-vista{display:inline-flex;border:1px solid var(--line);border-radius:5px;overflow:hidden}
.ob-vista button{border:0;background:var(--surface);padding:7px 12px;cursor:pointer;font-weight:500}
.ob-vista button.on{background:var(--ink);color:var(--surface)}
.lic-mod{display:inline-flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}`; document.head.append(s); })();

/* ---------- Rols ---------- */
(() => {
  const nom = { gerent: 'Gerent', cap_area: "Cap d'àrea", cap_grup: 'Cap de grup', cap_obra: "Cap d'obra", cap_produccio: 'Cap de producció', administratiu: "Administratiu/va d'obra", rrhh: 'Recursos humans', encarregat: 'Encarregat/ada', lectura: 'Només lectura' };
  Object.keys(ROL_NOM).forEach((k) => delete ROL_NOM[k]); Object.assign(ROL_NOM, nom);
  Object.assign(ROL_TXT, {
    gerent: "Control general de l'empresa: veu totes les obres, ordenades per caps d'àrea, de grup i d'obra, i tota l'Administració. Porta els usuaris si l'empresa no té recursos humans.",
    cap_area: "El mateix menú que el gerent, amb les seves obres. S'assigna les obres i hi tria els caps, l'encarregat i l'administratiu. Pot canviar rols.",
    cap_grup: "Com el cap d'obra, amb les obres on consta com a cap de grup: Obres, safata, parts de treball i diari d'obra.",
    cap_obra: "Veu les obres on consta com a cap d'obra o de producció, els avisos de «Requereix atenció», els parts de treball i el diari d'obra.",
    cap_produccio: "Veu les obres on consta com a cap de producció o d'obra, els avisos de «Requereix atenció», els parts de treball i el diari d'obra.",
    administratiu: "Treballa des d'Administració: registra les factures rebudes, fa les factures emeses, porta cobraments, tresoreria i subcontractistes. Les seves obres, en consulta. No veu marges ni control de gestió.",
    rrhh: "Porta els usuaris i rols de l'empresa (el gerent només els consulta), el personal i l'organigrama. No veu obres ni administració.",
    encarregat: "Les obres on consta com a encarregat/ada, amb els parts de treball i el diari d'obra. També personal, maquinària i documents. No veu imports, compres, estudis ni la planificació.",
  });
})();
const ROL_CAMP = { cap_area: 'capArea', cap_grup: 'capGrup', cap_obra: 'cap', cap_produccio: 'capProd', encarregat: 'encObra', administratiu: 'admObra' };
(() => { const c = M.obres.camps; if (c.some((f) => f.k === 'encObra')) return; const i = c.findIndex((f) => f.k === 'capProd'); c.splice(i < 0 ? c.length : i + 1, 0, { k: 'encObra', l: 'Encarregat/ada', tp: 'text' }); })();
(() => { const c = M.obres.camps; if (c.some((f) => f.k === 'admObra')) return; const i = c.findIndex((f) => f.k === 'encObra'); c.splice(i < 0 ? c.length : i + 1, 0, { k: 'admObra', l: 'Administratiu/va', tp: 'text' }); })();
const CAMP_ROL = { capArea: 'cap_area', capGrup: 'cap_grup', cap: 'cap_obra', capProd: 'cap_produccio', encObra: 'encarregat', admObra: 'administratiu' };
const rolAra = () => rolMeu() || 'gerent'; // sense multiempresa (mode de prova antic): com el gerent
const nomNorm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const roJo = () => nomNorm((OB() && OB().perfil && OB().perfil.nom) || (ME && ME.name));
const esMeva = (o, k) => !!roJo() && nomNorm(o[k]) === roJo();
/* Obres que veu el rol actual (gerent i lectura: totes). L'administratiu veu també les que no tenen administratiu assignat. */
const obraVisible = (o) => { const r = rolAra(), k = ROL_CAMP[r]; return !k || esMeva(o, k) || (ROLS_PEU.includes(r) && (esMeva(o, 'cap') || esMeva(o, 'capProd'))) || ((r === 'cap_area' || r === 'administratiu') && !String(o[k] || '').trim()); };
const obresVisibles = () => S.obres.filter(obraVisible);
const ROLS_TAULER = ['gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio'];
const ROLS_PEU = ['cap_grup', 'cap_obra', 'cap_produccio']; // parts, diari, safata d'obra i «Requereix atenció»
const veuTauler = () => ROLS_TAULER.includes(rolAra());
const veuPeu = () => ROLS_PEU.includes(rolAra());
const veuParts = () => [...ROLS_PEU, 'encarregat'].includes(rolAra()); // parts de treball i diari d'obra
const veuPlan = () => !['encarregat', 'administratiu', 'rrhh'].includes(rolAra());
const veuDiners = () => rolAra() !== 'encarregat';

/* ---------- Menú: Obres ---------- */
(() => {
  const g = NAV.find((x) => x.g === 'Obres'); if (!g) return;
  const tot = {}; g.items.forEach((i) => { tot[i[0]] = i; });
  const ord = ['obres', 'planificacio', 'parts', 'diari'], fora = new Set(['capobra', 'partides', 'modificats', 'certificacions', ...ord]);
  g.items = [...ord.map((k) => tot[k]).filter(Boolean), ...g.items.filter((i) => !fora.has(i[0]))];
})();
const potMenu = (k) => {
  if (typeof admPotMenu === 'function') { const x = admPotMenu(k); if (x != null) return x; } // obrador-administracio.js
  if (k === 'tauler') return veuTauler();
  if (k === 'parts' || k === 'diari') return veuParts();
  if (k === 'planificacio') return veuPlan();
  return true;
};
const _navRol = navHtml;
navHtml = function (r) {
  const tots = NAV.map((g) => ({ ...g, items: g.items.slice() }));
  NAV.forEach((g) => { g.items = g.items.filter((i) => potMenu(i[0]) && (i[0] !== 'horari' || typeof horariActiu !== 'function' || horariActiu()) && (!rolMeu() || potRuta(i[0]))); });
  const buits = NAV.filter((g) => !g.items.length), ord = NAV.slice();
  NAV.splice(0, NAV.length, ...ord.filter((g) => !buits.includes(g)));
  try { return _navRol(r.v === 'capobra' ? { v: 'obres' } : r); } finally { NAV.splice(0, NAV.length, ...tots); }
};

/* ---------- Rutes ---------- */
const _routeRol = route;
route = function () {
  const r = _routeRol();
  if (r.v === 'capobra') return { v: 'obres' };
  if (r.v === 'partides' || r.v === 'modificats') return { v: 'obres' }; // les partides i contradictòries només es veuen dins de cada obra
  if (r.v === 'tauler' && !veuTauler()) return { v: 'obres' };
  return r;
};
const _viewRol = viewHtml;
viewHtml = function (r) {
  if (r.v === 'planificacio' && !veuPlan()) return `<div class="head"><div><div class="eyebrow">Obres</div><h1>Planificació</h1></div></div><div class="empty"><b>Sense accés</b>La planificació és per als caps. <a class="btn" href="#obres" style="margin-top:10px">Obres</a></div>`;
  if ((r.v === 'parts' || r.v === 'diari') && !veuParts()) return `<div class="head"><div><div class="eyebrow">Obres</div><h1>${r.v === 'parts' ? 'Parts de treball' : "Diari d'obra"}</h1></div></div><div class="empty"><b>Vista dels caps d'obra, de producció i encarregats</b>Els parts i el diari de cada obra es poden consultar a la pestanya corresponent dins de l'obra. <a class="btn" href="#obres" style="margin-top:10px">Obres</a></div>`;
  if (r.v === 'obra') { const o = obra(r.id); if (o && !obraVisible(o)) return `<div class="head"><div><h1>Obra no assignada</h1></div></div><div class="empty">Aquesta obra no t'està assignada. Si l'has de portar, demana al cap d'àrea que t'hi posi a la fitxa de l'obra. <a class="btn" href="#obres" style="margin-top:10px">Les teves obres</a></div>`; }
  return _viewRol(r);
};

/* Mentre es pinta una vista, només hi ha les dades de les obres que veu el rol. */
const COLS_OBRA = () => Object.keys(S).filter((c) => Array.isArray(S[c]) && c !== 'obres' && M[c] && (M[c].camps || []).some((f) => f.k === 'obraId'));
function ambObresMeves(fn) {
  if (!ROL_CAMP[rolAra()]) return fn();
  const vis = new Set(obresVisibles().map((o) => o.id)), desa = { obres: S.obres, oportunitats: S.oportunitats };
  S.obres = S.obres.filter((o) => vis.has(o.id)); if (rolAra() !== 'cap_area') S.oportunitats = [];
  COLS_OBRA().forEach((c) => { desa[c] = S[c]; S[c] = S[c].filter((x) => vis.has(x.obraId)); });
  try { return fn(); } finally { Object.assign(S, desa); }
}

/* ---------- Tauler ---------- */
const _dashRol = dashHtml;
dashHtml = function () {
  let h = ambObresMeves(_dashRol);
  h = h.replace(/<section class="panel"[^>]*><h2>Subcontractistes: documentació[\s\S]*?<\/section>/, '');
  h = h.replace(/<section class="panel"><h2>Documents recents[\s\S]*?<\/section>/, '').replace(/<section class="panel"><h2>Activitat<\/h2>[\s\S]*?<\/section>/, '');
  if (!veuPeu()) h = h.replace(/<section class="panel"><h2>Requereix atenció[\s\S]*?<\/section>/, '');
  if (/<div class="stack">\s*<\/div>/.test(h)) h = h.replace(/<div class="stack">\s*<\/div>/, '').replace('<div class="grid2">', '<div class="grid2 una">');
  if (ROL_CAMP[rolAra()] && rolAra() !== 'cap_area') h = h.replace(/<div class="kpi"><div class="l">Licitacions en curs<\/div>[\s\S]*?<\/div><\/div>/, '');
  if (ROL_CAMP[rolAra()]) h = h.replace("<h1>Tauler de l'empresa</h1>", `<h1>El meu tauler</h1>`).replace('Totes les obres</a>', 'Les meves obres</a>');
  return h;
};

/* ---------- Obres: fitxes per rol + acabades i tancades ---------- */
const OB_ACTIVES = ['Preparació', 'En execució', 'Aturada', 'Licitació'];
const OB_TANCADES = ['Recepció provisional', 'Tancada'];
const OBV = { vista: 'caps', q: '' };
try { OBV.vista = localStorage.getItem('obrador-obres-vista') || 'caps'; } catch (e) { /* res */ }
function obCard(o) {
  const t = today(), mes = t.slice(0, 7), dl = new Date(); dl.setDate(dl.getDate() - ((dl.getDay() + 6) % 7));
  const dilluns = new Date(dl - dl.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const f = fin(o.id), ec = econ(o.id), av = [];
  const di = S.diari.filter((x) => x.obraId === o.id).sort((a, b) => String(b.data).localeCompare(String(a.data))), avui = di.find((x) => x.data === t);
  const hs = sum(S.parts.filter((p) => p.obraId === o.id && p.data >= dilluns && p.data <= t), (p) => +p.hores);
  if (veuPeu()) {
    const ts = S.tasques.filter((x) => x.obraId === o.id && x.estat !== 'Feta'), endarr = ts.filter((x) => (x.fi || x.limit) && (x.fi || x.limit) < t), bloq = ts.filter((x) => x.estat === 'Bloquejada');
    const qo = (S.qualitat || []).filter((x) => x.obraId === o.id && x.estat !== 'Tancada'), cps = S.comandes.filter((x) => x.obraId === o.id && x.estat === 'Sol·licitada');
    const certMes = (S.certificacions || []).some((c) => c.obraId === o.id && String(c.mes || c.data || '').slice(0, 7) === mes);
    if (endarr.length) av.push(['bad', `${endarr.length} tasques fora de termini`]);
    if (bloq.length) av.push(['bad', `${bloq.length} tasques bloquejades`]);
    if (qo.length) av.push([qo.some((x) => x.gravetat === 'Greu') ? 'bad' : 'warn', `${qo.length} anotacions de qualitat i seguretat obertes`]);
    if (cps.length) av.push(['info', `${cps.length} comandes per aprovar`]);
    if (!certMes && o.estat === 'En execució' && +t.slice(8) >= 20) av.push(['warn', 'Certificació del mes encara no creada']);
    if (!avui && o.estat === 'En execució') av.push(['neu', "Diari d'avui pendent"]);
    if (typeof admAvisosObra === 'function') av.push(...admAvisosObra(o.id));
  }
  const r = rolAra(), enCap = r === 'cap_area' ? ['cap'] : ROL_CAMP[r] ? [] : ['capArea', 'capGrup', 'cap'];
  const caps = [['capArea', "Cap d'àrea"], ['capGrup', 'Cap de grup'], ['cap', "Cap d'obra"], ['capProd', 'Cap de producció'], ['encObra', 'Encarregat/ada'], ['admObra', 'Administratiu/va']].filter(([k]) => String(o[k] || '').trim() && !enCap.includes(k) && !(ROL_CAMP[r] === k)).map(([k, l]) => `<dt>${l}</dt><dd>${esc(o[k])}</dd>`).join('');
  const diners = veuDiners() ? `<dt>Contracte</dt><dd class="mono">${fmtM(ec.vigent)}</dd><dt>Certificat</dt><dd class="mono">${fmtM(f.certificat)}</dd><dt>Marge net</dt><dd class="mono" style="color:${ec.netPct == null ? 'inherit' : ec.netPct < 0 ? 'var(--bad)' : 'var(--ok)'}">${p1(ec.netPct)}</dd>` : '';
  const def = esc(JSON.stringify({ obraId: o.id }));
  return `<section class="panel"><h2><a href="#obra-${esc(o.id)}" style="color:inherit;text-decoration:none"><span class="code">${esc(o.codi || '')}</span> ${esc(o.nom || '')}</a><span class="sp"></span>${pill(o.estat)}</h2><div class="pb">
    <div style="margin-bottom:8px">${avancHtml(o.id)}</div>
    <dl class="meta">${diners}<dt>Hores aquesta setmana</dt><dd class="mono">${fmtN(hs)}</dd><dt>Darrer diari</dt><dd>${di[0] ? fmtD(di[0].data) : '—'}</dd>${caps}</dl>
    ${veuPeu() ? (av.length ? `<ul class="alist" style="margin-top:8px">${av.map(([tn, tx]) => `<li class="t-${tn}" style="cursor:default"><span class="dot"></span><div class="tx">${esc(tx)}</div></li>`).join('')}</ul>` : '<div class="small" style="margin-top:8px;color:var(--ok)">Tot al dia.</div>') : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${CANWRITE && veuParts() ? `<button class="btn ${avui ? '' : 'pri'} sm" data-act="diAvui" data-id="${esc(o.id)}">${avui ? "Completa el diari d'avui" : "Diari d'avui"}</button><button class="btn sm" data-act="new" data-mk="parts" data-def='${def}'>+ Part</button>` : ''}${CANWRITE && rolAra() === 'cap_area' && !String(o.capArea || '').trim() ? `<button class="btn pri sm" data-act="obAssigna" data-id="${esc(o.id)}">M'assigno l'obra</button>` : ''}${CANWRITE ? `<button class="btn sm" data-act="new" data-mk="qualitat" data-def='${def}'>+ Incidència</button>` : ''}<a class="btn sm" href="#obra-${esc(o.id)}">Obre l'obra</a></div>
  </div></section>`;
}
const perNom = (a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'ca'));
function roAgrupa(obs, k) { const m = new Map(); obs.forEach((o) => { const n = String(o[k] || '').trim(); if (!m.has(n)) m.set(n, []); m.get(n).push(o); }); return [...m.entries()].sort((a, b) => perNom(a[0], b[0])); }
const nObres = (n) => `${n} ${n === 1 ? 'obra' : 'obres'}`;
const roCards = (obs) => `<div class="ob-cards">${obs.map(obCard).join('')}</div>`;
function obresPerCaps(obs) {
  const r = rolAra();
  if (['cap_obra', 'cap_grup', 'cap_produccio', 'encarregat', 'administratiu'].includes(r)) return roCards(obs);
  if (r === 'cap_area') {
    const lliures = obs.filter((o) => !String(o.capArea || '').trim()), meves = obs.filter((o) => !lliures.includes(o));
    return roAgrupa(meves, 'cap').map(([n, l]) => `<div class="ob-grup"><h2>${esc(n || "Sense cap d'obra")}<small>${n ? "Cap d'obra · " : ''}${nObres(l.length)}</small></h2>${roCards(l)}</div>`).join('')
      + (lliures.length ? `<div class="ob-grup"><h2>Obres sense cap d'àrea<small>${nObres(lliures.length)} · assigna't les que portis</small></h2>${roCards(lliures)}</div>` : '');
  }
  return roAgrupa(obs, 'capArea').map(([na, la]) => `<div class="ob-grup"><h2>${esc(na || "Sense cap d'àrea")}<small>${na ? "Cap d'àrea · " : ''}${nObres(la.length)}</small></h2>
    ${roAgrupa(la, 'capGrup').map(([ng, lg]) => `<div class="ob-sub"><h3>${esc(ng || 'Sense cap de grup')}<small>${ng ? 'Cap de grup · ' : ''}${nObres(lg.length)}</small></h3>
      ${roAgrupa(lg, 'cap').map(([no, lo]) => `<div class="ob-sub"><h3>${esc(no || "Sense cap d'obra")}<small>${no ? "Cap d'obra · " : ''}${nObres(lo.length)}</small></h3>${roCards(lo)}</div>`).join('')}</div>`).join('')}</div>`).join('');
}
function obTancadesHtml(obs) {
  if (!obs.length) return '';
  return `<details class="ob-tancades"><summary>Obres tancades <span class="code">${obs.length}</span></summary><div class="tw"><table><thead><tr><th>Obra</th><th>Estat</th><th>Cap d'àrea</th><th>Cap d'obra</th><th>Fi</th>${veuDiners() ? '<th class="num">Contracte</th><th class="num">Certificat</th><th class="num">Marge net</th>' : ''}</tr></thead><tbody>
    ${obs.sort((a, b) => String(b.fi || '').localeCompare(String(a.fi || '')) || String(a.codi).localeCompare(String(b.codi))).map((o) => { const f = fin(o.id), ec = econ(o.id); return `<tr data-act="goObra" data-id="${esc(o.id)}"><td class="t-main"><div class="code">${esc(o.codi || '')}</div>${esc(o.nom || '')}</td><td>${pill(o.estat)}</td><td>${esc(o.capArea || '—')}</td><td>${esc(o.cap || '—')}</td><td>${o.fi ? fmtD(o.fi) : '—'}</td>${veuDiners() ? `<td class="num">${fmtM(ec.vigent)}</td><td class="num">${fmtM(f.certificat)}</td><td class="num" style="color:${ec.netPct == null ? 'var(--muted)' : ec.netPct < 0 ? 'var(--bad)' : 'var(--ok)'}">${p1(ec.netPct)}</td>` : ''}</tr>`; }).join('')}
  </tbody></table></div></details>`;
}
function obresHtml() {
  const r = rolAra(), q = nomNorm(OBV.q), vis = obresVisibles().filter((o) => !q || nomNorm([o.codi, o.nom, o.client, o.ubicacio, o.capArea, o.capGrup, o.cap, o.capProd].join(' ')).includes(q));
  const act = vis.filter((o) => !OB_TANCADES.includes(o.estat)).sort((a, b) => OB_ACTIVES.indexOf(a.estat) - OB_ACTIVES.indexOf(b.estat) || String(a.codi).localeCompare(String(b.codi)));
  const tan = vis.filter((o) => OB_TANCADES.includes(o.estat));
  const qui = { encarregat: 'Les obres on constes com a encarregat/ada.', administratiu: "Les obres on constes com a administratiu/va i les que encara no en tenen. Només en consulta.", cap_area: "Les teves obres, per cap d'obra, i les que encara no tenen cap d'àrea.", cap_grup: 'Les obres on constes com a cap de grup.', cap_obra: "Les obres on constes com a cap d'obra o de producció.", cap_produccio: "Les obres on constes com a cap de producció o d'obra." }[r] || "Totes les obres de l'empresa, per cap d'àrea, cap de grup i cap d'obra.";
  const cos = OBV.vista === 'llista' ? ambObresMeves(() => listHtml('obres', null))
    : (act.length ? obresPerCaps(act) : `<div class="empty"><b>${ROL_CAMP[r] ? 'Encara no tens cap obra assignada' : 'Cap obra activa'}</b>${ROL_CAMP[r] ? `Quan el ${r === 'cap_area' ? 'gerent' : "cap d'àrea"} et posi a la fitxa d'una obra, la veuràs aquí.` : "Dona d'alta una obra o revisa els filtres."}</div>`) + obTancadesHtml(tan);
  return `<div class="head"><div><div class="eyebrow">Obres</div><h1>Obres</h1></div><span class="sp"></span>
    <input id="ob-q" type="search" placeholder="Cerca obra o cap…" value="${esc(OBV.q)}" aria-label="Cerca" style="border:1px solid var(--line);background:var(--surface);border-radius:5px;padding:7px 10px;min-width:200px">
    <span class="ob-vista" role="group" aria-label="Vista"><button type="button" data-act="obVista" data-v="caps" class="${OBV.vista !== 'llista' ? 'on' : ''}">Fitxes</button><button type="button" data-act="obVista" data-v="llista" class="${OBV.vista === 'llista' ? 'on' : ''}">Llista</button></span>
    ${CANWRITE && (r === 'gerent' || r === 'cap_area') ? `<button class="btn pri" data-act="new" data-mk="obres">+ Nova obra</button>` : ''}</div>
  <div class="small" style="margin:-6px 0 16px">${esc(qui)} ${nObres(act.length)} en curs${tan.length ? ` · ${tan.length} tancades` : ''}.</div>${cos}`;
}
const _listRol = listPage;
listPage = function (mk) { return mk === 'obres' ? obresHtml() : _listRol(mk); };
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act="obVista"]'); if (!a) return;
  OBV.vista = a.dataset.v; try { localStorage.setItem('obrador-obres-vista', OBV.vista); } catch (x) { /* res */ } paint();
});
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act="obAssigna"]'); if (!a) return;
  const o = S.obres.find((x) => x.id === a.dataset.id); if (!o || String(o.capArea || '').trim()) return;
  const { id, ...d } = o; try { await save('obres', id, { ...d, capArea: meuNom() }); toast(`Obra ${o.codi || ''} assignada.`); paint(); } catch (x) { /* save ja avisa */ }
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'ob-q') return; OBV.q = e.target.value;
  clearTimeout(OBV.t); OBV.t = setTimeout(() => { paint(); const i = $('#ob-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250);
});
/* Selectors d'obra dels formularis (parts, diari, compres…): només les obres del rol */
function ambSelObres(keep, fn) { if (!ROL_CAMP[rolAra()]) return fn(); const d = S.obres; S.obres = d.filter((o) => obraVisible(o) || o.id === keep); try { return fn(); } finally { S.obres = d; } }

/* ---------- Fitxa de l'obra: caps triats de la llista d'usuaris ---------- */
const CAMP_ROLS = { capArea: ['cap_area'], capGrup: ['cap_grup'], cap: ['cap_obra', 'cap_produccio'], capProd: ['cap_produccio', 'cap_obra'], encObra: ['encarregat'], admObra: ['administratiu'] };
const meuNom = () => String((OB() && OB().perfil && OB().perfil.nom) || (ME && ME.name) || '').trim();
function capOpcions(k) {
  const ms = (OB() && OB().membres) || [];
  let noms = ms.filter((m) => CAMP_ROLS[k].includes(m.rol)).map((m) => String(m.nom || '').trim()).filter(Boolean);
  if (k === 'capArea' && rolAra() === 'cap_area') noms = noms.filter((n) => nomNorm(n) === roJo()).concat(noms.some((n) => nomNorm(n) === roJo()) ? [] : [meuNom()]);
  return ['', ...[...new Set(noms)].sort((a, b) => a.localeCompare(b, 'ca'))];
}
const _openRol = openForm;
openForm = function (mk, id, def) {
  if (mk !== 'obres') { const rec = id && S[mk] ? S[mk].find((x) => x.id === id) : null; return ambSelObres((rec && rec.obraId) || (def && def.obraId), () => _openRol(mk, id, def)); }
  const r = rolAra(), ob = id ? S.obres.find((x) => x.id === id) : null;
  if (!ob && r === 'cap_area' && ME) def = { capArea: meuNom(), ...(def || {}) };
  const camps = M.obres.camps.filter((f) => CAMP_ROL[f.k]), abans = camps.map((f) => ({ ...f }));
  camps.forEach((f) => { f.tp = 'sel'; f.o = capOpcions(f.k); });
  try { _openRol(mk, id, def); } finally { camps.forEach((f, i) => { Object.keys(f).forEach((x) => delete f[x]); Object.assign(f, abans[i]); }); }
  const fm = $('#frm'); if (!fm || !CANWRITE) return;
  const pot = (k) => r === 'gerent' || (r === 'cap_area' && (!ob || esMeva(ob, 'capArea') || !String(ob.capArea || '').trim()));
  Object.keys(CAMP_ROL).forEach((k) => { const el = fm.elements[k]; if (el && !pot(k)) { el.disabled = true; el.title = "L'assigna el cap d'àrea de l'obra."; } });
  const b = $('#drawerHost .body');
  if (b && !b.querySelector('.cap-nota')) b.insertAdjacentHTML('beforeend', `<div class="small cap-nota">Els caps es trien sempre de la llista d'usuaris (Compte → Usuaris i rols). Cada cap d'àrea s'assigna les seves obres i hi posa el cap de grup, el cap d'obra, el cap de producció, l'administratiu/va i l'encarregat/ada. Com a cap d'obra o de producció es pot triar qualsevol cap d'obra o de producció.</div>`);
};

/* ---------- Licitacions i pressupostos privats ---------- */
const MODS = ['Licitació pública', 'Pressupost privat'];
const esPrivat = (l) => l && l.modalitat === 'Pressupost privat';
const NOMES_PUB = new Set(['expedient', 'organ', 'enllac', 'pbl', 'consultes', 'obertura', 'classificacio', 'garantia', 'pesPreu', 'pesTecnic', 'adjudicatari', 'baixaAdj', 'baixaNostra', 'licitadors', 'posicio']);
const NOMES_PRIV = new Set(['contacte', 'telefon', 'email', 'validesa', 'visita']);
(() => {
  const c = M.oportunitats.camps;
  M.oportunitats.t = 'Licitacions i pressupostos'; M.oportunitats.s = 'licitació o pressupost';
  const n = c.find((f) => f.k === 'nom'); if (n) n.l = 'Licitació / pressupost';
  c.splice(1, 0, { k: 'modalitat', l: 'Tipus', tp: 'sel', o: MODS });
  const i = c.findIndex((f) => f.k === 'estat') + 1;
  c.splice(i, 0, { k: 'contacte', l: 'Persona de contacte del client', tp: 'text' }, { k: 'telefon', l: 'Telèfon', tp: 'text' }, { k: 'email', l: 'Correu', tp: 'text' },
    { k: 'visita', l: "Visita a l'obra", tp: 'date' }, { k: 'validesa', l: 'Validesa del pressupost (fins a)', tp: 'date' });
  const cols = M.oportunitats.cols, io = cols.indexOf('organ');
  cols.splice(io < 0 ? 1 : io, io < 0 ? 0 : 1, { l: 'Tipus · client', f: (o) => `${esPrivat(o) ? '<span class="pill t-info">Privat</span>' : '<span class="pill t-neu">Públic</span>'} ${esc(o.organ || o.client || '')}` });
  NAV.forEach((g) => g.items.forEach((x) => { if (x[0] === 'oportunitats') x[1] = 'Licitacions i pressupostos'; }));
})();
const _fieldRol = fieldHtml;
fieldHtml = function (f, v) {
  const h = _fieldRol(f, v), m = NOMES_PUB.has(f.k) ? 'pub' : NOMES_PRIV.has(f.k) ? 'priv' : f.tp === 'sep' && f.l === 'Resultat' ? 'pub' : '';
  return m ? h.replace(/^<div class="fld/, `<div data-mod="${m}" class="fld`) : h;
};
function modAplica() {
  const fm = $('#frm'); if (!fm || fm.dataset.mk !== 'oportunitats' || !fm.elements.modalitat) return;
  const p = fm.elements.modalitat.value === 'Pressupost privat';
  fm.querySelectorAll('[data-mod]').forEach((d) => { d.style.display = d.dataset.mod === (p ? 'pub' : 'priv') ? 'none' : ''; });
  const lb = fm.querySelector('label[for="fld-presentacio"]'); if (lb) lb.textContent = p ? 'Data de lliurament del pressupost' : 'Data de presentació';
  const li = fm.querySelector('label[for="fld-import"]'); if (li) li.textContent = p ? 'Import del pressupost (sense IVA)' : 'Import ofertat (sense IVA)';
}
const _openMod = openForm;
openForm = function (mk, id, def) {
  if (mk === 'oportunitats' && !id) def = { modalitat: LV.filtre === 'Pressupost privat' ? 'Pressupost privat' : 'Licitació pública', ...(def || {}) };
  _openMod(mk, id, def); if (mk === 'oportunitats') modAplica();
};
document.addEventListener('change', (e) => { if (e.target.id === 'fld-modalitat') modAplica(); });
/* Llista: filtre Totes / Licitacions públiques / Pressupostos privats */
const LV = { filtre: '' };
const _listMod = listHtml;
listHtml = function (mk, fo) {
  if (mk !== 'oportunitats' || fo) return _listMod(mk, fo);
  const d = S.oportunitats; if (LV.filtre) S.oportunitats = d.filter((l) => (l.modalitat || 'Licitació pública') === LV.filtre);
  try { return _listMod(mk, fo); } finally { S.oportunitats = d; }
};
const _pageMod = listPage;
listPage = function (mk) {
  const h = _pageMod(mk); if (mk !== 'oportunitats') return h;
  const n = (m) => S.oportunitats.filter((l) => !m || (l.modalitat || 'Licitació pública') === m).length;
  const bt = [['', 'Totes'], ['Licitació pública', 'Licitacions públiques'], ['Pressupost privat', 'Pressupostos privats']].map(([v, l]) => `<button type="button" class="btn sm ${LV.filtre === v ? 'pri' : ''}" data-act="licMod" data-v="${esc(v)}">${l} <span class="code">${n(v)}</span></button>`).join('');
  const i = h.indexOf('<span class="sp"></span>'), j = i < 0 ? -1 : h.indexOf('</div>', i);
  const h2 = j < 0 ? h : h.slice(0, j + 6) + `<div class="lic-mod" role="group" aria-label="Tipus">${bt}</div>` + h.slice(j + 6);
  return h2.replace('+ Nova licitació o pressupost', LV.filtre === 'Pressupost privat' ? '+ Nou pressupost' : LV.filtre ? '+ Nova licitació' : '+ Nova licitació o pressupost');
};
document.addEventListener('click', (e) => { const a = e.target.closest('[data-act="licMod"]'); if (a) { LV.filtre = a.dataset.v; paint(); } });
/* Espai del pressupost privat: sense sobres, criteris, competència ni plataforma */
const _viewMod = viewHtml;
viewHtml = function (r) {
  const h = _viewMod(r); if (r.v !== 'lic') return h;
  const l = S.oportunitats.find((x) => x.id === r.id); if (!esPrivat(l)) return h;
  const cli = esc(l.client || 'Client privat');
  return h.replace(/<div class="crumb"><a href="#oportunitats">Licitacions<\/a>[^<]*/, `<div class="crumb"><a href="#oportunitats">Licitacions i pressupostos</a> / Pressupost privat`)
    .replace(/<div class="eyebrow">Estudis · [^<]*<\/div>/, `<div class="eyebrow">Estudis · Pressupost privat · ${cli}</div>`)
    .replace(/<button class="btn" data-act="licMemoria"[^>]*>[^<]*<\/button>/, '')
    .replace(/<div class="kpi"><div class="l">Pressupost de licitació<\/div>[\s\S]*?<\/div><\/div>/, `<div class="kpi"><div class="l">Client</div><div class="v" style="font-size:18px">${cli}</div><div class="s">${esc([l.contacte, l.telefon, l.email].filter(Boolean).join(' · ') || 'Sense contacte')}</div></div>`)
    .replace(/<div class="kpi"><div class="l">Sobres<\/div>[\s\S]*?<\/div><\/div>/, `<div class="kpi"><div class="l">Validesa</div><div class="v">${l.validesa ? fmtD(l.validesa) : '—'}</div><div class="s">${l.visita ? "Visita a l'obra " + fmtD(l.visita) : 'Data fins a la qual val el pressupost'}</div></div>`)
    .replace('<div class="kpi"><div class="l">Import ofertat</div>', '<div class="kpi"><div class="l">Import del pressupost</div>')
    .replace('<div class="s">Sense oferta', '<div class="s">Sense IVA')
    .replace('<div class="kpi"><div class="l">Presentació</div>', '<div class="kpi"><div class="l">Lliurament</div>')
    .replace(/<section class="panel"><h2>Simulador de baixa<\/h2>[\s\S]*?<\/section>/, '')
    .replace(/<section class="panel"><h2>Criteris d'adjudicació[\s\S]*?<\/section>/, '')
    .replace(/<section class="panel"><h2>Documentació dels sobres[\s\S]*?<\/section>/, '')
    .replace(/<section class="panel"><h2>Competència a [\s\S]*?<\/section>/, '')
    .replace('<div class="grid2"><div class="stack">', `<div class="grid2"><div class="stack"><section class="panel"><h2>Dades del pressupost</h2><div class="pb"><dl class="meta">${[['Client', l.client], ['Contacte', l.contacte], ['Telèfon', l.telefon], ['Correu', l.email], ["Visita a l'obra", l.visita && fmtD(l.visita)], ['Lliurament', l.presentacio && fmtD(l.presentacio)], ['Validesa', l.validesa && fmtD(l.validesa)], ['Tipologia', l.tipus]].map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : '—'}</dd>`).join('')}</dl>${String(l.notes || '').trim() ? `<p style="margin:10px 0 0;white-space:pre-wrap">${esc(l.notes)}</p>` : ''}<div class="small" style="margin-top:10px">Per calcular el preu, crea l'estudi de costos des del botó de dalt. Quan el client l'accepti, posa l'estat «Adjudicada».</div></div></section>`);
};
