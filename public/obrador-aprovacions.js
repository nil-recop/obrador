/* Aprovació de compres segons l'import.
   - Límits per càrrec a Usuaris i rols (config/empresa.limitsCompra, €, sense IVA). Càrrec sense límit = aprova qualsevol import; el gerent, sempre.
   - Una compra que passa del límit de qui l'aprova queda «Sol·licitada» i va a la safata del primer superior de l'obra que la pot
     aprovar i no és fora; si no n'hi ha cap, al gerent. El superior l'aprova o la torna amb un motiu (queda en esborrany).
   - Apujar l'import d'una compra ja aprovada per sobre del límit la torna a enviar a aprovar.
   - Cost previst: es compara el de les partides de la compra amb tot el que ja s'hi ha imputat. Només avisa, no bloqueja. */
const AP_ROLS = [['cap_produccio', 'capProd'], ['cap_obra', 'cap'], ['cap_grup', 'capGrup'], ['cap_area', 'capArea']];
const AP_FETA = ['Aprovada', 'Rebuda', 'Tancada'];
const apLimit = (rol) => { const v = (cfgEmp().limitsCompra || {})[rol]; return buit(v) ? Infinity : +v; };
const apPassa = (imp, rol = rolAra()) => (+imp || 0) > apLimit(rol);
const apActiu = () => AP_ROLS.some(([r]) => isFinite(apLimit(r)));
/* Qui pot aprovar una compra d'aquesta obra: primer esglaó per sobre de qui la demana, amb límit suficient i que no sigui fora */
function apQui(c, rol, de) {
  const o = obra(c.obraId) || {}, i = AP_ROLS.findIndex(([r]) => r === rol);
  for (const [r, k] of AP_ROLS.slice(i + 1)) {
    const n = String(o[k] || '').trim();
    if (n && nomNorm(n) !== nomNorm(de) && !apPassa(c.import, r) && !foraDe(n)) return [n];
  }
  return gerents();
}
const apPendent = (c) => c.estat === 'Sol·licitada' && c.aprov && !c.aprov.okPer;
const apNoms = (c) => apQui(c, c.aprov.rol, c.aprov.de);
const apEsMeva = (c) => apPendent(c) && apNoms(c).some((n) => nomNorm(n) === nomNorm(meuNom()));
const apPot = (c) => CANWRITE && apPendent(c) && nomNorm(c.aprov.de) !== nomNorm(meuNom()) && (apEsMeva(c) || rolAra() === 'gerent');

/* ---------- Cost previst de les partides ---------- */
function apCost(c, imps) {
  const meu = new Map(), its = new Map(impPartides(c.obraId).map((x) => [x.p.id, x.p]));
  (imps || impCompra(c)).forEach((r) => impReparteix(impDesti(c.obraId, r), +r.import || 0).forEach(({ id, v }) => meu.set(id, (meu.get(id) || 0) + v)));
  let previst = 0, abans = 0, ara = 0; const m = impMapa();
  meu.forEach((v, id) => {
    const p = its.get(id), pr = p ? amV(p) * (+p.costUnit || 0) : 0; if (!pr) return;
    previst += pr; ara += v;
    abans += sum((m.get(id) || []).filter((x) => x.f.id !== c.id && !(x.via && x.via.id === c.id)), (x) => x.v);
  });
  return previst ? { previst: r2(previst), abans: r2(abans), ara: r2(ara), dif: r2(previst - abans - ara) } : null;
}
const apCostHtml = (k) => (k ? `<div class="ap-cost"><div><span>Cost previst de les partides</span><b>${fmtM(k.previst)}</b></div><div><span>Ja gastat o compromès</span><b>${fmtM(k.abans)}</b></div><div><span>Aquesta compra</span><b>${fmtM(k.ara)}</b></div><div class="${k.dif < 0 ? 'mal' : 'be'}"><span>${k.dif < 0 ? 'Passa del previst' : 'Queda'}</span><b>${fmtM(Math.abs(k.dif))}</b></div></div>` : '');
const apXip = (c) => { const k = apCost(c); return k && k.dif < 0 ? `<span class="sf-chip">Passa ${fmtM(-k.dif)} del cost previst</span>` : ''; };
(() => { const s = document.createElement('style'); s.textContent = `
.ap-cost{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--line);border:1px solid var(--line);border-radius:6px;overflow:hidden;margin-top:10px}
.ap-cost>div{background:var(--surface);padding:8px 10px}.ap-cost span{display:block;font-size:12px;color:var(--muted)}.ap-cost b{font-size:15px}.ap-cost .mal b,.ap-cost .mal span{color:var(--bad)}.ap-cost .be b{color:var(--ok)}
.ap-box{border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:6px;padding:10px 12px;background:var(--surface);font-size:13.5px}.ap-box.ok{border-left-color:var(--ok)}.ap-box.bad{border-left-color:var(--bad)}
@media(max-width:600px){.ap-row{grid-template-columns:1fr!important}}#ap-box:empty{display:none}
.ap-box .bts{display:flex;gap:6px;justify-content:flex-end;margin-top:10px}
.ap-lim{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end}.ap-lim label{display:flex;flex-direction:column;gap:4px;font-size:13px}.ap-lim input{width:150px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:5px;padding:7px 10px;font:inherit;text-align:right}`; document.head.append(s); })();

