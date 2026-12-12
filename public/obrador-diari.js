/* Dia a dia de l'obra: diari d'obra (des del mòbil, amb fotos), tauler del cap d'obra, documentació dels subcontractistes
   i previsió de tresoreria. Col·lecció nova «diari» dins la mateixa taula de documents: no cal cap canvi a la base de dades. */

/* ---------- Diari d'obra ---------- */
S.diari = [];
COLS.push('diari');
const DI_TEMPS = ['Sol', 'Núvol', 'Pluja', 'Vent fort', 'Fred o gel', 'Calor extrema'];
const DI_JORN = ['Normal', 'Parcial per meteorologia', 'Aturada', 'Festiu o sense activitat'];
Object.assign(TONE, { Normal: 'ok', 'Parcial per meteorologia': 'warn', Aturada: 'bad', 'Festiu o sense activitat': 'neu' });
M.diari = { t: "Diari d'obra", s: 'entrada', tit: 'resum', camps: [
  { k: 'data', l: 'Data', tp: 'date', req: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1 },
  { k: 'temps', l: 'Temps', tp: 'sel', o: DI_TEMPS }, { k: 'jornada', l: 'Jornada', tp: 'sel', o: DI_JORN },
  { k: 'personal', l: 'Persones pròpies', tp: 'num' }, { k: 'hores', l: 'Hores', tp: 'num' },
  { k: 'subcontractes', l: 'Subcontractes presents', tp: 'text', w: 1, ph: 'Paletes Garcia (3), Electricitat Puig (2)…' },
  { k: 'feina', l: 'Feina feta', tp: 'area', w: 1 }, { k: 'materials', l: 'Material i albarans rebuts', tp: 'area', w: 1, ph: 'Albarà 1234 de Formigons X: 12 m³ HA-25…' },
  { k: 'visites', l: 'Visites i ordres de la direcció facultativa', tp: 'area', w: 1 }, { k: 'incidencies', l: 'Incidències i riscos', tp: 'area', w: 1 },
  { k: 'autor', l: 'Redactat per', tp: 'text' }],
  cols: ['data', 'obraId', 'temps', 'jornada', 'personal', 'hores', { l: 'Feina feta', f: (o) => `<span class="muted">${esc(String(o.feina || '').slice(0, 70))}${String(o.feina || '').length > 70 ? '…' : ''}</span>` },
    { l: 'Fotos', num: 1, f: (o) => ((o.fotos || []).length || '<span class="muted">—</span>') }, { l: 'Incidències', f: (o) => (String(o.incidencies || '').trim() ? pill('Amb incidències').replace('t-neu', 't-warn') : '') }] };
