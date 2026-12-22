/* Plecs de l'obra: PCAP (plec de clàusules administratives particulars) i PPT (plec de prescripcions tècniques).
   A «Edita l'obra» s'adjunten els dos plecs en PDF. La web en llegeix el text dins del navegador (cap document surt cap a cap servei)
   i omple els camps de l'obra que troba: pressupost de licitació, IVA, termini d'execució, garantia, termini i forma de cobrament,
   revisió de preus, penalitzacions, classificació, òrgan, expedient, ubicació, superfície... Els camps omplerts queden marcats amb
   la pàgina d'on surten perquè es puguin revisar abans de desar. Si un camp ja tenia un valor diferent no es toca: s'avisa i es pot
   triar. Els PDF es desen a Documents de l'obra, carpeta «02 Contracte i pressupost», quan es desa l'obra. */
const ObradorPlecs = (() => {
  const net = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`´]/g, "'");
  /* Text normalitzat amb les mateixes posicions que l'original */
  const netPos = (s) => [...s].map((c) => { const n = net(c); return n.length === 1 ? n : n[0] || ' '; }).join('');
  const NUMW = { un: 1, una: 1, uno: 1, dos: 2, dues: 2, tres: 3, quatre: 4, cuatro: 4, cinc: 5, cinco: 5, sis: 6, seis: 6, set: 7, siete: 7, vuit: 8, ocho: 8, nou: 9, nueve: 9, deu: 10, diez: 10, onze: 11, once: 11, dotze: 12, doce: 12, tretze: 13, trece: 13, catorze: 14, catorce: 14, quinze: 15, quince: 15, setze: 16, dieciseis: 16, divuit: 18, dieciocho: 18, vint: 20, veinte: 20, 'vint-i-quatre': 24, veinticuatro: 24, trenta: 30, treinta: 30, 'trenta-sis': 36, 'treinta y seis': 36, quaranta: 40, cuarenta: 40, 'quaranta-cinc': 45, 'cuarenta y cinco': 45, seixanta: 60, sesenta: 60, noranta: 90, noventa: 90, 'cent vint': 120, 'ciento veinte': 120 };
  const PAR = Object.keys(NUMW).sort((a, b) => b.length - a.length).map((w) => w.replace(/-/g, '\\-')).join('|');
  const nombre = (s) => { s = String(s).trim(); if (/^\d+$/.test(s)) return +s; if (/^\d+[.,]\d+$/.test(s)) return +s.replace(',', '.'); return NUMW[s] ?? null; };
  const imp = (s) => +String(s).replace(/[.\s]/g, '').replace(',', '.');
  const r1 = (n) => Math.round(n * 10) / 10;

  /* Durada → mesos */
  const DUR = new RegExp(`(?:^|[^\\w])(\\d+(?:[.,]\\d+)?|${PAR})(?:\\s*\\(\\s*(\\d+)\\s*\\))?\\s*(mesos|meses|mes|setmanes|setmana|semanas|semana|dies|dias|dia|anys|any|anos|ano)\\b`);
  function durada(w) {
    const m = w.match(DUR); if (!m) return null;
    const n = m[2] ? +m[2] : nombre(m[1]); if (!n) return null;
    const u = m[3], mesos = /^(mes)/.test(u) ? n : /^(setman|seman)/.test(u) ? r1(n * 7 / 30.4) : /^di/.test(u) ? r1(n / 30.4) : n * 12;
    return { v: mesos, fi: m.index + m[0].length, txt: `${n} ${u}` };
  }
  const PCT = /(\d{1,2}(?:[.,]\d{1,2})?)\s?(?:%|per cent|por ciento)/;
  const pct = (w) => { const m = w.match(PCT); return m ? { v: +m[1].replace(',', '.'), fi: m.index + m[0].length } : null; };
  const IMPS = /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?: \d{3})+(?:,\d{1,2})?|\d{4,}(?:,\d{1,2})?|\d{1,3},\d{2})(?!\d)/g;

  /* Pressupost base de licitació: l'import sense IVA */
  function pbl(w) {
    const l = [...w.matchAll(IMPS)].map((m) => ({ v: imp(m[1]), i: m.index, fi: m.index + m[0].length })).filter((x) => x.v >= 1000);
    if (!l.length) return null;
    const SENSE = /^[\s€eurosEUR).,:-]{0,12}\(?\s*(?:(?:sense|sin|exclos|excluid[oa]|excloent|no inclos|sin incluir)\s*(?:l'|el\s*)?(?:impost\w*\s*(?:sobre el valor afegit|sobre el valor anadido)?\s*)?\(?iva|iva\s*(?:exclos|excluid|no inclos|no incluid))/;
    const AMB = /^[\s€eurosEUR).,:-]{0,12}\(?\s*(?:(?:amb|con|inclos|incluid[oa])\s*(?:l'|el\s*)?iva|iva\s*(?:inclos|incluid))/;
    const ABANS = /(?:sense|sin)\s*iva\s*[:\s]*$|(?:import|importe)\s*(?:net|neto)\s*[:\s]*$|base\s*(?:imposable|imponible)?\s*[:\s]*$/;
    for (const x of l) if (SENSE.test(w.slice(x.fi, x.fi + 70)) || ABANS.test(w.slice(Math.max(0, x.i - 30), x.i))) return { ...x, iva: parell(l, x) };
    for (const a of l) for (const b of l) for (const p of [21, 10, 4]) if (a !== b && Math.abs(b.v - a.v * (1 + p / 100)) <= 1.5) return { ...a, fi: Math.max(a.fi, b.fi), iva: p };
    const s = l.find((x) => !AMB.test(w.slice(x.fi, x.fi + 70)));
    return s ? { ...s, iva: null } : { ...l[0], iva: null, amb: true };
  }
  function parell(l, a) { for (const b of l) for (const p of [21, 10, 4]) if (b !== a && Math.abs(b.v - a.v * (1 + p / 100)) <= 1.5) return p; return null; }

  const primeraLinia = (s) => s.replace(/^[\s:.\-–—)]+/, '').split(/\n|\s{3,}|(?<=[a-z0-9)])\.\s/i)[0].replace(/[\s.,;:]+$/, '').trim();

  /* ---------- Regles: [camp, etiqueta (sobre el text normalitzat), lectura de la finestra] ---------- */
  const REG = [
    ['licitacio', /pressupost\s+base\s+de\s+licitacio|presupuesto\s+base\s+de\s+licitacion|\bp\.?\s?b\.?\s?l\.?(?=\W)/g, (w) => { const r = pbl(w.slice(0, 280)); return r && { v: r.v, fi: r.fi, iva: r.iva, amb: r.amb }; }],
    ['terminiMesos', /termini\s+(?:maxim\s+|total\s+)?(?:d'|de\s+)execucio|plazo\s+(?:maximo\s+|total\s+)?de\s+ejecucion|durada\s+(?:del\s+contracte|de\s+les\s+obres|de\s+l'execucio)|duracion\s+del\s+contrato/g, (w) => { const d = durada(w.slice(0, 170)); return d; }],
    ['garMesos', /(?:termini|periode|plazo|periodo)\s+de\s+garantia/g, (w) => durada(w.slice(0, 150))],
    ['garDef', /garantia\s+definitiva/g, (w) => { const s = w.slice(0, 170); if (/^[^.]{0,60}\b(no\s+s'exigeix|no\s+se\s+exige|no\s+es\s+requereix|no\s+se\s+requiere|exempt|dispensa)/.test(s)) return { v: 0, fi: 60, txt: 'No se n\'exigeix' }; return pct(s); }],
    ['revisioPreus', /revisio\s+(?:de(?:ls)?\s+)?preus|revision\s+de\s+(?:los\s+)?precios/g, (w) => {
      const s = w.slice(0, 220), m = s.match(/^[^]{0,160}?(\bno\b[^.]{0,50}?(?:procede|procedeix|aplica|revisa|haura|habra|sera|admet|admite|hi ha|hay|tindra|tendra|correspon)|improcedent|no\s+es\s+preveu|no\s+se\s+preve|exclosa|excluida)/);
      if (m) return { v: 'No procedeix', fi: m.index + m[0].length };
      const f = s.match(/formula\s*(?:tipus|tipo|polinomica)?\s*(?:n[o.º]*\s*)?(\d{1,3})\b/); if (f) return { v: `Sí, fórmula ${f[1]}`, fi: f.index + f[0].length };
      const y = s.match(/^[^]{0,140}?\b(procedeix|procede|s'aplicara|se aplicara|sera\s+d'aplicacio|sera\s+de\s+aplicacion|es\s+revisaran|se\s+revisaran)/); if (y) return { v: 'Sí', fi: y.index + y[0].length };
      return null;
    }],
    ['classificacio', /classificacio|clasificacion/g, (w, o) => {
      const s = w.slice(0, 600), out = [], fins = [];
      for (const m of s.matchAll(/grup(?:o)?\s*:?\s*([a-k])\b[\s,;.:-]*subgrup(?:o)?\s*:?\s*(\d{1,2})\b(?:[\s,;.:-]*categor(?:ia|y)?\s*:?\s*(\d|[a-f])\b)?/g)) {
        const t = `Grup ${m[1].toUpperCase()}, subgrup ${m[2]}${m[3] ? ', categoria ' + m[3].toUpperCase() : ''}`; if (!out.includes(t)) out.push(t); fins.push(m.index + m[0].length); if (out.length >= 4) break;
      }
      return out.length ? { v: out.join(' · '), fi: Math.max(...fins) } : null;
    }],
    ['organ', /(?:organ|organo)\s+de\s+(?:contractacio|contratacion)|poder\s+adjudicador|entitat\s+contractant|entidad\s+contratante|administracio\s+contractant|administracion\s+contratante/g, (w, o) => {
      const t = primeraLinia(o.slice(0, 160)); if (!/^[A-ZÀ-Ý]/.test(t) || t.length < 4 || t.length > 110 || /^(Es|Será|Serà|Ha|Haurà|Podrà|Podrá|El qual|La qual)\b/.test(t)) return null;
      return { v: t, fi: o.indexOf(t) + t.length };
    }],
    ['expedient', /(?:n[uú]m(?:ero)?\.?\s*(?:d'|de(?:l)?\s+)?|n[o°º]\.?\s*(?:d'|de\s+)?)?expedient(?:e)?/g, (w, o) => {
      const m = o.slice(0, 60).match(/^\s*(?:n[úuº°o]m?\.?|n[º°o])?\s*[:.]?\s*([A-Z0-9][A-Za-z0-9/._-]{2,30})/);
      if (!m || !/\d/.test(m[1])) return null; const v = m[1].replace(/[._-]+$/, ''); return { v, fi: m.index + m[0].length };
    }],
    ['cpv', /\bcpv\b/g, (w) => { const m = w.slice(0, 40).match(/(\d{8}(?:-\d)?)/); return m ? { v: m[1], fi: m.index + m[0].length } : null; }],
    ['nom', /(?:titol|objecte|denominacio)\s+(?:del\s+contracte|de\s+l'obra|del\s+projecte)|(?:titulo|objeto|denominacion)\s+del\s+(?:contrato|proyecto)/g, (w, o) => {
      const ls = o.slice(0, 260).replace(/^[\s:.\-–—)]+/, '').split(/\n\s*\n|\s{3,}/)[0].split('\n');
      let t = ls[0];
      for (const l of ls.slice(1)) { if (/^[^:]{0,45}:/.test(l) || /^\s*(?:[A-Z]|\d+)[.)]\s/.test(l) || t.length > 160) break; t += ' ' + l; }
      t = t.split(/(?<=[a-zà-ú0-9)]{3})\.\s/i)[0].replace(/\s+/g, ' ').replace(/[\s.,;:]+$/, '').trim();
      if (t.length < 10 || /^(es|és|serà|sera|será|consisteix|consiste|del present|de aquest|d'aquest|el present)\b/i.test(t)) return null;
      return { v: t.length > 160 ? t.slice(0, 157) + '…' : t, fi: Math.min(260, o.indexOf(t.slice(0, 20)) + t.length) };
    }],
    ['ubicacio', /emplacament(?:\s+de\s+les\s+obres|\s+de\s+l'obra)?|emplazamiento(?:\s+de\s+las?\s+obras?)?|situacio\s+de\s+les\s+obres|ubicacio\s+de\s+l'obra|localitzacio\s+de\s+l'obra|lloc\s+d'execucio|lugar\s+de\s+ejecucion/g, (w, o) => {
      const t = primeraLinia(o.slice(0, 160)); if (t.length < 4 || t.length > 120 || /^(de|del|i|y|es|és|que)\b/i.test(t)) return null; return { v: t, fi: o.indexOf(t) + t.length };
    }],
    ['superficie', /superficie/g, (w) => { const m = w.slice(0, 90).match(/^[^.\n]{0,50}?(\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*m(?:2|²)/); return m ? { v: imp(m[1]), fi: m.index + m[0].length } : null; }],
  ];

  /* Text d'un PDF: { O (original), N (normalitzat), pags: [inici de cada pàgina] } */
  async function text(blob, avisa) {
    const L = ObradorLectura, doc = await L.obrePdf(blob), n = Math.min(doc.numPages, 250), parts = [], pags = [];
    let len = 0, buides = [];
    for (let i = 1; i <= n; i++) {
      if (avisa && i % 10 === 1) avisa(`Llegint la pàgina ${i} de ${doc.numPages}…`);
      const p = await doc.getPage(i), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
      const its = tc.items.filter((t) => t.str).map((t) => { const [x, y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]); return { s: t.str, x, y, w: t.width, h: Math.hypot(t.transform[2], t.transform[3]) || 8 }; });
      let t = its.reduce((a, q) => a + q.s.trim().length, 0) > 40 ? L.agrupa(its).map((l) => l.text).join('\n') : '';
      if (!t) buides.push(i);
      pags.push(len); t += '\n\n'; parts.push(t); len += t.length;
      p.cleanup();
    }
    // Pàgines escanejades: es llegeixen amb reconeixement de text (fins a 8, que és lent)
    if (buides.length > n / 2) {
      const llegir = buides.slice(0, 8);
      for (const [j, i] of llegir.entries()) {
        if (avisa) avisa(`El plec és escanejat: reconeixent el text de la pàgina ${i} (${j + 1} de ${llegir.length}), pot trigar…`);
        const p = await doc.getPage(i), v2 = p.getViewport({ scale: 2 }), c = document.createElement('canvas');
        c.width = v2.width; c.height = v2.height;
        await p.render({ canvasContext: c.getContext('2d'), viewport: v2, intent: 'print' }).promise;
        const img = await new Promise((ok) => c.toBlob(ok, 'image/png'));
        const r = await L.linies(img); parts[i - 1] = r.linies.map((l) => l.text).join('\n') + '\n\n';
      }
      let k = 0; parts.forEach((t, i) => { pags[i] = k; k += t.length; });
    }
    doc.destroy();
    const O = parts.join('');
    return { O, N: netPos(O), pags, numPages: doc.numPages || n, escanejat: buides.length > n / 2, poques: buides.length };
  }
  /* Treu el títol de clàusula que pugui haver-hi al davant («Clàusula 10. Pagament del preu») */
  const senseTitol = (s) => s.replace(/^\s*(?:(?:cl[àa]usula|article|art[íi]culo|apartat|apartado)\s*[\d.]+[^\n]*|[\dA-Z]{1,3}[.)][^\n.]{0,60}|[^\n.:]{0,50})\n(?=\s*\S)/i, '').replace(/\s+/g, ' ').trim();
  const pagDe = (pags, i) => { let p = 0; while (p + 1 < pags.length && pags[p + 1] <= i) p++; return p + 1; };
  const cita = (O, a, b) => { let s = O.slice(Math.max(0, a), Math.min(O.length, Math.max(b, a + 40))).replace(/\s+/g, ' ').trim(); return s.length > 220 ? s.slice(0, 217) + '…' : s; };

  /* Troba cada camp en un text; torna { camp: {v, pg, cita, ...} } */
  function extreu(T) {
    const out = {}, { O, N, pags } = T;
    for (const [k, re, llig] of REG) {
      re.lastIndex = 0;
      for (const m of N.matchAll(re)) {
        const ini = m.index + m[0].length, r = llig(N.slice(ini, ini + 600), O.slice(ini, ini + 600));
        if (r && r.v != null && r.v !== '') { out[k] = { ...r, pg: pagDe(pags, m.index), cita: cita(O, m.index, ini + (r.fi || 80)) }; break; }
      }
    }
    // IVA: el que es dedueix del pressupost o el primer «IVA ... 21%»
    if (out.licitacio && out.licitacio.iva) out.certIva = { v: out.licitacio.iva + '%', pg: out.licitacio.pg, cita: out.licitacio.cita };
    else {
      const m = N.match(/(?:\biva\b|i\.v\.a\.)[^.%\n]{0,25}?\b(21|10|4)\s?%|\b(21|10|4)\s?%\s*(?:d'|de\s+|del\s+)?(?:l')?(?:iva|i\.v\.a)\b/);
      if (m) out.certIva = { v: (m[1] || m[2]) + '%', pg: pagDe(pags, m.index), cita: cita(O, m.index - 40, m.index + m[0].length + 20) };
    }
    // Retenció de garantia a les certificacions
    const rg = N.match(/(?:retencio|retencion|es\s+retindra|se\s+retendra|retindra|retendra)[^.]{0,120}?(\d{1,2}(?:[.,]\d+)?)\s?%[^.]{0,80}?garantia|garantia[^.]{0,60}?(?:retencio|retencion|retindra|retendra)[^.]{0,60}?(\d{1,2}(?:[.,]\d+)?)\s?%/);
    if (rg) out.retGarantia = { v: +(rg[1] || rg[2]).replace(',', '.'), pg: pagDe(pags, rg.index), cita: cita(O, rg.index, rg.index + rg[0].length) };
    // Termini de cobrament: «dins dels trenta dies següents a l'aprovació de les certificacions»
    const RD = new RegExp(`(?:dins|dintre|dentro|en\\s+el\\s+termini|en\\s+el\\s+plazo|en\\s+un\\s+termini\\s+(?:maxim\\s+)?|en\\s+un\\s+plazo\\s+(?:maximo\\s+)?|a)\\s+(?:dels?\\s+|de\\s+los?\\s+|de\\s+)?(\\d+|${PAR})(?:\\s*\\(\\s*(\\d+)\\s*\\))?\\s+(?:dies|dias)`, 'g');
    for (const m of N.matchAll(RD)) {
      const a = Math.max(0, m.index - 220), ctx = N.slice(a, m.index + 220);
      if (!/(pagament|pago|abonar|abonara|pagara|abonament|abono)/.test(ctx) || !/(certificaci|factura|preu|precio)/.test(ctx)) continue;
      const d = m[2] ? +m[2] : nombre(m[1]); if (!d || d > 180) continue;
      // La frase sencera, per a «Altres condicions de cobrament»
      const ini = Math.max(N.lastIndexOf('.', m.index) + 1, N.lastIndexOf('\n\n', m.index) + 1, m.index - 200), fiP = N.indexOf('.', m.index), fi = fiP < 0 ? m.index + 200 : Math.min(fiP, m.index + 260);
      out.cobDies = { v: d, pg: pagDe(pags, m.index), cita: cita(O, ini, fi) };
      out.cobNotes = { v: senseTitol(O.slice(ini, fi)), pg: out.cobDies.pg, cita: out.cobDies.cita };
      const f = /confirming/.test(ctx) ? 'Confirming' : /pagare/.test(ctx) ? 'Pagaré' : /transferencia/.test(ctx) ? 'Transferència' : '';
      if (f) out.cobForma = { v: f, pg: out.cobDies.pg, cita: out.cobDies.cita };
      break;
    }
    // Penalitzacions per demora
    const pe = N.match(/(\d+(?:[.,]\d+)?)\s*(?:euros|€|eur)?\s*(?:per|por)\s+cada\s+(?:1\.000|1000|mil)\s*(?:euros|€|eur)?/);
    if (pe) {
      const ini = Math.max(N.lastIndexOf('.', pe.index) + 1, pe.index - 120), fiP = N.indexOf('.', pe.index + pe[0].length), fi = fiP < 0 ? pe.index + 160 : Math.min(fiP, pe.index + 200);
      out.penalitzacions = { v: senseTitol(O.slice(ini, fi)), pg: pagDe(pags, pe.index), cita: cita(O, ini, fi) };
    }
    return out;
  }
  /* Uneix el que surt del PCAP i del PPT. El PCAP mana, menys en ubicació i superfície. */
  function uneix(pcap, ppt) {
    const r = {}, tecn = ['ubicacio', 'superficie'];
    new Set([...Object.keys(pcap || {}), ...Object.keys(ppt || {})]).forEach((k) => {
      const a = pcap && pcap[k] && { ...pcap[k], font: 'PCAP' }, b = ppt && ppt[k] && { ...ppt[k], font: 'PPT' };
      r[k] = tecn.includes(k) ? b || a : a || b;
    });
    return r;
  }
  return { text, extreu, uneix, durada, pbl, netPos };
})();

/* ---------- Camps de l'obra ---------- */
const PL_TIPUS = { plecPcap: 'PCAP', plecPpt: 'PPT', docContracte: 'Contracte', docPressupost: 'Pressupost acceptat' };
const PL_NOMS = { plecPcap: 'PCAP · Plec de clàusules administratives particulars', plecPpt: 'PPT · Plec de prescripcions tècniques', docContracte: "Contracte d'obra signat", docPressupost: 'Pressupost acceptat pel client' };
const PL_KS = ['plecPcap', 'plecPpt', 'docContracte', 'docPressupost'];
/* Licitació pública o obra privada: ve d'Estudis (la licitació o el pressupost de l'estudi que ha creat l'obra) i a Obres no es pot canviar.
   Les obres antigues sense aquesta dada es dedueixen: si tenen dades de licitació són públiques; si no, privades. */
const OB_PUB = 'Licitació pública', OB_PRIV = 'Pressupost privat';
function modObra(o) {
  if (!o) return OB_PUB;
  if (o.modalitat) return o.modalitat;
  const e = o.estudiId && S.estudis.find((x) => x.id === o.estudiId), l = e && S.oportunitats.find((x) => x.id === e.oportunitatId);
  if (l) return l.modalitat || OB_PUB;
  return +o.licitacio > 0 || +o.baixa > 0 || o.organ || o.expedient || o.plecPcap || o.plecPpt ? OB_PUB : OB_PRIV;
}
const esObraPriv = (o) => modObra(o) === OB_PRIV;
/* Camps que només tenen sentit en una licitació pública, i els de l'obra privada */
const OB_NOMES_PUB = ['sepPlecs', 'plecPcap', 'plecPpt', 'plecMsg', 'licitacio', 'baixa', 'organ', 'expedient', 'classificacio', 'cpv', 'garDef', 'dirObra', 'dirExec'];
const OB_NOMES_PRIV = ['sepPriv', 'docContracte', 'docPressupost'];
(() => {
  const c = M.obres.camps, i = c.findIndex((f) => f.k === 'nom');
  c.splice(i + 1, 0, { k: 'modalitat', l: 'Tipus', tp: 'modalitat' }, { k: 'sepPriv', l: "Documents del contracte privat", tp: 'sep' },
    { k: 'docContracte', l: PL_NOMS.docContracte, tp: 'plec' }, { k: 'docPressupost', l: PL_NOMS.docPressupost, tp: 'plec' }, { k: 'sepPlecs', l: 'Plecs de la licitació', tp: 'sep', info: "Adjunta el PCAP i el PPT en PDF: es llegeixen i s'omplen les dades de l'obra que s'hi troben. Revisa-les abans de desar." },
    { k: 'plecPcap', l: PL_NOMS.plecPcap, tp: 'plec' }, { k: 'plecPpt', l: PL_NOMS.plecPpt, tp: 'plec' }, { k: 'plecMsg', tp: 'plecmsg' });
  const j = c.findIndex((f) => f.k === 'sepCob');
  c.splice(j < 0 ? c.length : j, 0, { k: 'sepCon', l: 'Contracte', tp: 'sep' },
    { k: 'organ', l: 'Òrgan de contractació', tp: 'text' }, { k: 'expedient', l: 'Núm. d\'expedient', tp: 'text' },
    { k: 'terminiMesos', l: 'Termini d\'execució (mesos)', tp: 'num' }, { k: 'classificacio', l: 'Classificació exigida', tp: 'text' },
    { k: 'garDef', l: 'Garantia definitiva (%)', tp: 'pct' }, { k: 'revisioPreus', l: 'Revisió de preus', tp: 'text', ph: 'No procedeix / Sí, fórmula…' },
    { k: 'cpv', l: 'Codi CPV', tp: 'text' }, { k: 'penalitzacions', l: 'Penalitzacions per demora', tp: 'text', w: 1 });
  const s = document.createElement('style');
  s.textContent = `.plec-slot{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.plec-slot .small{overflow-wrap:anywhere}
  .fld.plec-ok input,.fld.plec-ok select,.fld.plec-ok textarea{border-color:var(--ok);box-shadow:0 0 0 1px var(--ok)}
  .fld.plec-dif input,.fld.plec-dif select{border-color:var(--warn)}
  .plec-src{font-size:12px;color:var(--muted);overflow-wrap:anywhere}.plec-src b{color:var(--ink);font-weight:500}
  #plec-msg ul{margin:6px 0 0;padding-left:18px}#plec-msg{font-size:13px}`;
  document.head.append(s);
})();

/* Fitxes laterals sense comentaris: l'explicació, si cal, va en una ⓘ al costat del nom de la casella */
function infoEtq(h, f) {
  if (!f || !f.info) return h;
  const b = `<button type="button" class="info-i" data-info="${esc(f.info)}" title="${esc(f.info)}" aria-label="Informació: ${esc(f.info)}">ⓘ</button>`;
  return h.includes('</label>') ? h.replace('</label>', ' ' + b + '</label>') : h.replace('</b>', '</b> ' + b);
}
(() => {
  const INFO = {
    certTitol: ["Títol de l'obra a les certificacions", "Si es deixa en blanc, surt el nom de l'obra."],
    certClient: ['Client de les certificacions', "Si es deixa en blanc, surt el client de l'obra."],
    estructura: ["Cost d'estructura (%)", "Si es deixa en blanc, s'aplica el percentatge general de l'empresa."],
    costDirPrev: ['Cost directe previst (€)', 'Si es deixa en blanc, es calcula amb les partides.'],
    certIva: ['IVA al client', "S'aplica a les certificacions i a les factures."],
    garMesos: ['Retorn de la garantia (mesos)', "Comptats des de la fi de l'obra."],
    cobDies: ['Termini de cobrament (dies)', 'Comptats des de la data de la factura.'],
    pagDies: ['Termini de pagament (dies)', 'Comptats des de la data de la factura.'],
    costReal: ['Altres costos reals (€)', "Costos que no arriben per compres, factures ni parts."],
  };
  for (const mk of ['obres', 'partides', 'modificats']) M[mk].camps.forEach((f) => { const x = INFO[f.k]; if (x) { f.l = x[0]; f.info = x[1]; } });
  const s = document.createElement('style');
  s.textContent = '.info-i{border:0;background:none;color:var(--muted);font:inherit;font-size:14px;line-height:1;padding:0 2px;cursor:help;vertical-align:baseline}.info-i:hover,.info-i:focus-visible{color:var(--ink)}';
  document.head.append(s);
})();
document.addEventListener('click', (e) => { const b = e.target.closest('.info-i'); if (!b) return; e.preventDefault(); e.stopPropagation(); toast(b.dataset.info); }, true);
const PLF = {}; // fitxers adjuntats encara sense desar: { plecPcap: File, plecPpt: File, docContracte: File, docPressupost: File }
let OBF_ID = null; // obra que s'està editant (per saber-ne el tipus en pintar el formulari)
const _fieldPl = fieldHtml;
fieldHtml = function (f, v) {
  if (f.tp === 'modalitat') { const fm = OBF_ID != null ? obra(OBF_ID) : null, pr = esObraPriv(fm); return `<div class="fld w"><label>Tipus d'obra</label><div><span class="pill ${pr ? 't-info' : 't-neu'}">${pr ? 'Obra privada' : 'Licitació pública'}</span></div></div>`; }
  if (f.tp === 'sep') return infoEtq(_fieldPl(f, v).replace('<div class="fld w"', `<div data-sep="${esc(f.k)}" class="fld w"`), f);
  if (f.tp === 'plec') return `<div class="fld w"><label for="plf-${f.k}">${esc(f.l)}</label><input type="hidden" name="${f.k}" value="${esc(v || '')}"><div class="plec-slot" data-plec="${f.k}"></div></div>`;
  if (f.tp === 'plecmsg') return `<div class="fld w"><div id="plec-msg" class="small" aria-live="polite"></div></div>`;
  return infoEtq(_fieldPl(f, v), f);
};
function plecSlot(k) {
  const b = document.querySelector(`[data-plec="${k}"]`), fm = $('#frm'); if (!b || !fm) return;
  const d = S.fitxers.find((x) => x.id === fm.elements[k].value && !x.paperera), p = PLF[k], pot = CANWRITE && ASSETS;
  b.innerHTML = (p ? `<span class="small">${esc(p.name)} (es desarà amb l'obra)</span><button type="button" class="btn sm" data-plv="${k}">Veure</button>`
    : d ? `<span class="small">${esc(d.nom)}</span><button type="button" class="btn sm" data-act="veuDoc" data-id="${esc(d.id)}">Veure</button>${(pot || CANWRITE) && k.startsWith('plec') ? `<button type="button" class="btn sm" data-pll="${k}">Torna a llegir</button>` : ''}`
      : '<span class="small">Sense document.</span>')
    + (pot ? `<label class="btn sm ${p || d ? '' : 'pri'}" for="plf-${k}">${p || d ? 'Canvia' : k.startsWith('plec') ? 'Adjunta i llegeix' : 'Adjunta'}</label><input type="file" id="plf-${k}" data-plf="${k}" accept=".pdf" hidden>` : '');
}
const _openPl = openForm;
openForm = function (mk, id, def) {
  if (mk === 'obres' && !id) { toast("Les obres es creen des d'Estudis, a partir de l'estudi de la licitació o del pressupost."); return; }
  PL_KS.forEach((k) => { delete PLF[k]; delete PL_LLEGITS[k]; }); PL_POSATS.clear(); PL_IA = null;
  OBF_ID = mk === 'obres' ? id : null;
  _openPl(mk, id, def);
  if (mk === 'obres' && $('#frm') && $('#frm').dataset.mk === 'obres') {
    PL_KS.forEach(plecSlot);
    const amaga = esObraPriv(obra(id)) ? OB_NOMES_PUB : OB_NOMES_PRIV, fm = $('#frm');
    amaga.forEach((k) => { const el = fm.elements[k] || document.getElementById('fld-' + k) || (k === 'plecMsg' && document.getElementById('plec-msg')); const w = el && el.closest ? el.closest('.fld') : null; if (w) w.style.display = 'none'; });
    document.querySelectorAll('#frm [data-sep]').forEach((s) => { if (amaga.includes(s.dataset.sep)) s.style.display = 'none'; });
  }
};

/* ---------- Lectura i omplert del formulari ---------- */
const PL_LLEGITS = {}; // camp de plec → resultat de la lectura
let plecTorn = 0;
async function plecLlegeix(k, blob) {
  const m = $('#plec-msg'), fm = $('#frm'), torn = ++plecTorn;
  m.textContent = `Llegint el ${PL_TIPUS[k]}…`;
  try {
    const T = await ObradorPlecs.text(blob, (t) => { if (torn === plecTorn) m.textContent = `${PL_TIPUS[k]}: ${t}`; });
    PL_LLEGITS[k] = { r: ObradorPlecs.extreu(T), T, b: blob }; PL_IA = null;
  } catch (e) { if (fm.isConnected) m.textContent = `No s'ha pogut llegir el ${PL_TIPUS[k]}. ${PLF[k] ? 'Es desarà igualment; entra les dades a mà.' : ''}`; return; }
  if (!fm.isConnected || torn !== plecTorn) return;
  plecOmple();
}
const PL_ETIQ = { licitacio: 'Pressupost base de licitació', certIva: 'IVA', terminiMesos: 'Termini d\'execució', garMesos: 'Termini de garantia', garDef: 'Garantia definitiva', retGarantia: 'Retenció de garantia', cobDies: 'Termini de cobrament', cobForma: 'Forma de cobrament', cobNotes: 'Condicions de cobrament', revisioPreus: 'Revisió de preus', penalitzacions: 'Penalitzacions', classificacio: 'Classificació', organ: 'Òrgan de contractació', expedient: 'Expedient', cpv: 'CPV', nom: 'Nom de l\'obra', ubicacio: 'Ubicació', superficie: 'Superfície', client: 'Client' };
const PL_ORDRE = ['nom', 'organ', 'client', 'expedient', 'cpv', 'ubicacio', 'superficie', 'licitacio', 'certIva', 'terminiMesos', 'classificacio', 'garDef', 'garMesos', 'retGarantia', 'cobDies', 'cobForma', 'cobNotes', 'revisioPreus', 'penalitzacions'];
const plFmt = (k, v) => (k === 'licitacio' ? MF2.format(v) : ['garDef', 'retGarantia'].includes(k) ? coI(v) + '%' : k === 'terminiMesos' || k === 'garMesos' ? coI(v) + ' mesos' : k === 'cobDies' ? v + ' dies' : k === 'superficie' ? coI(v) + ' m²' : String(v));
let PL_PROP = {}, PL_IA = null;
/* Lectura amb IA (si la web la té activada): el servidor torna { camps: { licitacio: { v, font: 'PCAP', pg, cita }, ... } } amb les mateixes claus */
async function plecIA() {
  const m = $('#plec-msg'), fm = $('#frm'), docs = {};
  for (const k of ['plecPcap', 'plecPpt']) if (PL_LLEGITS[k]) docs[PL_TIPUS[k].toLowerCase()] = await ObradorIA.fitxerB64(PL_LLEGITS[k].b);
  m.textContent = 'La IA està llegint els plecs, pot trigar un minut…';
  let r;
  try {
    r = await ObradorIA.crida('dades-obra', { ...docs, camps: PL_ORDRE.filter((k) => k !== 'client') });
    if (!fm.isConnected) return; PL_IA = (r && r.camps) || {};
  } catch (e) { if (fm.isConnected) { PL_IA = null; plecOmple(); m.insertAdjacentHTML('afterbegin', `<div style="color:var(--bad)">${esc((e && e.msg) || 'No s\'ha pogut llegir amb IA.')} Es mantenen les dades llegides abans.</div>`); } return; }
  plecOmple();
  if (r && Array.isArray(r.dubtes) && r.dubtes.length) m.insertAdjacentHTML('beforeend', `<ul class="lot-av">${r.dubtes.map((d) => `<li>${esc(String(d))}</li>`).join('')}</ul>`);
}
const PL_POSATS = new Map(); // camps omplerts des dels plecs en aquest formulari
function plecOmple() {
  const fm = $('#frm'), m = $('#plec-msg'); if (!fm || !m) return;
  const e = fm.elements, rec = fm.dataset.id ? S.obres.find((x) => x.id === fm.dataset.id) : null;
  const pc = PL_LLEGITS.plecPcap, pt = PL_LLEGITS.plecPpt, r = ObradorPlecs.uneix(pc && pc.r, pt && pt.r);
  if (PL_IA) for (const [k, x] of Object.entries(PL_IA)) if (x && x.v != null && x.v !== '') r[k] = { font: 'plec', ...x, ia: 1, cita: x.cita || '' };
  if (r.organ && !r.client) r.client = { ...r.organ };
  fm.querySelectorAll('.plec-src').forEach((x) => x.remove()); fm.querySelectorAll('.plec-ok,.plec-dif').forEach((x) => x.classList.remove('plec-ok', 'plec-dif'));
  const posats = [], difs = [], avisos = [];
  PL_PROP = r;
  for (const k of PL_ORDRE) {
    const x = r[k], el = e[k]; if (!x || !el) continue;
    let v = x.v;
    if (k === 'certIva') v = CO_IVA.find((o) => o === v) || v;
    if (k === 'cobForma' && ![...el.options].some((o) => o.value === v)) continue;
    const ara = String(el.value ?? ''), buitR = !rec || rec[k] == null || rec[k] === '';
    const buidaV = ara === '' || (k === 'certIva' && buitR) || (k === 'nom' && !rec && !ara.trim());
    const fld = el.closest('.fld'), src = (t) => fld.insertAdjacentHTML('beforeend', `<div class="plec-src">${t}</div>`);
    const de = `${x.font}${x.pg ? ` pàg. ${x.pg}` : ''}${x.ia ? ' (llegit amb IA)' : ''}`, ci = x.cita ? `«${esc(x.cita)}»` : '';
    const nostre = PL_POSATS.has(k) && String(PL_POSATS.get(k)) === ara; // l'havíem posat i no s'ha tocat
    if (String(v) === ara && !buidaV && !nostre) { src(`Coincideix amb el ${de}.`); continue; }
    if (buidaV || nostre) {
      el.value = v; fld.classList.add('plec-ok'); posats.push(PL_ETIQ[k]); PL_POSATS.set(k, el.value);
      src(`<b>Del ${de}:</b> ${ci}`);
      if (k === 'licitacio' && x.amb) avisos.push('El pressupost de licitació trobat podria incloure l\'IVA: comprova\'l.');
    } else {
      fld.classList.add('plec-dif'); difs.push(PL_ETIQ[k]);
      src(`<b>El ${de} diu: ${esc(plFmt(k, v))}</b> ${CANWRITE ? `<button type="button" class="btn sm" data-plu="${k}">Usa-ho</button>` : ''}<br>${ci}`);
    }
  }
  const llegits = [pc && 'PCAP', pt && 'PPT'].filter(Boolean), T = [pc, pt].filter(Boolean);
  if (T.some((q) => q.T.escanejat)) avisos.push('Algun plec és escanejat: només se n\'han pogut llegir les primeres pàgines. Revisa-ho tot.');
  const falten = ['licitacio', 'terminiMesos', 'garMesos', 'garDef', 'cobDies', 'revisioPreus', 'penalitzacions', 'classificacio'].filter((k) => !r[k]).map((k) => PL_ETIQ[k]);
  if (!pc) avisos.push('Encara no hi ha el PCAP: és on hi ha l\'import, els terminis, la garantia i les condicions de pagament.');
  m.innerHTML = `<b>${llegits.join(' i ')} llegit${llegits.length > 1 ? 's' : ''}.</b> ${posats.length ? `Omplert (en verd, amb la pàgina d'on surt): ${esc(posats.join(', '))}.` : 'No s\'ha omplert cap camp buit.'}`
    + (difs.length ? ` <span style="color:var(--warn)">No tocats perquè ja tenien un valor diferent: ${esc(difs.join(', '))}. Tria «Usa-ho» si cal.</span>` : '')
    + (falten.length && pc ? `<br><span class="muted">No trobat: ${esc(falten.join(', '))}.</span>` : '')
    + (avisos.length ? `<ul class="lot-av">${avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '')
    + '<br>Revisa els camps marcats i desa l\'obra.'
    + (typeof ObradorIA !== 'undefined' && ObradorIA.crida && !PL_IA ? ' <button type="button" class="btn sm" data-plia="1">Llegeix-ho amb IA</button>' : '');
  fm.dispatchEvent(new Event('input', { bubbles: true }));
}
document.addEventListener('change', (ev) => {
  const t = ev.target; if (!t.dataset || !t.dataset.plf) return;
  const k = t.dataset.plf, f = t.files[0]; t.value = ''; if (!f) return;
  if (fext(f.name) !== 'pdf') { toast('Els plecs s\'han d\'adjuntar en PDF.'); return; }
  if (f.size > 20 * 1048576) { toast(`«${f.name}» supera el límit de 20 MB.`); return; }
  PLF[k] = f; plecSlot(k); if (k.startsWith('plec')) plecLlegeix(k, f);
});
document.addEventListener('click', async (ev) => {
  const v = ev.target.closest('[data-plv]'); if (v) { const f = PLF[v.dataset.plv]; if (f) visor(f.name, async () => f); return; }
  const u = ev.target.closest('[data-plu]');
  if (u) {
    const k = u.dataset.plu, x = PL_PROP[k], fm = $('#frm'); if (!x || !fm) return;
    fm.elements[k].value = k === 'certIva' ? CO_IVA.find((o) => o === x.v) || x.v : x.v; PL_POSATS.set(k, fm.elements[k].value);
    const fld = fm.elements[k].closest('.fld'); fld.classList.remove('plec-dif'); fld.classList.add('plec-ok'); u.remove();
    fm.dispatchEvent(new Event('input', { bubbles: true })); return;
  }
  if (ev.target.closest('[data-plia]')) { plecIA(); return; }
  const l = ev.target.closest('[data-pll]');
  if (l) {
    const k = l.dataset.pll, fm = $('#frm'), d = S.fitxers.find((x) => x.id === fm.elements[k].value), ver = d && curVer(d);
    if (!ver || !ver.asset) { toast('Aquest document no té cap fitxer.'); return; }
    $('#plec-msg').textContent = `Baixant el ${PL_TIPUS[k]}…`;
    try { const b = await baixaDoc(ver.asset); plecLlegeix(k, b.type === 'application/pdf' ? b : new Blob([b], { type: 'application/pdf' })); } catch (e) { $('#plec-msg').textContent = 'No s\'ha pogut baixar el document. Comprova la connexió.'; }
  }
});

/* ---------- Desa: puja els plecs a Documents de l'obra ---------- */
const _savePl = saveForm;
let desantPl = false;
saveForm = async function () {
  const fm = $('#frm');
  if (!fm || fm.dataset.mk !== 'obres' || !PL_KS.some((k) => PLF[k])) return _savePl();
  if (desantPl) return;
  const { o } = readForm();
  if (M.obres.camps.some((f) => f.req && (o[f.k] == null || o[f.k] === ''))) return _savePl();
  desantPl = true;
  try {
    if (!fm.dataset.id) fm.dataset.id = newId('ob'); // obra nova: els plecs ja van a la seva carpeta
    for (const k of PL_KS) {
      const f = PLF[k]; if (!f) continue;
      toast(`Pujant el ${PL_TIPUS[k]}…`);
      const r = await ASSETS.upload(f, { type: 'application/pdf' }), ver = { asset: r.id, nom: f.name, mida: r.sizeBytes, tipus: r.contentType, data: new Date().toISOString(), per: (ME && ME.id) || null };
      const ant = S.fitxers.find((x) => x.id === fm.elements[k].value && !x.paperera && x.owner === fm.dataset.id);
      if (ant) { const { id, ...rest } = ant; await save('fitxers', ant.id, { ...rest, versions: [...(ant.versions || []), ver] }); }
      else { const id = newId('f'); await save('fitxers', id, { nom: f.name, owner: fm.dataset.id, carpeta: '02 Contracte i pressupost', etiquetes: PL_TIPUS[k], versions: [ver] }); fm.elements[k].value = id; }
      delete PLF[k];
    }
  } catch (e) { toast('No s\'ha pogut pujar algun plec. No s\'ha desat res de l\'obra.'); return; } finally { desantPl = false; }
  return _savePl();
};

/* ---------- Resum de l'obra: dades del contracte ---------- */
function plecPanel(id) {
  const o = obra(id) || {}, dd = (l, v) => (v === '' || v == null ? '' : `<dt>${l}</dt><dd>${v}</dd>`);
  const doc = (k) => { const d = S.fitxers.find((x) => x.id === o[k] && !x.paperera); return d ? `<button class="btn sm" data-act="veuDoc" data-id="${esc(d.id)}">${PL_TIPUS[k]}</button>` : ''; };
  const pr = esObraPriv(o), docs = pr ? doc('docContracte') + doc('docPressupost') : doc('plecPcap') + doc('plecPpt');
  const fi = o.inici && +o.terminiMesos ? (() => { const d = new Date(o.inici + 'T12:00:00'); d.setDate(d.getDate() + Math.round(+o.terminiMesos * 30.4)); return d.toISOString().slice(0, 10); })() : '';
  const files = [pr ? '' : dd('Òrgan de contractació', esc(o.organ || '')), pr ? '' : dd('Expedient', esc(o.expedient || '')), dd('Termini d\'execució', +o.terminiMesos ? `${coI(o.terminiMesos)} mesos${fi ? ` <span class="small">(des de l'inici, acabaria el ${fmtD(fi)})</span>` : ''}` : ''),
    pr ? '' : dd('Classificació', esc(o.classificacio || '')), pr ? '' : dd('Garantia definitiva', o.garDef != null && o.garDef !== '' ? coI(o.garDef) + '%' : ''), dd('Revisió de preus', esc(o.revisioPreus || '')),
    dd('Penalitzacions', esc(o.penalitzacions || '')), pr ? '' : dd('CPV', esc(o.cpv || ''))].join('');
  if (pr) return !files && !docs ? (CANWRITE ? `<section class="panel" style="margin-bottom:16px"><h2>Contracte<span class="sp"></span><button class="btn sm pri" data-act="edit" data-mk="obres" data-id="${esc(id)}">Adjunta el contracte</button></h2><div class="pb small">Obra privada: adjunta el contracte d'obra signat i el pressupost acceptat pel client.</div></section>` : '')
    : `<section class="panel" style="margin-bottom:16px"><h2>Contracte<span class="sp"></span>${docs}${CANWRITE ? `<button class="btn sm" data-act="edit" data-mk="obres" data-id="${esc(id)}">${docs ? 'Canvia' : 'Adjunta el contracte'}</button>` : ''}</h2><div class="pb">${files ? `<dl class="meta">${files}</dl>` : '<span class="small">Encara no hi ha dades del contracte.</span>'}</div></section>`;
  if (!files && !docs) return CANWRITE ? `<section class="panel" style="margin-bottom:16px"><h2>Contracte i plecs<span class="sp"></span><button class="btn sm pri" data-act="edit" data-mk="obres" data-id="${esc(id)}">Adjunta el PCAP i el PPT</button></h2><div class="pb small">Adjunta els plecs de la licitació i s'omplen sols l'import, els terminis, la garantia, les condicions de cobrament, la revisió de preus i les penalitzacions.</div></section>` : '';
  return `<section class="panel" style="margin-bottom:16px"><h2>Contracte i plecs<span class="sp"></span>${docs}${CANWRITE ? `<button class="btn sm" data-act="edit" data-mk="obres" data-id="${esc(id)}">${docs ? 'Canvia' : 'Adjunta els plecs'}</button>` : ''}</h2>
  <div class="pb">${files ? `<dl class="meta">${files}</dl>` : '<span class="small">Encara no hi ha dades del contracte.</span>'}</div></section>`;
}
const _panelPl = econPanel;
econPanel = function (id) { return _panelPl(id) + plecPanel(id); };
