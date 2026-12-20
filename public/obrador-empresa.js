/* Obrador per a diverses empreses: empresa activa i canvi d'empresa, usuaris i rols (gerent, cap d'obra, encarregat, lectura),
   exportació i còpies, paperera, privadesa (RGPD) i, per a qui administra el servei, la plataforma amb totes les empreses.
   La base de dades fa complir els permisos; aquí només s'adapta el que es veu. */
(() => { const s = document.createElement('style'); s.textContent = `
.emp-sel{display:block;margin:2px 0 0;font-size:11.5px;color:var(--side-mut);background:none;border:0;padding:0;font:inherit;cursor:pointer;text-align:left}
.emp-sel select{font:inherit;font-size:12px;max-width:150px;background:var(--side-hi);color:inherit;border:0;border-radius:4px;padding:2px 4px}
.adm-rols{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:0 0 16px}
.adm-rols div{border:1px solid var(--line);border-radius:6px;padding:10px 12px;background:var(--surface);font-size:12.5px}
.adm-rols b{display:block;font-size:13.5px;margin-bottom:3px}
.adm-link{display:flex;gap:8px;align-items:center;margin-top:8px}.adm-link input{flex:1;font-family:var(--f-mono,sans-serif);font-size:12px}
.adm-acc{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.acces-empresa{display:block;width:100%;margin:6px 0;text-align:left}
.acces-legal a{color:inherit}
#acces label:has(input[type=checkbox]){display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:10px;align-items:flex-start;font-size:13px}
#acces input[type=checkbox]{width:auto;margin-top:2px}`; document.head.append(s); })();

const ROL_NOM = { gerent: 'Gerent', cap_obra: "Cap d'obra", encarregat: 'Encarregat/ada', lectura: 'Només lectura' };
const ROL_TXT = {
  gerent: "Ho veu i ho edita tot. Convida persones, canvia rols, exporta les dades i gestiona les còpies i la baixa.",
  cap_obra: "Ho veu i ho edita tot (obres, compres, economia, estudis). No gestiona usuaris ni pot esborrar fitxers definitivament.",
  encarregat: "Obres, diari, parts, planificació, personal, maquinària i documents. No veu factures, compres, estudis ni números de l'empresa.",
  lectura: 'Ho pot consultar tot però no pot canviar res. Per a assessors o direcció.',
};
// Pantalles que veu l'encarregat (la resta, la base de dades no les hi serveix).
const ENCARREGAT_VEU = new Set(['tauler', 'capobra', 'obres', 'partides', 'planificacio', 'parts', 'diari', 'horari', 'tercers', 'personal', 'organigrama', 'actius', 'qualitat', 'documents', 'privadesa']);
// Administratiu/va d'obra: Administració, les seves obres en consulta i documents. Recursos humans: persones i usuaris.
const ADMINISTRATIU_VEU = new Set(['tauler', 'capobra', 'obres', 'safata', 'factures', 'emeses', 'cobraments', 'tresoreria', 'tercers', 'horari', 'comandes', 'proformes', 'ofertes', 'certificacions', 'peticions', 'documents', 'privadesa']);
const RRHH_VEU = new Set(['personal', 'organigrama', 'horari', 'documents', 'privadesa']);
const OB = () => window.Obrador || null;
const rolMeu = () => (OB() && OB().rol) || null;
const esGerent = () => rolMeu() === 'gerent';
const ADM = { usuaris: null, carregant: false, enllac: null, esborrats: null, copies: null, plat: null, platEnllac: null };

