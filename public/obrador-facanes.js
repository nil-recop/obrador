/* Façanes: plantilles de partides (repicat, fons, estucat…), rendiments reals per oficial en m²/h i biblioteca de preus unitaris
   sortida de l'historial de l'empresa. Les plantilles es desen a config/facanes; a cada partida, el camp «plantilla» (nom de la plantilla)
   la classifica. Sense aquest camp, es reconeix per paraules clau de la descripció.
   Hores per partida: amb obrador-mobra.js, les del mapa d'imputacions (manuals i automàtiques pels centres de cost de RèCOP); si no,
   les imputacions dels parts (si una línia porta «hores», es fan servir; si no, hores × import imputat ÷ cost del part) o bé partidaId al part. Només compten les hores directes (no les dels tècnics).
   Execució: la producció mensual de la partida (prod: mes → acumulat). Les hores van al tram de producció següent; les posteriors
   a l'última producció entrada queden «pendents de mesurar» i no compten per al rendiment.
   Si hi treballen diversos oficials, el que s'executa en un tram es reparteix segons les hores de cadascun. */
const FA_DEF = [
  { nom: 'Bastida', capitol: 'Bastides i proteccions', codi: 'BAS', unitat: 'm²', rend: 0, mat: 0, claus: 'bastida, andami', descripcio: 'Muntatge, lloguer i desmuntatge de bastida tubular homologada per a façana, amb xarxa de protecció i plataformes, mesurada per m² de façana' },
  { nom: 'Repicat', capitol: 'Repicat i neteja', codi: 'REP', unitat: 'm²', rend: 4, mat: 0.9, claus: 'repic, picat de revestiment, picat d\'arrebossat, eliminacio de revestiment', descripcio: 'Repicat de revestiment existent de façana amb mitjans manuals i mecànics fins a deixar el suport sa, amb càrrega de runa a contenidor' },
  { nom: 'Neteja del suport', capitol: 'Repicat i neteja', codi: 'NET', unitat: 'm²', rend: 25, mat: 0.2, claus: 'aigua a pressio, hidroneteja, hidrolavat, neteja del suport, neteja de facana, raspallat', descripcio: 'Neteja del suport amb aigua a pressió i raspallat, eliminant pols, restes i parts soltes' },
  { nom: "Sanejament d'armadures", capitol: 'Reparació de suport', codi: 'ARM', unitat: 'm', rend: 1.2, mat: 6, claus: 'armadur, front de forjat, fronts de forjat, passivant, cantell de balco', descripcio: "Sanejament de fronts de forjat i balcons: repicat del formigó degradat, neteja i passivat d'armadures i reconstrucció amb morter R4" },
  { nom: 'Reparació puntual del suport', capitol: 'Reparació de suport', codi: 'RPS', unitat: 'm²', rend: 2.5, mat: 9, claus: 'morter de reparacio, reparacio del suport, reparacio puntual, r4', descripcio: 'Reparació puntual del suport amb morter de reparació tixotròpic R4, en gruixos fins a 3 cm' },
  { nom: 'Malla', capitol: 'Fons i morters', codi: 'MAL', unitat: 'm²', rend: 12, mat: 1.8, claus: 'malla', descripcio: 'Malla de fibra de vidre antiàlcalis embeguda en el morter de fons, amb solapaments de 10 cm i reforç a les obertures' },
  { nom: 'Fons', capitol: 'Fons i morters', codi: 'FON', unitat: 'm²', rend: 3, mat: 3.5, claus: 'arrebossat, fons, regularitzacio, enfoscat, remolinat, revocat', descripcio: 'Fons de regularització amb morter de calç hidràulica, reglejat i remolinat, preparat per rebre l\'acabat' },
  { nom: 'Monocapa', capitol: 'Estucat i acabats', codi: 'MON', unitat: 'm²', rend: 5, mat: 4, claus: 'monocapa', descripcio: 'Revestiment de morter monocapa acabat raspat, de 15 mm de gruix, amb especejament i remats' },
  { nom: 'Estucat', capitol: 'Estucat i acabats', codi: 'EST', unitat: 'm²', rend: 2, mat: 5.5, claus: 'estuc', descripcio: 'Estucat a la calç tradicional en dues capes, acabat llis o a l\'estil de l\'original, amb pigments naturals' },
  { nom: 'Pintura', capitol: 'Pintura i tractaments', codi: 'PIN', unitat: 'm²', rend: 15, mat: 1.6, claus: 'pintura, pintat, silicat, hidrofugant, hidrofug', descripcio: 'Pintura mineral al silicat per a façana, una mà de fons i dues d\'acabat, inclosa la protecció d\'elements' },
  { nom: 'Cornises i motllures', capitol: 'Estucat i acabats', codi: 'COR', unitat: 'm', rend: 1.5, mat: 3, claus: 'cornisa, motllur, impost, recercat, emmarcament', descripcio: 'Reconstrucció de cornises, motllures i recercats amb morter de calç, amb plantilla de perfil' }
];
const FA = { tab: 'rend', obra: '', obert: '', q: '', edit: null };
const faNorm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`´]/g, "'");
const faCfg = () => S.config.find((x) => x.id === 'facanes') || {};
const faPlants = () => (Array.isArray(faCfg().plantilles) && faCfg().plantilles.length ? faCfg().plantilles : FA_DEF);
const faClaus = (t) => String(t.claus || '').split(',').map((x) => faNorm(x).trim()).filter(Boolean);
/* Tipus de feina d'una partida: el triat a la fitxa o, si no n'hi ha, el primer que encaixa per paraules clau */
function faTipus(p) {
  const ps = faPlants();
  if (p.plantilla) return ps.find((t) => t.nom === p.plantilla) || null;
  const d = faNorm(p.descripcio);
  return ps.find((t) => faClaus(t).some((c) => d.includes(c))) || null;
}
const faItems = () => [...S.partides.map((p) => ({ mk: 'partides', p })), ...S.modificats.filter((p) => p.codi != null && !['Rebutjat', 'Proposat'].includes(p.estat)).map((p) => ({ mk: 'modificats', p }))];
const faRend = (q, h) => (h > 0 ? q / h : null);
const fmtR = (v) => (v == null || !isFinite(v) ? '—' : fmtN(v, 2));

/* ---------- Hores directes per partida i persona ---------- */
let FAH = { k: null, m: null };
function faHores() {
  const mo = typeof horesA === 'function', k = [S.parts, S.partides, S.modificats, S.personal, mo ? impMapa() : null];
  if (FAH.k && k.every((x, i) => x === FAH.k[i])) return FAH.m;
  const m = new Map(), afg = (pid, p, h) => { if (!(h > 0)) return; const a = m.get(pid) || []; a.push({ p, h, mes: String(p.data || '').slice(0, 7) }); m.set(pid, a); };
  if (mo) { // Mà d'obra de RèCOP (obrador-mobra.js): el mapa d'imputacions ja porta les hores, manuals i automàtiques per centre de cost
    impMapa().forEach((a, pid) => a.forEach((x) => { if (x.mk === 'parts' && (typeof natPart !== 'function' || natPart(x.f) === 'Directe')) afg(pid, x.f, +x.h || 0); }));
    S.parts.forEach((p) => { if (p.partidaId && !(p.imputacions || []).length && !(typeof moAuto === 'function' && moAuto(p).length) && natPart(p) === 'Directe') afg(p.partidaId, p, +p.hores || 0); });
    FAH = { k, m }; return m;
  }
  S.parts.forEach((p) => {
    if (typeof natPart === 'function' && natPart(p) !== 'Directe') return;
    const hs = +p.hores || 0; if (!hs) return;
    const im = p.imputacions || [];
    if (!im.length) { if (p.partidaId) afg(p.partidaId, p, hs); return; }
    const c = (+p.hores || 0) * (+p.preuHora || 0) + (+p.dietes || 0) + (+p.desplacament || 0);
    im.forEach((r) => {
      const ds = impDesti(p.obraId, r); if (!ds.length) return;
      if (r.hores != null && r.hores !== '') impReparteix(ds, +r.hores).forEach(({ id, v }) => afg(id, p, v));
      else if (c > 0) impReparteix(ds, +r.import || 0).forEach(({ id, v }) => afg(id, p, hs * v / c));
    });
  });
  FAH = { k, m }; return m;
}
const faPers = (p) => { const f = p.personaId && S.personal.find((x) => x.id === p.personaId); return { k: p.personaId || 'n:' + faNorm(p.treballador).trim(), nom: (f && f.nom) || p.treballador || 'Sense nom', cat: p.ofici || (f && f.categoria) || '' }; };
/* Rendiment d'una partida: trams de producció i hores de cada persona */
function faPartida(p) {
  const pr = prodDe(p), ms = Object.keys(pr).sort(), hs = faHores().get(p.id) || [];
  const trams = ms.map((mm, i) => ({ mes: mm, q: +pr[mm] - (i ? +pr[ms[i - 1]] : 0), h: 0, per: new Map() }));
  let pend = 0;
  hs.forEach((x) => {
    const t = trams.find((tr) => !x.mes || x.mes <= tr.mes);
    if (!t) { pend += x.h; return; }
    const ps = faPers(x.p), a = t.per.get(ps.k) || { ...ps, h: 0 }; a.h += x.h; t.per.set(ps.k, a); t.h += x.h;
  });
  const per = new Map(); let q = 0, h = 0;
  trams.forEach((t) => {
    if (!(t.h > 0)) return; // execució sense hores (subcontractada o sense parts): no compta
    q += t.q; h += t.h;
    t.per.forEach((a) => { const b = per.get(a.k) || { k: a.k, nom: a.nom, cat: a.cat, h: 0, q: 0 }; b.h += a.h; b.q += t.q * a.h / t.h; per.set(a.k, b); });
  });
  return { q, h, pend, per, hTot: sum(hs, (x) => x.h) };
}
function faRendiments(oid) {
  const g = new Map();
  faItems().filter((x) => !oid || x.p.obraId === oid).forEach(({ mk, p }) => {
    const t = faTipus(p); if (!t || (t.unitat && p.unitat && t.unitat !== p.unitat)) return;
    const r = faPartida(p); if (!r.hTot) return;
    const a = g.get(t.nom) || { t, q: 0, h: 0, pend: 0, ps: [], per: new Map(), obres: new Set() };
    a.q += r.q; a.h += r.h; a.pend += r.pend; a.ps.push({ mk, p, r }); if (r.h) a.obres.add(p.obraId);
    r.per.forEach((b) => { const c = a.per.get(b.k) || { ...b, h: 0, q: 0, obres: new Set() }; c.h += b.h; c.q += b.q; c.obres.add(p.obraId); a.per.set(b.k, c); });
    g.set(t.nom, a);
  });
  return faPlants().map((t) => g.get(t.nom)).filter(Boolean);
}
const faRendReal = (nom) => { const a = faRendiments('').find((x) => x.t.nom === nom); return a && a.h >= 16 ? faRend(a.q, a.h) : null; };

/* ---------- Biblioteca de preus ---------- */
const faAny = (p) => { const o = obra(p.obraId) || {}; return String(o.inici || o.adjudicacio || p.actualitzat || '').slice(0, 4); };
function faSubPreu(p) { // preu adjudicat a la subcontracta, dels comparatius
  for (const c of S.ofertes) {
    if (!Array.isArray(c.linies) || !c.adj) continue;
    const l = c.linies.find((x) => x.pid === p.id), pv = c.prov && c.prov.find((x) => x.id === c.adj);
    if (l && pv) { const v = cpVal((pv.pr || {})[l.id]); if (v.n != null) return { v: v.n, c }; }
  }
  return null;
}
function faPreuFila({ mk, p }) {
  const ex = +p.executat || 0, cr = costRealDe(p), sub = faSubPreu(p);
  return { mk, p, am: +p.amidament || 0, pv: +p.preuVenda || 0, cu: +p.costUnit || 0, cr: ex > 0 && cr > 0 ? cr / ex : null, sub: sub ? sub.v : null, any: faAny(p) };
}
function faStats(fs, k) {
  const v = fs.filter((f) => f[k] != null && f[k] > 0); if (!v.length) return null;
  const w = sum(v, (f) => f.am || 1), xs = v.map((f) => f[k]);
  const ult = v.slice().sort((a, b) => String(b.any).localeCompare(String(a.any)))[0];
  return { n: v.length, mitj: sum(v, (f) => f[k] * (f.am || 1)) / w, min: Math.min(...xs), max: Math.max(...xs), ult: ult[k] };
}
function faBiblio() {
  const g = new Map();
  faItems().forEach((x) => { const t = faTipus(x.p); if (!t || (t.unitat && x.p.unitat && t.unitat !== x.p.unitat)) return; const a = g.get(t.nom) || []; a.push(faPreuFila(x)); g.set(t.nom, a); });
  return faPlants().map((t) => ({ t, fs: g.get(t.nom) || [] }));
}
const faPreuVenda = (nom) => { const b = faBiblio().find((x) => x.t.nom === nom); const s = b && faStats(b.fs, 'pv'); return s ? s.mitj : null; };
/* Cost hora de la mà d'obra directa: el dels parts dels últims 12 mesos, si no el de la configuració */
function faCostHora() {
  if (+faCfg().costHora > 0) return +faCfg().costHora;
  const d = new Date(); d.setFullYear(d.getFullYear() - 1); const des = d.toISOString().slice(0, 10);
  const ps = S.parts.filter((p) => p.data >= des && +p.hores > 0 && +p.preuHora > 0 && (typeof natPart !== 'function' || natPart(p) === 'Directe'));
  const h = sum(ps, (p) => +p.hores); return h ? sum(ps, (p) => +p.hores * +p.preuHora) / h : 25;
}
const faCostUnit = (t) => { const rr = faRendReal(t.nom), r = rr || +t.rend; return r2((r > 0 ? faCostHora() / r : 0) + (+t.mat || 0)); };

/* ---------- Navegació i pantalla ---------- */
navAfegeix('Estudis', ['facanes', 'Façanes', 'M3 21h18M5 21V5h14v16M9 9h2M13 9h2M9 13h2M13 13h2M9 17h6'], 'ofertes');
DEPT.facanes = 'Estudis';
(() => { const s = document.createElement('style'); s.textContent = '.fa-tabs{display:flex;gap:6px;margin:0 0 14px;flex-wrap:wrap}.fa-tabs .btn[aria-pressed=true]{background:var(--ink);color:var(--surface);border-color:var(--ink)}.fa-sub td{background:var(--sunk);font-size:12.5px}.fa-pt input,.fa-pt select{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:5px;padding:5px 7px;font:inherit;width:100%;box-sizing:border-box;min-width:0}.fa-pt td{padding:4px}.fa-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.fa-bar select,.fa-bar input{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:5px;padding:7px 10px;font:inherit}'; document.head.append(s); })();
const _routeFa = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return h === 'facanes' ? { v: h } : _routeFa(); };
const _viewFa = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'facanes') return _viewFa(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  const tabs = [['rend', 'Rendiments reals'], ['preus', 'Preus unitaris'], ['plant', 'Plantilles de partides']];
  return `<div class="head"><div><div class="eyebrow">Estudis</div><h1>Façanes</h1></div></div>
  <div class="fa-tabs" role="group" aria-label="Apartat">${tabs.map(([k, l]) => `<button class="btn sm" data-act="faTab" data-k="${k}" aria-pressed="${FA.tab === k}">${l}</button>`).join('')}</div>
  ${FA.tab === 'rend' ? faRendHtml() : FA.tab === 'preus' ? faPreusHtml() : faPlantHtml()}`;
};
const faObraSel = () => `<select id="fa-obra" aria-label="Obra"><option value="">Totes les obres</option>${S.obres.slice().sort((a, b) => String(b.codi).localeCompare(String(a.codi))).map((o) => `<option value="${esc(o.id)}" ${o.id === FA.obra ? 'selected' : ''}>${esc(o.codi + ' ' + o.nom)}</option>`).join('')}</select>`;
function faRendHtml() {
  const gs = faRendiments(FA.obra);
  const files = gs.map((a) => {
    const rr = faRend(a.q, a.h), pr = +a.t.rend || null, ob = FA.obert === a.t.nom, u = esc(a.t.unitat || 'ud');
    const dif = rr && pr ? (rr / pr - 1) * 100 : null;
    let h = `<tr data-act="faObre" data-k="${esc(a.t.nom)}" style="cursor:pointer"><td class="t-main">${ob ? '▾' : '▸'} ${esc(a.t.nom)}</td><td class="num">${fmtN(a.q)} ${u}</td><td class="num">${fmtN(a.h, 1)}</td><td class="num"><b>${fmtR(rr)}</b> ${u}/h</td><td class="num">${pr ? fmtR(pr) + ' ' + u + '/h' : '—'}</td><td class="num" style="color:${dif == null ? 'inherit' : dif < -5 ? 'var(--bad)' : dif > 5 ? 'var(--ok)' : 'inherit'}">${dif == null ? '—' : (dif > 0 ? '+' : '') + fmtN(dif, 0) + '%'}</td><td class="num">${a.obres.size}</td><td class="num">${a.pend ? fmtN(a.pend, 1) + ' h' : '—'}</td></tr>`;
    if (ob) {
      const per = [...a.per.values()].sort((x, y) => (faRend(y.q, y.h) || 0) - (faRend(x.q, x.h) || 0));
      h += `<tr class="fa-sub"><td colspan="8"><b>Per oficial</b>${per.length ? `<div class="tw" style="margin:6px 0 10px"><table><thead><tr><th>Persona</th><th>Categoria</th><th class="num">Hores</th><th class="num">Executat atribuït</th><th class="num">Rendiment</th><th class="num">Obres</th></tr></thead><tbody>${per.map((b) => `<tr><td class="t-main">${esc(b.nom)}${b.h < 16 ? ' <span class="small">(poques hores)</span>' : ''}</td><td>${esc(b.cat)}</td><td class="num">${fmtN(b.h, 1)}</td><td class="num">${fmtN(b.q)} ${u}</td><td class="num"><b>${fmtR(faRend(b.q, b.h))}</b> ${u}/h</td><td class="num">${b.obres.size}</td></tr>`).join('')}</tbody></table></div>` : '<div class="small">Encara no hi ha cap tram de producció mesurat amb hores.</div>'}
      <b>Per partida</b><div class="tw" style="margin-top:6px"><table><thead><tr><th>Obra</th><th>Partida</th><th class="num">Hores</th><th class="num">Executat amb hores</th><th class="num">Rendiment</th><th class="num">Pendent de mesurar</th></tr></thead><tbody>${a.ps.map(({ mk, p, r }) => `<tr data-act="edit" data-mk="${mk}" data-id="${esc(p.id)}"><td>${esc((obra(p.obraId) || {}).codi || '')}</td><td class="t-main">${esc(p.codi || '')} · ${esc(String(p.descripcio || '').slice(0, 70))}</td><td class="num">${fmtN(r.h, 1)}</td><td class="num">${fmtN(r.q)} ${u}</td><td class="num">${fmtR(faRend(r.q, r.h))}</td><td class="num">${r.pend ? fmtN(r.pend, 1) + ' h' : '—'}</td></tr>`).join('')}</tbody></table></div>
      ${CANWRITE && rr && a.h >= 16 ? `<div style="margin-top:8px"><button class="btn sm" data-act="faAplica" data-k="${esc(a.t.nom)}" data-v="${r2(rr)}">Posa ${fmtR(rr)} ${u}/h com a rendiment de la plantilla</button></div>` : ''}</td></tr>`;
    }
    return h;
  }).join('');
  return `<div class="fa-bar">${faObraSel()}<span class="small">Rendiment = executat ÷ hores directes dels parts imputats a la partida. Quan hi treballen diversos oficials, el que s'executa es reparteix segons les hores de cadascun.</span></div>
  ${gs.length ? `<div class="tw"><table><thead><tr><th>Tipus de feina</th><th class="num">Executat amb hores</th><th class="num">Hores</th><th class="num">Rendiment real</th><th class="num">Previst (plantilla)</th><th class="num">Diferència</th><th class="num">Obres</th><th class="num">Hores pendents de mesurar</th></tr></thead><tbody>${files}</tbody></table></div>`
    : `<div class="empty"><b>Encara no hi ha rendiments</b>Calen parts de treball imputats a partides de façana (repicat, fons, estucat…) i la producció mensual de cada partida. Imputa les hores des del part («Imputació a partides») o importa-les de RèCOP, i entra l'execució a «Producció».</div>`}
  <div class="small" style="margin-top:8px">Les hores posteriors a l'última producció entrada queden pendents de mesurar i no compten. L'execució dels mesos sense hores (subcontractada, per exemple) tampoc. Cost hora directe actual: ${fmtM(faCostHora())}/h.</div>`;
}
function faPreusHtml() {
  const q = faNorm(FA.q).trim();
  let bs = faBiblio();
  if (q) bs = [{ t: { nom: `Cerca: «${FA.q}»`, unitat: '' }, fs: faItems().filter((x) => faNorm(x.p.descripcio + ' ' + x.p.codi).includes(q)).map(faPreuFila) }];
  const st = (s) => (s ? `<b>${MF2.format(s.mitj)}</b><span class="l2 small" style="display:block">${MF2.format(s.min)} – ${MF2.format(s.max)} · ${s.n}</span>` : '<span class="muted">—</span>');
  const files = bs.map(({ t, fs }) => {
    const ob = FA.obert === t.nom || !!q, u = esc(t.unitat || '');
    let h = `<tr data-act="faObre" data-k="${esc(t.nom)}" style="cursor:pointer"><td class="t-main">${q ? '' : ob ? '▾ ' : '▸ '}${esc(t.nom)} <span class="small">${u ? '€/' + u : ''}</span></td><td class="num">${fs.length}</td><td class="num">${st(faStats(fs, 'pv'))}</td><td class="num">${st(faStats(fs, 'cu'))}</td><td class="num">${st(faStats(fs, 'cr'))}</td><td class="num">${st(faStats(fs, 'sub'))}</td></tr>`;
    if (ob && fs.length) h += `<tr class="fa-sub"><td colspan="6"><div class="tw"><table><thead><tr><th>Any</th><th>Obra</th><th>Partida</th><th class="num">Amidament</th><th class="num">Venda</th><th class="num">Cost previst</th><th class="num">Cost real</th><th class="num">Subcontracta</th></tr></thead><tbody>${fs.slice().sort((a, b) => String(b.any).localeCompare(String(a.any))).map((f) => `<tr data-act="edit" data-mk="${f.mk}" data-id="${esc(f.p.id)}"><td>${esc(f.any || '—')}</td><td>${esc((obra(f.p.obraId) || {}).codi || '')}</td><td class="t-main">${esc(f.p.codi || '')} · ${esc(String(f.p.descripcio || '').slice(0, 80))}</td><td class="num">${fmtAm(f.am)} ${esc(f.p.unitat || '')}</td><td class="num">${f.pv ? MF2.format(f.pv) : '—'}</td><td class="num">${f.cu ? MF2.format(f.cu) : '—'}</td><td class="num">${f.cr ? MF2.format(f.cr) : '—'}</td><td class="num">${f.sub ? MF2.format(f.sub) : '—'}</td></tr>`).join('')}</tbody></table></div></td></tr>`;
    return h;
  }).join('');
  return `<div class="fa-bar"><input id="fa-q" type="search" placeholder="Cerca qualsevol partida de l'historial (aplacat, impermeabilització…)" value="${esc(FA.q)}" style="flex:1;min-width:220px"><span class="small">Mitjana ponderada per amidament · interval mínim – màxim · nombre de partides.</span></div>
  <div class="tw"><table><thead><tr><th>Tipus de feina</th><th class="num">Partides</th><th class="num">Preu de venda</th><th class="num">Cost previst</th><th class="num">Cost real</th><th class="num">Subcontracta adjudicada</th></tr></thead><tbody>${files || '<tr><td class="empty" colspan="6">Cap partida.</td></tr>'}</tbody></table></div>
  <div class="small" style="margin-top:8px">Surt de les partides i contradictòries aprovades de totes les obres. Cost real = factures i parts imputats + altres costos, dividit per l'executat. Subcontracta = preu del proveïdor adjudicat al comparatiu de la partida.</div>`;
}
function faPlantHtml() {
  const ps = FA.edit || faPlants(), ro = CANWRITE ? '' : 'disabled';
  return `<div class="small" style="margin-bottom:10px">Plantilles per crear partides de façana d'una obra en un minut (a la pestanya <b>Partides</b> de l'obra, prem «Des de plantilla»). El rendiment previst, el material i el cost hora calculen el cost previst; el preu de venda es proposa amb la mitjana de l'historial. Les paraules clau reconeixen les partides antigues o importades.</div>
  <div class="fa-bar"><label class="small">Cost hora directe (€/h) <input id="fa-ch" inputmode="decimal" style="width:90px" value="${+faCfg().costHora > 0 ? esc(fmtN(faCfg().costHora)) : ''}" placeholder="${esc(fmtN(faCostHora()))}" ${ro}></label><span class="small">Buit = mitjana dels parts dels últims 12 mesos.</span></div>
  <div class="tw"><table class="fa-pt"><thead><tr><th style="width:12%">Nom</th><th style="width:7%">Codi</th><th style="width:13%">Capítol</th><th>Descripció</th><th style="width:6%">Ut</th><th style="width:8%" class="num">Rend. (ut/h)</th><th style="width:8%" class="num">Material (€/ut)</th><th style="width:14%">Paraules clau</th><th></th></tr></thead><tbody>
  ${ps.map((t, i) => `<tr data-fa="${i}"><td><input data-fk="nom" value="${esc(t.nom)}" ${ro}></td><td><input data-fk="codi" value="${esc(t.codi || '')}" ${ro}></td><td><input data-fk="capitol" value="${esc(t.capitol || '')}" list="fa-caps" ${ro}></td><td><input data-fk="descripcio" value="${esc(t.descripcio || '')}" ${ro}></td><td><select data-fk="unitat" ${ro}>${UNITATS.map((u) => `<option ${u === t.unitat ? 'selected' : ''}>${u}</option>`).join('')}</select></td><td><input data-fk="rend" inputmode="decimal" class="num" value="${+t.rend ? esc(fmtN(t.rend)) : ''}" ${ro}></td><td><input data-fk="mat" inputmode="decimal" value="${+t.mat ? esc(fmtN(t.mat)) : ''}" ${ro}></td><td><input data-fk="claus" value="${esc(t.claus || '')}" ${ro}></td><td>${CANWRITE ? `<button class="btn sm" data-act="faTreu" data-i="${i}" aria-label="Treu la plantilla">×</button>` : ''}</td></tr>`).join('')}
  </tbody></table></div><datalist id="fa-caps">${CAPITOLS.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
  ${CANWRITE ? `<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-act="faNova">+ Plantilla</button><button class="btn sm" data-act="faDefecte">Torna a les plantilles inicials</button><span class="sp" style="flex:1"></span><button class="btn pri" data-act="faDesa">Desa les plantilles</button></div>` : ''}`;
}
function faLlegeixPlant() {
  return [...document.querySelectorAll('tr[data-fa]')].map((tr) => { const o = {}; tr.querySelectorAll('[data-fk]').forEach((el) => { o[el.dataset.fk] = ['rend', 'mat'].includes(el.dataset.fk) ? (el.value.trim() ? nv(el.value) : 0) : el.value.trim(); }); return o; });
}
async function faDesaCfg(canvis) { const { id, ...r } = faCfg(); await save('config', 'facanes', { ...r, ...canvis }); }

