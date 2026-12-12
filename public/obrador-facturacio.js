/* Facturació emesa i cobraments (departament d'Administració).
   Registre de les factures a clients, amb cobraments i retencions de garantia. No emet factures legals: fins que es decideixi Verifactu,
   la factura legal surt del programa de comptabilitat i aquí se'n porta el control. Base = suma de línies; IVA segons el tipus;
   a cobrar = base + IVA − retenció de garantia. La retenció es cobra a part (cobrament de tipus «Garantia»). */

/* ---------- Menú: ajuda per afegir entrades ---------- */
function navAfegeix(grup, item, despresDe, abansDeGrup) {
  let g = NAV.find((x) => x.g === grup);
  if (!g) { g = { g: grup, items: [] }; const i = abansDeGrup ? NAV.findIndex((x) => x.g === abansDeGrup) : -1; NAV.splice(i < 0 ? NAV.length : i, 0, g); }
  if (g.items.some((x) => x[0] === item[0])) return;
  const j = despresDe ? g.items.findIndex((x) => x[0] === despresDe) : -1;
  g.items.splice(j < 0 ? g.items.length : j + 1, 0, item);
}
navAfegeix('Administració', ['emeses', 'Factures emeses', 'M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4M10 16h2'], null, 'Control');
navAfegeix('Administració', ['cobraments', 'Cobraments', 'M3 7h18v10H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 10v4M18 10v4']);
Object.assign(DEPT, { emeses: 'Administració', cobraments: 'Administració' });

/* ---------- Dades ---------- */
const FE_IVA = ['21%', '10%', 'ISP (inversió del subjecte passiu)', 'Exempta'];
const FE_FORMES = ['Transferència', 'Confirming', 'Pagaré', 'Domiciliació', 'Xec', 'Altres'];
Object.assign(TONE, { Emesa: 'info', 'Cobrada parcial': 'warn', 'Anul·lada': 'bad', Rectificativa: 'warn' });
S.emeses = [];
COLS.push('emeses');
M.emeses = { t: 'Factures emeses', s: 'factura emesa', pref: 'FE', tit: 'num', camps: [{ k: 'num', l: 'Núm.', tp: 'code' }, { k: 'obraId', l: 'Obra', tp: 'obra' }, { k: 'data', l: 'Data', tp: 'date' }], cols: ['num'] };
M.obres.camps.push({ k: 'retGarantia', l: 'Retenció de garantia a les factures (%)', tp: 'pct' });
const feN = (v) => (typeof v === 'number' ? v : String(v ?? '').trim() === '' ? 0 : nv(String(v).replace('€', '')));
function feTot(f) {
  const ls = f.linies || [], mal = ls.some((l) => isNaN(feN(l.q)) || isNaN(feN(l.p)));
  const base = r2(sum(ls, (l) => r2((feN(l.q) || 0) * (feN(l.p) || 0))));
  const pct = /^(ISP|Exempta)/.test(f.iva || '') ? 0 : parseFloat(f.iva) || 0;
  const iva = r2(base * pct / 100), ret = r2(base * (feN(f.retencio) || 0) / 100), total = r2(base + iva), aCobrar = r2(total - ret);
  const cs = f.cobraments || [], cobrat = r2(sum(cs.filter((c) => c.tipus !== 'Garantia'), (c) => feN(c.import))), garCobrada = r2(sum(cs.filter((c) => c.tipus === 'Garantia'), (c) => feN(c.import)));
  return { base, pct, iva, ret, total, aCobrar, cobrat, pend: r2(aCobrar - cobrat), garCobrada, garPend: r2(ret - garCobrada), mal };
}
function feEstat(f, t = feTot(f)) {
  if (f.estat === 'Esborrany' || f.estat === 'Anul·lada') return f.estat;
  if (t.aCobrar > 0 ? t.pend <= 0.005 : t.pend >= -0.005) return 'Cobrada';
  if (t.cobrat) return 'Cobrada parcial';
  if (f.venciment && f.venciment < today()) return 'Vençuda';
  return 'Emesa';
}
const feViva = (f) => !['Esborrany', 'Anul·lada'].includes(f.estat);
const feDeCert = (cid) => S.emeses.find((f) => f.certificacioId === cid && f.estat !== 'Anul·lada');
const feClient = (oid) => { const o = obra(oid) || {}; return o.certClient || o.client || ''; };
const diesMes = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/* La certificació va de la mà de la seva factura: Facturada mentre no es cobra, Cobrada quan es cobra tota */
async function feSincCert(f, existeix) {
  const c = f.certificacioId && S.certificacions.find((x) => x.id === f.certificacioId); if (!c) return;
  const viva = existeix && feViva(f), est = viva ? (feEstat(f) === 'Cobrada' ? 'Cobrada' : 'Facturada') : (['Facturada', 'Cobrada'].includes(c.estat) ? 'Conformada' : c.estat);
  if (c.estat === est) return;
  const { id, ...r } = c; try { await save('certificacions', id, { ...r, estat: est }); } catch (x) { /* ja avisa save */ }
}

