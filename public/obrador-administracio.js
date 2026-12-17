/* Administració i comunicació entre el cap d'obra i l'administratiu/va d'obra.
   - El grup Compres desapareix del menú: compres, comparatius i proformes es porten des de cada obra (pestanyes).
   - Administració: Safata, Factures rebudes, Factures emeses, Cobraments, Tresoreria i Subcontractistes i proveïdors.
   - Factures rebudes: les registra l'administratiu i queden «Pendent de validar». Les valida o rebutja (amb motiu) el cap
     de l'obra (o el gerent / cap d'àrea). Cap document es valida sol. Si arriba sense proforma, es marca i s'avisa.
   - Certificacions conformades pel client sense factura: l'administratiu les fa factura des de la safata.
   - Peticions entre cap d'obra i administració, amb comentaris. Les factures i les compres també tenen comentaris.
   - Les factures rebudes anteriors a aquest canvi (sense camp `valid`) no es demanen validar. */
(() => { const s = document.createElement('style'); s.textContent = `
.sf-sec{margin:0 0 20px}.sf-sec>h2{font-size:15px;margin:0 0 8px;display:flex;gap:8px;align-items:baseline}.sf-sec>h2 small{color:var(--muted);font-weight:500;font-size:12.5px}
.sf-row{background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:6px;padding:10px 12px;margin-bottom:8px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center}
.sf-row.t-bad{border-left-color:var(--bad)}.sf-row.t-ok{border-left-color:var(--ok)}.sf-row.t-info{border-left-color:var(--link)}.sf-row.t-warn{border-left-color:var(--accent)}
.sf-row b{font-size:14px}.sf-row .s{font-size:12.5px;color:var(--muted)}.sf-row .bts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.sf-chip{font-size:11.5px;font-weight:600;padding:1px 8px;border-radius:9px;margin-left:6px;white-space:nowrap;background:color-mix(in srgb,var(--bad) 14%,transparent);color:var(--bad)}
.sf-buit{color:var(--muted);font-size:13px;padding:6px 0 4px}
.adm-com{border-top:1px solid var(--line);margin-top:14px;padding-top:12px}.adm-com h4{margin:0 0 8px;font-size:13.5px}
.adm-com ul{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:6px}.adm-com li{background:var(--sunk);border-radius:6px;padding:7px 10px;font-size:13px}
.adm-com li span{display:block;color:var(--muted);font-size:11.5px}.adm-com textarea{width:100%;min-height:54px}
.adm-val{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:10px 12px;border:1px solid var(--line);border-radius:6px;background:var(--surface)}
td .adm-bt{display:inline-flex;gap:4px;margin-left:6px}`; document.head.append(s); })();

Object.assign(TONE, { 'Pendent de validar': 'warn', Validada: 'ok', Rebutjada: 'bad', Oberta: 'info', Resolta: 'ok', Pagada: TONE.Pagada || 'ok' });
const VAL_TXT = { Pendent: 'Pendent de validar', Validada: 'Validada', Rebutjada: 'Rebutjada' };
const esAdm = () => rolAra() === 'administratiu';
const supervisa = () => ['gerent', 'cap_area'].includes(rolAra()); // sense rol (mode antic): com el gerent
const esCapObra = () => ROLS_PEU.includes(rolAra());
const ADM_ROLS = ['gerent', 'cap_area', 'administratiu', 'lectura'];
const visObra = (oid) => { const o = oid && obra(oid); return o ? obraVisible(o) : supervisa() || esAdm() || rolAra() === 'lectura'; };
const facRebudes = () => S.factures.filter((f) => f.sentit === 'Rebuda' && f.estat !== 'Esborrany');
const senseProforma = (f) => f.sentit === 'Rebuda' && !f.proformaId;
const potValidar = (f) => CANWRITE && f.valid === 'Pendent' && !esAdm() && (f.obraId ? perMi(f.obraId) : rolAra() === 'gerent');
const diesDes = (d) => d ? Math.max(0, Math.round((new Date(today() + 'T12:00:00') - new Date(String(d).slice(0, 10) + 'T12:00:00')) / 864e5)) : 0;
const PET_A = ['Administració', "Cap d'obra"];
/* ---------- Qui rep cada missatge ----------
   Les factures i peticions d'una obra arriben al cap de producció i al cap d'obra de la fitxa. Si tots dos són fora (o no n'hi ha),
   pugen al primer esglaó que hi hagi i no sigui fora: cap de grup, cap d'àrea i, finalment, el gerent (sempre). */