/* ---------- Crear partides des de plantilla ---------- */
function faObreNoves(oid) {
  const ps = faPlants();
  drawer(`Partides de façana · ${obraTxt(oid)}`, `<div class="small">Marca les feines de l'obra i posa'n l'amidament. Cost previst = cost hora (${fmtM(faCostHora())}/h) ÷ rendiment (real si n'hi ha prou dades; si no, el de la plantilla) + material. Preu de venda = mitjana de l'historial. Tot es pot canviar.</div>
  <div class="tw"><table class="fa-pt"><thead><tr><th></th><th>Feina</th><th class="num">Amidament</th><th>Ut</th><th class="num">Cost previst</th><th class="num">Preu venda</th></tr></thead><tbody>
  ${ps.map((t, i) => { const pv = faPreuVenda(t.nom), cu = faCostUnit(t), rr = faRendReal(t.nom); return `<tr data-fn="${i}"><td><input type="checkbox" data-fn-k="si" aria-label="Afegeix ${esc(t.nom)}"></td><td><b>${esc(t.nom)}</b><div class="small">${rr ? `rendiment real ${fmtR(rr)}` : +t.rend ? `rendiment previst ${fmtR(+t.rend)}` : 'sense rendiment'}${+t.rend || rr ? ' ' + esc(t.unitat) + '/h' : ''}</div></td><td><input data-fn-k="am" inputmode="decimal" style="width:90px"></td><td>${esc(t.unitat)}</td><td><input data-fn-k="cu" inputmode="decimal" style="width:80px" value="${cu ? esc(fmtN(cu)) : ''}"></td><td><input data-fn-k="pv" inputmode="decimal" style="width:80px" value="${pv ? esc(fmtN(r2(pv))) : ''}"></td></tr>`; }).join('')}
  </tbody></table></div>`, `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="faCrea" data-id="${esc(oid)}">Crea les partides</button>`);
  document.querySelectorAll('[data-fn-k=am]').forEach((el) => el.addEventListener('input', () => { const c = el.closest('tr').querySelector('[data-fn-k=si]'); if (el.value.trim()) c.checked = true; }));
}
async function faCrea(oid, b) {
  const ps = faPlants(), sel = [...document.querySelectorAll('tr[data-fn]')].filter((tr) => tr.querySelector('[data-fn-k=si]').checked);
  if (!sel.length) { toast('Marca almenys una feina.'); return; }
  const usats = new Set(S.partides.filter((p) => p.obraId === oid).map((p) => String(p.codi))), n0 = Math.max(0, ...S.partides.filter((p) => p.obraId === oid).map((p) => +p.ordre || 0));
  b.disabled = true; let n = 0;
  try {
    for (const tr of sel) {
      const t = ps[+tr.dataset.fn], v = (k) => { const s = tr.querySelector(`[data-fn-k=${k}]`).value.trim(); return s ? nv(s) : null; };
      let j = 1, codi; do { codi = `${t.codi || 'FA'}.${String(j++).padStart(2, '0')}`; } while (usats.has(codi)); usats.add(codi);
      await save('partides', newId('pa'), { obraId: oid, codi, capitol: t.capitol || '', descripcio: t.descripcio || t.nom, unitat: t.unitat, amidament: v('am'), preuVenda: v('pv'), costUnit: v('cu'), executat: 0, plantilla: t.nom, ordre: n0 + ++n });
    }
  } catch (e) { b.disabled = false; toast(`S'ha aturat: creades ${n} de ${sel.length}.`); return; }
  closeDrawer(); toast(`${n} partides creades.`); logA(`Partides de façana des de plantilla: ${n} a ${obraTxt(oid)}`); paint();
}
const _listFa = listHtml;
listHtml = function (mk, fo) {
  const h = _listFa(mk, fo);
  return mk === 'partides' && fo && CANWRITE ? h.replace('<button class="btn sm" data-act="import"', `<button class="btn sm" data-act="faNoves" data-id="${esc(fo)}">Des de plantilla</button><button class="btn sm" data-act="import"`) : h;
};

