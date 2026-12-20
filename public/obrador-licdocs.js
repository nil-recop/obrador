/* Documentació de les licitacions i dels pressupostos (Estudis › Licitacions i pressupostos).
   A la fitxa lateral s'hi adjunten els documents i la web els llegeix dins del navegador (cap document surt cap a cap servei):
   - Licitació pública: PCAP, PPT, anunci de licitació i projecte. Omplen nom, òrgan, client, expedient, PBL, termini, classificació,
     garantia, dates de presentació, consultes i obertura, i el pes del preu i del judici de valor.
   - Pressupost privat: projecte i pressupost o amidaments del client. Omplen nom, client (promotor), termini i PEM.
   Els camps omplerts queden en verd amb la pàgina d'on surten; si ja tenien un valor diferent no es toquen («Usa-ho»).
   La resta del que es llegeix (IVA, garantia, cobrament, revisió de preus, penalitzacions, CPV, ubicació, superfície) es guarda a
   la licitació i passa a l'obra quan es crea des de l'estudi, juntament amb els documents. Els fitxers es desen amb owner 'lic:<id>'. */
const LD_DOCS = {
  ldPcap: { l: 'PCAP · Plec de clàusules administratives particulars', c: 'PCAP', m: 'pub', llegeix: 1 },
  ldPpt: { l: 'PPT · Plec de prescripcions tècniques', c: 'PPT', m: 'pub', llegeix: 1 },
  ldAnunci: { l: 'Anunci de licitació', c: 'Anunci', m: 'pub', llegeix: 1 },
  ldProjecte: { l: 'Projecte', c: 'Projecte', m: 'pub', llegeix: 1 },
  ldProjPriv: { l: 'Projecte', c: 'Projecte', m: 'priv', llegeix: 1 },
  ldPressClient: { l: 'Pressupost o amidaments del client', c: 'Pressupost del client', m: 'priv', llegeix: 1, ext: ['pdf', 'xlsx', 'xls', 'bc3'] },
};
const LD_KS = Object.keys(LD_DOCS);
const LD_CARP = 'Licitació';
const LD_MAX = 40; // MB

