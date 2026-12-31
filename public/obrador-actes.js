/* Actes d'obra i recordatoris: pestanya «Actes» de cada obra. S'hi adjunta l'acta (PDF, Word, text o imatge), es llegeix amb regles (obrador-actes-lectura.js)
   i en surt una proposta de repassos i recordatoris que algú revisa abans de desar res.
   Col·leccions noves: «actes» { obraId, num, data, assistents, temes, acords, autor, fitxers: [ids] } (les mateixes que fa servir la pantalla ASBUILT)
   i «recordatoris» { obraId, text, data, qui, estat: Pendent|Fet, notes, actaId, hist }. Els repassos d'una acta porten «actaId» i «deActa» (la frase original).
   L'encarregat veu els recordatoris, no les actes, i necessita sql/13_repassos.sql. */
['actes', 'recordatoris'].forEach((c) => { if (!COLS.includes(c)) { S[c] = []; COLS.push(c); } });
if (!M.actes) M.actes = { t: 'Actes de visita', s: 'acta', tit: 'num', camps: [
  { k: 'num', l: 'Acta núm.', tp: 'text', req: 1 }, { k: 'data', l: 'Data', tp: 'date', req: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1, w: 1 },
  { k: 'assistents', l: 'Assistents', tp: 'area', w: 1 }, { k: 'temes', l: 'Temes tractats', tp: 'area', w: 1 }, { k: 'acords', l: 'Ordres i acords', tp: 'area', w: 1 },
  { k: 'autor', l: 'Redactada per', tp: 'text' }], cols: ['num', 'data', 'temes', 'acords'] };
M.recordatoris = { t: "Recordatoris d'obra", s: 'recordatori', tit: 'text', camps: [
  { k: 'text', l: 'Què cal recordar', tp: 'text', req: 1, w: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1 }, { k: 'data', l: 'Per a quan', tp: 'date' }, { k: 'qui', l: 'Qui', tp: 'text' },
  { k: 'estat', l: 'Estat', tp: 'sel', o: ['Pendent', 'Fet'] }], cols: ['text', 'obraId', 'data', 'qui', 'estat'] };
TONE.Pendent = TONE.Pendent || 'warn'; TONE.Fet = 'ok';
(() => { const s = document.createElement('style'); s.textContent = `.ac-cos{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.ac-p{border:1px solid var(--line);border-left:4px solid var(--tone,var(--line));border-radius:6px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}.ac-p.t-neu{--tone:var(--line)}
.ac-p .seg{align-self:flex-start}.ac-p .orig{font-size:12.5px;color:var(--muted)}.ac-p input,.ac-p select{width:100%;border:1px solid var(--line);background:var(--bg);border-radius:5px;padding:7px 9px;min-width:0}.ac-p .g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.ac-p label{font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:3px}.ac-p label input,.ac-p label select{font-size:14px;color:var(--ink)}
.ac-l{display:flex;flex-direction:column;gap:10px}.ac-ck{width:20px;height:20px;flex:none;margin:0;accent-color:var(--accent);cursor:pointer}
@media (max-width:1080px){.ac-cos{grid-template-columns:minmax(0,1fr)}}`; document.head.append(s); })();