/* ---------- Fitxa de la partida: tipus de feina i rendiment ---------- */
(() => { for (const mk of ['partides', 'modificats']) { const c = M[mk].camps, i = c.findIndex((f) => f.k === 'unitat'); c.splice(i, 0, { k: 'plantilla', l: 'Tipus de feina de façana (— = segons la descripció)', tp: 'sel', o: [''] }); } })();
const _openFa = openForm;
openForm = function (mk, id, def) {
  if (mk === 'partides' || mk === 'modificats') M[mk].camps.find((f) => f.k === 'plantilla').o = ['', ...faPlants().map((t) => t.nom)];
  _openFa(mk, id, def);
  if ((mk === 'partides' || mk === 'modificats') && id) {
    const p = S[mk].find((x) => x.id === id), b = $('#drawerHost .body'); if (!p || !b) return;
    const t = faTipus(p), r = faPartida(p); if (!r.hTot && !t) return;
    const u = esc(p.unitat || 'ud'), rr = faRend(r.q, r.h);
    b.insertAdjacentHTML('beforeend', `<div><b>Rendiment</b><div class="small" style="margin:2px 0 6px">${t ? `Tipus de feina: <b>${esc(t.nom)}</b>${p.plantilla ? '' : ' (per la descripció)'} · ` : ''}${r.hTot ? `${fmtN(r.hTot, 1)} h directes imputades · rendiment real <b>${fmtR(rr)} ${u}/h</b>${r.pend ? ` · ${fmtN(r.pend, 1)} h pendents de mesurar` : ''}` : 'Encara no hi ha hores imputades.'}${+p.horesUnit > 0 ? ` · pressupost ${fmtR(1 / +p.horesUnit)} ${u}/h` : t && +t.rend ? ` · previst ${fmtR(+t.rend)} ${u}/h` : ''}</div></div>`);
  }
};