/* ---------- En desar ---------- */
const _saveAp = save;
save = async function (col, id, obj) {
  if (col !== 'comandes' || !obj || !apActiu()) return _saveAp(col, id, obj);
  const abans = S.comandes.find((x) => x.id === id), jaFeta = abans && AP_FETA.includes(abans.estat) && (+obj.import || 0) <= (+abans.import || 0);
  const envia = () => ({ ...obj, estat: 'Sol·licitada', aprov: { de: meuNom(), rol: rolAra(), data: today() } });
  if (AP_FETA.includes(obj.estat) && !jaFeta && apPassa(obj.import)) obj = abans && apPendent(abans) ? { ...obj, estat: 'Sol·licitada' } : envia();
  else if (AP_FETA.includes(obj.estat) && abans && apPendent(abans)) obj = { ...obj, aprov: { ...abans.aprov, okPer: meuNom(), okData: today(), ...(obj.aprov && obj.aprov.okPer ? obj.aprov : {}) } };
  else if (obj.estat === 'Sol·licitada' && !(abans && apPendent(abans))) obj = envia();
  return _saveAp(col, id, obj);
};
const apAprova = (id) => { const c = S.comandes.find((x) => x.id === id) || {}; return admDesa('comandes', id, (d) => ({ estat: 'Aprovada', aprov: { ...d.aprov, okPer: meuNom(), okData: today() } }), `Compra ${c.num || ''} aprovada`); };
const apTorna = (id, motiu) => { const c = S.comandes.find((x) => x.id === id) || {}; return admDesa('comandes', id, (d) => ({ estat: 'Esborrany', aprov: { ...d.aprov, retPer: meuNom(), retData: today(), motiu }, comentaris: [...(d.comentaris || []), comentari('Tornada: ' + motiu)] }), `Compra ${c.num || ''} tornada`); };