const AC = { d: null, r: null, fets: false, pag: new Map() };
const acPot = () => rolAra() !== 'encarregat';
const acDe = (oid) => S.actes.filter((a) => a.obraId === oid).sort((a, b) => String(b.data).localeCompare(String(a.data)));
const acFit = (id) => S.fitxers.find((f) => f.id === id && !f.paperera);
const acNom = (a) => `Acta ${a.num ? 'núm. ' + a.num : 'sense número'}${a.data ? ' · ' + fmtD(a.data) : ''}`;
/* Actes que ja són a Documents i encara no s'han llegit */
const acPer = (oid) => { const f = new Set(S.actes.flatMap((a) => a.fitxers || [])); return S.fitxers.filter((x) => x.owner === oid && !x.paperera && x.carpeta === CARP_OBRA[6] && !f.has(x.id) && curVer(x) && (/\bact[ae]s?\b/i.test(String(x.nom).replace(/[_-]/g, ' ')) || /\bacta\b/i.test(x.etiquetes || '')) && acTipus(x.nom)); };
const acTipus = (nom) => ({ pdf: 'pdf', docx: 'docx', txt: 'txt', png: 'img', jpg: 'img', jpeg: 'img', webp: 'img' })[fext(nom)] || '';
const rcDe = (oid) => S.recordatoris.filter((r) => r.obraId === oid).sort((a, b) => String(a.data || '9').localeCompare(String(b.data || '9')));
const rcTard = (r) => r.estat !== 'Fet' && r.data && r.data < today();
const rcMeus = () => { const jo = nomNorm(meuNom()); return S.recordatoris.filter((r) => r.estat !== 'Fet' && jo && nomNorm(r.qui) === jo).sort((a, b) => String(a.data || '9').localeCompare(String(b.data || '9'))); };
const acEquip = (oid) => { const o = obra(oid) || {}; return [...new Set(['cap', 'capProd', 'encObra', 'capGrup', 'capArea', 'admObra'].map((k) => String(o[k] || '').trim()).filter(Boolean).concat(meuNom() || []))]; };
/* D'on ve un repàs: s'ensenya a la seva fitxa */
function acRef(r) { const a = S.actes.find((x) => x.id === r.actaId), f = a && (a.fitxers || []).map(acFit).find(Boolean); return `<div class="small" style="display:flex;gap:8px;align-items:flex-start"><span style="flex:1">${a ? esc(acNom(a)) : "D'una acta"}${r.deActa ? `<br>«${esc(r.deActa)}»` : ''}</span>${f && acPot() ? `<button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(f.id)}">Veure l'acta</button>` : ''}</div>`; }

