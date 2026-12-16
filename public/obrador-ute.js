/* UTE (unions temporals d'empreses). Cada UTE és una empresa més de l'Obrador, amb les dades separades i lligada
   a l'empresa principal. A Plataforma: alta de la UTE amb les sòcies (dues o més) i el traspàs de l'obra; límit de 3 UTE
   actives per empresa. A l'empresa principal, l'obra traspassada queda com a «Obra en UTE»: mostra les xifres de la UTE
   i la part que li correspon, i el Control de gestió hi suma aquesta part. Requereix sql/09_ute.sql. */
(() => {
const st = document.createElement('style');
st.textContent = `
.ute-fill td:first-child{padding-left:30px;position:relative}
.ute-fill td:first-child::before{content:"";position:absolute;left:12px;top:0;height:50%;width:10px;border-left:2px solid var(--acc,#E8A200);border-bottom:2px solid var(--acc,#E8A200)}
.ute-meter{display:flex;gap:4px;margin:4px 0;max-width:160px}.ute-meter span{flex:1;height:8px;border-radius:3px;background:var(--line)}.ute-meter span.on{background:var(--warn)}
.ute-socis{width:100%}.ute-socis td{padding:4px 6px 4px 0;border:0}.ute-socis input[type=text],.ute-socis input:not([type]){width:100%}
.ute-socis .pct{width:90px}.ute-tot{font-size:12.5px;color:var(--muted)}.ute-tot.mal{color:var(--bad);font-weight:600}
.ute-barra{display:grid;grid-template-columns:minmax(0,240px) minmax(0,1fr) 64px;gap:10px;align-items:center;font-size:13.5px;margin:6px 0}
.ute-barra .t{height:16px;background:var(--line);border-radius:4px;overflow:hidden}.ute-barra .t span{display:block;height:100%;background:var(--warn)}.ute-barra .t span.u{background:var(--info)}
@media(max-width:600px){.ute-barra{grid-template-columns:minmax(0,1fr) 64px}.ute-barra .t{grid-column:1/-1;order:3}}
`;
document.head.append(st);

const OBU = () => window.Obrador;
const LIMIT = 3;
const pctTxt = (v) => (v == null ? '—' : (+v).toLocaleString('ca-ES', { maximumFractionDigits: 2 }) + ' %');
const nomEmp = () => { const o = OBU(); const a = o && o.empreses.find((x) => x.id === o.empresa); return a ? a.nom : 'Empresa'; };

/* ---------- Dades de les UTE de l'empresa (per a «Obra en UTE» i Control de gestió) ---------- */
let UTED = null;
function uteCarrega() {
  if (UTED !== null || !OBU() || !OBU().empresa) return;
  UTED = 'carregant';
  OBU().rpc('obrador_ute_dades', { p_empresa: OBU().empresa }).then((r) => { UTED = Array.isArray(r) ? r : []; schedule(); }).catch(() => { UTED = []; schedule(); });
}
window.addEventListener('hashchange', () => { if (UTED !== 'carregant') UTED = null; });
const uteDe = (o) => (Array.isArray(UTED) ? UTED.find((u) => u.id === (o.ute && o.ute.empresa)) : null);

// Fa servir els càlculs de sempre (ctlObra) amb les dades de la UTE en lloc de les de l'empresa.
function ambUte(u, f) {
  const per = {}; (u.docs || []).forEach((x) => { (per[x.c] = per[x.c] || []).push({ ...x.d, id: x.id }); });
  const bak = {};
  for (const k of Object.keys(S)) { if (k === 'config') continue; bak[k] = S[k]; S[k] = per[k] || []; }
  try { return f(); } catch (e) { return null; } finally { Object.assign(S, bak); }
}
function uteKpi(o) {
  const u = uteDe(o); if (!u) return null;
  const pct = +(u.pct != null ? u.pct : o.ute.pct) || 0;
  const k = ambUte(u, () => ctlObra(o.id)); if (!k) return null;
  const res = k.ps && k.ps.length ? k.venda - k.eac : null;
  return { u, pct, k, contracte: k.contracte, cert: k.certOrigen, produit: k.produit, part: k.certOrigen * pct / 100, partProd: k.produit * pct / 100, res, partRes: res == null ? null : res * pct / 100 };
}

/* ---------- Fitxa «Obra en UTE» a l'empresa principal ---------- */
function uteObraHtml(o) {
  uteCarrega();
  const pct = o.ute.pct, x = uteKpi(o), o2 = OBU();
  const pot = o2 && o2.empreses.some((e) => e.id === o.ute.empresa);
  const boto = pot ? `<button class="btn pri" data-act="uteObre" data-id="${esc(o.ute.empresa)}">Obre la UTE</button>` : '';
  const kp = (l, v, s, ac) => `<div class="kpi"><div class="l">${l}</div><div class="v"${ac ? ' style="color:var(--warn)"' : ''}>${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  let cos;
  if (UTED === 'carregant' || UTED === null) cos = '<div class="loading">Carregant les xifres de la UTE…</div>';
  else if (!x) cos = `<div class="empty"><b>No es poden mostrar les xifres de la UTE</b>Només les veuen el gerent i els caps.</div>`;
  else cos = `<div class="kpis">
    ${kp('Contracte de la UTE', fmtM(x.contracte))}
    ${kp('Certificat a origen (UTE)', fmtM(x.cert), `Produït ${fmtM(x.produit)}`)}
    ${kp(`Part de ${esc(nomEmp())} (${pctTxt(pct)})`, fmtM(x.part), `del certificat · produït ${fmtM(x.partProd)}`, 1)}
    ${kp(`Resultat previst per a ${esc(nomEmp())}`, x.partRes == null ? '—' : fmtM(x.partRes), x.partRes == null ? 'La UTE encara no té partides' : `marge brut previst de la UTE ${fmtM(x.res)} × ${pctTxt(pct)}`, 1)}
  </div>`;
  return `<div class="head"><div><h1>${esc(o.nom)}</h1><div class="muted" style="margin-top:4px">${esc(o.client || '')}${o.ubicacio ? ' · ' + esc(o.ubicacio) : ''}</div></div>
    <span class="pill t-warn">Obra en UTE · ${pctTxt(pct)}</span><span class="sp"></span>${boto}</div>
  ${cos}
  <section class="panel"><h2>Com funciona</h2><div class="pb small" style="font-size:13.5px;line-height:1.55">
    Aquesta obra és de la <b>${esc(o.ute.nom || 'UTE')}</b>. Les partides, les certificacions, les compres, els parts, les factures i els documents són a l'empresa de la UTE,
    i les factures noves surten amb el seu nom i NIF. Aquí només en veus les xifres, que s'actualitzen soles, i la part que correspon a ${esc(nomEmp())}.
    ${pot ? '' : '<br>No tens accés a la UTE: demana-ho al gerent.'}
  </div></section>`;
}
const _obraUte = obraHtml;
obraHtml = function (id) { const o = obra(id); return o && o.ute ? uteObraHtml(o) : _obraUte(id); };

/* ---------- Control de gestió: les obres pròpies i la part de les UTE ---------- */
const _gestioUte = gestioHtml;
gestioHtml = function () {
  const ute = S.obres.filter((o) => o.ute);
  if (!ute.length) return _gestioUte();
  uteCarrega();
  const bak = S.obres; let h;
  S.obres = bak.filter((o) => !o.ute);
  try { h = _gestioUte(); } finally { S.obres = bak; }
  const act = S.obres.filter((o) => !o.ute && ['En execució', 'Preparació', 'Aturada', 'Recepció provisional'].includes(o.estat));
  const propi = sum(act, (o) => ctlObra(o.id).produit);
  const xs = ute.map((o) => ({ o, x: uteKpi(o) }));
  let panel;
  if (UTED === 'carregant' || UTED === null) panel = '<div class="loading">Carregant les UTE…</div>';
  else if (xs.every((r) => !r.x)) panel = '<div class="empty">Les xifres de les UTE només les veuen el gerent i els caps.</div>';
  else {
    const ok = xs.filter((r) => r.x), partU = sum(ok, (r) => r.x.partProd), tot = propi + partU, pc = (v) => (tot ? fmtN(v / tot * 100) + ' %' : '—');
    panel = `<div class="pb"><div class="ute-barra"><span>${esc(nomEmp())}</span><div class="t"><span style="width:${tot ? propi / tot * 100 : 0}%"></span></div><b style="text-align:right">${pc(propi)}</b></div>
      <div class="ute-barra"><span>Part de les UTE</span><div class="t"><span class="u" style="width:${tot ? partU / tot * 100 : 0}%"></span></div><b style="text-align:right">${pc(partU)}</b></div>
      <div class="small">Produït a origen de les obres actives: ${fmtM(propi)} propis i ${fmtM(partU)} de la part de les UTE.</div></div>
    <div class="tw"><table><thead><tr><th>Obra en UTE</th><th class="num">Participació</th><th class="num">Contracte UTE</th><th class="num">Certificat UTE<br>Part pròpia</th><th class="num">Produït UTE<br>Part pròpia</th><th class="num">Resultat previst<br>Part pròpia</th></tr></thead><tbody>
    ${xs.map(({ o, x }) => `<tr data-act="goObraCtl" data-id="${esc(o.id)}"><td class="t-main"><div class="code">${esc(o.codi || '')}</div>${esc(o.nom)}</td><td class="num">${pctTxt(o.ute.pct)}</td>${x ? `<td class="num">${fmtM(x.contracte)}</td>
      <td class="num">${fmtM(x.cert)}<span class="l2">${fmtM(x.part)}</span></td><td class="num">${fmtM(x.produit)}<span class="l2">${fmtM(x.partProd)}</span></td>
      <td class="num">${x.res == null ? '—' : fmtM(x.res)}<span class="l2">${x.partRes == null ? '—' : fmtM(x.partRes)}</span></td>` : '<td class="num" colspan="4">—</td>'}</tr>`).join('')}
    </tbody></table></div>`;
  }
  const sec = `<section class="panel" style="margin-bottom:16px"><h2>Al Control de gestió de ${esc(nomEmp())}</h2>${panel}</section>`;
  const i = h.indexOf('<div class="grid2">');
  return i < 0 ? h + sec : h.slice(0, i) + sec + h.slice(i);
};

/* ---------- Plataforma: empreses amb les seves UTE, i alta o canvis d'una UTE ---------- */
const nouF = () => ({ edit: null, nom: '', nif: '', mare: '', fi: '', obra: '', socis: [{ nom: '', nif: '', pct: '', principal: true }, { nom: '', nif: '', pct: '', principal: false }] });
let UF = nouF();
const platL = () => (Array.isArray(ADM.plat) ? ADM.plat : []);
const actives = (id) => platL().filter((e) => e.mare_id === id && e.tipus === 'ute' && e.estat === 'activa').length;
const sumaPct = () => Math.round(UF.socis.reduce((a, s) => a + (parseFloat(String(s.pct).replace(',', '.')) || 0), 0) * 100) / 100;
const omplePrincipal = () => {
  const m = platL().find((e) => e.id === UF.mare), p = UF.socis.find((s) => s.principal);
  if (m && p && !p.nom) { p.nom = m.nom; p.nif = m.nif || ''; }
};

function formUte() {
  const l = platL(), mares = l.filter((e) => e.tipus !== 'ute');
  if (!UF.mare && mares.length === 1) { UF.mare = mares[0].id; omplePrincipal(); }
  const o = OBU(), dinsMare = UF.mare && o && UF.mare === o.empresa;
  const obres = dinsMare ? S.obres.filter((x) => !x.ute).sort((a, b) => String(a.codi).localeCompare(String(b.codi))) : [];
  const tot = sumaPct(), n = UF.mare ? actives(UF.mare) : 0;
  const v = (k) => esc(UF[k] || '');
  const ute = UF.edit && l.find((e) => e.id === UF.edit);
  return `<section class="panel" style="margin-bottom:16px" id="uteForm"><h2>${UF.edit ? `UTE: ${esc(ute ? ute.nom : '')}` : 'UTE nova'}<span class="sp"></span>${UF.edit ? '<button class="btn sm" data-act="uteCancela">Tanca</button>' : ''}</h2><div class="pb">
    <div class="fgrid">
      <div class="fld w"><label for="ute-n">Nom de la UTE *</label><input id="ute-n" data-utef="nom" value="${v('nom')}"></div>
      <div class="fld"><label for="ute-f">NIF de la UTE</label><input id="ute-f" data-utef="nif" value="${v('nif')}"></div>
      <div class="fld"><label for="ute-m">Empresa principal *</label><select id="ute-m" data-utef="mare" ${UF.edit ? 'disabled' : ''}><option value="">—</option>${mares.map((e) => `<option value="${esc(e.id)}" ${e.id === UF.mare ? 'selected' : ''}>${esc(e.nom)}</option>`).join('')}</select>
        ${UF.mare && !UF.edit ? `<div class="small">${n} de ${LIMIT} UTE actives</div>` : ''}</div>
      <div class="fld"><label for="ute-d">Fi prevista</label><input id="ute-d" type="date" data-utef="fi" value="${v('fi')}"></div>
    </div>
    <div class="fld" style="margin-top:12px"><label>Empreses sòcies i participació *</label>
      <table class="ute-socis"><thead><tr><th>Empresa</th><th>NIF</th><th>%</th><th>Principal</th><th></th></tr></thead><tbody>
      ${UF.socis.map((s, i) => `<tr><td><input aria-label="Empresa sòcia ${i + 1}" data-utesoc="${i}" data-k="nom" value="${esc(s.nom)}"></td><td><input aria-label="NIF de la sòcia ${i + 1}" data-utesoc="${i}" data-k="nif" value="${esc(s.nif)}"></td>
        <td><input class="pct" inputmode="decimal" aria-label="Participació de la sòcia ${i + 1}" data-utesoc="${i}" data-k="pct" value="${esc(s.pct)}"></td>
        <td style="text-align:center"><input type="radio" name="ute-prin" aria-label="Empresa principal" data-uteprin="${i}" ${s.principal ? 'checked' : ''}></td>
        <td>${UF.socis.length > 2 ? `<button class="btn sm" data-act="uteTreu" data-i="${i}" aria-label="Treu la sòcia">Treu</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <div style="display:flex;gap:10px;align-items:center;margin-top:6px"><button class="btn sm" data-act="uteAfegeix">+ Afegeix una empresa sòcia</button><span class="ute-tot ${tot === 100 ? '' : 'mal'}" id="uteTot">Total ${pctTxt(tot).replace(' %', '')} %${tot === 100 ? '' : ' (ha de ser 100 %)'}</span></div>
      <div class="small" style="margin-top:4px">La principal és l'empresa que porta la UTE a l'Obrador. Les sòcies no cal que facin servir l'Obrador.</div>
    </div>
    <div class="fld" style="margin-top:12px"><label for="ute-o">${UF.edit ? 'Passa una altra obra a la UTE' : 'Obra que passa a la UTE'}</label>
      ${dinsMare ? `<select id="ute-o" data-utef="obra"><option value="">${UF.edit ? '—' : 'Cap, de moment'}</option>${obres.map((x) => `<option value="${esc(x.id)}" ${x.id === UF.obra ? 'selected' : ''}>${esc(x.codi || '')} · ${esc(x.nom || '')}</option>`).join('')}</select>
        <div class="small">Hi passen la fitxa, les partides, les certificacions, les compres, els parts, les factures i els documents. A l'empresa principal hi queda com a «Obra en UTE».</div>`
        : `<div class="small">${UF.mare ? "Per triar l'obra, entra a l'empresa principal." : "Tria primer l'empresa principal."}</div>`}
    </div>
    <div class="adm-acc" style="margin-top:12px"><button class="btn pri" data-act="uteDesa">${UF.edit ? 'Desa els canvis' : 'Crea la UTE'}</button>
      ${UF.edit && dinsMare ? '<button class="btn" data-act="uteTraspassa">Passa l\'obra a la UTE</button>' : ''}</div>
  </div></section>`;
}

const _platUte = plataformaHtml;
plataformaHtml = function () {
  const h = _platUte();
  if (!Array.isArray(ADM.plat)) return h;
  const l = platL(), est = (v) => ['activa', 'suspesa', 'baixa'].map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${{ activa: 'Activa', suspesa: 'Suspesa', baixa: 'Donada de baixa' }[k]}</option>`).join('');
  const fila = (e, ute) => `<tr style="cursor:default" class="${ute ? 'ute-fill' : ''}"><td>${esc(e.nom)}<div class="small">${esc(e.nif || '')}${ute ? ` · ${(e.socis || []).map((s) => `${esc(s.nom)} ${pctTxt(s.pct)}`).join(' · ')}` : ''}</div></td>
    <td>${ute ? '<span class="pill t-warn">UTE</span>' : '<span class="pill t-info">Client</span>'}</td><td>${fmtD(e.creat)}</td>
    <td>${ute ? '<span class="muted">inclosa</span>' : `<select data-platpla="${esc(e.id)}" aria-label="Pla">${['prova', 'bàsic', 'professional', e.pla].filter((v, i, a) => a.indexOf(v) === i).map((k) => `<option ${k === e.pla ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`}</td>
    <td><select data-platest="${esc(e.id)}" aria-label="Estat">${est(e.estat)}</select>${e.baixa_sol ? `<div class="small" style="color:var(--bad)">Baixa demanada el ${fmtD(e.baixa_sol)}</div>` : ''}</td>
    <td class="num">${e.membres}</td><td class="num">${e.docs}</td><td>${ute ? '' : `${actives(e.id)} de ${LIMIT}<div class="ute-meter">${Array.from({ length: LIMIT }, (_, i) => `<span class="${i < actives(e.id) ? 'on' : ''}"></span>`).join('')}</div>`}</td>
    <td>${ute ? `<button class="btn sm" data-act="uteEdita" data-id="${esc(e.id)}">Sòcies i obres</button>` : ''}${e.estat === 'baixa' || e.baixa_sol ? ` <button class="btn sm danger" data-act="admPurga" data-id="${esc(e.id)}">Esborra definitivament</button>` : ''}</td></tr>`;
  const files = l.filter((e) => e.tipus !== 'ute').map((e) => fila(e, false) + l.filter((u) => u.mare_id === e.id).map((u) => fila(u, true)).join('')).join('');
  const taula = `<div class="tw"><table><thead><tr><th>Empresa</th><th>Tipus</th><th>Alta</th><th>Pla</th><th>Estat</th><th class="num">Usuaris</th><th class="num">Registres</th><th>UTE actives</th><th></th></tr></thead><tbody>${files}</tbody></table></div>
    <div class="small" style="margin-top:6px">Cada empresa pot tenir fins a ${LIMIT} UTE actives a la vegada. Una UTE suspesa o donada de baixa deixa lloc a una altra.</div>`;
  const i = h.indexOf('<div class="tw">');
  return (i < 0 ? h : h.slice(0, i)) + formUte() + taula;
};

/* ---------- Accions ---------- */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.utef) { UF[t.dataset.utef] = t.value; if (t.dataset.utef === 'mare') { omplePrincipal(); UF.obra = ''; paint(); } }
  else if (t.dataset.utesoc != null) {
    UF.socis[+t.dataset.utesoc][t.dataset.k] = t.value;
    if (t.dataset.k === 'pct') { const n = $('#uteTot'), tot = sumaPct(); if (n) { n.textContent = `Total ${pctTxt(tot).replace(' %', '')} %${tot === 100 ? '' : ' (ha de ser 100 %)'}`; n.classList.toggle('mal', tot !== 100); } }
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.uteprin != null) UF.socis.forEach((s, i) => { s.principal = i === +t.dataset.uteprin; });
  else if (t.dataset.utef) { UF[t.dataset.utef] = t.value; if (t.dataset.utef === 'mare') { omplePrincipal(); UF.obra = ''; paint(); } }
});
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a || !a.dataset.act.startsWith('ute')) return;
  const o = OBU(); if (!o) return; const t = a.dataset.act;
  const fes = async (f) => { a.disabled = true; try { await f(); } catch (x) { toast(errTxt(x)); } finally { if (a.isConnected) a.disabled = false; } };
  if (t === 'uteObre') o.canvia(a.dataset.id);
  else if (t === 'uteAfegeix') { UF.socis.push({ nom: '', nif: '', pct: '', principal: false }); paint(); }
  else if (t === 'uteTreu') { const i = +a.dataset.i, era = UF.socis[i].principal; UF.socis.splice(i, 1); if (era) UF.socis[0].principal = true; paint(); }
  else if (t === 'uteCancela') { UF = nouF(); paint(); }
  else if (t === 'uteEdita') {
    const u = platL().find((x) => x.id === a.dataset.id); if (!u) return;
    UF = { edit: u.id, nom: u.nom, nif: u.nif || '', mare: u.mare_id, fi: u.fi_prevista || '', obra: '', socis: (u.socis || []).map((s) => ({ nom: s.nom, nif: s.nif || '', pct: String(s.pct), principal: !!s.principal })) };
    paint(); setTimeout(() => { const f = $('#uteForm'); if (f) f.scrollIntoView({ block: 'start' }); }, 50);
  }
  else if (t === 'uteDesa') await fes(async () => {
    if (!UF.nom.trim()) { toast('Falta el nom de la UTE.'); return; }
    if (!UF.mare) { toast("Tria l'empresa principal."); return; }
    if (sumaPct() !== 100) { toast('Els percentatges han de sumar 100 %.'); return; }
    const socis = UF.socis.map((s) => ({ nom: s.nom.trim(), nif: s.nif.trim(), pct: parseFloat(String(s.pct).replace(',', '.')) || 0, principal: !!s.principal }));
    if (UF.edit) {
      await o.rpc('obrador_ute_canvia', { p_ute: UF.edit, p_nom: UF.nom, p_nif: UF.nif, p_socis: socis, p_fi: UF.fi || null });
      toast('UTE desada.');
    } else {
      if (UF.obra && !arma(a, "Confirma: l'obra passa a la UTE")) return;
      const r = await o.rpc('obrador_crea_ute', { p_mare: UF.mare, p_nom: UF.nom, p_nif: UF.nif, p_socis: socis, p_fi: UF.fi || null, p_obra: UF.obra || null });
      toast(UF.obra ? `UTE creada i obra traspassada (${(r && r.docs) || 0} registres). Tria-la al menú, sota el teu nom.` : 'UTE creada. Tria-la al menú, sota el teu nom.');
      if (UF.obra) setTimeout(() => location.reload(), 2500);
    }
    UF = nouF(); ADM.plat = null; UTED = null; paint();
  });
  else if (t === 'uteTraspassa') await fes(async () => {
    if (!UF.obra) { toast("Tria l'obra."); return; }
    if (!arma(a, "Confirma: l'obra passa a la UTE")) return;
    const r = await o.rpc('obrador_ute_traspassa', { p_ute: UF.edit, p_obra: UF.obra });
    toast(`Obra traspassada (${r || 0} registres).`); setTimeout(() => location.reload(), 2500);
  });
});
})();