/* ---------- Menú ---------- */
const ICO = {
  usuaris: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  dades: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  paperera: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  privadesa: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  plataforma: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h.01M7 17h.01',
};
const ADM_RUTES = ['usuaris', 'dades', 'paperera', 'privadesa', 'plataforma'];
const potRuta = (k) => {
  const r = rolMeu();
  if (k === 'plataforma') return !!(OB() && OB().super);
  if (k === 'usuaris') return ['gerent', 'cap_area', 'rrhh'].includes(r);
  if (k === 'dades') return r === 'gerent';
  if (k === 'paperera') return ['gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'administratiu'].includes(r);
  if (r === 'encarregat') return ENCARREGAT_VEU.has(k);
  if (r === 'administratiu') return ADMINISTRATIU_VEU.has(k);
  if (r === 'rrhh') return RRHH_VEU.has(k);
  return true;
};
navAfegeix('Compte', ['usuaris', 'Usuaris i rols', ICO.usuaris]);
navAfegeix('Compte', ['dades', 'Còpies i exportació', ICO.dades]);
navAfegeix('Compte', ['paperera', 'Paperera', ICO.paperera]);
navAfegeix('Compte', ['privadesa', 'Privadesa', ICO.privadesa]);
navAfegeix('Compte', ['plataforma', 'Plataforma', ICO.plataforma]);
const _navEmp = navHtml;
navHtml = function (r) {
  if (!OB() || !rolMeu()) return _navEmp(r);
  const tots = NAV.map((g) => ({ ...g, items: g.items.slice() }));
  NAV.forEach((g) => { g.items = g.items.filter((i) => potRuta(i[0])); });
  const buits = NAV.filter((g) => g.g && !g.items.length);
  const ord = NAV.slice();
  NAV.splice(0, NAV.length, ...ord.filter((g) => !buits.includes(g)));
  try { return _navEmp(r); } finally { NAV.splice(0, NAV.length, ...tots); }
};

/* ---------- Rutes ---------- */
const _routeEmp = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return ADM_RUTES.includes(h) ? { v: h } : _routeEmp(); };
const _viewEmp = viewHtml;
viewHtml = function (r) {
  if (rolMeu() && !potRuta(r.v === 'obra' ? 'obres' : r.v)) return `<div class="head"><div><h1>Sense accés</h1></div></div><div class="empty">El teu rol (${esc(ROL_NOM[rolMeu()] || rolMeu())}) no dona accés a aquesta part. Si el necessites, demana-ho al gerent de l'empresa.</div>`;
  if (!ADM_RUTES.includes(r.v)) return _viewEmp(r);
  if (r.v === 'usuaris') return usuarisHtml();
  if (r.v === 'dades') return dadesHtml();
  if (r.v === 'paperera') return pentaPaperera();
  if (r.v === 'privadesa') return privadesaHtml();
  return plataformaHtml();
};

