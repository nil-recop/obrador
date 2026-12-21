/* Clients (CRM) dins d'Estudis.
   - Directori de clients (promotors, administracions, arquitectes, enginyeries…) amb les persones de contacte.
   - A licitacions, pressupostos i obres el client es tria d'un desplegable (o se'n crea un de nou des del mateix desplegable).
   - Fitxa del client amb tot l'historial: licitacions i pressupostos, obres, facturat i cobrat.
   - Seguiments amb data i responsable, que surten a la safata de qui els ha de fer.
   - Embut comercial: licitacions i pressupostos per fase, amb l'import ponderat per la probabilitat.
   Col·leccions noves `clients` i `seguiments` (només un valor nou de `coleccio`: no cal tocar la base de dades). */

const CLI_TIPUS = ['Promotor privat', 'Administració pública', 'Arquitectura', 'Enginyeria', 'Administrador de finques', 'Particular', 'Altres'];
const SEG_TIPUS = ['Trucada', 'Reunió', 'Correu', 'Visita', 'Enviar oferta', 'Altres'];
/* Qui veu Clients i l'Embut comercial: gerent, caps d'àrea i tècnics d'estudis; els caps de grup i d'obra, només si l'empresa no té tècnic d'estudis. */
const CRM_ROLS = ['gerent', 'cap_area', 'tecnic_estudis'], CRM_ROLS_SENSE_EST = ['cap_grup', 'cap_obra'];
const hiHaTecEstudis = () => ((OB() && OB().membres) || []).some((m) => m.rol === 'tecnic_estudis');
const crmPot = () => !rolMeu() || CRM_ROLS.includes(rolAra()) || (CRM_ROLS_SENSE_EST.includes(rolAra()) && !hiHaTecEstudis()) || !!(OB() && OB().super);

/* Rol nou: tècnic d'estudis (sql/10_tecnic_estudis.sql). Mateixos permisos de dades que els caps (no és un cap); la web li mostra només Estudis. */
(() => {
  const ord = {}; Object.keys(ROL_NOM).forEach((k) => { ord[k] = ROL_NOM[k]; if (k === 'cap_produccio') ord.tecnic_estudis = "Tècnic/a d'estudis"; });
  if (!ord.tecnic_estudis) ord.tecnic_estudis = "Tècnic/a d'estudis";
  Object.keys(ROL_NOM).forEach((k) => delete ROL_NOM[k]); Object.assign(ROL_NOM, ord);
  ROL_TXT.tecnic_estudis = "Porta el departament d'Estudis: licitacions i pressupostos, clients, embut comercial, estudis de costos i banc d'ofertes. Crea l'obra quan s'adjudica. No veu Obres ni Administració.";
  ROL_TXT.cap_grup += " També Clients, si l'empresa no té tècnic d'estudis."; ROL_TXT.cap_obra += " També Clients, si l'empresa no té tècnic d'estudis.";
})();
const TEC_EST_VEU = new Set(['oportunitats', 'clients', 'embut', 'estudis', 'banc', 'competencia', 'facanes', 'ofertes', 'documents', 'privadesa', 'paperera', 'seguiments', 'client', 'lic', 'estudi', 'safata']);
const esTecEst = () => rolMeu() === 'tecnic_estudis';
const crmI = (t) => `<button type="button" class="info-i" data-info="${esc(t)}" title="${esc(t)}" aria-label="Informació: ${esc(t)}">ⓘ</button>`;

S.clients = []; COLS.push('clients');
M.clients = { t: 'Clients', s: 'client', tit: 'nom', sort: 'nom', camps: [
  { k: 'nom', l: 'Nom o raó social', tp: 'text', req: 1, w: 1 }, { k: 'tipus', l: 'Tipus', tp: 'sel', o: CLI_TIPUS }, { k: 'nif', l: 'NIF', tp: 'text' },
  { k: 'telefon', l: 'Telèfon', tp: 'text' }, { k: 'email', l: 'Correu', tp: 'text' }, { k: 'web', l: 'Web', tp: 'text' }, { k: 'adreca', l: 'Adreça', tp: 'text', w: 1 },
  { k: 'responsable', l: 'Responsable comercial', tp: 'membre', info: "La persona de l'empresa que porta la relació amb aquest client." },
  { k: 'notes', l: 'Notes', tp: 'area', w: 1 }], cols: ['nom', 'tipus'] };
S.seguiments = []; COLS.push('seguiments');
M.seguiments = { t: 'Activitats', s: 'activitat', tit: 'text', camps: [
  { k: 'clientId', l: 'Client', tp: 'cliSel', req: 1 }, { k: 'oportunitatId', l: 'Licitació o pressupost', tp: 'licSel' },
  { k: 'tipus', l: 'Què cal fer', tp: 'sel', o: SEG_TIPUS }, { k: 'data', l: 'Quan', tp: 'date', req: 1 },
  { k: 'qui', l: 'Qui la fa', tp: 'membre', info: 'Li sortirà a la safata.' }, { k: 'estat', l: 'Estat', tp: 'sel', o: ['Pendent', 'Fet'] },
  { k: 'text', l: 'Detall', tp: 'area', w: 1, req: 1 }], cols: ['data', 'text', 'qui', 'estat'] };
