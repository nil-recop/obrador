/* RRHH: expedient de cada persona (dades, contractes, formació i certificacions, competències, avaluacions i documents), organigrama i matriu de competències.
   Els documents de l'expedient només es veuen dins de l'expedient. */

navAfegeix('Empresa', ['organigrama', 'Organigrama', 'M10 3h4v4h-4zM4 17h4v4H4zM16 17h4v4h-4zM12 7v5M6 17v-3h12v3'], 'personal');
DEPT.organigrama = 'Empresa';
const RH_DEPTS = ['Gerència', 'Administració', 'Recursos humans', 'Prevenció (PRL)', 'Obra', 'Oficina tècnica', 'Compres', 'Magatzem'];
const RH_CARRECS = ['Gerent', "Cap d'àrea", 'Cap de grup', "Cap d'obra", 'Cap de producció', "Ajudant d'obra", 'Encarregat/ada', 'Administratiu/iva', 'Tècnic/a de PRL', 'Tècnic/a de RRHH', 'Tècnic/a', 'Operari/ària', 'Altres'];
const RH_NIVELLS = ['—', '1 · Bàsic', '2 · Autònom', '3 · Avançat', '4 · Expert'];

/* ---------- Fitxa ---------- */
(() => {
  const c = M.personal.camps, i = c.findIndex((f) => f.k === 'nom') + 1;
  c.splice(i, 0, { k: 'dni', l: 'DNI / NIE', tp: 'text' }, { k: 'email', l: 'Correu', tp: 'text' }, { k: 'telefon', l: 'Telèfon', tp: 'text' },
    { k: 'departament', l: 'Departament', tp: 'sel', o: ['', ...RH_DEPTS] }, { k: 'carrec', l: "Càrrec a l'organigrama", tp: 'sel', o: ['', ...RH_CARRECS] }, { k: 'responsableId', l: 'Respon davant de', tp: 'persona' },
    { k: 'dataAlta', l: "Data d'alta", tp: 'date' }, { k: 'dataBaixa', l: 'Data de baixa', tp: 'date' });
})();
const _openRh = openForm;
openForm = function (mk, id, def) {
  _openRh(mk, id, def);
  if (mk !== 'personal' || !id) return;
  const cl = document.querySelector('#drawerHost footer [data-act="close"]');
  if (cl) cl.insertAdjacentHTML('beforebegin', `<button class="btn" data-act="rhObre" data-id="${esc(id)}">Obre l'expedient</button>`);
};
const _saveRh = saveForm;
saveForm = function () {
  const fm = $('#frm');
  if (fm && fm.dataset.mk === 'personal' && fm.dataset.id && fm.elements.responsableId) {
    const r = fm.elements.responsableId.value, id = fm.dataset.id;
    let x = r, n = 0; while (x && n++ < 50) { if (x === id) { toast('Aquesta persona no pot respondre davant d\'algú que depèn d\'ella.'); return; } x = (S.personal.find((p) => p.id === x) || {}).responsableId; }
  }
  return _saveRh();
};