/* ---------- Lectura: regles pròpies de la licitació, a més de les dels plecs de l'obra ---------- */
const ObradorLicDocs = (() => {
  const MESOS = { gener: 1, enero: 1, febrer: 2, febrero: 2, marc: 3, marzo: 3, abril: 4, maig: 5, mayo: 5, juny: 6, junio: 6, juliol: 7, julio: 7, agost: 8, agosto: 8, setembre: 9, septiembre: 9, setiembre: 9, octubre: 10, novembre: 11, noviembre: 11, desembre: 12, diciembre: 12 };
  const iso = (d, m, a) => { a = +a < 100 ? 2000 + +a : +a; if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && a > 2000 && a < 2100)) return null; return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
  /* Primera data d'un tros de text normalitzat: 15/01/2027, 15-1-27, 15 de gener de 2027, 15 d'abril del 2027 */
  function data(w) {
    const a = w.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/), b = w.match(new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+|d')(${Object.keys(MESOS).join('|')})\\s+(?:de\\s+|del\\s+)?(\\d{4})\\b`));
    const ca = a && { v: iso(+a[1], +a[2], a[3]), i: a.index, fi: a.index + a[0].length }, cb = b && { v: iso(+b[1], MESOS[b[2]], b[3]), i: b.index, fi: b.index + b[0].length };
    const r = [ca, cb].filter((x) => x && x.v).sort((x, y) => x.i - y.i)[0];
    return r || null;
  }
  const punts = (w) => { const m = w.match(/(?:fins\s+a\s+|hasta\s+|maxim\s+(?:de\s+)?|maximo\s+(?:de\s+)?)?(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:punts|puntos|pts?\b)/); return m ? { v: +m[1].replace(',', '.'), fi: m.index + m[0].length } : null; };
  const imp = (s) => +String(s).replace(/[.\s]/g, '').replace(',', '.');
  const linia = (o) => o.replace(/^[\s:.\-–—)]+/, '').split('\n')[0].replace(/[\s.,;:]+$/, '').trim();
  const REG = [
    ['presentacio', /(?:termini|data|fecha|plazo|data\s+limit|fecha\s+limite)\s+(?:limit\s+|limite\s+|maxim\s+|maximo\s+)?(?:de\s+|per\s+a\s+la\s+|para\s+la\s+)?(?:presentacio|presentacion)\s+(?:de\s+(?:les\s+|las\s+)?)?(?:ofertes|ofertas|proposicions|proposiciones|pliques|sol·licituds)/g, (w) => data(w.slice(0, 220))],
    ['consultes', /(?:consultes|aclariments|preguntes|consultas|aclaraciones|preguntas)(?:\s+\w+){0,6}?\s+(?:fins|hasta|abans|antes|termini|plazo|data|fecha)/g, (w) => data(w.slice(0, 200))],
    ['obertura', /(?:obertura|apertura)\s+(?:publica\s+)?(?:del?s?\s+|de\s+(?:les|las|los)\s+)?(?:sobres?|proposicions|proposiciones|ofertes|ofertas|pliques)/g, (w) => data(w.slice(0, 220))],
    ['pesPreu', /criteris?\s+(?:d'adjudicacio\s+)?(?:avaluables?|quantificables?|valorables?)\s+(?:de\s+forma\s+|mitjancant\s+|automaticament|per\s+)?(?:automatica|formules?|aplicacio\s+de\s+formules?)|criterios?\s+(?:de\s+adjudicacion\s+)?(?:evaluables?|cuantificables?|valorables?)\s+(?:de\s+forma\s+|mediante\s+|automaticamente|por\s+)?(?:automatica|formulas?|aplicacion\s+de\s+formulas?)/g, (w) => punts(w.slice(0, 260))],
    ['pesTecnic', /(?:criteris?|criterios?)\s+(?:[\w']+\s+){0,4}?(?:judici|juicio)\s+de\s+valor/g, (w) => punts(w.slice(0, 260))],
    ['pem', /pressupost\s+d'execucio\s+material|presupuesto\s+de\s+ejecucion\s+material|\bp\.?\s?e\.?\s?m\.?(?=\W)/g, (w) => {
      const m = w.slice(0, 160).match(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{4,}(?:,\d{1,2})?)/); if (!m) return null; const v = imp(m[1]); return v >= 1000 ? { v, fi: m.index + m[0].length } : null;
    }],
    ['promotor', /\b(?:promotor|promotora|propietat|propiedad)\s*[:.]/g, (w, o) => { const t = linia(o.slice(0, 140)); return t.length >= 3 && t.length <= 100 && /^[A-ZÀ-Ý0-9]/.test(t) ? { v: t, fi: o.indexOf(t) + t.length } : null; }],
    ['titolProj', /(?:projecte|proyecto)\s+(?:basic\s+i\s+|basico\s+y\s+)?(?:d'|de\s+)execucio(?:n)?\s+(?:de\s+|d'|per\s+a\s+|para\s+)/g, (w, o, m) => {
      const t = linia(o.slice(0, 200)); if (t.length < 6) return null; const v = (m + t).replace(/\s+/g, ' ').trim(); return { v: v[0].toUpperCase() + v.slice(1, 160), fi: o.indexOf(t) + t.length };
    }],
  ];
  function extreu(T) {
    const { O, N, pags } = T, out = {}, pg = (i) => { let p = 0; while (p + 1 < pags.length && pags[p + 1] <= i) p++; return p + 1; };
    const cita = (a, b) => { const s = O.slice(Math.max(0, a), Math.min(O.length, Math.max(b, a + 40))).replace(/\s+/g, ' ').trim(); return s.length > 220 ? s.slice(0, 217) + '…' : s; };
    for (const [k, re, llig] of REG) {
      re.lastIndex = 0;
      for (const m of N.matchAll(re)) {
        const ini = m.index + m[0].length, r = llig(N.slice(ini, ini + 400), O.slice(ini, ini + 400), O.slice(m.index, ini));
        if (r && r.v != null && r.v !== '') { out[k] = { ...r, pg: pg(m.index), cita: cita(m.index, ini + (r.fi || 80)) }; break; }
      }
    }
    return out;
  }
  return { extreu, data };
})();

/* Dels camps que llegeixen els plecs de l'obra als de la licitació */
const LD_A_LIC = { licitacio: 'pbl' };
const LD_ETIQ = { nom: 'Nom', organ: 'Òrgan de contractació', client: 'Client', expedient: 'Expedient', pbl: 'Pressupost base de licitació', terminiMesos: "Termini d'execució", classificacio: 'Classificació', garantia: 'Garanties', presentacio: 'Data de presentació', consultes: 'Límit de consultes', obertura: 'Obertura de sobres', pesPreu: 'Pes del preu', pesTecnic: 'Pes del judici de valor', pem: 'PEM del projecte' };
const LD_ORDRE_PUB = ['nom', 'organ', 'client', 'expedient', 'pbl', 'terminiMesos', 'classificacio', 'garantia', 'presentacio', 'consultes', 'obertura', 'pesPreu', 'pesTecnic'];
const LD_ORDRE_PRIV = ['nom', 'client', 'terminiMesos', 'pem'];
/* El que no té casella a la licitació però passa a l'obra */
const LD_OBRA = ['certIva', 'garMesos', 'garDef', 'retGarantia', 'cobDies', 'cobForma', 'cobNotes', 'revisioPreus', 'penalitzacions', 'cpv', 'ubicacio', 'superficie'];
const ldFmt = (k, v) => (['pbl', 'pem'].includes(k) ? MF2.format(v) : k === 'terminiMesos' ? fmtN(v, 1).replace(/,0$/, '') + ' mesos' : ['presentacio', 'consultes', 'obertura'].includes(k) ? fmtD(v) : ['pesPreu', 'pesTecnic'].includes(k) ? fmtN(v, 0) + ' punts' : String(v));

/* ---------- Camps de la fitxa ---------- */
(() => {
  const c = M.oportunitats.camps, i = c.findIndex((f) => f.k === 'modalitat') + 1;
  c.splice(i, 0,
    { k: 'sepLdPub', l: 'Documentació de la licitació', tp: 'ldsep', m: 'pub', info: "Adjunta el PCAP, el PPT, l'anunci i el projecte en PDF: es llegeixen i s'omplen les caselles que s'hi troben, en verd i amb la pàgina d'on surten. Revisa-les abans de desar." },
    { k: 'ldPcap', tp: 'lddoc' }, { k: 'ldPpt', tp: 'lddoc' }, { k: 'ldAnunci', tp: 'lddoc' }, { k: 'ldProjecte', tp: 'lddoc' },
    { k: 'sepLdPriv', l: 'Documentació del pressupost', tp: 'ldsep', m: 'priv', info: "Adjunta el projecte i el pressupost o els amidaments del client: dels PDF s'omplen les caselles que s'hi troben, en verd i amb la pàgina d'on surten. Revisa-les abans de desar." },
    { k: 'ldProjPriv', tp: 'lddoc' }, { k: 'ldPressClient', tp: 'lddoc' },
    { k: 'ldMsg', tp: 'ldmsg' }, { k: 'plecDades', tp: 'lddades' });
  const j = c.findIndex((f) => f.k === 'import') + 1;
  c.splice(j, 0, { k: 'pem', l: "Pressupost d'execució material del projecte", tp: 'money' });
  NOMES_PRIV.add('pem');
})();
const LDF = {}; // fitxers adjuntats encara sense desar
const LD_LLEGITS = {}; // camp → { r (regles de l'obra), x (regles de la licitació), T }
const LD_POSATS = new Map();
let LD_PROP = {}, LD_TORN = 0;
const ldFitxer = (id) => id && S.fitxers.find((x) => x.id === id && !x.paperera);
const _fieldLd = fieldHtml;
fieldHtml = function (f, v) {
  if (f.tp === 'ldsep') return infoEtq(`<div data-mod="${f.m}" data-sep="${esc(f.k)}" class="fld w" style="margin-top:6px;border-top:1px solid var(--line);padding-top:10px"><span><b>${esc(f.l)}</b></span></div>`, f);
  if (f.tp === 'lddoc') { const d = LD_DOCS[f.k]; return `<div data-mod="${d.m}" class="fld w"><label for="ldf-${f.k}">${esc(d.l)}</label><input type="hidden" name="${f.k}" value="${esc(v || '')}"><div class="plec-slot" data-ld="${f.k}"></div></div>`; }
  if (f.tp === 'ldmsg') return '<div class="fld w"><div id="ld-msg" class="small" aria-live="polite"></div></div>';
  if (f.tp === 'lddades') return `<input type="hidden" name="${f.k}" value="${esc(typeof v === 'string' ? v : v ? JSON.stringify(v) : '')}">`;
  return _fieldLd(f, v);
};
function ldSlot(k) {
  const b = document.querySelector(`[data-ld="${k}"]`), fm = $('#frm'); if (!b || !fm) return;
  const d = ldFitxer(fm.elements[k].value), p = LDF[k], pot = CANWRITE && ASSETS, D = LD_DOCS[k], pdf = (n) => fext(n) === 'pdf';
  b.innerHTML = (p ? `<span class="small">${esc(p.name)}</span><button type="button" class="btn sm" data-ldv="${k}">Veure</button>`
    : d ? `<span class="small">${esc(d.nom)}</span><button type="button" class="btn sm" data-act="veuDoc" data-id="${esc(d.id)}">Veure</button>${CANWRITE && pdf(d.nom) ? `<button type="button" class="btn sm" data-ldl="${k}">Torna a llegir</button>` : ''}`
      : '<span class="small muted">Sense document</span>')
    + (pot ? `<label class="btn sm ${p || d ? '' : 'pri'}" for="ldf-${k}">${p || d ? 'Canvia' : 'Adjunta'}</label><input type="file" id="ldf-${k}" data-ldf="${k}" accept="${(D.ext || ['pdf']).map((x) => '.' + x).join(',')}" hidden>` : '');
}
const _openLd = openForm;
openForm = function (mk, id, def) {
  if (mk === 'oportunitats') { LD_KS.forEach((k) => { delete LDF[k]; delete LD_LLEGITS[k]; }); LD_POSATS.clear(); LD_PROP = {}; }
  _openLd(mk, id, def);
  const fm = $('#frm'); if (mk !== 'oportunitats' || !fm || fm.dataset.mk !== 'oportunitats') return;
  LD_KS.forEach(ldSlot);
  if (!CANWRITE && !LD_KS.some((k) => fm.elements[k].value)) fm.querySelectorAll('[data-sep^="sepLd"]').forEach((s) => s.remove());
};

/* ---------- Llegir i omplir ---------- */
async function ldLlegeix(k, blob) {
  const m = $('#ld-msg'), fm = $('#frm'), torn = ++LD_TORN, c = LD_DOCS[k].c;
  m.textContent = `Llegint ${c === 'PCAP' || c === 'PPT' ? 'el ' + c : c.toLowerCase()}…`;
  try {
    const T = await ObradorPlecs.text(blob, (t) => { if (torn === LD_TORN) m.textContent = `${c}: ${t}`; });
    LD_LLEGITS[k] = { r: ObradorPlecs.extreu(T), x: ObradorLicDocs.extreu(T), T };
  } catch (e) { if (fm.isConnected) m.textContent = `No s'ha pogut llegir: ${c}. Es desarà igualment; omple les caselles a mà.`; return; }
  if (!fm.isConnected || torn !== LD_TORN) return;
  ldOmple();
}
/* Uneix el que surt de cada document. Mana el PCAP; després l'anunci, el PPT i el projecte (ubicació i superfície: el PPT i el projecte) */
function ldUneix(priv) {
  const ordre = priv ? ['ldPressClient', 'ldProjPriv'] : ['ldPcap', 'ldAnunci', 'ldPpt', 'ldProjecte'], tecn = ['ubicacio', 'superficie'], r = {};
  const llista = (k) => (tecn.includes(k) && !priv ? ['ldPpt', 'ldProjecte', 'ldPcap', 'ldAnunci'] : ordre);
  const tots = new Set(); ordre.forEach((d) => { const L = LD_LLEGITS[d]; if (L) [...Object.keys(L.r), ...Object.keys(L.x)].forEach((k) => tots.add(k)); });
  tots.forEach((k) => { for (const d of llista(k)) { const L = LD_LLEGITS[d], x = L && (L.x[k] || L.r[k]); if (x) { r[k] = { ...x, font: LD_DOCS[d].c }; break; } } });
  for (const [a, b] of Object.entries(LD_A_LIC)) if (r[a] && !r[b]) r[b] = r[a];
  if (r.titolProj && (priv || !r.nom)) r.nom = r.titolProj;
  if (priv && r.promotor) r.client = r.promotor;
  if (!priv && r.organ && !r.client) r.client = { ...r.organ };
  if (!priv && r.garDef) r.garantia = { ...r.garDef, v: r.garDef.v === 0 ? "No s'exigeix definitiva" : `Definitiva ${fmtN(r.garDef.v, 1).replace(/,0$/, '')}%` };
  return r;
}
function ldOmple() {
  const fm = $('#frm'), m = $('#ld-msg'); if (!fm || !m) return;
  const e = fm.elements, priv = e.modalitat && e.modalitat.value === 'Pressupost privat', rec = fm.dataset.id ? S.oportunitats.find((x) => x.id === fm.dataset.id) : null;
  const r = ldUneix(priv); LD_PROP = r;
  fm.querySelectorAll('.plec-src').forEach((x) => x.remove()); fm.querySelectorAll('.plec-ok,.plec-dif').forEach((x) => x.classList.remove('plec-ok', 'plec-dif'));
  const posats = [], difs = [];
  for (const k of priv ? LD_ORDRE_PRIV : LD_ORDRE_PUB) {
    const x = r[k], el = e[k]; if (!x || !el) continue;
    const v = x.v, ara = String(el.value ?? ''), fld = el.closest('.fld'), src = (t) => fld.insertAdjacentHTML('beforeend', `<div class="plec-src">${t}</div>`);
    const de = `${x.font}${x.pg ? `, pàg. ${x.pg}` : ''}`, ci = x.cita ? `«${esc(x.cita)}»` : '';
    const buida = ara === '' || (k === 'nom' && !rec && !ara.trim()), nostre = LD_POSATS.has(k) && String(LD_POSATS.get(k)) === ara;
    if (String(v) === ara && !nostre) { src(`Coincideix amb ${esc(de)}.`); continue; }
    if (buida || nostre) { el.value = v; fld.classList.add('plec-ok'); posats.push(LD_ETIQ[k]); LD_POSATS.set(k, el.value); src(`<b>${esc(de)}:</b> ${ci}`); }
    else { fld.classList.add('plec-dif'); difs.push(LD_ETIQ[k]); src(`<b>${esc(de)} diu: ${esc(ldFmt(k, v))}</b> ${CANWRITE ? `<button type="button" class="btn sm" data-ldu="${k}">Usa-ho</button>` : ''}<br>${ci}`); }
  }
  // El que passa a l'obra
  const pd = {}; LD_OBRA.forEach((k) => { if (r[k]) pd[k] = { v: r[k].v, font: r[k].font, pg: r[k].pg }; });
  e.plecDades.value = Object.keys(pd).length ? JSON.stringify(pd) : e.plecDades.value;
  const llegits = LD_KS.filter((k) => LD_LLEGITS[k] && LD_DOCS[k].m === (priv ? 'priv' : 'pub')).map((k) => LD_DOCS[k].c);
  const T = LD_KS.map((k) => LD_LLEGITS[k]).filter(Boolean), extra = Object.keys(pd).map((k) => PL_ETIQ[k]).filter(Boolean);
  const falten = (priv ? LD_ORDRE_PRIV : LD_ORDRE_PUB).filter((k) => !r[k] && k !== 'client').map((k) => LD_ETIQ[k]);
  m.innerHTML = `<b>Llegit: ${esc(llegits.join(', '))}.</b> ${posats.length ? `Omplert en verd: ${esc(posats.join(', '))}.` : "No s'ha omplert cap casella buida."}`
    + (difs.length ? ` <span style="color:var(--warn)">No tocat perquè ja tenia un altre valor: ${esc(difs.join(', '))}.</span>` : '')
    + (falten.length ? `<br><span class="muted">No trobat: ${esc(falten.join(', '))}.</span>` : '')
    + (extra.length ? `<br>Passarà a l'obra quan es creï: ${esc(extra.join(', '))}.` : '')
    + (T.some((q) => q.T.escanejat) ? '<ul class="lot-av"><li>Algun document és escanejat: només se n\'han pogut llegir les primeres pàgines.</li></ul>' : '');
  fm.dispatchEvent(new Event('input', { bubbles: true }));
}
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'fld-modalitat' && Object.keys(LD_LLEGITS).length) { ldOmple(); return; }
  if (!t.dataset || !t.dataset.ldf) return;
  const k = t.dataset.ldf, f = t.files[0], D = LD_DOCS[k]; t.value = ''; if (!f) return;
  if (!(D.ext || ['pdf']).includes(fext(f.name))) { toast(`${D.c}: s'ha d'adjuntar en ${(D.ext || ['pdf']).map((x) => x.toUpperCase()).join(', ')}.`); return; }
  if (f.size > LD_MAX * 1048576) { toast(`«${f.name}» supera el límit de ${LD_MAX} MB.`); return; }
  LDF[k] = f; ldSlot(k);
  if (fext(f.name) === 'pdf') ldLlegeix(k, f); else delete LD_LLEGITS[k];
});
document.addEventListener('click', async (ev) => {
  const v = ev.target.closest('[data-ldv]'); if (v) { const f = LDF[v.dataset.ldv]; if (f) visor(f.name, async () => f); return; }
  const u = ev.target.closest('[data-ldu]');
  if (u) {
    const k = u.dataset.ldu, x = LD_PROP[k], fm = $('#frm'); if (!x || !fm) return;
    fm.elements[k].value = x.v; LD_POSATS.set(k, fm.elements[k].value);
    const fld = fm.elements[k].closest('.fld'); fld.classList.remove('plec-dif'); fld.classList.add('plec-ok'); u.remove();
    fm.dispatchEvent(new Event('input', { bubbles: true })); return;
  }
  const l = ev.target.closest('[data-ldl]');
  if (l) {
    const k = l.dataset.ldl, d = ldFitxer($('#frm').elements[k].value), ver = d && curVer(d);
    if (!ver || !ver.asset) { toast('Aquest document no té cap fitxer.'); return; }
    $('#ld-msg').textContent = 'Baixant el document…';
    try { const b = await baixaDoc(ver.asset); ldLlegeix(k, b.type === 'application/pdf' ? b : new Blob([b], { type: 'application/pdf' })); } catch (e) { $('#ld-msg').textContent = "No s'ha pogut baixar el document. Comprova la connexió."; }
  }
});