/* ---------- Safata i tauler ---------- */
function apDades() {
  const cs = S.comandes.filter((c) => c.aprov && visObra(c.obraId)), meva = (c) => nomNorm(c.aprov.de) === nomNorm(meuNom());
  return { per: cs.filter(apEsMeva), espera: cs.filter((c) => apPendent(c) && meva(c)), tornades: cs.filter((c) => c.estat === 'Esborrany' && c.aprov.motiu && meva(c)) };
}
function apFila(c, tipus) {
  const obre = `<button class="btn sm" data-act="edit" data-mk="comandes" data-id="${esc(c.id)}">Obre</button>`, a = c.aprov;
  const s = tipus === 'tornada' ? `«${esc(a.motiu)}» · ${esc(a.retPer || '')}` : tipus === 'espera' ? `esperant ${esc(apNoms(c).join(' o '))}` : `la demana ${esc(a.de)}${isFinite(apLimit(a.rol)) ? ` (límit ${fmtM(apLimit(a.rol))})` : ''} · ${fmtD(a.data)}`;
  const bts = tipus === 'per' && apPot(c) ? `${obre}<button class="btn sm" data-act="apTorna" data-id="${esc(c.id)}">Torna-la</button><button class="btn sm pri" data-act="apAprova" data-id="${esc(c.id)}">Aprova</button>` : obre;
  return `<div class="sf-row ap-row t-${tipus === 'tornada' ? 'bad' : tipus === 'espera' ? 'info' : 'warn'}"><div><b>${esc(c.num || '')} · ${esc(c.proveidor || '')}</b>${apXip(c)}<div class="s">${obraLb(c.obraId)} · <b>${fmtM(c.import)}</b> · ${s}</div></div><div class="bts">${bts}</div></div>`;
}
const _cosAp = safataCos;
safataCos = function () {
  const h = _cosAp(); if (esAdm() || !apActiu()) return h;
  const d = apDades(), limitat = isFinite(apLimit(rolAra()));
  return sec('Compres per aprovar', `${d.per.length}`, d.per, (c) => apFila(c, 'per'), 'No tens cap compra per aprovar.')
    + (d.tornades.length ? sec("Compres que t'han tornat", `${d.tornades.length}`, d.tornades, (c) => apFila(c, 'tornada'), '') : '') + h
    + (limitat && d.espera.length ? sec('Les teves compres, esperant aprovació', `${d.espera.length}`, d.espera, (c) => apFila(c, 'espera'), '') : '');
};
const _compteAp = safataCompte;
safataCompte = function () { const n = _compteAp(); if (!apActiu() || esAdm() || !ROLS_TAULER.includes(rolAra())) return n; const d = ambObresMeves(apDades); return n + d.per.length + d.tornades.length; };
const _dashAp = dashHtml;
dashHtml = function () {
  const h = _dashAp(); if (!apActiu() || esAdm() || !ROLS_TAULER.includes(rolAra())) return h;
  const d = ambObresMeves(apDades), li = (tn, tx, sub) => `<li class="t-${tn}" data-act="goSafata" style="cursor:pointer"><span class="dot"></span><div class="tx">${esc(tx)}<div class="small">${esc(sub)}</div></div></li>`;
  const it = [...d.per.map((c) => li('warn', `Compra per aprovar · ${c.num || ''}`, `${c.proveidor || ''} · ${fmtM(c.import)} · la demana ${c.aprov.de}`)), ...d.tornades.map((c) => li('bad', `Compra tornada · ${c.num || ''}`, c.aprov.motiu))].join('');
  if (!it) return h;
  const re = /(<section class="panel"><h2>(?:Requereix atenció|Els teus missatges)[\s\S]*?<ul class="alist"[^>]*>)/;
  const compta = (x) => x.replace(/(<h2>Requereix atenció[\s\S]*?)>\d+<([\s\S]*?<ul class="alist"[^>]*>)([\s\S]*?)<\/ul>/, (_, a, b, c) => `${a}>${(c.match(/<li/g) || []).length}<${b}${c}</ul>`);
  return re.test(h) ? compta(h.replace(re, (x) => x + it)) : h.replace(/(<div class="grid2[^"]*">)/, (x) => `${x}<section class="panel"><h2>Els teus missatges</h2><ul class="alist">${it}</ul></section>`);
};

/* ---------- Fitxa de la compra ---------- */
function apBox() {
  const fm = $('#frm'); if (!fm || fm.dataset.mk !== 'comandes') return;
  let b = $('#ap-box'); if (!b) { fm.insertAdjacentHTML('beforebegin', '<div id="ap-box"></div>'); b = $('#ap-box'); }
  const e = fm.elements, id = fm.dataset.id, r = id && S.comandes.find((x) => x.id === id), imp = +e.import.value || 0, c = { ...(r || {}), id: id || '', obraId: e.obraId.value, import: imp };
  const imps = Array.isArray(FI) && FI.some((x) => x.t) ? FI.map((x) => ({ tp: x.tp, v: x.v, import: impVal(x.t, imp) || 0 })) : r && +r.import === imp ? null : [];
  const cost = c.obraId ? apCostHtml(apCost(c, imps)) : '';
  let h = '', to = '';
  if (r && apPendent(r)) h = `Demanada per <b>${esc(r.aprov.de)}</b> el ${fmtD(r.aprov.data)}. L'ha d'aprovar <b>${esc(apNoms(r).join(' o '))}</b>.${apPot(r) ? `<div class="bts"><button class="btn sm" data-act="apTorna" data-id="${esc(id)}">Torna-la</button><button class="btn sm pri" data-act="apAprova" data-id="${esc(id)}">Aprova</button></div>` : ''}`;
  else if (r && r.estat === 'Esborrany' && r.aprov && r.aprov.motiu) { to = 'bad'; h = `Tornada per <b>${esc(r.aprov.retPer)}</b>: «${esc(r.aprov.motiu)}»`; }
  else if (r && r.aprov && r.aprov.okPer && imp <= +r.import) { to = 'ok'; h = `Aprovada per <b>${esc(r.aprov.okPer)}</b> el ${fmtD(r.aprov.okData)}.`; }
  else if (CANWRITE && c.obraId && apPassa(imp) && !(r && AP_FETA.includes(r.estat) && imp <= +r.import)) h = `Passa del teu límit (${fmtM(apLimit(rolAra()))}). L'haurà d'aprovar <b>${esc(apQui(c, rolAra(), meuNom()).join(' o '))}</b>.`;
  b.innerHTML = (h ? `<div class="ap-box ${to}">${h}</div>` : '') + cost;
}
const _openAp = openForm;
openForm = function (mk, id, def) { _openAp(mk, id, def); if (mk === 'comandes' && apActiu()) apBox(); };
document.addEventListener('input', (e) => { if (apActiu() && e.target.closest && e.target.closest('#drawerHost')) setTimeout(apBox, 0); });
document.addEventListener('change', (e) => { if (apActiu() && e.target.closest && e.target.closest('#drawerHost')) setTimeout(apBox, 0); });

/* Llista de compres: qui l'ha d'aprovar */
(() => { const k = M.comandes.cols.indexOf('estat'); if (k >= 0) M.comandes.cols[k] = { l: 'Estat', f: (c) => `${pill(c.estat || '')}${apPendent(c) ? `<div class="small">esperant ${esc(apNoms(c).join(' o '))}</div>` : ''}` }; })();
/* Comparatiu: què passarà en crear la compra */
const apComparatiu = (d, imp) => (apPassa(imp) ? { bt: 'Envia la compra a aprovar', tx: `Passa del teu límit (${fmtM(apLimit(rolAra()))}). L'ha d'aprovar ${apQui({ obraId: d.obraId, import: imp }, rolAra(), meuNom()).join(' o ')}.` } : null);

/* ---------- Límits (Usuaris i rols) ---------- */
const _usAp = usuarisHtml;
usuarisHtml = function () {
  const h = _usAp(); if (rolAra() !== 'gerent' || !ADM.usuaris) return h;
  const l = cfgEmp().limitsCompra || {};
  return h + `<section class="panel" style="margin-top:16px"><h2>Fins a quin import pot aprovar compres cada càrrec</h2><div class="pb"><div class="ap-lim">${AP_ROLS.map(([r]) => `<label>${esc(ROL_NOM[r] || r)}<input type="text" inputmode="decimal" id="ap-${r}" data-aplim="${r}" value="${buit(l[r]) ? '' : fmtN(l[r])}" placeholder="Sense límit" ${CANWRITE ? '' : 'disabled'}></label>`).join('')}<label>Gerent<input value="Sense límit" disabled></label>${CANWRITE ? '<button class="btn pri" data-act="apLimits">Desa</button>' : ''}</div></div></section>`;
};
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act, id = a.dataset.id;
  if (t === 'apLimits') {
    const m = {}; for (const i of document.querySelectorAll('[data-aplim]')) { const v = i.value.replace('€', '').trim(), n = v ? nv(v) : null; if (v && (isNaN(n) || n < 0)) { toast('Escriu un import vàlid o deixa-ho buit.'); i.focus(); return; } m[i.dataset.aplim] = n; }
    const { id: _, ...prev } = cfgEmp(); try { await save('config', 'empresa', { ...prev, limitsCompra: m }); } catch (x) { return; }
    logA("Canviats els límits d'aprovació de compres"); toast('Límits desats.'); return;
  }
  if (t === 'apAprova') { e.stopPropagation(); a.disabled = true; if (await apAprova(id)) { closeDrawer(); paint(); } else a.disabled = false; return; }
  if (t === 'apTorna') {
    e.stopPropagation(); const c = S.comandes.find((x) => x.id === id); if (!c) return;
    drawer(`Torna la compra ${c.num || ''}`, `<div class="small">${esc(c.proveidor || '')} · ${fmtM(c.import)} · ${obraLb(c.obraId)}</div><div class="fld w"><label for="ap-motiu">Per què la tornes? *</label><textarea id="ap-motiu"></textarea></div>`,
      `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="apTornaOk" data-id="${esc(id)}">Torna-la a ${esc(c.aprov.de)}</button>`);
    return;
  }
  if (t === 'apTornaOk') { const m = (($('#ap-motiu') || {}).value || '').trim(); if (!m) { toast('Escriu el motiu.'); return; } a.disabled = true; if (await apTorna(id, m)) { closeDrawer(); paint(); } else a.disabled = false; }
}, true);