S.fora = [];
COLS.push('fora');
M.fora = { t: 'Absències', s: 'absència', tit: 'nom', camps: [
  { k: 'nom', l: 'Persona', tp: 'sel', o: [''] }, { k: 'motiu', l: 'Motiu', tp: 'sel', o: ['Vacances', 'Baixa', 'Altres'] },
  { k: 'des', l: 'Des del', tp: 'date', req: 1 }, { k: 'fins', l: 'Fins al (inclòs)', tp: 'date', req: 1 }, { k: 'per', l: 'Marcada per', tp: 'text' }],
cols: ['nom', 'motiu', 'des', 'fins', 'per'] };
const foraDe = (nom, dia = today()) => S.fora.find((a) => nomNorm(a.nom) === nomNorm(nom) && (a.des || '') <= dia && dia <= (a.fins || '9999'));
const gerents = () => { const ms = ((OB() && OB().membres) || []).filter((m) => m.rol === 'gerent').map((m) => m.nom); return ms.length ? ms : [meuNom()]; };
const ESGLAONS = [['capProd', 'cap', "Cap d'obra"], ['capGrup', 'Cap de grup'], ['capArea', "Cap d'àrea"]];
function destinataris(oid) {
  const o = obra(oid) || {}, fora = [];
  const prova = (ks) => { const ns = ks.map((k) => String(o[k] || '').trim()).filter(Boolean); const hi = ns.filter((n) => { const f = foraDe(n); if (f) fora.push([n, f]); return !f; }); return hi; };
  for (const ks of [['capProd', 'cap'], ['capGrup'], ['capArea']]) { const hi = prova(ks); if (hi.length) return { noms: new Set(hi.map(nomNorm)), fora }; }
  return { noms: new Set(gerents().map(nomNorm)), fora };
}
const perMi = (oid) => destinataris(oid).noms.has(nomNorm(meuNom()));
const substTxt = (oid) => { const d = destinataris(oid); return d.fora.length && perMi(oid) ? `Ho reps perquè ${d.fora.map(([n, f]) => `${n} és ${f.motiu === 'Baixa' ? 'de baixa' : f.motiu === 'Vacances' ? 'de vacances' : 'fora'} fins al ${fmtD(f.fins)}`).join(' i ')}` : ''; };
const PET_TIPUS = ['Alta de proveïdor o subcontractista', 'Documentació de subcontractista (CAE)', 'Factura que falta', 'Pagament urgent', 'Certificació', 'Dubte', 'Altres'];

