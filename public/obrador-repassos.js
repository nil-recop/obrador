/* Repassos d'obra: punts marcats sobre un plànol (PDF o imatge de «01 Projecte i plànols») amb foto, industrial, termini i estat.
   Ús intern: l'equip els marca, comprova i tanca; per a cada industrial es treu una llista en PDF. Els industrials no entren a l'Obrador.
   Col·lecció nova «repassos». La posició (x, y) és una fracció de la pàgina, i «v» la versió del plànol on es va marcar.
   L'encarregat necessita sql/13_repassos.sql per poder-los llegir i desar. */
S.repassos = [];
COLS.push('repassos');
const RP_ESTATS = ['Obert', 'Per comprovar', 'Tancat'];
Object.assign(TONE, { Obert: 'bad', 'Per comprovar': 'warn', Tancat: 'ok' });
M.repassos = { t: 'Repassos', s: 'repàs', tit: 'titol', camps: [
  { k: 'titol', l: 'Què cal repassar', tp: 'text', req: 1, w: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1 }, { k: 'industrial', l: 'Industrial', tp: 'text' },
  { k: 'termini', l: 'Termini', tp: 'date' }, { k: 'estat', l: 'Estat', tp: 'sel', o: RP_ESTATS }], cols: ['titol', 'obraId', 'industrial', 'termini', 'estat'] };