/* ---------- Qui sóc i a quina empresa ---------- */
const _whoEmp = whoHtml;
whoHtml = async function () {
  await _whoEmp();
  const o = OB(); if (!o || !o.empresa || !ME) return;
  const w = $('#who'), sm = w && w.querySelector('small'); if (!sm) return;
  const ll = o.empreses, act = ll.find((x) => x.id === o.empresa);
  sm.textContent = ROL_NOM[o.rol] || o.rol;
  const d = document.createElement('span'); d.className = 'emp-sel';
  if (ll.length > 1) {
    d.innerHTML = `<select aria-label="Empresa" data-empsel>${ll.map((x) => `<option value="${esc(x.id)}" ${x.id === o.empresa ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select>`;
  } else d.textContent = act ? act.nom : '';
  sm.after(d);
};
document.addEventListener('change', (e) => { if (e.target.matches('[data-empsel]') && OB()) OB().canvia(e.target.value); });

/* ---------- Avís de baixa sol·licitada ---------- */
const _bannerEmp = bannerHtml;
bannerHtml = function () {
  let h = _bannerEmp(); const o = OB();
  const act = o && o.empreses.find((x) => x.id === o.empresa);
  if (act && act.baixa) h += `<div class="banner"><p><b>Baixa sol·licitada el ${fmtD(act.baixa)}.</b> Les dades s'esborraran definitivament quan es tramiti. Descarrega-les abans des de <a href="#dades">Còpies i exportació</a>.</p></div>`;
  return h;
};

/* ---------- Utilitats ---------- */
const errTxt = (e) => (e && (e.message_ca || e.message)) || "No s'ha pogut fer.";
const descarrega = (nom, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
const avui = () => new Date().toISOString().slice(0, 10);
const nomFitxer = (t) => String(t || 'empresa').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'empresa';
const empNom = () => { const o = OB(); const a = o && o.empreses.find((x) => x.id === o.empresa); return a ? a.nom : 'empresa'; };
const linkHtml = (u) => `<div class="adm-link"><input readonly value="${esc(u)}" aria-label="Enllaç d'accés"><button class="btn sm" data-act="admCopia" data-v="${esc(u)}">Copia</button></div>`;
const titolDoc = (col, d) => { const m = M[col]; const k = m && (m.tit || (m.camps && m.camps[0] && m.camps[0].k)); return String((k && d[k]) || d.nom || d.titol || d.num || d.codi || d.descripcio || '').slice(0, 80) || '(sense títol)'; };
const colNom = (c) => (M[c] && M[c].t) || ({ fitxers: 'Documents', diari: "Diari d'obra", config: 'Configuració' }[c]) || c;

/* ---------- Usuaris i rols ---------- */
async function carregaUsuaris() {
  if (ADM.carregant) return; ADM.carregant = true;
  try { ADM.usuaris = await (await OB().api(`/rest/v1/obrador_membres?select=user_id,nom,rol,correu,alta,acceptat&empresa_id=eq.${OB().empresa}&order=nom`)).json(); }
  catch (e) { ADM.usuaris = []; toast(errTxt(e)); } finally { ADM.carregant = false; schedule(); }
}
function usuarisHtml() {
  if (!ADM.usuaris) { carregaUsuaris(); return '<div class="loading">Carregant usuaris…</div>'; }
  const me = ME && ME.id, jo = rolMeu(), rh = ADM.usuaris.some((u) => u.rol === 'rrhh');
  const gestiona = rh ? jo === 'rrhh' : ['gerent', 'cap_area'].includes(jo), potRol = gestiona || jo === 'cap_area', potGer = ['gerent', 'rrhh'].includes(jo);
  const opt = (v, ger) => Object.keys(ROL_NOM).filter((k) => k === v || k !== 'gerent' || ger).map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(ROL_NOM[k])}</option>`).join('');
  const qui = rh ? (jo === 'rrhh' ? 'Com a recursos humans, portes els usuaris de l\'empresa i els seus noms. Els caps d\'àrea també poden canviar rols.' : jo === 'cap_area' ? 'Els usuaris els porta recursos humans. Tu pots canviar rols (excepte els de gerent).' : 'Els usuaris els porta recursos humans. Aquí només els pots consultar.')
    : 'Com que l\'empresa no té ningú amb el rol de recursos humans, els usuaris els porten el gerent i els caps d\'àrea. Si n\'hi poses un, passarà a portar-los ell.';
  return `<div class="head"><div><div class="eyebrow">Compte</div><h1>Usuaris i rols</h1></div></div>
  <div class="small" style="margin:-4px 0 14px">${esc(qui)}</div>
  <div class="adm-rols">${Object.keys(ROL_NOM).map((k) => `<div><b>${esc(ROL_NOM[k])}</b>${esc(ROL_TXT[k] || '')}</div>`).join('')}</div>
  ${gestiona ? `<section class="panel" style="margin-bottom:16px"><h2>Convida una persona</h2><div class="pb">
    <form id="admConv" class="fgrid" novalidate>
      <div class="fld"><label for="ac-c">Correu *</label><input id="ac-c" name="correu" type="email" required autocomplete="off"></div>
      <div class="fld"><label for="ac-n">Nom</label><input id="ac-n" name="nom" type="text" maxlength="80"></div>
      <div class="fld"><label for="ac-r">Rol</label><select id="ac-r" name="rol">${opt('encarregat', potGer)}</select></div>
    </form>
    <div class="adm-acc"><button class="btn pri" data-act="admConvida">Convida</button></div>
    ${ADM.enllac ? `<div class="small" style="margin-top:12px">Envia aquest enllaç a <b>${esc(ADM.enllac.correu)}</b> (per correu o WhatsApp). Hi triarà la contrasenya i entrarà directament. Caduca en 24 hores i només serveix una vegada.</div>${linkHtml(ADM.enllac.url)}
      <div class="adm-acc"><a class="btn sm" href="mailto:${encodeURIComponent(ADM.enllac.correu)}?subject=${encodeURIComponent('Accés a l\'Obrador de ' + empNom())}&body=${encodeURIComponent('Hola,\n\nT\'he donat accés a l\'Obrador de ' + empNom() + '. Entra amb aquest enllaç per triar la contrasenya:\n\n' + ADM.enllac.url + '\n\nL\'enllaç caduca en 24 hores.')}">Obre un correu amb l'enllaç</a></div>`
      : ADM.enllacExist ? `<div class="small" style="margin-top:12px">${esc(ADM.enllacExist)} ja tenia compte: ja pot entrar amb la seva contrasenya i veurà aquesta empresa.</div>` : ''}
  </div></section>` : ''}
  <section class="panel"><h2>Persones amb accés<span class="sp"></span><span class="small">${ADM.usuaris.length}</span></h2><div class="tw"><table><thead><tr><th>Nom</th><th>Correu</th><th>Rol</th><th>Alta</th><th>Condicions</th><th></th></tr></thead><tbody>
  ${ADM.usuaris.map((u) => `<tr style="cursor:default"><td>${gestiona ? `<input data-admnom="${esc(u.user_id)}" data-abans="${esc(u.nom)}" value="${esc(u.nom)}" maxlength="80" aria-label="Nom de ${esc(u.nom)}" style="min-width:150px">` : esc(u.nom)}${u.user_id === me ? ' <span class="small">(tu)</span>' : ''}</td><td class="small">${esc(u.correu || '—')}</td>
    <td>${potRol && (potGer || u.rol !== 'gerent') ? `<select data-admrol="${esc(u.user_id)}" aria-label="Rol de ${esc(u.nom)}">${opt(u.rol, potGer)}</select>` : esc(ROL_NOM[u.rol] || u.rol)}</td><td>${fmtD(u.alta)}</td>
    <td>${u.acceptat ? fmtD(u.acceptat) : '<span class="small">Encara no ha entrat</span>'}</td>
    <td style="white-space:nowrap">${gestiona && !u.acceptat ? `<button class="btn sm" data-act="admEnllac" data-id="${esc(u.user_id)}" data-c="${esc(u.correu)}">Enllaç nou</button> ` : ''}${u.user_id === me || (gestiona && (potGer || u.rol !== 'gerent')) ? `<button class="btn sm danger" data-act="admTreu" data-id="${esc(u.user_id)}">${u.user_id === me ? 'Surt de l\'empresa' : 'Treu'}</button>` : ''}</td></tr>`).join('')}
  </tbody></table></div></section>`;
}

/* ---------- Còpies i exportació ---------- */
async function carregaCopies() { try { ADM.copies = await OB().rpc('obrador_copies', { p_empresa: OB().empresa }); } catch (e) { ADM.copies = []; } schedule(); }
function dadesHtml() {
  if (!ADM.copies) { ADM.copies = 'carregant'; carregaCopies(); }
  const o = OB(), act = o.empreses.find((x) => x.id === o.empresa) || {}, cfg = (S.config || []).find((x) => x.id === 'empresa') || {};
  const docs = o.files.length, nf = (S.fitxers || []).reduce((a, f) => a + (f.versions || []).filter((v) => v.asset).length, 0);
  const cp = Array.isArray(ADM.copies) ? ADM.copies : [];
  return `<div class="head"><div><div class="eyebrow">Compte</div><h1>Còpies i exportació</h1></div></div>
  <div class="small" style="margin:-4px 0 14px">Les dades de l'empresa (${esc(act.nom || '')}) són vostres: les podeu descarregar senceres quan vulgueu, en un format obert.</div>
  <div class="grid2"><div>
  <section class="panel" style="margin-bottom:16px"><h2>Exporta-ho tot</h2><div class="pb">
    <div class="small">${docs} registres i uns ${nf} fitxers adjunts.</div>
    <div class="adm-acc"><button class="btn pri" data-act="admExpJson">Dades (JSON)</button><button class="btn" data-act="admExpXlsx">Dades en Excel</button><button class="btn" data-act="admExpZip">Fitxers adjunts (ZIP)</button></div>
    <div class="small" style="margin-top:10px">El JSON conté tots els registres tal com es desen i es pot tornar a importar. L'Excel té un full per a cada tipus de registre.</div>
    <div class="small" id="admProg" role="status"></div>
  </div></section>
  <section class="panel"><h2>Còpies diàries</h2><div class="pb"><div class="small">Cada nit, a les 3.30, es fa una còpia de totes les dades de l'empresa. Es guarden 30 dies. A més, cada canvi i cada esborrat queda 90 dies a la <a href="#paperera">paperera</a>.</div></div>
    ${ADM.copies === 'carregant' ? '<div class="loading">Carregant…</div>' : cp.length ? `<div class="tw"><table><thead><tr><th>Dia</th><th class="num">Registres</th><th class="num">Mida</th><th></th></tr></thead><tbody>${cp.map((c) => `<tr style="cursor:default"><td>${fmtD(c.dia)}</td><td class="num">${c.docs}</td><td class="num">${Math.max(1, Math.round(c.mida / 1024))} kB</td><td><button class="btn sm" data-act="admCopia1" data-v="${esc(c.dia)}">Descarrega</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Encara no hi ha cap còpia. La primera es fa aquesta nit.</div>'}
  </section></div><div>
  <section class="panel" style="margin-bottom:16px"><h2>Dades de l'empresa</h2><div class="pb">
    <form id="admEmp" class="fgrid" novalidate><div class="fld w"><label for="ae-n">Raó social</label><input id="ae-n" name="nom" value="${esc(act.nom || cfg.nom || '')}"></div>
    <div class="fld"><label for="ae-f">NIF</label><input id="ae-f" name="nif" value="${esc(cfg.nif || '')}"></div></form>
    <div class="adm-acc"><button class="btn" data-act="admEmpDesa">Desa</button></div></div></section>
  <section class="panel"><h2>Baixa del servei</h2><div class="pb">
    ${act.baixa ? `<div class="small">Vau demanar la baixa el ${fmtD(act.baixa)}. Mentre no es tramiti, podeu seguir treballant i descarregant les dades.</div><div class="adm-acc"><button class="btn" data-act="admBaixa" data-v="0">Anul·la la baixa</button></div>`
      : `<div class="small">Si deixeu el servei, descarregueu primer les dades. Quan es tramiti la baixa, s'esborraran definitivament totes les dades, els fitxers i els comptes de l'empresa (excepte els que tinguin accés a una altra empresa).</div><div class="adm-acc"><button class="btn danger" data-act="admBaixa" data-v="1">Demana la baixa</button></div>`}
  </div></section></div></div>`;
}
function exportDocs() { const o = OB(); return o.files.map((x) => ({ coleccio: x.coleccio, id: x.id, versio: x.versio, dades: x.dades })); }
function exportJson(docs, sufix) {
  const cos = { format: 'obrador-export', versio: 1, empresa: empNom(), data: new Date().toISOString(), documents: docs };
  descarrega(`obrador-${nomFitxer(empNom())}-${sufix || avui()}.json`, new Blob([JSON.stringify(cos, null, 1)], { type: 'application/json' }));
}
async function exportXlsx() {
  const X = await ObradorLectura.xlsx();
  const wb = X.utils.book_new(), per = {};
  exportDocs().forEach((d) => { (per[d.coleccio] = per[d.coleccio] || []).push(d); });
  const usats = new Set();
  Object.keys(per).sort().forEach((c) => {
    const files = per[c].map((d) => { const r = { id: d.id }; Object.entries(d.dades || {}).forEach(([k, v]) => { r[k] = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v; }); return r; });
    let nom = colNom(c).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (usats.has(nom)) nom = nom.slice(0, 29) + '_' + usats.size; usats.add(nom);
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(files), nom);
  });
  X.writeFile(wb, `obrador-${nomFitxer(empNom())}-${avui()}.xlsx`);
}
async function exportZip(prog) {
  const JS = await carregaZip();
  const z = new JS(), ids = [];
  (S.fitxers || []).forEach((f) => (f.versions || []).forEach((v, i) => v.asset && ids.push([v.asset, `${nomFitxer(typeof ownerTxt === 'function' ? ownerTxt(f.owner) : f.owner)}/${nomFitxer(f.carpeta || '')}/${i ? 'v' + (i + 1) + '-' : ''}${String(v.nom || f.nom || v.asset).replace(/[\\/]/g, '_')}`])));
  const vists = new Set(); let n = 0, err = 0;
  for (const [a, nom] of ids) {
    let nm = nom; while (vists.has(nm)) nm = nm.replace(/(\.\w+)?$/, '_' + vists.size + '$1'); vists.add(nm);
    try { z.file(nm, await window.ObradorBaixa(a)); n++; } catch (e) { err++; }
    prog(`Descarregant fitxers: ${n + err} de ${ids.length}…`);
  }
  prog('Comprimint…');
  descarrega(`obrador-${nomFitxer(empNom())}-fitxers-${avui()}.zip`, await z.generateAsync({ type: 'blob' }));
  return { n, err };
}
let zipP = null;
function carregaZip() {
  return zipP = zipP || new Promise((ok, no) => {
    const s = document.createElement('script');
    Object.assign(s, { src: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', integrity: 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG', crossOrigin: 'anonymous', onload: () => ok(window.JSZip), onerror: () => { zipP = null; no(new Error("No s'ha pogut carregar el compressor.")); } });
    document.head.append(s);
  });
}

/* ---------- Paperera ---------- */
async function carregaEsborrats() { try { ADM.esborrats = await OB().rpc('obrador_esborrats', { p_empresa: OB().empresa }); } catch (e) { ADM.esborrats = []; toast(errTxt(e)); } schedule(); }
function pentaPaperera() {
  if (!ADM.esborrats) { ADM.esborrats = 'carregant'; carregaEsborrats(); }
  const l = Array.isArray(ADM.esborrats) ? ADM.esborrats.slice().sort((a, b) => String(b.quan).localeCompare(String(a.quan))) : [];
  return `<div class="head"><div><div class="eyebrow">Compte</div><h1>Paperera</h1></div><span class="sp"></span><button class="btn" data-act="admRecarrega">Actualitza</button></div>
  <div class="small" style="margin:-4px 0 14px">Tot el que s'esborra es pot recuperar durant 90 dies, sigui qui sigui qui ho va esborrar. Els documents enviats a la paperera de <a href="#documents">Documents</a> es restauren des d'allà.</div>
  ${ADM.esborrats === 'carregant' ? '<div class="loading">Carregant…</div>' : l.length ? `<div class="tw"><table><thead><tr><th>Esborrat</th><th>Tipus</th><th>Registre</th><th>Per</th><th></th></tr></thead><tbody>
  ${l.map((x) => `<tr style="cursor:default"><td>${fmtDT(x.quan)}</td><td>${esc(colNom(x.coleccio))}</td><td>${esc(titolDoc(x.coleccio, x.dades || {}))}</td><td>${esc(nm(x.qui))}</td><td><button class="btn sm" data-act="admRecupera" data-v="${esc(x.n)}">Recupera</button></td></tr>`).join('')}
  </tbody></table></div>` : '<div class="empty">No hi ha res esborrat en els últims 90 dies.</div>'}`;
}

/* ---------- Privadesa (RGPD) ---------- */
function privadesaHtml() {
  const o = OB(), p = o.perfil || {};
  return `<div class="head"><div><div class="eyebrow">Compte</div><h1>Privadesa</h1></div></div>
  <div class="grid2"><div>
  <section class="panel" style="margin-bottom:16px"><h2>Les teves dades</h2><div class="pb">
    <div class="small">L'Obrador guarda el teu nom, el correu, el rol a cada empresa, quan vas acceptar les condicions i quins canvis fas (per a l'historial). Les dades de les obres són de la teva empresa, que és la responsable del tractament.</div>
    <form id="admNom" class="fgrid" novalidate style="margin-top:10px"><div class="fld w"><label for="an-n">Nom visible</label><input id="an-n" name="nom" value="${esc(p.nom || '')}" maxlength="80"></div></form>
    <div class="adm-acc"><button class="btn" data-act="admNomDesa">Desa el nom</button><button class="btn" data-act="admMeves">Descarrega les meves dades</button></div>
  </div></section>
  <section class="panel"><h2>Esborra el teu compte</h2><div class="pb">
    <div class="small">Et treu de totes les empreses i esborra el compte d'accés. Els registres que has creat són de l'empresa i s'hi queden. Si ets l'únic gerent, abans has de nomenar-ne un altre.</div>
    <div class="adm-acc"><button class="btn danger" data-act="admEsborraCompte">Esborra el meu compte</button></div>
  </div></section></div><div>
  <section class="panel"><h2>Documents legals</h2><div class="pb"><ul class="small" style="margin:0;padding-left:18px;line-height:1.9">
    <li><a href="legal/condicions.html" target="_blank" rel="noopener">Condicions del servei</a></li>
    <li><a href="legal/privadesa.html" target="_blank" rel="noopener">Política de privadesa</a></li>
    <li><a href="legal/encarrec.html" target="_blank" rel="noopener">Contracte d'encàrrec de tractament (art. 28 RGPD)</a></li>
    <li><a href="legal/avis-legal.html" target="_blank" rel="noopener">Avís legal</a></li></ul>
    <div class="small" style="margin-top:10px">Condicions acceptades el ${fmtDT(p.acceptat)}.</div></div></section></div></div>`;
}

/* ---------- Plataforma (qui administra el servei) ---------- */
async function carregaPlat() { try { ADM.plat = await OB().rpc('obrador_plataforma'); } catch (e) { ADM.plat = []; toast(errTxt(e)); } schedule(); }
function plataformaHtml() {
  if (!ADM.plat) { ADM.plat = 'carregant'; carregaPlat(); }
  const l = Array.isArray(ADM.plat) ? ADM.plat : [];
  const est = (v) => ['activa', 'suspesa', 'baixa'].map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${{ activa: 'Activa', suspesa: 'Suspesa', baixa: 'Donada de baixa' }[k]}</option>`).join('');
  return `<div class="head"><div><div class="eyebrow">Servei</div><h1>Plataforma</h1></div><span class="sp"></span><button class="btn" data-act="admRecarrega">Actualitza</button></div>
  <div class="small" style="margin:-4px 0 14px">Empreses que fan servir l'Obrador. Des d'aquí no es veuen les seves dades: només quantes en tenen.</div>
  <section class="panel" style="margin-bottom:16px"><h2>Empresa nova</h2><div class="pb">
    <form id="admNova" class="fgrid" novalidate>
      <div class="fld w"><label for="pn-n">Raó social *</label><input id="pn-n" name="nom" required></div>
      <div class="fld"><label for="pn-f">NIF</label><input id="pn-f" name="nif"></div>
      <div class="fld"><label for="pn-p">Pla</label><select id="pn-p" name="pla"><option>prova</option><option>bàsic</option><option>professional</option></select></div>
      <div class="fld"><label for="pn-c">Correu del gerent</label><input id="pn-c" name="correu" type="email" autocomplete="off"></div>
      <div class="fld"><label for="pn-g">Nom del gerent</label><input id="pn-g" name="nomGerent"></div>
    </form><div class="adm-acc"><button class="btn pri" data-act="admCrea">Crea l'empresa</button></div>
    ${ADM.platEnllac ? `<div class="small" style="margin-top:12px">Empresa creada. Envia aquest enllaç al gerent (${esc(ADM.platEnllac.correu)}): hi triarà la contrasenya i podrà convidar la resta de l'equip.</div>${linkHtml(ADM.platEnllac.url)}` : ''}
  </div></section>
  ${ADM.plat === 'carregant' ? '<div class="loading">Carregant…</div>' : `<div class="tw"><table><thead><tr><th>Empresa</th><th>Alta</th><th>Pla</th><th>Estat</th><th class="num">Usuaris</th><th class="num">Registres</th><th>Darrer canvi</th><th></th></tr></thead><tbody>
  ${l.map((e) => `<tr style="cursor:default"><td>${esc(e.nom)}<div class="small">${esc(e.nif || '')}</div></td><td>${fmtD(e.creat)}</td>
    <td><select data-platpla="${esc(e.id)}" aria-label="Pla">${['prova', 'bàsic', 'professional', e.pla].filter((v, i, a) => a.indexOf(v) === i).map((k) => `<option ${k === e.pla ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></td>
    <td><select data-platest="${esc(e.id)}" aria-label="Estat">${est(e.estat)}</select>${e.baixa_sol ? `<div class="small" style="color:var(--bad)">Baixa demanada el ${fmtD(e.baixa_sol)}</div>` : ''}</td>
    <td class="num">${e.membres}</td><td class="num">${e.docs}</td><td>${fmtD(e.darrer)}</td>
    <td>${e.estat === 'baixa' || e.baixa_sol ? `<button class="btn sm danger" data-act="admPurga" data-id="${esc(e.id)}">Esborra definitivament</button>` : ''}</td></tr>`).join('')}
  </tbody></table></div>`}`;
}

/* ---------- Accions ---------- */
const arma = (a, txt) => { if (a.classList.contains('arm')) return true; const t = a.textContent; a.classList.add('arm'); a.textContent = txt; setTimeout(() => { if (a.isConnected) { a.classList.remove('arm'); a.textContent = t; } }, 4000); return false; };
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a || !a.dataset.act.startsWith('adm')) return;
  const o = OB(); if (!o) return; const t = a.dataset.act;
  const fes = async (f) => { a.disabled = true; try { await f(); } catch (x) { toast(errTxt(x)); } finally { if (a.isConnected) a.disabled = false; } };
  if (t === 'admCopia') { try { await navigator.clipboard.writeText(a.dataset.v); toast('Enllaç copiat.'); } catch (x) { const i = a.previousElementSibling; if (i) { i.select(); } toast("Selecciona l'enllaç i copia'l."); } }
  else if (t === 'admConvida') await fes(async () => {
    const f = $('#admConv'), correu = f.elements.correu.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correu)) { toast('Escriu un correu vàlid.'); return; }
    const r = await o.fn('convida', { correu, nom: f.elements.nom.value.trim(), rol: f.elements.rol.value });
    ADM.enllac = r.token ? { correu, url: o.enllac(r.token, r.tipus) } : null; ADM.enllacExist = r.token ? null : correu;
    ADM.usuaris = null; toast('Persona afegida.'); paint();
  });
  else if (t === 'admEnllac') await fes(async () => { const r = await o.fn('enllac', { user: a.dataset.id }); ADM.enllac = { correu: a.dataset.c, url: o.enllac(r.token, r.tipus) }; ADM.enllacExist = null; paint(); window.scrollTo(0, 0); });
  else if (t === 'admTreu') { if (!arma(a, 'Confirma')) return; await fes(async () => { await o.rpc('obrador_treu_membre', { p_empresa: o.empresa, p_user: a.dataset.id }); if (a.dataset.id === (ME && ME.id)) { location.reload(); return; } ADM.usuaris = null; toast('Accés retirat.'); paint(); }); }
  else if (t === 'admExpJson') { exportJson(exportDocs()); }
  else if (t === 'admExpXlsx') await fes(exportXlsx);
  else if (t === 'admExpZip') await fes(async () => { const p = (m) => { const n = $('#admProg'); if (n) n.textContent = m; }; const r = await exportZip(p); p(`${r.n} fitxers descarregats${r.err ? `; ${r.err} no s'han pogut llegir` : ''}.`); });
  else if (t === 'admCopia1') await fes(async () => { const d = await o.rpc('obrador_copia', { p_empresa: o.empresa, p_dia: a.dataset.v }); exportJson(d || [], 'copia-' + a.dataset.v); });
  else if (t === 'admEmpDesa') await fes(async () => {
    const f = $('#admEmp'), nom = f.elements.nom.value.trim(), nif = f.elements.nif.value.trim();
    await o.rpc('obrador_empresa_dades', { p_empresa: o.empresa, p_nom: nom, p_nif: nif });
    const c = (S.config || []).find((x) => x.id === 'empresa'); if (c) { const { id, ...r } = c; await save('config', 'empresa', { ...r, nom: nom || r.nom, nif }); }
    toast("Dades de l'empresa desades.");
  });
  else if (t === 'admBaixa') { if (a.dataset.v === '1' && !arma(a, 'Confirma: demana la baixa')) return; await fes(async () => { await o.rpc('obrador_demana_baixa', { p_empresa: o.empresa, p_baixa: a.dataset.v === '1' }); location.reload(); }); }
  else if (t === 'admRecupera') await fes(async () => { await o.rpc('obrador_recupera', { p_n: +a.dataset.v }); ADM.esborrats = null; toast('Recuperat.'); paint(); });
  else if (t === 'admRecarrega') { ADM.esborrats = null; ADM.plat = null; paint(); }
  else if (t === 'admNomDesa') await fes(async () => { await o.rpc('obrador_canvia_nom', { p_nom: $('#admNom').elements.nom.value }); toast('Nom desat. Es veurà a tot arreu la propera vegada que entris.'); });
  else if (t === 'admMeves') {
    const me = ME && ME.id, p = o.perfil || {};
    const meus = o.files.filter((x) => x.dades && x.dades.actualitzatPer === me).map((x) => ({ coleccio: x.coleccio, id: x.id, actualitzat: x.dades.actualitzat }));
    const act = ((S.registre) || []).filter((x) => x.u === me);
    descarrega(`obrador-meves-dades-${avui()}.json`, new Blob([JSON.stringify({ persona: { id: me, nom: p.nom, rol: p.rol, acceptat: p.acceptat }, empreses: o.empreses.map((x) => ({ nom: x.nom, rol: x.rol })), registresQueHasModificatDarrer: meus, activitatRecent: act }, null, 1)], { type: 'application/json' }));
  }
  else if (t === 'admEsborraCompte') { if (!arma(a, 'Confirma: no es pot desfer')) return; await fes(async () => { await o.fn('esborra_compte'); try { localStorage.clear(); } catch (x) {} location.hash = ''; location.reload(); }); }
  else if (t === 'admCrea') await fes(async () => {
    const f = $('#admNova'), v = Object.fromEntries(new FormData(f));
    if (!String(v.nom || '').trim()) { toast('Falta la raó social.'); return; }
    const r = await o.fn('crea_empresa', v);
    ADM.platEnllac = r.token ? { correu: v.correu, url: o.enllac(r.token, r.tipus) } : null;
    if (!r.token && v.correu) toast(`Empresa creada. ${v.correu} ja tenia compte: hi pot entrar amb la seva contrasenya.`); else toast('Empresa creada.');
    f.reset(); ADM.plat = null; paint();
  });
  else if (t === 'admPurga') { if (!arma(a, 'Confirma: esborra-ho tot')) return; await fes(async () => { const r = await o.fn('purga', { empresa: a.dataset.id }); toast(`Esborrada: ${r.docs} registres, ${r.fitxers} fitxers i ${r.comptes} comptes.`); ADM.plat = null; paint(); }); }
});
document.addEventListener('change', async (e) => {
  const t = e.target, o = OB(); if (!o) return;
  try {
    if (t.dataset.admnom) {
      const nou = t.value.trim(), abans = t.dataset.abans; if (!nou || nou === abans) { t.value = abans; return; }
      await o.rpc('obrador_reanomena', { p_empresa: o.empresa, p_user: t.dataset.admnom, p_nom: nou });
      // Les obres on constava amb el nom antic passen al nom nou (els caps es relacionen amb les obres pel nom).
      const camps = ['capArea', 'capGrup', 'cap', 'capProd', 'encObra', 'admObra'], n = (x) => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');
      let k = 0; for (const ob of S.obres) { const c = camps.filter((f) => n(ob[f]) === n(abans)); if (!c.length) continue; const { id, ...d } = ob; c.forEach((f) => { d[f] = nou; }); try { await save('obres', id, d); k++; } catch (x) { /* save ja avisa */ } }
      toast(`Nom canviat${k ? ` i actualitzat a ${k} ${k === 1 ? 'obra' : 'obres'}` : ''}. Es veurà a tot arreu la propera vegada que entrin.`); ADM.usuaris = null; paint();
    }
    else if (t.dataset.admrol) { await o.rpc('obrador_canvia_rol', { p_empresa: o.empresa, p_user: t.dataset.admrol, p_rol: t.value }); toast('Rol canviat.'); if (t.dataset.admrol === (ME && ME.id)) location.reload(); else { ADM.usuaris = null; paint(); } }
    else if (t.dataset.platest) { await o.rpc('obrador_plataforma_canvia', { p_empresa: t.dataset.platest, p_estat: t.value, p_pla: null }); toast('Estat canviat.'); ADM.plat = null; paint(); }
    else if (t.dataset.platpla) { await o.rpc('obrador_plataforma_canvia', { p_empresa: t.dataset.platpla, p_estat: null, p_pla: t.value }); toast('Pla canviat.'); }
  } catch (x) { toast(errTxt(x)); ADM.usuaris = null; ADM.plat = null; paint(); }
});
