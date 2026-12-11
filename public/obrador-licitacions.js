/* Licitacions (departament d'Estudis): espai de treball de cada licitació.
   Fitxa ampliada (expedient, òrgan, PBL, terminis, criteris), llista de sobres A/B/C, simulador de baixa amb el cost de l'estudi,
   resultat de l'adjudicació i competència apresa de l'històric propi, avisos de terminis al tauler i esborrany de memòria tècnica.
   Tot es desa dins del mateix registre de la licitació (col·lecció oportunitats): no cal cap canvi a la base de dades. */

/* ---------- Fitxa ampliada ---------- */
const LIC_ESTATS = ['Detectada', 'En estudi', 'Ofertada', 'Adjudicada', 'Perduda', 'Desestimada'];
Object.assign(TONE, { Desestimada: 'neu' });
(() => {
  const t = (k, l, x) => ({ k, l, tp: 'text', ...(x || {}) }), sep = (l) => ({ k: '_' + l, l, tp: 'sep' });
  M.oportunitats.s = 'licitació';
  M.oportunitats.camps = [
    t('nom', 'Licitació / projecte', { req: 1, w: 1 }), t('expedient', 'Núm. d\'expedient'), t('organ', 'Òrgan de contractació', { ph: 'Ajuntament de…' }),
    t('client', 'Client / promotor'), { k: 'tipus', l: 'Tipologia', tp: 'sel', o: ['Obra nova residencial', 'Rehabilitació', 'Façanes', 'Industrial', 'Equipament públic', 'Obra civil'] },
    { k: 'estat', l: 'Estat', tp: 'sel', o: LIC_ESTATS }, t('enllac', 'Enllaç a la plataforma de contractació', { w: 1, ph: 'https://contractaciopublica.cat/…' }),
    sep('Imports i terminis'),
    { k: 'pbl', l: 'Pressupost base de licitació (sense IVA)', tp: 'money' }, { k: 'import', l: 'Import ofertat (sense IVA)', tp: 'money' },
    { k: 'probabilitat', l: 'Probabilitat (%)', tp: 'pct' }, { k: 'terminiMesos', l: "Termini d'execució (mesos)", tp: 'num' },
    { k: 'consultes', l: 'Límit de consultes', tp: 'date' }, { k: 'presentacio', l: 'Data de presentació', tp: 'date' }, { k: 'obertura', l: 'Obertura de sobres', tp: 'date' },
    t('classificacio', 'Classificació o solvència exigida', { ph: 'C-2-3 o volum anual…' }), t('garantia', 'Garanties', { ph: 'Definitiva 5%' }),
    { k: 'pesPreu', l: 'Pes del preu (punts)', tp: 'num' }, { k: 'pesTecnic', l: 'Pes del judici de valor (punts)', tp: 'num' },
    sep('Resultat'),
    t('adjudicatari', 'Empresa adjudicatària'), { k: 'baixaAdj', l: 'Baixa guanyadora (%)', tp: 'pct' }, { k: 'baixaNostra', l: 'La nostra baixa (%)', tp: 'pct' },
    { k: 'licitadors', l: 'Empreses presentades', tp: 'num' }, { k: 'posicio', l: 'La nostra posició', tp: 'num' },
    { k: 'notes', l: 'Notes', tp: 'area', w: 1 }];
  M.oportunitats.cols = ['nom', 'organ', { l: 'Presentació', f: (o) => licTermini(o) }, 'pbl', 'import', { l: 'Sobres', f: (o) => licSobresTxt(o) }, 'estat'];
})();
const _fieldLic = fieldHtml;
fieldHtml = function (f, v) { return f.tp === 'sep' ? `<div class="fld w" style="margin-top:6px;border-top:1px solid var(--line);padding-top:10px"><b>${esc(f.l)}</b></div>` : _fieldLic(f, v); };