/* ---------- Peticions ---------- */
S.peticions = [];
COLS.push('peticions');
M.peticions = { t: 'Peticions', s: 'petició', pref: 'PT', tit: 'titol', camps: [
  { k: 'num', l: 'Núm.', tp: 'code', req: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra' },
  { k: 'perA', l: 'Per a', tp: 'sel', o: PET_A }, { k: 'tipus', l: 'Tipus', tp: 'sel', o: PET_TIPUS },
  { k: 'titol', l: 'Què necessites', tp: 'text', req: 1, w: 1 }, { k: 'text', l: 'Detall', tp: 'area', w: 1 },
  { k: 'limit', l: 'Per a quan', tp: 'date' }, { k: 'de', l: 'Demanada per', tp: 'text' }, { k: 'estat', l: 'Estat', tp: 'sel', o: ['Oberta', 'Resolta'] }],
cols: ['num', 'titol', 'obraId', 'tipus', 'perA', 'de', { l: 'Per a quan', f: (o) => o.limit ? `<span style="${o.estat !== 'Resolta' && o.limit < today() ? 'color:var(--bad);font-weight:600' : ''}">${fmtD(o.limit)}</span>` : '—' }, 'estat'] };

/* ---------- Factures rebudes: validació ---------- */
(() => {
  const c = M.factures; c.t = 'Factures rebudes';
  c.cols.push({ l: 'Validació', f: (o) => {
    if (o.sentit !== 'Rebuda') return '';
    const sp = senseProforma(o) && o.valid ? '<span class="sf-chip">Sense proforma</span>' : '';
    if (!o.valid) return `<span class="muted">—</span>${sp}`;
    const bt = potValidar(o) ? `<span class="adm-bt"><button class="btn sm" data-act="facRebutja" data-id="${esc(o.id)}">Rebutja</button><button class="btn sm pri" data-act="facValida" data-id="${esc(o.id)}">Valida</button></span>` : '';
    return `${pill(o.estat === 'Pagada' ? 'Pagada' : VAL_TXT[o.valid])}${sp}${bt}`;
  } });
})();
// Les factures rebudes noves entren pendents de validar.
const _saveAdm = save;
save = async function (col, id, obj) {
  if (col === 'factures' && obj && obj.sentit === 'Rebuda' && !obj.valid && !S.factures.some((x) => x.id === id)) obj = { ...obj, valid: 'Pendent', registradaPer: meuNom() };
  return _saveAdm(col, id, obj);
};
async function admDesa(mk, id, canvi, msg) {
  const r = S[mk].find((x) => x.id === id); if (!r) return false;
  const { id: _, ...d } = r;
  try { await save(mk, id, { ...d, ...canvi(d) }); } catch (x) { return false; }
  if (msg) { logA(msg); toast(msg + '.'); }
  return true;
}
const comentari = (text) => ({ qui: meuNom() || 'Usuari', u: (ME && ME.id) || null, data: new Date().toISOString(), text });
const facValida = (id) => admDesa('factures', id, () => ({ valid: 'Validada', validPer: meuNom(), validData: today(), motiu: '' }), `Factura ${(S.factures.find((x) => x.id === id) || {}).num || ''} validada`);
const facRebutja = (id, motiu) => admDesa('factures', id, (d) => ({ valid: 'Rebutjada', validPer: meuNom(), validData: today(), motiu, comentaris: [...(d.comentaris || []), comentari('Rebutjada: ' + motiu)] }), `Factura ${(S.factures.find((x) => x.id === id) || {}).num || ''} rebutjada`);

/* ---------- Safata ---------- */
function safataDades() {
  const fs = facRebudes().filter((f) => f.valid && visObra(f.obraId));
  const me = nomNorm(meuNom());
  const pets = S.peticions.filter((p) => p.estat !== 'Resolta' && visObra(p.obraId));
  return {
    pend: fs.filter((f) => f.valid === 'Pendent'),
    pendMeves: fs.filter((f) => f.valid === 'Pendent' && (f.obraId ? perMi(f.obraId) : rolAra() === 'gerent')),
    rebMeves: fs.filter((f) => f.valid === 'Rebutjada' && nomNorm(f.validPer) === me),
    petsPerMi: pets.filter((p) => p.perA === "Cap d'obra" && (p.obraId ? perMi(p.obraId) : rolAra() === 'gerent')),
    reb: fs.filter((f) => f.valid === 'Rebutjada'),
    perPagar: fs.filter((f) => f.valid === 'Validada' && f.estat !== 'Pagada'),
    certs: (S.certificacions || []).filter((c) => c.estat === 'Conformada' && typeof feDeCert === 'function' && !feDeCert(c.id) && visObra(c.obraId)),
    petsAdm: pets.filter((p) => p.perA !== "Cap d'obra"), petsCap: pets.filter((p) => p.perA === "Cap d'obra"),
    meves: pets.filter((p) => nomNorm(p.de) === me),
  };
}
function safataCompte() {
  const r = rolAra(); if (!['gerent', 'cap_area', 'administratiu', ...ROLS_PEU].includes(r)) return 0;
  const d = ambObresMeves(safataDades);
  if (esAdm()) return d.reb.length + d.certs.length + d.petsAdm.length;
  return d.pendMeves.length + d.petsPerMi.length;
}
const obraLb = (oid) => { const o = obra(oid); return o ? `${esc(o.codi || '')} ${esc(o.nom || '')}` : 'Sense obra'; };
function facFila(f, tipus) {
  const t = totF(f).total, sp = senseProforma(f) ? '<span class="sf-chip">Sense proforma</span>' : '';
  let bt = `<button class="btn sm" data-act="edit" data-mk="factures" data-id="${esc(f.id)}">Obre</button>`, s = '', tone = 'warn';
  if (tipus === 'pend') {
    s = `registrada${f.registradaPer ? ' per ' + esc(f.registradaPer) : ''} · esperant validació${diesDes(f.actualitzat) ? ' fa ' + diesDes(f.actualitzat) + ' dies' : ''}${esAdm() ? ` · la rep ${esc([...destinataris(f.obraId).noms].length ? nomsDe(f.obraId) : '—')}` : ''}${substTxt(f.obraId) ? ` · <b style="color:var(--warn,#b26b00)">${esc(substTxt(f.obraId))}</b>` : ''}`;
    if (potValidar(f)) bt = `<button class="btn sm" data-act="edit" data-mk="factures" data-id="${esc(f.id)}">Obre</button><button class="btn sm" data-act="facRebutja" data-id="${esc(f.id)}">Rebutja</button><button class="btn sm pri" data-act="facValida" data-id="${esc(f.id)}">Valida</button>`;
  } else if (tipus === 'reb') {
    tone = 'bad'; s = `«${esc(f.motiu || 'Sense motiu')}» · ${esc(f.validPer || '')}`;
    if (CANWRITE && (esAdm() || supervisa())) bt += `<button class="btn sm pri" data-act="facTornaVal" data-id="${esc(f.id)}">Torna-la a validar</button>`;
  } else {
    tone = 'ok'; s = `validada per ${esc(f.validPer || '—')} ${f.validData ? fmtD(f.validData) : ''}${f.venciment ? ' · venç ' + fmtD(f.venciment) : ''}`;
    if (CANWRITE && (esAdm() || supervisa())) bt += `<button class="btn sm pri" data-act="facPagada" data-id="${esc(f.id)}">Marca-la pagada</button>`;
  }
  return `<div class="sf-row t-${tone}"><div><b>${esc(f.num || '')} · ${esc(f.tercer || '')}</b>${tipus === 'reb' ? pill('Rebutjada') : ''}${sp}<div class="s">${obraLb(f.obraId)} · ${fmtM(t)} · ${s}</div></div><div class="bts">${bt}</div></div>`;
}
const nomsDe = (oid) => { const o = obra(oid) || {}, d = destinataris(oid).noms, ns = ['capProd', 'cap', 'capGrup', 'capArea'].map((k) => o[k]).filter((n) => n && d.has(nomNorm(n))); return [...new Set(ns.length ? ns : gerents())].join(' i '); };
function petFila(p) {
  const tard = p.limit && p.limit < today();
  return `<div class="sf-row t-${tard ? 'bad' : 'info'}"><div><b>${esc(p.titol || '')}</b> <span class="pill t-info">${esc(p.tipus || 'Petició')}</span><div class="s">${esc(p.de || '—')} → ${esc(p.perA === "Cap d'obra" && p.obraId ? nomsDe(p.obraId) : p.perA || '')} · ${obraLb(p.obraId)}${p.perA === "Cap d'obra" && substTxt(p.obraId) ? ` · <b>${esc(substTxt(p.obraId))}</b>` : ''}${p.limit ? ` · <span style="${tard ? 'color:var(--bad);font-weight:600' : ''}">per al ${fmtD(p.limit)}</span>` : ''}${(p.comentaris || []).length ? ` · ${p.comentaris.length} comentaris` : ''}</div></div>
    <div class="bts"><button class="btn sm" data-act="edit" data-mk="peticions" data-id="${esc(p.id)}">Obre</button>${CANWRITE ? `<button class="btn sm pri" data-act="petResol" data-id="${esc(p.id)}">Resolta</button>` : ''}</div></div>`;
}
function certFila(c) {
  return `<div class="sf-row t-warn"><div><b>Certificació núm. ${esc(c.num)} per facturar</b><div class="s">${obraLb(c.obraId)} · conformada pel client${c.data ? ' · ' + fmtD(c.data) : ''}</div></div>
    <div class="bts">${CANWRITE ? `<button class="btn sm pri" data-act="ceFactura" data-id="${esc(c.id)}">Crea la factura</button>` : ''}</div></div>`;
}
const sec = (t, sub, items, f, buit) => `<div class="sf-sec"><h2>${t}<small>${sub}</small></h2>${items.length ? items.map(f).join('') : `<div class="sf-buit">${buit}</div>`}</div>`;
function safataCos() {
  const d = safataDades(), pend = (a) => a.slice().sort((x, y) => String(x.actualitzat || '').localeCompare(String(y.actualitzat || '')));
  const pets = (l) => l.slice().sort((a, b) => String(a.limit || '9').localeCompare(String(b.limit || '9')));
  if (!esAdm()) {
    const mv = d.meves.filter((p) => p.perA !== "Cap d'obra");
    return sec('Factures per validar', `${d.pendMeves.length}`, pend(d.pendMeves), (f) => facFila(f, 'pend'), 'No tens cap factura per validar.')
      + sec("Peticions per a tu", `${d.petsPerMi.length}`, pets(d.petsPerMi), petFila, "Administració no t'ha demanat res.")
      + sec('Les teves peticions obertes', `${mv.length}`, pets(mv), petFila, "No tens cap petició oberta a administració.")
      + (d.rebMeves.length ? sec('Factures que has rebutjat, esperant administració', `${d.rebMeves.length}`, d.rebMeves, (f) => facFila(f, 'reb'), '') : '');
  }
  const h = sec('Rebutjades pel cap d\'obra', `${d.reb.length}`, d.reb, (f) => facFila(f, 'reb'), 'Cap factura rebutjada.')
    + sec('Certificacions per facturar', `${d.certs.length}`, d.certs, certFila, 'Cap certificació conformada pendent de facturar.')
    + sec('Peticions a administració', `${d.petsAdm.length}`, pets(d.petsAdm), petFila, 'Cap petició oberta.')
    + sec("Esperant que les validi el cap d'obra", `${d.pend.length}`, pend(d.pend), (f) => facFila(f, 'pend'), 'Cap factura pendent de validar.')
    + sec("Peticions al cap d'obra", `${d.petsCap.length}`, pets(d.petsCap), petFila, "Cap petició oberta als caps d'obra.");
  return h + (d.perPagar.length ? `<details class="ob-tancades"><summary>Validades, per pagar <span class="code">${d.perPagar.length}</span></summary><div class="pb">${d.perPagar.sort((a, b) => String(a.venciment || a.data).localeCompare(String(b.venciment || b.data))).map((f) => facFila(f, 'pag')).join('')}</div></details>` : '');
}
function safataHtml() {
  const cap = esCapObra();
  return `<div class="head"><div><div class="eyebrow">${cap ? 'Obres' : 'Administració'}</div><h1>Safata</h1></div><span class="sp"></span>${esAdm() ? '' : `<button class="btn" data-act="foraObre">Absències${foraActives().length ? ` <span class="code">${foraActives().length}</span>` : ''}</button>`}${CANWRITE ? `<button class="btn pri" data-act="new" data-mk="peticions" data-def='${esc(JSON.stringify({ perA: esAdm() ? "Cap d'obra" : 'Administració' }))}'>+ Nova petició</button>` : ''}</div>
  <div class="small" style="margin:-6px 0 16px">${esAdm() ? "El que t'han tornat els caps d'obra, el que has de facturar i les peticions, de les teves obres." : "Els teus missatges: les factures que has de validar i les peticions entre tu i administració. Si un cap de les teves obres és fora, aquí hi trobaràs també el que li arriba a ell."}</div>${foraAvis()}${safataCos()}`;
}

/* ---------- Tauler de l'administratiu ---------- */
function admTaulerHtml() {
  const d = safataDades(), t = today(), set = new Date(t + 'T12:00:00'); set.setDate(set.getDate() + 7);
  const s7 = set.toISOString().slice(0, 10), pag = d.perPagar.filter((f) => (f.venciment || f.data || '') <= s7);
  const venc = (S.emeses || []).filter((f) => visObra(f.obraId) && typeof feEstat === 'function' && feEstat(f) === 'Vençuda');
  const k = (l, v, s, href) => `<a class="kpi" href="#${href}" style="text-decoration:none;color:inherit"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></a>`;
  return `<div class="head"><div><div class="eyebrow">Administració</div><h1>El meu tauler</h1></div></div>
  <div class="kpis">${k('Rebutjades', d.reb.length, "Tornades pel cap d'obra", 'safata')}${k('Per facturar', d.certs.length, 'Certificacions conformades', 'safata')}${k('Peticions', d.petsAdm.length, 'Obertes a administració', 'safata')}
    ${k('Per pagar aquesta setmana', fmtM(sum(pag, (f) => totF(f).total)), `${pag.length} factures validades`, 'tresoreria')}${k('Cobraments vençuts', fmtM(sum(venc, (f) => feTot(f).pend)), `${venc.length} factures emeses`, 'cobraments')}</div>
  ${safataCos()}`;
}

/* ---------- Avisos a les fitxes d'obra (Obres) i al tauler dels caps ---------- */
function admAvisosObra(oid) {
  if (esAdm() || !perMi(oid)) return [];
  const fs = facRebudes().filter((f) => f.obraId === oid && f.valid === 'Pendent'), sp = fs.filter(senseProforma);
  const ps = S.peticions.filter((p) => p.obraId === oid && p.estat !== 'Resolta' && p.perA === "Cap d'obra");
  const av = [];
  if (fs.length) av.push(['warn', `${fs.length} factures per validar${sp.length ? ` (${sp.length} sense proforma)` : ''}`]);
  if (ps.length) av.push([ps.some((p) => p.limit && p.limit < today()) ? 'bad' : 'info', `${ps.length} peticions d'administració`]);
  return av;
}
const _dashAdm = dashHtml;
dashHtml = function () {
  const h = _dashAdm(); if (esAdm() || !ROLS_TAULER.includes(rolAra())) return h;
  const d0 = ambObresMeves(safataDades), d = { pend: d0.pendMeves, petsCap: d0.petsPerMi }, li = (tn, tx, sub) => `<li class="t-${tn}" data-act="goSafata" style="cursor:pointer"><span class="dot"></span><div class="tx">${esc(tx)}<div class="small">${esc(sub)}</div></div></li>`;
  const items = [...d.pend.map((f) => li(senseProforma(f) ? 'bad' : 'warn', `Factura per validar · ${f.num || ''}${senseProforma(f) ? ' · sense proforma' : ''}`, `${f.tercer || ''} · ${fmtM(totF(f).total)} · ${(obra(f.obraId) || {}).codi || ''}`)),
    ...d.petsCap.map((p) => li(p.limit && p.limit < today() ? 'bad' : 'info', `Petició d'administració · ${p.titol || ''}`, `${p.de || ''}${p.limit ? ' · per al ' + fmtD(p.limit) : ''}`))].join('');
  if (!items) return h;
  if (!/<section class="panel"><h2>Requereix atenció/.test(h)) return h.replace(/(<div class="grid2[^"]*">)/, `$1<section class="panel"><h2>Els teus missatges</h2><ul class="alist">${items}</ul></section>`);
  return h.replace(/(<section class="panel"><h2>Requereix atenció[\s\S]*?<ul class="alist"[^>]*>)/, `$1${items}`);
};

/* ---------- Comentaris (factures, compres i peticions) i validació dins la fitxa ---------- */
const AMB_COM = ['factures', 'comandes', 'peticions'];
function comHtml(mk, id) {
  const r = S[mk].find((x) => x.id === id); if (!r) return '';
  const cs = r.comentaris || [];
  let val = '';
  if (mk === 'factures' && r.sentit === 'Rebuda' && r.valid) {
    val = `<div class="adm-val">${pill(r.estat === 'Pagada' ? 'Pagada' : VAL_TXT[r.valid])}${senseProforma(r) ? '<span class="sf-chip">Sense proforma</span>' : ''}<span class="small">${r.valid === 'Pendent' ? `Registrada${r.registradaPer ? ' per ' + esc(r.registradaPer) : ''}. La valida el cap de l'obra.` : r.valid === 'Rebutjada' ? `Rebutjada per ${esc(r.validPer || '')}: «${esc(r.motiu || '')}»` : `Validada per ${esc(r.validPer || '')} ${fmtD(r.validData)}`}</span><span class="sp"></span>
      ${potValidar(r) ? `<button class="btn sm" data-act="facRebutja" data-id="${esc(id)}">Rebutja</button><button class="btn sm pri" data-act="facValida" data-id="${esc(id)}">Valida</button>` : ''}
      ${r.valid === 'Rebutjada' && CANWRITE && (esAdm() || supervisa()) ? `<button class="btn sm pri" data-act="facTornaVal" data-id="${esc(id)}">Torna-la a validar</button>` : ''}</div>`;
  }
  return `${val}<div class="adm-com" data-mk="${mk}" data-id="${esc(id)}"><h4>Comentaris${cs.length ? ` (${cs.length})` : ''}</h4>
    ${cs.length ? `<ul>${cs.map((c) => `<li><span>${esc(c.qui || '')} · ${fmtDT(c.data)}</span>${esc(c.text)}</li>`).join('')}</ul>` : '<div class="sf-buit">Encara no hi ha comentaris.</div>'}
    ${CANWRITE ? `<label class="small" for="adm-com-t">Escriu un comentari</label><textarea id="adm-com-t" placeholder="${mk === 'factures' ? 'P. ex. falten els albarans de la setmana 46' : 'Comentari'}"></textarea><div style="display:flex;justify-content:flex-end;margin-top:6px"><button class="btn sm" data-act="admComenta">Afegeix el comentari</button></div>` : ''}</div>`;
}
const RO_ADM = ['comandes', 'ofertes', 'certificacions', 'obres', 'proformes', 'partides', 'modificats', 'parts', 'diari', 'tasques'];
const _openAdm = openForm;
openForm = function (mk, id, def) {
  if (mk === 'peticions' && !id) {
    const o = def && def.obraId && obra(def.obraId);
    def = { perA: esAdm() ? "Cap d'obra" : 'Administració', de: meuNom(), estat: 'Oberta', ...(def || {}) };
    if (o && !def.titol) def.titol = '';
  }
  if (esAdm() && RO_ADM.includes(mk)) { const cw = CANWRITE; CANWRITE = false; try { _openAdm(mk, id, def); } finally { CANWRITE = cw; } }
  else _openAdm(mk, id, def);
  if (id && AMB_COM.includes(mk)) { const b = $('#drawerHost .body'); if (b) b.insertAdjacentHTML('beforeend', `<div id="adm-com-host">${comHtml(mk, id)}</div>`); }
};
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'goSafata') { location.hash = esCapObra() ? 'safataobra' : 'safata'; return; }
  if (t === 'admComenta') {
    const box = a.closest('.adm-com'), tx = $('#adm-com-t'), v = tx && tx.value.trim(); if (!box || !v) { toast('Escriu el comentari.'); return; }
    const { mk, id } = box.dataset; a.disabled = true;
    const ok = await admDesa(mk, id, (d) => ({ comentaris: [...(d.comentaris || []), comentari(v)] }));
    if (ok) { toast('Comentari afegit.'); setTimeout(() => { const h = $('#adm-com-host'); if (h) h.innerHTML = comHtml(mk, id); }, 50); } else a.disabled = false;
    return;
  }
  if (t === 'facValida') { e.stopPropagation(); a.disabled = true; if (await facValida(a.dataset.id)) { const h = $('#adm-com-host'); if (h) h.innerHTML = comHtml('factures', a.dataset.id); paint(); } return; }
  if (t === 'facRebutja') {
    e.stopPropagation(); const f = S.factures.find((x) => x.id === a.dataset.id); if (!f) return;
    drawer(`Rebutja la factura ${f.num || ''}`, `<div class="small">${esc(f.tercer || '')} · ${fmtM(totF(f).total)} · ${obraLb(f.obraId)}</div><div class="fld w"><label for="adm-motiu">Per què la rebutges? *</label><textarea id="adm-motiu" placeholder="P. ex. falten els albarans, l'import no és el pactat…"></textarea></div><div class="small">Tornarà a la safata de l'administratiu amb aquest motiu.</div>`,
      `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri danger" data-act="facRebutjaOk" data-id="${esc(f.id)}">Rebutja-la</button>`);
    return;
  }
  if (t === 'facRebutjaOk') { const m = ($('#adm-motiu') || {}).value || ''; if (!m.trim()) { toast('Escriu el motiu.'); return; } a.disabled = true; if (await facRebutja(a.dataset.id, m.trim())) { closeDrawer(); paint(); } else a.disabled = false; return; }
  if (t === 'facTornaVal') { a.disabled = true; if (await admDesa('factures', a.dataset.id, () => ({ valid: 'Pendent', motiu: '' }), 'Factura enviada a validar de nou')) { const h = $('#adm-com-host'); if (h) h.innerHTML = comHtml('factures', a.dataset.id); paint(); } return; }
  if (t === 'facPagada') { a.disabled = true; if (await admDesa('factures', a.dataset.id, () => ({ estat: 'Pagada', pagadaData: today() }), 'Factura marcada com a pagada')) paint(); return; }
  if (t === 'petResol') { a.disabled = true; if (await admDesa('peticions', a.dataset.id, () => ({ estat: 'Resolta', resoltaPer: meuNom(), resoltaData: today() }), 'Petició resolta')) paint(); }
}, true);

