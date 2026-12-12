/* Mà d'obra per partida: les hores fitxades a RèCOP es converteixen en cost real de cada partida.
   A RèCOP l'encarregat assigna cada dia els treballadors a un centre de cost de l'obra (assignacions_cc); la recollida
   diària ho copia a cada part (recopCentres) i a l'obra (recopCentres). Aquí cada centre de cost s'enllaça amb una partida,
   un capítol o un industrial, i els parts sense imputació manual s'hi imputen sols.
   Si un treballador té dos centres el mateix dia, les hores es reparteixen a parts iguals.
   Dins d'un capítol o d'un industrial es reparteix segons les hores previstes del BC3 (amidament × h/ut); si no n'hi ha, segons el cost previst.
   Una imputació feta a mà al part sempre mana. */
const MO_TP = [['p', 'Partida'], ['cap', 'Capítol'], ['ind', 'Industrial']];
const SENSE_CC = '_';
const horesPrev = (p) => (+p.horesUnit || 0) * (+p.amidament || 0);
const ccNom = (c) => (c && c.nom) || 'Centre de cost sense nom a RèCOP';
/* Centres de cost d'una obra: els de RèCOP i els que surten als parts */
function centresObra(oid) {
  const o = obra(oid) || {}, m = new Map();
  (o.recopCentres || []).forEach((c) => m.set(c.id, c));
  S.parts.filter((p) => p.obraId === oid).forEach((p) => (p.recopCentres || []).forEach((c) => { if (!m.has(c.id) || !m.get(c.id).nom) m.set(c.id, c); }));
  return [...m.values()];
}
/* Connexió de centres de cost amb RèCOP: en espera fins que config.js tingui recopCentres:true (i s'hagi executat sql/06_centres_cost.sql).
   Mentrestant no es mostra la pestanya ni la columna, i els parts només s'imputen a mà. */
const MO_ON = !!(window.OBRADOR_CONFIG || {}).recopCentres;
/* Línies automàtiques d'un part: [{tp, v, import, hores, auto, centre}] */
function moAuto(p) {
  if (!MO_ON || (p.imputacions || []).length || !p.obraId || natPart(p) === 'Indirecte') return [];
  const map = (obra(p.obraId) || {}).centresImp || {}, cs = (p.recopCentres || []).length ? p.recopCentres.map((c) => c.id) : [SENSE_CC];
  const cost = costPart(p), h = +p.hores || 0, n = cs.length;
  return cs.map((c, i) => ({ c, d: map[c] })).filter((x) => x.d && x.d.v).map((x) => ({ tp: x.d.tp || 'p', v: x.d.v, import: r2(cost / n), hores: h / n, auto: true, centre: x.c }));
}
/* Imputacions que valen per a un registre (manuals o, als parts, automàtiques). Les dels parts porten les hores. */
function impEfectives(mk, f) {
  const man = f.imputacions || [];
  if (mk !== 'parts') return man;
  if (!man.length) return moAuto(f);
  const c = costPart(f), h = +f.hores || 0;
  return man.map((r) => ({ ...r, hores: r.hores != null ? +r.hores : c ? h * (+r.import || 0) / c : 0 }));
}
/* Repartiment de mà d'obra entre partides: hores previstes, si no cost previst (impReparteix) */
function moReparteix(ps, imp, h) {
  if (!ps.length) return [];
  const w = ps.map((p) => horesPrev(p)), t = sum(w, (x) => x);
  if (!t) { const base = impReparteix(ps, imp); return base.map((x, i) => ({ ...x, h: imp ? h * x.v / imp : h / ps.length })); }
  let resta = r2(imp);
  return ps.map((p, i) => { const v = i === ps.length - 1 ? resta : r2(imp * w[i] / t); resta = r2(resta - v); return { id: p.id, v, h: h * w[i] / t }; });
}
/* Afegeix al mapa de cost per partida els parts imputats automàticament, i les hores a tots els parts */
const _impMapaMO = impMapa;
let MOCAU = { k: null, m: null };
impMapa = function () {
  const base = _impMapaMO();
  if (MOCAU.k && MOCAU.k[0] === base && MOCAU.k[1] === S.obres && MOCAU.k[2] === S.parts) return MOCAU.m;
  const m = new Map([...base].map(([id, a]) => [id, a.map((x) => (x.mk === 'parts' ? { ...x, h: costPart(x.f) ? (+x.f.hores || 0) * x.v / costPart(x.f) : 0 } : x))]));
  S.parts.forEach((p) => moAuto(p).forEach((r) => {
    const ps = impDesti(p.obraId, r);
    moReparteix(ps, r.import, r.hores).forEach(({ id, v, h }) => { const a = m.get(id) || []; a.push({ mk: 'parts', f: p, v, h, auto: true }); m.set(id, a); });
  }));
  MOCAU = { k: [base, S.obres, S.parts], m }; return m;
};
/* Hores fitxades imputades a una partida */
const horesA = (id) => sum((impMapa().get(id) || []).filter((x) => x.mk === 'parts'), (x) => x.h);