/* ---------- Càlculs ---------- */
const licDies = (d) => (d ? Math.round((new Date(d + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5) : null);
const licOberta = (l) => ['Detectada', 'En estudi'].includes(l.estat || 'Detectada');
function licTermini(l) {
  if (!l.presentacio) return '<span class="muted">—</span>';
  const n = licDies(l.presentacio), s = fmtD(l.presentacio);
  if (!licOberta(l) || n == null) return s;
  const c = n < 0 ? 'var(--bad)' : n <= 7 ? 'var(--warn)' : 'var(--muted)';
  return `${s}<span class="l2" style="display:block;font-size:12px;color:${c}">${n < 0 ? 'fora de termini' : n === 0 ? 'avui' : `falten ${n} dies`}</span>`;
}
const SOBRES = {
  A: ['Documentació administrativa', ['DEUC o declaració responsable', 'Classificació o solvència econòmica', 'Solvència tècnica: certificats de bona execució', 'Inscripció al RELI o ROLECE', "Compromís d'adscripció de mitjans", 'Declaració de grup empresarial', 'Subcontractació prevista', 'Garantia provisional (si es demana)']],
  B: ['Criteris de judici de valor', ['Memòria tècnica i constructiva', 'Programa de treballs (Gantt)', 'Pla de qualitat', 'Gestió ambiental i de residus', 'Seguretat i salut a l\'obra', 'Revisió del projecte i amidaments']],
  C: ['Criteris automàtics', ['Oferta econòmica amb el model del plec', 'Reducció de termini', 'Ampliació del termini de garantia', 'Altres criteris automàtics']],
};
const licSobres = (l) => (Array.isArray(l.sobres) ? l.sobres : Object.entries(SOBRES).flatMap(([s, [, its]]) => its.map((t) => ({ s, t, fet: false }))));
function licSobresTxt(l) { const a = licSobres(l), f = a.filter((x) => x.fet).length; if (!Array.isArray(l.sobres)) return '<span class="muted">—</span>'; return `<span class="mono" style="color:${f === a.length ? 'var(--ok)' : 'inherit'}">${f}/${a.length}</span>`; }
const licEstudi = (l) => S.estudis.find((e) => e.oportunitatId === l.id && Array.isArray(e.partides));
const licCost = (l) => { const e = licEstudi(l); if (!e || typeof estResum !== 'function') return null; const r = estResum(e); return isFinite(r.total) && r.total > 0 ? { total: r.total, venda: r.venda, e } : null; };
const licBaixaGuany = (l) => (l.estat === 'Adjudicada' ? (l.baixaAdj ?? l.baixaNostra) : l.baixaAdj);
const nomNet = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.,]/g, '').replace(/ (sl|sa|slu|sau)$/, '');

/* Competència: només amb els resultats que s'han entrat a cada licitació */
function licComp() {
  const res = S.oportunitats.filter((l) => ['Adjudicada', 'Perduda'].includes(l.estat)), org = {}, cmp = {};
  res.forEach((l) => {
    const k = String(l.organ || l.client || 'Sense òrgan').trim(), g = org[k] || (org[k] = { k, n: 0, guany: 0, baixes: [], adj: {} });
    g.n++; if (l.estat === 'Adjudicada') g.guany++;
    const b = licBaixaGuany(l); if (b != null && b !== '') g.baixes.push(+b);
    if (l.estat === 'Perduda' && l.adjudicatari) {
      const n = nomNet(l.adjudicatari); g.adj[n] = (g.adj[n] || 0) + 1;
      const c = cmp[n] || (cmp[n] = { nom: String(l.adjudicatari).trim(), n: 0, baixes: [], organs: new Set() }); c.n++; c.organs.add(k); if (l.baixaAdj != null && l.baixaAdj !== '') c.baixes.push(+l.baixaAdj);
    }
  });
  return { res, org: Object.values(org).sort((a, b) => b.n - a.n), cmp: Object.values(cmp).sort((a, b) => b.n - a.n) };
}
const mitjana = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/* ---------- Rutes ---------- */
navAfegeix('Estudis', ['competencia', 'Competència', 'M4 20V10M10 20V4M16 20v-8M22 20H2'], 'banc');
DEPT.competencia = 'Estudis';
const _routeLic = route;
route = function () {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('lic-')) return { v: 'lic', id: h.slice(4) };
  if (h === 'competencia') return { v: 'competencia' };
  return _routeLic();
};
const _navLic = navHtml;
navHtml = function (r) { return _navLic(r.v === 'lic' ? { v: 'oportunitats' } : r); };
const _viewLic = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'lic' && r.v !== 'competencia') return _viewLic(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  return r.v === 'lic' ? licHtml(r.id) : compHtml();
};
/* Llista: accés a la competència i als portals públics */
const _listLic = listPage;
listPage = function (mk) {
  const h = _listLic(mk); if (mk !== 'oportunitats') return h;
  const extra = `<a class="btn" href="https://contractaciopublica.cat/ca/cerca-avancada" target="_blank" rel="noopener">Cerca a la PSCP</a><a class="btn" href="https://contrataciondelestado.es/wps/portal/licitaciones" target="_blank" rel="noopener">Cerca a la PLACSP</a><a class="btn" href="#competencia">Competència</a>`;
  return h.replace('<span class="sp"></span>', '<span class="sp"></span>' + extra);
};
/* Obrir una licitació porta al seu espai; «Edita les dades» obre el formulari */
let LIC_FORM = false;
const _openLic = openForm;
openForm = function (mk, id, def) {
  if (mk === 'oportunitats' && id && !LIC_FORM && S.oportunitats.some((x) => x.id === id)) { location.hash = 'lic-' + id; return; }
  LIC_FORM = false; _openLic(mk, id, def);
};

