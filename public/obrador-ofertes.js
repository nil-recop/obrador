/* Lectura de les partides d'una oferta (PDF, imatge o Excel) i relació amb les línies del comparatiu.
   1) Es reconstrueix la taula de l'oferta: capçalera (codi, descripció, unitat, quantitat, preu, import) i files, encara que la descripció ocupi diverses línies.
   2) Cada partida de l'oferta es relaciona amb la línia del comparatiu que més s'hi assembla (codi, paraules, unitat i quantitat).
   3) El que és clar es posa al preu del proveïdor; el dubtós es marca per revisar; el que no casa amb cap línia es posa en una fila nova. */
const OfertaLectura = (() => {
  const net = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`´]/g, "'");
  const UT = /^(m|ml|m\.l\.|m2|m²|m3|m³|ut|u|ud|uds|un|und|unid|unidad|unidades|unitat|unitats|h|hr|hora|horas|hores|kg|t|tn|tm|tonelada|toneladas|tona|tones|pa|p\.a\.?|l|mes|meses|mesos|me|dia|dias|dies|d|km|viaje|viatge|conj|cj|cjt|jornada|jor|setmana|semana|sem|%)\.?$/;
  const UTN = { u: 'ut', ud: 'ut', uds: 'ut', un: 'ut', und: 'ut', unid: 'ut', unidad: 'ut', unidades: 'ut', unitat: 'ut', unitats: 'ut', m2: 'm²', m3: 'm³', ml: 'm', 'm.l.': 'm', tn: 't', tm: 't', tonelada: 't', toneladas: 't', tona: 't', tones: 't', meses: 'mes', mesos: 'mes', me: 'mes', 'p.a': 'PA', 'p.a.': 'PA', pa: 'PA', hr: 'h', hora: 'h', horas: 'h', hores: 'h', dias: 'dia', dies: 'dia', d: 'dia', semana: 'setmana', sem: 'setmana', viaje: 'viatge' };
  const unitat = (s) => { const n = net(s).replace(/\.$/, '').trim(); return UT.test(n) ? UTN[n] || UTN[n + '.'] || n : ''; };
  const NUM = /^[-−]?\s?(?:\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)$/;
  function nombre(s) {
    let t = String(s || '').replace(/€|eur(os)?|\/\s?\w+\.?$/gi, '').replace(/\s/g, '').replace(/−/g, '-').trim();
    if (!t || !NUM.test(t)) return NaN;
    const c = t.lastIndexOf(','), p = t.lastIndexOf('.');
    if (c > -1 && p > -1) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (c > -1) t = t.split(',').length > 2 ? t.replace(/,/g, '') : t.replace(',', '.');
    else if (p > -1 && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return +t;
  }
  /* Una cel·la amb nombre: «84.00 €», «20,86€», «1 Mes», «40.00€/Ud», «21%» */
  function valor(s) {
    let t = String(s || '').trim(), eur = false;
    if (/%\s*$/.test(t)) return { pct: true };
    if (/^(€|eur(?:os)?)\s*/i.test(t)) { eur = true; t = t.replace(/^(€|eur(?:os)?)\s*/i, ''); }
    const m = t.match(/^([-−]?[\d.,\s]*\d)\s*(€|eur(?:os)?)?\s*(?:\/\s*([\wº².³]+))?\s*([a-zA-Zº²³.]+)?$/i);
    if (!m) return null;
    const n = nombre(m[1]); if (!isFinite(n)) return null;
    return { n, eur: eur || !!m[2], ut: unitat(m[3] || m[4] || '') };
  }
  const CAP = [
    ['codi', /^(codi|c[oó]digo|cod\.?|ref\.?|refer[eè]ncia|referencia|article|art[ií]culo|partida|item|n[ºo°]\.?|producto|producte|l[ií]nia|l[ií]nea|pos\.?)$/],
    ['ut', /^(u\.?|ut\.?|ud\.?|uds\.?\s*de\s*medida|ud\.?\s*de\s*medida|unitat|unidad|u\.?\s?m\.?|medida|unit)$/],
    ['q', /^(quantitat|cantidad|cant\.?|q\.?|uds\.?|unidades|unitats|amidament|medici[oó]n|n\.?\s?unid\.?)$/],
    ['p', /(^preu|^precio|^p\.?\s?u\.?$|^pvp|^tarifa|€\s?\/\s?u|unitari|unitario)/],
    ['imp', /(^import|^importe|^subtotal|^base|^total\s*(sin|sense|net|neto)|^neto)/],
    ['tot', /^total/],
    ['nul', /^(iva|i\.v\.a\.?|dto\.?|desc\.?|dte\.?|%|descuento|descompte)$/],
    ['desc', /(descripci|concepte|concepto|denominaci|designaci|tipo\s|tipus\s|producte|producto|servei|servicio|residu|material|detalle|detall)/],
  ];
  function capcalera(l) {
    const cs = l.cel.map((c) => { const n = net(c.s).replace(/\s+/g, ' ').trim(); const k = (CAP.find(([, re]) => re.test(n)) || [])[0]; return k ? { k, x: c.x, w: c.w, s: c.s } : null; });
    const ks = cs.filter(Boolean), tipus = new Set(ks.map((x) => x.k));
    // Matriu: una columna de descripció i diverses columnes de preu amb una etiqueta curta (5M3, 9M3, 12M3…)
    const altres = l.cel.filter((c, i) => !cs[i] && c.s.trim().length <= 14 && !/€|eur/i.test(c.s) && /\d|^[a-z]{1,4}$/i.test(c.s) && !/[a-z]{5,}/i.test(c.s));
    if (ks.length === 1 && ks[0].k === 'desc' && ks[0].s.length <= 25 && altres.length >= 2 && altres.length === l.cel.length - 1) return [ks[0], ...altres.map((c) => ({ k: 'var', x: c.x, w: c.w, s: c.s.trim() }))].map((c) => ({ ...c, mig: c.x + c.w / 2 }));
    if (ks.length < 2 || ks.length < l.cel.length * 0.6) return null;
    if (!(tipus.has('desc') && (tipus.has('p') || tipus.has('imp') || tipus.has('tot') || tipus.has('q')))) return null;
    return ks.map((c) => ({ ...c, mig: c.x + c.w / 2 }));
  }
  const PEU = /^(total|base imponible|base imposable|suma|subtotal|import total|importe total|i\.?v\.?a|forma de pago|forma de pagament|condiciones|condicions|observacions|observaciones|validesa|validez|notas|notes)\b/;
  /* Etiquetes de formulari que no són descripció */
  const ETIQ = /^(periodo|periode|per[ií]odo|fecha|data|calendario|calendari|informaci[oó]n adicional|informacio addicional|observaciones|observacions|nota|notas|notes|lugar|lloc|plazo|termini|forma de pago|forma de pagament|recordatorio|de lunes a|correspondientes)\b/;
  const codiOk =(s) => /\d/.test(s) && /^[A-Za-z0-9][\w./-]{1,24}$/.test(String(s).trim());
  /* Partides d'un document llegit en línies */
  function deLinies(ls) {
    // Línies que es repeteixen a diverses pàgines (capçaleres i peus de pàgina): fora, tret de les capçaleres de taula
    const pgs = {}; ls.forEach((l) => { const k = l.text + '@' + Math.round((l.y || 0) / 6); (pgs[k] = pgs[k] || new Set()).add(l.pg); });
    const repetida = (l) => (pgs[l.text + '@' + Math.round((l.y || 0) / 6)] || new Set()).size > 1 && !unitat(l.text) && !/\d[.,]\d{2}/.test(l.text);
    const items = []; let cap = null, it = null, context = '';
    const tanca = () => { if (it && (it.p != null || it.imp != null || it.tot != null) && it.desc.trim()) items.push(it); it = null; };
    let darrer = '', pend = [];
    ls.forEach((l0) => {
      const h = capcalera(l0);
      if (h) { tanca(); cap = h; context = ''; darrer = ''; pend = []; return; }
      if (!cap) return;
      if (repetida(l0)) return;
      if (/^p[aà]gina\s+\d|^\d+\s*\/\s*\d+$|^page\s+\d/i.test(net(l0.text))) return;
      if (/^\d{1,2}\.\s+[A-ZÀ-Ú][A-ZÀ-Ú\s.,'-]{4,}$/.test(l0.text.trim())) { tanca(); cap = null; return; }
      // Una cel·la de totals o condicions tanca la taula; el que hi ha abans encara és de la darrera partida
      const kp = l0.cel.findIndex((c) => PEU.test(net(c.s)) && !(net(c.s).length > 60));
      const l = kp < 0 ? l0 : { ...l0, cel: l0.cel.slice(0, kp) };
      const acaba = kp >= 0;
      if (acaba && !l.cel.length) { tanca(); cap = null; return; }
      const colDe = (c) => { const m = c.x + c.w / 2; return cap.slice().sort((a, b) => Math.min(Math.abs(a.mig - m), Math.abs(a.x - c.x)) - Math.min(Math.abs(b.mig - m), Math.abs(b.x - c.x)))[0]; };
      // Cada cel·la a la columna de capçalera més propera
      const fila = {};
      l.cel.forEach((c) => {
        const col = colDe(c);
        (fila[col.k] = fila[col.k] || []).push(c.s);
      });
      if (cap.some((c) => c.k === 'var')) {
        const t0 = (fila.desc || []).join(' ').trim(), vals = [];
        l.cel.forEach((c) => { const col = colDe(c), v = col.k === 'var' && valor(c.s); if (v && !v.pct) vals.push({ col, v }); });
        if (!vals.length) { if (t0) pend.push(t0); if (acaba) { cap = null; } return; }
        const d0 = [...pend, t0].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); pend = [];
        if (d0.length > 2) vals.forEach(({ col, v }) => items.push({ codi: '', desc: `${d0} — ${col.s}`, ut: v.ut || '', q: null, p: v.n, imp: null, tot: null, pg: l.pg, matriu: col.s }));
        if (acaba) cap = null;
        return;
      }
      const descs = cap.filter((c) => c.k === 'desc'), multi = descs.length > 1;
      let txt = (fila.desc || []).join(' ').trim();
      const codi = (fila.codi || []).join(' ').trim(), vs = {};
      for (const k of ['q', 'p', 'imp', 'tot', 'ut']) { const v = (fila[k] || []).map(valor).filter((x) => x && !x.pct); if (v.length) vs[k] = v[0]; }
      if (fila.q && !vs.q) { const u = unitat((fila.q || []).join(' ')); if (u) vs.qu = u; }
      const utTxt = (fila.ut || []).map(unitat).find(Boolean) || '';
      const nums = vs.p || vs.imp || vs.tot || vs.q;
      const nomesUt = !codi && !nums && txt && unitat(txt);
      // Continuació de la descripció: comença en minúscula, o la línia anterior acaba amb una preposició o sense punt i aquesta comença amb xifra
      const segueix = darrer && (/^[a-zà-ú(]/.test(txt) || /\b(de|del|dels|a|i|amb|en|per|la|el|les|els|y|con|para|por|las|los|o|sobre|fins|hasta|entre)$/i.test(darrer) || (/^\d/.test(txt) && !/[.;:]$/.test(darrer)));
      const pagat = it && (it.p != null || it.imp != null || it.tot != null), ambCodi = cap.some((c) => c.k === 'codi');
      // Amb diverses columnes de descripció (p. ex. «Tipus de mòdul» i «Concepte»), cada línia amb preu és una partida i la primera columna en fa de títol
      const dc = multi ? (() => { const o = {}; l.cel.forEach((c) => { const col = colDe(c); if (col.k === 'desc' && !ETIQ.test(net(c.s))) (o[descs.indexOf(col)] = o[descs.indexOf(col)] || []).push(c.s); }); return o; })() : null;
      if (multi) txt = (dc[descs.length - 1] || []).join(' ').trim();
      const comenca = codiOk(codi) || (pagat && nums) || (!ambCodi && txt && pagat && !nomesUt && !segueix && /^[A-ZÀ-Ú0-9(¿"«]/.test(txt));
      if (comenca || !it) {
        if (multi && codiOk(codi)) context = (dc[0] || []).join(' ');
        tanca(); it = { codi: codiOk(codi) ? codi : '', desc: '', ut: '', q: null, p: null, imp: null, tot: null, pg: l.pg, ctx: multi ? context : '' }; darrer = '';
      } else if (multi && !nums && (dc[0] || []).length && !it.desc && /^[\d,.xX/ mM]+$/.test((dc[0] || []).join(' '))) { context = (context + ' ' + dc[0].join(' ')).trim(); it.ctx = context; }
      if (nomesUt) { if (!it.ut) it.ut = unitat(txt); if (acaba) { tanca(); cap = null; } return; }
      if (ETIQ.test(net(txt)) || /:\s*$/.test(txt)) txt = '';
      if (!comenca && pagat && !nums && !codi && txt && !segueix) txt = '';
      if (txt) darrer = txt;
      if (txt && !(ambCodi && !codiOk(codi) && codi && !nums && !it.desc)) it.desc = (it.desc + ' ' + txt).trim();
      if (utTxt && !it.ut) it.ut = utTxt;
      if (vs.q && it.q == null) { it.q = vs.q.n; if (vs.q.ut && !it.ut) it.ut = vs.q.ut; }
      if (vs.p && it.p == null) { it.p = vs.p.n; if (vs.p.ut && !it.ut) it.ut = vs.p.ut; }
      if (vs.imp && it.imp == null) it.imp = vs.imp.n;
      if (vs.tot && it.tot == null) it.tot = vs.tot.n;
      if (acaba) { tanca(); cap = null; }
    });
    tanca();
    return items.map(completa).filter(Boolean);
  }
  /* Preu, quantitat i import coherents; si la taula només té el total, el preu és total ÷ quantitat */
  function completa(it) {
    const r = { ...it, desc: (it.ctx && !it.desc.startsWith(it.ctx) ? it.ctx + ' — ' : '') + it.desc.replace(/\s+/g, ' ').trim(), dubtes: [] };
    delete r.ctx;
    if (r.matriu) { r.dubtes.push(`preu de la columna «${r.matriu}» d'una taula de preus`); delete r.matriu; }
    if (r.imp == null && r.tot != null && r.p == null) r.imp = r.tot;
    // Paràgrafs de condicions amb alguna xifra (codis postals, imports d'assegurança…): no són partides
    const nw = r.desc.split(' ').length;
    if (r.p == null && r.q == null && nw > 22 && /^[a-zà-ú]/.test(r.desc)) return null;
    if (r.p == null && r.imp != null) { if (r.q) r.p = Math.round(r.imp / r.q * 10000) / 10000; else { r.p = r.imp; r.q = 1; r.dubtes.push('només hi ha l\'import total'); } }
    if (r.p != null && r.q != null && r.imp != null && Math.abs(r.p * r.q - r.imp) > Math.max(0.05, Math.abs(r.imp) * 0.01)) {
      if (r.tot != null && Math.abs(r.p * r.q - r.tot) <= Math.max(0.05, Math.abs(r.tot) * 0.01)) r.imp = r.tot;
      else r.dubtes.push('preu × quantitat no fa l\'import');
    }
    if (r.p == null || !isFinite(r.p)) return null;
    if (r.desc.length < 3) return null;
    delete r.tot;
    return r;
  }
  /* Sense capçalera: files amb preu × quantitat = import */
  function senseCap(ls) {
    const out = [];
    ls.forEach((l, i) => {
      const vs = l.cel.map((c) => ({ c, v: valor(c.s) })).filter((x) => x.v && !x.v.pct && x.v.n);
      if (vs.length < 2) return;
      let tr = null;
      for (const a of vs) for (const b of vs) if (a !== b) for (const c of vs) if (c !== a && c !== b && Math.abs(a.v.n * b.v.n - c.v.n) <= Math.max(0.05, c.v.n * 0.005) && c.c.x > a.c.x && c.c.x > b.c.x) tr = tr || { a, b, c };
      if (!tr) return;
      const txt = l.cel.filter((c) => !valor(c.s)).map((c) => c.s).join(' ').trim(), ant = ls[i - 1] && !ls[i - 1].cel.some((c) => valor(c.s)) ? ls[i - 1].text : '';
      const [q, p] = tr.a.c.x < tr.b.c.x ? (tr.a.v.eur && !tr.b.v.eur ? [tr.b, tr.a] : [tr.a, tr.b]) : (tr.b.v.eur && !tr.a.v.eur ? [tr.a, tr.b] : [tr.b, tr.a]);
      const desc = (txt.length > 6 ? txt : (ant + ' ' + txt)).trim();
      if (desc.length > 3) out.push({ codi: '', desc, ut: q.v.ut || p.v.ut || '', q: q.v.n, p: p.v.n, imp: tr.c.v.n, pg: l.pg, dubtes: ['llegida sense capçalera de taula'] });
    });
    return out;
  }
  /* Partides idèntiques (mateixa descripció, unitat i preu): una sola, amb la quantitat sumada */
  function ajunta(its) {
    const m = new Map(), out = [];
    its.forEach((x) => { const k = [net(x.desc), unitat(x.ut), x.p].join('|'), y = m.get(k); if (!y) { const z = { ...x, dubtes: [...(x.dubtes || [])], n: 1 }; m.set(k, z); out.push(z); return; } y.n++; y.q = (y.q || 1) + (x.q || 1); if (y.imp != null || x.imp != null) y.imp = (y.imp || 0) + (x.imp || 0); });
    out.forEach((x) => { if (x.n > 1) x.dubtes.push(`apareix ${x.n} vegades a l'oferta: s'han sumat les quantitats`); delete x.n; });
    return out;
  }
  async function llegeix(file, avisa) {
    const e = String(file.name || '').split('.').pop().toLowerCase();
    if (['xlsx', 'xls', 'xlsm', 'ods', 'csv'].includes(e)) {
      const fulls = await ObradorLectura.llibre(file);
      let best = [];
      fulls.forEach((f) => { const c = ObradorLectura.columnes(f.rows), p = ObradorLectura.partides(f.rows, c.m, c.ini).partides.filter((x) => x.preuVenda); if (p.length > best.length) best = p; });
      return ajunta(best.map((x) => ({ codi: /^\d{3}$/.test(x.codi) ? '' : x.codi, desc: x.descripcio, ut: unitat(x.unitat) || x.unitat || '', q: x.amidament || null, p: x.preuVenda, imp: null, dubtes: [] })));
    }
    const b = file.type ? file : new Blob([file], { type: OKT[e] || 'application/pdf' });
    const { linies } = await ObradorLectura.linies(b, avisa, { totes: true });
    const a = deLinies(linies);
    return ajunta(a.length ? a : senseCap(linies));
  }

  /* ---------- Relació amb les línies del comparatiu ---------- */
  const BUIDES = new Set('de del dels la les el els los las un una uns unes per para por con amb sin sense i y o en a al als que se es su sus seu seva total segons segun incl inclou incluye inclos incluido tipus tipo mod model modelo ref obra obres partida'.split(' '));
  const SIN = { alqui: 'llogu', arren: 'llogu', renta: 'llogu', porte: 'trans', trans: 'trans', entre: 'entre', lleva: 'entre', recol: 'retir', retira: 'retir', monta: 'munta', desmo: 'desmu', conte: 'conte', retir: 'retir', recog: 'retir', canvi: 'canvi', cambi: 'canvi', vestu: 'vesti', comed: 'menja', almac: 'magat', aseo: 'lavab', sanit: 'lavab', inodo: 'lavab', wc: 'lavab', hormi: 'formi', excav: 'excav', demol: 'ender', derri: 'ender', pared: 'paret', muro: 'paret', pavim: 'pavim', soler: 'soler', resid: 'resid', trata: 'tract', tierr: 'terre', agua: 'aigua', depos: 'dipos', desco: 'desco', modul: 'modul', caset: 'modul', barra: 'modul', limpi: 'neteg', segur: 'asseg', aire: 'clima', climat: 'clima', bomba: 'bomba', calor: 'clima', puert: 'porta', venta: 'fines', ventan: 'fines', mader: 'fusta', plast: 'plast', envas: 'envas', mezcl: 'mescl', escom: 'runa', runa: 'runa', yeso: 'guix', vidri: 'vidre', hierr: 'ferro', ferro: 'ferro', canon: 'canon', certi: 'certi', docum: 'docum', grava: 'grava', zahor: 'tot-u', subba: 'subba', canal: 'canal', drena: 'drena', escal: 'escal', pelda: 'grao', esglao: 'grao', graon: 'grao' };
  const arrel = (w) => { const r = w.slice(0, 5); return SIN[r] || SIN[w.slice(0, 4)] || r; };
  const paraules = (s) => [...new Set(net(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !BUIDES.has(w) && !/^\d+$/.test(w)).map(arrel))];
  const nombres = (s) => [...new Set((net(s).match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(',', '.')))];
  function semblanca(o, l) {
    const co = net(o.codi).replace(/\s/g, ''), cl = net(l.codi).replace(/\s/g, '');
    if (co && cl && co === cl) return 1;
    // Es compara el text sencer i també el títol (el començament), perquè les descripcions llargues s'expliquen diferent
    const titol = (s) => { const m = String(s).match(/^[A-ZÀ-Ú0-9·'\s/-]{6,}(?=\s[A-ZÀ-Ú]?[a-zà-ú])/); return m ? m[0] : String(s).split(/\s+/).slice(0, 10).join(' '); };
    const sc = (x, y) => { const a = paraules(x), b = paraules(y); if (!a.length || !b.length) return 0; const comu = a.filter((w) => b.includes(w)).length; return comu ? 0.55 * comu / Math.max(3, Math.min(a.length, b.length)) + 0.45 * comu / new Set([...a, ...b]).size : 0; };
    let s = Math.max(sc(o.desc, l.desc), sc(titol(o.desc), l.desc), sc(o.desc, titol(l.desc)) * 0.9, sc(titol(o.desc), titol(l.desc)) * 0.9);
    if (!s) return 0;
    const na = nombres(o.desc), nb = nombres(l.desc); if (na.length && nb.length) s += na.some((x) => nb.includes(x)) ? 0.08 : -0.05;
    const ua = unitat(o.ut), ub = unitat(l.ut); if (ua && ub) s += ua === ub ? 0.08 : -0.04;
    const q = +l.am; if (o.q && q && Math.abs(o.q - q) <= Math.max(0.01, q * 0.02)) s += 0.08;
    return Math.max(0, Math.min(0.99, s));
  }
  /* Posa les partides de l'oferta al comparatiu d. Retorna el resum. */
  function relaciona(d, prov, items, doc) {
    const segur = 0.42, dubte = 0.3, R = { rel: 0, rev: 0, noves: 0, total: items.length };
    prov.pr = prov.pr || {}; prov.marca = prov.marca || {};
    const parells = [];
    items.forEach((o, i) => d.linies.forEach((l) => { const s = semblanca(o, l); if (s >= dubte) parells.push({ i, l, s }); }));
    parells.sort((a, b) => b.s - a.s);
    const fetsO = new Set(), fetsL = new Set();
    const posa = (l, o, s, nova) => {
      const ara = prov.pr[l.id], txt = `«${o.desc.slice(0, 90)}»${o.q != null ? ` · ${String(o.q).replace('.', ',')} ${o.ut || ''}` : ''} a ${fmtN(o.p)} €`;
      const motius = [...(o.dubtes || [])];
      if (!nova && s < segur) motius.push(`s'assembla poc (${Math.round(s * 100)}%)`);
      const uo = unitat(o.ut), ul = unitat(l.ut); if (!nova && uo && ul && uo !== ul) motius.push(`unitat diferent (${o.ut} a l'oferta)`);
      if (!nova && o.q && +l.am && Math.abs(o.q - +l.am) > Math.max(0.01, +l.am * 0.02)) motius.push(`l'oferta diu ${String(o.q).replace('.', ',')} ${o.ut || ''}`.trim());
      if (ara != null && String(ara).trim() !== '' && Math.abs(nv(String(ara)) - o.p) > 0.005) { motius.push(`ja hi havia ${ara}`); prov.marca[l.id] = { t: 'rev', msg: 'L\'oferta diu ' + txt + '. ' + motius.join('; ') + '.', doc }; R.rev++; return; }
      prov.pr[l.id] = o.p;
      if (nova) { prov.marca[l.id] = { t: 'nova', msg: 'Fila nova: a l\'oferta no s\'ha trobat cap partida del projecte que hi casi. ' + txt + (motius.length ? '. ' + motius.join('; ') : '') + '.', doc }; R.noves++; }
      else if (motius.length) { prov.marca[l.id] = { t: 'rev', msg: 'Relacionada amb ' + txt + '. Revisa-ho: ' + motius.join('; ') + '.', doc }; R.rev++; }
      else { delete prov.marca[l.id]; R.rel++; }
    };
    parells.forEach(({ i, l, s }) => { if (fetsO.has(i) || fetsL.has(l.id)) return; fetsO.add(i); fetsL.add(l.id); posa(l, items[i], s, false); });
    items.forEach((o, i) => {
      if (fetsO.has(i)) return;
      const l = { id: newId('cl'), pid: '', mk: '', codi: o.codi || '', desc: o.desc.slice(0, 300), am: o.q || 1, ut: o.ut || 'ut', pem: '', obj: '', nova: prov.id };
      d.linies.push(l); posa(l, o, 0, true);
    });
    return R;
  }
  return { llegeix, relaciona, deLinies, senseCap, semblanca, valor, nombre, unitat };
})();
