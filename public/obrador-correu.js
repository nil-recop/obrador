/* Correu d'Outlook (Microsoft 365) al CRM. Cada usuari connecta el seu compte (funció de servidor obrador-correu).
   - Els correus intercanviats amb les persones de contacte d'un client es copien a l'historial del client (assumpte, resum, qui i quan),
     i surten també a les seves licitacions i pressupostos.
   - Des de la fitxa del client o de la licitació es pot enviar un correu des del compte propi. */

const OUTLOOK = { estat: null, carregant: null, sync: {} };
const correuPot = () => !!window.ObradorFuncio && !LOCAL && CANWRITE;
async function correuCrida(accio, cos) {
  const r = await window.ObradorFuncio('obrador-correu', { accio, ...(cos || {}) });
  let d = {}; try { d = await r.json(); } catch (e) { /* */ }
  if (!r.ok || d.error) throw new Error(d.error || "No s'ha pogut connectar amb Outlook.");
  return d;
}
function correuEstat() {
  if (!correuPot()) return null;
  if (OUTLOOK.estat || OUTLOOK.carregant) return OUTLOOK.estat;
  OUTLOOK.carregant = correuCrida('estat').then((d) => { OUTLOOK.estat = d; paint(); }).catch(() => { OUTLOOK.estat = { configurat: false }; }).finally(() => { OUTLOOK.carregant = null; });
  return null;
}
const adrecesDe = (c) => [...new Set([c.email, ...(c.contactes || []).map((p) => p.email)].map((x) => String(x || '').trim().toLowerCase()).filter((x) => /@/.test(x)))];

/* ---------- Sincronització: correus nous a l'historial del client ---------- */
async function correuSync(cid, forca) {
  const e = OUTLOOK.estat, c = S.clients.find((x) => x.id === cid); if (!e || !e.connectat || !c) return;
  const as = adrecesDe(c); if (!as.length) return;
  if (!forca && OUTLOOK.sync[cid] && Date.now() - OUTLOOK.sync[cid] < 10 * 60e3) return;
  OUTLOOK.sync[cid] = Date.now();
  let d; try { d = await correuCrida('llista', { adreces: as }); } catch (x) { return; }
  const ara = S.clients.find((x) => x.id === cid); if (!ara) return;
  const hs = ara.hist || [], ja = new Set(hs.filter((h) => h.tipus === 'correu').map((h) => h.mid));
  const local = hs.filter((h) => h.tipus === 'correu' && String(h.mid || '').startsWith('env:'));
  const nous = (d.correus || []).filter((m) => !ja.has(m.id) && !(m.enviat && local.some((h) => h.text === m.assumpte && Math.abs(new Date(h.d) - new Date(m.data)) < 15 * 60e3)))
    .map((m) => ({ d: m.data, qui: m.deNom || m.de, tipus: 'correu', text: m.assumpte, resum: m.resum, de: m.de, per: m.per, mid: m.id, enviat: !!m.enviat }));
  if (!nous.length) return;
  const { id: _, ...dd } = ara; try { await save('clients', cid, { ...dd, hist: [...hs, ...nous], _senseHist: 1 }); } catch (x) { /* es tornarà a provar */ }
}

/* ---------- Historial: botons i correus a les licitacions ---------- */
histBotons.push((col, r) => {
  if (!correuPot()) return '';
  const e = correuEstat(); if (!e || !e.configurat) return '';
  const c = col === 'clients' ? r : clientDe(r); if (!c) return '';
  if (!e.connectat) return `<button class="btn sm" data-act="olConnecta">Connecta el teu Outlook</button>`;
  setTimeout(() => correuSync(c.id), 0);
  return `<button class="btn sm" data-act="olEnvia" data-col="${col}" data-id="${esc(r.id)}">✉ Envia un correu</button>`;
});
histExtra.push((col, r) => {
  if (col !== 'oportunitats') return [];
  const c = clientDe(r); if (!c) return [];
  const p = r.contacte && (c.contactes || []).find((x) => x.nom === r.contacte), a = p && p.email ? p.email.toLowerCase() : '';
  return (c.hist || []).filter((h) => h.tipus === 'correu' && (!a || String(h.de).toLowerCase() === a || (h.per || []).some((x) => String(x).toLowerCase() === a)));
});