/* ---------- Esdeveniments ---------- */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'faTab') { FA.tab = a.dataset.k; FA.obert = ''; FA.edit = null; paint(); }
  else if (t === 'faObre') { FA.obert = FA.obert === a.dataset.k ? '' : a.dataset.k; paint(); }
  else if (t === 'faNoves') faObreNoves(a.dataset.id);
  else if (t === 'faCrea') faCrea(a.dataset.id, a);
  else if (t === 'faNova') { FA.edit = faLlegeixPlant(); FA.edit.push({ nom: '', codi: '', capitol: '', descripcio: '', unitat: 'm²', rend: 0, mat: 0, claus: '' }); paint(); }
  else if (t === 'faTreu') { FA.edit = faLlegeixPlant(); FA.edit.splice(+a.dataset.i, 1); paint(); }
  else if (t === 'faDefecte') { FA.edit = FA_DEF.map((x) => ({ ...x })); paint(); toast('Plantilles inicials carregades. Desa-les per conservar-les.'); }
  else if (t === 'faDesa') {
    const l = faLlegeixPlant().filter((x) => x.nom);
    if (new Set(l.map((x) => x.nom)).size !== l.length) { toast('Hi ha dues plantilles amb el mateix nom.'); return; }
    const ch = ($('#fa-ch') || {}).value || '';
    try { await faDesaCfg({ plantilles: l, costHora: ch.trim() ? nv(ch) : null }); } catch (x) { return; }
    FA.edit = null; toast('Plantilles desades.'); paint();
  } else if (t === 'faAplica') {
    const l = faPlants().map((x) => (x.nom === a.dataset.k ? { ...x, rend: +a.dataset.v } : x));
    try { await faDesaCfg({ plantilles: l }); } catch (x) { return; }
    toast(`Rendiment de «${a.dataset.k}» actualitzat.`); paint();
  }
});
document.addEventListener('change', (e) => { if (e.target.id === 'fa-obra') { FA.obra = e.target.value; paint(); } });
let faQT; document.addEventListener('input', (e) => { if (e.target.id === 'fa-q') { clearTimeout(faQT); const v = e.target.value; faQT = setTimeout(() => { FA.q = v; paint(); const i = $('#fa-q'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 350); } });
document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest('tr[data-fa]')) FA.edit = faLlegeixPlant(); });