/* ---------- Llista ---------- */
const FEV = { any: '', estat: '' };
const _listFe = listHtml;
listHtml = function (mk, fo) {
  if (mk !== 'emeses') return _listFe(mk, fo);
  const st = mv('emeses'), q = (st.q || '').toLowerCase();
  const tot = S.emeses.filter((f) => !fo || f.obraId === fo), anys = [...new Set(tot.map((f) => String(f.data || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const rows = tot.map((f) => ({ f, t: feTot(f) })).map((x) => ({ ...x, e: feEstat(x.f, x.t) }))
    .filter((x) => (fo || !st.obra || x.f.obraId === st.obra) && (!FEV.any || String(x.f.data || '').startsWith(FEV.any)) && (!FEV.estat || x.e === FEV.estat) && (!q || [x.f.num, x.f.client, x.f.concepte, obraTxt(x.f.obraId)].some((v) => String(v || '').toLowerCase().includes(q))))
    .sort((a, b) => String(b.f.data || '').localeCompare(String(a.f.data || '')) || String(b.f.num).localeCompare(String(a.f.num), 'ca', { numeric: true }));
  const vives = rows.filter((x) => feViva(x.f));
  const tools = `<div class="tools"><input type="search" id="q-emeses${fo ? 'o' : ''}" placeholder="Cerca número, client, concepte…" value="${esc(st.q)}" data-bind="q" data-mk="emeses" aria-label="Cerca factures">${fo ? '' : `<select id="fo-emeses" data-bind="obra" data-mk="emeses" aria-label="Filtra per obra"><option value="">Totes les obres</option>${obraOpts(st.obra)}</select>`}
   <select id="fe-any" data-fev="any" aria-label="Any"><option value="">Tots els anys</option>${anys.map((a) => `<option ${a === FEV.any ? 'selected' : ''}>${a}</option>`).join('')}</select>
   <select id="fe-estat" data-fev="estat" aria-label="Estat"><option value="">Tots els estats</option>${['Esborrany', 'Emesa', 'Cobrada parcial', 'Vençuda', 'Cobrada', 'Anul·lada'].map((e) => `<option ${e === FEV.estat ? 'selected' : ''}>${e}</option>`).join('')}</select>
   <span style="flex:1"></span>${rows.length ? '<button class="btn sm" data-act="feXls">Excel per a la gestoria</button>' : ''}${fo && CANWRITE ? `<button class="btn pri sm" data-act="new" data-mk="emeses" data-def='${esc(JSON.stringify({ obraId: fo }))}'>+ Nova factura</button>` : ''}</div>
   <div class="small" style="margin:-4px 0 10px">Registre i control de cobrament. La factura legal es continua emetent amb el programa de comptabilitat (Verifactu pendent de decidir).</div>`;
  if (!tot.length) return tools + emptyHtml('Encara no hi ha factures emeses', 'Crea-les des d\'una certificació conformada o amb «+ Nova factura».', 'emeses', fo ? { obraId: fo } : null);
  return tools + `<div class="tw"><table><thead><tr><th>Núm.</th><th>Data</th>${fo ? '' : '<th>Obra</th>'}<th>Client</th><th>Concepte</th><th class="num">Base</th><th class="num">Total</th><th class="num">A cobrar<br>Cobrat</th><th class="num">Pendent</th><th>Venciment</th><th>Estat</th></tr></thead><tbody>
   ${rows.map(({ f, t, e }) => `<tr data-act="feObre" data-id="${esc(f.id)}"><td class="t-main code">${esc(f.num || '')}${f.tipus === 'Rectificativa' ? '<span class="l2">Rectificativa</span>' : ''}</td><td>${fmtD(f.data)}</td>${fo ? '' : `<td>${obraLbl(f.obraId)}</td>`}<td>${esc(f.client || '')}</td><td>${esc(String(f.concepte || '').slice(0, 70))}</td><td class="num">${fmtM(t.base)}</td><td class="num">${fmtM(t.total)}</td><td class="num">${fmtM(t.aCobrar)}<span class="l2">${fmtM(t.cobrat)}</span></td><td class="num">${feViva(f) ? fmtM(t.pend) : '—'}${t.ret ? `<span class="l2">Garantia ${fmtM(t.garPend)}</span>` : ''}</td><td>${e === 'Vençuda' ? `<b style="color:var(--bad)">${fmtD(f.venciment)}</b>` : fmtD(f.venciment)}</td><td>${pill(e)}</td></tr>`).join('')}
   <tr class="cap"><td colspan="${fo ? 4 : 5}">Total (sense esborranys ni anul·lades)</td><td class="num">${fmtM(sum(vives, (x) => x.t.base))}</td><td class="num">${fmtM(sum(vives, (x) => x.t.total))}</td><td class="num">${fmtM(sum(vives, (x) => x.t.aCobrar))}<span class="l2">${fmtM(sum(vives, (x) => x.t.cobrat))}</span></td><td class="num">${fmtM(sum(vives, (x) => x.t.pend))}</td><td colspan="2"></td></tr></tbody></table></div>`;
};
document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.fev; if (k) { FEV[k] = e.target.value; schedule(); } });

/* ---------- Editor ---------- */
let FE = null; // { id, nou, d }
const feNova = (def) => {
  const oid = (def && def.obraId) || '', o = obra(oid) || {}, data = today();
  return { num: nextCode('emeses'), tipus: 'Ordinària', data, venciment: coVencCli(oid, data), obraId: oid, client: feClient(oid), nifClient: '', adrecaClient: '', concepte: '', iva: o.certIva || '21%', retencio: o.retGarantia ?? '', estat: 'Esborrany', linies: [{ concepte: '', q: 1, p: '' }], cobraments: [], notes: '', ...(def || {}) };
};
const _openFe = openForm;
openForm = function (mk, id, def) { if (mk !== 'emeses') return _openFe(mk, id, def); feObre(id, def); };
function feObre(id, def) {
  const r = id && S.emeses.find((x) => x.id === id); if (id && !r) return;
  FE = { id: r ? r.id : newId('fe'), nou: !r, d: r ? JSON.parse(JSON.stringify((({ id: _, ...x }) => x)(r))) : feNova(def) };
  fePinta();
}
function fePinta() {
  const d = FE.d, t = feTot(d), e = feEstat(d, t), dis = CANWRITE ? '' : 'disabled';
  const inp = (k, l, x = '', w) => `<div class="fld${w ? ' w' : ''}"><label for="fe-${k}">${l}</label><input id="fe-${k}" data-fe="${k}" value="${esc(d[k] ?? '')}" autocomplete="off" ${x} ${dis}></div>`;
  const sel = (k, l, o) => `<div class="fld"><label for="fe-${k}">${l}</label><select id="fe-${k}" data-fe="${k}" ${dis}>${o.map((x) => `<option ${x === d[k] ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
  const certs = d.obraId ? certsDe(d.obraId).filter((c) => c.id === d.certificacioId || !feDeCert(c.id)) : [];
  const rects = S.emeses.filter((f) => f.id !== FE.id && f.tipus !== 'Rectificativa' && feViva(f));
  const lin = (l, i) => `<tr style="cursor:default" data-fl="${i}"><td><input class="ed txt" data-flk="concepte" value="${esc(l.concepte || '')}" aria-label="Concepte" ${dis}></td><td style="width:90px"><input class="ed" data-flk="q" inputmode="decimal" value="${esc(typeof l.q === 'number' ? fmtN(l.q) : l.q ?? '')}" aria-label="Quantitat" ${dis}></td><td style="width:120px"><input class="ed" data-flk="p" inputmode="decimal" value="${esc(typeof l.p === 'number' ? fmtN(l.p) : l.p ?? '')}" aria-label="Preu" ${dis}></td><td class="num" style="width:110px">${fmtM(r2((feN(l.q) || 0) * (feN(l.p) || 0)))}</td><td style="width:34px">${dis ? '' : `<button class="btn sm" type="button" data-act="feTreuL" data-i="${i}" aria-label="Treu la línia">×</button>`}</td></tr>`;
  const cob = (c, i) => `<tr style="cursor:default" data-fc="${i}"><td style="width:150px"><input class="ed txt" type="date" data-fck="data" value="${esc(c.data || '')}" aria-label="Data del cobrament" ${dis}></td><td><select class="ed txt" data-fck="tipus" aria-label="Tipus" ${dis}>${['Normal', 'Garantia'].map((x) => `<option ${x === (c.tipus || 'Normal') ? 'selected' : ''}>${x}</option>`).join('')}</select></td><td><select class="ed txt" data-fck="forma" aria-label="Forma de pagament" ${dis}>${FE_FORMES.map((x) => `<option ${x === c.forma ? 'selected' : ''}>${x}</option>`).join('')}</select></td><td style="width:120px"><input class="ed" data-fck="import" inputmode="decimal" value="${esc(typeof c.import === 'number' ? fmtN(c.import) : c.import ?? '')}" aria-label="Import cobrat" ${dis}></td><td style="width:34px">${dis ? '' : `<button class="btn sm" type="button" data-act="feTreuC" data-i="${i}" aria-label="Treu el cobrament">×</button>`}</td></tr>`;
  const f = (l, v, b) => `<span${b ? ' style="font-weight:600"' : ''}>${l}</span><b>${v}</b>`;
  const body = `<div class="fgrid">
   ${inp('num', 'Núm. de factura *', 'class="mono"')}${sel('tipus', 'Tipus', ['Ordinària', 'Rectificativa'])}
   ${inp('data', 'Data', 'type="date"')}${inp('venciment', 'Venciment', 'type="date"')}
   <div class="fld w"><label for="fe-obraId">Obra</label><select id="fe-obraId" data-fe="obraId" ${dis}>${obraOpts(d.obraId, '— Sense obra —')}</select></div>
   ${d.obraId ? `<div class="fld w"><label for="fe-certificacioId">Certificació</label><select id="fe-certificacioId" data-fe="certificacioId" ${dis}><option value="">— Cap —</option>${certs.map((c) => `<option value="${esc(c.id)}" ${c.id === d.certificacioId ? 'selected' : ''}>Certificació ${esc(c.num)} · ${esc(nomMesC(String(c.mes || c.data || '').slice(0, 7)))} · ${fmtM(certPer(c))}</option>`).join('')}</select></div>` : ''}
   ${d.tipus === 'Rectificativa' ? `<div class="fld w"><label for="fe-rectificaId">Rectifica la factura</label><select id="fe-rectificaId" data-fe="rectificaId" ${dis}><option value="">— Tria-la —</option>${rects.map((x) => `<option value="${esc(x.id)}" ${x.id === d.rectificaId ? 'selected' : ''}>${esc(x.num)} · ${esc(x.client || '')} · ${fmtM(feTot(x).total)}</option>`).join('')}</select></div>${inp('motiu', 'Motiu de la rectificació', '', 1)}` : ''}
   ${inp('client', 'Client *', '', 1)}${inp('nifClient', 'NIF del client')}${inp('adrecaClient', 'Adreça del client')}
   ${inp('concepte', 'Concepte', '', 1)}
   ${sel('iva', 'IVA', FE_IVA)}${inp('retencio', 'Retenció de garantia (%)', 'inputmode="decimal"')}
   <div class="fld"><label for="fe-estat">Estat</label><select id="fe-estat" data-fe="estat" ${dis}>${['Esborrany', 'Emesa', 'Anul·lada'].map((x) => `<option value="${x}" ${x === (d.estat === 'Esborrany' || d.estat === 'Anul·lada' ? d.estat : 'Emesa') ? 'selected' : ''}>${x === 'Emesa' ? 'Emesa (registrada)' : x}</option>`).join('')}</select></div>
   <div class="fld"><label>Situació</label><div style="padding:8px 0">${pill(e)}</div></div></div>
   ${d.obraId ? `<div class="small">Condicions de cobrament de l'obra: ${esc(coResumCli(d.obraId))}</div>` : ''}
   <div><b>Línies</b><div class="tw"><table><thead><tr><th>Concepte</th><th class="num">Quantitat</th><th class="num">Preu</th><th class="num">Import</th><th></th></tr></thead><tbody>${(d.linies || []).map(lin).join('')}</tbody></table></div>${dis ? '' : '<button class="btn sm" type="button" data-act="feNovaL" style="margin-top:6px">+ Línia</button>'}</div>
   <div class="calc">${f('Base imposable', fmtM(t.base))}${f(`IVA ${/^ISP/.test(d.iva) ? '(ISP)' : esc(d.iva || '')}`, fmtM(t.iva))}${f('Total factura', fmtM(t.total), 1)}${f(`Retenció de garantia ${fmtN(feN(d.retencio) || 0)}%`, '−' + fmtM(t.ret))}${f('A cobrar', fmtM(t.aCobrar), 1)}${f('Cobrat', fmtM(t.cobrat))}${f('Pendent', fmtM(t.pend), 1)}${t.ret ? f('Garantia pendent', fmtM(t.garPend)) : ''}</div>
   <div><b>Cobraments</b>${(d.cobraments || []).length ? `<div class="tw"><table><thead><tr><th>Data</th><th>Tipus</th><th>Forma</th><th class="num">Import</th><th></th></tr></thead><tbody>${d.cobraments.map(cob).join('')}</tbody></table></div>` : '<div class="small">Encara no s\'ha cobrat res.</div>'}
   ${dis ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn sm" type="button" data-act="feNouC">+ Cobrament</button>${t.pend > 0.005 ? `<button class="btn sm" type="button" data-act="feTotCobrat">Cobrat tot el pendent avui</button>` : ''}${t.garPend > 0.005 ? '<button class="btn sm" type="button" data-act="feGarantia">Cobrada la garantia avui</button>' : ''}</div>`}</div>
   <div class="fld w"><label for="fe-notes">Notes</label><textarea id="fe-notes" data-fe="notes" rows="2" ${dis}>${esc(d.notes || '')}</textarea></div>`;
  const foot = CANWRITE ? `${FE.nou ? '' : '<button class="btn danger" data-act="feDel">Elimina</button>'}<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="feDesa">Desa</button>` : '<span class="sp"></span><button class="btn" data-act="close">Tanca</button>';
  const sc = $('#drawerHost .body') ? $('#drawerHost .body').scrollTop : 0;
  drawer(FE.nou ? 'Nova factura emesa' : `Factura ${d.num || ''}`, body, foot);
  $('#drawerHost .drawer').classList.add('ampla'); $('#drawerHost .body').scrollTop = sc;
}
const feRepinta = () => { const a = document.activeElement, id = a && a.closest('#drawerHost') ? [a.dataset.fe, a.dataset.flk, a.dataset.fck, a.closest('tr') && (a.closest('tr').dataset.fl ?? a.closest('tr').dataset.fc)].join('|') : null, ss = a && a.selectionStart;
  fePinta();
  if (id) { const [k, lk, ck, i] = id.split('|'); const el = k ? $(`[data-fe="${k}"]`) : lk ? document.querySelector(`tr[data-fl="${i}"] [data-flk="${lk}"]`) : ck ? document.querySelector(`tr[data-fc="${i}"] [data-fck="${ck}"]`) : null; if (el) { el.focus(); try { if (ss != null) el.setSelectionRange(ss, ss); } catch (x) { /* camp sense selecció */ } } } };
document.addEventListener('input', (e) => {
  const t = e.target; if (!FE || !t.closest || !t.closest('#drawerHost')) return;
  if (t.dataset.fe) FE.d[t.dataset.fe] = t.value;
  else if (t.dataset.flk) FE.d.linies[+t.closest('tr').dataset.fl][t.dataset.flk] = t.value;
  else if (t.dataset.fck) FE.d.cobraments[+t.closest('tr').dataset.fc][t.dataset.fck] = t.value;
  else return;
  if (t.tagName !== 'SELECT') { clearTimeout(FE.tm); FE.tm = setTimeout(feCalc, 150); }
});
/* Actualitza els imports sense refer el formulari mentre s'escriu */
function feCalc() {
  if (!FE || !$('#drawerHost .calc')) return;
  const t = feTot(FE.d), cs = [...$('#drawerHost .calc').querySelectorAll('b')], v = [fmtM(t.base), fmtM(t.iva), fmtM(t.total), '−' + fmtM(t.ret), fmtM(t.aCobrar), fmtM(t.cobrat), fmtM(t.pend), fmtM(t.garPend)];
  cs.forEach((b, i) => { if (v[i] != null) b.textContent = v[i]; });
  document.querySelectorAll('tr[data-fl]').forEach((tr) => { const l = FE.d.linies[+tr.dataset.fl]; tr.querySelector('td.num').textContent = fmtM(r2((feN(l.q) || 0) * (feN(l.p) || 0))); });
}
document.addEventListener('change', (e) => {
  const t = e.target; if (!FE || !t.closest || !t.closest('#drawerHost')) return;
  const d = FE.d, k = t.dataset.fe;
  if (k === 'obraId') { const o = obra(d.obraId) || {}; d.client = feClient(d.obraId) || d.client; d.iva = o.certIva || d.iva; if (o.retGarantia != null && o.retGarantia !== '') d.retencio = o.retGarantia; if (FE.nou && d.data) d.venciment = coVencCli(d.obraId, d.data); d.certificacioId = ''; }
  if (k === 'certificacioId' && d.certificacioId) { const c = S.certificacions.find((x) => x.id === d.certificacioId); if (c) { d.linies = [{ concepte: `Certificació núm. ${c.num} — ${nomMesC(String(c.mes || c.data || '').slice(0, 7)).toLowerCase()}`, q: 1, p: certPer(c) }]; d.iva = c.iva || d.iva; if (!d.concepte) d.concepte = `Certificació núm. ${c.num}`; } }
  if (k === 'data' && d.data && FE.nou) d.venciment = coVencCli(d.obraId, d.data);
  if (k === 'tipus' && d.tipus === 'Rectificativa' && FE.nou && !/^FR/.test(d.num)) d.num = d.num.replace(/^FE/, 'FER');
  if (k === 'rectificaId' && d.rectificaId) { const x = S.emeses.find((y) => y.id === d.rectificaId); if (x) { d.obraId = x.obraId; d.client = x.client; d.nifClient = x.nifClient; d.adrecaClient = x.adrecaClient; d.iva = x.iva; d.retencio = x.retencio; d.linies = (x.linies || []).map((l) => ({ concepte: 'Rectificació: ' + (l.concepte || ''), q: -(feN(l.q) || 0), p: feN(l.p) })); } }
  if (['obraId', 'certificacioId', 'tipus', 'rectificaId', 'data', 'estat', 'iva', 'retencio'].includes(k)) feRepinta();
  else if (t.dataset.fck === 'tipus') feCalc();
  else if ((t.dataset.flk && t.dataset.flk !== 'concepte') || t.dataset.fck === 'import') { const v = t.value.trim(); if (v && !isNaN(feN(v))) t.value = fmtN(feN(v)); feCalc(); }
});
async function feDesa() {
  const d = FE.d, b = document.querySelector('[data-act="feDesa"]');
  if (!String(d.num || '').trim()) { toast('Falta el número de factura.'); return; }
  if (S.emeses.some((x) => x.id !== FE.id && String(x.num).trim() === String(d.num).trim())) { toast('Ja hi ha una factura amb aquest número.'); return; }
  if (!String(d.client || '').trim()) { toast('Falta el client.'); return; }
  if (d.tipus === 'Rectificativa' && !d.rectificaId) { toast('Tria quina factura rectifica.'); return; }
  const ls = (d.linies || []).filter((l) => String(l.concepte || '').trim() || String(l.p ?? '').trim());
  if (!ls.length) { toast('La factura no té cap línia.'); return; }
  for (const l of ls) { if (isNaN(feN(l.q)) || isNaN(feN(l.p))) { toast('Hi ha una quantitat o un preu que no és correcte.'); return; } l.q = feN(l.q); l.p = feN(l.p); }
  const cs = (d.cobraments || []).filter((c) => String(c.import ?? '').trim());
  for (const c of cs) { if (isNaN(feN(c.import)) || !c.data) { toast('Cada cobrament necessita data i import.'); return; } c.import = feN(c.import); }
  if (d.retencio !== '' && (isNaN(feN(d.retencio)) || feN(d.retencio) < 0 || feN(d.retencio) > 100)) { toast('La retenció ha de ser entre 0 i 100.'); return; }
  const net = { ...d, linies: ls, cobraments: cs, retencio: d.retencio === '' ? '' : feN(d.retencio) }, prevCert = (S.emeses.find((x) => x.id === FE.id) || {}).certificacioId;
  delete net.tm; b.disabled = true;
  try { await save('emeses', FE.id, net); } catch (x) { b.disabled = false; return; }
  const f = { ...net, id: FE.id };
  await feSincCert(f, true);
  if (prevCert && prevCert !== net.certificacioId) await feSincCert({ certificacioId: prevCert }, false);
  logA(`${FE.nou ? 'Nova factura emesa' : 'Factura emesa actualitzada'}: ${net.num}`); toast('Factura desada.'); FE = null; closeDrawer();
}
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'feObre') { feObre(a.dataset.id); return; }
  if (t === 'feXls') { feXls(); return; }
  if (t === 'ceFactura') { const c = S.certificacions.find((x) => x.id === a.dataset.id); if (!c) return; const o = obra(c.obraId) || {};
    FE = { id: newId('fe'), nou: true, d: feNova({ obraId: c.obraId, certificacioId: c.id, iva: c.iva || o.certIva || '21%', concepte: `Certificació núm. ${c.num}`, linies: [{ concepte: `Certificació núm. ${c.num} — ${nomMesC(String(c.mes || c.data || '').slice(0, 7)).toLowerCase()}`, q: 1, p: certPer(c) }] }) }; fePinta(); return; }
  if (t === 'ceVeuFactura') { feObre(a.dataset.id); return; }
  if (!FE) return;
  const d = FE.d;
  if (t === 'feNovaL') { d.linies.push({ concepte: '', q: 1, p: '' }); feRepinta(); }
  else if (t === 'feTreuL') { d.linies.splice(+a.dataset.i, 1); feRepinta(); }
  else if (t === 'feNouC') { (d.cobraments = d.cobraments || []).push({ data: today(), tipus: 'Normal', forma: coForma(d.obraId), import: '' }); feRepinta(); }
  else if (t === 'feTreuC') { d.cobraments.splice(+a.dataset.i, 1); feRepinta(); }
  else if (t === 'feTotCobrat') { const x = feTot(d); (d.cobraments = d.cobraments || []).push({ data: today(), tipus: 'Normal', forma: coForma(d.obraId), import: x.pend }); if (d.estat === 'Esborrany') d.estat = 'Emesa'; feRepinta(); }
  else if (t === 'feGarantia') { const x = feTot(d); (d.cobraments = d.cobraments || []).push({ data: today(), tipus: 'Garantia', forma: coForma(d.obraId), import: x.garPend }); feRepinta(); }
  else if (t === 'feDesa') feDesa();
  else if (t === 'feDel') {
    if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma: elimina'; setTimeout(() => { if (a.isConnected) { a.classList.remove('arm'); a.textContent = 'Elimina'; } }, 4000); return; }
    const num = d.num, cid = d.certificacioId;
    try { await remove('emeses', FE.id); } catch (x) { return; }
    if (cid) await feSincCert({ certificacioId: cid }, false);
    logA(`Factura emesa eliminada: ${num}`); toast('Factura eliminada.'); FE = null; closeDrawer();
  }
});
async function feXls() {
  const X = await ObradorLectura.xlsx(), E = '#,##0.00 "€"', n = (v) => ({ t: 'n', v: +v || 0, z: E });
  const rows = S.emeses.filter((f) => !FEV.any || String(f.data || '').startsWith(FEV.any)).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const A = [['Núm.', 'Tipus', 'Data', 'Venciment', 'Obra', 'Client', 'NIF', 'Concepte', 'Base', 'IVA %', 'IVA', 'Total', 'Retenció garantia', 'A cobrar', 'Cobrat', 'Pendent', 'Estat']];
  rows.forEach((f) => { const t = feTot(f), o = obra(f.obraId) || {}; A.push([f.num || '', f.tipus || 'Ordinària', f.data || '', f.venciment || '', o.codi || '', f.client || '', f.nifClient || '', f.concepte || '', n(t.base), /^ISP/.test(f.iva) ? 'ISP' : f.iva || '', n(t.iva), n(t.total), n(t.ret), n(t.aCobrar), n(t.cobrat), n(t.pend), feEstat(f, t)]); });
  const ws = X.utils.aoa_to_sheet(A); ws['!cols'] = A[0].map((h, i) => ({ wch: [12, 12, 11, 11, 8, 30, 12, 40][i] || 13 }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Factures emeses');
  const u = URL.createObjectURL(new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const l = document.createElement('a'); l.href = u; l.download = `Factures emeses${FEV.any ? ' ' + FEV.any : ''}.xlsx`; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}

/* Botó «Crea la factura» a la certificació */
const _paintFe = paint;
paint = function () {
  _paintFe();
  if (!CD.d || !CD.id || !$('#ce-st')) return;
  const bar = document.querySelector('#view .tools [data-act="ceTorna"]'); if (!bar || document.querySelector('[data-act="ceFactura"],[data-act="ceVeuFactura"]')) return;
  const f = feDeCert(CD.id);
  if (f) bar.parentElement.insertAdjacentHTML('beforeend', `<button class="btn sm" data-act="ceVeuFactura" data-id="${esc(f.id)}">Factura ${esc(f.num)}</button>`);
  else if (CANWRITE && ['Presentada', 'Conformada'].includes(CD.d.estat)) bar.parentElement.insertAdjacentHTML('beforeend', `<button class="btn sm pri" data-act="ceFactura" data-id="${esc(CD.id)}">Crea la factura</button>`);
};

/* ---------- Cobraments ---------- */
const _routeFe = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return h === 'cobraments' ? { v: h } : _routeFe(); };
const _viewFe = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'cobraments') return _viewFe(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  return cobramentsHtml();
};
function cobramentsHtml() {
  const t0 = today(), xs = S.emeses.filter(feViva).map((f) => ({ f, t: feTot(f) })).map((x) => ({ ...x, e: feEstat(x.f, x.t) }));
  const pend = xs.filter((x) => x.t.pend > 0.005).sort((a, b) => String(a.f.venciment || '9').localeCompare(String(b.f.venciment || '9')));
  const venc = pend.filter((x) => x.f.venciment && x.f.venciment < t0), gar = xs.filter((x) => x.t.garPend > 0.005);
  const cobs = xs.flatMap((x) => (x.f.cobraments || []).map((c) => ({ ...c, f: x.f }))), mes = t0.slice(0, 7);
  const perMes = {}; cobs.forEach((c) => { const m = String(c.data || '').slice(0, 7); if (m) perMes[m] = (perMes[m] || 0) + feN(c.import); });
  const ms = Object.keys(perMes).sort().reverse().slice(0, 12);
  const sense = S.certificacions.filter((c) => ['Conformada', 'Facturada'].includes(c.estat) && !feDeCert(c.id));
  return `<div class="head"><div><div class="eyebrow">Administració</div><h1>Cobraments</h1></div><span class="sp"></span>${CANWRITE ? '<button class="btn pri" data-act="new" data-mk="emeses">+ Nova factura</button>' : ''}</div>
  <div class="kpis">
   <div class="kpi"><div class="l">Pendent de cobrament</div><div class="v">${fmtM(sum(pend, (x) => x.t.pend))}</div><div class="s">${pend.length} factures, sense la garantia</div></div>
   <div class="kpi"><div class="l">Vençut</div><div class="v" style="color:${venc.length ? 'var(--bad)' : 'inherit'}">${fmtM(sum(venc, (x) => x.t.pend))}</div><div class="s">${venc.length} factures fora de termini</div></div>
   <div class="kpi"><div class="l">Retencions de garantia</div><div class="v">${fmtM(sum(gar, (x) => x.t.garPend))}</div><div class="s">Pendents de retornar en ${new Set(gar.map((x) => x.f.obraId)).size} obres</div></div>
   <div class="kpi"><div class="l">Cobrat aquest mes</div><div class="v">${fmtM(perMes[mes] || 0)}</div><div class="s">${nomMesC(mes)}</div></div></div>
  <section class="panel" style="margin-bottom:16px"><h2>Pendents de cobrament</h2>${pend.length ? `<div class="tw"><table><thead><tr><th>Venciment</th><th>Factura</th><th>Obra</th><th>Client</th><th class="num">A cobrar</th><th class="num">Cobrat</th><th class="num">Pendent</th><th>Estat</th></tr></thead><tbody>${pend.map(({ f, t, e }) => `<tr data-act="feObre" data-id="${esc(f.id)}"><td>${e === 'Vençuda' ? `<b style="color:var(--bad)">${fmtD(f.venciment)}</b>` : fmtD(f.venciment)}</td><td class="t-main code">${esc(f.num)}</td><td>${obraLbl(f.obraId)}</td><td>${esc(f.client || '')}</td><td class="num">${fmtM(t.aCobrar)}</td><td class="num">${fmtM(t.cobrat)}</td><td class="num"><b>${fmtM(t.pend)}</b></td><td>${pill(e)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hi ha res pendent de cobrar.</div>'}</section>
  <div class="grid2">
   <section class="panel"><h2>Retencions de garantia pendents</h2>${gar.length ? `<div class="tw"><table><thead><tr><th>Obra</th><th>Factura</th><th class="num">Retingut</th><th class="num">Pendent</th></tr></thead><tbody>${gar.sort((a, b) => String(a.f.obraId).localeCompare(String(b.f.obraId))).map(({ f, t }) => `<tr data-act="feObre" data-id="${esc(f.id)}"><td>${obraLbl(f.obraId)}</td><td class="code">${esc(f.num)}</td><td class="num">${fmtM(t.ret)}</td><td class="num">${fmtM(t.garPend)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Cap retenció pendent.</div>'}</section>
   <section class="panel"><h2>Cobrat per mes</h2>${ms.length ? `<div class="tw"><table><tbody>${ms.map((m) => `<tr style="cursor:default"><td>${esc(nomMesC(m))}</td><td class="num">${fmtM(perMes[m])}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Encara no hi ha cobraments.</div>'}</section></div>
  ${sense.length ? `<section class="panel" style="margin-top:16px"><h2>Certificacions sense factura registrada</h2><ul class="alist">${sense.map((c) => `<li data-act="ceFactura" data-id="${esc(c.id)}"><span class="dot t-warn"></span><div class="tx">Certificació ${esc(c.num)} · ${esc(obraTxt(c.obraId))}<small>${esc(c.estat)} · ${fmtM(certPer(c))} sense IVA · clica per registrar-ne la factura</small></div></li>`).join('')}</ul></section>` : ''}`;
}

/* Tresoreria prevista (Control de gestió): factures pendents pel seu venciment */
tresoreria = function () {
  const t = today(), d = new Date(), keys = [];
  for (let i = 0; i < 6; i++) { const x = new Date(d.getFullYear(), d.getMonth() + i, 1); keys.push(x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0')); }
  const B = [{ l: 'Vençuts', cob: 0, pag: 0 }, ...keys.map((k) => ({ k, l: new Date(k + '-15T12:00:00').toLocaleDateString('ca-ES', { month: 'long', year: 'numeric' }), cob: 0, pag: 0 })), { l: 'Més endavant o sense data', cob: 0, pag: 0 }];
  S.emeses.filter(feViva).forEach((f) => { const x = feTot(f), sense = x.pend > 0 ? x.pend / (1 + x.pct / 100) : 0; if (sense <= 0.005) return; const b = !f.venciment ? B[B.length - 1] : f.venciment < t ? B[0] : B.find((y) => y.k === String(f.venciment).slice(0, 7)) || B[B.length - 1]; b.cob += sense; });
  B[B.length - 1].cob += sum(S.certificacions.filter((c) => c.estat === 'Facturada' && !feDeCert(c.id)), (c) => certPer(c));
  let s = 0; B.forEach((b) => { b.net = b.cob - b.pag; s += b.net; b.saldo = s; });
  return B;
};