/* ---------- Enviar ---------- */
function correuDrawer(col, id) {
  const r = S[col].find((x) => x.id === id), c = r && (col === 'clients' ? r : clientDe(r)); if (!c) return;
  const ps = [...(c.contactes || []).filter((p) => p.email).map((p) => [p.email, p.nom]), ...(c.email ? [[c.email, c.nom]] : [])];
  const tria = col === 'oportunitats' && r.contacte ? (c.contactes || []).find((p) => p.nom === r.contacte) : null;
  const assumpte = col === 'oportunitats' ? `${r.codiEstudi ? r.codiEstudi + ' · ' : ''}${r.nom || ''}` : '';
  drawer(`Correu a ${c.nom}`, `<div class="fgrid">
    <div class="fld w"><label>Per a *</label>${ps.length ? ps.map(([e, n], i) => `<label class="ol-per"><input type="checkbox" data-olper value="${esc(e)}" ${(tria ? tria.email === e : i === 0) ? 'checked' : ''}><span>${esc(n)} <span class="muted">&lt;${esc(e)}&gt;</span></span></label>`).join('') : '<div class="muted">Aquest client no té cap correu. Afegeix-lo a les persones de contacte.</div>'}</div>
    <div class="fld w"><label for="ol-cc">Còpia</label><input id="ol-cc" placeholder="adreça@exemple.cat"></div>
    <div class="fld w"><label for="ol-as">Assumpte *</label><input id="ol-as" value="${esc(assumpte)}"></div>
    <div class="fld w"><label for="ol-cos">Missatge</label><textarea id="ol-cos" rows="10"></textarea></div></div>`,
  `<span class="muted" style="font-size:13px">S'envia des de ${esc((OUTLOOK.estat && OUTLOOK.estat.correu) || 'el teu Outlook')}</span><span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="olEnviaFes" data-cid="${esc(c.id)}">Envia</button>`);
}
async function correuEnvia(cid, b) {
  const a = [...document.querySelectorAll('[data-olper]:checked')].map((x) => x.value), cc = ($('#ol-cc').value || '').split(/[,;\s]+/).filter((x) => /@/.test(x));
  const assumpte = $('#ol-as').value.trim(), cos = $('#ol-cos').value;
  if (!a.length) { toast('Tria a qui va.'); return; }
  if (!assumpte) { toast("Falta l'assumpte."); $('#ol-as').focus(); return; }
  b.disabled = true;
  try { await correuCrida('envia', { a, cc, assumpte, cos }); } catch (e) { b.disabled = false; toast(e.message); return; }
  const c = S.clients.find((x) => x.id === cid);
  if (c) { const { id: _, ...d } = c; try { await save('clients', cid, { ...d, hist: [...(d.hist || []), { d: nowIso(), qui: meuNom(), tipus: 'correu', text: assumpte, resum: cos.slice(0, 400), de: (OUTLOOK.estat || {}).correu || '', per: a, mid: 'env:' + Date.now(), enviat: true }], _senseHist: 1 }); } catch (x) { /* */ } }
  logA(`Correu enviat a ${a.join(', ')}: ${assumpte}`); closeDrawer(); toast('Correu enviat.');
}

/* ---------- Connectar i desconnectar ---------- */
async function correuConnecta() {
  try { const d = await correuCrida('inici'); location.href = d.url; } catch (e) { toast(e.message); }
}
const _routeOl = route;
route = function () {
  const h = decodeURIComponent(location.hash.slice(1)), m = /^clients\?outlook=(\w+)/.exec(h);
  if (m) {
    history.replaceState(null, '', '#clients'); OUTLOOK.estat = null; OUTLOOK.sync = {};
    setTimeout(() => toast(m[1] === 'ok' ? 'Outlook connectat. Els correus amb els teus clients sortiran a l\'historial.' : m[1] === 'caducat' ? "La connexió ha caducat. Torna-ho a provar." : "No s'ha pogut connectar l'Outlook."), 300);
    return { v: 'clients' };
  }
  return _routeOl();
};
// A Clients: estat de la connexió.
const _clientsOl = clientsHtml;
clientsHtml = function () {
  const h = _clientsOl(), e = correuEstat(); if (!e || !e.configurat) return h;
  const t = e.connectat ? `<span class="ol-est">Outlook: ${esc(e.correu || '')} <button class="btn sm" data-act="olDesconnecta">Desconnecta</button></span>` : `<button class="btn" data-act="olConnecta">Connecta el teu Outlook</button>`;
  return h.replace('<span class="sp"></span>', `<span class="sp"></span>${t}`);
};
async function correuDesconnecta() {
  try { await correuCrida('desconnecta'); } catch (e) { toast(e.message); return; }
  OUTLOOK.estat = null; OUTLOOK.sync = {}; toast("Outlook desconnectat. Els correus ja copiats es queden a l'historial."); paint();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'olConnecta') correuConnecta();
  else if (t === 'olEnvia') correuDrawer(a.dataset.col, a.dataset.id);
  else if (t === 'olEnviaFes') correuEnvia(a.dataset.cid, a);
  else if (t === 'olDesconnecta') correuDesconnecta();
});
document.head.insertAdjacentHTML('beforeend', `<style>.fld .ol-per{display:flex;gap:10px;align-items:center;font-weight:400;font-size:14.5px;padding:4px 0;color:var(--ink);text-transform:none;letter-spacing:0}.fld .ol-per input{width:18px;height:18px;flex:none;margin:0;padding:0}.ol-est{display:inline-flex;gap:8px;align-items:center;font-size:13.5px;color:var(--muted)}</style>`);
