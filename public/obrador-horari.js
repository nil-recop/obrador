/* Control horari i absències (RD-llei 8/2019). PREPARAT PERÒ DESACTIVAT: no es veu res fins que config.empresa.horariActiu sigui true.
   Connexions amb la resta:
   - Personal: cada fitxa es pot lligar a un usuari de l'Obrador (usuariId) per fitxar; l'expedient té la pestanya «Horari i absències».
   - Obres i Planificació: cada tram de fitxatge pot portar obra i tasca; «Genera els parts» crea parts de treball (hores, persona, obra, tasca),
     i així les hores arriben als costos de l'obra i a les hores reals de la planificació.
   - Planificació: horariAbsencies() resta disponibilitat a la càrrega de l'equip.
   Els registres no s'esborren (s'han de conservar 4 anys): les correccions es demanen, s'aproven i en queda l'historial. */

const horariActiu = () => !!cfgEmp().horariActiu;
S.fitxatges = []; S.absencies = [];
COLS.push('fitxatges', 'absencies');
const ABS_TIPUS = ['Vacances', 'Malaltia', 'Permís retribuït', 'Assumptes propis', 'Formació', 'Altres'];
Object.assign(TONE, { Sol·licitada: 'info', Aprovada: 'ok', Rebutjada: 'bad', Pendent: 'warn' });
navAfegeix('Administració', ['horari', 'Control horari', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z']);
DEPT.horari = 'Administració';

/* Fins que s'activi: fora del menú i de les rutes */
const _navHo = navHtml;
navHtml = function (r) {
  if (horariActiu()) return _navHo(r);
  const g = NAV.find((x) => x.items.some((i) => i[0] === 'horari')); if (!g) return _navHo(r);
  const i = g.items.findIndex((x) => x[0] === 'horari'), it = g.items.splice(i, 1)[0];
  try { return _navHo(r); } finally { g.items.splice(i, 0, it); }
};
const _routeHo = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return h === 'horari' && horariActiu() ? { v: h } : _routeHo(); };
const _viewHo = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'horari') return _viewHo(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  return horariHtml();
};

/* Fitxa de personal: usuari de l'Obrador que fitxa per aquesta persona (només amb el control horari actiu) */
M.personal.camps.push({ k: 'usuariId', l: "Usuari de l'Obrador (per fitxar)", tp: 'usuari' });
const _fieldHo = fieldHtml;
fieldHtml = function (f, v) {
  if (f.tp !== 'usuari') return _fieldHo(f, v);
  if (!horariActiu()) return '';
  return `<div class="fld"><label for="fld-${f.k}">${esc(f.l)}</label><select id="fld-${f.k}" name="${f.k}" ${CANWRITE ? '' : 'disabled'}><option value="">— Cap —</option>${ME ? `<option value="${esc(ME.id)}" ${v === ME.id ? 'selected' : ''}>Tu (${esc(ME.name || '')})</option>` : ''}${v && (!ME || v !== ME.id) ? `<option value="${esc(v)}" selected>${esc(nm(v))}</option>` : ''}</select></div>`;
};