/* ---------- Menú ---------- */
const ICO_SAFATA = 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5';
(() => {
  const tot = {}; NAV.forEach((g) => g.items.forEach((i) => { tot[i[0]] = i; }));
  NAV.splice(0, NAV.length, ...NAV.filter((g) => g.g !== 'Compres'));
  NAV.forEach((g) => { g.items = g.items.filter((i) => !['comandes', 'proformes', 'ofertes', 'factures', 'tercers'].includes(i[0])); });
  const adm = NAV.find((g) => g.g === 'Administració'), ob = NAV.find((g) => g.g === 'Obres');
  if (adm) {
    const it = (k, l) => tot[k] ? [k, l || tot[k][1], tot[k][2]] : null;
    const resta = adm.items.filter((i) => !['emeses', 'cobraments', 'tresoreria'].includes(i[0]));
    adm.items = [['safata', 'Safata', ICO_SAFATA], it('factures', 'Factures rebudes'), it('emeses'), it('cobraments'), it('tresoreria'), it('tercers', 'Subcontractistes i proveïdors'), ...resta].filter(Boolean);
    const i = NAV.indexOf(adm); NAV.splice(i, 1); NAV.splice(NAV.indexOf(ob) + 1, 0, adm);
  }
  if (ob) ob.items.splice(ob.items.findIndex((i) => i[0] === 'obres') + 1, 0, ['safataobra', 'Safata', ICO_SAFATA]);
  Object.assign(DEPT, { factures: 'Administració', tercers: 'Administració', comandes: 'Obres', proformes: 'Obres', ofertes: 'Obres', peticions: 'Obres' });
  if (M.tercers) M.tercers.t = 'Subcontractistes i proveïdors';
})();
const MENU_ADM = new Set(['safata', 'factures', 'emeses', 'cobraments', 'tresoreria', 'tercers']);
function admPotMenu(k) {
  const r = rolAra();
  if (k === 'safataobra') return ROLS_PEU.includes(r);
  if (MENU_ADM.has(k)) return ADM_ROLS.includes(r) && (k !== 'safata' || r !== 'lectura');
  if (r === 'administratiu') return ['tauler', 'obres', 'documents', 'privadesa', 'paperera', 'horari'].includes(k);
  if (r === 'rrhh') return ['personal', 'organigrama', 'usuaris', 'documents', 'privadesa', 'horari'].includes(k);
  return null;
}
const _navAdm = navHtml;
navHtml = function (r) {
  const h = _navAdm(r.v === 'peticions' ? { v: esCapObra() ? 'safataobra' : 'safata' } : r), n = safataCompte();
  return n ? h.replace(/(<a href="#safata(?:obra)?"[^>]*>[\s\S]*?Safata)(<\/a>)/, `$1<span class="badge">${n}</span>$2`) : h;
};

