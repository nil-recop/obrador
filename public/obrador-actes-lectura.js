/* Lectura d'actes d'obra amb regles, dins del navegador (sense IA): del text en treu les dades de l'acta i, de cada punt, si és un repàs o un recordatori,
   el termini, l'industrial i el lloc. També busca al text d'un plànol on és cada lloc. Entén català i castellà. No desa res: qui adjunta l'acta ho revisa. */
const ObradorActes = (() => {
  const net = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'").replace(/l·l/g, 'll');
  const MESOS = ['gener|enero', 'febrer|febrero', 'marc|marzo', 'abril', 'maig|mayo', 'juny|junio', 'juliol|julio', 'agost|agosto', 'setembre|septiembre', 'octubre', 'novembre|noviembre', 'desembre|diciembre'];
  const MES = MESOS.join('|'), iso = (a, m, d) => { const x = new Date(Date.UTC(a, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === +d ? x.toISOString().slice(0, 10) : ''; };
  const mes = (dt, n) => { const x = new Date(dt + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const any4 = (a) => (+a < 100 ? 2000 + +a : +a);
  const NUM = { un: 1, una: 1, dos: 2, dues: 2, tres: 3, quatre: 4, cuatro: 4, cinc: 5, cinco: 5, deu: 10, diez: 10, quinze: 15, quince: 15 };
  /* Totes les dates d'un text; «ref» és la data de l'acta, per a les que no porten any i per als terminis relatius */
  function dates(text, ref) {
    const t = net(text), out = []; let m;
    const r1 = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?\b(?![.,]\d)/g, r2 = new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+|d')?(${MES})(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}))?\\b`, 'g');
    const posa = (i, l, d, me, a) => {
      if (!a) { if (!ref) return; let x = iso(+ref.slice(0, 4), me, d); if (x && x < mes(ref, -60)) x = iso(+ref.slice(0, 4) + 1, me, d); if (x) out.push({ i, l, d: x }); return; }
      const x = iso(any4(a), me, d); if (x) out.push({ i, l, d: x });
    };
    while ((m = r1.exec(t))) { if (!m[3] && !/\b(dia|el|del|al|abans|antes|termini|plazo|dl|dt|dc|dj|dv)\W*$/.test(t.slice(Math.max(0, m.index - 14), m.index))) continue; if (+m[2] >= 1 && +m[2] <= 12) posa(m.index, m[0].length, +m[1], +m[2], m[3]); }
    while ((m = r2.exec(t))) posa(m.index, m[0].length, +m[1], MESOS.findIndex((x) => x.split('|').includes(m[2])) + 1, m[3]);
    if (ref) {
      const r3 = /\b(?:en|dins de|abans de|antes de|en un termini de|termini de|plazo de)\s+(?:un termini de\s+|un plazo de\s+)?(\d{1,2}|un|una|dos|dues|tres|quatre|cuatro|cinc|cinco|deu|diez|quinze|quince)\s+(dies|dias|setmanes|setmana|semanas|semana|mes|mesos|meses)\b/g;
      while ((m = r3.exec(t))) { const n = NUM[m[1]] || +m[1]; out.push({ i: m.index, l: m[0].length, d: mes(ref, n * (/^d/.test(m[2]) ? 1 : /^[s]/.test(m[2]) ? 7 : 30)) }); }
      const r4 = /\b(?:la )?(?:setmana vinent|setmana que ve|semana que viene|proxima semana)\b/g, wd = (new Date(ref + 'T12:00:00Z').getUTCDay() + 6) % 7;
      while ((m = r4.exec(t))) out.push({ i: m.index, l: m[0].length, d: mes(ref, 11 - wd) }); // el divendres
      const DS = ['dilluns|lunes', 'dimarts|martes', 'dimecres|miercoles', 'dijous|jueves', 'divendres|viernes'], r5 = new RegExp(`\\b(${DS.join('|')})\\b`, 'g');
      while ((m = r5.exec(t))) { if (out.some((o) => o.i > m.index && o.i - m.index < 20) || out.some((o) => m.index >= o.i && m.index < o.i + o.l)) continue; const k = DS.findIndex((x) => x.split('|').includes(m[1])); out.push({ i: m.index, l: m[0].length, d: mes(ref, ((k - wd + 6) % 7) + 1) }); }
    }
    return out.sort((a, b) => a.i - b.i);
  }
  /* El termini és la data que segueix «abans de», «termini»…; si no n'hi ha, l'última que no és anterior a l'acta */
  function termini(text, ref) {
    const t = net(text), ds = dates(text, ref).filter((d) => !ref || d.d >= ref); if (!ds.length) return '';
    const p = ds.find((d) => /(abans|antes|termini|plazo|limit|maxim|per al|per a|para el|fins|hasta)[^.;]{0,24}$/.test(t.slice(Math.max(0, d.i - 34), d.i))); return (p || ds[ds.length - 1]).d;
  }

  /* ---------- Lloc ---------- */
  const PISOS = [[/\b(?:planta|pis|piso|nivell|nivel)\s+(?:baixa|baja)\b|\bp\.?\s?b\.?(?=\W|$)|\bbaixos\b/, '0'], [/\b(?:planta\s+)?(?:coberta|cubierta|terrat)\b/, 'C'], [/\b(?:planta\s+)?(?:soterrani|sotano)\b/, 'S'], [/\b(?:planta\s+)?(?:entresol|altell|altillo)\b/, 'E']];
  const ORD = [['primer', 1], ['segon', 2], ['segund', 2], ['tercer', 3], ['quart', 4], ['cuart', 4], ['cinqu', 5], ['quint', 5], ['sise', 6], ['sext', 6]];
  const TIPUS = { planta: 'planta|pis|piso|p', hab: 'habitatge|vivienda|vivenda|porta|puerta|apartament(?:o|)|local' };
  function planta(text) {
    const t = net(text); let m = t.match(/\b(?:planta|pis|piso|nivell|nivel|pl\.?)\s*(\d{1,2})(?:a|r|n|t|e|o|ª|º)?\b/) || t.match(/\b(\d{1,2})(?:a|ª|r|n|º)\.?\s+(?:planta|pl\b)/) || t.match(/\bp\.?\s?(\d{1,2})\b/); if (m) return m[1].replace(/^0+(?=\d)/, '');
    m = t.match(/\b(?:planta|pis|piso)\s+([a-z]+)/) || t.match(/\b([a-z]+)\s+(?:planta|pis|piso)\b/); if (m) { const o = ORD.find(([k]) => m[1].startsWith(k)); if (o) return String(o[1]); }
    const q = PISOS.find(([r]) => r.test(t)); return q ? q[1] : '';
  }
  const habitatge = (text) => { const m = net(text).match(/\b(?:habitatges?|viviendas?|vivendes?|porta|puerta|apartaments?|apartamentos?|local|escala)\s+([a-z]|\d{1,2})(?:a|r|n|ª|º)?\b(?!')/); return m ? m[1] : ''; };
  const ESTANCES = [['bany', 'banys?|banos?|lavabos?|aseos?|dutxa|ducha|wc'], ['cuina', 'cuin(?:a|es)|cocinas?'], ['menjador', 'menjadors?|comedor(?:es)?'], ['sala', "sal(?:a|es)(?: d'estar)?|salon(?:es)?|estar"], ['dormitori', 'dormitoris?|dormitorios?|habitaci(?:o|on|ons)|dorm\\.?'], ['passadis', 'passadis(?:sos)?|pasillos?|distribuidors?'],
    ['repla', 'replans?|repla|rellano|vestibul(?:o)?'], ['rebedor', 'rebedors?|recibidor'], ['terrassa', 'terrass(?:a|es)|terrazas?'], ['balco', 'balco(?:ns)?|balcon(?:es)?'], ['safareig', 'safareig|lavadero|bugaderia'], ['garatge', 'garatge|aparcament|garaje|parking'], ['traster', 'trasters?|trasteros?'], ['pati', 'patis?|patios?'], ['escala', 'escales?|escaleras?'], ['sala tecnica', 'sala (?:de )?(?:maquines|calderes|tecnica)|cuarto (?:de )?(?:maquinas|calderas)'], ['oficina', 'oficin(?:a|es)|despatx(?:os)?|despachos?'], ['aula', 'aul(?:a|es)|aulas']];
  function estancies(text) {
    const t = net(text), out = [];
    ESTANCES.forEach(([k, r]) => { const re = new RegExp(`(?:^|[^a-z])(${r})(?:\\s+(?:num\\.?\\s*)?(\\d{1,2}))?(?![a-z])`, 'g'); let m; while ((m = re.exec(t))) out.push({ k, n: m[2] || '', i: m.index + m[0].indexOf(m[1]), l: m[0].length - m[0].indexOf(m[1]) }); });
    return out.sort((a, b) => b.l - a.l).filter((x, i, l) => !l.slice(0, i).some((y) => x.i >= y.i && x.i < y.i + y.l)).sort((a, b) => a.i - b.i);
  }
  const NOM_PL = { 0: 'Planta baixa', C: 'Coberta', S: 'Soterrani', E: 'Entresol' }, NOM_ES = { bany: 'bany', cuina: 'cuina', menjador: 'menjador', sala: 'sala', dormitori: 'dormitori', passadis: 'passadís', repla: 'replà', rebedor: 'rebedor', terrassa: 'terrassa', balco: 'balcó', safareig: 'safareig', garatge: 'garatge', traster: 'traster', pati: 'pati', escala: 'escala', 'sala tecnica': 'sala tècnica', oficina: 'oficina', aula: 'aula' };
  /* El que no diu el punt s'agafa del títol de l'apartat on és */
  function lloc(text, ctx) {
    const o = { pl: planta(text) || planta(ctx), hab: habitatge(text) || habitatge(ctx), es: estancies(text) }; if (!o.es.length) o.es = estancies(ctx || '');
    const e = o.es[0], pl = o.pl && (NOM_PL[o.pl] || `Planta ${o.pl}${{ 1: 'a', 2: 'a', 3: 'a', 4: 'a' }[o.pl] || 'a'}`);
    o.txt = [pl, e && NOM_ES[e.k] + (e.n ? ' ' + e.n : ''), o.hab && `habitatge ${o.hab.toUpperCase()}`].filter(Boolean).join(', '); o.txt = o.txt.charAt(0).toUpperCase() + o.txt.slice(1);
    return o;
  }

  /* ---------- De línies a punts ---------- */
  const VINYETA = /^\s*(?:(?:\d{1,2}(?:\.\d{1,2}){0,3}[.)-]?|[a-h]\))\s+(?=\S)|[-–—•·▪●○◦*]\s*)/;
  const CAPS = [['num', /^(n(um|o|º)?\.?|punt|item|ref\.?|#)$/], ['desc', /descripci|assumpte|asunto|tema|acord|acuerdo|observaci|incidenci|tasca|tarea|accio|repas/], ['resp', /respons|qui\b|quien|industrial|empresa|assignat|a carrec/], ['data', /termini|plazo|data|fecha|limit|per a quan/], ['lloc', /^(lloc|lugar|ubicaci|zona|situaci|estanca)/]];
  function capTaula(l) { const c = l.cel.map((x) => { const k = CAPS.find(([, r]) => r.test(net(x.s))); return { k: k && x.s.length < 32 ? k[0] : '', x: x.x, w: x.w }; }); const ks = new Set(c.map((x) => x.k).filter(Boolean)); return l.cel.length >= 2 && ks.has('desc') && (ks.has('resp') || ks.has('data') || ks.has('lloc')) && c.filter((x) => x.k).length === ks.size && c.every((x) => x.k) ? c : null; }
  const RE_ACC = /\b(cal|caldra|cal que|cal[ei]n|s'ha[n]? de|ha[n]? de|haura[n]? de|hauria[n]? de|hay que|habra que|debe[n]?|debera[n]?|se debe|tiene[n]? que|pendents?|pendientes?|queda per|falta|falten|faltan|enviar|envia|enviara|presentar|presentara|lliurar|entregar|aportar|aportara|confirmar|confirmara|convocar|demanar|demana que|demanen|solicita|sollicita|definir|definira|decidir|validar|aprovar|aprobar|revisar|coordinar|programar|avisar|encarregar|facilitar|reclamar|sol·licitar|comprovar|comprobar|recordar|es compromet|se compromete|repassar|repasar|reparar|corregir|substituir|sustituir|canviar|cambiar|segellar|sellar|rematar|netejar|limpiar|repintar|polir|pulir|ajustar|tornar a|completar|recol·locar)\b/;
  const RE_DEF = /\b(repass(?:os|ar)?|repas(?:os|ar)|esquerd\w*|fissur\w*|fisur\w*|grietas?|humitats?|humedad\w*|taques?|taca|manchas?|trenca\w*|rot[oa]s?|picad[ae]s?|cops? a|golpes?|ratlla\w*|rayad\w*|ratllad\w*|desperfect\w*|desperfecto\w*|defect\w*|defecto\w*|mal (?:acabad|collocad|tallad|rematad|segellad|colocad|cortad)\w*|despres\w*|desenganxa\w*|despegad\w*|filtraci\w*|goter\w*|bombolles?|desplom\w*|desnivell\w*|descuadrad\w*|desajusta\w*|frega|roza|no tanca|no cierra|no funciona|segellar|sellar|segellat|rejunta\w*|juntes?|juntas?|remata\w*|remats?|repint\w*|reparar|reparaci\w*|embellidors?|embellecedor\w*|solta|soltes|sueltas?|oxida\w*|rajol\w* (?:trenca|buid|solt)\w*|sona buit|suena hueco|esta brut|netejar rest\w*)\b/;
  const RE_OBJ = /\b(paret\w*|pared\w*|sostres?|techos?|paviment\w*|suelos?|terra|rajol\w*|azulejo\w*|socols?|rodapies?|port[ae]s?|puertas?|finestr\w*|ventanas?|balconer\w*|enva\w*|tabique\w*|pintur\w*|guix\w*|yeso|endolls?|enchufes?|interruptors?|interruptores|aixet\w*|grifos?|dutx\w*|ducha\w*|banyer\w*|plat de dutxa|marbre\w*|encimer\w*|armari\w*|baran\w*|barandill\w*|persian\w*|manet\w*|escopidor\w*|façan\w*|facan\w*|fachada\w*|canal\w*|baixant\w*|juntes?|juntas?|vidres?|vidrios?|cel ras|falso techo)\b/;
  const RE_PAPER = /\b(certifica\w*|document\w*|planols? de|planol\w*|detall\w*|fitxa|fitxes|ficha\w*|mostr\w*|muestras?|pressupost\w*|presupuesto\w*|oferta|ofertes|factur\w*|llicenci\w*|licenci\w*|permis\w*|acta|actes|informe\w*|assaig|assajos|ensayo\w*|reunio\w*|reunion\w*|visita|planning|programaci\w*|planificaci\w*|comanda|pedido|contracte|preu\w* contradictori\w*|contradictori\w*|correu|legalitzaci\w*|butlleti\w*)\b/;
  const RE_FET = /\b(?:ja\s+(?:s'ha|s'han|esta|estan)|ya\s+(?:se ha|esta)|s'ha[n]? (?:reparat|resolt|corregit|acabat|executat|finalitzat|substituit|completat)|(?:esta|queda|queden|estan) (?:resolt\w*|resuelt\w*|fet|feta|acabat|acabada|tancat|solucionat\w*)|resolt|resuelto|solucionat|finalitzat|sense incidencies|sin incidencias)\b/;
  const RE_ASS = /^(assistents|asistentes|convocats|convocados|presents)\b/, RE_FORA = /^(signatur|firma|distribucio|distribucion|ordre del dia|orden del dia|pagina|pag\.)/;
  const RE_PROX = /\b(proxima?|propera|seguent|siguiente) (?:visita|reunio|reunion|acta)\b/;
  const RE_CAP = /^(?:acta\b(?!.{60})|(?:obra|data|fecha|lloc|lugar|promotor|direccio|direccion|expedient|expediente|hora|constructora|client|cliente|emplacament|emplazamiento)\b[^.]{0,20}:)/; // capçalera de l'acta
  function punts(ls) {
    const n = new Map(); ls.forEach((l) => { const k = net(l.text).replace(/\d+/g, '#'); if (!n.has(k)) n.set(k, new Set()); n.get(k).add(l.pg); });
    ls = ls.filter((l) => l.text.trim() && !(n.get(net(l.text).replace(/\d+/g, '#')).size > 1 && !VINYETA.test(l.text)) && !/^\s*(pag\w*\.?\s*)?\d+\s*(\/|de)\s*\d+\s*$/.test(net(l.text)));
    const out = [], ass = []; let sec = '', enAss = false, fora = false, taula = null, cur = null;
    const tanca = () => { cur = null; }, nou = (o) => { cur = { sec, text: '', resp: '', data: '', lloc: '', ...o }; out.push(cur); };
    ls.forEach((l, i) => {
      const cap = capTaula(l); if (cap) { taula = cap; tanca(); enAss = fora = false; return; }
      const t = l.text.replace(/\s+/g, ' ').trim(), vi = VINYETA.test(t), cos = t.replace(VINYETA, '').trim(), nc = net(cos);
      if (taula && l.cel.length >= 1 && !(l.cel.length === 1 && vi === false && /:$/.test(t))) {
        const q = {}; l.cel.forEach((c) => { let k = taula[0]; taula.forEach((x) => { if (c.x >= x.x - 12) k = x; }); q[k.k] = [q[k.k], c.s].filter(Boolean).join(' '); });
        if (l.cel.length === 1 && !q.desc && !q.lloc && !q.resp && !q.data) return;
        const mateix = cur && cur.t && !q.num && (taula.some((x) => x.k === 'num') || (!q.data && !q.resp && (!q.desc || /^[a-z(]/.test(q.desc))));
        if (l.cel.length === 1 && q.desc && !q.num && !mateix && q.desc.length > 90) { taula = null; tanca(); } else {
          if (!mateix) nou({ t: 1, vi: 1 }); if (q.desc) cur.text = (cur.text + ' ' + q.desc).trim(); ['resp', 'data', 'lloc'].forEach((k) => { if (q[k]) cur[k] = (cur[k] + ' ' + q[k]).trim(); }); return;
        }
      } else if (taula) { taula = null; tanca(); }
      const acc = RE_ACC.test(nc) || RE_DEF.test(nc), curt = cos.length < 70 && !/[.;,]$/.test(cos);
      if (!vi && !RE_PROX.test(nc) && RE_CAP.test(nc)) { tanca(); return; }
      if (RE_ASS.test(nc)) { enAss = true; fora = false; tanca(); const r = cos.split(':').slice(1).join(':').trim(); if (r) ass.push(r); return; }
      if (RE_FORA.test(nc)) { fora = true; enAss = false; tanca(); return; }
      const majus = cos === cos.toUpperCase() && /[A-ZÀ-Ú]{4}/.test(cos), seg = ls[i + 1] && VINYETA.test(ls[i + 1].text);
      const segueix = cur && !vi && (!/[.;:!?]$/.test(cur.text) || /^[a-zà-ú(]/.test(cos)) && !(seg && curt && /^[A-ZÀ-Ú]/.test(cos) && cos.split(' ').length <= 4);
      if (curt && !RE_PROX.test(nc) && (majus || /:$/.test(cos) || (!acc && !segueix && (vi || (seg && !enAss)) && !/\d{2}[/.-]\d{2}/.test(cos) && cos.split(' ').length <= 7))) { sec = cos.replace(/:$/, ''); enAss = fora = false; tanca(); return; }
      if (enAss) { if (!/^\s*$/.test(cos)) ass.push(cos); return; }
      if (fora) return;
      if (segueix) { cur.text += (cur.text.endsWith('-') ? '' : ' ') + cos; return; }
      nou({ vi: vi ? 1 : 0, text: cos });
    });
    // Els paràgrafs llargs sense vinyeta es parteixen en frases; una frase que només diu qui o quan va amb l'anterior
    const fi = [];
    out.forEach((o) => {
      if (o.vi) { fi.push(o); return; }
      const fr = o.text.split(/(?<=[a-zà-ú)»0-9][.;!?])\s+(?=[A-ZÀ-Ú«])/); let u = null;
      fr.forEach((f) => { if (u && /^(termini|plazo|respons|abans|antes|ho |lo |l'ha|la |els ha|les ha)/.test(net(f))) u.text += ' ' + f; else { u = { ...o, text: f }; fi.push(u); } });
    });
    return { punts: fi.filter((o) => o.text.trim().length > 5), assistents: ass.join('\n') };
  }

  /* ---------- Industrials ---------- */
  const OFICIS = [['pint', /\b(pintor\w*|pintura)\b/], ['pav|rajol|enraj|solad|alicat', /\b(pavimentador\w*|enrajola\w*|rajoler\w*|solador\w*|alicatad\w*)\b/], ['fust|carpin', /\b(fusters?|fusteria|carpinter\w*)\b/], ['elec', /\b(electricist\w*|electricitat|electricidad)\b/], ['fontan|lampist|instal|clima', /\b(lampist\w*|fontaner\w*|installador\w*|instalador\w*)\b/], ['guix|yes|pladur', /\b(guixaire\w*|yeser\w*|pladur\w*)\b/], ['serrall|cerraj|metal', /\b(serraller\w*|cerrajer\w*|manya)\b/], ['imper', /\b(impermeabilitz\w*|impermeabiliz\w*)\b/], ['vidr|crist', /\b(vidrier\w*|cristaler\w*)\b/], ['marb|pedra|piedra', /\b(marbrist\w*|marmolist\w*)\b/], ['facan|fachad|estuc', /\b(estucador\w*|facanes)\b/]];
  const nu = (n) => net(n).replace(/[,.]/g, ' ').replace(/\b(s\s?l\s?u?|s\s?a\s?u?|scp|sccl|cb)\b/g, ' ').replace(/\s+/g, ' ').trim();
  function industrial(text, noms) {
    const t = ' ' + net(text).replace(/[,.;:()]/g, ' ').replace(/\s+/g, ' ') + ' ', l = noms.map((n) => [n, nu(n)]).filter(([, k]) => k.length > 3), ex = l.filter(([, k]) => t.includes(' ' + k + ' ')).sort((a, b) => b[1].length - a[1].length)[0]; if (ex) return ex[0];
    // Una paraula pròpia del nom que només tingui un industrial («Montseny», «Rovira»)
    const GEN = /^(pintur\w*|paviment\w*|fuster\w*|electric\w*|installacion\w*|instalacion\w*|construccion\w*|construccio\w*|obres|obras|serveis|servicios|grup|grupo|facan\w*|impermeabil\w*|industrial\w*|germans|hermanos|fills|hijos|the|del|dels|les|los|las|sala|cuina|planta|porta)$/;
    const p = []; l.forEach(([n, k]) => k.split(' ').forEach((w) => { if (w.length > 4 && !GEN.test(w) && t.includes(' ' + w + ' ')) p.push([n, w]); }));
    const un = [...new Set(p.filter(([, w]) => l.filter(([, k]) => k.split(' ').includes(w)).length === 1).map(([n]) => n))]; if (un.length === 1) return un[0];
    for (const [arrel, re] of OFICIS) if (re.test(t)) { const c = l.filter(([, k]) => new RegExp(`(^|\\s)(${arrel})`).test(k)); if (c.length === 1) return c[0][0]; }
    return '';
  }

  /* ---------- Classificació ---------- */
  function classe(text) {
    const t = net(text), def = RE_DEF.test(t), acc = RE_ACC.test(t), obj = RE_OBJ.test(t), pap = RE_PAPER.test(t);
    if (RE_FET.test(t) && !/\b(pendents?|pendientes?|cal|falta|falten|excepte|menys)\b/.test(t)) return 'no';
    if (def && (obj || estancies(t).length) && !(pap && !/\b(repass|repas|repar|esquerd|humitat|trenca)/.test(t))) return 'repas';
    if (acc && obj && !pap && /\b(repass|repas|repar|correg|substitu|sustitu|canvia|cambia|segella|sella|remata|neteja|limpia|pol|pul|ajusta|falta|falten|faltan)/.test(t)) return 'repas';
    return acc ? 'record' : 'no';
  }
  /* Títol curt: la primera frase, sense numeració ni el termini del final */
  function titol(text) {
    let s = text.replace(VINYETA, '').replace(/\s+/g, ' ').trim(); const f = s.split(/(?<=[a-zà-ú)»0-9]{2}[.;])\s+(?=[A-ZÀ-Ú«])/)[0]; if (f.length > 12) s = f;
    s = s.replace(/[,;(–-]?\s*(?:com a màxim\s+)?(?:abans|antes|termini|plazo)\s*(?:del?|d'|:|màxim)?\s*[^,;.]{0,32}\)?\s*[.;]?$/i, (m) => (/\d|dilluns|dimarts|dimecres|dijous|divendres|setmana|semana/i.test(m) ? '' : m)).replace(/[\s.,;:]+$/, '');
    if (s.length > 110) s = s.slice(0, 108).replace(/\s+\S*$/, '') + '…'; return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function llegeix(ls, { noms = [], avui = '' } = {}) {
    const cap = ls.slice(0, 40).map((l) => l.text), tot = cap.join('\n'), nt = net(tot);
    const nm = nt.match(/\bacta[^\n]{0,60}?\b(?:num(?:ero)?\.?|nº|n\.?º?|no\.)\s*:?\s*(\d{1,4})\b/) || nt.match(/\bacta\s+(\d{1,4})\b/);
    const ld = cap.find((t) => /^\W*(data|fecha|dia)\b/.test(net(t)) && dates(t).length) || cap.find((t) => /\b(data|fecha|visita|acta)\b/.test(net(t)) && !RE_PROX.test(net(t)) && dates(t).length) || cap.find((t) => dates(t).length && !RE_PROX.test(net(t))), data = ld ? dates(ld)[0].d : '';
    const ref = data || avui, p = punts(ls), items = [];
    p.punts.forEach((o) => {
      const s = o.text.replace(/\s+/g, ' ').trim(), t = net(s);
      if (RE_PROX.test(t) || RE_PROX.test(net(o.sec)) && dates(s, ref).length) { const d = dates(s, ref).filter((x) => x.d >= ref)[0]; if (d) { const h = s.match(/\b(\d{1,2})[:.](\d{2})\s*h?\b(?![/.-]\d)/); items.push({ tipus: 'record', titol: `Propera visita d'obra${h ? ` a les ${h[1]}:${h[2]}` : ''}`, text: s, data: d.d, industrial: '', lloc: '', L: null }); return; } }
      const L = lloc([o.lloc, s].filter(Boolean).join('. '), o.sec), c = classe(o.t && !RE_FET.test(t) && (o.data || o.resp) && classe(s) === 'no' ? 'cal ' + s : s);
      items.push({ tipus: c, titol: titol(s), text: s, sec: o.sec, data: (o.data && (dates('el ' + o.data, ref)[0] || {}).d) || termini(s, ref), industrial: c === 'record' ? '' : industrial([o.resp, s].join(' '), noms) || industrial(o.sec, noms), resp: o.resp, lloc: o.lloc || L.txt, L });
    });
    return { num: nm ? String(+nm[1]) : '', data, assistents: p.assistents, items };
  }

  /* ---------- On és al plànol ---------- */
  /* Retols d'una pàgina de pdf.js, amb la posició com a fracció: { s, x, y } */
  async function retols(pag) {
    const vp = pag.getViewport({ scale: 1 }), its = (await pag.getTextContent()).items.filter((t) => t.str && t.str.trim()).map((t) => {
      const [x, y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]), a = Math.atan2(t.transform[1], t.transform[0]) - vp.rotation * Math.PI / 180, h = Math.hypot(t.transform[2], t.transform[3]) || 8;
      return { s: t.str.trim(), x0: x, y0: y, x1: x + Math.cos(a) * t.width, y1: y - Math.sin(a) * t.width, h };
    });
    const out = []; its.forEach((i) => { const u = out[out.length - 1]; if (u && Math.hypot(i.x0 - u.x1, i.y0 - u.y1) < u.h * 0.8) { u.s += ' ' + i.s; u.x1 = i.x1; u.y1 = i.y1; } else out.push({ ...i }); });
    return out.map((i) => ({ s: i.s, x: (i.x0 + i.x1) / 2 / vp.width, y: ((i.y0 + i.y1) / 2 - i.h * 0.35) / vp.height }));
  }
  /* pags: [{ planolId, pag, nom, r: retols }]. Torna { planolId, pag, x, y }, sense x ni y si només se sap la pàgina, o null.
     Només hi posa el punt si un sol rètol de tots els plànols encaixa amb el que diu l'acta; no tria mai entre dos llocs possibles. */
  function situa(L, pags) {
    if (!L || (!L.pl && !L.hab && !L.es.length)) return null;
    const curt = (r) => r.s.length <= 40, pisos = (p) => p.pis || (p.pis = (() => { const s = new Set(p.r.filter(curt).map((r) => planta(r.s)).filter(Boolean)); if (!s.size && p.unica) { const q = planta(p.nom); if (q) s.add(q); } return s; })());
    let c = L.pl ? pags.filter((p) => pisos(p).has(L.pl) && pisos(p).size === 1) : pags; if (!c.length) return null;
    const e = L.es[0], llocs = [];
    if (e) c.forEach((p) => {
      const hs = p.r.filter((r) => curt(r) && habitatge(r.s) && !estancies(r.s).length).map((r) => ({ h: habitatge(r.s), x: r.x, y: r.y }));
      p.r.filter((r) => curt(r) && estancies(r.s).some((q) => q.k === e.k && (!e.n || q.n === e.n)) && !/planta|escala 1|planol/.test(net(r.s))).forEach((r) => {
        if (L.hab) { const d = hs.map((h) => ({ h: h.h, d: Math.hypot(h.x - r.x, h.y - r.y) })).sort((a, b) => a.d - b.d); if (!d.length || d[0].h !== L.hab || (d.find((q) => q.h !== L.hab) || { d: 9 }).d < d[0].d * 1.25) return; }
        llocs.push({ planolId: p.planolId, pag: p.pag, x: +r.x.toFixed(5), y: +r.y.toFixed(5) });
      });
    });
    if (llocs.length === 1) return llocs[0];
    if (llocs.length) c = c.filter((p) => llocs.some((q) => q.planolId === p.planolId && q.pag === p.pag));
    return c.length === 1 && (L.pl || llocs.length) ? { planolId: c[0].planolId, pag: c[0].pag } : null;
  }
  /* Quant s'assemblen dos textos (0 a 1), per no repetir el que ja ve d'una acta anterior */
  const mots = (s) => new Set(net(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 || /^\d+$/.test(w)));
  function semblant(a, b) { const x = mots(a), y = mots(b); if (!x.size || !y.size) return 0; let n = 0; x.forEach((w) => { if (y.has(w)) n++; }); return n / (x.size + y.size - n); }
  /* Dos punts parlen de llocs diferents quan tots dos en diuen i no coincideixen */
  function altreLloc(a, b) { const d = (x, y) => x && y && x !== y; return !!(d(a.pl, b.pl) || d(a.hab, b.hab) || (a.es.length && b.es.length && !a.es.some((x) => b.es.some((y) => x.k === y.k && !d(x.n, y.n))))); }
  return { altreLloc, llegeix, retols, situa, semblant, lloc, dates, termini, classe, industrial, planta, habitatge, estancies };
})();
if (typeof module !== 'undefined') module.exports = ObradorActes;