Object.assign(TONE, { Pendent: TONE.Pendent || 'warn', Fet: 'ok' });
DEPT.clients = 'Estudis'; DEPT.embut = 'Estudis'; DEPT.seguiments = 'Estudis';
navAfegeix('Estudis', ['clients', 'Clients', 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM17 11h4M19 9v4'], 'oportunitats');
navAfegeix('Estudis', ['embut', 'Embut comercial', 'M3 4h18l-7 8v6l-4 2v-8z'], 'clients');

/* ---------- Relacions ---------- */
const cliPerNom = (n) => { const k = nomNorm(n); return k ? S.clients.find((c) => nomNorm(c.nom) === k) || null : null; };
const licDeObra = (o) => { const e = o && o.estudiId && (S.estudis || []).find((x) => x.id === o.estudiId); return (e && S.oportunitats.find((l) => l.id === e.oportunitatId)) || null; };
function clientDe(r, col) {
  if (!r) return null;
  if (r.clientId) { const c = S.clients.find((x) => x.id === r.clientId); if (c) return c; }
  const n = cliPerNom(r.client); if (n) return n;
  if (col === 'obres') { const l = licDeObra(r); if (l) return clientDe(l); }
  return r.organ ? cliPerNom(r.organ) : null;
}
const CRM_PROB = { Detectada: 10, 'En estudi': 25, Ofertada: 40, Adjudicada: 100, Perduda: 0, Desestimada: 0 };
const crmImp = (l) => +l.import || +l.pbl || +l.pem || 0;
const crmProbMa = (l) => l.probabilitat != null && l.probabilitat !== '';
/* Probabilitat suggerida: a «Ofertada», la nostra taxa d'èxit amb aquest client (3 resultats o més) o la general (5 o més); si no, la de la fase. */
function crmProbSug(l) {
  const e = l.estat || 'Detectada'; if (e !== 'Ofertada') return CRM_PROB[e] ?? 10;
  const taxa = (ls) => { const a = ls.filter((x) => x.estat === 'Adjudicada').length, p = ls.filter((x) => x.estat === 'Perduda').length; return a + p ? [a / (a + p), a + p] : [0, 0]; };
  const c = clientDe(l), [tc, nc] = c ? taxa(S.oportunitats.filter((x) => x.id !== l.id && clientDe(x) === c)) : [0, 0]; if (nc >= 3) return Math.round(tc * 100);
  const [tg, ng] = taxa(S.oportunitats.filter((x) => x.id !== l.id)); return ng >= 5 ? Math.round(tg * 100) : CRM_PROB[e];
}
const crmProb = (l) => { const e = l.estat || 'Detectada'; if (['Adjudicada', 'Perduda', 'Desestimada'].includes(e)) return CRM_PROB[e]; return crmProbMa(l) ? +l.probabilitat : crmProbSug(l); };
function crmHist(c) {
  const lics = S.oportunitats.filter((l) => clientDe(l) === c), obs = S.obres.filter((o) => clientDe(o, 'obres') === c), ids = new Set(obs.map((o) => o.id));
  const fes = (S.emeses || []).filter((f) => ids.has(f.obraId) && (typeof feViva !== 'function' || feViva(f)));
  const t = fes.map((f) => [f, feTot(f)]);
  const adj = lics.filter((l) => l.estat === 'Adjudicada'), perd = lics.filter((l) => l.estat === 'Perduda');
  return { lics, obs, fes, adj, perd, vives: lics.filter((l) => !['Adjudicada', 'Perduda', 'Desestimada'].includes(l.estat || 'Detectada')),
    contractat: sum(obs, (o) => +o.pressupost), facturat: sum(t, ([, x]) => x.total), cobrat: sum(t, ([, x]) => x.cobrat), pend: sum(t, ([, x]) => x.pend),
    vencut: sum(t.filter(([f, x]) => feEstat(f, x) === 'Vençuda'), ([, x]) => x.pend), exit: adj.length + perd.length ? adj.length / (adj.length + perd.length) : null };
}
const segPend = (s) => (s.estat || 'Pendent') !== 'Fet';
const segsDe = (f) => S.seguiments.filter(f).sort((a, b) => String(a.data || '9').localeCompare(String(b.data || '9')));
const segMeus = () => { const me = nomNorm(meuNom()); return segsDe((s) => segPend(s) && me && nomNorm(s.qui) === me); };
const crmNoms = () => [...new Set([...((OB() && OB().membres) || []).map((m) => m.nom), meuNom()].map((n) => String(n || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
const cliOrd = () => S.clients.slice().sort((a, b) => String(a.nom || '').localeCompare(String(b.nom || ''), 'ca'));

/* ---------- Camps: desplegables de client, contacte, licitació i persona ---------- */
(() => {
  const posa = (c, abans) => { const i = c.findIndex((f) => f.k === 'client'); if (i < 0) return; c[i].tp = 'cliTxt'; c.splice(i, 0, { k: 'clientId', l: 'Client', tp: 'cliSel', nou: 1, ...(abans || {}) }); };
  posa(M.oportunitats.camps); posa(M.obres.camps);
  const ct = M.oportunitats.camps.find((f) => f.k === 'contacte'); if (ct) { ct.tp = 'contSel'; ct.l = 'Persona de contacte'; }
})();
const _fieldCrm = fieldHtml;
fieldHtml = function (f, v) {
  const id = 'fld-' + f.k, ro = CANWRITE ? '' : 'disabled', et = (inp, extra) => infoEtq(`<div class="fld ${f.w ? 'w' : ''}"><label for="${id}">${esc(f.l)}${f.req ? ' *' : ''}</label>${inp}${extra || ''}</div>`, f);
  if (f.tp === 'cliTxt') return '';
  if (f.tp === 'cliSel') {
    const fm = f.nou ? CRM_FORM : null, txt = fm ? fm.client || '' : '', c = S.clients.find((x) => x.id === v) || (!v && txt ? cliPerNom(txt) : null);
    const nou = f.nou && !c && txt;
    const ops = `<option value="">— Tria el client —</option>${cliOrd().map((x) => `<option value="${esc(x.id)}" ${c && c.id === x.id ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}${f.nou ? `<option value="__nou" ${nou ? 'selected' : ''}>+ Client nou…</option>` : ''}`;
    return et(`<select id="${id}" name="${f.k}" ${ro}>${ops}</select>`, f.nou ? `<input type="hidden" name="client" value="${esc(c ? c.nom : txt)}"><input id="cli-nou" placeholder="Nom del client nou" value="${esc(nou ? txt : '')}" ${nou ? '' : 'hidden'} ${ro} style="margin-top:6px">` : '');
  }
  if (f.tp === 'contSel') {
    const c = CRM_FORM ? clientDe(CRM_FORM) : null, cs = (c && c.contactes) || [], hi = !v || cs.some((x) => x.nom === v);
    const ops = `<option value="">—</option>${cs.map((x) => `<option ${x.nom === v ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}${hi ? '' : `<option selected>${esc(v)}</option>`}<option value="__nou">+ Persona nova…</option>`;
    return et(`<select id="${id}" name="${f.k}" ${ro}>${ops}</select>`, `<input id="cont-nou" placeholder="Nom i cognoms" hidden ${ro} style="margin-top:6px">`).replace(/^<div class="fld/, '<div data-mod="priv" class="fld');
  }
  if (f.tp === 'licSel') {
    const cid = CRM_FORM && CRM_FORM.clientId, ls = S.oportunitats.filter((l) => !cid || clientDe(l) === S.clients.find((x) => x.id === cid) || l.id === v);
    return et(`<select id="${id}" name="${f.k}" ${ro}><option value="">— Cap en concret —</option>${ls.map((l) => `<option value="${esc(l.id)}" ${l.id === v ? 'selected' : ''}>${esc((l.codiEstudi ? l.codiEstudi + ' · ' : '') + (l.nom || ''))}</option>`).join('')}</select>`);
  }
  if (f.tp === 'membre') {
    const ns = crmNoms(); if (v && !ns.includes(v)) ns.unshift(v);
    return et(`<select id="${id}" name="${f.k}" ${ro}><option value="">—</option>${ns.map((n) => `<option ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`);
  }
  return _fieldCrm(f, v);
};
let CRM_FORM = null; // registre (o valors per defecte) del formulari que s'està obrint
const _openCrm = openForm;
openForm = function (mk, id, def) {
  const r = id ? S[mk] && S[mk].find((x) => x.id === id) : null;
  if (mk === 'seguiments' && !id) def = { estat: 'Pendent', qui: meuNom(), data: today(), tipus: 'Trucada', ...(def || {}) };
  CRM_FORM = r ? { ...r } : { ...(def || {}) };
  try { _openCrm(mk, id, def); } finally { CRM_FORM = null; }
  const h = $('#drawerHost h3'); if (h && !id && (mk === 'clients' || mk === 'seguiments')) h.textContent = mk === 'clients' ? 'Client nou' : 'Activitat nova';
};
function crmContOps(fm) {
  const s = fm.elements.contacte; if (!s || s.tagName !== 'SELECT') return;
  const c = S.clients.find((x) => x.id === fm.elements.clientId.value), cs = (c && c.contactes) || [], v = s.value;
  s.innerHTML = `<option value="">—</option>${cs.map((x) => `<option ${x.nom === v ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}${v && v !== '__nou' && !cs.some((x) => x.nom === v) ? `<option selected>${esc(v)}</option>` : ''}<option value="__nou">+ Persona nova…</option>`;
}
document.addEventListener('change', (ev) => {
  const t = ev.target, fm = t.form; if (!fm || fm.id !== 'frm') return;
  if (t.name === 'clientId') {
    const nou = t.value === '__nou', inp = $('#cli-nou'), c = S.clients.find((x) => x.id === t.value);
    if (inp) { inp.hidden = !nou; if (nou) inp.focus(); }
    if (fm.elements.client) fm.elements.client.value = nou ? (inp ? inp.value : '') : c ? c.nom : '';
    crmContOps(fm);
    const ls = fm.elements.oportunitatId;
    if (ls) { const v = ls.value, o = S.oportunitats.filter((l) => !c || clientDe(l) === c); ls.innerHTML = `<option value="">— Cap en concret —</option>${o.map((l) => `<option value="${esc(l.id)}" ${l.id === v ? 'selected' : ''}>${esc((l.codiEstudi ? l.codiEstudi + ' · ' : '') + (l.nom || ''))}</option>`).join('')}`; }
  }
  if (t.name === 'contacte') {
    const nou = t.value === '__nou', inp = $('#cont-nou'); if (inp) { inp.hidden = !nou; if (nou) inp.focus(); }
    const c = S.clients.find((x) => x.id === (fm.elements.clientId || {}).value), p = c && (c.contactes || []).find((x) => x.nom === t.value);
    if (p) { if (p.telefon && fm.elements.telefon) fm.elements.telefon.value = p.telefon; if (p.email && fm.elements.email) fm.elements.email.value = p.email; }
  }
});
// Quan la lectura dels documents posa el nom del client (camp amagat), es busca al directori; si no hi és, queda com a client nou.
document.addEventListener('input', (ev) => {
  const fm = $('#frm'); if (!fm || !fm.elements.clientId || !fm.elements.client || fm.elements.client.type !== 'hidden') return;
  if (ev.target.id === 'cli-nou') { fm.elements.client.value = ev.target.value; return; }
  const s = fm.elements.clientId, txt = fm.elements.client.value.trim(); if (s.value === '__nou' || !txt) return;
  const ara = S.clients.find((x) => x.id === s.value); if (ara && nomNorm(ara.nom) === nomNorm(txt)) return;
  const c = cliPerNom(txt), inp = $('#cli-nou');
  if (c) { s.value = c.id; fm.elements.client.value = c.nom; if (inp) inp.hidden = true; } else { s.value = '__nou'; if (inp) { inp.hidden = false; inp.value = txt; } }
  crmContOps(fm);
}, true);

/* ---------- Desar ---------- */
const crmGuessTipus = (fm) => (fm.dataset.mk === 'oportunitats' ? (fm.elements.modalitat && fm.elements.modalitat.value === 'Pressupost privat' ? 'Promotor privat' : 'Administració pública') : (typeof esObraPriv === 'function' ? 'Promotor privat' : 'Altres'));
async function crmCreaClient(nom, tipus) {
  const ex = cliPerNom(nom); if (ex) return ex;
  const id = newId('cl'); await save('clients', id, { nom: nom.trim(), tipus, contactes: [] }); logA(`Client nou: ${nom.trim()}`);
  return S.clients.find((x) => x.id === id) || { id, nom: nom.trim() };
}
const _saveCrm = saveForm;
saveForm = async function () {
  const fm = $('#frm'); if (!fm) return _saveCrm();
  const mk = fm.dataset.mk;
  if (mk === 'clients' || mk === 'seguiments') return crmDesaForm(fm, mk);
  if (!['oportunitats', 'obres'].includes(mk) || !fm.elements.clientId) return _saveCrm();
  const s = fm.elements.clientId;
  if (s.value === '__nou') {
    const nom = ($('#cli-nou') || {}).value || '';
    if (!nom.trim()) { s.value = ''; fm.elements.client.value = ''; }
    else { let c; try { c = await crmCreaClient(nom, crmGuessTipus(fm)); } catch (e) { return; } s.insertAdjacentHTML('beforeend', `<option value="${esc(c.id)}">${esc(c.nom)}</option>`); s.value = c.id; fm.elements.client.value = c.nom; }
  }
  const ct = fm.elements.contacte;
  if (ct && ct.tagName === 'SELECT' && ct.value === '__nou') { const n = (($('#cont-nou') || {}).value || '').trim(); if (n) ct.insertAdjacentHTML('beforeend', `<option>${esc(n)}</option>`); ct.value = n; }
  const cid = s.value, pers = ct && ct.value && ct.value !== '__nou' ? { nom: ct.value, telefon: (fm.elements.telefon || {}).value || '', email: (fm.elements.email || {}).value || '' } : null;
  await _saveCrm();
  if ($('#frm') || !cid || !pers) return; // no s'ha desat
  const c = S.clients.find((x) => x.id === cid); if (!c || (c.contactes || []).some((x) => nomNorm(x.nom) === nomNorm(pers.nom))) return;
  const { id: _, ...d } = c; try { await save('clients', cid, { ...d, contactes: [...(d.contactes || []), pers] }); } catch (e) { /* el contacte es pot afegir després */ }
};
async function crmDesaForm(fm, mk) {
  const { id, o } = readForm(), m = M[mk];
  const miss = m.camps.filter((f) => f.req && (o[f.k] == null || o[f.k] === ''));
  if (miss.length) { toast(`Falta omplir: ${miss.map((f) => f.l).join(', ')}.`); const el = $('#fld-' + miss[0].k); if (el) el.focus(); return; }
  if (mk === 'clients') { const dup = S.clients.find((c) => c.id !== id && nomNorm(c.nom) === nomNorm(o.nom)); if (dup) { toast(`Ja hi ha un client que es diu «${dup.nom}».`); return; } }
  const prev = id ? S[mk].find((x) => x.id === id) : null, nid = id || newId(mk === 'clients' ? 'cl' : 'sg');
  const body = { ...(prev || {}), ...o }; delete body.id;
  if (mk === 'clients' && !body.contactes) body.contactes = [];
  if (mk === 'seguiments' && body.estat === 'Fet' && (!prev || prev.estat !== 'Fet')) { body.fetData = today(); body.fetPer = meuNom(); }
  try { await save(mk, nid, body); } catch (e) { return; }
  logA(mk === 'clients' ? `${prev ? 'Client actualitzat' : 'Client nou'}: ${o.nom}` : `${prev ? 'Activitat actualitzada' : 'Activitat nova'}: ${o.text}`);
  closeDrawer(); toast(prev ? 'Canvis desats.' : mk === 'clients' ? 'Client creat.' : 'Activitat creada.');
  if (mk === 'clients' && !prev) location.hash = 'client-' + nid;
}

/* ---------- Estils ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
.crm-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.crm-tools input[type=search]{min-width:260px}
.crm-cont{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:10px 0;border-bottom:1px solid var(--line)}.crm-cont:last-child{border-bottom:0}
.crm-cont b{font-weight:600}.crm-cont .s{color:var(--muted);font-size:13px;grid-column:1}.crm-cont .bt{grid-row:1/span 2;grid-column:2;align-self:center}
.crm-emb{display:flex;flex-direction:column;align-items:center;gap:6px;margin:6px 0 4px}
.crm-emb .f{display:grid;grid-template-columns:1fr auto;align-items:center;gap:12px;padding:10px 16px;border-radius:6px;color:#fff;min-width:300px;box-sizing:border-box}
.crm-emb .f b{font-family:var(--f-disp);font-size:15px}.crm-emb .f span{font-variant-numeric:tabular-nums;font-size:13.5px;text-align:right}
.crm-cols{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:16px}
.crm-col{background:var(--sunk);border-radius:6px;padding:10px}.crm-col>header{display:flex;justify-content:space-between;gap:8px;font-weight:600;margin-bottom:8px;font-size:14px}
.crm-col>header small{color:var(--muted);font-weight:500;font-variant-numeric:tabular-nums}
.crm-card{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:9px 10px;margin-bottom:8px;cursor:pointer}.crm-card:hover{border-color:var(--link)}
.crm-card .n{font-weight:600;font-size:13.5px}.crm-card .m{display:flex;justify-content:space-between;gap:8px;color:var(--muted);font-size:12.5px;margin-top:4px;font-variant-numeric:tabular-nums}
.crm-tard{color:var(--bad);font-weight:600}
@media(max-width:900px){.crm-cols{grid-template-columns:1fr 1fr}}
</style>`);

/* ---------- Llista de clients ---------- */
const CRMQ = { q: '', tipus: '' };
function crmNomsSolts() {
  const vists = new Map();
  S.oportunitats.forEach((l) => { const n = String(l.client || (!esPrivat(l) && l.organ) || '').trim(); if (n && !clientDe(l) && !vists.has(nomNorm(n))) vists.set(nomNorm(n), [n, esPrivat(l) ? 'Promotor privat' : 'Administració pública']); });
  S.obres.forEach((o) => { const n = String(o.client || '').trim(); if (n && !clientDe(o, 'obres') && !vists.has(nomNorm(n))) vists.set(nomNorm(n), [n, o.modalitat === 'Pressupost privat' ? 'Promotor privat' : o.modalitat ? 'Administració pública' : 'Altres']); });
  return [...vists.values()];
}
function crmSeguentTxt(c) {
  const s = segsDe((x) => x.clientId === c.id && segPend(x))[0]; if (!s) return '<span class="muted">—</span>';
  return `<span class="${s.data < today() ? 'crm-tard' : ''}">${fmtD(s.data)}</span><span class="l2" style="display:block;font-size:12px;color:var(--muted)">${esc(s.tipus || '')} · ${esc(s.qui || '')}</span>`;
}
function crmTaula() {
  const q = nomNorm(CRMQ.q);
  const cs = cliOrd().filter((c) => (!CRMQ.tipus || c.tipus === CRMQ.tipus) && (!q || [c.nom, c.nif, c.tipus, ...(c.contactes || []).map((x) => x.nom)].some((v) => nomNorm(v).includes(q))));
  if (!S.clients.length) return emptyHtml('Encara no hi ha cap client', "Afegeix-ne un o porta al directori els que ja surten a les licitacions i a les obres.");
  if (!cs.length) return '<div class="empty">Cap client coincideix amb la cerca.</div>';
  return `<div class="tw"><table><thead><tr><th>Client</th><th>Persones de contacte</th><th class="num">Licitacions i pressupostos</th><th class="num">Adjudicades</th><th class="num">Obres</th><th class="num">Facturat</th><th class="num">Pendent de cobrar</th><th>Propera activitat</th></tr></thead><tbody>
  ${cs.map((c) => { const h = crmHist(c), cn = c.contactes || []; return `<tr data-act="crmObre" data-id="${esc(c.id)}"><td class="t-main">${esc(c.nom)}<span class="l2" style="display:block;font-size:12px;color:var(--muted)">${esc(c.tipus || '')}</span></td>
    <td>${cn.length ? esc(cn[0].nom) + (cn.length > 1 ? ` <span class="muted">+${cn.length - 1}</span>` : '') : '<span class="muted">—</span>'}</td>
    <td class="num">${h.lics.length}${h.vives.length ? `<span class="l2" style="display:block;font-size:12px;color:var(--muted)">${h.vives.length} en curs</span>` : ''}</td>
    <td class="num">${h.adj.length}${h.adj.length ? `<span class="l2" style="display:block;font-size:12px;color:var(--muted)">${fmtM(sum(h.adj, crmImp))}</span>` : ''}</td>
    <td class="num">${h.obs.length}</td><td class="num">${h.facturat ? fmtM(h.facturat) : '—'}</td>
    <td class="num">${h.pend > 0.005 ? `<span class="${h.vencut > 0.005 ? 'crm-tard' : ''}">${fmtM(h.pend)}</span>` : '—'}</td><td>${crmSeguentTxt(c)}</td></tr>`; }).join('')}</tbody></table></div>`;
}
function clientsHtml() {
  const solts = crmNomsSolts(), pend = segsDe(segPend), tard = pend.filter((s) => s.data < today());
  const hs = S.clients.map(crmHist), k = (l, v, s) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  return `<div class="head"><div><div class="eyebrow">Estudis</div><h1>Clients</h1></div><span class="sp"></span>
   ${CANWRITE && solts.length ? `<button class="btn" data-act="crmPorta">Porta-hi els clients de licitacions i obres <span class="code">${solts.length}</span></button>` : ''}
   ${CANWRITE ? '<button class="btn pri" data-act="new" data-mk="clients">+ Client nou</button>' : ''}</div>
  <div class="kpis">${k('Clients', S.clients.length, `${S.clients.filter((c, i) => hs[i].vives.length).length} amb licitacions o pressupostos en curs`)}
   ${k('Activitats pendents', pend.length, tard.length ? `<span class="crm-tard">${tard.length} fora de data</span>` : 'Cap fora de data')}
   ${k('Contractat', fmtM(sum(hs, (h) => h.contractat)), 'Obres dels clients del directori')}
   ${k('Pendent de cobrar', fmtM(sum(hs, (h) => h.pend)), `Vençut: ${fmtM(sum(hs, (h) => h.vencut))}`)}</div>
  <div class="tools"><input type="search" id="crm-q" placeholder="Cerca per nom, NIF o persona de contacte…" value="${esc(CRMQ.q)}" aria-label="Cerca clients">
   <select id="crm-t" aria-label="Filtra per tipus"><option value="">Tots els tipus</option>${CLI_TIPUS.map((t) => `<option ${t === CRMQ.tipus ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
  <div id="crm-llista">${crmTaula()}</div>`;
}
document.addEventListener('input', (e) => { if (e.target.id === 'crm-q') { CRMQ.q = e.target.value; const l = $('#crm-llista'); if (l) l.innerHTML = crmTaula(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'crm-t') { CRMQ.tipus = e.target.value; const l = $('#crm-llista'); if (l) l.innerHTML = crmTaula(); } });

/* ---------- Fitxa del client ---------- */
function segFila(s, ambClient) {
  const c = S.clients.find((x) => x.id === s.clientId), l = s.oportunitatId && S.oportunitats.find((x) => x.id === s.oportunitatId), p = segPend(s), tard = p && s.data && s.data < today();
  const on = [ambClient && c ? `<a href="#client-${esc(c.id)}">${esc(c.nom)}</a>` : '', l ? `<a href="#lic-${esc(l.id)}">${esc(l.codiEstudi || l.nom || '')}</a>` : ''].filter(Boolean).join(' · ');
  return `<div class="sf-row t-${!p ? 'ok' : tard ? 'bad' : 'info'}"><div><b>${esc(s.tipus || 'Activitat')}</b> ${esc(s.text || '')}<div class="s">${p ? `<span class="${tard ? 'crm-tard' : ''}">${fmtD(s.data)}</span>` : `Fet ${s.fetData ? fmtD(s.fetData) : ''}`} · ${esc((p ? s.qui : s.fetPer || s.qui) || '—')}${on ? ' · ' + on : ''}</div></div>
   <div class="bts"><button class="btn sm" data-act="edit" data-mk="seguiments" data-id="${esc(s.id)}">Obre</button>${p && CANWRITE ? `<button class="btn sm pri" data-act="segFet" data-id="${esc(s.id)}">Fet</button>` : ''}</div></div>`;
}
function clientHtml(id) {
  const c = S.clients.find((x) => x.id === id);
  if (!c) return '<div class="empty"><b>No s\'ha trobat el client</b><div><a class="btn" href="#clients">Torna a Clients</a></div></div>';
  const h = crmHist(c), cn = c.contactes || [], pend = segsDe((s) => s.clientId === id && segPend(s)), fets = S.seguiments.filter((s) => s.clientId === id && !segPend(s)).sort((a, b) => String(b.fetData || b.data).localeCompare(String(a.fetData || a.data)));
  const priv = ['Promotor privat', 'Particular', 'Administrador de finques'].includes(c.tipus), def = esc(JSON.stringify({ clientId: c.id, client: c.nom, modalitat: priv ? 'Pressupost privat' : 'Licitació pública' }));
  const k = (l, v, s) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const dd = (t, v) => (v ? `<dt>${t}</dt><dd>${v}</dd>` : '');
  const lics = h.lics.slice().sort((a, b) => String(b.presentacio || '').localeCompare(String(a.presentacio || '')));
  const fObra = (o) => { const fs = h.fes.filter((f) => f.obraId === o.id).map(feTot); return { fac: sum(fs, (x) => x.total), pend: sum(fs, (x) => x.pend) }; };
  return `<div class="crumb"><a href="#clients">Clients</a> / ${esc(c.nom)}</div>
  <div class="head"><div><div class="eyebrow">Estudis · ${esc(c.tipus || 'Client')}</div><h1>${esc(c.nom)}</h1></div><span class="sp"></span>
   ${CANWRITE ? `<button class="btn" data-act="new" data-mk="seguiments" data-def='${esc(JSON.stringify({ clientId: c.id }))}'>+ Activitat</button><button class="btn" data-act="new" data-mk="oportunitats" data-def='${def}'>+ Licitació o pressupost</button><button class="btn pri" data-act="edit" data-mk="clients" data-id="${esc(c.id)}">Edita</button>` : ''}</div>
  <div class="kpis" style="grid-template-columns:repeat(5,minmax(0,1fr))">${k('Licitacions i pressupostos', h.lics.length, h.vives.length ? `${h.vives.length} en curs · ${fmtM(sum(h.vives, crmImp))}` : 'Cap en curs')}
   ${k(`Taxa d'èxit ${crmI("Adjudicades sobre les que ja tenen resultat (adjudicades i perdudes). No compten les desestimades ni les que encara estan en curs.")}`, h.exit == null ? '—' : fmtN(h.exit * 100, 0) + '%', `${h.adj.length} adjudicades de ${h.adj.length + h.perd.length} amb resultat`)}
   ${k('Contractat', fmtM(h.contractat), `${h.obs.length} ${h.obs.length === 1 ? 'obra' : 'obres'}`)}
   ${k('Facturat', fmtM(h.facturat), `Cobrat: ${fmtM(h.cobrat)}`)}
   ${k('Pendent de cobrar', `<span class="${h.vencut > 0.005 ? 'crm-tard' : ''}">${fmtM(h.pend)}</span>`, `Vençut: ${fmtM(h.vencut)}`)}</div>
  <div class="grid2"><div class="stack">
   <section class="panel"><h2>Licitacions i pressupostos</h2><div class="pb">${lics.length ? `<div class="tw"><table><thead><tr><th>Codi</th><th>Nom</th><th>Tipus</th><th class="num">Import</th><th>Estat</th></tr></thead><tbody>
    ${lics.map((l) => `<tr data-act="crmLic" data-id="${esc(l.id)}"><td><span class="code">${esc(l.codiEstudi || '—')}</span></td><td class="t-main">${esc(l.nom || '')}<span class="l2" style="display:block;font-size:12px;color:var(--muted)">${l.presentacio ? fmtD(l.presentacio) : ''}</span></td><td>${esPrivat(l) ? 'Obra privada' : 'Licitació pública'}</td><td class="num">${crmImp(l) ? fmtM(crmImp(l)) : '—'}</td><td>${pill(l.estat || 'Detectada')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="muted">Encara no hi ha cap licitació ni pressupost d\'aquest client.</div>'}</div></section>
   <section class="panel"><h2>Obres</h2><div class="pb">${h.obs.length ? `<div class="tw"><table><thead><tr><th>Obra</th><th>Estat</th><th class="num">Contractat</th><th class="num">Facturat</th><th class="num">Pendent de cobrar</th></tr></thead><tbody>
    ${h.obs.map((o) => { const x = fObra(o); return `<tr data-act="goObra" data-id="${esc(o.id)}"><td class="t-main"><span class="code">${esc(o.codi || '')}</span> ${esc(o.nom || '')}</td><td>${pill(o.estat)}</td><td class="num">${fmtM(o.pressupost)}</td><td class="num">${x.fac ? fmtM(x.fac) : '—'}</td><td class="num">${x.pend > 0.005 ? fmtM(x.pend) : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="muted">Encara no hi ha cap obra d\'aquest client.</div>'}</div></section>
  </div><div class="stack">
   <section class="panel"><h2>Activitats<span class="sp"></span>${CANWRITE ? `<button class="btn sm" data-act="new" data-mk="seguiments" data-def='${esc(JSON.stringify({ clientId: c.id }))}'>+ Activitat</button>` : ''}</h2><div class="pb">
    ${pend.length ? pend.map((s) => segFila(s)).join('') : '<div class="muted">Cap activitat pendent.</div>'}
    ${fets.length ? `<details class="ob-tancades" style="margin-top:8px"><summary>Fetes <span class="code">${fets.length}</span></summary><div class="pb">${fets.map((s) => segFila(s)).join('')}</div></details>` : ''}</div></section>
   <section class="panel"><h2>Persones de contacte<span class="sp"></span>${CANWRITE ? `<button class="btn sm" data-act="crmCont" data-id="${esc(c.id)}" data-i="-1">+ Persona</button>` : ''}</h2><div class="pb">
    ${cn.length ? cn.map((p, i) => `<div class="crm-cont"><b>${esc(p.nom)}${p.carrec ? ` <span class="muted" style="font-weight:400">· ${esc(p.carrec)}</span>` : ''}</b>
      <div class="s">${[p.telefon && `<a href="tel:${esc(p.telefon.replace(/\s/g, ''))}">${esc(p.telefon)}</a>`, p.email && `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`].filter(Boolean).join(' · ') || 'Sense telèfon ni correu'}</div>
      ${CANWRITE ? `<div class="bt"><button class="btn sm" data-act="crmCont" data-id="${esc(c.id)}" data-i="${i}">Edita</button></div>` : ''}</div>`).join('') : '<div class="muted">Encara no hi ha cap persona de contacte.</div>'}</div></section>
   <section class="panel"><h2>Dades</h2><div class="pb"><dl class="meta">${dd('NIF', esc(c.nif || ''))}${dd('Telèfon', esc(c.telefon || ''))}${dd('Correu', c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '')}${dd('Web', c.web ? `<a href="${esc(/^https?:/.test(c.web) ? c.web : 'https://' + c.web)}" target="_blank" rel="noopener">${esc(c.web)}</a>` : '')}${dd('Adreça', esc(c.adreca || ''))}${dd('Responsable comercial', esc(c.responsable || ''))}</dl>
    ${c.notes ? `<div style="white-space:pre-wrap;margin-top:8px">${esc(c.notes)}</div>` : ''}${!c.nif && !c.telefon && !c.email && !c.adreca && !c.notes ? '<div class="muted">Sense dades. Afegeix-les amb «Edita».</div>' : ''}</div></section>
  </div></div>`;
}
function crmContDrawer(cid, i) {
  const c = S.clients.find((x) => x.id === cid); if (!c) return;
  const p = i >= 0 ? (c.contactes || [])[i] || {} : {}, f = (k, l, t) => `<div class="fld ${k === 'notes' ? 'w' : ''}"><label for="cc-${k}">${l}</label>${t === 'area' ? `<textarea id="cc-${k}">${esc(p[k] || '')}</textarea>` : `<input id="cc-${k}" value="${esc(p[k] || '')}">`}</div>`;
  drawer(i >= 0 ? `Persona de contacte: ${p.nom || ''}` : `Persona de contacte nova · ${c.nom}`, `<div class="fgrid">${f('nom', 'Nom i cognoms *')}${f('carrec', 'Càrrec')}${f('telefon', 'Telèfon')}${f('email', 'Correu')}${f('notes', 'Notes', 'area')}</div>`,
    `${i >= 0 ? `<button class="btn danger" data-act="crmContTreu" data-id="${esc(cid)}" data-i="${i}">Treu-la</button>` : ''}<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="crmContDesa" data-id="${esc(cid)}" data-i="${i}">Desa</button>`);
}
async function crmContDesa(cid, i, treu) {
  const c = S.clients.find((x) => x.id === cid); if (!c) return;
  const { id: _, ...d } = c, cs = (d.contactes || []).slice();
  if (treu) cs.splice(i, 1);
  else {
    const p = ['nom', 'carrec', 'telefon', 'email', 'notes'].reduce((o, k) => ({ ...o, [k]: ($('#cc-' + k) || {}).value.trim() }), {});
    if (!p.nom) { toast('Falta el nom.'); $('#cc-nom').focus(); return; }
    if (cs.some((x, j) => j !== i && nomNorm(x.nom) === nomNorm(p.nom))) { toast(`${p.nom} ja és a la llista.`); return; }
    if (i >= 0) cs[i] = p; else cs.push(p);
  }
  try { await save('clients', cid, { ...d, contactes: cs }); } catch (e) { return; }
  closeDrawer(); toast(treu ? 'Persona treta.' : 'Persona desada.');
}
async function segFet(id) {
  const s = S.seguiments.find((x) => x.id === id); if (!s) return;
  const { id: _, ...d } = s; try { await save('seguiments', id, { ...d, estat: 'Fet', fetData: today(), fetPer: meuNom() }); } catch (e) { return; }
  logA(`Seguiment fet: ${s.text || ''}`); toast('Fet. Si cal tornar-hi, crea\'n un altre amb la data nova.');
}
async function crmPorta() {
  const l = crmNomsSolts(); if (!l.length) return;
  const ds = l.map(([nom, tipus]) => ({ id: newId('cl'), dades: { nom, tipus, contactes: [] } }));
  try { await creaMolts('clients', ds); } catch (e) { return; }
  logA(`${ds.length} clients portats al directori`); toast(`${ds.length} ${ds.length === 1 ? 'client afegit' : 'clients afegits'} al directori.`);
}

/* ---------- Embut comercial ---------- */
let CRM_EMB = '';
function embutHtml() {
  const ls = S.oportunitats.filter((l) => !CRM_EMB || (CRM_EMB === 'priv' ? esPrivat(l) : !esPrivat(l)));
  const fases = ['Detectada', 'En estudi', 'Ofertada', 'Adjudicada'], any = today().slice(0, 4);
  const de = (e) => ls.filter((l) => (l.estat || 'Detectada') === e), pond = (a) => sum(a, (l) => crmImp(l) * crmProb(l) / 100);
  const obertes = ls.filter((l) => ['Detectada', 'En estudi', 'Ofertada'].includes(l.estat || 'Detectada'));
  const anyDe = (l) => String(l.obertura || l.presentacio || l.actualitzat || '').slice(0, 4) === any;
  const adjA = ls.filter((l) => l.estat === 'Adjudicada' && anyDe(l)), perdA = ls.filter((l) => l.estat === 'Perduda' && anyDe(l));
  const k = (l, v, s) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const mx = Math.max(1, ...fases.map((e) => sum(de(e), crmImp))), col = { Detectada: 'var(--neu)', 'En estudi': 'var(--info)', Ofertada: 'var(--warn)', Adjudicada: 'var(--ok)' };
  const emb = fases.map((e, i) => { const a = de(e), imp = sum(a, crmImp); return `<div class="f" style="background:${col[e]};width:${Math.max(30, 100 - i * 17)}%"><b>${esc(e)} · ${a.length}</b><span>${fmtM(imp)}${e !== 'Adjudicada' ? ` · ponderat ${fmtM(pond(a))}` : ''}</span></div>`; }).join('');
  const carta = (l) => { const c = clientDe(l); return `<div class="crm-card" data-act="crmLic" data-id="${esc(l.id)}"><div class="n">${l.codiEstudi ? `<span class="code">${esc(l.codiEstudi)}</span> ` : ''}${esc(l.nom || '')}</div>
    <div class="m"><span>${esc(c ? c.nom : l.client || l.organ || 'Sense client')}</span><span>${l.presentacio ? fmtD(l.presentacio) : ''}</span></div>
    <div class="m"><span>${crmImp(l) ? fmtM(crmImp(l)) : 'Sense import'}</span><span>${(l.estat || 'Detectada') === 'Adjudicada' ? '' : `${fmtN(crmProb(l), 0)}% · <b style="color:var(--ink)">${fmtM(crmImp(l) * crmProb(l) / 100)}</b>`}</span></div></div>`; };
  const tanc = ls.filter((l) => ['Perduda', 'Desestimada'].includes(l.estat));
  return `<div class="head"><div><div class="eyebrow">Estudis</div><h1>Embut comercial</h1></div><span class="sp"></span>
   <div class="seg">${[['', 'Totes'], ['pub', 'Licitacions públiques'], ['priv', 'Obres privades']].map(([v, t]) => `<button data-act="crmEmb" data-v="${v}" class="${CRM_EMB === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
  <div class="kpis">${k('En joc', fmtM(sum(obertes, crmImp)), `${obertes.length} detectades, en estudi o ofertades`)}
   ${k(`Import ponderat ${crmI("Import de cada licitació o pressupost multiplicat per la seva probabilitat. Si no se n'ha posat cap, s'agafa la de la fase: detectada 10 %, en estudi 25 %, ofertada 40 %.")}`, fmtM(pond(obertes)), 'El que és raonable esperar-ne')}
   ${k(`Adjudicat el ${any}`, fmtM(sum(adjA, crmImp)), `${adjA.length} ${adjA.length === 1 ? 'adjudicació' : 'adjudicacions'}`)}
   ${k(`Taxa d'èxit del ${any}`, adjA.length + perdA.length ? fmtN(adjA.length / (adjA.length + perdA.length) * 100, 0) + '%' : '—', `${adjA.length} guanyades de ${adjA.length + perdA.length} amb resultat`)}</div>
  <section class="panel"><div class="pb"><div class="crm-emb">${emb}</div></div></section>
  <div class="crm-cols">${fases.map((e) => { const a = de(e).sort((x, y) => crmImp(y) * crmProb(y) - crmImp(x) * crmProb(x)); return `<div class="crm-col"><header><span>${esc(e)}</span><small>${a.length} · ${fmtM(sum(a, crmImp))}</small></header>${a.map(carta).join('') || '<div class="muted" style="font-size:13px">Cap</div>'}</div>`; }).join('')}</div>
  ${tanc.length ? `<div class="small" style="margin-top:12px">També hi ha ${tanc.filter((l) => l.estat === 'Perduda').length} perdudes i ${tanc.filter((l) => l.estat === 'Desestimada').length} desestimades. Surten a <a href="#oportunitats">Licitacions i pressupostos</a>.</div>` : ''}`;
}

/* ---------- Licitació: client i seguiments ---------- */
function crmLicPanel(l) {
  const c = clientDe(l), ss = segsDe((s) => s.oportunitatId === l.id && segPend(s));
  const def = esc(JSON.stringify({ clientId: c ? c.id : '', oportunitatId: l.id }));
  const p = c && l.contacte && (c.contactes || []).find((x) => x.nom === l.contacte);
  return `<section class="panel"><h2>Client i activitats<span class="sp"></span>${CANWRITE && c ? `<button class="btn sm" data-act="new" data-mk="seguiments" data-def='${def}'>+ Activitat</button>` : ''}</h2><div class="pb">
   ${c ? `<dl class="meta"><dt>Client</dt><dd>${crmPot() ? `<a href="#client-${esc(c.id)}">${esc(c.nom)}</a>` : esc(c.nom)}</dd>${l.contacte ? `<dt>Persona de contacte</dt><dd>${esc(l.contacte)}${p && p.telefon ? ` · ${esc(p.telefon)}` : ''}</dd>` : ''}</dl>
    ${ss.length ? ss.map((s) => segFila(s)).join('') : '<div class="muted" style="margin-top:6px">Cap activitat pendent.</div>'}`
    : `<div class="muted">${l.client || l.organ ? `«${esc(l.client || l.organ)}» encara no és al directori de clients.` : 'Sense client.'} Tria'l a «Edita les dades».</div>`}</div></section>`;
}
const _licHtmlCrm = licHtml;
licHtml = function (id) {
  const h = _licHtmlCrm(id), l = S.oportunitats.find((x) => x.id === id); if (!l) return h;
  const k = '<div class="stack">', i = h.lastIndexOf(k);
  return i < 0 ? h : h.slice(0, i + k.length) + crmLicPanel(l) + h.slice(i + k.length);
};

/* ---------- Safata: seguiments de qui els ha de fer ---------- */
if (typeof safataCos === 'function') {
  const _cosCrm = safataCos;
  safataCos = function () { const m = segMeus(); if (esTecEst()) return sec('Activitats comercials', `${m.length}`, m, (s) => segFila(s, true), 'No tens cap activitat pendent.'); return (m.length ? sec('Activitats comercials', `${m.length}`, m, (s) => segFila(s, true), '') : '') + _cosCrm(); };
  const _compteCrm = safataCompte;
  safataCompte = function () { return _compteCrm() + segMeus().filter((s) => s.data <= today()).length; };
}

/* ---------- Rutes, menú i accés ---------- */
const CRM_RUTES = new Set(['clients', 'embut', 'client', 'seguiments']);
if (typeof admPotMenu === 'function') { const _apm = admPotMenu; admPotMenu = function (k) { if (esTecEst()) return TEC_EST_VEU.has(k); return CRM_RUTES.has(k) ? crmPot() : _apm(k); }; }
const _routeCrm = route;
route = function () {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('client-')) return { v: 'client', id: h.slice(7) };
  if (h === 'embut') return { v: 'embut' };
  if (esTecEst() && (!h || h === 'tauler')) return { v: 'oportunitats' };
  return _routeCrm();
};
const _navCrm = navHtml;
navHtml = function (r) { return _navCrm(r.v === 'client' || r.v === 'seguiments' ? { v: 'clients' } : r); };
const _viewCrm = viewHtml;
viewHtml = function (r) {
  if (r.v === 'lic') return _viewCrm(r).replace('</a> / Pressupost privat', '</a> / Obra privada').replace('Estudis · Pressupost privat · ', 'Estudis · Obra privada · ');
  if (esTecEst() && !TEC_EST_VEU.has(r.v)) return `<div class="head"><div><h1>Sense accés</h1></div></div><div class="empty">Qui porta Estudis treballa a Estudis. ${r.v === 'obra' ? "L'obra ja és creada: a partir d'ara la porten els caps d'obra." : ''}<div><a class="btn" href="#oportunitats">Torna a Licitacions i pressupostos</a></div></div>`;
  if (!CRM_RUTES.has(r.v)) return _viewCrm(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  if (!crmPot()) return `<div class="head"><div><h1>Sense accés</h1></div></div><div class="empty">Clients i l'embut comercial no formen part del teu rol.</div>`;
  return r.v === 'client' ? clientHtml(r.id) : r.v === 'embut' ? embutHtml() : clientsHtml();
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'crmObre') location.hash = 'client-' + a.dataset.id;
  else if (t === 'crmLic') location.hash = 'lic-' + a.dataset.id;
  else if (t === 'crmEmb') { CRM_EMB = a.dataset.v; paint(); }
  else if (t === 'crmCont') crmContDrawer(a.dataset.id, +a.dataset.i);
  else if (t === 'crmContDesa') crmContDesa(a.dataset.id, +a.dataset.i);
  else if (t === 'crmContTreu') crmContDesa(a.dataset.id, +a.dataset.i, true);
  else if (t === 'segFet') (typeof segFetDrawer === 'function' ? segFetDrawer : segFet)(a.dataset.id);
  else if (t === 'crmPorta') crmPorta();
});