/* ---------- Rutes i vistes ---------- */
const _routeAdm = route;
route = function () {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'safata' || h === 'safataobra') return { v: h };
  const r = _routeAdm();
  if (rolAra() === 'administratiu' && r.v === 'obres' && (h === '' || h === 'tauler')) return { v: 'tauler' };
  if (rolAra() === 'rrhh' && (r.v === 'obres' || r.v === 'tauler')) return { v: 'personal' };
  return r;
};
const _viewAdm = viewHtml;
viewHtml = function (r) {
  if (r.v === 'safata' || r.v === 'safataobra') {
    if (!COLS.every((c) => loaded[c]) && !LOCAL) return '<div class="loading">Carregant dades de l\'empresa…</div>';
    if (!['gerent', 'cap_area', 'administratiu', ...ROLS_PEU].includes(rolAra())) return `<div class="head"><div><h1>Safata</h1></div></div><div class="empty">La safata és per als caps i l'administració.</div>`;
    return ambObresMeves(safataHtml);
  }
  if (r.v === 'tauler' && esAdm()) { if (!COLS.every((c) => loaded[c]) && !LOCAL) return '<div class="loading">Carregant dades de l\'empresa…</div>'; return ambObresMeves(admTaulerHtml); }
  return _viewAdm(r);
};