/* ---------- Espai de la licitació ---------- */
const LS = { id: null, cost: '', pbl: '', obj: 6, crit: null };
function licHtml(id) {
  const l = S.oportunitats.find((x) => x.id === id);
  if (!l) return '<div class="empty"><b>No s\'ha trobat la licitació</b><div><a class="btn" href="#oportunitats">Torna a Licitacions</a></div></div>';
  if (LS.id !== id) Object.assign(LS, { id, cost: '', pbl: '', obj: 6, crit: null });
  const sob = licSobres(l), fets = sob.filter((x) => x.fet).length, n = licDies(l.presentacio), est = licEstudi(l), ce = licCost(l);
  const pbl = +l.pbl || 0, baixa = pbl && +l.import ? 1 - l.import / pbl : null;
  const dis = CANWRITE ? '' : 'disabled';
  const sobHtml = Object.entries(SOBRES).map(([s, [nom]]) => {
    const its = sob.map((x, i) => ({ ...x, i })).filter((x) => x.s === s);
    return `<div style="margin-bottom:10px"><div style="font-weight:600;margin:4px 0">Sobre ${s} · ${esc(nom)} <span class="code">${its.filter((x) => x.fet).length}/${its.length}</span></div>
    ${its.map((x) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:4px 0"><input type="checkbox" data-licsob="${x.i}" ${x.fet ? 'checked' : ''} ${dis} style="margin-top:3px"><span style="flex:1;${x.fet ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(x.t)}</span>${CANWRITE && x.propi ? `<button class="btn sm" data-act="licSobTreu" data-i="${x.i}" aria-label="Treu">×</button>` : ''}</label>`).join('')}</div>`;
  }).join('');
  const crit = LS.crit || (LS.crit = JSON.parse(JSON.stringify(l.criteris || [])));
  const ptsJ = sum(crit.filter((c) => c.tipus === 'Judici de valor'), (c) => +c.punts), ptsF = sum(crit.filter((c) => c.tipus !== 'Judici de valor'), (c) => +c.punts);
  const critHtml = crit.length ? `<div class="tw"><table><thead><tr><th>Criteri</th><th>Tipus</th><th class="num">Punts</th><th></th></tr></thead><tbody>${crit.map((c, i) => `<tr style="cursor:default">
    <td><input class="ed txt" data-liccr="${i}" data-k="nom" value="${esc(c.nom || '')}" ${dis} style="width:100%"></td>
    <td><select class="ed txt" data-liccr="${i}" data-k="tipus" ${dis}>${['Judici de valor', 'Fórmula'].map((x) => `<option ${x === c.tipus ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
    <td><input class="ed" data-liccr="${i}" data-k="punts" value="${esc(c.punts ?? '')}" inputmode="decimal" ${dis} style="width:70px;text-align:right"></td>
    <td>${CANWRITE ? `<button class="btn sm" data-act="licCrTreu" data-i="${i}" aria-label="Treu">×</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="small" style="margin-top:6px">Judici de valor: <b>${fmtN(ptsJ, 0)}</b> punts · Fórmula: <b>${fmtN(ptsF, 0)}</b> punts · Total: <b>${fmtN(ptsJ + ptsF, 0)}</b></div>`
    : '<div class="muted">Encara no hi ha criteris. Copia\'ls del plec (PCAP): serveixen per repartir la feina i per muntar l\'índex de la memòria tècnica.</div>';
  const org = String(l.organ || l.client || '').trim(), comp = licComp(), g = comp.org.find((x) => x.k === org);
  const compHtml_ = g ? `<dl class="meta"><dt>Licitacions amb resultat</dt><dd>${g.n} (${g.guany} guanyades)</dd><dt>Baixa guanyadora mitjana</dt><dd class="mono">${g.baixes.length ? fmtN(mitjana(g.baixes)) + '%' : '—'}</dd>
    <dt>Qui hi guanya més</dt><dd>${Object.entries(g.adj).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc((comp.cmp.find((c) => nomNet(c.nom) === k) || {}).nom || k)} (${v})`).join(', ') || '—'}</dd></dl>`
    : `<div class="muted">Encara no hi ha resultats d'aquest òrgan. Quan una licitació s'adjudiqui o es perdi, entra l'adjudicatari i la baixa guanyadora a «Edita les dades»: aquí sortirà qui hi guanya i amb quina baixa.</div>`;
  return `<div class="crumb"><a href="#oportunitats">Licitacions</a> / ${esc(l.expedient || '')}</div>
  <div class="head"><div><div class="eyebrow">Estudis · ${esc(org || 'Licitació')}</div><h1>${esc(l.nom || 'Licitació')}</h1></div>${pill(l.estat)}<span class="sp"></span>
   ${l.enllac && /^https?:\/\//.test(l.enllac) ? `<a class="btn" href="${esc(l.enllac)}" target="_blank" rel="noopener">Obre a la plataforma</a>` : ''}
   ${CANWRITE || est ? `<button class="btn" data-act="esDeLic" data-id="${esc(id)}">${est ? "Obre l'estudi de costos" : 'Crea estudi de costos'}</button>` : ''}
   <button class="btn" data-act="licMemoria" data-id="${esc(id)}">Esborrany de memòria tècnica</button>
   ${CANWRITE ? `<button class="btn pri" data-act="licEdita" data-id="${esc(id)}">Edita les dades</button>` : ''}</div>
  <div class="kpis">
   <div class="kpi"><div class="l">Pressupost de licitació</div><div class="v">${pbl ? fmtM(pbl) : '—'}</div><div class="s">${l.terminiMesos ? `Termini ${fmtN(l.terminiMesos, 0)} mesos` : 'Sense IVA'}${l.classificacio ? ' · ' + esc(l.classificacio) : ''}</div></div>
   <div class="kpi"><div class="l">Import ofertat</div><div class="v">${+l.import ? fmtM(l.import) : '—'}</div><div class="s">${baixa != null ? `Baixa ${fmtN(baixa * 100)}%` : 'Sense oferta'}${ce ? ` · marge ${+l.import ? fmtN((1 - ce.total / l.import) * 100) + '%' : '—'}` : ''}</div></div>
   <div class="kpi"><div class="l">Presentació</div><div class="v">${l.presentacio ? fmtD(l.presentacio) : '—'}</div><div class="s">${n == null ? 'Sense data' : !licOberta(l) ? esc(l.estat) : n < 0 ? 'Fora de termini' : n === 0 ? 'És avui' : `Falten ${n} dies`}${l.consultes ? ` · consultes fins ${fmtD(l.consultes)}` : ''}</div></div>
   <div class="kpi"><div class="l">Sobres</div><div class="v">${fets}/${sob.length}</div><div class="s">${fets === sob.length ? 'Tot preparat' : `Falten ${sob.length - fets} documents`}</div></div>
  </div>
  <div class="grid2"><div class="stack">
   <section class="panel"><h2>Simulador de baixa</h2><div class="pb">
    <div class="fgrid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
     <div class="fld"><label for="ls-pbl">PBL (€)</label><input id="ls-pbl" data-ls="pbl" inputmode="decimal" value="${esc(LS.pbl || (pbl ? String(pbl).replace('.', ',') : ''))}"></div>
     <div class="fld"><label for="ls-cost">Cost previst (€)</label><input id="ls-cost" data-ls="cost" inputmode="decimal" value="${esc(LS.cost || (ce ? String(Math.round(ce.total * 100) / 100).replace('.', ',') : ''))}" placeholder="De l'estudi de costos"></div>
     <div class="fld"><label for="ls-obj">Marge objectiu (%)</label><input id="ls-obj" data-ls="obj" inputmode="decimal" value="${esc(LS.obj)}"></div>
    </div>
    <div class="small" style="margin:4px 0 8px">${ce ? `Cost total de l'estudi <a href="#estudi-${esc(ce.e.id)}">${esc(ce.e.nom || '')}</a>: ${fmtM(ce.total)}.` : 'Sense estudi de costos amb partides: entra el cost a mà o crea l\'estudi.'}</div>
    <div id="ls-out">${licSimHtml(l)}</div></div></section>
   <section class="panel"><h2>Criteris d'adjudicació<span class="sp"></span>${CANWRITE ? `${crit.length ? '' : '<button class="btn sm" data-act="licCrTipics">Criteris típics</button>'}<button class="btn sm" data-act="licCrNou">+ Criteri</button><button class="btn sm pri" data-act="licCrDesa">Desa</button>` : ''}</h2><div class="pb">${critHtml}</div></section>
  </div><div class="stack">
   <section class="panel"><h2>Documentació dels sobres<span class="sp"></span>${CANWRITE ? '<button class="btn sm" data-act="licSobNou">+ Document</button>' : ''}</h2><div class="pb">${sobHtml}<div class="small">Marca cada document quan estigui llest. És la llista habitual: adapta-la al plec amb «+ Document».</div></div></section>
   <section class="panel"><h2>Competència a ${esc(org || 'aquest òrgan')}</h2><div class="pb">${compHtml_}</div></section>
   ${['Adjudicada', 'Perduda'].includes(l.estat) ? `<section class="panel"><h2>Resultat</h2><div class="pb"><dl class="meta"><dt>Adjudicatari</dt><dd>${esc(l.adjudicatari || (l.estat === 'Adjudicada' ? 'Nosaltres' : '—'))}</dd><dt>Baixa guanyadora</dt><dd class="mono">${licBaixaGuany(l) != null && licBaixaGuany(l) !== '' ? fmtN(licBaixaGuany(l)) + '%' : '—'}</dd><dt>La nostra baixa</dt><dd class="mono">${l.baixaNostra != null && l.baixaNostra !== '' ? fmtN(l.baixaNostra) + '%' : '—'}</dd><dt>Posició</dt><dd>${l.posicio ? `${l.posicio}a de ${l.licitadors || '?'}` : '—'}</dd></dl></div></section>` : ''}
  </div></div>`;
}
function licSimHtml(l) {
  const pbl = nv(LS.pbl || String(l.pbl || '')), ce = licCost(l), cost = LS.cost !== '' ? nv(LS.cost) : ce ? ce.total : 0, obj = nv(String(LS.obj)) / 100;
  if (!pbl) return '<div class="muted">Entra el pressupost base de licitació per veure els escenaris.</div>';
  const org = String(l.organ || l.client || '').trim(), comp = licComp(), g = comp.org.find((x) => x.k === org);
  const hist = (g && g.baixes.length >= 3 ? g.baixes : comp.org.flatMap((x) => x.baixes)), mig = g && g.baixes.length ? mitjana(g.baixes) : null;
  const llindar = mig != null ? mig + 10 : null;
  const bMax = cost ? (1 - cost / pbl) * 100 : null, bObj = cost ? (1 - cost / (1 - obj) / pbl) * 100 : null;
  const esc_ = [0, 5, 10, 15, 20, 25]; if (mig != null) esc_.push(Math.round(mig * 100) / 100); if (bObj != null && bObj > 0) esc_.push(Math.round(bObj * 100) / 100);
  const files = [...new Set(esc_)].sort((a, b) => a - b).map((b) => {
    const of = pbl * (1 - b / 100), m = cost ? (of - cost) / of : null, guany = hist.length >= 3 ? hist.filter((x) => x <= b).length : null;
    const av = [m != null && m < 0 ? '<span class="pill t-bad">Pèrdues</span>' : '', llindar != null && b > llindar ? '<span class="pill t-warn">Possible baixa anormal</span>' : '', b === mig ? '<span class="pill t-info">Mitjana guanyadora</span>' : '', b === (bObj != null ? Math.round(bObj * 100) / 100 : null) ? '<span class="pill t-ok">Marge objectiu</span>' : ''].join(' ');
    return `<tr style="cursor:default"><td class="num mono">${fmtN(b)}%</td><td class="num">${fmtM(of)}</td><td class="num" style="color:${m == null ? 'inherit' : m < 0 ? 'var(--bad)' : 'var(--ok)'}">${m == null ? '—' : fmtN(m * 100) + '%'}</td><td class="num mono">${guany == null ? '—' : `${guany}/${hist.length}`}</td><td>${av}${CANWRITE ? ` <button class="btn sm" data-act="licAplica" data-b="${b}" title="Desa aquest import com a import ofertat">Aplica</button>` : ''}</td></tr>`;
  }).join('');
  return `<div class="small" style="margin-bottom:6px">${bMax != null ? `Baixa màxima sense pèrdues: <b>${fmtN(bMax)}%</b>. ` : ''}${bObj != null ? `Baixa amb el marge objectiu: <b>${fmtN(bObj)}%</b>. ` : ''}${mig != null ? `Baixa guanyadora mitjana a l'òrgan: <b>${fmtN(mig)}%</b>.` : ''}</div>
  <div class="tw"><table><thead><tr><th class="num">Baixa</th><th class="num">Oferta</th><th class="num">Marge</th><th class="num" title="Licitacions de l'històric que s'haurien guanyat amb aquesta baixa (només preu)">Històric</th><th></th></tr></thead><tbody>${files}</tbody></table></div>
  <div class="small" style="margin-top:6px">«Històric»: de les licitacions amb resultat${g && g.baixes.length >= 3 ? ' d\'aquest òrgan' : ''}, quantes tenien una baixa guanyadora igual o inferior (només compta el preu). «Possible baixa anormal»: més de 10 punts per sobre de la baixa guanyadora mitjana de l'òrgan; comproveu sempre el criteri del plec.</div>`;
}

/* ---------- Competència ---------- */
function compHtml() {
  const c = licComp(), tot = c.res.length, guany = c.res.filter((l) => l.estat === 'Adjudicada').length;
  const pres = S.oportunitats.filter((l) => ['Ofertada', 'Adjudicada', 'Perduda'].includes(l.estat)).length;
  return `<div class="head"><div><div class="eyebrow">Estudis</div><h1>Competència</h1></div></div>
  <div class="small" style="margin:-4px 0 14px">Es construeix amb els resultats que entreu a cada licitació (adjudicatari, baixa guanyadora i la vostra). Com més resultats, millor és la previsió del simulador de baixa.</div>
  <div class="kpis"><div class="kpi"><div class="l">Licitacions presentades</div><div class="v">${pres}</div><div class="s">${tot} amb resultat</div></div>
   <div class="kpi"><div class="l">Taxa d'èxit</div><div class="v">${tot ? fmtN(guany / tot * 100, 0) + '%' : '—'}</div><div class="s">${guany} guanyades de ${tot}</div></div>
   <div class="kpi"><div class="l">Baixa guanyadora mitjana</div><div class="v">${(() => { const a = c.org.flatMap((x) => x.baixes); return a.length ? fmtN(mitjana(a)) + '%' : '—'; })()}</div><div class="s">Totes les licitacions amb resultat</div></div>
   <div class="kpi"><div class="l">Competidors coneguts</div><div class="v">${c.cmp.length}</div><div class="s">Empreses que us han guanyat</div></div></div>
  <div class="grid2"><section class="panel"><h2>Per òrgan de contractació</h2>${c.org.length ? `<div class="tw"><table><thead><tr><th>Òrgan</th><th class="num">Resultats</th><th class="num">Guanyades</th><th class="num">Baixa guanyadora</th><th>Qui hi guanya</th></tr></thead><tbody>${c.org.map((g) => `<tr style="cursor:default"><td class="t-main">${esc(g.k)}</td><td class="num">${g.n}</td><td class="num">${g.guany}</td><td class="num">${g.baixes.length ? fmtN(mitjana(g.baixes)) + '%' : '—'}</td><td>${Object.entries(g.adj).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${esc((c.cmp.find((x) => nomNet(x.nom) === k) || {}).nom || k)} (${v})`).join(', ') || '—'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Encara no hi ha cap licitació adjudicada o perduda amb resultat.</div>'}</section>
  <section class="panel"><h2>Competidors</h2>${c.cmp.length ? `<div class="tw"><table><thead><tr><th>Empresa</th><th class="num">Ens han guanyat</th><th class="num">Baixa mitjana</th><th>On</th></tr></thead><tbody>${c.cmp.map((x) => `<tr style="cursor:default"><td class="t-main">${esc(x.nom)}</td><td class="num">${x.n}</td><td class="num">${x.baixes.length ? fmtN(mitjana(x.baixes)) + '%' : '—'}</td><td class="small">${esc([...x.organs].join(', '))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Quan perdeu una licitació, entreu qui l\'ha guanyada.</div>'}</section></div>`;
}

/* ---------- Esborrany de memòria tècnica ---------- */
function licMemoria(l) {
  const e = cfgEmp(), emp = e.nom || "L'empresa", crit = (l.criteris || []).filter((c) => c.tipus === 'Judici de valor');
  const caps = S.personal.filter((p) => p.estat !== 'Inactiu' && /cap|encarreg|tècnic/i.test(p.categoria || '')).slice(0, 12);
  const maq = S.actius.filter((a) => a.estat !== 'Baixa' && ['Maquinària', 'Vehicle', 'Mitjans auxiliars'].includes(a.tipus)).slice(0, 20);
  const refs = S.obres.filter((o) => !o.exemple && (!l.tipus || o.tipus === l.tipus) && ['En execució', 'Recepció provisional', 'Tancada'].includes(o.estat)).sort((a, b) => (+b.pressupost || 0) - (+a.pressupost || 0)).slice(0, 8);
  const p = (t) => `<p class="guia">${t}</p>`;
  const caps_ = (crit.length ? crit.map((c) => [c.nom, `${p(`Criteri de ${fmtN(+c.punts || 0, 0)} punts. Responeu punt per punt el que demana el plec i en el mateix ordre; cada afirmació, concreta per a aquesta obra.`)}`]) : [
    ['Coneixement del projecte i de l\'emplaçament', p('Descripció de l\'obra, condicionants de l\'entorn, accessos, serveis afectats i punts crítics detectats a la visita.')],
    ['Procés constructiu', p('Fases, ordre dels treballs, mitjans i solucions per als punts crítics.')],
    ['Programa de treballs', p(`Termini ${l.terminiMesos ? fmtN(l.terminiMesos, 0) + ' mesos' : 'del plec'}. Gantt amb camí crític i rendiments justificats.`)],
    ['Qualitat, medi ambient i seguretat', p('Pla de punts d\'inspecció, gestió de residus i mesures de seguretat específiques de l\'obra.')]]);
  const html = `<!doctype html><html lang="ca"><meta charset="utf-8"><title>Memòria tècnica · ${esc(l.nom || '')}</title>
  <style>body{font:11pt/1.5 Georgia,serif;max-width:780px;margin:30px auto;padding:0 20px;color:#111}h1{font-size:20pt;margin-bottom:0}h2{font-size:14pt;margin-top:28px;border-bottom:1px solid #999}.guia{color:#8a5a00;background:#fff6e0;padding:6px 10px;border-left:3px solid #e8a200;font:10pt/1.4 system-ui,sans-serif}table{border-collapse:collapse;width:100%;font-size:10pt}td,th{border:1px solid #bbb;padding:4px 6px;text-align:left}.no-print{position:sticky;top:0;background:#fff;padding:8px 0}@media print{.no-print,.guia{display:none}}</style>
  <div class="no-print"><button onclick="print()">Imprimeix o desa en PDF</button> <span style="font:10pt system-ui;color:#666">Les notes grogues són guies i no s'imprimeixen. Podeu copiar el text a Word.</span></div>
  <h1>Memòria tècnica</h1><div>${esc(l.nom || '')}${l.expedient ? ' · Exp. ' + esc(l.expedient) : ''}</div><div>${esc(l.organ || l.client || '')}</div><div><b>${esc(emp)}</b>${e.nif ? ' · ' + esc(e.nif) : ''}</div>
  <h2>Índex</h2><ol>${caps_.map(([t]) => `<li>${esc(t)}</li>`).join('')}<li>Mitjans humans</li><li>Mitjans materials</li><li>Obres de referència</li></ol>
  ${caps_.map(([t, g], i) => `<h2>${i + 1}. ${esc(t)}</h2>${g}<p>&nbsp;</p>`).join('')}
  <h2>${caps_.length + 1}. Mitjans humans</h2>${p("Equip adscrit a l'obra. Confirmeu-ne la disponibilitat i adjunteu els CV si el plec ho demana.")}
  ${caps.length ? `<table><tr><th>Nom</th><th>Funció</th></tr>${caps.map((x) => `<tr><td>${esc(x.nom)}</td><td>${esc(x.categoria || '')}</td></tr>`).join('')}</table>` : '<p>—</p>'}
  <h2>${caps_.length + 2}. Mitjans materials</h2>${maq.length ? `<table><tr><th>Codi</th><th>Descripció</th><th>Tipus</th></tr>${maq.map((a) => `<tr><td>${esc(a.codi || '')}</td><td>${esc(a.nom || '')}</td><td>${esc(a.tipus || '')}</td></tr>`).join('')}</table>` : '<p>—</p>'}
  <h2>${caps_.length + 3}. Obres de referència</h2>${p(l.tipus ? `Obres de tipologia «${esc(l.tipus)}».` : 'Obres de l\'empresa.')}
  ${refs.length ? `<table><tr><th>Obra</th><th>Client</th><th>Import</th><th>Estat</th></tr>${refs.map((o) => `<tr><td>${esc(o.nom || '')}</td><td>${esc(o.client || '')}</td><td>${o.pressupost ? fmtM(o.pressupost) : '—'}</td><td>${esc(o.estat || '')}</td></tr>`).join('')}</table>` : '<p>—</p>'}
  </html>`;
  const w = window.open('', '_blank'); if (!w) { toast('El navegador ha bloquejat la finestra nova. Permet les finestres emergents per a l\'Obrador.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

/* ---------- Accions ---------- */
async function licDesa(id, patch, msg) {
  const l = S.oportunitats.find((x) => x.id === id); if (!l) return false;
  const { id: _, ...r } = l; try { await save('oportunitats', id, { ...r, ...patch }); } catch (e) { return false; }
  if (msg) logA(msg); return true;
}
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (!t.startsWith('lic')) return;
  const r = route(), id = a.dataset.id || r.id, l = S.oportunitats.find((x) => x.id === id);
  if (t === 'licEdita') { LIC_FORM = true; openForm('oportunitats', id); return; }
  if (t === 'licMemoria') { if (l) licMemoria(l); return; }
  if (!l || !CANWRITE) return;
  if (t === 'licSobNou') {
    drawer('Document nou al sobre', `<div class="fld"><label for="lsn-s">Sobre</label><select id="lsn-s">${Object.entries(SOBRES).map(([s, [n]]) => `<option value="${s}">Sobre ${s} · ${esc(n)}</option>`).join('')}</select></div><div class="fld"><label for="lsn-t">Document</label><input id="lsn-t" placeholder="Certificat de…"></div>`,
      `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="licSobAfegeix" data-id="${esc(id)}">Afegeix</button>`);
  } else if (t === 'licSobAfegeix') {
    const tx = ($('#lsn-t').value || '').trim(); if (!tx) { toast('Escriu el nom del document.'); return; }
    if (await licDesa(id, { sobres: [...licSobres(l), { s: $('#lsn-s').value, t: tx, fet: false, propi: true }] })) closeDrawer();
  } else if (t === 'licSobTreu') { const s = licSobres(l).slice(); s.splice(+a.dataset.i, 1); await licDesa(id, { sobres: s }); }
  else if (t === 'licCrNou') { LS.crit.push({ nom: '', tipus: 'Judici de valor', punts: '' }); paint(); }
  else if (t === 'licCrTreu') { LS.crit.splice(+a.dataset.i, 1); paint(); }
  else if (t === 'licCrTipics') { LS.crit = [{ nom: 'Oferta econòmica', tipus: 'Fórmula', punts: l.pesPreu ?? '' }, { nom: 'Memòria constructiva i coneixement de l\'obra', tipus: 'Judici de valor', punts: '' }, { nom: 'Programa de treballs', tipus: 'Judici de valor', punts: '' }, { nom: 'Qualitat, medi ambient i seguretat', tipus: 'Judici de valor', punts: '' }, { nom: 'Ampliació del termini de garantia', tipus: 'Fórmula', punts: '' }]; paint(); }
  else if (t === 'licCrDesa') {
    const cr = LS.crit.filter((c) => String(c.nom || '').trim()).map((c) => ({ nom: String(c.nom).trim(), tipus: c.tipus || 'Judici de valor', punts: c.punts === '' || c.punts == null ? '' : nv(String(c.punts)) }));
    const pj = sum(cr.filter((c) => c.tipus === 'Judici de valor'), (c) => +c.punts), pf = sum(cr.filter((c) => c.tipus !== 'Judici de valor'), (c) => +c.punts);
    if (await licDesa(id, { criteris: cr, pesTecnic: pj || l.pesTecnic || null, pesPreu: l.pesPreu ?? (cr.find((c) => /preu|econ/i.test(c.nom)) || {}).punts ?? null })) { LS.crit = null; toast(`Criteris desats: ${fmtN(pj, 0)} punts de judici de valor i ${fmtN(pf, 0)} de fórmula.`); }
  } else if (t === 'licAplica') {
    const b = +a.dataset.b, pbl = nv(LS.pbl || String(l.pbl || '')); if (!pbl) return;
    const imp = Math.round(pbl * (1 - b / 100) * 100) / 100;
    if (await licDesa(id, { import: imp, baixaNostra: b, pbl: l.pbl || pbl }, `Licitació «${l.nom}»: oferta ${fmtM(imp)} (baixa ${fmtN(b)}%)`)) toast(`Import ofertat: ${fmtM(imp)} (baixa ${fmtN(b)}%).`);
  }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.licsob != null) {
    const l = S.oportunitats.find((x) => x.id === route().id); if (!l || !CANWRITE) return;
    const s = licSobres(l).map((x) => ({ ...x })); s[+el.dataset.licsob].fet = el.checked; await licDesa(l.id, { sobres: s });
  } else if (el.dataset.liccr != null && LS.crit) LS.crit[+el.dataset.liccr][el.dataset.k] = el.value;
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.ls) { LS[el.dataset.ls] = el.value; const l = S.oportunitats.find((x) => x.id === route().id); const o = $('#ls-out'); if (l && o) o.innerHTML = licSimHtml(l); }
  else if (el.dataset.liccr != null && LS.crit) LS.crit[+el.dataset.liccr][el.dataset.k] = el.value;
});

/* ---------- Avisos al tauler ---------- */
function licAvisos() {
  const out = [];
  S.oportunitats.filter(licOberta).forEach((l) => {
    const n = licDies(l.presentacio), c = licDies(l.consultes), sob = licSobres(l), falta = sob.filter((x) => !x.fet).length;
    if (n != null && n >= -1 && n <= 10) out.push({ l, d: l.presentacio, tone: n <= 3 ? 'bad' : 'warn', tx: `Presentació ${n < 0 ? 'vençuda' : n === 0 ? 'avui' : `en ${n} dies`}: ${l.nom}`, sub: `${l.organ || l.client || ''}${Array.isArray(l.sobres) ? ` · falten ${falta} documents` : ''}` });
    else if (c != null && c >= 0 && c <= 5) out.push({ l, d: l.consultes, tone: 'info', tx: `Últim dia de consultes ${c === 0 ? 'avui' : `en ${c} dies`}: ${l.nom}`, sub: l.organ || l.client || '' });
  });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const _dashLic = dashHtml;
dashHtml = function () {
  const h = _dashLic(), av = licAvisos(); if (!av.length) return h;
  const panel = `<section class="panel" style="margin-bottom:16px"><h2>Licitacions: terminis propers<span class="sp"></span><a class="btn sm" href="#oportunitats">Licitacions</a></h2><ul class="alist">${av.slice(0, 6).map((x) => `<li data-act="edit" data-mk="oportunitats" data-id="${esc(x.l.id)}" class="t-${x.tone}"><span class="dot"></span><div class="tx">${esc(x.tx)}<small>${esc(x.sub)}</small></div></li>`).join('')}</ul></section>`;
  const i = h.indexOf('<div class="grid2">'); return i < 0 ? h + panel : h.slice(0, i) + panel + h.slice(i);
};
