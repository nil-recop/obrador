/* Codis i relacions dels documents de compra: comparatiu (CM), compra (CO) i proforma (PR).
   Codi = número d'obra _ tipus _ número correlatiu de l'obra, p. ex. 32655_PR_001.
   El número és el mateix per al comparatiu, la compra que en surt i les seves proformes; una compra sense comparatiu
   o una proforma sense compra agafen el número següent de l'obra. Si una compra té més d'una proforma: 32655_PR_001-2, -3… */
const TIPUS_DOC = { ofertes: 'CM', comandes: 'CO', proformes: 'PR' };
const pad3 = (n) => String(n).padStart(3, '0');
const expDe = (d) => { if (!d) return null; if (+d.exp > 0) return +d.exp; const m = String(d.num || '').match(/^[\w.-]+?_(?:(?:CM|CO|PR)_)?(\d{1,4})(?:-\d+)?$/); return m ? +m[1] : null; };
function expNou(oid, jo) {
  let n = 0; ['ofertes', 'comandes', 'proformes'].forEach((c) => S[c].forEach((d) => { if (d.obraId === oid && d.id !== jo) { const e = expDe(d); if (e > n) n = e; } }));
  return n + 1;
}
function expPer(col, d, id) {
  const comp = (cid) => S.ofertes.find((x) => x.id === cid && x.obraId === d.obraId), com = (cid) => S.comandes.find((x) => x.id === cid && x.obraId === d.obraId);
  if (col === 'comandes' && d.comparatiuId && expDe(comp(d.comparatiuId))) return expDe(comp(d.comparatiuId));
  if (col === 'ofertes' && d.comandaId) { const c = com(d.comandaId); if (c && !c.comparatiuId && expDe(c)) return expDe(c); }
  if (col === 'proformes' && d.comandaId && expDe(com(d.comandaId))) return expDe(com(d.comandaId));
  const ant = id && S[col].find((x) => x.id === id);
  if (ant && ant.obraId === d.obraId && expDe(ant) && !(col === 'proformes' && ant.comandaId !== d.comandaId)) return expDe(ant);
  return expNou(d.obraId, id);
}
/* Codi que ha de portar el document (null si l'obra no té número) */
function codiDoc(col, d, id) {
  const o = obra(d.obraId); if (!o || !String(o.codi || '').trim()) return null;
  const e = expPer(col, d, id), base = `${String(o.codi).trim()}_${TIPUS_DOC[col]}_${pad3(e)}`;
  if (col !== 'proformes') return { num: base, exp: e };
  const ant = id && S.proformes.find((x) => x.id === id);
  if (ant && (ant.num === base || String(ant.num).startsWith(base + '-'))) return { num: ant.num, exp: e };
  const usats = new Set(S.proformes.filter((p) => p.id !== id && p.obraId === d.obraId).map((p) => p.num));
  if (!usats.has(base)) return { num: base, exp: e };
  let k = 2; while (usats.has(`${base}-${k}`)) k++;
  return { num: `${base}-${k}`, exp: e };
}
/* En desar: codi correcte, i les proformes segueixen la seva compra */
const _saveCodi = save;
save = async function (col, id, obj) {
  if (TIPUS_DOC[col] && obj && obj.obraId) { const c = codiDoc(col, obj, id); if (c) Object.assign(obj, c); }
  const r = await _saveCodi(col, id, obj);
  if (col === 'comandes' && obj && obj.exp) {
    for (const p of S.proformes.filter((x) => x.comandaId === id && expDe(x) !== obj.exp)) { const { id: pid, ...q } = p; delete q.num; delete q.exp; try { await save('proformes', pid, { ...q, num: '' }); } catch (x) { /* ja avisa */ } }
  }
  if (col === 'ofertes' && obj && obj.estat === 'Adjudicat' && obj.comandaId) {
    const c = S.comandes.find((x) => x.id === obj.comandaId);
    if (c && !c.aprov && ['Esborrany', 'Sol·licitada'].includes(c.estat)) { const { id: cid, ...q } = c; try { await save('comandes', cid, { ...q, estat: 'Aprovada' }); } catch (x) { /* ja avisa */ } }
  }
  return r;
};

/* Formularis: el número es calcula sol */
function codiPrevi(col, d, id) { const c = codiDoc(col, d, id); return c ? c.num : ''; }
const _openCodi = openForm;
openForm = function (mk, id, def) {
  _openCodi(mk, id, def);
  if (mk !== 'comandes') return;
  const fm = $('#frm'); if (!fm || fm.dataset.mk !== 'comandes') return;
  const posa = () => { const prev = id && S.comandes.find((x) => x.id === id), d = { ...(prev || {}), obraId: fm.elements.obraId.value }, n = codiPrevi('comandes', d, id); if (n) { fm.elements.num.value = n; fm.elements.num.readOnly = true; fm.elements.num.title = "Es posa sol: número d'obra, CO i número correlatiu"; } else fm.elements.num.readOnly = false; };
  posa(); fm.elements.obraId.addEventListener('change', posa);
  if (id) comRelacions(id);
};
/* Proforma: número calculat a l'editor */
const _pfPintaCodi = pfPinta;
pfPinta = function () {
  if (PF && PF.d && PF.d.obraId) { const n = codiPrevi('proformes', PF.d, PF.id); if (n) PF.d.num = n; }
  _pfPintaCodi();
  const i = $('#pf-num'); if (i && PF.d.obraId && codiPrevi('proformes', PF.d, PF.id)) { i.readOnly = true; i.title = "Es posa sol: número d'obra, PR i el número de la compra"; }
  const c = PF.d.comandaId && S.comandes.find((x) => x.id === PF.d.comandaId), cmp = c && c.comparatiuId && S.ofertes.find((x) => x.id === c.comparatiuId), f = $('#pfrm');
  if (f && (c || cmp)) f.insertAdjacentHTML('afterend', `<div class="small">Relacionats: ${c ? `compra <a href="#" data-act="edit" data-mk="comandes" data-id="${esc(c.id)}">${esc(c.num)}</a> (${esc(c.estat || '')})` : ''}${cmp ? ` · comparatiu <a href="#comp-${esc(cmp.id)}" data-act="close">${esc(cmp.num)}</a>` : ''}</div>`);
};