/* Fitxa de l'obra: pestanya Peticions, botó «Nova petició» i, per a l'administratiu, només les pestanyes d'administració en consulta. */
const TABS_ADM = ['resum', 'certificacions', 'emeses', 'ofertes', 'comandes', 'proformes', 'factures', 'peticions', 'docs'];
const TABS_RO = ['resum', 'certificacions', 'ofertes', 'comandes', 'proformes'];
const TABS_NOMES_ADM = ['emeses', 'factures'];
const _obraAdm = obraHtml;
obraHtml = function (id) {
  const adm = esAdm(), enc = rolAra() === 'encarregat' || rolAra() === 'rrhh';
  if (adm && !TABS_ADM.includes(V.obraTab)) V.obraTab = 'resum';
  // Facturació i Factures de l'obra són exclusives de l'administratiu/va.
  if (!adm && TABS_NOMES_ADM.includes(V.obraTab)) V.obraTab = 'resum';
  let h; const cw = CANWRITE;
  if (adm && TABS_RO.includes(V.obraTab)) CANWRITE = false;
  try { h = _obraAdm(id); } finally { CANWRITE = cw; }
  if (!enc) {
    const np = S.peticions.filter((p) => p.obraId === id && p.estat !== 'Resolta').length;
    h = h.replace(adm ? /(<button role="tab"[^>]*data-v="factures">[^<]*<\/button>)/ : /(<button role="tab"[^>]*data-v="proformes">[^<]*<\/button>)/, `$1<button role="tab" aria-selected="${V.obraTab === 'peticions'}" class="${V.obraTab === 'peticions' ? 'on' : ''}" data-act="otab" data-v="peticions">Peticions${np ? ` <span class="code">${np}</span>` : ''}</button>`);
    if (CANWRITE) h = h.replace(/(<\/div>\s*<div class="kpis">)/, `<button class="btn" data-act="new" data-mk="peticions" data-def='${esc(JSON.stringify({ obraId: id }))}'>+ Nova petició</button>$1`);
  }
  if (!adm) h = h.replace(/<button role="tab"[^>]*data-v="([a-z]+)">[\s\S]*?<\/button>/g, (m, k) => TABS_NOMES_ADM.includes(k) ? '' : m);
  if (adm) {
    h = h.replace(/<button role="tab"[^>]*data-v="([a-z]+)">[\s\S]*?<\/button>/g, (m, k) => TABS_ADM.includes(k) ? m : '')
      .replace(/<div class="kpi"><div class="l">Marge net[\s\S]*?<\/div><\/div>/, '').replace(/<div class="kpi"><div class="l">Cost real[\s\S]*?<\/div><\/div>/, '')
      .replace(/<button class="btn" data-act="edit" data-mk="obres"[^>]*>[^<]*<\/button>/, '')
      // Al Resum, l'administratiu/va no veu costos ni marges.
      .replace(/<section class="panel" style="margin-bottom:16px"><h2>Detalls econòmics[\s\S]*?<\/section>(?=<div class="grid2">)/, '')
      .replace(/<dt>Cost directe<\/dt>[\s\S]*?<dt>Cost indirecte<\/dt><dd[^>]*>[^<]*<\/dd>/, '');
  }
  return h;
};
// La fitxa de l'obra també diu qui és l'administratiu/va.
const _obraAdm2 = obraHtml;
obraHtml = function (id) { const o = obra(id) || {}; return _obraAdm2(id).replace("<dt>Cap de producció</dt>", `<dt>Administratiu/va</dt><dd>${esc(o.admObra || '—')}</dd><dt>Cap de producció</dt>`); };

