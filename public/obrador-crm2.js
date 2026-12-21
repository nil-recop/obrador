/* CRM a l'estil d'Odoo, damunt de Clients (obrador-crm.js):
   - Embut comercial com a tauler arrossegable, amb el rellotge de l'activitat a cada targeta i la barra de colors a cada fase.
   - Activitats (abans seguiments): en marcar-les fetes es pot escriure el resultat i programar la següent.
   - Historial a cada licitació o pressupost i a cada client: notes internes, canvis (qui i quan) i activitats fetes. Camp `hist` del mateix registre.
   - Perduda amb motiu, prioritat amb estrelles, etiquetes, responsable i data prevista de decisió.
   - Previsió per mesos i informes de guanyades i perdudes. */

const MOTIUS_PERDUA = ['Preu: algú ha fet més baixa', 'Puntuació tècnica', 'Solvència o classificació', 'Termini', "El client no ha fet l'obra", "No ens hi hem presentat", 'Altres'];
const nowIso = () => new Date().toISOString();
const histE = (tipus, text) => ({ d: nowIso(), qui: meuNom() || 'Usuari', tipus, text });
const etiqs = (l) => String(l.etiquetes || '').split(',').map((x) => x.trim()).filter(Boolean);
const dataDec = (l) => l.dataDecisio || l.obertura || l.presentacio || '';

/* ---------- Camps nous de les licitacions i pressupostos ---------- */
(() => {
  const c = M.oportunitats.camps, i = c.findIndex((f) => f.k === 'estat') + 1;
  c.splice(i, 0, { k: 'prioritat', l: 'Prioritat', tp: 'estrelles' }, { k: 'responsable', l: 'Responsable', tp: 'membre', info: "Qui porta aquesta licitació o pressupost. Rep les activitats que no tenen ningú assignat." },
    { k: 'dataDecisio', l: 'Data prevista de decisió', tp: 'date', info: "Quan esperem saber si ens l'adjudiquen. Serveix per a la previsió per mesos." },
    { k: 'etiquetes', l: 'Etiquetes', tp: 'text', info: 'Separades per comes. Per exemple: façanes, escoles.' });
  const r = c.findIndex((f) => f.k === 'adjudicatari');
  c.splice(r < 0 ? c.length : r, 0, { k: 'motiuPerdua', l: 'Motiu de pèrdua', tp: 'sel', o: ['', ...MOTIUS_PERDUA] });
})();
const _fieldCrm2 = fieldHtml;
fieldHtml = function (f, v) {
  if (f.tp !== 'estrelles') return _fieldCrm2(f, v);
  const n = +v || 0, ro = CANWRITE ? '' : 'disabled';
  return `<div class="fld"><label>${esc(f.l)}</label><input type="hidden" name="${f.k}" id="fld-${f.k}" value="${n}"><div class="crm-st" role="radiogroup" aria-label="${esc(f.l)}">${[1, 2, 3].map((k) => `<button type="button" ${ro} data-estrella="${k}" class="${k <= n ? 'on' : ''}" aria-label="${k} ${k === 1 ? 'estrella' : 'estrelles'}">★</button>`).join('')}</div></div>`;
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-estrella]'); if (!b) return;
  const inp = $('#fld-prioritat'); if (!inp) return; const k = +b.dataset.estrella, n = +inp.value === k ? k - 1 : k; inp.value = n;
  b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', +x.dataset.estrella <= n));
});
const estrelles = (n) => (n ? `<span class="crm-sts">${'★'.repeat(n)}<span>${'★'.repeat(3 - n)}</span></span>` : '');

/* ---------- Historial automàtic en desar ---------- */
const HIST_CAMPS = { estat: 'Estat', import: 'Import', pbl: 'PBL', client: 'Client', responsable: 'Responsable', probabilitat: 'Probabilitat', dataDecisio: 'Data prevista de decisió', presentacio: 'Presentació', motiuPerdua: 'Motiu de pèrdua', adjudicatari: 'Adjudicatari', prioritat: 'Prioritat' };
const histVal = (k, v) => (v == null || v === '' ? '—' : ['import', 'pbl'].includes(k) ? fmtM(v) : ['dataDecisio', 'presentacio'].includes(k) ? fmtD(v) : k === 'probabilitat' ? v + ' %' : k === 'prioritat' ? '★'.repeat(+v) || '—' : String(v));
let CRM_PERD = null; // licitació que s'acaba de marcar com a perduda
const _saveCrm2 = save;
save = async function (col, id, obj) {
  if ((col === 'oportunitats' || col === 'clients') && obj && !obj._senseHist) {
    const prev = S[col].find((x) => x.id === id), nous = [];
    if (!prev) nous.push(histE('crea', col === 'clients' ? 'Client creat' : `Creada${obj.codiEstudi ? ' · codi ' + obj.codiEstudi : ''}`));
    else if (col === 'oportunitats') Object.entries(HIST_CAMPS).forEach(([k, l]) => { const a = prev[k] ?? '', b = obj[k] ?? ''; if (String(a) !== String(b) && !(k === 'prioritat' && !+a && !+b)) nous.push(histE('canvi', `${l}: ${histVal(k, a)} → ${histVal(k, b)}`)); });
    if (nous.length) obj = { ...obj, hist: [...(obj.hist || (prev && prev.hist) || []), ...nous] };
    if (col === 'oportunitats' && obj.estat === 'Perduda' && (!prev || prev.estat !== 'Perduda') && !obj.motiuPerdua) CRM_PERD = id;
  }
  if (obj && obj._senseHist) { obj = { ...obj }; delete obj._senseHist; }
  const r = await _saveCrm2(col, id, obj);
  if (CRM_PERD === id) { CRM_PERD = null; setTimeout(() => perdudaDrawer(id), 300); }
  return r;
};
async function afegeixHist(col, id, e) {
  const r = S[col].find((x) => x.id === id); if (!r) return;
  const { id: _, ...d } = r; await save(col, id, { ...d, hist: [...(d.hist || []), e], _senseHist: 1 });
}