/* ---------- Expedient ---------- */
const RH = { tab: 'dades' };
const RH_SUB = {
  contractes: { t: 'Contractes', s: 'contracte', camps: [['tipus', 'Tipus', 'sel', ['Indefinit', 'Temporal', 'Fix discontinu', 'Pràctiques', 'Formació', 'Altres']], ['inici', 'Inici', 'date'], ['fi', 'Fi (si n\'hi ha)', 'date'], ['jornada', 'Jornada (hores/setmana)', 'num'], ['categoria', 'Categoria del conveni', 'text'], ['notes', 'Notes', 'area']], cols: [['tipus', 'Tipus'], ['inici', 'Inici', 'd'], ['fi', 'Fi', 'v'], ['jornada', 'h/setm.'], ['categoria', 'Categoria']] },
  formacio: { t: 'Formació i certificacions', s: 'formació o certificació', camps: [['nom', 'Nom', 'text'], ['tipus', 'Tipus', 'sel', ['Formació PRL', 'Certificació professional', 'Carnet o habilitació', 'Reconeixement mèdic', 'Altra formació']], ['entitat', 'Entitat', 'text'], ['data', 'Data', 'date'], ['caducitat', 'Caduca el', 'date'], ['hores', 'Hores', 'num'], ['notes', 'Notes', 'area']], cols: [['nom', 'Nom'], ['tipus', 'Tipus'], ['data', 'Data', 'd'], ['caducitat', 'Caduca', 'v'], ['hores', 'Hores']] },
  avaluacions: { t: 'Avaluacions', s: 'avaluació', camps: [['data', 'Data', 'date'], ['avaluador', 'Avaluador/a', 'text'], ['puntuacio', 'Valoració global (1-5)', 'sel', ['', '1', '2', '3', '4', '5']], ['fortaleses', 'Punts forts', 'area'], ['millores', 'A millorar i objectius', 'area']], cols: [['data', 'Data', 'd'], ['avaluador', 'Avaluador/a'], ['puntuacio', 'Valoració'], ['millores', 'A millorar']] },
};
const _routeRh = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); if (h.startsWith('persona-')) return { v: 'persona', id: h.slice(8) }; if (h === 'organigrama') return { v: h }; return _routeRh(); };
const _viewRh = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'persona' && r.v !== 'organigrama') return _viewRh(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  return r.v === 'persona' ? rhHtml(r.id) : orgHtml();
};
const _navRh = navHtml;
navHtml = function (r) { return _navRh(r.v === 'persona' ? { v: 'personal' } : r); };
const venc = (d) => (!d ? '<span class="muted">—</span>' : d < today() ? `<b style="color:var(--bad)">${fmtD(d)}</b>` : d <= addDays(30) ? `<b style="color:var(--warn)">${fmtD(d)}</b>` : fmtD(d));
const rhDocs = (id) => S.fitxers.filter((f) => f.owner === 'persona:' + id && !f.paperera).sort((a, b) => String(b.actualitzat).localeCompare(String(a.actualitzat)));
function rhHtml(id) {
  const p = S.personal.find((x) => x.id === id);
  if (!p) return '<div class="empty"><b>No s\'ha trobat la persona</b><div><a class="btn" href="#personal">Torna a Personal</a></div></div>';
  const resp = S.personal.find((x) => x.id === p.responsableId), sub = S.personal.filter((x) => x.responsableId === id), horari = typeof horariPersonaHtml === 'function' && horariActiu();
  const tabs = [['dades', 'Dades'], ['contractes', 'Contractes'], ['formacio', 'Formació i certificacions'], ['competencies', 'Competències'], ['avaluacions', 'Avaluacions'], ['documents', 'Documents'], ...(horari ? [['horari', 'Horari i absències']] : [])];
  if (!tabs.some((t) => t[0] === RH.tab)) RH.tab = 'dades';
  const dd = (l, v) => `<dt>${l}</dt><dd>${v || '—'}</dd>`;
  let body = '';
  if (RH.tab === 'dades') body = `<section class="panel"><h2>Dades<span class="sp"></span>${CANWRITE ? `<button class="btn sm" data-act="edit" data-mk="personal" data-id="${esc(id)}">Edita</button>` : ''}</h2><div class="pb"><dl class="meta">
    ${dd('DNI / NIE', esc(p.dni))}${dd('Correu', esc(p.email))}${dd('Telèfon', esc(p.telefon))}${dd('Departament', esc(p.departament))}${dd('Càrrec', esc(p.carrec))}${dd('Respon davant de', resp ? `<a href="#persona-${esc(resp.id)}">${esc(resp.nom)}</a>` : '')}
    ${dd('Té al seu càrrec', sub.map((x) => `<a href="#persona-${esc(x.id)}">${esc(x.nom)}</a>`).join(', '))}${dd('Categoria', esc(p.categoria))}${dd('Vinculació', esc(p.vinculacio))}${dd('Alta', fmtD(p.dataAlta))}${dd('Baixa', p.dataBaixa ? fmtD(p.dataBaixa) : '')}${dd('Cost hora', p.costHora ? fmtM(p.costHora) : '')}
    ${dd('Formació PRL', venc(p.prl))}${dd('Aptitud laboral', venc(p.aptitud))}${dd('Carnets i habilitacions', venc(p.habilitacio))}${dd('Estat', pill(p.estat))}</dl>${p.notes ? `<div class="small" style="margin-top:8px;white-space:pre-wrap">${esc(p.notes)}</div>` : ''}</div></section>`;
  else if (RH_SUB[RH.tab]) {
    const c = RH_SUB[RH.tab], ls = (p[RH.tab] || []).map((x, i) => ({ x, i })).sort((a, b) => String(b.x.inici || b.x.data || '').localeCompare(String(a.x.inici || a.x.data || '')));
    body = `<section class="panel"><h2>${c.t}<span class="sp"></span>${CANWRITE ? `<button class="btn pri sm" data-act="rhSub" data-k="${RH.tab}">+ ${c.s[0].toUpperCase() + c.s.slice(1)}</button>` : ''}</h2>${ls.length ? `<div class="tw"><table><thead><tr>${c.cols.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${ls.map(({ x, i }) => `<tr data-act="rhSub" data-k="${RH.tab}" data-i="${i}">${c.cols.map(([k, , f], j) => `<td class="${j ? '' : 't-main'}">${f === 'd' ? fmtD(x[k]) : f === 'v' ? venc(x[k]) : esc(String(x[k] ?? '').slice(0, 80)) || '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="empty">Encara no n'hi ha cap.</div>`}</section>`;
  } else if (RH.tab === 'competencies') {
    const cat = (cfgEmp().competencies || []), v = p.competencies || {};
    body = `<section class="panel"><h2>Competències<span class="sp"></span><span class="small">El catàleg i el nivell requerit són a Valors predeterminats</span></h2>${cat.length ? `<div class="tw"><table><thead><tr><th>Competència</th><th>Nivell requerit</th><th>Nivell</th></tr></thead><tbody>${cat.map((k) => { const n = +v[k.nom] || 0, req = +k.requerit || 0; return `<tr style="cursor:default"><td class="t-main">${esc(k.nom)}</td><td>${req ? esc(RH_NIVELLS[req]) : '<span class="muted">—</span>'}</td><td><select class="ed txt" data-rhcomp="${esc(k.nom)}" aria-label="Nivell de ${esc(k.nom)}" ${CANWRITE ? '' : 'disabled'} style="${req && n < req ? 'border-color:var(--bad)' : ''}">${RH_NIVELLS.map((l, j) => `<option value="${j}" ${j === n ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">Encara no hi ha catàleg de competències. Crea'l a <a href="#valors">Valors predeterminats</a>.</div>`}</section>`;
  } else if (RH.tab === 'documents') {
    const ds = rhDocs(id);
    body = `<section class="panel"><h2>Documents de l'expedient<span class="sp"></span>${CANWRITE && ASSETS ? `<label class="btn pri sm" for="rh-up">Puja documents</label><input type="file" id="rh-up" data-id="${esc(id)}" multiple hidden>` : ''}</h2><div class="pb small">Només es veuen aquí, a l'expedient. Contractes signats, DNI, titulacions, certificats…</div>${ds.length ? `<div class="tw"><table><tbody>${ds.map((f) => `<tr data-act="veuDoc" data-id="${esc(f.id)}"><td class="t-main">${ficon(f.nom)} ${esc(f.nom)}</td><td>${fmtDT(f.actualitzat)}</td><td>${CANWRITE ? `<button class="btn sm" data-act="rhDocTreu" data-id="${esc(f.id)}">Treu</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Encara no hi ha documents.</div>'}</section>`;
  } else if (RH.tab === 'horari') body = horariPersonaHtml(id);
  return `<div class="crumb"><a href="#personal">Personal</a> / Expedient</div>
  <div class="head"><div><div class="eyebrow">Empresa · Expedient</div><h1>${esc(p.nom)}</h1><div class="muted" style="margin-top:4px">${[p.carrec, p.departament].filter(Boolean).map(esc).join(' · ')}</div></div>${pill(p.estat)}</div>
  <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${RH.tab === k}" data-act="rhTab" data-v="${k}" class="${RH.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
}
/* Formulari d'un element (contracte, formació, avaluació) */
let RHS = null;
function rhSub(k, i) {
  const pid = route().id, p = S.personal.find((x) => x.id === pid); if (!p) return;
  const c = RH_SUB[k], x = i == null ? {} : (p[k] || [])[i] || {}, dis = CANWRITE ? '' : 'disabled';
  RHS = { pid, k, i };
  const fld = ([kk, l, tp, o]) => `<div class="fld${tp === 'area' ? ' w' : ''}"><label for="rhs-${kk}">${l}</label>${tp === 'sel' ? `<select id="rhs-${kk}" name="${kk}" ${dis}>${o.map((v) => `<option ${v === (x[kk] ?? '') ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : tp === 'area' ? `<textarea id="rhs-${kk}" name="${kk}" ${dis}>${esc(x[kk] || '')}</textarea>` : `<input id="rhs-${kk}" name="${kk}" type="${tp === 'date' ? 'date' : tp === 'num' ? 'number' : 'text'}" ${tp === 'num' ? 'step="any" min="0"' : ''} value="${esc(x[kk] ?? '')}" ${dis}>`}</div>`;
  drawer(`${i == null ? 'Nou' : ''} ${c.s} · ${p.nom}`.trim(), `<form id="rhs" class="fgrid" novalidate>${c.camps.map(fld).join('')}</form>`,
    CANWRITE ? `${i == null ? '' : '<button class="btn danger" data-act="rhSubTreu">Elimina</button>'}<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="rhSubDesa">Desa</button>` : '<span class="sp"></span><button class="btn" data-act="close">Tanca</button>');
}
async function rhDesaP(p, canvis, msg) { const { id, ...r } = p; try { await save('personal', id, { ...r, ...canvis }); } catch (x) { return false; } if (msg) toast(msg); return true; }
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'rhObre') { closeDrawer(); RH.tab = 'dades'; location.hash = 'persona-' + a.dataset.id; }
  else if (t === 'rhTab') { e.preventDefault(); RH.tab = a.dataset.v; paint(); }
  else if (t === 'rhSub') rhSub(a.dataset.k, a.dataset.i == null ? null : +a.dataset.i);
  else if ((t === 'rhSubDesa' || t === 'rhSubTreu') && RHS) {
    const p = S.personal.find((x) => x.id === RHS.pid), c = RH_SUB[RHS.k], l = (p[RHS.k] || []).slice();
    if (t === 'rhSubTreu') { if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma: elimina'; return; } l.splice(RHS.i, 1); }
    else {
      const fm = $('#rhs'), x = {}; c.camps.forEach(([k, , tp]) => { const v = fm.elements[k].value; x[k] = tp === 'num' ? (v === '' ? '' : +v) : v; });
      if (RHS.k === 'formacio' && !String(x.nom).trim()) { toast('Falta el nom.'); return; }
      if (RHS.k === 'contractes' && !x.inici) { toast('Falta la data d\'inici.'); return; }
      if ((x.fi && x.inici && x.fi < x.inici) || (x.caducitat && x.data && x.caducitat < x.data)) { toast('Hi ha una data de fi anterior a la d\'inici.'); return; }
      if (RHS.i == null) l.push(x); else l[RHS.i] = x;
    }
    if (await rhDesaP(p, { [RHS.k]: l }, t === 'rhSubTreu' ? 'Eliminat.' : 'Desat.')) { logA(`Expedient de ${p.nom}: ${c.t.toLowerCase()} actualitzat`); RHS = null; closeDrawer(); }
  } else if (t === 'rhDocTreu') {
    e.stopPropagation(); const f = S.fitxers.find((x) => x.id === a.dataset.id); if (!f) return;
    if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma'; return; }
    const { id, ...r } = f; try { await save('fitxers', id, { ...r, paperera: true }); } catch (x) { return; } toast('Document tret (és a la paperera).');
  }
}, true);
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.rhcomp != null) { const p = S.personal.find((x) => x.id === route().id); if (!p) return; await rhDesaP(p, { competencies: { ...(p.competencies || {}), [t.dataset.rhcomp]: +t.value } }, 'Nivell desat.'); }
  else if (t.id === 'rh-up' && t.files.length) {
    if (!ASSETS) return; const pid = t.dataset.id, fs = [...t.files]; t.value = '';
    for (const file of fs) {
      try { const r = await ASSETS.upload(file, { type: OKT[fext(file.name)] }); await save('fitxers', newId('f'), { nom: file.name, owner: 'persona:' + pid, carpeta: 'Expedient', etiquetes: '', versions: [{ asset: r.id, nom: file.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] }); }
      catch (x) { toast(`No s'ha pogut pujar ${file.name}.`); return; }
    }
    toast(fs.length === 1 ? 'Document pujat.' : `${fs.length} documents pujats.`);
  }
});

/* ---------- Organigrama i matriu de competències ---------- */
(() => { const s = document.createElement('style'); s.textContent = `.org,.org ul{list-style:none;margin:0;padding:0}.org ul{margin-left:22px;border-left:1px solid var(--line);padding-left:14px}.org li{margin:8px 0;position:relative}.org ul>li::before{content:'';position:absolute;left:-14px;top:20px;width:12px;border-top:1px solid var(--line)}.org .nd{display:inline-flex;flex-direction:column;border:1px solid var(--line);border-radius:6px;padding:7px 11px;background:var(--surface);cursor:pointer;min-width:180px;max-width:100%}.org .nd:hover{border-color:var(--accent)}.org .nd small{color:var(--muted);font-size:12px}.comp td.gap{background:color-mix(in srgb,var(--bad) 14%,transparent);font-weight:600}.comp th{font-size:11px}`; document.head.append(s); })();
function orgHtml() {
  const ps = S.personal.filter((p) => p.estat !== 'Inactiu'), ids = new Set(ps.map((p) => p.id));
  const fills = (id) => ps.filter((p) => p.responsableId === id).sort((a, b) => RH_CARRECS.indexOf(a.carrec) - RH_CARRECS.indexOf(b.carrec) || String(a.nom).localeCompare(String(b.nom), 'ca'));
  const nd = (p, n = 0) => { const f = n < 20 ? fills(p.id) : []; return `<li><span class="nd" data-act="rhObre" data-id="${esc(p.id)}" tabindex="0"><b>${esc(p.nom)}</b><small>${esc([p.carrec, p.departament].filter(Boolean).join(' · ') || p.categoria || '')}</small></span>${f.length ? `<ul>${f.map((x) => nd(x, n + 1)).join('')}</ul>` : ''}</li>`; };
  const arrels = ps.filter((p) => !p.responsableId || !ids.has(p.responsableId)), amb = arrels.filter((p) => fills(p.id).length || p.carrec === 'Gerent'), soles = arrels.filter((p) => !amb.includes(p));
  const cat = cfgEmp().competencies || [];
  const gaps = cat.map((k) => ps.filter((p) => +k.requerit && (+(p.competencies || {})[k.nom] || 0) < +k.requerit).length);
  return `<div class="head"><div><div class="eyebrow">Empresa</div><h1>Organigrama</h1></div></div>
  <section class="panel" style="margin-bottom:16px"><h2>Estructura<span class="sp"></span><span class="small">Es fa amb «Respon davant de» a la fitxa de cada persona</span></h2><div class="pb">${ps.length ? `${amb.length ? `<ul class="org">${amb.sort((a, b) => RH_CARRECS.indexOf(a.carrec) - RH_CARRECS.indexOf(b.carrec)).map((p) => nd(p)).join('')}</ul>` : ''}${soles.length ? `<div class="small" style="margin:14px 0 6px">Sense responsable assignat (${soles.length})</div><ul class="org" style="display:flex;flex-wrap:wrap;gap:8px">${soles.map((p) => `<li style="margin:0">${nd(p).slice(4)}`).join('')}</ul>` : ''}` : '<div class="empty">Encara no hi ha personal.</div>'}</div></section>
  <section class="panel"><h2>Matriu de competències</h2>${cat.length && ps.length ? `<div class="tw"><table class="comp"><thead><tr><th>Persona</th>${cat.map((k) => `<th class="num">${esc(k.nom)}${+k.requerit ? `<br><span class="small">req. ${+k.requerit}</span>` : ''}</th>`).join('')}</tr></thead><tbody>
   ${ps.sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca')).map((p) => `<tr data-act="rhComp" data-id="${esc(p.id)}"><td class="t-main">${esc(p.nom)}<span class="l2">${esc(p.carrec || '')}</span></td>${cat.map((k) => { const n = +(p.competencies || {})[k.nom] || 0; return `<td class="num ${+k.requerit && n < +k.requerit ? 'gap' : ''}">${n || '·'}</td>`; }).join('')}</tr>`).join('')}
   <tr class="cap"><td>Persones per sota del requerit</td>${gaps.map((g) => `<td class="num">${g || '—'}</td>`).join('')}</tr></tbody></table></div><div class="pb small">Nivells: 1 bàsic, 2 autònom, 3 avançat, 4 expert. En vermell, per sota del nivell requerit.</div>`
    : `<div class="empty">${cat.length ? 'Encara no hi ha personal.' : 'Crea el catàleg de competències a <a href="#valors">Valors predeterminats</a>.'}</div>`}</section>`;
}
document.addEventListener('click', (e) => { const a = e.target.closest('[data-act="rhComp"]'); if (a) { RH.tab = 'competencies'; location.hash = 'persona-' + a.dataset.id; } });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.org .nd')) e.target.click(); });

/* Catàleg de competències a Valors predeterminats */
let RHC = null;
const _cfgRh = estrConfigHtml;
estrConfigHtml = function () {
  if (!RHC) RHC = JSON.parse(JSON.stringify(cfgEmp().competencies || []));
  const st = 'border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:5px;padding:7px 10px;font:inherit', dis = CANWRITE ? '' : 'disabled';
  return _cfgRh() + `<section class="panel" style="margin-bottom:16px"><h2>Competències del personal</h2><div class="pb"><div class="small" style="margin-bottom:8px">Catàleg per a la matriu de competències (Organigrama) i nivell mínim que es demana.</div>
   <div style="display:grid;grid-template-columns:minmax(0,1fr) 170px auto;gap:6px;align-items:center">${RHC.map((k, i) => `<input data-rhc="${i}" data-rk="nom" value="${esc(k.nom || '')}" aria-label="Competència" style="${st}" ${dis}><select data-rhc="${i}" data-rk="requerit" aria-label="Nivell requerit" style="${st}" ${dis}>${RH_NIVELLS.map((l, j) => `<option value="${j}" ${j === (+k.requerit || 0) ? 'selected' : ''}>${j ? l : 'Sense mínim'}</option>`).join('')}</select>${CANWRITE ? `<button class="btn sm" data-act="rhcTreu" data-i="${i}" aria-label="Treu">×</button>` : '<span></span>'}`).join('')}</div>
   ${CANWRITE ? '<div style="margin-top:8px;display:flex;gap:8px"><button class="btn sm" data-act="rhcMes">+ Competència</button><button class="btn sm pri" data-act="rhcDesa">Desa les competències</button></div>' : ''}</div></section>`;
};
document.addEventListener('input', (e) => { const t = e.target; if (t.dataset.rhc != null && RHC) RHC[+t.dataset.rhc][t.dataset.rk] = t.dataset.rk === 'requerit' ? +t.value : t.value; });
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a || !RHC) return; const t = a.dataset.act;
  if (t === 'rhcMes') { RHC.push({ nom: '', requerit: 0 }); paint(); }
  else if (t === 'rhcTreu') { RHC.splice(+a.dataset.i, 1); paint(); }
  else if (t === 'rhcDesa') {
    const l = RHC.map((k) => ({ nom: String(k.nom || '').trim(), requerit: +k.requerit || 0 })).filter((k) => k.nom);
    if (new Set(l.map((k) => k.nom.toLowerCase())).size < l.length) { toast('Hi ha competències repetides.'); return; }
    const { id, ...p } = cfgEmp(); try { await save('config', 'empresa', { ...p, competencies: l }); } catch (x) { return; } RHC = null; toast('Competències desades.'); paint();
  }
});

/* ---------- Avisos al tauler ---------- */
function rhAvisos() {
  const lim = addDays(30), out = [];
  S.personal.filter((p) => p.estat !== 'Inactiu').forEach((p) => {
    (p.contractes || []).forEach((c) => { if (c.fi && c.fi <= lim && c.fi >= addDays(-60)) out.push({ p, d: c.fi, tx: `Contracte ${String(c.tipus || '').toLowerCase()} ${c.fi < today() ? 'acabat' : 'acaba'}` }); });
    (p.formacio || []).forEach((f) => { if (f.caducitat && f.caducitat <= lim) out.push({ p, d: f.caducitat, tx: `${f.nom} ${f.caducitat < today() ? 'caducat' : 'caduca'}` }); });
  });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const _dashRh = dashHtml;
dashHtml = function () {
  const h = _dashRh(), av = rhAvisos(); if (!av.length) return h;
  const panel = `<section class="panel" style="margin-bottom:16px"><h2>Personal: venciments propers<span class="sp"></span><a class="btn sm" href="#organigrama">Organigrama</a></h2><ul class="alist">${av.slice(0, 8).map((x) => `<li data-act="rhObre" data-id="${esc(x.p.id)}"><span class="dot t-${x.d < today() ? 'bad' : 'warn'}"></span><div class="tx">${esc(x.p.nom)} · ${esc(x.tx)}<small>${fmtD(x.d)}</small></div></li>`).join('')}</ul></section>`;
  const i = h.indexOf('<div class="grid2">'); return i < 0 ? h + panel : h.slice(0, i) + panel + h.slice(i);
};