/* ---------- Absències (vacances i baixes) ---------- */
const foraActives = () => S.fora.filter((a) => (a.fins || '9999') >= today()).sort((a, b) => String(a.des).localeCompare(String(b.des)));
const POT_MARCAR_ALTRES = ['gerent', 'cap_area', 'cap_grup'];
function foraAvis() {
  const f = foraDe(meuNom()); return f ? `<div class="sf-row t-warn" style="margin-bottom:16px"><div><b>Consta que ets fora fins al ${fmtD(f.fins)}</b><div class="s">Mentre siguis fora, els teus missatges van al teu superior. Si ja has tornat, esborra l'absència.</div></div><div class="bts"><button class="btn sm" data-act="edit" data-mk="fora" data-id="${esc(f.id)}">Obre</button></div></div>` : '';
}
function foraHtml() {
  const l = foraActives();
  return `<div class="small">Mentre algú és fora, les factures i peticions de les seves obres van a l'esglaó superior: cap de producció i cap d'obra, cap de grup, cap d'àrea i gerent. Cadascú pot marcar les seves absències; el gerent, els caps d'àrea i els caps de grup poden marcar les de qualsevol.</div>
  ${l.length ? `<div class="tw" style="margin-top:10px"><table><thead><tr><th>Persona</th><th>Motiu</th><th>Des del</th><th>Fins al</th></tr></thead><tbody>${l.map((a) => `<tr data-act="edit" data-mk="fora" data-id="${esc(a.id)}"><td class="t-main">${esc(a.nom)}</td><td>${esc(a.motiu || '')}</td><td>${fmtD(a.des)}</td><td>${fmtD(a.fins)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="sf-buit" style="margin-top:10px">No hi ha cap absència marcada.</div>'}`;
}
const _openFora = openForm;
openForm = function (mk, id, def) {
  if (mk !== 'fora') return _openFora(mk, id, def);
  const f = M.fora.camps[0], ms = ((OB() && OB().membres) || []).filter((m) => ['gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'administratiu'].includes(m.rol)).map((m) => String(m.nom || '').trim()).filter(Boolean);
  f.o = POT_MARCAR_ALTRES.includes(rolAra()) ? [...new Set([meuNom(), ...ms])].sort((a, b) => a.localeCompare(b, 'ca')) : [meuNom()];
  if (!id) def = { nom: meuNom(), per: meuNom(), motiu: 'Vacances', des: today(), ...(def || {}) };
  _openFora(mk, id, def);
  const per = $('#fld-per'); if (per) per.disabled = true;
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act="foraObre"]'); if (!a) return;
  drawer('Absències', foraHtml(), `<span class="sp"></span><button class="btn" data-act="close">Tanca</button>${CANWRITE ? '<button class="btn pri" data-act="new" data-mk="fora">+ Marca una absència</button>' : ''}`);
});