/* ---------- Relacions ---------- */
const proformesDe = (cid) => S.proformes.filter((p) => p.comandaId === cid).sort((a, b) => String(a.num).localeCompare(String(b.num), 'ca', { numeric: true }));
function comRelacions(id) {
  const c = S.comandes.find((x) => x.id === id), b = $('#drawerHost .body'); if (!c || !b) return;
  const cmp = c.comparatiuId && S.ofertes.find((x) => x.id === c.comparatiuId), pfs = proformesDe(id), fs = S.factures.filter((f) => f.comandaId === id);
  b.insertAdjacentHTML('beforeend', `<div><b>Documents relacionats</b><ul class="alist" style="border:1px solid var(--line);border-radius:6px;margin-top:6px">
    ${cmp ? `<li data-act="codiComp" data-id="${esc(cmp.id)}"><span class="dot t-info"></span><div class="tx">Comparatiu ${esc(cmp.num)}<small>${esc(cmp.nom || '')} · ${esc(cmp.estat || '')}</small></div></li>` : '<li style="cursor:default"><span class="dot t-neu"></span><div class="tx">Sense comparatiu</div></li>'}
    ${pfs.map((p) => `<li data-act="codiPf" data-id="${esc(p.id)}"><span class="dot t-${p.estat === 'Facturada' ? 'ok' : p.estat === 'Anul·lada' ? 'bad' : 'warn'}"></span><div class="tx">Proforma ${esc(p.num)}<small>${esc(p.estat || '')} · ${fmtM(pfTot(p).b)}</small></div></li>`).join('') || '<li style="cursor:default"><span class="dot t-neu"></span><div class="tx">Encara no té proformes</div></li>'}
    ${fs.map((f) => `<li style="cursor:default"><span class="dot t-ok"></span><div class="tx">Factura ${esc(f.num || '')}<small>${esc(f.tercer || '')} · base ${fmtM(f.base)}</small></div></li>`).join('')}
  </ul></div>`);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'codiComp') { closeDrawer(); location.hash = 'comp-' + a.dataset.id; }
  else if (a.dataset.act === 'codiPf') { closeDrawer(); pfObre(a.dataset.id); }
  else if (a.dataset.act === 'codiCom') { e.preventDefault(); openForm('comandes', a.dataset.id); }
});
/* Columnes de relació a les llistes */
(() => {
  const cmpDe = (c) => c.comparatiuId && S.ofertes.find((x) => x.id === c.comparatiuId);
  M.comandes.cols.splice(1, 0, { l: 'Comparatiu', f: (o) => { const c = cmpDe(o); return c ? `<span class="code">${esc(c.num)}</span>` : '<span class="muted">—</span>'; } });
  const k = M.comandes.cols.findIndex((c) => c === 'estat'); M.comandes.cols.splice(k < 0 ? M.comandes.cols.length : k, 0, { l: 'Proformes', f: (o) => { const ps = proformesDe(o.id); return ps.length ? esc(ps.map((p) => p.num.replace(/^.*_PR_/, 'PR ')).join(', ')) : '<span class="muted">—</span>'; } });
  M.proformes.cols.splice(1, 0, { l: 'Compra', f: (o) => { const c = o.comandaId && S.comandes.find((x) => x.id === o.comandaId); return c ? `<span class="code">${esc(c.num)}</span>` : '<span class="muted">—</span>'; } });
})();
/* Resum del comparatiu: la compra i les proformes */
const _paintCodi = paint;
paint = function () {
  _paintCodi();
  const r = $('#cp-res'); if (!r) return; const vell = r.querySelector('[data-codi-rel]'); if (vell) vell.remove();
  if (!CP || !CP.d || !CP.d.comandaId) return;
  const c = S.comandes.find((x) => x.id === CP.d.comandaId); if (!c) return;
  const pfs = proformesDe(c.id);
  r.insertAdjacentHTML('beforeend', `<div data-codi-rel class="small" style="margin-top:10px">Documents de la compra: <a href="#" data-act="codiCom" data-id="${esc(c.id)}">${esc(c.num)}</a> (${esc(c.estat || '')})${pfs.length ? ' · proformes ' + pfs.map((p) => `<a href="#" data-act="codiPf" data-id="${esc(p.id)}">${esc(p.num)}</a>`).join(', ') : ' · encara sense proformes'}${CANWRITE && !apPendent(c) ? ` <button class="btn sm" data-act="pfDeCom" data-id="${esc(c.id)}">Crea proforma</button>` : ''}</div>`);
};