/* ---------- Càlculs ---------- */
const hm = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
const ara = () => new Date().toTimeString().slice(0, 5);
const fxId = (pid, d) => `fx-${pid}-${d}`;
const fxDe = (pid, d) => S.fitxatges.find((x) => x.id === fxId(pid, d));
function fxMinuts(f) {
  if (!f) return { treball: 0, pausa: 0, obert: false };
  const t = sum(f.trams || [], (x) => { const a = hm(x.entrada), b = hm(x.sortida) ?? (f.data === today() ? hm(ara()) : null); return a != null && b != null && b > a ? b - a : 0; });
  const p = sum(f.pauses || [], (x) => { const a = hm(x.inici), b = hm(x.fi) ?? (f.data === today() ? hm(ara()) : null); return a != null && b != null && b > a ? b - a : 0; });
  return { treball: Math.max(0, t - p), pausa: p, obert: (f.trams || []).some((x) => !x.sortida), enPausa: (f.pauses || []).some((x) => !x.fi) };
}
const hhmm = (m) => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`;
const absDe = (pid) => S.absencies.filter((a) => a.personaId === pid);
/* Connexió amb Planificació: dies feiners d'absència aprovada en la setmana que comença el dilluns s */
function horariAbsencies(pid, s) {
  if (!horariActiu()) return 0;
  let n = 0; for (let i = 0; i < 5; i++) { const d = diesMes(s, i); if (absDe(pid).some((a) => a.estat === 'Aprovada' && a.des <= d && d <= (a.fins || a.des))) n++; }
  return n;
}
const jo = () => ME && S.personal.find((p) => p.usuariId === ME.id);

/* ---------- Fitxar ---------- */
async function fxAccio(tipus, geo) {
  const p = jo(); if (!p) return;
  const d = today(), f = fxDe(p.id, d), r = f ? JSON.parse(JSON.stringify((({ id, ...x }) => x)(f))) : { personaId: p.id, data: d, trams: [], pauses: [], historial: [] }, h = ara();
  const obraId = ($('#fx-obra') || {}).value || '', tascaId = ($('#fx-tasca') || {}).value || '';
  if (tipus === 'entrada') r.trams.push({ entrada: h, sortida: '', obraId, tascaId, ...(geo ? { geo } : {}) });
  else if (tipus === 'sortida') { const t = r.trams.find((x) => !x.sortida); if (t) t.sortida = h; const q = r.pauses.find((x) => !x.fi); if (q) q.fi = h; }
  else if (tipus === 'pausa') r.pauses.push({ inici: h, fi: '', tipus: ($('#fx-ptipus') || {}).value || 'Descans' });
  else if (tipus === 'represa') { const q = r.pauses.find((x) => !x.fi); if (q) q.fi = h; }
  r.origen = 'web';
  try { await save('fitxatges', fxId(p.id, d), r); } catch (x) { return; }
  toast({ entrada: 'Entrada registrada', sortida: 'Sortida registrada', pausa: 'Pausa iniciada', represa: 'Feina represa' }[tipus] + ' a les ' + h + '.');
}
const geoloc = () => new Promise((ok) => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5), prec: Math.round(p.coords.accuracy) }), () => ok(null), { timeout: 8000, maximumAge: 60000 }); });

/* ---------- Pantalla ---------- */
const HO = { tab: 'avui', persona: '', mes: '' };
function horariHtml() {
  const p = jo(), f = p && fxDe(p.id, today()), m = fxMinuts(f), tabs = [['avui', 'Avui'], ['registre', 'Registre'], ['correccions', 'Correccions'], ['absencies', 'Absències'], ['calendari', 'Calendari']];
  const pend = S.fitxatges.filter((x) => (x.correccions || []).some((c) => c.estat === 'Pendent')).length, absP = S.absencies.filter((a) => a.estat === 'Sol·licitada').length;
  const meu = p ? `<section class="panel" style="margin-bottom:16px"><h2>El meu fitxatge · ${esc(p.nom)}<span class="sp"></span><span class="small">${fmtD(today())} · ${hhmm(m.treball)} treballades</span></h2><div class="pb" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
    ${!m.obert ? `<label class="small" style="display:flex;flex-direction:column;gap:4px">Obra (opcional)<select id="fx-obra">${obraOpts(p.obraId || '', '— Oficina / sense obra —')}</select></label><label class="small" style="display:flex;flex-direction:column;gap:4px">Tasca (opcional)<select id="fx-tasca"><option value="">— Cap —</option></select></label><label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="fx-geo"> Desa la ubicació</label><button class="btn pri" data-act="fxFes" data-t="entrada">Entrada</button>`
      : m.enPausa ? '<button class="btn pri" data-act="fxFes" data-t="represa">Torna a la feina</button>' : `<label class="small" style="display:flex;flex-direction:column;gap:4px">Pausa<select id="fx-ptipus">${['Descans', 'Dinar', 'Assumpte personal', 'Desplaçament'].map((x) => `<option>${x}</option>`).join('')}</select></label><button class="btn" data-act="fxFes" data-t="pausa">Pausa</button><button class="btn pri" data-act="fxFes" data-t="sortida">Sortida</button>`}
    </div></section>` : `<div class="banner"><p>Per fitxar, lliga la teva fitxa de personal al teu usuari («Usuari de l'Obrador» a la fitxa).</p></div>`;
  let body = '';
  if (HO.tab === 'avui') {
    const ps = S.personal.filter((x) => x.estat !== 'Inactiu' && (x.usuariId || fxDe(x.id, today())));
    body = `<section class="panel"><h2>Avui</h2>${ps.length ? `<div class="tw"><table><thead><tr><th>Persona</th><th>Entrada → sortida</th><th>Obra</th><th class="num">Pauses</th><th class="num">Treballat</th><th>Estat</th></tr></thead><tbody>${ps.map((x) => { const f = fxDe(x.id, today()), mm = fxMinuts(f), tr = (f && f.trams) || []; return `<tr data-act="hoPersona" data-id="${esc(x.id)}"><td class="t-main">${esc(x.nom)}</td><td>${tr.map((t) => `${esc(t.entrada)} → ${esc(t.sortida || '…')}`).join('<br>') || '<span class="muted">—</span>'}</td><td>${[...new Set(tr.map((t) => t.obraId).filter(Boolean))].map((o) => esc((obra(o) || {}).codi || '')).join(', ') || '<span class="muted">—</span>'}</td><td class="num">${mm.pausa ? hhmm(mm.pausa) : '—'}</td><td class="num">${f ? hhmm(mm.treball) : '—'}</td><td>${!f ? (absDe(x.id).some((a) => a.estat === 'Aprovada' && a.des <= today() && today() <= (a.fins || a.des)) ? pill('Absència') : '<span class="muted">Sense fitxar</span>') : mm.obert ? (mm.enPausa ? pill('Pausa') : pill('En curs')) : pill('Feta')}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Ningú no té el fitxatge activat.</div>'}</section>`;
  } else if (HO.tab === 'registre') {
    const ms = [...new Set(S.fitxatges.map((x) => String(x.data).slice(0, 7)))].sort().reverse(), mes = HO.mes || ms[0] || mesAra();
    const xs = S.fitxatges.filter((x) => String(x.data).startsWith(mes) && (!HO.persona || x.personaId === HO.persona)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    body = `<div class="tools"><select data-ho="persona" aria-label="Persona"><option value="">Totes les persones</option>${S.personal.map((x) => `<option value="${esc(x.id)}" ${x.id === HO.persona ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select><select data-ho="mes" aria-label="Mes">${[...new Set([mesAra(), ...ms])].sort().reverse().map((m) => `<option value="${m}" ${m === mes ? 'selected' : ''}>${esc(nomMesC(m))}</option>`).join('')}</select><span style="flex:1"></span><button class="btn sm" data-act="hoXls" data-m="${mes}">Excel del mes</button>${CANWRITE ? `<button class="btn sm" data-act="hoParts" data-m="${mes}">Genera els parts del mes</button>` : ''}</div>
    <section class="panel">${xs.length ? `<div class="tw"><table><thead><tr><th>Data</th><th>Persona</th><th>Trams</th><th class="num">Treballat</th><th></th></tr></thead><tbody>${xs.map((f) => { const x = S.personal.find((y) => y.id === f.personaId) || {}; return `<tr style="cursor:default"><td>${fmtD(f.data)}</td><td class="t-main">${esc(x.nom || '—')}</td><td>${(f.trams || []).map((t) => `${esc(t.entrada)} → ${esc(t.sortida || '…')}${t.obraId ? ' · ' + esc((obra(t.obraId) || {}).codi || '') : ''}${t.geo ? ' · 📍' : ''}`).join('<br>')}${(f.historial || []).length ? '<span class="l2">Corregit</span>' : ''}</td><td class="num">${hhmm(fxMinuts(f).treball)}</td><td><button class="btn sm" data-act="hoCorr" data-id="${esc(f.id)}">Demana correcció</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Cap fitxatge en aquest mes.</div>'}</section>`;
  } else if (HO.tab === 'correccions') {
    const cs = S.fitxatges.flatMap((f) => (f.correccions || []).map((c, i) => ({ f, c, i }))).sort((a, b) => String(b.c.data).localeCompare(String(a.c.data)));
    body = `<section class="panel"><h2>Correccions</h2>${cs.length ? `<div class="tw"><table><thead><tr><th>Dia</th><th>Persona</th><th>Proposta</th><th>Motiu</th><th>Estat</th><th></th></tr></thead><tbody>${cs.map(({ f, c, i }) => `<tr style="cursor:default"><td>${fmtD(f.data)}</td><td>${esc((S.personal.find((y) => y.id === f.personaId) || {}).nom || '')}</td><td>${(c.trams || []).map((t) => `${esc(t.entrada)} → ${esc(t.sortida)}`).join('<br>')}</td><td>${esc(c.motiu || '')}<span class="l2">${esc(nm(c.per))} · ${fmtDT(c.data)}</span></td><td>${pill(c.estat)}</td><td>${c.estat === 'Pendent' && CANWRITE ? `<button class="btn sm pri" data-act="hoCorrOk" data-id="${esc(f.id)}" data-i="${i}">Aprova</button> <button class="btn sm" data-act="hoCorrNo" data-id="${esc(f.id)}" data-i="${i}">Rebutja</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hi ha correccions.</div>'}</section>`;
  } else if (HO.tab === 'absencies') {
    const as = S.absencies.slice().sort((a, b) => String(b.des).localeCompare(String(a.des)));
    body = `<div class="tools"><span style="flex:1"></span>${CANWRITE ? '<button class="btn pri sm" data-act="hoAbs">+ Sol·licita una absència</button>' : ''}</div><section class="panel">${as.length ? `<div class="tw"><table><thead><tr><th>Persona</th><th>Tipus</th><th>Des de → fins a</th><th class="num">Dies feiners</th><th>Estat</th><th></th></tr></thead><tbody>${as.map((a) => `<tr style="cursor:default"><td class="t-main">${esc((S.personal.find((y) => y.id === a.personaId) || {}).nom || '')}</td><td>${esc(a.tipus)}${a.motiu ? `<span class="l2">${esc(a.motiu)}</span>` : ''}</td><td>${fmtD(a.des)} → ${fmtD(a.fins || a.des)}</td><td class="num">${diesFeiners(a.des, a.fins || a.des)}</td><td>${pill(a.estat)}</td><td>${a.estat === 'Sol·licitada' && CANWRITE ? `<button class="btn sm pri" data-act="hoAbsEst" data-id="${esc(a.id)}" data-e="Aprovada">Aprova</button> <button class="btn sm" data-act="hoAbsEst" data-id="${esc(a.id)}" data-e="Rebutjada">Rebutja</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Encara no hi ha absències.</div>'}</section>`;
  } else body = calendariHtml();
  return `<div class="head"><div><div class="eyebrow">Administració</div><h1>Control horari</h1></div></div>${meu}
  <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${HO.tab === k}" class="${HO.tab === k ? 'on' : ''}" data-act="hoTab" data-v="${k}">${l}${k === 'correccions' && pend ? ` (${pend})` : k === 'absencies' && absP ? ` (${absP})` : ''}</button>`).join('')}</div>${body}
  <div class="small" style="margin-top:12px">Registre diari de jornada (RD-llei 8/2019): es conserva 4 anys i no s'esborra; els canvis passen per una correcció aprovada.</div>`;
}
const diesFeiners = (a, b) => { let n = 0; for (let d = a; d && d <= b; d = diesMes(d, 1)) { const w = new Date(d + 'T12:00:00').getDay(); if (w && w < 6) n++; } return n; };
function calendariHtml() {
  const m = HO.mes || mesAra(), ini = m + '-01', fi = diesMes(mesMes(m, 1) + '-01', -1), ds = []; for (let d = ini; d <= fi; d = diesMes(d, 1)) ds.push(d);
  const ps = S.personal.filter((x) => x.estat !== 'Inactiu' && (x.usuariId || absDe(x.id).length));
  return `<div class="tools"><button class="btn sm" data-act="hoMes" data-m="${mesMes(m, -1)}">←</button><b style="text-transform:capitalize">${esc(nomMesC(m))}</b><button class="btn sm" data-act="hoMes" data-m="${mesMes(m, 1)}">→</button></div>
  <section class="panel">${ps.length ? `<div class="tw"><table class="carrega" style="font-size:11px"><thead><tr><th>Persona</th>${ds.map((d) => `<th class="num" style="padding:4px 2px">${+d.slice(8)}</th>`).join('')}</tr></thead><tbody>${ps.map((p) => `<tr style="cursor:default"><td class="t-main">${esc(p.nom)}</td>${ds.map((d) => { const w = new Date(d + 'T12:00:00').getDay(), a = absDe(p.id).find((x) => x.estat !== 'Rebutjada' && x.des <= d && d <= (x.fins || x.des)), f = fxDe(p.id, d); return `<td class="num ${a ? 'abs' : ''}" style="padding:4px 2px;${!w || w === 6 ? 'opacity:.45' : ''}" title="${a ? esc(a.tipus + ' · ' + a.estat) : f ? hhmm(fxMinuts(f).treball) : ''}">${a ? esc(a.tipus[0]) : f ? '●' : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><div class="pb small">● fitxat · lletra: absència (V vacances, M malaltia, P permís…)</div>` : '<div class="empty">Ningú no té el fitxatge activat.</div>'}</section>`;
}
/* Pestanya de l'expedient */
function horariPersonaHtml(pid) {
  const xs = S.fitxatges.filter((x) => x.personaId === pid).sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 31), as = absDe(pid).sort((a, b) => String(b.des).localeCompare(String(a.des)));
  const vac = sum(as.filter((a) => a.tipus === 'Vacances' && a.estat === 'Aprovada' && String(a.des).startsWith(today().slice(0, 4))), (a) => diesFeiners(a.des, a.fins || a.des));
  return `<div class="grid2"><section class="panel"><h2>Darrers fitxatges</h2>${xs.length ? `<div class="tw"><table><tbody>${xs.map((f) => `<tr style="cursor:default"><td>${fmtD(f.data)}</td><td>${(f.trams || []).map((t) => `${esc(t.entrada)} → ${esc(t.sortida || '…')}`).join(', ')}</td><td class="num">${hhmm(fxMinuts(f).treball)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Sense fitxatges.</div>'}</section>
  <section class="panel"><h2>Absències<span class="sp"></span><span class="small">Vacances aprovades aquest any: ${vac} dies</span></h2>${as.length ? `<div class="tw"><table><tbody>${as.map((a) => `<tr style="cursor:default"><td>${esc(a.tipus)}</td><td>${fmtD(a.des)} → ${fmtD(a.fins || a.des)}</td><td>${pill(a.estat)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Sense absències.</div>'}</section></div>`;
}

/* ---------- Accions ---------- */
let HOC = null;
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.ho) { HO[t.dataset.ho] = t.value; paint(); }
  else if (t.id === 'fx-obra') { const s = $('#fx-tasca'); if (s) s.innerHTML = '<option value="">— Cap —</option>' + (t.value ? tArbre(t.value).map((x) => `<option value="${esc(x.t.id)}">${'  '.repeat(x.n)}${esc(x.t.titol || '')}</option>`).join('') : ''); }
});
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a || !horariActiu()) return; const t = a.dataset.act;
  if (t === 'hoTab') { HO.tab = a.dataset.v; paint(); }
  else if (t === 'hoMes') { HO.mes = a.dataset.m; paint(); }
  else if (t === 'hoPersona') { RH.tab = 'horari'; location.hash = 'persona-' + a.dataset.id; }
  else if (t === 'fxFes') { a.disabled = true; const g = a.dataset.t === 'entrada' && $('#fx-geo') && $('#fx-geo').checked ? await geoloc() : null; await fxAccio(a.dataset.t, g); }
  else if (t === 'hoCorr') {
    const f = S.fitxatges.find((x) => x.id === a.dataset.id); if (!f) return; HOC = { id: f.id, trams: JSON.parse(JSON.stringify(f.trams || [])) };
    drawer(`Correcció del ${fmtD(f.data)}`, `<div class="small">Proposa les hores correctes. La correcció queda pendent fins que s'aprova i es guarda l'historial.</div>${HOC.trams.map((x, i) => `<div class="fgrid"><div class="fld"><label for="hc-e${i}">Entrada</label><input type="time" id="hc-e${i}" data-hc="${i}" data-hk="entrada" value="${esc(x.entrada)}"></div><div class="fld"><label for="hc-s${i}">Sortida</label><input type="time" id="hc-s${i}" data-hc="${i}" data-hk="sortida" value="${esc(x.sortida || '')}"></div></div>`).join('')}<div class="fld"><label for="hc-motiu">Motiu *</label><textarea id="hc-motiu"></textarea></div>`,
      '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="hoCorrDesa">Envia la correcció</button>');
  } else if (t === 'hoCorrDesa' && HOC) {
    const motiu = $('#hc-motiu').value.trim(); if (!motiu) { toast('Falta el motiu.'); return; }
    document.querySelectorAll('[data-hc]').forEach((i) => { HOC.trams[+i.dataset.hc][i.dataset.hk] = i.value; });
    if (HOC.trams.some((x) => hm(x.entrada) == null || (x.sortida && (hm(x.sortida) == null || hm(x.sortida) <= hm(x.entrada))))) { toast('Hi ha hores que no són correctes.'); return; }
    const f = S.fitxatges.find((x) => x.id === HOC.id), { id, ...r } = f;
    try { await save('fitxatges', id, { ...r, correccions: [...(r.correccions || []), { trams: HOC.trams, motiu, per: (ME && ME.id) || null, data: new Date().toISOString(), estat: 'Pendent' }] }); } catch (x) { return; }
    HOC = null; closeDrawer(); toast('Correcció enviada.');
  } else if (t === 'hoCorrOk' || t === 'hoCorrNo') {
    const f = S.fitxatges.find((x) => x.id === a.dataset.id); if (!f) return; const { id, ...r } = f, cs = JSON.parse(JSON.stringify(r.correccions || [])), c = cs[+a.dataset.i];
    c.estat = t === 'hoCorrOk' ? 'Aprovada' : 'Rebutjada'; c.resolt = { per: (ME && ME.id) || null, data: new Date().toISOString() };
    const canvi = t === 'hoCorrOk' ? { trams: c.trams.map((x, i) => ({ ...(r.trams || [])[i], ...x })), historial: [...(r.historial || []), { trams: r.trams, data: new Date().toISOString(), per: (ME && ME.id) || null, motiu: c.motiu }] } : {};
    try { await save('fitxatges', id, { ...r, ...canvi, correccions: cs }); } catch (x) { return; } toast(t === 'hoCorrOk' ? 'Correcció aprovada.' : 'Correcció rebutjada.');
  } else if (t === 'hoAbs') {
    const p = jo();
    drawer('Sol·licitud d\'absència', `<form id="hab" class="fgrid" novalidate><div class="fld w"><label for="hab-p">Persona</label><select id="hab-p" name="personaId">${S.personal.filter((x) => x.estat !== 'Inactiu').map((x) => `<option value="${esc(x.id)}" ${p && p.id === x.id ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select></div><div class="fld"><label for="hab-t">Tipus</label><select id="hab-t" name="tipus">${ABS_TIPUS.map((x) => `<option>${x}</option>`).join('')}</select></div><div class="fld"><label for="hab-d">Des de</label><input type="date" id="hab-d" name="des" value="${today()}"></div><div class="fld"><label for="hab-f">Fins a</label><input type="date" id="hab-f" name="fins" value="${today()}"></div><div class="fld w"><label for="hab-m">Motiu</label><textarea id="hab-m" name="motiu"></textarea></div></form>`,
      '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="hoAbsDesa">Sol·licita</button>');
  } else if (t === 'hoAbsDesa') {
    const fm = $('#hab'), x = { personaId: fm.elements.personaId.value, tipus: fm.elements.tipus.value, des: fm.elements.des.value, fins: fm.elements.fins.value, motiu: fm.elements.motiu.value.trim(), estat: 'Sol·licitada', per: (ME && ME.id) || null };
    if (!x.personaId || !x.des || !x.fins || x.fins < x.des) { toast('Revisa la persona i les dates.'); return; }
    try { await save('absencies', newId('ab'), x); } catch (y) { return; } closeDrawer(); toast('Absència sol·licitada.');
  } else if (t === 'hoAbsEst') {
    const ab = S.absencies.find((x) => x.id === a.dataset.id); if (!ab) return; const { id, ...r } = ab;
    try { await save('absencies', id, { ...r, estat: a.dataset.e, resolt: { per: (ME && ME.id) || null, data: new Date().toISOString() } }); } catch (x) { return; } toast(`Absència ${a.dataset.e.toLowerCase()}.`);
  } else if (t === 'hoParts') hoParts(a.dataset.m, a);
  else if (t === 'hoXls') hoXls(a.dataset.m);
});
/* Connexió amb Parts de treball: un part per persona, dia i obra a partir dels fitxatges (no es dupliquen) */
async function hoParts(mes, b) {
  const nous = [];
  S.fitxatges.filter((f) => String(f.data).startsWith(mes)).forEach((f) => {
    const p = S.personal.find((x) => x.id === f.personaId); if (!p) return;
    const per = {}; (f.trams || []).forEach((t) => { if (!t.obraId || !t.sortida) return; const k = t.obraId + '|' + (t.tascaId || ''); per[k] = (per[k] || 0) + Math.max(0, hm(t.sortida) - hm(t.entrada)); });
    const tot = sum(Object.values(per), (x) => x), pausa = fxMinuts(f).pausa;
    Object.entries(per).forEach(([k, min]) => { const [obraId, tascaId] = k.split('|'), id = `pfx-${f.id}-${obraId}-${tascaId}`; if (S.parts.some((x) => x.id === id)) return; const h = Math.round((min - (tot ? pausa * min / tot : 0)) / 60 * 100) / 100; if (h > 0) nous.push({ id, d: { data: f.data, obraId, tascaId, personaId: p.id, treballador: p.nom, ofici: p.categoria || '', hores: h, preuHora: p.costHora || 0, origen: 'Fitxatge', feina: '' } }); });
  });
  if (!nous.length) { toast('No hi ha fitxatges amb obra pendents de passar a parts.'); return; }
  b.disabled = true; let n = 0; for (const x of nous) { try { await save('parts', x.id, x.d); n++; } catch (y) { break; } }
  logA(`${n} parts creats des del control horari (${nomMesC(mes)})`); toast(`${n} parts de treball creats.`); b.disabled = false;
}
async function hoXls(mes) {
  const X = await ObradorLectura.xlsx(), ini = mes + '-01', fi = diesMes(mesMes(mes, 1) + '-01', -1), ds = []; for (let d = ini; d <= fi; d = diesMes(d, 1)) ds.push(d);
  const ps = S.personal.filter((p) => S.fitxatges.some((f) => f.personaId === p.id && String(f.data).startsWith(mes)));
  const A = [['Persona', 'DNI', ...ds.map((d) => d.slice(8)), 'Total hores']];
  ps.forEach((p) => { const hs = ds.map((d) => Math.round(fxMinuts(fxDe(p.id, d)).treball / 60 * 100) / 100); A.push([p.nom, p.dni || '', ...hs.map((h) => h || ''), Math.round(sum(hs, (h) => h) * 100) / 100]); });
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(A), 'Registre ' + mes);
  const u = URL.createObjectURL(new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })])), l = document.createElement('a'); l.href = u; l.download = `Registre de jornada ${mes}.xlsx`; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}

/* Valors predeterminats: jornada (es fa servir a la càrrega de l'equip) i estat del control horari */
const _cfgHo = estrConfigHtml;
estrConfigHtml = function () {
  const st = 'border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:5px;padding:7px 10px;font:inherit;width:90px';
  return _cfgHo() + `<section class="panel" style="margin-bottom:16px"><h2>Jornada i control horari</h2><div class="pb" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label for="emp-hs">Jornada setmanal</label><input id="emp-hs" type="number" min="1" max="60" step="0.5" value="${esc(cfgEmp().horesSetmana || 40)}" style="${st}" ${CANWRITE ? '' : 'disabled'}> hores ${CANWRITE ? '<button class="btn sm" data-act="saveHs">Desa</button>' : ''}<span class="small">Es fa servir a la càrrega de l'equip (Planificació).</span></div>
  <div class="pb small" style="padding-top:0">Control horari i absències: ${horariActiu() ? '<b>actiu</b>.' : 'preparat, però <b>desactivat</b>. Quan l\'activem, cada persona fitxarà des de l\'Obrador i les hores podran passar als parts de treball.'}</div></section>`;
};
document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-act="saveHs"]')) return;
  const v = +$('#emp-hs').value; if (!(v > 0 && v <= 60)) { toast('La jornada ha de ser entre 1 i 60 hores.'); return; }
  const { id, ...p } = cfgEmp(); try { await save('config', 'empresa', { ...p, horesSetmana: v }); } catch (x) { return; } toast('Jornada desada.');
});