/* ---------- Pestanya ---------- */
const _obraAc = obraHtml;
obraHtml = function (id) {
  const h = _obraAc(id); if (!h.includes('data-v="repassos"')) return h;
  const n = rcDe(id).filter((r) => r.estat !== 'Fet').length + (acPot() ? acPer(id).length : 0), on = V.obraTab === 'actes';
  return h.replace(/(<button role="tab"[^>]*data-v="repassos">[\s\S]*?<\/button>)/, `$1<button role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" data-act="otab" data-v="actes">${acPot() ? 'Actes' : 'Recordatoris'}${n ? ` <span class="code">${n}</span>` : ''}</button>`);
};
const _listAc = listHtml;
listHtml = function (mk, fo) { return mk === 'actes' && fo ? acHtml(fo) : _listAc(mk, fo); };
const rcFila = (r, ambObra) => { const a = r.actaId && S.actes.find((x) => x.id === r.actaId); return `<li class="t-${r.estat === 'Fet' ? 'ok' : rcTard(r) ? 'bad' : 'info'}" tabindex="0" data-act="rcObre" data-id="${esc(r.id)}">${CANWRITE ? `<input type="checkbox" class="ac-ck" data-act="rcFet" data-id="${esc(r.id)}" aria-label="Fet: ${esc(r.text)}" ${r.estat === 'Fet' ? 'checked' : ''}>` : '<span class="dot"></span>'}<div class="tx"${r.estat === 'Fet' ? ' style="color:var(--muted)"' : ''}>${esc(r.text)}<small>${[r.data ? `<span style="${rcTard(r) ? 'color:var(--bad);font-weight:600' : ''}">${fmtD(r.data)}</span>` : 'Sense data', esc(r.qui || ''), ambObra ? obraLb(r.obraId) : a ? esc(acNom(a).split(' · ')[0]) : ''].filter(Boolean).join(' · ')}</small></div></li>`; };
function acHtml(oid) {
  const rs = rcDe(oid), pend = rs.filter((r) => r.estat !== 'Fet'), fets = rs.filter((r) => r.estat === 'Fet').reverse(), as = acDe(oid), per = acPer(oid);
  const rec = `<section class="panel"><h2>Recordatoris<span class="sp"></span>${CANWRITE ? '<button class="btn sm" type="button" data-act="rcNou">+ Recordatori</button>' : ''}</h2>${pend.length ? `<ul class="alist">${pend.map((r) => rcFila(r)).join('')}</ul>` : '<div class="empty">Cap recordatori pendent.</div>'}
    ${fets.length ? `<div style="padding:10px 16px;border-top:1px solid var(--line)"><button class="btn sm" type="button" data-act="rcFets">${AC.fets ? 'Amaga els fets' : `Mostra els fets (${fets.length})`}</button></div>${AC.fets ? `<ul class="alist">${fets.map((r) => rcFila(r)).join('')}</ul>` : ''}` : ''}</section>`;
  if (!acPot()) return rec;
  const n = (a) => { const p = S.repassos.filter((r) => r.actaId === a.id), c = S.recordatoris.filter((r) => r.actaId === a.id), q = (x, s, pl) => `${x} ${x === 1 ? s : pl}`; return `${q(p.length, 'repàs', 'repassos')} · ${q(c.length, 'recordatori', 'recordatoris')}`; };
  return `<div class="ac-cos">${rec}<section class="panel"><h2>Actes<span class="sp"></span>${CANWRITE && ASSETS ? '<label class="btn pri sm" for="ac-puja">Adjunta una acta</label><input type="file" id="ac-puja" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp" hidden>' : ''}</h2>
    ${per.length ? `<ul class="alist">${per.map((f) => `<li class="t-warn" style="cursor:default"><span class="dot"></span><div class="tx">${esc(f.nom)}<small>Sense llegir</small></div>${CANWRITE ? `<button class="btn sm" type="button" data-act="acLlegeix" data-id="${esc(f.id)}">Llegeix-la</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${as.length ? `<ul class="alist">${as.map((a) => `<li tabindex="0" data-act="acObre" data-id="${esc(a.id)}"><span class="dot t-ok"></span><div class="tx">${esc(acNom(a))}<small>${n(a)}</small></div></li>`).join('')}</ul>` : per.length ? '' : '<div class="empty">Encara no hi ha cap acta.</div>'}</section></div>`;
}

/* ---------- Adjuntar i llegir ---------- */
async function acPuja(file, oid) {
  const tp = acTipus(file.name); if (!tp) { toast(/\.doc$/i.test(file.name) ? 'Els .doc antics no es poden llegir. Desa-la com a .docx o PDF.' : 'Format no admès. Ha de ser PDF, Word (.docx), text o imatge.'); return; }
  if (file.size > 20 * 1048576) { toast(`«${file.name}» supera el límit de 20 MB.`); return; }
  toast(`Pujant ${file.name}…`); const type = OKT[fext(file.name)] || 'application/octet-stream', id = newId('f');
  try { const r = await ASSETS.upload(file, { type }); await save('fitxers', id, { nom: file.name, owner: oid, carpeta: CARP_OBRA[6], etiquetes: 'acta', versions: [{ asset: r.id, nom: file.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null }] }); }
  catch (e) { toast(`No s'ha pogut pujar «${file.name}».`); return; }
  acLlegeix(id);
}
async function acLinies(f, avisa) {
  const v = curVer(f), tp = acTipus(f.nom), b0 = await baixaDoc(v.asset), text = (t) => t.split(/\r?\n/).map((s, y) => ({ text: s, cel: s.split('\t').map((c, i) => ({ s: c, x: i * 100, w: 90 })), y, pg: 1 })).filter((l) => l.text.trim());
  if (tp === 'txt') return text(await b0.text());
  if (tp === 'docx') {
    const z = await (await carregaZip()).loadAsync(b0), x = new DOMParser().parseFromString(await z.file('word/document.xml').async('string'), 'application/xml'), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', out = [];
    const txt = (p) => [...p.getElementsByTagNameNS(W, '*')].map((n) => (n.localName === 't' ? n.textContent : n.localName === 'tab' && n.parentNode.localName === 'r' ? ' ' : n.localName === 'br' ? ' ' : '')).join('').trim();
    const passa = (n) => [...n.children].forEach((c) => {
      if (c.localName === 'p') { const t = txt(c); if (t) { const s = (c.getElementsByTagNameNS(W, 'numPr').length ? '• ' : '') + t; out.push({ text: s, cel: [{ s, x: 0, w: 400 }], pg: 1 }); } }
      else if (c.localName === 'tbl') [...c.children].filter((r) => r.localName === 'tr').forEach((r) => { const cel = [...r.children].filter((q) => q.localName === 'tc').map((q, i) => ({ s: [...q.getElementsByTagNameNS(W, 'p')].map(txt).filter(Boolean).join(' '), x: i * 100, w: 90 })).filter((q) => q.s); if (cel.length) out.push({ text: cel.map((q) => q.s).join('  '), cel, pg: 1 }); });
      else if (['sdt', 'sdtContent'].includes(c.localName)) passa(c);
    });
    passa(x.getElementsByTagNameNS(W, 'body')[0]); return out;
  }
  return (await ObradorLectura.linies(b0.type ? b0 : new Blob([b0], { type: v.tipus || (tp === 'pdf' ? 'application/pdf' : 'image/jpeg') }), avisa, { totes: true })).linies;
}
/* Rètols dels plànols de l'obra, per saber on és cada lloc. Es recorden mentre no canviï el plànol. */
async function acPagines(oid) {
  const out = [];
  for (const f of rpPlanols(oid).filter((x) => rpTipus(x) === 'pdf' && !RP_TEXT.test(x.nom)).slice(0, 12)) {
    const k = f.id + '|' + curVer(f).asset; if (AC.pag.has(k)) { out.push(...AC.pag.get(k)); continue; }
    try { const doc = await ObradorLectura.obrePdf(await baixaDoc(curVer(f).asset)), l = []; for (let i = 1; i <= Math.min(doc.numPages, 20); i++) l.push({ planolId: f.id, v: (f.versions || []).length || 1, pag: i, nom: f.nom, unica: doc.numPages === 1, r: await ObradorActes.retols(await doc.getPage(i)) }); doc.destroy(); AC.pag.set(k, l); out.push(...l); } catch (e) { /* un plànol que no s'obre no atura la lectura */ }
  }
  return out;
}
async function acLlegeix(fid) {
  const f = acFit(fid); if (!f) return; const oid = f.owner, st = (t) => { const n = $('#ac-st'); if (n) n.textContent = t; };
  drawer('Llegint l\'acta', `<div class="loading" id="ac-st" role="status">Llegint ${esc(f.nom)}…</div>`, '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button>');
  let ls, pags = [];
  try { ls = await acLinies(f, st); st('Buscant els llocs als plànols…'); pags = await acPagines(oid); } catch (e) { if ($('#ac-st')) { closeDrawer(); toast("No s'ha pogut llegir l'acta. El fitxer queda desat; ho pots tornar a provar."); } return; }
  if (!$('#ac-st')) return; // s'ha cancel·lat
  const r = ObradorActes.llegeix(ls, { noms: rpIndustrials(oid), avui: today() }), o = obra(oid) || {}, jo = meuNom();
  const vp = rpDe(oid).filter((x) => x.estat !== 'Tancat'), vr = rcDe(oid).filter((x) => x.estat !== 'Fet');
  const its = r.items.map((i) => {
    const t = net0(i.text + ' ' + (i.resp || '')), qui = /encarregat|encargad/.test(t) && o.encObra ? o.encObra : /cap de produccio|jefe de produccion/.test(t) && o.capProd ? o.capProd : o.cap || o.capProd || jo;
    const ja = [...vp.map((x) => [x.deActa || x.titol, `Repàs ${x.num}`, x.lloc]), ...vr.map((x) => [x.deActa || x.text, 'Recordatori'])].find(([x, , ll]) => !(i.L && ObradorActes.altreLloc(i.L, ObradorActes.lloc([x, ll].filter(Boolean).join('. ')))) && Math.max(ObradorActes.semblant(x, i.text), ObradorActes.semblant(x, i.titol)) >= 0.6);
    return { ...i, prop: i.tipus, tipus: ja ? 'no' : i.tipus, ja: ja ? ja[1] : '', qui, pos: ObradorActes.situa(i.L, pags) };
  });
  AC.d = { oid, fid, nom: f.nom, num: r.num, data: r.data || today(), assistents: r.assistents, its, buit: !ls.length, altres: false }; acRevisa();
}
const net0 = (s) => normC(s);

/* ---------- Revisió abans de desar ---------- */
const AC_T = [['repas', 'Repàs'], ['record', 'Recordatori'], ['no', 'No cal']];
function acRevisa() {
  const d = AC.d, n = (t) => d.its.filter((i) => i.tipus === t).length, vis = d.its.filter((i) => i.prop !== 'no'), alt = d.its.filter((i) => i.prop === 'no');
  const m = Math.max(0, ...acDe(d.oid).map((a) => +a.num || 0)), rep = d.num && acDe(d.oid).find((a) => String(a.num) === String(d.num));
  drawer('Revisa el que diu l\'acta', `<div class="fgrid"><div class="fld"><label for="ac-num">Acta núm.</label><input id="ac-num" value="${esc(d.num || String(m + 1))}" autocomplete="off"></div><div class="fld"><label for="ac-data">Data</label><input id="ac-data" type="date" value="${esc(d.data)}"></div></div>
  <div style="display:flex;gap:8px;align-items:center"><span class="small" style="flex:1">${esc(d.nom)}${rep ? `<br><span style="color:var(--warn)">Ja hi ha una acta amb el número ${esc(d.num)}.</span>` : ''}</span><button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(d.fid)}">Veure l'acta</button></div>
  <div class="ac-l" id="ac-l">${vis.length ? vis.map(acFitxa).join('') : `<div class="empty"><b>${d.buit ? "No s'hi ha trobat text" : "No s'hi ha trobat cap repàs ni recordatori"}</b></div>`}
  ${alt.length ? `<button class="btn sm" type="button" data-act="acAltres" style="align-self:flex-start">${d.altres ? 'Amaga la resta de punts' : `Resta de punts de l'acta (${alt.length})`}</button>${d.altres ? alt.map(acFitxa).join('') : ''}` : ''}</div>`,
  `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" type="button" data-act="acDesa" id="ac-ok"></button>`);
  acCompta();
}
function acCompta() { const b = $('#ac-ok'), n = (t) => AC.d.its.filter((i) => i.tipus === t).length, a = n('repas'), c = n('record'); if (b) b.textContent = a + c ? `Crea ${[a && `${a} ${a === 1 ? 'repàs' : 'repassos'}`, c && `${c} ${c === 1 ? 'recordatori' : 'recordatoris'}`].filter(Boolean).join(' i ')}` : "Desa l'acta"; }
function acFitxa(i) {
  const k = AC.d.its.indexOf(i), c = (l, f, x = '') => `<label>${l}<input data-aci="${k}" data-f="${f}" value="${esc(i[f] || '')}" autocomplete="off" ${x}></label>`, p = i.pos, f = p && acFit(p.planolId), pg = f ? `${rpNomPl(f)}${p.pag > 1 ? `, pàg. ${p.pag}` : ''}` : '';
  return `<div class="ac-p t-${{ repas: 'bad', record: 'info', no: 'neu' }[i.tipus]}" id="ac-i${k}"><div class="seg" role="group" aria-label="Què és">${AC_T.map(([v, t]) => `<button type="button" class="${i.tipus === v ? 'on' : ''}" aria-pressed="${i.tipus === v}" data-act="acTipusIt" data-i="${k}" data-v="${v}">${t}</button>`).join('')}</div>
  ${i.ja ? `<div class="small" style="color:var(--warn)">Ja hi és: ${esc(i.ja)}</div>` : ''}
  ${i.tipus === 'no' ? '' : `<input data-aci="${k}" data-f="titol" value="${esc(i.titol)}" aria-label="Text" autocomplete="off">${i.tipus === 'repas' ? `<div class="g">${c('Industrial', 'industrial', 'list="ac-inds"')}${c('Termini', 'data', 'type="date"')}</div>${c('Lloc', 'lloc')}<div class="small">${p && p.x != null ? `<span style="color:var(--ok);font-weight:600">Situat al plànol</span> · ${esc(pg)}` : `<span style="color:var(--warn);font-weight:600">Per situar</span>${pg ? ' · ' + esc(pg) : ''}`}</div>`
    : `<div class="g"><label>Qui<select data-aci="${k}" data-f="qui">${[...new Set([...acEquip(AC.d.oid), i.qui].filter(Boolean))].map((n) => `<option ${n === i.qui ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>${c('Per a quan', 'data', 'type="date"')}</div>`}`}
  ${i.tipus === 'no' || net0(i.text).replace(/\W/g, '') !== net0(i.titol).replace(/\W/g, '') ? `<div class="orig">«${esc(i.text)}»</div>` : ''}${k === 0 ? `<datalist id="ac-inds">${rpIndustrials(AC.d.oid).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</div>`;
}
async function acDesa(b) {
  const d = AC.d, num = $('#ac-num').value.trim(), data = $('#ac-data').value; if (!num || !data) { toast('Posa el número i la data de l\'acta.'); return; }
  const tria = d.its.filter((i) => i.tipus !== 'no'); if (tria.some((i) => !i.titol.trim())) { toast('Hi ha un punt sense text.'); return; }
  b.disabled = true; const aid = d.aid || newId('ac'), ara = new Date().toISOString(), hist = [{ d: ara, qui: rpNom(), t: `Creat des de l'acta ${num}` }]; let q = Math.max(0, ...rpDe(d.oid).map((r) => +r.num || 0));
  try {
    // L'acta va al final: si alguna cosa falla, la pantalla continua oberta i només es desa el que faltava
    for (const i of tria) {
      if (i.fet) continue;
      if (i.tipus === 'repas') { const p = i.pos || {}; await save('repassos', newId('rp'), { obraId: d.oid, num: ++q, titol: i.titol.trim(), lloc: i.lloc || '', industrial: i.industrial || '', termini: i.data || '', estat: 'Obert', planolId: p.planolId || '', pag: p.pag || 1, v: p.planolId ? ((acFit(p.planolId) || {}).versions || []).length || 1 : 1, x: p.x == null ? null : p.x, y: p.y == null ? null : p.y, auto: p.x != null, fotos: [], fotosFet: [], notes: '', actaId: aid, deActa: i.text, hist }); }
      else await save('recordatoris', newId('rc'), { obraId: d.oid, text: i.titol.trim(), data: i.data || '', qui: i.qui || '', estat: 'Pendent', notes: '', actaId: aid, deActa: i.text, hist });
      i.fet = true; d.aid = aid;
    }
    await save('actes', aid, { obraId: d.oid, num, data, assistents: d.assistents, temes: d.its.map((i) => i.text).join('\n').slice(0, 6000), acords: tria.map((i) => i.titol).join('\n'), autor: '', fitxers: [d.fid] });
  } catch (e) { b.disabled = false; return; }
  const a = tria.filter((i) => i.tipus === 'repas'), per = a.filter((i) => !(i.pos && i.pos.x != null)).length; logA(`Acta ${num} de ${obraTxt(d.oid)}: ${a.length} repassos i ${tria.length - a.length} recordatoris`);
  AC.d = null; closeDrawer(); toast(`Acta ${num} desada.${per ? ` ${per === 1 ? 'Queda 1 repàs' : `Queden ${per} repassos`} per situar al plànol.` : ''}`);
}

/* ---------- Fitxes ---------- */
function acObre(id) {
  const a = S.actes.find((x) => x.id === id); if (!a) return; const rs = rpDe(a.obraId).filter((r) => r.actaId === id), cs = rcDe(a.obraId).filter((r) => r.actaId === id), fs = (a.fitxers || []).map(acFit).filter(Boolean);
  drawer(acNom(a), `${fs.length ? `<ul class="vers">${fs.map((f) => `<li>${ficon(f.nom)}<div class="tx">${esc(f.nom)}</div><button class="btn sm" type="button" data-act="veuDoc" data-id="${esc(f.id)}">Veure</button></li>`).join('')}</ul>` : ''}
  ${a.assistents ? `<div><b>Assistents</b><div class="small" style="white-space:pre-line">${esc(a.assistents)}</div></div>` : ''}
  ${rs.length ? `<div><b>Repassos</b><ul class="alist" style="border:1px solid var(--line);border-radius:6px;margin-top:6px">${rs.map((r) => `<li tabindex="0" data-act="acRepas" data-id="${esc(r.id)}" class="t-${TONE[r.estat]}"><span class="rp-n">${esc(r.num)}</span><div class="tx">${esc(r.titol)}<small>${esc(r.estat)}${r.industrial ? ' · ' + esc(r.industrial) : ''}${rpSituat(r) ? '' : ' · Per situar'}</small></div></li>`).join('')}</ul></div>` : ''}
  ${cs.length ? `<div><b>Recordatoris</b><ul class="alist" style="border:1px solid var(--line);border-radius:6px;margin-top:6px">${cs.map((r) => rcFila(r)).join('')}</ul></div>` : ''}`,
  `${CANWRITE ? `<button class="btn danger" type="button" data-act="acDel" data-id="${esc(id)}">Elimina</button>` : ''}<span class="sp"></span><button class="btn" data-act="close">Tanca</button>`);
}
function rcObre(id, oid) {
  const r = id && S.recordatoris.find((x) => x.id === id); if (id && !r) return; const d = AC.r = r ? { ...r } : { obraId: oid, text: '', data: addDays(7), qui: meuNom(), estat: 'Pendent', notes: '' }, ro = CANWRITE ? '' : 'disabled';
  drawer(r ? 'Recordatori' : 'Nou recordatori', `${r && r.actaId ? acRef(r) : ''}<form id="rc-frm" class="fgrid" novalidate><div class="fld w"><label for="rc-text">Què cal recordar *</label><input id="rc-text" name="text" value="${esc(d.text)}" autocomplete="off" ${ro}></div>
    <div class="fld"><label for="rc-qui">Qui</label><select id="rc-qui" name="qui" ${ro}>${[...new Set([...acEquip(d.obraId), d.qui].filter(Boolean))].map((n) => `<option ${n === d.qui ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div><div class="fld"><label for="rc-data">Per a quan</label><input id="rc-data" name="data" type="date" value="${esc(d.data || '')}" ${ro}></div>
    <div class="fld w"><label for="rc-notes">Notes</label><textarea id="rc-notes" name="notes" ${ro}>${esc(d.notes || '')}</textarea></div></form>${r ? `<div class="small">${(r.hist || []).map((h) => `${esc(h.t)} · ${esc(h.qui || '—')} · ${fmtDT(h.d)}`).join('<br>')}</div>` : ''}`,
  CANWRITE ? `${r ? `<button class="btn danger" type="button" data-act="rcDel">Elimina</button>` : ''}<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" type="button" data-act="rcDesa">${r ? 'Desa els canvis' : 'Crea el recordatori'}</button>` : '<span class="sp"></span><button class="btn" data-act="close">Tanca</button>');
}
async function rcFet(id, fet) { const { id: _, ...r } = S.recordatoris.find((x) => x.id === id); await save('recordatoris', id, { ...r, estat: fet ? 'Fet' : 'Pendent', hist: [...(r.hist || []), { d: new Date().toISOString(), qui: rpNom(), t: fet ? 'Fet' : 'Tornat a obrir' }] }); }

/* ---------- Avisos: safata, tauler i fitxa de l'obra ---------- */
const rcAviat = (n) => rcMeus().filter((r) => r.data && r.data <= addDays(n));
const _cosAc = safataCos;
safataCos = function () { const m = esTecEst() ? [] : rcMeus(); return (m.length ? `<div class="sf-sec"><h2>Recordatoris d'obra<small>${m.length}</small></h2><section class="panel"><ul class="alist">${m.map((r) => rcFila(r, true)).join('')}</ul></section></div>` : '') + _cosAc(); };
const _compteAc = safataCompte;
safataCompte = function () { return _compteAc() + (['gerent', 'cap_area', 'administratiu', ...ROLS_PEU].includes(rolAra()) ? rcAviat(0).length : 0); };
const _avisosAc = admAvisosObra;
admAvisosObra = function (oid) { const av = _avisosAc(oid), t = rcDe(oid).filter(rcTard).length; if (t && !esAdm()) av.push(['bad', `${t} ${t === 1 ? "recordatori d'obra vençut" : "recordatoris d'obra vençuts"}`]); return av; };
const _dashAc = dashHtml;
dashHtml = function () {
  const h = _dashAc(), m = ROLS_TAULER.includes(rolAra()) && !esAdm() ? rcAviat(3) : []; if (!m.length) return h; const li = m.map((r) => rcFila(r, true)).join('');
  const re = /(<section class="panel"><h2>(?:Requereix atenció|Els teus missatges)[\s\S]*?<ul class="alist"[^>]*>)/; return re.test(h) ? h.replace(re, (x) => x + li) : h.replace(/(<div class="grid2[^"]*">)/, (x) => `${x}<section class="panel"><h2>Els teus missatges</h2><ul class="alist">${li}</ul></section>`);
};

/* ---------- Accions ---------- */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a || !/^(ac|rc)[A-Z]/.test(a.dataset.act)) return; const t = a.dataset.act, d = a.dataset;
  try {
    if (t === 'acLlegeix') acLlegeix(d.id);
    else if (t === 'acObre') acObre(d.id);
    else if (t === 'acRepas') { const r = S.repassos.find((x) => x.id === d.id); if (r) { RP.obra = r.obraId; rpObre(d.id); } }
    else if (t === 'acAltres') { const n = $('#ac-num').value, dt = $('#ac-data').value, b = $('#drawerHost .body'), y = b ? b.scrollTop : 0; Object.assign(AC.d, { num: n, data: dt, altres: !AC.d.altres }); acRevisa(); const c = $('#drawerHost .body'); if (c) c.scrollTop = y; }
    else if (t === 'acTipusIt') { const i = AC.d.its[+d.i]; i.tipus = d.v; $(`#ac-i${d.i}`).outerHTML = acFitxa(i); acCompta(); }
    else if (t === 'acDesa') acDesa(a);
    else if (t === 'acDel') { if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = "Confirma: elimina l'acta"; return; } const x = S.actes.find((y) => y.id === d.id); await remove('actes', d.id); logA(`Eliminada l'acta ${x.num} de ${obraTxt(x.obraId)}`); closeDrawer(); toast("Acta eliminada. Els repassos, els recordatoris i el fitxer s'han conservat."); }
    else if (t === 'rcNou') rcObre(null, rpObra());
    else if (t === 'rcObre') rcObre(d.id);
    else if (t === 'rcFet') await rcFet(d.id, a.checked);
    else if (t === 'rcFets') { AC.fets = !AC.fets; paint(); }
    else if (t === 'rcDel') { if (!a.classList.contains('arm')) { a.classList.add('arm'); a.textContent = 'Confirma: elimina'; return; } await remove('recordatoris', AC.r.id); closeDrawer(); toast('Recordatori eliminat.'); }
    else if (t === 'rcDesa') {
      const f = $('#rc-frm'), { id, ...o } = AC.r; ['text', 'qui', 'data', 'notes'].forEach((k) => { o[k] = f.elements[k].value.trim(); }); if (!o.text) { toast('Escriu què cal recordar.'); $('#rc-text').focus(); return; }
      if (!id) o.hist = [{ d: new Date().toISOString(), qui: rpNom(), t: 'Creat' }]; a.disabled = true; await save('recordatoris', id || newId('rc'), o); closeDrawer(); toast(id ? 'Canvis desats.' : 'Recordatori creat.');
    }
  } catch (x) { a.disabled = false; if (t === 'rcFet') paint(); /* save ja avisa */ }
});
document.addEventListener('input', (e) => { const d = e.target.dataset; if (d.aci != null && AC.d) AC.d.its[+d.aci][d.f] = e.target.value; });
document.addEventListener('change', (e) => { const t = e.target; if (t.id === 'ac-puja') { const f = t.files[0]; t.value = ''; if (f) acPuja(f, rpObra()); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.defaultPrevented && e.target.matches && e.target.matches('li[tabindex][data-act^="ac"],li[tabindex][data-act^="rc"],li[tabindex][data-act^="rp"]')) e.target.click(); });