/* ---------- Desa: puja els documents (carpeta «Licitació» de la licitació) ---------- */
const _saveLd = saveForm;
let desantLd = false;
saveForm = async function () {
  const fm = $('#frm');
  if (!fm || fm.dataset.mk !== 'oportunitats' || !LD_KS.some((k) => LDF[k])) return _saveLd();
  if (desantLd) return;
  const { o } = readForm();
  if (M.oportunitats.camps.some((f) => f.req && (o[f.k] == null || o[f.k] === ''))) return _saveLd();
  desantLd = true;
  try {
    if (!fm.dataset.id) fm.dataset.id = newId('op');
    const ow = 'lic:' + fm.dataset.id;
    for (const k of LD_KS) {
      const f = LDF[k]; if (!f) continue;
      toast(`Pujant ${LD_DOCS[k].c}…`);
      const tp = fext(f.name) === 'pdf' ? 'application/pdf' : f.type || OKT[fext(f.name)] || 'application/octet-stream';
      const r = await ASSETS.upload(f, { type: tp }), ver = { asset: r.id, nom: f.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null };
      const ant = S.fitxers.find((x) => x.id === fm.elements[k].value && !x.paperera && x.owner === ow);
      if (ant) { const { id, ...rest } = ant; await save('fitxers', ant.id, { ...rest, nom: f.name, versions: [...(ant.versions || []), ver] }); }
      else { const id = newId('f'); await save('fitxers', id, { nom: f.name, owner: ow, carpeta: LD_CARP, etiquetes: LD_DOCS[k].c, versions: [ver] }); fm.elements[k].value = id; }
      delete LDF[k];
    }
  } catch (e) { toast("No s'ha pogut pujar algun document. No s'ha desat res."); return; } finally { desantLd = false; }
  return _saveLd();
};