navAfegeix('Obres', ['diari', "Diari d'obra", 'M5 4h11l3 3v13H5zM8 9h8M8 13h8M8 17h5'], 'parts');
navAfegeix('Obres', ['capobra', 'Les meves obres', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0'], null);
(() => { const g = NAV.find((x) => x.g === 'Obres'); if (g) { const i = g.items.findIndex((x) => x[0] === 'capobra'); const [it] = g.items.splice(i, 1); g.items.unshift(it); } })();
Object.assign(DEPT, { diari: 'Obres', capobra: 'Obres' });

const DI = { fotos: [], pujant: 0 };
const _openDi = openForm;
openForm = function (mk, id, def) {
  if (mk === 'diari' && !id) { const ob = (def && def.obraId) || mv('diari').obra || ''; def = { data: today(), obraId: ob, temps: 'Sol', jornada: 'Normal', autor: (ME && ME.name) || '', ...(def || {}) }; }
  _openDi(mk, id, def);
  if (mk === 'diari') {
    const r = id ? S.diari.find((x) => x.id === id) : null; DI.fotos = (r && r.fotos ? r.fotos.slice() : []);
    const b = $('#drawerHost .body'); if (!b) return;
    b.insertAdjacentHTML('beforeend', `<div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><b style="flex:1">Fotos</b>
      ${CANWRITE ? `<button class="btn sm" data-act="diParts" type="button">Omple amb els parts del dia</button>${ASSETS ? '<label class="btn sm" for="di-foto">Fes o afegeix fotos</label><input type="file" id="di-foto" accept="image/*" capture="environment" multiple hidden>' : ''}` : ''}</div>
      <ul class="vers" id="di-fotos"></ul>${ASSETS || !CANWRITE ? '' : '<div class="small">Per afegir fotos cal permís per pujar fitxers.</div>'}<div class="small">Les fotos es desen a Documents de l'obra, a la carpeta «${esc(CARP_OBRA[5])}».</div></div>`);
    diFotosPinta();
  }
};
function diFotosPinta() {
  const u = $('#di-fotos'); if (!u) return;
  u.innerHTML = DI.fotos.map((fid, i) => { const f = S.fitxers.find((x) => x.id === fid); return `<li>${ficon(f ? f.nom : 'jpg')}<div class="tx">${esc(f ? f.nom : 'Foto')}</div>${f ? `<button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(fid)}">Veure</button>` : ''}${CANWRITE ? `<button class="btn sm" type="button" data-act="diFotoTreu" data-i="${i}" aria-label="Treu del diari">×</button>` : ''}</li>`; }).join('')
    + (DI.pujant ? `<li class="muted">Pujant ${DI.pujant} foto${DI.pujant > 1 ? 's' : ''}…</li>` : '') || '<li class="muted">Sense fotos.</li>';
}
const _readDi = readForm;
readForm = function () { const r = _readDi(); if (r.mk === 'diari') r.o.fotos = DI.fotos.slice(); return r; };
const _saveDi = saveForm;
saveForm = async function () {
  const fm = $('#frm');
  if (fm && fm.dataset.mk === 'diari') {
    if (DI.pujant) { toast('Espera que acabin de pujar les fotos.'); return; }
    const d = fm.elements.data.value, o = fm.elements.obraId.value, ex = S.diari.find((x) => x.obraId === o && x.data === d && x.id !== fm.dataset.id);
    if (ex) { toast(`Ja hi ha una entrada del ${fmtD(d)} per a aquesta obra. Obre-la i completa-la.`); return; }
  }
  return _saveDi();
};
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'di-foto') return;
  const fl = [...e.target.files]; e.target.value = ''; if (!fl.length || !ASSETS) return;
  const fm = $('#frm'), oid = fm && fm.elements.obraId.value, d = (fm && fm.elements.data.value) || today();
  if (!oid) { toast("Tria primer l'obra."); return; }
  DI.pujant += fl.length; diFotosPinta();
  for (const file of fl) {
    const ext = fext(file.name), type = OKT[ext] || (file.type && file.type.startsWith('image/') ? file.type : '');
    try {
      if (!/^image\/(png|jpeg|gif|webp)$/.test(type)) { toast(`«${file.name}»: format d'imatge no admès (JPG, PNG, WebP o GIF).`); continue; }
      if (file.size > 20 * 1048576) { toast(`«${file.name}» supera el límit de 20 MB.`); continue; }
      const r = await ASSETS.upload(file, { type }), nom = `Diari ${d} · ${file.name}`, fid = newId('f');
      await save('fitxers', fid, { nom, owner: oid, carpeta: CARP_OBRA[5], etiquetes: 'diari d\'obra', versions: [{ asset: r.id, nom: file.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] });
      DI.fotos.push(fid);
    } catch (x) { toast(`No s'ha pogut pujar «${file.name}».`); }
    finally { DI.pujant--; diFotosPinta(); }
  }
});
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'diFotoTreu') { DI.fotos.splice(+a.dataset.i, 1); diFotosPinta(); }
  else if (t === 'diParts') {
    const fm = $('#frm'); if (!fm) return; const o = fm.elements.obraId.value, d = fm.elements.data.value;
    const ps = S.parts.filter((p) => p.obraId === o && p.data === d);
    if (!ps.length) { toast(`No hi ha parts de treball del ${fmtD(d)} per a aquesta obra.`); return; }
    fm.elements.personal.value = new Set(ps.map((p) => String(p.personaId || p.treballador || '').trim().toLowerCase())).size;
    fm.elements.hores.value = Math.round(sum(ps, (p) => +p.hores) * 100) / 100;
    const fe = [...new Set(ps.map((p) => String(p.feina || '').trim()).filter(Boolean))];
    if (fe.length) fm.elements.feina.value = [fm.elements.feina.value.trim(), ...fe.filter((x) => !fm.elements.feina.value.includes(x))].filter(Boolean).join('\n');
    toast(`${ps.length} parts: ${fm.elements.personal.value} persones, ${fmtN(+fm.elements.hores.value)} h.`);
  } else if (t === 'diImprimeix') diImprimeix();
  else if (t === 'diAvui') { const ex = S.diari.find((x) => x.obraId === a.dataset.id && x.data === today()); openForm('diari', ex ? ex.id : null, ex ? null : { obraId: a.dataset.id }); }
});
/* Llista del diari: més recent primer i botó d'imprimir */
const _listDi = listPage;
listPage = function (mk) { const h = _listDi(mk); return mk === 'diari' ? h.replace('<span class="sp"></span>', '<span class="sp"></span><button class="btn" data-act="diImprimeix">Imprimeix</button>') : h; };
function diImprimeix() {
  const st = mv('diari'), rows = S.diari.filter((x) => !st.obra || x.obraId === st.obra).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  if (!rows.length) { toast('No hi ha entrades per imprimir.'); return; }
  const tx = (l, v) => (String(v || '').trim() ? `<p><b>${l}:</b> ${esc(v).replace(/\n/g, '<br>')}</p>` : '');
  const html = `<!doctype html><html lang="ca"><meta charset="utf-8"><title>Diari d'obra</title><style>body{font:10.5pt/1.45 system-ui,sans-serif;max-width:800px;margin:24px auto;padding:0 18px}h1{font-size:18pt}article{border-top:1px solid #999;padding:8px 0;break-inside:avoid}h2{font-size:12pt;margin:0 0 4px}p{margin:3px 0}.no-print{margin-bottom:10px}@media print{.no-print{display:none}}</style>
  <div class="no-print"><button onclick="print()">Imprimeix o desa en PDF</button></div><h1>Diari d'obra${st.obra ? ' · ' + esc(obraTxt(st.obra)) : ''}</h1>
  ${rows.map((r) => `<article><h2>${fmtD(r.data)}${st.obra ? '' : ' · ' + esc(obraTxt(r.obraId))}</h2><p>${esc(r.temps || '')} · ${esc(r.jornada || '')} · ${r.personal ?? '—'} persones · ${r.hores ? fmtN(r.hores) + ' h' : '—'}${(r.fotos || []).length ? ` · ${r.fotos.length} fotos` : ''}</p>
  ${tx('Subcontractes', r.subcontractes)}${tx('Feina feta', r.feina)}${tx('Material i albarans', r.materials)}${tx('Visites i ordres', r.visites)}${tx('Incidències', r.incidencies)}${r.autor ? `<p class="muted"><i>${esc(r.autor)}</i></p>` : ''}</article>`).join('')}</html>`;
  const w = window.open('', '_blank'); if (!w) { toast("El navegador ha bloquejat la finestra nova."); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

/* ---------- Les meves obres (tauler del cap d'obra) ---------- */
const CAPS = ['cap', 'capProd', 'capGrup', 'capArea'];
const capNoms = () => [...new Set(S.obres.flatMap((o) => CAPS.map((k) => String(o[k] || '').trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
function capTriat() {
  const ns = capNoms(); let v = ''; try { v = localStorage.getItem('obrador-cap') || ''; } catch (e) { /* sense emmagatzematge */ }
  if (v && ns.includes(v)) return v;
  const me = String((ME && ME.name) || '').toLowerCase(); return ns.find((n) => me && n.toLowerCase() === me) || '';
}
const _routeCap = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return ['capobra', 'tresoreria'].includes(h) ? { v: h } : _routeCap(); };
const _viewCap = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'capobra' && r.v !== 'tresoreria') return _viewCap(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  return r.v === 'capobra' ? capHtml() : tresHtml();
};
function capHtml() {
  const ns = capNoms(), cap = capTriat(), t = today(), mes = t.slice(0, 7), dl = new Date(); dl.setDate(dl.getDate() - ((dl.getDay() + 6) % 7)); const dilluns = new Date(dl - dl.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const obs = S.obres.filter((o) => ['En execució', 'Preparació', 'Aturada', 'Recepció provisional'].includes(o.estat) && (!cap || CAPS.some((k) => String(o[k] || '').trim() === cap))).sort((a, b) => String(a.codi).localeCompare(String(b.codi)));
  let alertes = 0;
  const cards = obs.map((o) => {
    const f = fin(o.id), ec = econ(o.id), av = [];
    const di = S.diari.filter((x) => x.obraId === o.id).sort((a, b) => String(b.data).localeCompare(String(a.data))), avui = di.find((x) => x.data === t);
    const ts = S.tasques.filter((x) => x.obraId === o.id && x.estat !== 'Feta'), endarr = ts.filter((x) => (x.fi || x.limit) && (x.fi || x.limit) < t), bloq = ts.filter((x) => x.estat === 'Bloquejada');
    const qo = S.qualitat.filter((x) => x.obraId === o.id && x.estat !== 'Tancada'), cps = S.comandes.filter((x) => x.obraId === o.id && x.estat === 'Sol·licitada');
    const hs = sum(S.parts.filter((p) => p.obraId === o.id && p.data >= dilluns && p.data <= t), (p) => +p.hores);
    const certMes = S.certificacions.some((c) => c.obraId === o.id && String(c.mes || c.data || '').slice(0, 7) === mes);
    if (endarr.length) av.push(['bad', `${endarr.length} tasques fora de termini`]);
    if (bloq.length) av.push(['bad', `${bloq.length} tasques bloquejades`]);
    if (qo.length) av.push([qo.some((x) => x.gravetat === 'Greu') ? 'bad' : 'warn', `${qo.length} anotacions de qualitat i seguretat obertes`]);
    if (cps.length) av.push(['info', `${cps.length} comandes per aprovar`]);
    if (!certMes && o.estat === 'En execució' && +t.slice(8) >= 20) av.push(['warn', 'Certificació del mes encara no creada']);
    if (!avui && o.estat === 'En execució') av.push(['neu', "Diari d'avui pendent"]);
    alertes += av.filter((x) => x[0] !== 'neu').length;
    return `<section class="panel"><h2><a href="#obra-${esc(o.id)}" style="color:inherit;text-decoration:none"><span class="code">${esc(o.codi || '')}</span> ${esc(o.nom || '')}</a><span class="sp"></span>${pill(o.estat)}</h2><div class="pb">
      <div style="margin-bottom:8px">${avancHtml(o.id)}</div>
      <dl class="meta"><dt>Contracte</dt><dd class="mono">${fmtM(ec.vigent)}</dd><dt>Certificat</dt><dd class="mono">${fmtM(f.certificat)}</dd><dt>Marge net</dt><dd class="mono" style="color:${ec.netPct == null ? 'inherit' : ec.netPct < 0 ? 'var(--bad)' : 'var(--ok)'}">${p1(ec.netPct)}</dd><dt>Hores aquesta setmana</dt><dd class="mono">${fmtN(hs)}</dd><dt>Darrer diari</dt><dd>${di[0] ? fmtD(di[0].data) : '—'}</dd></dl>
      ${av.length ? `<ul class="alist" style="margin-top:8px">${av.map(([tn, tx]) => `<li class="t-${tn}" style="cursor:default"><span class="dot"></span><div class="tx">${esc(tx)}</div></li>`).join('')}</ul>` : '<div class="small" style="margin-top:8px;color:var(--ok)">Tot al dia.</div>'}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${CANWRITE ? `<button class="btn ${avui ? '' : 'pri'} sm" data-act="diAvui" data-id="${esc(o.id)}">${avui ? "Completa el diari d'avui" : "Diari d'avui"}</button><button class="btn sm" data-act="new" data-mk="parts" data-def='${esc(JSON.stringify({ obraId: o.id }))}'>+ Part</button><button class="btn sm" data-act="new" data-mk="qualitat" data-def='${esc(JSON.stringify({ obraId: o.id }))}'>+ Incidència</button>` : ''}<a class="btn sm" href="#obra-${esc(o.id)}">Obre l'obra</a></div>
    </div></section>`;
  });
  return `<div class="head"><div><div class="eyebrow">Obres</div><h1>Les meves obres</h1></div><span class="sp"></span>
   <select id="cap-tria" aria-label="Cap d'obra" style="border:1px solid var(--line);background:var(--surface);border-radius:5px;padding:7px 10px"><option value="">Totes les obres actives</option>${ns.map((n) => `<option ${n === cap ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="small" style="margin:-4px 0 14px">${cap ? `Obres on <b>${esc(cap)}</b> és cap d'obra, de producció, de grup o d'àrea.` : 'Tria un cap per veure només les seves obres. Els noms surten de la fitxa de cada obra.'} ${obs.length} obres · ${alertes} avisos.</div>
  ${obs.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:16px;align-items:start">${cards.join('')}</div>` : '<div class="empty"><b>Cap obra activa</b>Assigna el cap a la fitxa de l\'obra («Edita l\'obra»).</div>'}`;
}
document.addEventListener('change', (e) => { if (e.target.id === 'cap-tria') { try { localStorage.setItem('obrador-cap', e.target.value); } catch (x) { /* res */ } paint(); } });

/* ---------- Subcontractistes: documentació i venciments ---------- */
const TER_DOCS = [['rc', 'Assegurança RC'], ['ss', 'Certificat Seguretat Social'], ['hisenda', 'Certificat Hisenda'], ['prlDoc', 'Documentació PRL / CAE']];
(() => {
  const c = M.tercers.camps, i = c.findIndex((f) => f.k === 'notes'), nous = [...TER_DOCS.map(([k, l]) => ({ k, l: l + ' (venciment)', tp: 'date' })), { k: 'rea', l: 'Inscrit al REA', tp: 'sel', o: ['Per verificar', 'Sí', 'No'] }].filter((f) => !c.some((x) => x.k === f.k));
  c.splice(i < 0 ? c.length : i, 0, ...nous);
  M.tercers.cols = M.tercers.cols.filter((x) => x !== 'telefon2' && x !== 'email').concat([{ l: 'Documentació', f: (o) => terDocPill(o) }]);
})();
function terDocEstat(o) {
  const ds = TER_DOCS.map(([k]) => o[k]).filter(Boolean);
  if (!ds.length && o.rea !== 'No') return 'Sense dades';
  if (ds.some((d) => d < today()) || o.rea === 'No') return 'Vençuda';
  if (ds.some((d) => d <= addDays(30))) return 'Venç aviat';
  return ds.length < TER_DOCS.length ? 'Incompleta' : 'Vigent';
}
Object.assign(TONE, { Vigent: 'ok', 'Venç aviat': 'warn', Incompleta: 'warn', 'Sense dades': 'neu' });
const terDocPill = (o) => pill(terDocEstat(o));
function terAvisos() {
  const out = [], lim = addDays(30);
  S.tercers.forEach((o) => {
    TER_DOCS.forEach(([k, l]) => { if (o[k] && o[k] <= lim) out.push({ o, d: o[k], tone: o[k] < today() ? 'bad' : 'warn', tx: `${o.nom} · ${l}`, sub: `${o[k] < today() ? 'Vençut' : 'Venç'} el ${fmtD(o[k])}` }); });
    if (o.rea === 'No') out.push({ o, d: '0', tone: 'bad', tx: `${o.nom} · no inscrit al REA`, sub: 'Cal per subcontractar en obra' });
  });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const terDe = (nom) => { const n = nomNet(nom); return n ? S.tercers.find((t) => nomNet(t.nom) === n) : null; };
function cpDocAvis() {
  const el = $('#cp-doc'), fm = $('#frm'); if (!el || !fm || !fm.elements.proveidor) return;
  const t = terDe(fm.elements.proveidor.value), e = t && terDocEstat(t);
  el.innerHTML = !t ? '' : e === 'Vençuda' ? `<span style="color:var(--bad);font-weight:600">Atenció: ${esc(t.nom)} té documentació vençuda.</span> Revisa-la a Subcontractistes abans d'aprovar la comanda.` : e === 'Venç aviat' ? `<span style="color:var(--warn)">${esc(t.nom)}: hi ha documents que vencen en menys de 30 dies.</span>` : e === 'Vigent' ? `<span style="color:var(--ok)">${esc(t.nom)}: documentació vigent.</span>` : '';
}
const _openCp = openForm;
openForm = function (mk, id, def) {
  _openCp(mk, id, def);
  if (mk === 'comandes') { const fm = $('#frm'); if (fm) { fm.insertAdjacentHTML('afterend', '<div id="cp-doc" class="small"></div>'); cpDocAvis(); } }
};
document.addEventListener('input', (e) => { if (e.target.id === 'fld-proveidor') cpDocAvis(); });

/* ---------- Avisos al tauler ---------- */
const _dashDi = dashHtml;
dashHtml = function () {
  const h = _dashDi(), av = terAvisos(); if (!av.length) return h;
  const panel = `<section class="panel" style="margin-bottom:16px"><h2>Subcontractistes: documentació<span class="sp"></span><a class="btn sm" href="#tercers">Subcontractistes</a></h2><ul class="alist">${av.slice(0, 6).map((x) => `<li data-act="edit" data-mk="tercers" data-id="${esc(x.o.id)}" class="t-${x.tone}"><span class="dot"></span><div class="tx">${esc(x.tx)}<small>${esc(x.sub)}</small></div></li>`).join('')}</ul></section>`;
  const i = h.indexOf('<div class="grid2">'); return i < 0 ? h + panel : h.slice(0, i) + panel + h.slice(i);
};

/* ---------- Tresoreria: previsió de cobraments i pagaments ---------- */
navAfegeix('Administració', ['tresoreria', 'Tresoreria', 'M3 17l6-6 4 4 8-8M14 7h7v7'], 'cobraments');
DEPT.tresoreria = 'Administració';
const mesDe = (d) => String(d || '').slice(0, 7);
const mesNom = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('ca-ES', { month: 'short', year: '2-digit' });
function tresDades() {
  const e = cfgEmp(), dp = +e.diesPagament || 60, dc = +e.diesCobrament || 60, t = today(), m0 = mesDe(t);
  const mesos = Array.from({ length: 6 }, (_, i) => { const d = new Date(t.slice(0, 7) + '-15T12:00:00'); d.setMonth(d.getMonth() + i); return d.toISOString().slice(0, 7); });
  const files = { cob: [], cert: [], gar: [], pag: [], mo: [] };
  S.emeses.filter((f) => typeof feViva === 'function' && feViva(f)).forEach((f) => { const x = feTot(f); if (x.pend > 0.005) files.cob.push({ d: f.venciment || f.data || t, imp: x.pend, tx: `${f.num || ''} · ${f.client || obraTxt(f.obraId)}` }); });
  S.certificacions.filter((c) => c.estat === 'Conformada' && !(typeof feDeCert === 'function' && feDeCert(c.id))).forEach((c) => files.cert.push({ ...coCobCert(c, dc), tx: `Certificació ${c.num || ''} · ${obraTxt(c.obraId)}`, est: 1 }));
  S.factures.filter((f) => f.sentit === 'Rebuda' && f.data && !['Esborrany', 'Pagada'].includes(f.estat)).forEach((f) => { const d = f.venciment || coVencPag(f.obraId, f.data || t, dp); if (mesDe(d) >= m0) files.pag.push({ d, imp: totF(f).total, tx: `${f.num || ''} · ${f.tercer || ''}` }); });
  S.emeses.filter((f) => typeof feViva === 'function' && feViva(f)).forEach((f) => { const x = feTot(f), d = coVencGar(f); if (x.garPend > 0.005 && d) files.gar.push({ d, imp: x.garPend, tx: `Garantia ${f.num || ''} · ${f.client || obraTxt(f.obraId)}`, est: 1 }); });
  const fa = addDays(-90), mo = sum(S.parts.filter((p) => p.data >= fa && p.data <= t), costPart) / 3;
  if (mo > 0) mesos.forEach((m) => files.mo.push({ d: m + '-28', imp: mo, tx: "Mà d'obra (mitjana dels darrers 3 mesos)", est: 1 }));
  const cub = (arr, m) => sum(arr.filter((x) => (m === 'end' ? x.d < t && mesDe(x.d) < m0 : mesDe(x.d) === m && !(x.d < t && mesDe(x.d) < m0))), (x) => x.imp);
  const compromes = sum(S.comandes.filter((c) => c.estat === 'Aprovada'), (c) => +c.import);
  return { dp, dc, mesos, files, cub, compromes, endarrerit: sum(files.cob.filter((x) => x.d < t), (x) => x.imp) };
}
function tresHtml() {
  const D = tresDades(), cols = ['end', ...D.mesos];
  const fila = (l, arr, sg, s) => `<tr style="cursor:default"><td>${l}${s ? `<div class="small">${s}</div>` : ''}</td>${cols.map((m) => { const v = D.cub(arr, m); return `<td class="num" style="color:${v ? (sg > 0 ? 'var(--ok)' : 'var(--bad)') : 'var(--muted)'}">${v ? (sg < 0 ? '−' : '') + fmtM(v) : '—'}</td>`; }).join('')}</tr>`;
  let acc = 0;
  const saldo = cols.map((m) => D.cub(D.files.cob, m) + D.cub(D.files.cert, m) + D.cub(D.files.gar, m) - D.cub(D.files.pag, m) - D.cub(D.files.mo, m));
  const prox = [...D.files.cob.map((x) => ({ ...x, s: 1 })), ...D.files.cert.map((x) => ({ ...x, s: 1 })), ...D.files.gar.map((x) => ({ ...x, s: 1 })), ...D.files.pag.map((x) => ({ ...x, s: -1 }))].filter((x) => x.d <= addDays(30)).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 25);
  return `<div class="head"><div><div class="eyebrow">Administració</div><h1>Tresoreria</h1></div><span class="sp"></span>
   ${CANWRITE ? `<label class="small">Pagament a proveïdors <input id="tr-dp" data-tr="diesPagament" type="number" min="0" value="${D.dp}" style="width:64px;border:1px solid var(--line);border-radius:5px;padding:5px"> dies</label>
   <label class="small">Cobrament de certificacions <input id="tr-dc" data-tr="diesCobrament" type="number" min="0" value="${D.dc}" style="width:64px;border:1px solid var(--line);border-radius:5px;padding:5px"> dies</label>` : ''}</div>
  <div class="small" style="margin:-4px 0 14px">Previsió amb les dades de l'Obrador. Cobraments: factures emeses pendents (pel venciment), certificacions conformades encara sense factura i garanties a retornar. Pagaments: factures de proveïdors pel seu venciment o, si no en tenen, amb el termini de pagament de l'obra (per defecte ${D.dp} dies) (les més antigues es donen per pagades) i la mà d'obra mitjana dels parts. Les xifres marcades com a estimació no són moviments reals.</div>
  <div class="kpis">
   <div class="kpi"><div class="l">Cobraments endarrerits</div><div class="v" style="color:${D.endarrerit ? 'var(--bad)' : 'inherit'}">${fmtM(D.endarrerit)}</div><div class="s">Factures emeses vençudes i no cobrades</div></div>
   <div class="kpi"><div class="l">Saldo previst 30 dies</div><div class="v">${fmtM(sum(prox, (x) => x.s * x.imp) - sum(D.files.mo.slice(0, 1), (x) => x.imp))}</div><div class="s">Cobraments − pagaments − mà d'obra</div></div>
   <div class="kpi"><div class="l">Saldo previst 6 mesos</div><div class="v">${fmtM(sum(saldo, (x) => x))}</div><div class="s">Inclou l'endarrerit</div></div>
   <div class="kpi"><div class="l">Compromès en comandes</div><div class="v">${fmtM(D.compromes)}</div><div class="s">Comandes aprovades encara no rebudes</div></div></div>
  <section class="panel" style="margin-bottom:16px"><h2>Previsió per mesos</h2><div class="tw"><table><thead><tr><th></th>${cols.map((m) => `<th class="num">${m === 'end' ? 'Endarrerit' : esc(mesNom(m))}</th>`).join('')}</tr></thead><tbody>
   ${fila('Cobrament de factures emeses', D.files.cob, 1)}${fila('Certificacions conformades sense factura', D.files.cert, 1, `Estimació amb les condicions de cada obra (IVA, garantia i termini; si no n'hi ha, ${D.dc} dies)`)}${D.files.gar.length ? fila('Retorn de garanties', D.files.gar, 1, 'Estimació: fi de l\'obra + mesos de garantia de la fitxa') : ''}${fila('Factures de proveïdors', D.files.pag, -1)}${fila("Mà d'obra", D.files.mo, -1, 'Estimació: mitjana mensual dels parts dels darrers 3 mesos')}
   <tr style="cursor:default;font-weight:600"><td>Saldo del mes</td>${saldo.map((v) => `<td class="num" style="color:${v < 0 ? 'var(--bad)' : 'var(--ok)'}">${fmtM(v)}</td>`).join('')}</tr>
   <tr style="cursor:default"><td>Acumulat</td>${saldo.map((v) => { acc += v; return `<td class="num mono" style="color:${acc < 0 ? 'var(--bad)' : 'inherit'}">${fmtM(acc)}</td>`; }).join('')}</tr></tbody></table></div></section>
  <section class="panel"><h2>Moviments dels propers 30 dies</h2>${prox.length ? `<div class="tw"><table><thead><tr><th>Data</th><th>Concepte</th><th class="num">Import</th></tr></thead><tbody>${prox.map((x) => `<tr style="cursor:default"><td>${fmtD(x.d)}${x.d < today() ? ' <span class="pill t-bad">endarrerit</span>' : ''}</td><td>${esc(x.tx)}${x.est ? ' <span class="small">(estimació)</span>' : ''}</td><td class="num" style="color:${x.s > 0 ? 'var(--ok)' : 'var(--bad)'}">${x.s < 0 ? '−' : ''}${fmtM(x.imp)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Cap moviment previst.</div>'}</section>`;
}
document.addEventListener('change', async (e) => {
  const k = e.target.dataset && e.target.dataset.tr; if (!k || !CANWRITE) return;
  const { id, ...p } = cfgEmp(); try { await save('config', 'empresa', { ...p, [k]: Math.max(0, +e.target.value || 0) }); } catch (x) { return; } toast('Desat.'); paint();
});