/* ---------- Perduda, amb el motiu ---------- */
function perdudaDrawer(id) {
  const l = S.oportunitats.find((x) => x.id === id); if (!l) return;
  const pub = !esPrivat(l);
  drawer(`Perduda: ${l.nom || ''}`, `<div class="fgrid">
    <div class="fld w"><label for="pd-m">Motiu *</label><select id="pd-m"><option value="">— Tria el motiu —</option>${MOTIUS_PERDUA.map((m) => `<option ${m === l.motiuPerdua ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>
    ${pub ? `<div class="fld"><label for="pd-a">Adjudicatari</label><input id="pd-a" value="${esc(l.adjudicatari || '')}"></div><div class="fld"><label for="pd-b">Baixa guanyadora (%)</label><input id="pd-b" type="number" step="any" value="${esc(l.baixaAdj ?? '')}"></div>` : ''}
    <div class="fld w"><label for="pd-n">Nota</label><textarea id="pd-n"></textarea></div></div>`,
  `<span class="sp"></span><button class="btn" data-act="close">Ara no</button><button class="btn pri" data-act="perdDesa" data-id="${esc(id)}">Desa el motiu</button>`);
}
async function perdDesa(id) {
  const l = S.oportunitats.find((x) => x.id === id), m = $('#pd-m').value; if (!l) return;
  if (!m) { toast('Tria el motiu.'); $('#pd-m').focus(); return; }
  const { id: _, ...d } = l, a = $('#pd-a'), b = $('#pd-b'), n = $('#pd-n').value.trim();
  const nou = { ...d, estat: 'Perduda', motiuPerdua: m, ...(a ? { adjudicatari: a.value.trim() } : {}), ...(b && b.value !== '' ? { baixaAdj: +b.value } : {}) };
  if (n) nou.hist = [...(d.hist || []), histE('nota', n)];
  try { await save('oportunitats', id, nou); } catch (e) { return; }
  closeDrawer(); toast('Motiu desat.');
}

/* ---------- Activitats: fet, resultat i la següent ---------- */
function segFetDrawer(id) {
  const s = S.seguiments.find((x) => x.id === id); if (!s) return;
  drawer(`${s.tipus || 'Activitat'}: ${s.text || ''}`, `<div class="fld w"><label for="sf-res">Resultat</label><textarea id="sf-res" rows="4"></textarea></div>`,
    `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn" data-act="segFetOk" data-id="${esc(id)}">Fet</button><button class="btn pri" data-act="segFetSeg" data-id="${esc(id)}">Fet i programa la següent</button>`);
}
async function segFetOk(id, seguent) {
  const s = S.seguiments.find((x) => x.id === id); if (!s) return;
  const res = ($('#sf-res') || {}).value ? $('#sf-res').value.trim() : '';
  const { id: _, ...d } = s;
  try { await save('seguiments', id, { ...d, estat: 'Fet', fetData: today(), fetPer: meuNom(), resultat: res }); } catch (e) { return; }
  const e = histE('act', `${s.tipus || 'Activitat'} feta: ${s.text || ''}${res ? ' · ' + res : ''}`);
  try { if (s.oportunitatId && S.oportunitats.some((x) => x.id === s.oportunitatId)) await afegeixHist('oportunitats', s.oportunitatId, e); else if (s.clientId) await afegeixHist('clients', s.clientId, e); } catch (x) { /* l'activitat ja és feta */ }
  logA(`Activitat feta: ${s.text || ''}`); closeDrawer();
  if (seguent) { const dt = new Date(today() + 'T12:00:00'); dt.setDate(dt.getDate() + 7); openForm('seguiments', null, { clientId: s.clientId, oportunitatId: s.oportunitatId || '', qui: s.qui || meuNom(), tipus: 'Trucada', data: dt.toISOString().slice(0, 10) }); }
  else toast('Activitat feta.');
}
// Activitat sense ningú: la fa el responsable de la licitació.
const _openCrm2 = openForm;
openForm = function (mk, id, def) {
  if (mk === 'seguiments' && !id && def && def.oportunitatId && !def.qui) { const l = S.oportunitats.find((x) => x.id === def.oportunitatId); if (l && l.responsable) def = { ...def, qui: l.responsable }; }
  return _openCrm2(mk, id, def);
};

/* ---------- Historial (panell) ---------- */
const HIST_ICO = { nota: '✎', canvi: '↻', act: '✓', crea: '+', doc: '▤' };
let HIST_TOT = '';
const histExtra = []; // altres mòduls hi afegeixen entrades (p. ex. correus d'Outlook): (col, r) => [entrades]
const histBotons = []; // i botons a la capçalera: (col, r) => html
function histItem(h) {
  if (h.tipus === 'correu') return `<div class="h-correu"><i>✉</i><div><b>${esc(h.qui || '')}</b> <small>· ${fmtDT(h.d)} · ${h.enviat ? 'correu enviat' : 'correu rebut'}</small>
    <div class="crm-ml"><b>${esc(h.text || '(sense assumpte)')}</b>${h.resum ? `<div>${esc(h.resum)}</div>` : ''}</div></div></div>`;
  return `<div class="h-${esc(h.tipus)}"><i>${HIST_ICO[h.tipus] || '·'}</i><div><b>${esc(h.qui || '')}</b> <small>· ${fmtDT(h.d)}</small><div>${h.tipus === 'nota' ? `<span class="crm-nt">${esc(h.text)}</span>` : esc(h.text)}</div></div></div>`;
}
function histPanel(col, r) {
  const hs = [...(r.hist || []), ...histExtra.flatMap((f) => f(col, r) || [])].sort((a, b) => String(b.d).localeCompare(String(a.d))), tot = HIST_TOT === r.id, vis = tot ? hs : hs.slice(0, 8);
  return `<section class="panel"><h2>Historial<span class="sp"></span>${histBotons.map((f) => f(col, r) || '').join('')}</h2><div class="pb">
   ${CANWRITE ? `<div class="crm-nota"><textarea id="hn-${esc(r.id)}" rows="2" placeholder="Nota interna…" aria-label="Nota interna"></textarea><button class="btn sm" data-act="histNota" data-col="${col}" data-id="${esc(r.id)}">Desa la nota</button></div>` : ''}
   ${hs.length ? `<div class="crm-hist">${vis.map(histItem).join('')}</div>
     ${hs.length > 8 && !tot ? `<button class="btn sm" data-act="histTot" data-id="${esc(r.id)}">Mostra-ho tot (${hs.length})</button>` : ''}` : '<div class="muted">Encara no hi ha res a l\'historial.</div>'}</div></section>`;
}
async function histNota(col, id) {
  const t = $('#hn-' + id), v = t ? t.value.trim() : ''; if (!v) { toast('Escriu la nota.'); return; }
  try { await afegeixHist(col, id, histE('nota', v)); } catch (e) { return; }
  toast('Nota desada.');
}
const _licHtmlCrm2 = licHtml;
licHtml = function (id) {
  const h = _licHtmlCrm2(id), l = S.oportunitats.find((x) => x.id === id); if (!l) return h;
  const k = '</section>', i = h.indexOf(k, h.indexOf('Client i activitats')); // just després del panell «Client i activitats»
  let o = i < 0 ? h : h.slice(0, i + k.length) + histPanel('oportunitats', l) + h.slice(i + k.length);
  const ex = [l.prioritat ? estrelles(+l.prioritat) : '', ...etiqs(l).map((t) => `<span class="crm-tag">${esc(t)}</span>`), l.responsable ? `<span class="crm-resp">${esc(l.responsable)}</span>` : '', l.estat === 'Perduda' && l.motiuPerdua ? `<span class="crm-tag t-bad">${esc(l.motiuPerdua)}</span>` : ''].filter(Boolean).join(' ');
  if (ex) o = o.replace(/(<h1>[\s\S]*?<\/h1>)/, `$1<div class="crm-ex">${ex}</div>`);
  return o;
};
const _clientHtmlCrm2 = clientHtml;
clientHtml = function (id) {
  const h = _clientHtmlCrm2(id), c = S.clients.find((x) => x.id === id); if (!c) return h;
  const k = '<h2>Persones de contacte', i = h.indexOf(k); if (i < 0) return h; const j = h.lastIndexOf('<section', i);
  return h.slice(0, j) + histPanel('clients', c) + h.slice(j);
};

/* ---------- Embut: tauler, previsió i informes ---------- */
let EMB = { vista: 'tauler', meves: false, resp: '' };
const actDe = (l) => segsDe((s) => s.oportunitatId === l.id && segPend(s))[0] || null;
const actTo = (s) => (!s ? 'cap' : s.data < today() ? 'tard' : s.data === today() ? 'avui' : 'prog');
const ACT_TXT = { tard: 'va tard', avui: 'per avui', prog: 'programada', cap: 'sense activitat' };
function embFiltra() {
  const me = nomNorm(meuNom());
  return S.oportunitats.filter((l) => (!CRM_EMB || (CRM_EMB === 'priv' ? esPrivat(l) : !esPrivat(l))) && (!EMB.meves || nomNorm(l.responsable) === me) && (!EMB.resp || l.responsable === EMB.resp));
}
function embCarta(l) {
  const c = clientDe(l), a = actDe(l), to = actTo(a), adj = (l.estat || 'Detectada') === 'Adjudicada', es = adj && (S.estudis || []).find((x) => x.oportunitatId === l.id && x.obraId), ob = es && obra(es.obraId);
  const ini = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  return `<div class="crm-card" draggable="${CANWRITE}" data-embl="${esc(l.id)}" data-act="crmLic" data-id="${esc(l.id)}">
   <div class="n">${l.codiEstudi ? `<span class="code">${esc(l.codiEstudi)}</span> ` : ''}${esc(l.nom || '')}</div>
   ${etiqs(l).length ? `<div class="tg">${etiqs(l).map((t) => `<span class="crm-tag">${esc(t)}</span>`).join('')}</div>` : ''}
   <div class="m"><span>${esc(c ? c.nom : l.client || l.organ || 'Sense client')}</span>${estrelles(+l.prioritat || 0)}</div>
   <div class="m"><span>${crmImp(l) ? fmtM(crmImp(l)) : 'Sense import'}${adj ? '' : ` · ${fmtN(crmProb(l), 0)}%`}</span>
    <span class="rt">${adj ? (ob ? `<span style="color:var(--ok);font-weight:600">Obra ${esc(ob.codi || '')}</span>` : '<span style="color:var(--warn)">Sense obra</span>') : `<span class="crm-clk c-${to}" title="Activitat ${ACT_TXT[to]}${a ? ': ' + esc(a.text || '') : ''}">◷${a ? ' ' + (to === 'avui' ? 'avui' : fmtD(a.data).slice(0, 5)) : ''}</span>`}${l.responsable ? `<span class="crm-av" title="${esc(l.responsable)}">${esc(ini(l.responsable))}</span>` : ''}</span></div></div>`;
}
function embTauler(ls) {
  const fases = ['Detectada', 'En estudi', 'Ofertada', 'Adjudicada'];
  return `<div class="crm-cols">${fases.map((e) => {
    const a = ls.filter((l) => (l.estat || 'Detectada') === e).sort((x, y) => (+y.prioritat || 0) - (+x.prioritat || 0) || crmImp(y) * crmProb(y) - crmImp(x) * crmProb(x));
    const n = { tard: 0, avui: 0, prog: 0, cap: 0 }; a.forEach((l) => { n[actTo(actDe(l))]++; });
    const bar = a.length && e !== 'Adjudicada' ? `<div class="crm-bar">${['tard', 'avui', 'prog', 'cap'].map((k) => (n[k] ? `<i class="bk-${k}" style="flex:${n[k]}" title="${n[k]} ${ACT_TXT[k]}"></i>` : '')).join('')}</div>` : '<div class="crm-bar"></div>';
    return `<div class="crm-col" data-embf="${esc(e)}"><header><span>${esc(e)}</span><small>${a.length} · ${fmtM(sum(a, crmImp))}</small></header>${bar}
     ${e !== 'Adjudicada' && a.length ? `<div class="crm-pond">Ponderat ${fmtM(sum(a, (l) => crmImp(l) * crmProb(l) / 100))}</div>` : ''}
     ${a.map(embCarta).join('') || '<div class="muted" style="font-size:13px;padding:6px 0">Cap</div>'}</div>`;
  }).join('')}</div>
  ${CANWRITE ? `<div class="crm-perd"><div data-embf="Perduda">Arrossega-hi les perdudes</div><div data-embf="Desestimada">Arrossega-hi les desestimades</div></div>` : ''}
  <div class="crm-lleg"><span><i class="bk-tard"></i>Activitat que va tard</span><span><i class="bk-avui"></i>Per avui</span><span><i class="bk-prog"></i>Programada</span><span><i class="bk-cap"></i>Sense activitat</span></div>`;
}
const MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
function embPrevisio(ls) {
  const ob = ls.filter((l) => ['Detectada', 'En estudi', 'Ofertada'].includes(l.estat || 'Detectada')), t = today().slice(0, 7);
  const ms = []; const d = new Date(today().slice(0, 7) + '-15T12:00:00'); for (let i = 0; i < 12; i++) { ms.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() + 1); }
  const de = (m) => ob.filter((l) => { const x = dataDec(l).slice(0, 7); return m === 'tard' ? x && x < t : m === 'sense' ? !x : x === m; });
  const grups = [['tard', 'Endarrerides'], ...ms.map((m) => [m, `${MESOS[+m.slice(5) - 1]} ${m.slice(2, 4)}`]), ['sense', 'Sense data']].map(([k, l]) => { const a = de(k); return { k, l, a, imp: sum(a, crmImp), pond: sum(a, (x) => crmImp(x) * crmProb(x) / 100) }; });
  const mx = Math.max(1, ...grups.map((g) => g.imp));
  return `<section class="panel"><h2>Previsió per mesos ${crmI("Mes de la data prevista de decisió. Si no n'hi ha, el de l'obertura de sobres o el de presentació. Només les que encara no tenen resultat.")}</h2><div class="pb">
   <div class="crm-fc">${grups.map((g) => `<div title="${esc(g.l)}: ${g.a.length} · ${fmtM(g.imp)} · ponderat ${fmtM(g.pond)}"><span class="v">${g.pond ? fmtM(g.pond).replace(/,\d\d €$/, ' €') : ''}</span><span class="b" style="height:${g.imp / mx * 150}px"><span style="height:${g.imp ? g.pond / g.imp * 100 : 0}%"></span></span><span class="l ${g.k === 'tard' ? 'crm-tard' : ''}">${esc(g.l)}</span></div>`).join('')}</div>
   <div class="crm-lleg"><span><i style="background:#cfd5da"></i>En joc</span><span><i style="background:var(--info)"></i>Ponderat</span></div>
   <div class="tw" style="margin-top:14px"><table><thead><tr><th>Mes</th><th class="num">Licitacions i pressupostos</th><th class="num">En joc</th><th class="num">Ponderat</th></tr></thead><tbody>
   ${grups.filter((g) => g.a.length).map((g) => `<tr style="cursor:default"><td class="${g.k === 'tard' ? 'crm-tard' : ''}">${esc(g.l)}</td><td class="num">${g.a.length}</td><td class="num">${fmtM(g.imp)}</td><td class="num">${fmtM(g.pond)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Res en joc.</td></tr>'}</tbody></table></div></div></section>`;
}
function embInformes(ls) {
  const fet = ls.filter((l) => ['Adjudicada', 'Perduda'].includes(l.estat));
  const taula = (titol, clau) => {
    const g = new Map(); fet.forEach((l) => { const k = clau(l) || '—'; if (!g.has(k)) g.set(k, []); g.get(k).push(l); });
    const fs = [...g.entries()].map(([k, a]) => { const ad = a.filter((l) => l.estat === 'Adjudicada'), pe = a.filter((l) => l.estat === 'Perduda'), mt = {}; pe.forEach((l) => { if (l.motiuPerdua) mt[l.motiuPerdua] = (mt[l.motiuPerdua] || 0) + 1; }); return { k, n: a.length, ad: ad.length, imp: sum(ad, crmImp), mot: Object.entries(mt).sort((x, y) => y[1] - x[1])[0] }; }).sort((a, b) => b.n - a.n);
    return `<section class="panel"><h2>${titol}</h2><div class="pb">${fs.length ? `<div class="tw"><table><thead><tr><th>${titol.replace('Per ', '').replace(/^./, (x) => x.toUpperCase())}</th><th class="num">Amb resultat</th><th class="num">Guanyades</th><th class="num">Taxa d'èxit</th><th class="num">Adjudicat</th><th>Motiu de pèrdua més freqüent</th></tr></thead><tbody>
     ${fs.map((f) => `<tr style="cursor:default"><td class="t-main">${esc(f.k)}</td><td class="num">${f.n}</td><td class="num">${f.ad}</td><td class="num">${fmtN(f.ad / f.n * 100, 0)}%</td><td class="num">${f.imp ? fmtM(f.imp) : '—'}</td><td>${f.mot ? `${esc(f.mot[0])} <span class="muted">(${f.mot[1]})</span>` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="muted">Encara no hi ha cap resultat.</div>'}</div></section>`;
  };
  const pe = ls.filter((l) => l.estat === 'Perduda'), mt = MOTIUS_PERDUA.map((m) => [m, pe.filter((l) => l.motiuPerdua === m).length]).filter(([, n]) => n), sense = pe.filter((l) => !l.motiuPerdua).length, mx = Math.max(1, ...mt.map(([, n]) => n));
  return `<div class="stack">${taula('Per client', (l) => { const c = clientDe(l); return c ? c.nom : l.client || l.organ; })}${taula('Per tipus d\'obra', (l) => l.tipus)}${taula('Per responsable', (l) => l.responsable)}
   <section class="panel"><h2>Per què perdem</h2><div class="pb">${mt.length ? mt.sort((a, b) => b[1] - a[1]).map(([m, n]) => `<div class="crm-mot"><span>${esc(m)}</span><span class="b"><i style="width:${n / mx * 100}%"></i></span><b>${n}</b></div>`).join('') : '<div class="muted">Encara no hi ha cap perduda amb motiu.</div>'}
    ${sense ? `<div class="small" style="margin-top:8px">${sense} ${sense === 1 ? 'perduda' : 'perdudes'} sense motiu.</div>` : ''}</div></section></div>`;
}
/* ---------- Licitacions i pressupostos: una sola pàgina amb vistes (com Odoo) ---------- */
const EMB_TANC = ['Perduda', 'Desestimada'];
const embText = (l) => { const c = clientDe(l); return [l.nom, l.codiEstudi, c && c.nom, l.client, l.organ, l.expedient, l.etiquetes, l.responsable].filter(Boolean).join(' ').toLowerCase(); };
function embLlista(ls) {
  const st = mv('oportunitats'), rows = ls.filter((l) => !st.estat || (l.estat || 'Detectada') === st.estat)
    .sort((a, b) => String(b.codiEstudi || '').localeCompare(String(a.codiEstudi || ''), 'ca', { numeric: true }) || String(a.nom || '').localeCompare(String(b.nom || ''), 'ca'));
  const dat = (l) => dataDec(l);
  return `<div class="tw"><table><thead><tr><th>Codi</th><th>Nom</th><th>Tipus</th><th>Responsable</th><th>Decisió prevista</th><th class="num">Import</th><th class="num">Probabilitat</th><th>Activitat</th><th>Estat</th></tr></thead><tbody>
  ${rows.map((l) => { const c = clientDe(l), a = actDe(l), to = actTo(a), tanc = EMB_TANC.includes(l.estat) || l.estat === 'Adjudicada';
    return `<tr data-act="crmLic" data-id="${esc(l.id)}"><td style="white-space:nowrap"><span class="code">${esc(l.codiEstudi || '—')}</span></td>
     <td class="t-main">${esc(l.nom || '')}${+l.prioritat ? ' ' + estrelles(+l.prioritat) : ''}<span style="display:block;font-size:12.5px;color:var(--muted);font-weight:400">${esc(c ? c.nom : l.client || l.organ || '')}</span></td>
     <td style="white-space:nowrap">${esPrivat(l) ? 'Obra privada' : 'Licitació pública'}</td><td>${esc(l.responsable || '—')}</td>
     <td>${dat(l) ? `<span class="${!tanc && dat(l) < today() ? 'crm-tard' : ''}">${fmtD(dat(l))}</span>` : '—'}</td>
     <td class="num">${crmImp(l) ? fmtM(crmImp(l)) : '—'}</td><td class="num">${tanc ? '—' : fmtN(crmProb(l), 0) + '%'}</td>
     <td>${tanc ? '' : `<span class="crm-clk c-${to}">◷ ${a ? (to === 'avui' ? 'avui' : fmtD(a.data)) : ''}</span>${a ? ` <span class="muted" style="font-size:13px">${esc(a.tipus || '')}</span>` : ''}`}</td>
     <td>${pill(l.estat || 'Detectada')}</td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">Cap resultat amb aquests filtres.</td></tr>'}</tbody></table></div>`;
}
embutHtml = function () {
  const st = mv('oportunitats'), q = String(st.q || '').trim().toLowerCase();
  const base = embFiltra(), ls = q ? base.filter((l) => embText(l).includes(q)) : base, any = today().slice(0, 4);
  const obertes = ls.filter((l) => ['Detectada', 'En estudi', 'Ofertada'].includes(l.estat || 'Detectada')), pond = (a) => sum(a, (l) => crmImp(l) * crmProb(l) / 100);
  const anyDe = (l) => String(l.obertura || l.presentacio || l.actualitzat || '').slice(0, 4) === any;
  const adjA = ls.filter((l) => l.estat === 'Adjudicada' && anyDe(l)), perdA = ls.filter((l) => l.estat === 'Perduda' && anyDe(l));
  const tard = obertes.filter((l) => actTo(actDe(l)) === 'tard').length, sense = obertes.filter((l) => !actDe(l)).length;
  const k = (l, v, s) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const resps = [...new Set(S.oportunitats.map((l) => l.responsable).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
  const nTipus = (v) => S.oportunitats.filter((l) => !v || (v === 'priv' ? esPrivat(l) : !esPrivat(l))).length;
  const tanc = ls.filter((l) => EMB_TANC.includes(l.estat));
  const estF = (M.oportunitats.camps.find((f) => f.k === 'estat') || { o: [] }).o;
  const cos = EMB.vista === 'previsio' ? embPrevisio(ls) : EMB.vista === 'informes' ? embInformes(ls) : EMB.vista === 'llista' ? embLlista(ls)
    : embTauler(ls) + (tanc.length ? `<div class="small" style="margin-top:10px">${['Perduda', 'Desestimada'].map((e) => { const n = tanc.filter((l) => l.estat === e).length; return n ? `<a href="#" data-act="embTanc" data-v="${e}">${n} ${e === 'Perduda' ? (n === 1 ? 'perduda' : 'perdudes') : (n === 1 ? 'desestimada' : 'desestimades')}</a>` : ''; }).filter(Boolean).join(' i ')} a la llista.</div>` : '');
  return `<div class="head"><div><div class="eyebrow">Estudis</div><h1>Licitacions i pressupostos</h1></div><span class="sp"></span>
   <a class="btn" href="https://contractaciopublica.cat/ca/cerca-avancada" target="_blank" rel="noopener">Cerca a la PSCP</a><a class="btn" href="https://contrataciondelestado.es/wps/portal/licitaciones" target="_blank" rel="noopener">Cerca a la PLACSP</a><a class="btn" href="#competencia">Competència</a>
   ${CANWRITE ? '<button class="btn pri" data-act="new" data-mk="oportunitats">+ Nova licitació o pressupost</button>' : ''}</div>
  <div class="tools"><div class="seg">${[['', 'Totes'], ['pub', 'Licitacions públiques'], ['priv', 'Obres privades']].map(([v, t]) => `<button data-act="crmEmb" data-v="${v}" class="${CRM_EMB === v ? 'on' : ''}">${t} <span class="crm-n">${nTipus(v)}</span></button>`).join('')}</div>
   <input type="search" id="q-oportunitats" style="width:230px" placeholder="Cerca per nom, codi, client o etiqueta…" value="${esc(st.q || '')}" data-bind="q" data-mk="oportunitats" aria-label="Cerca">
   <button class="btn ${EMB.meves ? 'pri' : ''}" data-act="embMeves">Les meves</button>
   <select id="emb-resp" aria-label="Filtra per responsable"><option value="">Tots els responsables</option>${resps.map((r) => `<option ${r === EMB.resp ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
   ${EMB.vista === 'llista' ? `<select id="fe-oportunitats" data-bind="estat" data-mk="oportunitats" aria-label="Filtra per estat"><option value="">Tots els estats</option>${estF.map((o) => `<option ${o === st.estat ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}
   <span style="flex:1"></span>
   <div class="seg emb-vistes">${[['tauler', 'Tauler'], ['llista', 'Llista'], ['previsio', 'Previsió'], ['informes', 'Informes']].map(([v, t]) => `<button data-act="embVista" data-v="${v}" class="${EMB.vista === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
  <div class="kpis">${k('En joc', fmtM(sum(obertes, crmImp)), `${obertes.length} sense resultat encara`)}
   ${k(`Import ponderat ${crmI("Import de cada licitació o pressupost multiplicat per la seva probabilitat. Si no se n'ha posat cap, se'n suggereix una: a «Ofertada», la nostra taxa d'èxit amb aquell client (o la general); a les altres fases, 10 % detectada i 25 % en estudi.")}`, fmtM(pond(obertes)), 'El que és raonable esperar-ne')}
   ${k('Activitats', tard ? `<span class="crm-tard">${tard}</span>` : '0', `${tard === 1 ? 'va tard' : 'van tard'}${sense ? ` · ${sense} sense cap activitat` : ''}`)}
   ${k(`Taxa d'èxit del ${any}`, adjA.length + perdA.length ? fmtN(adjA.length / (adjA.length + perdA.length) * 100, 0) + '%' : '—', `${adjA.length} ${adjA.length === 1 ? 'guanyada' : 'guanyades'} de ${adjA.length + perdA.length} · ${fmtM(sum(adjA, crmImp))}`)}</div>
  ${cos}`;
};
const _listEmb = listPage;
listPage = function (mk) { return mk === 'oportunitats' ? embutHtml() : _listEmb(mk); };

/* ---------- Arrossegar ---------- */
let EMB_DRAG = null;
document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('[data-embl]'); if (!c) return; EMB_DRAG = c.dataset.embl; c.classList.add('drag'); try { e.dataTransfer.setData('text/plain', EMB_DRAG); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* */ } });
document.addEventListener('dragend', () => { EMB_DRAG = null; document.querySelectorAll('[data-embf].over,.crm-card.drag').forEach((x) => x.classList.remove('over', 'drag')); });
document.addEventListener('dragover', (e) => { const z = EMB_DRAG && e.target.closest && e.target.closest('[data-embf]'); if (!z) return; e.preventDefault(); document.querySelectorAll('[data-embf].over').forEach((x) => x !== z && x.classList.remove('over')); z.classList.add('over'); });
document.addEventListener('drop', async (e) => {
  const z = EMB_DRAG && e.target.closest && e.target.closest('[data-embf]'); if (!z) return; e.preventDefault();
  const id = EMB_DRAG, f = z.dataset.embf; EMB_DRAG = null; z.classList.remove('over');
  await embMou(id, f);
});
async function embMou(id, f) {
  const l = S.oportunitats.find((x) => x.id === id); if (!l || (l.estat || 'Detectada') === f) return;
  const { id: _, ...d } = l;
  try { await save('oportunitats', id, { ...d, estat: f }); } catch (x) { return; }
  logA(`${l.nom || 'Licitació'} → ${f}`); if (f !== 'Perduda' && f !== 'Adjudicada') toast(`Ara és «${f}».`);
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'embVista') { EMB.vista = a.dataset.v; paint(); }
  else if (t === 'embMeves') { EMB.meves = !EMB.meves; paint(); }
  else if (t === 'embTanc') { e.preventDefault(); EMB.vista = 'llista'; mv('oportunitats').estat = a.dataset.v; paint(); }
  else if (t === 'perdDesa') perdDesa(a.dataset.id);
  else if (t === 'segFetOk') segFetOk(a.dataset.id, false);
  else if (t === 'segFetSeg') segFetOk(a.dataset.id, true);
  else if (t === 'histNota') histNota(a.dataset.col, a.dataset.id);
  else if (t === 'histTot') { HIST_TOT = a.dataset.id; paint(); }
});
document.addEventListener('change', (e) => { if (e.target.id === 'emb-resp') { EMB.resp = e.target.value; paint(); } });

document.head.insertAdjacentHTML('beforeend', `<style>
.crm-st{display:flex;gap:2px}.crm-st button{background:none;border:0;font-size:22px;line-height:1;color:#c9cfd4;cursor:pointer;padding:2px}.crm-st button.on{color:var(--accent)}
.crm-sts{color:var(--accent);letter-spacing:1px;font-size:13px}.crm-sts span{color:#c9cfd4}
.crm-tag{display:inline-block;font-size:11.5px;padding:1px 8px;border-radius:10px;background:#e7edf3;color:#2b4a69;margin:2px 4px 0 0}.crm-tag.t-bad{background:#f6e1de;color:var(--bad)}
.crm-resp{font-size:13px;color:var(--muted)}.crm-ex{margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.crm-card .tg{margin-top:2px}.crm-card .rt{display:inline-flex;gap:6px;align-items:center}.crm-card.drag{opacity:.45}.crm-card sup{color:var(--muted);font-size:9px;margin-left:1px}
.crm-av{width:22px;height:22px;border-radius:50%;background:var(--accent);color:var(--accent-ink);font-size:10.5px;font-weight:600;display:inline-grid;place-items:center}
.crm-clk{font-size:12.5px;font-weight:600}.crm-clk.c-tard{color:var(--bad)}.crm-clk.c-avui{color:var(--warn)}.crm-clk.c-prog{color:var(--ok)}.crm-clk.c-cap{color:#aab3bb}
.crm-bar{height:6px;border-radius:3px;background:#cfd5da;display:flex;overflow:hidden;margin:-2px 0 8px}.crm-bar i{display:block}
.bk-tard{background:var(--bad)}.bk-avui{background:var(--warn)}.bk-prog{background:var(--ok)}.bk-cap{background:#cfd5da}

.crm-n{color:var(--muted);font-size:12.5px;margin-left:2px}.seg .on .tools:has(.emb-vistes){flex-wrap:wrap}
.crm-n{color:inherit;opacity:.75}
.crm-pond{font-size:12.5px;color:var(--muted);margin:-4px 0 8px;font-variant-numeric:tabular-nums}
.crm-col.over,[data-embf].over{outline:2px dashed var(--link);outline-offset:-2px}
.crm-perd{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}.crm-perd div{border:2px dashed #b9c1c8;border-radius:6px;padding:14px;text-align:center;color:var(--muted);font-size:13.5px}
.crm-lleg{display:flex;flex-wrap:wrap;gap:14px;font-size:12.5px;color:var(--muted);margin-top:10px}.crm-lleg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.crm-fc{display:flex;align-items:flex-end;gap:8px;min-height:200px;border-bottom:1px solid var(--line);overflow-x:auto}
.crm-fc>div{flex:1;min-width:46px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:12px}
.crm-fc .b{width:70%;background:#cfd5da;border-radius:4px 4px 0 0;display:flex;align-items:flex-end;overflow:hidden}.crm-fc .b span{display:block;width:100%;background:var(--info)}
.crm-fc .v{color:var(--muted);font-size:11px;white-space:nowrap;margin-bottom:3px;font-variant-numeric:tabular-nums}.crm-fc .l{color:var(--muted);margin-top:4px;white-space:nowrap}
.crm-mot{display:grid;grid-template-columns:minmax(150px,1fr) 2fr 30px;gap:10px;align-items:center;font-size:14px;padding:4px 0}.crm-mot .b{background:var(--sunk);height:10px;border-radius:5px;overflow:hidden}.crm-mot .b i{display:block;height:100%;background:var(--bad)}.crm-mot b{text-align:right}
.crm-nota{display:flex;gap:8px;align-items:flex-end;margin-bottom:12px}.crm-nota textarea{flex:1}
.crm-hist{border-left:2px solid var(--line);margin-left:9px;padding-left:0;margin-bottom:8px}.crm-hist>div{display:grid;grid-template-columns:22px 1fr;gap:8px;margin:0 0 12px -11px;font-size:14px}
.crm-hist i{width:20px;height:20px;border-radius:50%;background:var(--surface);border:1px solid var(--line);font-style:normal;font-size:11px;display:grid;place-items:center;color:var(--muted)}
.crm-hist .h-nota i{border-color:var(--accent);color:var(--warn)}.crm-hist .h-act i{border-color:var(--ok);color:var(--ok)}.crm-hist small{color:var(--muted)}
.crm-hist .h-correu i{border-color:var(--link);color:var(--link)}.crm-ml{background:var(--sunk);border-radius:4px;padding:6px 8px;margin-top:2px}.crm-ml div{color:var(--muted);font-size:13.5px}
.crm-nt{display:inline-block;background:#fff6dc;border-radius:4px;padding:2px 6px;white-space:pre-wrap}
</style>`);