/* ---------- Espai de la licitació: apartat Documentació ---------- */
function ldPanel(l) {
  const priv = esPrivat(l), ks = LD_KS.filter((k) => LD_DOCS[k].m === (priv ? 'priv' : 'pub')), docs = ks.map((k) => [k, ldFitxer(l[k])]).filter(([, d]) => d);
  return `<section class="panel"><h2>Documentació<span class="sp"></span>${CANWRITE ? `<button class="btn sm ${docs.length ? '' : 'pri'}" data-act="licEdita" data-id="${esc(l.id)}">${docs.length ? 'Canvia' : 'Adjunta documents'}</button>` : ''}</h2><div class="pb">
   ${docs.length ? `<ul class="alist">${docs.map(([k, d]) => `<li data-act="veuDoc" data-id="${esc(d.id)}">${typeof ficon === 'function' ? ficon(d.nom) : ''}<div class="tx"><div>${esc(LD_DOCS[k].l)}</div><small>${esc(d.nom)}</small></div></li>`).join('')}</ul>`
    : `<div class="muted">Encara no hi ha cap document.</div>`}</div></section>`;
}
const _licHtmlLd = licHtml;
licHtml = function (id) {
  const h = _licHtmlLd(id), l = S.oportunitats.find((x) => x.id === id); if (!l) return h;
  const k = '<div class="stack">', i = h.lastIndexOf(k); // segona columna
  return i < 0 ? h : h.slice(0, i + k.length) + ldPanel(l) + h.slice(i + k.length);
};