/* ---------- Pestanya «Mà d'obra» de l'obra ---------- */
const MOV = { edit: null };
function moResum(oid) {
  const ps = S.parts.filter((p) => p.obraId === oid && natPart(p) !== 'Indirecte'), its = impPartides(oid).map((x) => x.p), ids = new Set(its.map((p) => p.id));
  const imp = new Map(); // hores i cost imputats per part
  for (const [id, a] of impMapa()) if (ids.has(id)) a.filter((x) => x.mk === 'parts').forEach((x) => { const o = imp.get(x.f.id) || { h: 0, v: 0 }; o.h += x.h; o.v += x.v; imp.set(x.f.id, o); });
  const hT = sum(ps, (p) => +p.hores), cT = sum(ps, costPart), hI = sum([...imp.values()], (x) => x.h), cI = sum([...imp.values()], (x) => x.v);
  // per centre de cost: hores, i si tenen destí
  const cc = new Map(), afegeix = (k, h, c, manual) => { const o = cc.get(k) || { h: 0, c: 0, man: 0 }; o.h += h; o.c += c; if (manual) o.man += h; cc.set(k, o); };
  ps.forEach((p) => { const cs = (p.recopCentres || []).length ? p.recopCentres.map((c) => c.id) : [SENSE_CC], n = cs.length; cs.forEach((c) => afegeix(c, (+p.hores || 0) / n, costPart(p) / n, (p.imputacions || []).length)); });
  return { ps, its, hT, cT, hI, cI, cc };
}
function moDestSel(oid, k, d) {
  const dis = CANWRITE ? '' : 'disabled', tp = (d && d.tp) || 'p', v = (d && d.v) || '';
  const its = impPartides(oid);
  let opts;
  if (tp === 'p') opts = `<option value="">— Sense destí —</option>${[...capsObra(oid), ''].map((c) => { const l = its.filter((x) => (x.p.capitol || '') === c && x.mk === 'partides'); return l.length ? `<optgroup label="${esc(c || SENSE_CAP)}">${l.map((x) => `<option value="${esc(x.p.id)}" ${x.p.id === v ? 'selected' : ''}>${esc(impEtq(x))}</option>`).join('')}</optgroup>` : ''; }).join('')}${its.some((x) => x.mk === 'modificats') ? `<optgroup label="Contradictòries">${its.filter((x) => x.mk === 'modificats').map((x) => `<option value="${esc(x.p.id)}" ${x.p.id === v ? 'selected' : ''}>${esc(impEtq(x))}</option>`).join('')}</optgroup>` : ''}`;
  else if (tp === 'cap') opts = `<option value="">— Sense destí —</option>${capsObra(oid).map((c) => `<option ${c === v ? 'selected' : ''}>${esc(c)}</option>`).join('')}`;
  else opts = `<option value="">— Sense destí —</option>${indDe(oid).map((c) => `<option ${normI(c) === normI(v) ? 'selected' : ''}>${esc(c)}</option>`).join('')}`;
  return `<div style="display:flex;flex-wrap:wrap;gap:6px"><select class="ed txt" data-mo="tp" style="flex:0 0 110px" data-cc="${esc(k)}" aria-label="Tipus de destí" ${dis}>${MO_TP.map(([a, l]) => `<option value="${a}" ${a === tp ? 'selected' : ''}>${l}</option>`).join('')}</select><select class="ed txt" data-mo="v" data-cc="${esc(k)}" aria-label="Destí" style="flex:1 1 170px;min-width:0;max-width:100%" ${dis}>${opts}</select></div>`;
}
function moHtml(oid) {
  const o = obra(oid); if (!o) return '';
  const R = moResum(oid), map = MOV.edit && MOV.edit.oid === oid ? MOV.edit.m : (o.centresImp || {}), canvi = MOV.edit && MOV.edit.oid === oid;
  const cents = centresObra(oid), nCen = new Map(cents.map((c) => [c.id, c]));
  const files = [...cents.map((c) => c.id), ...[...R.cc.keys()].filter((k) => k !== SENSE_CC && !nCen.has(k)), ...(R.cc.has(SENSE_CC) || !cents.length ? [SENSE_CC] : [])];
  const pend = R.hT - R.hI;
  const kpi = `<div class="kpis"><div class="kpi"><div class="l">Hores fitxades</div><div class="v">${fmtN(R.hT, 1)} h</div><div class="s">${R.ps.length} parts de cost directe · ${fmtM(R.cT)}</div></div>
  <div class="kpi"><div class="l">Imputades a partides</div><div class="v">${fmtN(R.hI, 1)} h</div><div class="s">${R.hT ? fmtN(R.hI / R.hT * 100, 0) + '%' : '—'} · ${fmtM(R.cI)}</div></div>
  <div class="kpi"><div class="l">Sense partida</div><div class="v" style="color:${pend > 0.05 ? 'var(--warn)' : 'inherit'}">${fmtN(Math.max(0, pend), 1)} h</div><div class="s">${pend > 0.05 ? 'Enllaça els centres de cost de sota' : 'Tot imputat'}</div></div>
  <div class="kpi"><div class="l">Previstes al pressupost</div><div class="v">${fmtN(sum(R.its, horesPrev), 0)} h</div><div class="s">${R.its.some((p) => p.horesUnit) ? 'De la descomposició del BC3' : 'Importa el pressupost en BC3 per tenir-les'}</div></div></div>`;
  const cen = `<section class="panel"><h2>Centres de cost de RèCOP → partides</h2><div class="pb"><div class="small" style="margin-bottom:8px">Cada dia l'encarregat assigna els treballadors a un centre de cost a RèCOP. Digues a quina partida, capítol o industrial va cada centre i les hores hi aniran soles, també les dels dies que vindran. Un part amb imputació feta a mà no es toca.</div>
  ${files.length ? `<div class="tw"><table><thead><tr><th>Centre de cost</th><th class="num">Hores</th><th class="num">Cost</th><th style="width:55%">Va a</th></tr></thead><tbody>${files.map((k) => { const x = R.cc.get(k) || { h: 0, c: 0, man: 0 }, d = map[k];
    return `<tr style="cursor:default"><td>${k === SENSE_CC ? '<i>Parts sense centre de cost</i>' : esc(ccNom(nCen.get(k)))}${x.man ? `<div class="small">${fmtN(x.man, 1)} h imputades a mà</div>` : ''}${!(d && d.v) && x.h - x.man > 0.05 ? '<div class="small" style="color:var(--warn)">Sense destí</div>' : ''}</td><td class="num">${fmtN(x.h, 1)}</td><td class="num">${fmtM(x.c)}</td><td>${moDestSel(oid, k, d)}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="muted">Aquesta obra encara no té parts ni centres de cost de RèCOP.</div>'}
  ${CANWRITE && files.length ? `<div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button class="btn pri sm" data-act="moDesa" data-id="${esc(oid)}" ${canvi ? '' : 'disabled'}>Desa els enllaços</button>${files.some((k) => k !== SENSE_CC && !(map[k] && map[k].v)) ? `<button class="btn sm" data-act="moProposa" data-id="${esc(oid)}">Proposa enllaços pel nom</button>` : ''}${canvi ? '<button class="btn sm" data-act="moDesfes">Desfés</button><span class="small" style="color:var(--warn)">Canvis sense desar</span>' : ''}</div>` : ''}</div></section>`;
  const ps = R.its.filter((p) => horesPrev(p) || horesA(p.id));
  const fil = ps.map((p) => {
    const hp = horesPrev(p), t = ptc(p), pct = Math.min(100, t.pct || 0), hg = hp * pct / 100, hr = horesA(p.id), cr = sum((impMapa().get(p.id) || []).filter((x) => x.mk === 'parts'), (x) => x.v);
    const dv = hp && pct ? hr - hg : null, ex = +p.executat || 0;
    return `<tr data-act="edit" data-mk="${S.partides.includes(p) ? 'partides' : 'modificats'}" data-id="${esc(p.id)}"><td class="code">${esc(p.codi || '')}</td><td class="t-main">${esc(String(p.descripcio || '').slice(0, 80))}</td><td class="num">${hp ? fmtN(hp, 1) : '—'}</td><td class="num">${fmtN(pct, 0)}%</td><td class="num">${hp ? fmtN(hg, 1) : '—'}</td><td class="num">${fmtN(hr, 1)}</td>
    <td class="num" style="color:${dv == null ? 'inherit' : dv > hg * 0.1 ? 'var(--bad)' : dv < 0 ? 'var(--ok)' : 'inherit'}">${dv == null ? '—' : (dv > 0 ? '+' : '') + fmtN(dv, 1)}</td><td class="num">${fmtM(cr)}</td><td class="num">${p.horesUnit ? fmtN(1 / p.horesUnit, 2) : '—'}</td><td class="num">${hr && ex ? fmtN(ex / hr, 2) : '—'}</td></tr>`;
  }).join('');
  const tau = `<section class="panel"><h2>Hores per partida</h2><div class="pb"><div class="small" style="margin-bottom:8px">Guanyades = previstes × % executat. Si les reals passen de les guanyades, la partida va pitjor del previst. Rendiment en unitats per hora (per exemple m²/h).</div>
  ${ps.length ? `<div class="tw"><table><thead><tr><th>Codi</th><th>Partida</th><th class="num">H previstes</th><th class="num">% exec.</th><th class="num">H guanyades</th><th class="num">H reals</th><th class="num">Desviació</th><th class="num">Cost MO real</th><th class="num">Rend. previst</th><th class="num">Rend. real</th></tr></thead><tbody>${fil}</tbody></table></div>` : '<div class="muted">Cap partida té hores previstes ni imputades encara.</div>'}</div></section>`;
  return kpi + cen + tau;
}
const _listMO = listHtml;
listHtml = function (mk, fo) { return mk === 'mobra' ? moHtml(fo) : _listMO(mk, fo); };
const _obraMO = obraHtml;
obraHtml = function (id) { return !MO_ON ? _obraMO(id) : _obraMO(id).replace(/(<button role="tab"[^>]*data-v="parts">Parts<\/button>)/, `$1<button role="tab" aria-selected="${V.obraTab === 'mobra'}" class="${V.obraTab === 'mobra' ? 'on' : ''}" data-act="otab" data-v="mobra">Mà d'obra</button>`); };

document.addEventListener('change', (e) => {
  const t = e.target; if (!t.dataset || !t.dataset.mo) return;
  const oid = (location.hash.match(/^#obra-(.+)$/) || [])[1]; if (!oid) return;
  const id = decodeURIComponent(oid);
  if (!MOV.edit || MOV.edit.oid !== id) MOV.edit = { oid: id, m: JSON.parse(JSON.stringify((obra(id) || {}).centresImp || {})) };
  const k = t.dataset.cc, d = MOV.edit.m[k] || { tp: 'p', v: '' };
  if (t.dataset.mo === 'tp') { d.tp = t.value; d.v = ''; } else d.v = t.value;
  MOV.edit.m[k] = d; paint();
});
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'moDesfes') { MOV.edit = null; paint(); }
  else if (a.dataset.act === 'moProposa') moProposa(a.dataset.id);
  else if (a.dataset.act === 'moDesa' && MOV.edit) {
    const id = a.dataset.id, { id: _, ...o } = obra(id), m = {};
    Object.entries(MOV.edit.m).forEach(([k, d]) => { if (d.v) m[k] = { tp: d.tp, v: d.v }; });
    a.disabled = true;
    try { await save('obres', id, { ...o, centresImp: m }); } catch (x) { a.disabled = false; return; }
    MOV.edit = null; logA(`Enllaços de centres de cost a partides desats a ${obraTxt(id)}`); toast('Desat. Les hores ja compten com a cost de cada partida.'); paint();
  }
});
/* Proposta: el nom del centre de cost dins del nom d'un capítol o de la descripció d'una partida */
const moNorm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
function moProposa(oid) {
  const m = MOV.edit && MOV.edit.oid === oid ? MOV.edit.m : JSON.parse(JSON.stringify((obra(oid) || {}).centresImp || {}));
  const its = impPartides(oid).map((x) => x.p), caps = capsObra(oid); let n = 0;
  centresObra(oid).forEach((c) => {
    if (m[c.id] && m[c.id].v) return;
    const arr = moNorm(c.nom).split(/\s+/).filter((w) => w.length >= 4).map((w) => w.slice(0, Math.max(4, w.length - 2)));
    if (!arr.length) return;
    const te = (t) => arr.some((a) => moNorm(t).split(/\s+/).some((w) => w.startsWith(a)));
    const ps = its.filter((p) => te(p.descripcio)), cs = caps.filter(te);
    let d = null;
    if (ps.length === 1) d = { tp: 'p', v: ps[0].id };
    else if (cs.length === 1) d = { tp: 'cap', v: cs[0] };
    else if (ps.length > 1 && new Set(ps.map((p) => p.capitol || '')).size === 1 && ps[0].capitol && its.filter((p) => p.capitol === ps[0].capitol).length === ps.length) d = { tp: 'cap', v: ps[0].capitol };
    if (d) { m[c.id] = d; n++; }
  });
  MOV.edit = { oid, m };
  toast(n ? `${n} ${n === 1 ? 'enllaç proposat' : 'enllaços proposats'}. Revisa'ls i desa.` : 'No n\'he trobat cap pel nom. Tria\'ls a mà.');
  paint();
}
/* Al part: explica la imputació automàtica */
const _openMO = openForm;
openForm = function (mk, id, def) {
  _openMO(mk, id, def);
  if (!MO_ON || mk !== 'parts' || !id) return;
  const p = S.parts.find((x) => x.id === id), box = $('#imp-box'); if (!p || !box) return;
  const cs = (p.recopCentres || []).map(ccNom), au = moAuto(p);
  const txt = (p.imputacions || []).length ? '' : au.length ? `Sense imputació a mà, aquest part s'imputa sol pel centre de cost (${esc(cs.join(', ') || 'sense centre')}): ${au.map((r) => { const l = impDesti(p.obraId, r); return l.length === 1 ? esc(impEtq({ p: l[0] })) : `${l.length} partides de «${esc(r.v)}»`; }).join(' · ')}. Si hi poses línies, manen les teves.` : cs.length ? `Centre de cost a RèCOP: ${esc(cs.join(', '))}. Encara no està enllaçat amb cap partida: fes-ho a la pestanya «Mà d'obra» de l'obra.` : '';
  if (txt) box.insertAdjacentHTML('afterbegin', `<div class="small" style="margin-bottom:6px;padding:6px 8px;border-left:3px solid var(--info);background:var(--sunk)">${txt}</div>`);
};
if (MO_ON) M.parts.cols.splice(M.parts.cols.length - 1, 0, { l: 'Centre de cost', f: (o) => ((o.recopCentres || []).length ? esc(o.recopCentres.map(ccNom).join(', ')) : '<span class="muted">—</span>') });