const RP = { obra: '', vista: 'planol', planol: '', pag: 1, zoom: 1, marca: null, estat: 'pendents', ind: '', q: '', sx: 0, sy: 0, d: null, pujant: 0 };
const rpObra = () => { const r = route(); return r.v === 'obra' ? r.id : ''; };
const rpDe = (oid) => S.repassos.filter((r) => r.obraId === oid).sort((a, b) => (+a.num || 0) - (+b.num || 0));
const rpTard = (r) => r.estat !== 'Tancat' && r.termini && r.termini < today();
const rpNom = () => (ME && ME.name) || '';
const rpSituat = (r) => r.x != null && !!r.planolId; // els que surten d'una acta poden no tenir encara lloc al plànol
const rpOrd = (r) => `<span style="white-space:nowrap;${rpTard(r) ? 'color:var(--bad);font-weight:600' : ''}">${r.termini ? fmtD(r.termini) : '—'}</span>`;
const rpTipus = (f) => { const v = f && curVer(f); return !v || !v.asset ? '' : /pdf/.test(v.tipus || '') || fext(v.nom || f.nom) === 'pdf' ? 'pdf' : /^image\/(png|jpe?g|webp|gif)/.test(v.tipus || '') ? 'img' : ''; };
/* Plànols de l'obra; els plecs, memòries i amidaments de la mateixa carpeta surten a part */
const RP_TEXT = /plec|pcap|\bppt\b|mem[oò]ria|amidament|medici|pressupost|presupuesto|annex|anejo|estudi/i;
const rpPlanols = (oid) => S.fitxers.filter((f) => f.owner === oid && !f.paperera && f.carpeta === CARP_OBRA[0] && rpTipus(f)).sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca', { numeric: true }));
const rpNomPl = (f) => String(f.nom || '').replace(/\.[a-z0-9]{2,5}$/i, '');
const rpIndustrials = (oid) => [...new Set([...rpDe(oid).map((r) => r.industrial), ...S.comandes.filter((c) => c.obraId === oid && c.estat !== 'Cancel·lada').map((c) => c.proveidor), ...S.tercers.map((t) => t.nom)].map((x) => String(x || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
function rpFiltra(oid) {
  const q = normC(RP.q);
  return rpDe(oid).filter((r) => (RP.estat === 'tots' || (RP.estat === 'pendents' ? r.estat !== 'Tancat' : RP.estat === 'tard' ? rpTard(r) : r.estat === RP.estat))
    && (!RP.ind || (RP.ind === '-' ? !r.industrial : r.industrial === RP.ind)) && (!q || normC([r.num, r.titol, r.lloc, r.industrial, r.notes].join(' ')).includes(q)));
}

(() => {
  const s = document.createElement('style');
  s.textContent = `.rp-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.rp-tools select,.rp-tools input{border:1px solid var(--line);background:var(--surface);border-radius:5px;padding:7px 10px;min-width:0;max-width:100%}.rp-tools .sp{flex:1}
.rp-cos{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start}
.rp-marc{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.rp-barra{display:flex;gap:6px;align-items:center;padding:8px;border-bottom:1px solid var(--line);flex-wrap:wrap}.rp-barra select{flex:1;min-width:140px;max-width:100%;border:1px solid var(--line);background:var(--bg);border-radius:5px;padding:6px 8px}
.rp-avis{background:var(--accent);color:var(--accent-ink);padding:8px 12px;font-weight:600;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.rp-avis span{flex:1;min-width:150px}
.rp-scroll{overflow:auto;min-height:220px;max-height:min(68vh,760px);background:var(--sunk);overscroll-behavior:contain}
.rp-full{position:relative;margin:0 auto;background:#fff}.rp-full canvas{display:block;width:100%;height:100%}.rp-marca .rp-full{cursor:crosshair}
.rp-pin{position:absolute;transform:translate(-50%,-50%);min-width:28px;height:28px;padding:0 6px;border-radius:14px;border:2px solid #fff;background:var(--tone);color:#fff;font:700 13px/1 var(--f-body);font-variant-numeric:tabular-nums;cursor:pointer;box-shadow:0 1px 5px rgba(0,0,0,.45)}
.rp-pin:hover,.rp-pin.on{z-index:2;outline:3px solid var(--accent)}.rp-pin.t-bad{--tone:#B53A2E}.rp-pin.t-warn{--tone:#9A6210}.rp-pin.t-ok{--tone:#2D7A4C}.rp-marca .rp-pin{pointer-events:none;opacity:.55}
.rp-pin.auto{border-style:dashed;border-color:#1B1B1B}
.rp-llista{max-height:min(75vh,810px);overflow:auto}.rp-n{display:inline-grid;place-items:center;min-width:26px;height:22px;padding:0 5px;border-radius:11px;background:var(--tone);color:var(--surface);font-weight:700;font-size:12px;font-variant-numeric:tabular-nums;flex:none}
.rp-fotos{display:flex;gap:8px;flex-wrap:wrap}.rp-foto{position:relative;width:96px;height:96px;border-radius:5px;overflow:hidden;background:var(--sunk);border:1px solid var(--line)}.rp-foto>button:first-child{border:0;padding:0;background:none;width:100%;height:100%;cursor:pointer}.rp-foto img{width:100%;height:100%;object-fit:cover;display:block}.rp-foto .treu{position:absolute;top:3px;right:3px;width:26px;height:26px;border-radius:13px;border:0;background:rgba(0,0,0,.65);color:#fff;cursor:pointer}
.rp-mini{height:190px;flex:none;overflow:hidden;border:1px solid var(--line);border-radius:5px;background:#fff;position:relative}.rp-mini canvas{display:block;width:100%;height:100%}
.rp-seg{display:flex;width:100%}.rp-seg button{flex:1;padding:9px 6px}
@media (max-width:1080px){.rp-cos{grid-template-columns:minmax(0,1fr)}.rp-llista{max-height:none}}
@media (max-width:820px){.rp-scroll{max-height:58vh}.rp-pin{min-width:32px;height:32px;border-radius:16px}}`;
  document.head.append(s);
})();

/* ---------- Pestanya ---------- */
const _obraRp = obraHtml;
obraHtml = function (id) {
  const h = _obraRp(id), o = obra(id);
  if (!o || o.ute || !h.includes('data-v="diari"')) return h;
  const n = rpDe(id).filter((r) => r.estat !== 'Tancat').length, on = V.obraTab === 'repassos';
  return h.replace(/(<button role="tab"[^>]*data-v="diari">[\s\S]*?<\/button>)/, `$1<button role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" data-act="otab" data-v="repassos">Repassos${n ? ` <span class="code">${n}</span>` : ''}</button>`);
};
const _listRp = listHtml;
listHtml = function (mk, fo) { return mk === 'repassos' && fo ? rpHtml(fo) : _listRp(mk, fo); };

function rpHtml(oid) {
  const pls = rpPlanols(oid), tots = rpDe(oid);
  if (RP.obra !== oid) Object.assign(RP, { obra: oid, planol: '', pag: 1, zoom: 1, marca: null, estat: 'pendents', ind: '', q: '', sx: 0, sy: 0 });
  if (!pls.some((p) => p.id === RP.planol)) { const p = pls.find((x) => tots.some((r) => r.planolId === x.id)) || pls.find((x) => !RP_TEXT.test(x.nom)) || pls[0]; Object.assign(RP, { planol: p ? p.id : '', pag: 1, zoom: 1, sx: 0, sy: 0 }); }
  const l = rpFiltra(oid), inds = [...new Set(tots.map((r) => r.industrial).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
  const op = (v, t, ara) => `<option value="${esc(v)}" ${v === ara ? 'selected' : ''}>${esc(t)}</option>`, n = (f) => tots.filter(f).length;
  const puja = CANWRITE && ASSETS ? `<label class="btn sm" for="rp-puja">Afegeix un plànol</label><input type="file" id="rp-puja" data-up="${esc(folderKey(oid, CARP_OBRA[0]))}" accept=".pdf,.png,.jpg,.jpeg,.webp" multiple hidden>` : '';
  const tools = `<div class="rp-tools"><div class="seg" role="group" aria-label="Vista">${[['planol', 'Plànol'], ['llista', 'Llista']].map(([k, t]) => `<button type="button" class="${RP.vista === k ? 'on' : ''}" aria-pressed="${RP.vista === k}" data-act="rpVista" data-v="${k}">${t}</button>`).join('')}</div>
    <select id="rp-estat" aria-label="Estat">${op('pendents', `Pendents (${n((r) => r.estat !== 'Tancat')})`, RP.estat)}${op('tard', `Fora de termini (${n(rpTard)})`, RP.estat)}${RP_ESTATS.map((e) => op(e, `${e} (${n((r) => r.estat === e)})`, RP.estat)).join('')}${op('tots', `Tots (${tots.length})`, RP.estat)}</select>
    <select id="rp-ind" aria-label="Industrial">${op('', 'Tots els industrials', RP.ind)}${inds.map((i) => op(i, i, RP.ind)).join('')}${tots.some((r) => !r.industrial) ? op('-', 'Sense industrial', RP.ind) : ''}</select>
    ${RP.vista === 'llista' ? `<input type="search" id="rp-q" placeholder="Cerca…" aria-label="Cerca" value="${esc(RP.q)}">` : ''}<span class="sp"></span>
    ${tots.length ? '<button class="btn" type="button" data-act="rpPdf">PDF per industrial</button>' : ''}${CANWRITE ? `<button class="btn pri" type="button" data-act="rpNou">+ Nou repàs</button>` : ''}</div>`;
  return tools + (RP.vista === 'llista' ? rpTaula(l, tots) : rpPlanol(l, pls, tots, puja, op));
}
function rpTaula(l, tots) {
  if (!l.length) return `<div class="panel"><div class="empty"><b>${tots.length ? 'Cap repàs amb aquests filtres' : 'Encara no hi ha cap repàs'}</b></div></div>`;
  return `<div class="tw"><table><thead><tr><th>Núm.</th><th>Què cal repassar</th><th>Lloc</th><th>Industrial</th><th>Termini</th><th class="num">Fotos</th><th>Estat</th></tr></thead><tbody>
  ${l.map((r) => `<tr tabindex="0" data-act="rpObre" data-id="${esc(r.id)}"><td class="code">${esc(r.num)}</td><td class="t-main">${esc(r.titol)}</td><td>${esc(r.lloc || '—')}${rpSituat(r) ? '' : `<br><span class="small" style="color:var(--warn)">Per situar</span>`}</td><td>${esc(r.industrial || '—')}</td><td>${rpOrd(r)}</td><td class="num">${(r.fotos || []).length + (r.fotosFet || []).length || '—'}</td><td>${pill(r.estat)}</td></tr>`).join('')}</tbody></table></div>`;
}
function rpPlanol(l, pls, tots, puja, op) {
  if (!pls.length) return `<div class="panel"><div class="empty"><b>Aquesta obra encara no té cap plànol</b>Els plànols en PDF o imatge de la carpeta «${esc(CARP_OBRA[0])}» surten aquí.<div style="margin-top:12px">${puja}</div></div></div>`;
  const f = pls.find((p) => p.id === RP.planol), sit = l.filter(rpSituat), per = l.filter((r) => !rpSituat(r)), aqui = sit.filter((r) => r.planolId === f.id), altres = sit.filter((r) => r.planolId !== f.id);
  const opP = (p) => { const n = sit.filter((r) => r.planolId === p.id).length; return op(p.id, rpNomPl(p) + (n ? ` (${n})` : ''), f.id); };
  const dib = pls.filter((p) => !RP_TEXT.test(p.nom)), txt = pls.filter((p) => RP_TEXT.test(p.nom));
  const fila = (r) => `<li tabindex="0" data-act="rpObre" data-id="${esc(r.id)}" class="t-${TONE[r.estat]}"><span class="rp-n">${esc(r.num)}</span><div class="tx">${esc(r.titol)}<small>${esc([r.lloc, r.industrial].filter(Boolean).join(' · ') || 'Sense industrial')}</small><small>${esc(r.estat)} · ${rpOrd(r)}${(+r.pag || 1) > 1 ? ` · pàg. ${+r.pag}` : ''}</small></div></li>`;
  return `<div class="rp-cos"><div class="rp-marc ${RP.marca ? 'rp-marca' : ''}"><div class="rp-barra"><select id="rp-pl" aria-label="Plànol">${dib.map(opP).join('')}${txt.length ? `<optgroup label="Altres documents">${txt.map(opP).join('')}</optgroup>` : ''}</select>
    <span id="rp-pags" style="display:inline-flex;gap:4px;align-items:center"></span><button class="btn sm" type="button" data-act="rpZoom" data-v="-1" aria-label="Allunya">−</button><button class="btn sm" type="button" data-act="rpZoom" data-v="1" aria-label="Apropa">+</button>${puja}</div>
    ${RP.marca ? `<div class="rp-avis" role="status"><span>${RP.marca.id ? `Toca el plànol on va «${esc(RP.marca.titol || 'aquest repàs')}».` : 'Toca el plànol on hi ha el repàs.'}</span><button class="btn sm" type="button" data-act="rpNoMarca">Cancel·la</button></div>` : ''}
    <div class="rp-scroll" id="rp-scroll" tabindex="0" aria-label="Plànol"><div class="loading">Carregant el plànol…</div></div></div>
    <div class="stack">${per.length ? `<section class="panel"><h2>Per situar al plànol<span class="sp"></span><span class="code">${per.length}</span></h2><ul class="alist">${per.map((r) => fila(r).replace('</li>', CANWRITE ? `<button class="btn sm" type="button" data-act="rpSitua" data-id="${esc(r.id)}">Situa</button></li>` : '</li>')).join('')}</ul></section>` : ''}
    <section class="panel"><h2>En aquest plànol<span class="sp"></span><span class="code">${aqui.length}</span></h2><div class="rp-llista">${aqui.length ? `<ul class="alist">${aqui.map(fila).join('')}</ul>` : '<div class="empty">Cap repàs per mostrar.</div>'}
    ${altres.length ? `<div style="padding:10px 16px;border-top:1px solid var(--line)"><button class="btn sm" type="button" data-act="rpVista" data-v="llista">${altres.length === 1 ? 'N\'hi ha 1 més en altres plànols' : `N'hi ha ${altres.length} més en altres plànols`}</button></div>` : ''}</div></section></div></div>`;
}

/* ---------- Dibuix del plànol ---------- */
const RD = { k: '', doc: null, img: null, n: 1, cua: null, llenc: null, lk: '' };
async function rpObreFitxer(f) {
  const v = curVer(f), k = f.id + '|' + v.asset;
  if (RD.k === k && RD.cua) return RD.cua;
  if (RD.doc) RD.doc.destroy();
  Object.assign(RD, { k, doc: null, img: null, n: 1, llenc: null, lk: '' });
  RD.cua = rpLlegeix(f, v).then((x) => { if (RD.k === k) Object.assign(RD, x); else if (x.doc) x.doc.destroy(); return x; });
  RD.cua.catch(() => { if (RD.k === k) { RD.k = ''; RD.cua = null; } });
  return RD.cua;
}
async function rpLlegeix(f, v) {
  const b = await baixaDoc(v.asset);
  if (rpTipus(f) === 'pdf') { const doc = await ObradorLectura.obrePdf(b); return { doc, n: doc.numPages, img: null }; }
  return { doc: null, n: 1, img: await createImageBitmap(b.type ? b : new Blob([b], { type: v.tipus })) };
}
/* Llenç d'una pàgina amb l'amplada demanada (en píxels reals, amb límit de memòria) */
async function rpLlenc(x, pag, w) {
  const c = document.createElement('canvas');
  const mida = (W, H) => { const e = Math.min(w / W, Math.sqrt(16e6 / (W * H))); c.width = Math.max(1, Math.round(W * e)); c.height = Math.max(1, Math.round(H * e)); return e; };
  if (x.img) { mida(x.img.width, x.img.height); c.getContext('2d').drawImage(x.img, 0, 0, c.width, c.height); return c; }
  const p = await x.doc.getPage(Math.min(Math.max(1, pag), x.n)), v1 = p.getViewport({ scale: 1 }), e = mida(v1.width, v1.height);
  await p.render({ canvasContext: c.getContext('2d'), viewport: p.getViewport({ scale: e }) }).promise;
  return c;
}
let rpTorn = 0;
async function rpDibuixa() {
  const box = $('#rp-scroll'); if (!box) return;
  const f = S.fitxers.find((x) => x.id === RP.planol); if (!f) return;
  const torn = ++rpTorn, viu = () => torn === rpTorn && box.isConnected;
  let x; try { x = await rpObreFitxer(f); } catch (e) { if (viu()) box.innerHTML = '<div class="empty"><b>No s\'ha pogut obrir el plànol</b>Comprova la connexió i torna-ho a provar.</div>'; return; }
  if (!viu()) return;
  RP.pag = Math.min(Math.max(1, RP.pag), x.n);
  const pg = $('#rp-pags'); if (pg && x.n > 1) pg.innerHTML = `<button class="btn sm" type="button" data-act="rpPag" data-v="-1" aria-label="Pàgina anterior" ${RP.pag === 1 ? 'disabled' : ''}>‹</button><span class="code">${RP.pag} / ${x.n}</span><button class="btn sm" type="button" data-act="rpPag" data-v="1" aria-label="Pàgina següent" ${RP.pag === x.n ? 'disabled' : ''}>›</button>`;
  const w = Math.round(box.clientWidth * RP.zoom), px = Math.round(w * Math.min(window.devicePixelRatio || 1, 2)), lk = [RD.k, RP.pag, px].join('|');
  let c = RD.llenc;
  if (RD.lk !== lk || !c) { try { c = await rpLlenc(x, RP.pag, px); } catch (e) { return; } if (!viu()) return; RD.llenc = c; RD.lk = lk; }
  const full = document.createElement('div'); full.className = 'rp-full'; full.id = 'rp-full'; full.style.width = w + 'px'; full.style.height = Math.round(w * c.height / c.width) + 'px';
  full.append(c);
  rpFiltra(RP.obra).filter((r) => rpSituat(r) && r.planolId === f.id && (+r.pag || 1) === RP.pag).forEach((r) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = `rp-pin t-${TONE[r.estat]}${r.auto ? ' auto' : ''}`; b.dataset.act = 'rpObre'; b.dataset.id = r.id; b.style.left = r.x * 100 + '%'; b.style.top = r.y * 100 + '%'; b.textContent = r.num;
    b.setAttribute('aria-label', `Repàs ${r.num}: ${r.titol}, ${r.estat}`); b.title = r.titol; full.append(b);
  });
  const sx = RP.sx, sy = RP.sy; box.replaceChildren(full); box.scrollLeft = sx * box.scrollWidth; box.scrollTop = sy * box.scrollHeight;
  box.onscroll = () => { RP.sx = box.scrollLeft / box.scrollWidth; RP.sy = box.scrollTop / box.scrollHeight; };
}
const _paintRp = paint;
paint = function () { _paintRp(); rpDibuixa(); };
let rpAmple = 0;
window.addEventListener('resize', () => { const b = $('#rp-scroll'); if (b && b.clientWidth !== rpAmple) { rpAmple = b.clientWidth; rpDibuixa(); } });
function rpZoom(k) {
  const b = $('#rp-scroll'), z = Math.min(8, Math.max(1, RP.zoom * (k > 0 ? 1.4 : 1 / 1.4))); if (!b || z === RP.zoom) return;
  // Manté el mateix centre del plànol.
  const cx = (b.scrollLeft + b.clientWidth / 2) / b.scrollWidth, cy = (b.scrollTop + b.clientHeight / 2) / b.scrollHeight, q = z / RP.zoom;
  RP.sx = Math.max(0, cx - b.clientWidth / 2 / (b.scrollWidth * q)); RP.sy = Math.max(0, cy - b.clientHeight / 2 / (b.scrollHeight * q)); RP.zoom = z; rpDibuixa();
}

/* ---------- Fitxa ---------- */
const rpIdFoto = (t) => (RP.d ? RP.d[t] : []);
function rpObre(id, pos) {
  const r = id ? S.repassos.find((x) => x.id === id) : null; if (id && !r) return;
  const d = RP.d = r ? { ...r, fotos: (r.fotos || []).slice(), fotosFet: (r.fotosFet || []).slice() } : { obraId: RP.obra, estat: 'Obert', titol: '', lloc: '', industrial: RP.ind && RP.ind !== '-' ? RP.ind : '', termini: addDays(7), notes: '', fotos: [], fotosFet: [], ...pos };
  RP.pujant = 0;
  const ro = CANWRITE ? '' : 'disabled', f = rpSituat(d) ? S.fitxers.find((x) => x.id === d.planolId) : null, nv = f ? (f.versions || []).length : 0;
  drawer(r ? `Repàs ${r.num}` : 'Nou repàs', `<div class="rp-mini" id="rp-mini"></div>
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:-6px"><span class="small" style="flex:1;min-width:140px">${esc(f ? rpNomPl(f) : rpSituat(d) ? 'El plànol ja no hi és' : 'Encara no és al plànol')}${f && d.auto ? '<br><span style="color:var(--warn)">Situat sol a partir de l\'acta. Comprova\'n el punt.</span>' : ''}${f && nv > (+d.v || 1) ? `<br><span style="color:var(--warn)">Marcat a la versió ${+d.v || 1} del plànol; ara hi ha la ${nv}.</span>` : ''}</span>${r && CANWRITE && f && d.auto ? '<button class="btn sm" type="button" data-act="rpBe">El punt és correcte</button>' : ''}${r && CANWRITE && (f || rpPlanols(d.obraId).length) ? `<button class="btn sm" type="button" data-act="rpMou">${f ? 'Canvia la posició' : 'Situa'}</button>` : ''}</div>
  ${r && r.actaId && typeof acRef === 'function' ? acRef(r) : ''}
  <form id="rp-frm" class="fgrid" novalidate>
    <div class="fld w"><label for="rp-titol">Què cal repassar *</label><input id="rp-titol" name="titol" value="${esc(d.titol)}" autocomplete="off" ${ro}></div>
    <div class="fld"><label for="rp-lloc">Lloc</label><input id="rp-lloc" name="lloc" value="${esc(d.lloc || '')}" placeholder="Planta 2, bany" autocomplete="off" ${ro}></div>
    <div class="fld"><label for="rp-termini">Termini</label><input id="rp-termini" name="termini" type="date" value="${esc(d.termini || '')}" ${ro}></div>
    <div class="fld w"><label for="rp-industrial">Industrial responsable</label><input id="rp-industrial" name="industrial" list="rp-inds" value="${esc(d.industrial || '')}" autocomplete="off" ${ro}><datalist id="rp-inds">${rpIndustrials(d.obraId).map((i) => `<option value="${esc(i)}">`).join('')}</datalist></div>
    ${r ? `<div class="fld w"><label>Estat</label><div class="seg rp-seg" id="rp-seg">${RP_ESTATS.map((e) => `<button type="button" class="${d.estat === e ? 'on' : ''}" aria-pressed="${d.estat === e}" data-act="rpEstat" data-v="${e}" ${ro}>${e}</button>`).join('')}</div></div>` : ''}
    <div class="fld w"><label for="rp-notes">Notes</label><textarea id="rp-notes" name="notes" ${ro}>${esc(d.notes || '')}</textarea></div></form>
  <div id="rp-fotos" style="display:flex;flex-direction:column;gap:14px"></div>
  ${r ? `<div class="small">${(r.hist || []).map((h) => `${esc(h.t)} · ${esc(h.qui || '—')} · ${fmtDT(h.d)}`).join('<br>')}</div>` : ''}`,
  CANWRITE ? `${r ? '<button class="btn danger" type="button" data-act="rpDel">Elimina</button>' : ''}<span class="sp"></span><button class="btn" type="button" data-act="close">Cancel·la</button><button class="btn pri" type="button" data-act="rpDesa">${r ? 'Desa els canvis' : 'Crea el repàs'}</button>` : '<span class="sp"></span><button class="btn" data-act="close">Tanca</button>');
  rpFotos(); rpMini(d, f);
}
function rpFotos() {
  const h = $('#rp-fotos'); if (!h || !RP.d) return;
  const bloc = (t, l) => { const ids = rpIdFoto(t); return `<div><div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><b style="flex:1">${l}</b>${CANWRITE && ASSETS ? `<label class="btn sm" for="rp-f-${t}">Afegeix fotos</label><input type="file" id="rp-f-${t}" data-rpf="${t}" accept="image/*" multiple hidden>` : ''}</div>
    ${ids.length ? `<div class="rp-fotos">${ids.map((id, i) => `<div class="rp-foto"><button type="button" data-act="veuDoc" data-id="${esc(id)}" aria-label="Veure la foto ${i + 1}"><img alt="" data-rpimg="${esc(id)}"></button>${CANWRITE ? `<button type="button" class="treu" data-act="rpTreu" data-t="${t}" data-i="${i}" aria-label="Treu la foto ${i + 1}">×</button>` : ''}</div>`).join('')}</div>` : '<div class="small">Sense fotos.</div>'}</div>`; };
  h.innerHTML = bloc('fotos', 'Fotos del repàs') + (RP.d.id ? bloc('fotosFet', 'Fotos un cop fet') : '') + (RP.pujant ? `<div class="small" role="status">Pujant ${RP.pujant} foto${RP.pujant > 1 ? 's' : ''}…</div>` : '');
  h.querySelectorAll('[data-rpimg]').forEach(async (im) => { const u = await rpUrl(im.dataset.rpimg); if (u) im.src = u; });
}
const RU = new Map();
async function rpUrl(fid) {
  if (RU.has(fid)) return RU.get(fid);
  const f = S.fitxers.find((x) => x.id === fid), v = f && curVer(f); if (!v || !v.asset) return '';
  try { const b = await window.ObradorBaixa(v.asset), u = URL.createObjectURL(b.type === v.tipus ? b : new Blob([b], { type: v.tipus })); RU.set(fid, u); return u; } catch (e) { return ''; }
}
/* Retall del plànol al voltant del punt */
async function rpRetall(d, f, W, H, ample = 0.3) {
  const v = curVer(f), propi = RD.k === f.id + '|' + v.asset && RD.cua, x = await (propi || rpLlegeix(f, v));
  try {
    const big = await rpLlenc(x, +d.pag || 1, Math.round(W / ample)), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), e = Math.max(W / (big.width * ample), H / big.height), w = W / e, h = H / e;
    const px = d.x * big.width, py = d.y * big.height, sx = Math.max(0, Math.min(big.width - w, px - w / 2)), sy = Math.max(0, Math.min(big.height - h, py - h / 2));
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(big, sx, sy, w, h, 0, 0, W, H);
    rpPunt(g, (px - sx) * e, (py - sy) * e, d, Math.round(H / 11)); return c;
  } finally { if (!propi && x.doc) x.doc.destroy(); }
}
const RP_COL = { Obert: '#B53A2E', 'Per comprovar': '#9A6210', Tancat: '#2D7A4C' };
function rpPunt(g, x, y, d, r) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = RP_COL[d.estat] || RP_COL.Obert; g.fill(); g.lineWidth = Math.max(2, r / 7); g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = `700 ${Math.round(r * (String(d.num || '').length > 2 ? 0.85 : 1.1))}px "IBM Plex Sans",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(d.num || '+'), x, y + r * 0.06);
}
async function rpMini(d, f) {
  const m = $('#rp-mini'); if (!m) return; if (!f) { m.hidden = true; return; }
  try { const c = await rpRetall(d, f, Math.round(m.clientWidth * 2), Math.round(m.clientHeight * 2)); if (m.isConnected) m.replaceChildren(c); } catch (e) { m.hidden = true; }
}
/* Les fotos del mòbil es redueixen a 2.000 px abans de pujar-les */
async function rpRedueix(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('foto'))), 'image/jpeg', 0.85));
}
async function rpPujaFotos(t, fl) {
  const d = RP.d; RP.pujant += fl.length; rpFotos();
  for (const file of fl) {
    try {
      const b = await rpRedueix(file), r = await ASSETS.upload(b, { type: 'image/jpeg' }), fid = newId('f'), nom = `Repàs ${d.num ? d.num + ' ' : ''}${today()} · ${file.name.replace(/\.[^.]+$/, '')}.jpg`;
      await save('fitxers', fid, { nom, owner: d.obraId, carpeta: CARP_OBRA[5], etiquetes: 'repassos', versions: [{ asset: r.id, nom, mida: r.sizeBytes, tipus: 'image/jpeg', data: new Date().toISOString(), per: (ME && ME.id) || null }] });
      d[t].push(fid);
    } catch (e) { toast(`No s'ha pogut pujar «${file.name}».`); }
    if (RP.d === d) { RP.pujant--; rpFotos(); }
  }
}
async function rpDesa() {
  const fm = $('#rp-frm'), d = RP.d; if (!fm || !d) return;
  if (RP.pujant) { toast('Espera que acabin de pujar les fotos.'); return; }
  const o = { ...d }; ['titol', 'lloc', 'industrial', 'termini', 'notes'].forEach((k) => { o[k] = fm.elements[k].value.trim(); });
  if (!o.titol) { toast('Escriu què cal repassar.'); $('#rp-titol').focus(); return; }
  const vell = d.id ? S.repassos.find((x) => x.id === d.id) : null, id = d.id || newId('rp'); delete o.id;
  const ara = new Date().toISOString(), h = (vell && vell.hist || []).slice();
  if (!vell) { o.num = Math.max(0, ...rpDe(o.obraId).map((r) => +r.num || 0)) + 1; h.push({ d: ara, qui: rpNom(), t: 'Creat' }); }
  else if (vell.estat !== o.estat) h.push({ d: ara, qui: rpNom(), t: o.estat === 'Tancat' ? 'Tancat' : o.estat === 'Obert' ? 'Tornat a obrir' : 'Per comprovar' });
  o.hist = h;
  const b = document.querySelector('[data-act="rpDesa"]'); b.disabled = true;
  try { await save('repassos', id, o); } catch (e) { b.disabled = false; return; }
  logA(vell ? (vell.estat !== o.estat ? `Repàs ${o.num} de ${obraTxt(o.obraId)} → ${o.estat}` : `Actualitzat el repàs ${o.num} de ${obraTxt(o.obraId)}`) : `Nou repàs ${o.num} a ${obraTxt(o.obraId)}: ${o.titol}`);
  RP.d = null; closeDrawer(); toast(vell ? 'Canvis desats.' : `Repàs ${o.num} creat.`);
}
async function rpToca(e) {
  const full = $('#rp-full'), q = full.getBoundingClientRect(), f = S.fitxers.find((x) => x.id === RP.planol), m = RP.marca;
  const pos = { planolId: RP.planol, pag: RP.pag, v: (f.versions || []).length || 1, x: +Math.min(1, Math.max(0, (e.clientX - q.left) / q.width)).toFixed(5), y: +Math.min(1, Math.max(0, (e.clientY - q.top) / q.height)).toFixed(5) };
  RP.marca = null;
  if (!m.id) { paint(); rpObre(null, pos); return; }
  const r = S.repassos.find((x) => x.id === m.id); if (!r) { paint(); return; }
  const { id, ...rest } = r; try { await save('repassos', id, { ...rest, ...pos, auto: false }); toast(`Repàs ${r.num}: posició desada.`); } catch (x) { /* ja s'ha avisat */ } paint();
}

/* ---------- PDF per industrial: només els oberts, perquè els «per comprovar» l'industrial ja els ha fet ---------- */
function rpTriaPdf() {
  const p = rpDe(RP.obra).filter((r) => r.estat === 'Obert'), pend = rpDe(RP.obra).some((r) => r.estat !== 'Tancat'), g = {}; p.forEach((r) => { const k = r.industrial || ''; g[k] = (g[k] || 0) + 1; });
  const ks = Object.keys(g).sort((a, b) => (!a) - (!b) || a.localeCompare(b, 'ca'));
  drawer('PDF per industrial', `${ks.length ? `<ul class="vers">${ks.map((k) => `<li><div class="tx"><b>${esc(k || 'Sense industrial')}</b><br><span class="small">${g[k]} ${g[k] > 1 ? 'repassos oberts' : 'repàs obert'}</span></div><button class="btn sm" type="button" data-act="rpFesPdf" data-v="${esc(k)}">Genera el PDF</button></li>`).join('')}</ul>` : '<div class="empty">No hi ha cap repàs obert.</div>'}${pend ? '<div><button class="btn" type="button" data-act="rpFesPdf" data-tots="1">Tots els pendents en un sol PDF</button></div>' : ''}`, '<span class="sp"></span><button class="btn" data-act="close">Tanca</button>');
}
async function rpImg(src, max) { const i = await new Promise((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = no; x.src = src; }); const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; }
async function rpPdf(ind, tots) {
  const J = await jsPdf(), oid = RP.obra, o = obra(oid) || {}, e = cfgEmp(), l = rpDe(oid).filter((r) => (tots ? r.estat !== 'Tancat' : r.estat === 'Obert' && (r.industrial || '') === ind));
  const doc = new J({ unit: 'mm', format: 'a4', compress: true }), W = 210, MX = 14, neg = (b) => doc.setFont('helvetica', b ? 'bold' : 'normal');
  let logo = null; if (e.logo) { try { logo = await rpImg(e.logo, 560); } catch (x) { /* sense logotip */ } }
  if (logo) { const h = Math.min(16, 40 * logo.height / logo.width); doc.addImage(logo.toDataURL('image/png'), 'PNG', MX, 12, h * logo.width / logo.height, h); } else { neg(1); doc.setFontSize(12).text(pdfT(e.nom || ''), MX, 19); }
  neg(1); doc.setFontSize(16).text('Llista de repassos', MX, 40); doc.setFontSize(10);
  neg(0); let y = 47; [['Obra', [o.codi, o.nom].filter(Boolean).join(' · ')], ['Industrial', tots ? 'Tots' : ind || 'Sense industrial'], ['Data', fmtD(today())], ['Repassos', String(l.length)]].forEach(([a, b]) => { neg(1); doc.text(a, MX, y); neg(0); const t = doc.splitTextToSize(pdfT(b), 150); doc.text(t, MX + 24, y); y += 5 * t.length; });
  y += 5;
  // Una fitxa per repàs: retall del plànol, dades i fins a dues fotos
  const ALT = 52;
  for (const r of l) {
    if (y + ALT > 282) { doc.addPage(); y = 16; }
    doc.setDrawColor(200).setLineWidth(0.2).line(MX, y, W - MX, y); const f = rpSituat(r) && S.fitxers.find((x) => x.id === r.planolId); let x = MX;
    if (f) { try { const c = await rpRetall(r, f, 720, 540); doc.addImage(c.toDataURL('image/jpeg', 0.85), 'JPEG', x, y + 4, 56, 42); doc.rect(x, y + 4, 56, 42); } catch (z) { /* plànol no disponible */ } }
    x += 61; const fs = (r.fotos || []).slice(0, 2), am = W - MX - x - (fs.length ? 38 : 0);
    neg(1); doc.setFontSize(11); let t = doc.splitTextToSize(pdfT(`${r.num}. ${r.titol}`), am).slice(0, 3), yy = y + 8; doc.text(t, x, yy); yy += t.length * 4.8 + 1; doc.setFontSize(9); neg(0);
    [r.lloc, f && `Plànol: ${rpNomPl(f)}`, tots && `Industrial: ${r.industrial || '—'} (${r.estat.toLowerCase()})`, `Termini: ${r.termini ? fmtD(r.termini) : '—'}${rpTard(r) ? ' (fora de termini)' : ''}`, r.notes].filter(Boolean).forEach((s) => { t = doc.splitTextToSize(pdfT(s), am); t = t.slice(0, Math.max(0, Math.floor((y + ALT - 3 - yy) / 4.2))); if (t.length) { doc.text(t, x, yy); yy += t.length * 4.2; } });
    let fy = y + 4; for (const id of fs) { const u = await rpUrl(id); if (!u) continue; try { const c = await rpImg(u, 700), k = Math.min(34 / c.width, 20.5 / c.height); doc.addImage(c.toDataURL('image/jpeg', 0.8), 'JPEG', W - MX - c.width * k, fy, c.width * k, c.height * k); fy += 21.5; } catch (z) { /* foto no disponible */ } }
    y += ALT;
  }
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7).setTextColor(110).text(`${i} / ${n}`, W - MX, 290, { align: 'right' }); doc.setTextColor(0); }
  return doc.output('blob');
}
const rpNomPdf = (ind, tots) => `Repassos ${[(obra(RP.obra) || {}).codi, tots ? 'tots' : ind || 'sense industrial', today()].filter(Boolean).join(' - ')}.pdf`.replace(/[\\/:*?"<>|]/g, ' ');

/* ---------- Accions ---------- */
document.addEventListener('click', async (e) => {
  if (RP.marca && e.target.closest('#rp-full')) { rpToca(e); return; }
  const a = e.target.closest('[data-act]'); if (!a || !/^rp[A-Z]/.test(a.dataset.act)) return; const t = a.dataset.act, v = a.dataset.v;
  if (t === 'rpVista') { RP.vista = v; RP.marca = null; paint(); }
  else if (t === 'rpNou') { if (!RP.planol) { toast('Afegeix primer un plànol.'); return; } RP.vista = 'planol'; RP.marca = {}; paint(); const s = $('#rp-scroll'); if (s) s.scrollIntoView({ block: 'nearest' }); }
  else if (t === 'rpNoMarca') { RP.marca = null; paint(); }
  else if (t === 'rpZoom') rpZoom(+v);
  else if (t === 'rpPag') { RP.pag += +v; RP.sx = RP.sy = 0; rpDibuixa(); }
  else if (t === 'rpObre') rpObre(a.dataset.id);
  else if (t === 'rpEstat') { RP.d.estat = v; document.querySelectorAll('#rp-seg button').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
  else if (t === 'rpTreu') { RP.d[a.dataset.t].splice(+a.dataset.i, 1); rpFotos(); }
  else if (t === 'rpMou' || t === 'rpSitua') { const d = t === 'rpMou' ? RP.d : S.repassos.find((x) => x.id === a.dataset.id); RP.marca = { id: d.id, titol: d.titol }; Object.assign(RP, { vista: 'planol', ...(d.planolId ? { planol: d.planolId, pag: +d.pag || 1 } : {}) }); closeDrawer(); paint(); const s = $('#rp-scroll'); if (s) s.scrollIntoView({ block: 'nearest' }); }
  else if (t === 'rpBe') { RP.d.auto = false; a.closest('div').querySelectorAll('span span').forEach((x) => { if (/acta/.test(x.textContent)) x.remove(); }); a.remove(); }
  else if (t === 'rpDesa') rpDesa();
  else if (t === 'rpDel') { if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma: elimina'; return; } const d = RP.d; try { await remove('repassos', d.id); } catch (x) { return; } logA(`Eliminat el repàs ${d.num} de ${obraTxt(d.obraId)}`); closeDrawer(); toast('Repàs eliminat.'); }
  else if (t === 'rpPdf') rpTriaPdf();
  else if (t === 'rpFesPdf') { const tots = !!a.dataset.tots; closeDrawer(); visor(rpNomPdf(v, tots), () => rpPdf(v || '', tots), { baixa: true }); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'rp-estat') { RP.estat = t.value; paint(); } else if (t.id === 'rp-ind') { RP.ind = t.value; paint(); }
  else if (t.id === 'rp-pl') { Object.assign(RP, { planol: t.value, pag: 1, zoom: 1, sx: 0, sy: 0 }); paint(); }
  else if (t.dataset.rpf) { const fl = [...t.files]; t.value = ''; if (fl.length) rpPujaFotos(t.dataset.rpf, fl); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'rp-q') { RP.q = e.target.value; paint(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && RP.marca) { RP.marca = null; paint(); } });
window.addEventListener('hashchange', () => { RP.marca = null; });