/* ---------- Crear l'obra: hereta els documents i les dades del contracte ---------- */
const _estObraLd = estObra;
estObra = async function () {
  const eid = ED && ED.id, lic = ED && S.oportunitats.find((x) => x.id === ED.d.oportunitatId);
  if (!lic) return _estObraLd();
  let pd = {}; try { pd = typeof lic.plecDades === 'string' ? JSON.parse(lic.plecDades || '{}') : lic.plecDades || {}; } catch (e) { pd = {}; }
  const p = {}, posa = (k, v) => { if (v != null && v !== '' && !(typeof v === 'number' && isNaN(v))) p[k] = v; }, priv = esPrivat(lic);
  if (!priv) {
    posa('licitacio', +lic.pbl || null);
    if (+lic.pbl && +lic.import) posa('baixa', Math.round((1 - lic.import / lic.pbl) * 10000) / 100);
    ['organ', 'expedient', 'classificacio'].forEach((k) => posa(k, lic[k]));
  }
  posa('terminiMesos', +lic.terminiMesos || null);
  LD_OBRA.forEach((k) => { if (pd[k]) posa(k, pd[k].v); });
  if (p.certIva && typeof CO_IVA !== 'undefined' && !CO_IVA.includes(p.certIva)) delete p.certIva;
  // Es desa amb l'obra: les dades de la licitació no trepitgen les que ja posa l'estudi
  let obraNova = null; const _save = save;
  save = async function (col, id, obj) { if (col === 'obres' && obj && obj.estudiId === eid && !obraNova) { obj = { ...p, ...obj }; obraNova = { id, obj }; } return _save(col, id, obj); };
  try { await _estObraLd(); } finally { save = _save; }
  if (!obraNova) return;
  // Documents: una còpia a la carpeta «02 Contracte i pressupost» de l'obra (el mateix fitxer, sense tornar-lo a pujar)
  try {
    const docs = {};
    for (const k of LD_KS) {
      const d = ldFitxer(lic[k]); if (!d || LD_DOCS[k].m !== (priv ? 'priv' : 'pub')) continue;
      const nid = newId('f'), { id, ...rest } = d;
      await save('fitxers', nid, { ...rest, owner: obraNova.id, carpeta: '02 Contracte i pressupost' });
      if (k === 'ldPcap') docs.plecPcap = nid; if (k === 'ldPpt') docs.plecPpt = nid;
    }
    if (Object.keys(docs).length) { const ara = S.obres.find((x) => x.id === obraNova.id), { id, ...q } = ara || { ...obraNova.obj }; await save('obres', obraNova.id, { ...q, ...docs }); }
  } catch (e) { toast("L'obra s'ha creat, però no s'hi han pogut copiar tots els documents de la licitació."); }
};
