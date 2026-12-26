/* Materials d'una obra, trets dels textos: partides, BC3 i documents del projecte. Sense IA: un catàleg de materials de construcció, en català i castellà.
   deText(text)    → [{ k, n, g, docs, car: [mides i classes], marca, x: fragment }]
   dePartida(p)    → el mateix, saltant enderrocs, mitjans auxiliars, seguretat, residus i el que es torna a muntar. Si no en reconeix cap, proposa el nom de la partida.
   deLinies(l)     → els d'un document, amb les pàgines on surten.
   docs: f fitxa tècnica, c marcatge CE, g garantia o certificat */
const ObradorMaterials = (() => {
  /* Text sense accents i amb la mateixa llargada que l'original, per poder tornar al fragment */
  const junta = (t) => String(t || '').replace(/l[·.•‧]\s?l/gi, 'll').replace(/[´`]{2}/g, '"').replace(/[´`’]/g, "'").replace(/\s+/g, ' ').trim();
  const net = (t) => [...junta(t)].map((c) => { const b = c.normalize('NFD')[0].toLowerCase(); return b.length === c.length ? b : c; }).join('');
  const clau = (n) => net(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

  const G = { es: 'Estructura i fonaments', ob: 'Obra de fàbrica i morters', im: 'Impermeabilització i aïllament', ac: 'Revestiments i acabats', pa: 'Paviments', pi: 'Pintures i tractaments', fu: 'Fusteria, vidre i serralleria', sa: 'Sanejament i aigua', el: 'Electricitat, il·luminació i seguretat', cl: 'Climatització i ventilació', fi: 'Fixacions, segellats i adhesius', al: 'Altres materials' };
  /* [grup, nom, com surt als textos, documents]. El nom pot dependre del que s'ha trobat. L'ordre compta: el primer que encaixa es queda el tros de text. */
  const CAT = [
    ['es', (m) => 'Formigó ' + m[1].toUpperCase().replace(/\s/g, ''), /\b(h[amlpr]\s?-\s?\d{2}(?:\s?\/\s?[a-z]\s?\/\s?\d{2}(?:\s?\/\s?[a-z0-9+]+)?)?)/, 'fg'],
    ['es', 'Formigó autocompactant', /(formigo|hormigon) autocompacta/, 'fg'],
    ['sa', 'Canal de drenatge de formigó polímer', /canal(eta)?( de drenatge| de drenaje)? de (formigo|hormigon) polimer|(canaleta|canal) (prefabricada )?de drena(tge|je)/, 'fc'],
    ['ac', 'Sòcol sanitari de formigó polímer', /(socol|zocalo) sanitari[^,.]{0,20}/, 'f'],
    ['fu', 'Armari prefabricat de formigó GRC', /armari prefabricat[^,.]{0,20}grc|\bgrc\b/, 'fg'],
    ['es', 'Malla electrosoldada d\'acer', /mall?a electros[ao]ldada/, 'fg'],
    ['es', 'Armadura de gelosia per a fàbrica', /armadura prefabricada en ge?losia|armadura (de tendel|tipus murfor)/, 'fc'],
    ['es', 'Acer corrugat en barres', /barres corrugades|barras corrugadas|(acer|acero) corruga(t|do)|\bb\s?500\s?sd?\b/, 'fg'],
    ['es', (m) => 'Acer laminat ' + m[1].toUpperCase().replace(/\s/g, ''), /\b(s\s?(?:235|275|355)\s?j[r0-9]{1,2})\b/, 'fcg'],
    ['es', 'Perfils d\'acer laminat', /(?<!en )(perfils?|perfiles) (d'acer |de acero )?(laminats?|laminados)( en calent)?|big(a|ues) metalli/, 'fcg'],
    ['es', 'Fusta laminada estructural', /(fusta|madera) (laminada|estructural)/, 'fcg'],
    ['es', 'Resina expansiva per a consolidació del terreny', /resines? (expansives?|de poliureta d'elevada pressio)|resinas? expansivas?/, 'fg'],
    ['es', 'Morter de reparació estructural', /(morter|mortero) [^,.]{0,30}(reparacio|r3\b|r4\b|tixotropic)/, 'fc'],
    ['pi', 'Passivador d\'armadures', /passivador|passivant|pasivador|pasivante/, 'fc'],
    ['es', 'Fibra de carboni', /(fibra|laminat|banda) de carboni?o?\b/, 'fcg'],

    ['ob', 'Bloc de vidre', /(bloc|bloque) de vid|vidre emmotllat|vidrio moldeado/, 'fc'],
    ['ob', 'Bloc de morter tipus Split', /(blocs?|bloques?|pe[cs]es) [^.]{0,80}?tipus split/, 'fc'],
    ['ob', 'Bloc de morter de ciment', /blocs? (foradats? )?de (morter|formigo)|bloques? de (hormigon|mortero)/, 'fc'],
    ['ob', 'Maó calat', /mao calat|maons calats|ladrillo perforado/, 'fc'], ['ob', 'Maó massís', /mao massis|maons massissos|ladrillo macizo/, 'fc'], ['ob', 'Totxana', /totxan[ae]s?|ladrillo hueco/, 'fc'],
    ['ob', 'Supermaó', /supermao|encadellat ceramic/, 'fc'], ['ob', 'Tauló ceràmic', /taulo ceramic|bardo\b|machihembrado ceramico/, 'fc'], ['ob', 'Maó de cara vista', /cara vista (de|amb) mao|mao (de )?cara vista|ladrillo cara vista/, 'fc'],
    ['ob', (m) => 'Morter de calç' + (m[0].match(/nhl\s?-?\s?[\d,.]+/) ? ' ' + m[0].match(/nhl\s?-?\s?[\d,.]+/)[0].toUpperCase().replace(/NHL[\s-]*/, 'NHL ').replace('.', ',').replace(/,$/, '') : ''), /(morter|mortero) (de|a la) cal[cs]?\b[^,.;]{0,25}?nhl\s?-?\s?\d([.,]\d)?|(morter|mortero) (de|a la) cal[cs]?\b|\bnhl\s?-?\s?\d([.,]\d)?/, 'fc'],
    ['ob', 'Malla de fibra de vidre', /mall?a (de|d'armat|de refor[cz]?)[^,.]{0,12}fibra de vi/, 'fc'], ['ob', 'Morter monocapa', /(morter|mortero) monocapa/, 'fcg'],
    ['ob', 'Morter industrialitzat per a ram de paleta', /(morter|mortero) per a ram de paleta|(morter|mortero) (d'obra|industrial|sec)/, 'fc'],
    ['ob', (m) => 'Morter mixt ' + m[1], /(?:morter|mortero) mixte?o? (1:[\d,.:]*\d)/, 'f'],
    ['ob', (m) => 'Morter de ciment ' + m[1], /(?:morter|mortero) (?:de )?ciment(?:o)? (1:[\d,.:]*\d)/, 'f'],
    ['ob', 'Peces de morter de ciment', /pe[cs]es de morter|pe[cs]a de morter/, 'fc'], ['ob', 'Peces de pedra artificial', /pedra artificial|piedra artificial/, 'fc'],
    ['ob', 'Pedra natural', /pedra natural|piedra natural|\bgranit\b|\bmarbre\b|pedra calcaria (?!en)|pedra sorrenca|\bmarmol\b/, 'fc'], ['ob', 'Teula ceràmica', /teul(a|es)\b|\btejas?\b/, 'fcg'],
    ['ob', 'Grava de pedrera', /gra(va|ves) de pedrera|\bgrava\b|tot-?u\b|zahorra/, 'fc'],

    ['im', 'Làmina EPDM', /\bepdm\b(?! enras)/, 'fcg'], ['im', 'Làmina autoadhesiva bituminosa', /lamina autoadhesiva[^,.]{0,25}bet(um|un)/, 'fcg'],
    ['im', 'Làmina bituminosa SBS', /(lamina|lamines|membrana|laminas)[^.]{0,170}?(betum|betun|\blbm\b|\bsbs\b)[^.]{0,60}?(armadura|geotextil|$)|tela asfaltica|lamina asfaltica/, 'fcg'],
    ['im', 'Làmina de PVC o TPO', /lamina (impermeabilitzant )?(de )?(pvc|tpo)\b/, 'fcg'], ['im', 'Impermeabilització líquida', /(impermeabilitza|impermeabiliza)\w* (liquid|continu)\w*|membrana liquida|poliurea|(morter|mortero) impermeabilit?za\w*/, 'fcg'],
    ['im', 'Geotèxtil', /geotextil/, 'fc'], ['im', 'Làmina de polietilè', /(lamina|film|vel)( separadora)? de polietile/, 'fc'], ['im', 'Làmina drenant', /lamina (nodular|drena)/, 'fc'], ['im', 'Barrera de vapor', /barrera de vapor/, 'fc'],
    ['im', 'Aïllament de poliestirè extruït (XPS)', /\bxps\b|poli?estire extru\w*|poliestireno extru\w*/, 'fc'], ['im', 'Aïllament de poliestirè expandit (EPS)', /\beps\b|poliestire expandit|poliestireno expandido/, 'fc'],
    ['im', 'Aïllament de llana mineral', /llana (mineral|de roca|de vidre)|lana (mineral|de roca|de vidrio)/, 'fc'], ['im', 'Escuma de poliuretà projectat', /poliureta(no)? projectat|poliuretano proyectado|escuma de poliureta/, 'fc'],
    ['im', 'Sistema d\'aïllament exterior SATE', /\bsate\b|\betics\b/, 'fcg'],

    ['ac', 'Estuc de calç', /estuc\w*[^,.]{0,25}cal[cs]?\b|estuc\b|estuco/, 'fg'], ['ac', 'Guix', /enguixat|yeso (proyectado|negro)|guix (de projectar|b1)/, 'fc'],
    ['ac', 'Placa de guix laminat', /plaques? de guix laminat|placas? de yeso laminado|\bpladur\b|cartro[ -]guix/, 'fc'], ['ac', 'Placa d\'escaiola per a cel ras', /plaques? d'escaiola|placas? de escayola/, 'fc'],
    ['ac', 'Perfileria per a guix laminat i cel ras', /perfileria de (planxa|mestres)|estructura d'acer galvanitzat vist|perfileria de acero galvanizado/, 'fc'],
    ['ac', 'Plafó de planxa d\'acer lacat', /plafons? de planxa|panell? sandvitx|panel sandwich/, 'fcg'],
    ['pa', 'Paviment de terratzo', /terratzo|terrazo/, 'fc'], ['pa', 'Paviment de gres porcellànic', /gres (porcell?an\w*|extru\w*)|gres\b/, 'fc'],
    ['ac', 'Rajola ceràmica', /rajol(a|es) (de )?(ceramica|valencia)|(rajola|azulejo|alicatado)\b|ceramica premsada/, 'fc'], ['pa', 'Paviment de llambordes', /llambord\w*|adoquin\w*|panot\w*/, 'fc'],
    ['pa', 'Paviment de resina de poliuretà ciment', /resin\w+ de poliureta(no)? ciment/, 'fcg'], ['pa', 'Paviment de resina epoxi', /paviment[^,.]{0,30}epoxi|pavimento[^,.]{0,30}epoxi/, 'fcg'],
    ['pa', 'Paviment de fusta o laminat', /parquet|tarima|paviment (de fusta|laminat|vinilic)|suelo (laminado|vinilico)/, 'fc'], ['pa', 'Perfil per a junt de dilatació', /junt de dilatacio[^.]{0,30}amb perfil|perfil[^,.]{0,20}junta? de dilata/, 'f'],
    ['ac', 'Cantonera de PVC', /cantonera de pvc/, 'f'],

    ['pi', 'Pintura anticarbonatació', /anticarbonata\w*/, 'fc'], ['pi', 'Pintura intumescent', /intumescent\w*/, 'fcg'], ['pi', 'Revestiment acrílic de façana', /revestiment elastic petri|revestimiento petreo|pintura petria/, 'f'],
    ['pi', 'Pintura al silicat', /(pintura|pintat)[^,.]{0,20}silicat\w*|pintura mineral/, 'f'], ['pi', 'Pintura de calç', /pintura (de|a la) cal[cs]?\b/, 'f'], ['pi', 'Pintura plàstica', /pintura (plastica|acrilica)/, 'f'],
    ['pi', 'Esmalt sintètic', /esmalte? (sintetic\w*|d'oxid|de poliureta)|\boxiron\b/, 'f'], ['pi', 'Imprimació antioxidant', /(imprimacio|minio|imprimacion) (antioxidant|anticorros)\w*|imprimacio color/, 'f'], ['pi', 'Vernís o protector per a fusta', /\bvernis\b|\bbarniz\b|lasur/, 'f'],
    ['pi', 'Hidrofugant', /pintura hidrofug\w*|hidrofugant de|(tractament|producte) hidrofug\w*/, 'f'], ['pi', 'Consolidant', /\bconsolidant\b|silicat d'etil|consolidante/, 'f'], ['pi', 'Biocida', /biocida|fungicida/, 'f'],

    ['fu', 'Persiana', /\bpersian(a|es|as) (d'|de )/, 'fcg'], ['fu', (m) => 'Finestra ' + mat(m[0]), /(finestr\w+|ventana|balconera)s?( practicable| fixa| corredissa| basculant)*[^.;]{0,25}?(d'alumini|de aluminio|de fusta|de madera|de pvc|d'acer)/, 'fcg'],
    ['fu', 'Porta tallafoc', /port(a|es)[^,.]{0,30}(tallafoc|cortafuego|\bei\d?\s?\d+)|puerta[^,.]{0,20}cortafuego/, 'fcg'], ['fu', (m) => 'Porta ' + mat(m[0]), /(?:port(?:a|es)|puertas?)\b(?! cegues| vidrier)[^.;]{0,25}?(?:d'alumini|de aluminio|de fusta|de madera|de pvc|d'acer|de acero|de vidre|metallica)/, 'fcg'],
    ['fu', 'Barana d\'acer', /barana (d'acer|metallica)|barandilla (de acero|metalica)/, 'fg'], ['fu', 'Passamà d\'acer', /passama d'acer|pasamanos de acero/, 'fg'], ['fu', 'Reixa d\'acer', /reixa (d'acer|d'entrama\w*|metallica)|reja de acero/, 'fg'],
    ['fu', 'Vidre', /vidre (doble|laminar|trempat|laminat|aillant|baix)|doble vidre|(vidrio|acristalamiento) (doble|laminar|templado)|doble acristalamiento/, 'fcg'],
    ['fu', 'Remat de planxa d\'acer', /remat de planxa d'acer|remate de chapa/, 'f'], ['fu', 'Planxa d\'acer', /planxa d'acer(?! llisa| plegada| galvanitzat)|chapa de acero/, 'fcg'], ['fu', 'Tub d\'acer galvanitzat', /tub d'acer galvanitzat|tubo de acero galvanizado/, 'fcg'],
    ['fu', 'Guies d\'acer galvanitzat', /guies d'acer galvanitzat/, 'f'], ['fu', 'Planxa de zinc', /\bzinc\b/, 'fc'], ['fu', 'Coure', /(planxa|canal\w*|baixant\w*|tub) de coure|(chapa|tubo|canalon) de cobre/, 'fc'],

    ['sa', (m) => 'Tub de PVC' + (/pvc-u|sn/.test(m[0]) ? ' per a sanejament' : ' per a desguàs'), /tub(?:o)? de pvc(?! folrat)(?:-u)?[^,;.]{0,60}|baixant de pvc|claveguero de pvc|ramal de pvc/, 'f'],
    ['sa', 'Baixant de fosa', /baixants? de (fosa|fundicio)|bajante de fundicion/, 'fc'], ['sa', 'Tub de polietilè', /tubo? de polietile(no)?|\bpead\b/, 'f'], ['sa', 'Tub multicapa', /multicapa/, 'f'],
    ['sa', 'Canal ranurat d\'acer inoxidable', /canal ranurat/, 'fc'], ['sa', 'Tapa i bastiment d\'acer inoxidable', /tapa d'acer inoxidable/, 'fg'], ['sa', 'Tapa i bastiment de fosa', /(tapa|bastiment|reixa)[^,.]{0,25}(de fosa|fundicion)/, 'fg'],
    ['sa', 'Plat de dutxa', /plat de dutxa(?! ?quadrat de dutxa)|plato de ducha/, 'fc'], ['sa', 'Aparells sanitaris', /\binodor\w*|\blavabo\b|\brentamans\b|aigu?era\b/, 'fcg'], ['sa', 'Aixetes', /aixet(a|es)|griferia|automescladora/, 'fg'], ['sa', 'Ruixador de dutxa', /ruixador fix/, 'f'],
    ['sa', 'Canaló', /\bcanalo(n)?\b/, 'fc'],

    ['el', 'Detector de fums', /detector\w* (optic\w* )?de (fums|humos)/, 'fcg'], ['el', 'Detector de presència o intrusió', /detector volumetric|detector\w* de (presencia|moviment)|infraroigs passius/, 'fcg'], ['el', 'Llum d\'emergència', /(llum|llumenera|luminaria)s? d(e |')emergencia/, 'fcg'],
    ['el', 'Llumeneres', /downlight|llumener(a|es) (?!decorativa)|\blluminaria (?!i)\w*|luminaria led|llum decoratiu/, 'fcg'], ['el', 'Extintor', /extintor/, 'fcg'],
    ['el', 'Cable elèctric', /(cable|conductor)s? (unipolar|multipolar|de coure|electric|h07|rz1|blindat|deteccio|de cobre)[^,.;]{0,20}/, 'fc'], ['el', 'Tub corrugat elèctric', /tub (flexible )?corrugat|tubo corrugado/, 'fc'],
    ['el', 'Canal de PVC per a cables', /canal aillant de pvc|canaleta de pvc|safata portacables/, 'fc'], ['el', 'Caixes de derivació', /caix(a|es) de derivacio|cajas? de derivacion/, 'fc'], ['el', 'Mecanismes elèctrics', /interruptor\w* (?!diferencial|automatic|magneto)|endolls?\b|mecanisme\w* (d'accionament|electric)/, 'fc'],
    ['el', 'Quadre elèctric i proteccions', /quadre (electric|de distribucio)|interruptor\w* (diferencial|automatic|magneto)\w*|cuadro electrico/, 'fcg'], ['el', 'Plaques fotovoltaiques', /fotovoltai\w*/, 'fcg'],
    ['cl', 'Equip de climatització', /(unitat (interior|exterior)|equip) de climatitzacio|bomba de calor|aerotermi\w*|\bsplit (mural|de paret)/, 'fcg'], ['cl', 'Conductes de ventilació', /conduct\w* (de|per a) (ventilacio|xapa|llana|climatitzacio)/, 'fc'], ['cl', 'Ventilador o recuperador', /recuperador de calor|\bventilador\b|\bextractor\b/, 'fcg'], ['cl', 'Caldera', /\bcaldera\b/, 'fcg'], ['cl', 'Ascensor', /ascensor/, 'fcg'],

    ['fi', 'Resina epoxi per a ancoratges', /resin\w+ epoxi|morter de resines|resina epoxidica/, 'fc'], ['fi', 'Ancoratge químic', /tac\w* quimic\w*|(ancoratge|fixacio|anclaje) quimic\w*/, 'fc'], ['fi', 'Grapes i ganxos d\'acer inoxidable', /(grap(a|es)|ganxos|varill\w+|barres) d'acer inoxidable/, 'f'],
    ['fi', 'Massilla de poliuretà', /(massilla|segellador|masilla)[^,.]{0,20}poliureta\w*|sikaflex/, 'fc'], ['fi', 'Silicona', /\bsilicona\b/, 'fc'], ['fi', 'Cordó de polietilè per a junts', /cordo cel+ular|fons de junt/, 'f'],
    ['fi', 'Adhesiu per a ceràmica', /adhesiu( cimentos)?( per a rajola[^,.]{0,15})?( tipus)? c[12]\w*|(morter|mortero) adhesi[uv]o?|adhesivo cementoso|cola per a rajola/, 'fc'], ['fi', 'Beurada de rejuntat', /beurada (cg\d|per a|amb)|(morter|mortero) de (rejuntat|juntas)|rejuntado/, 'fc'],
  ].map(([g, n, re, docs]) => ({ g, n, re: new RegExp(re.source, 'g'), docs }));
  function mat(t) { return /alumini/.test(t) ? "d'alumini" : /pvc/.test(t) ? 'de PVC' : /fusta|madera/.test(t) ? 'de fusta' : /vidre/.test(t) ? 'de vidre' : "d'acer"; }

  const MIDA = /\bdn\s?\d+|\bd\.?\s?\d{2,3}\s?mm|\d+(?:[.,]\d+)?\s?(?:mm|cm) (?:de |d')?(?:gruix|diametre|espesor|diametro)|\b\d+(?:[.,]\d+)?x\s?\d+(?:[.,]\d+)?(?:x\d+(?:[.,]\d+)?)?\s?(?:mm|cm)?(?=[\s.,;)]|$)|\d+(?:[.,]\d+)?\s?(?:g|kg)\/m[23²³]|\bclasse [a-z]\d{2,3}\b|\d+(?:[.,]\d+)?\s?w\b/g;
  const STOP = /^(split|downlight|c[12]|i{1,3}|parking|estandard|italia|a|b|h)$/i;
  const CASES = /\b(sika\w*|mapei\w*|weber[ .]\w+|danosa|texsa|soprema|knauf|pladur|placo|rockwool|isover|ursa|schl[uü]ter\w*|hilti|fischer|w[uü]rth|ulma|roca|grohe|philips|simon|legrand|schneider|daikin|mitsubishi|velux|technal|cortizo|hydro|kommerling|keim|propamsa|fassa|kerakoll|parex\w*|baumit|firestone|geoplus|murfor|onduline|jansen|jotun|valentine|titan(?:lux)?)\b/i;
  /* Marca o model citats: «tipus X o equivalent», «marca X» o una casa coneguda */
  function marques(t) {
    const out = [], b = net(t); let m; const re = /\b(?:tipus|tipo|marca|model|modelo) "?((?:[A-ZÀ-Ý]|weber)[\wÀ-ÿ.\-/]*(?: (?:[A-Z0-9][\wÀ-ÿ.\-/]*|o? ?weber))*)/g;
    while ((m = re.exec(t))) { const n = m[1].replace(/[.,\-/]+$/, '').split(' ').slice(0, 6).join(' '); if (!STOP.test(n) && n.length > 2 && !/^(UNE|EN|HA|HM|S\d|B\d|C\d|CEM|IP|LD|HD)\b/.test(n)) out.push({ i: m.index, n }); }
    if (!out.length && (m = CASES.exec(t)) && b) out.push({ i: m.index, n: m[0] });
    return out;
  }

  /* El tros on surt, sense tallar paraules */
  const frag = (t, i, j) => { let a = Math.max(0, i - 40), z = Math.min(t.length, j + 90); while (a > 0 && t[a - 1] !== ' ') a--; while (z < t.length && t[z] !== ' ') z++; return t.slice(a, z).trim(); };
  function deText(text) {
    const t = junta(text), b = net(text); if (!b) return [];
    const pres = [], lliure = (i, j) => pres.every((p) => j <= p.i || i >= p.j);
    for (const c of CAT) { c.re.lastIndex = 0; let m; while ((m = c.re.exec(b))) { if (!m[0]) { c.re.lastIndex++; continue; } const i = m.index, j = i + m[0].length; if (lliure(i, j)) pres.push({ i, j, n: typeof c.n === 'function' ? c.n(m) : c.n, g: c.g, docs: c.docs }); } }
    pres.sort((a, z) => a.i - z.i);
    const out = new Map(), marc = marques(t);
    pres.forEach((p, q) => {
      const fi = Math.min(pres[q + 1] ? pres[q + 1].i : b.length, p.i + 130), tros = b.slice(p.i, Math.max(fi, p.j)), k = clau(p.n);
      const o = out.get(k) || { k, n: p.n, g: G[p.g], docs: p.docs, car: [], marca: '', x: frag(t, p.i, p.j) }; out.set(k, o);
      (tros.match(MIDA) || []).slice(0, 2).forEach((x) => { const y = t.slice(p.i, Math.max(fi, p.j)).slice(tros.indexOf(x), tros.indexOf(x) + x.length).trim(); if (!o.car.includes(y)) o.car.push(y); });
      const mm = marc.find((x) => x.i >= p.i - 45 && !x.us && (!pres[q + 1] || x.i < pres[q + 1].i + 3 || x.i < p.j)); if (mm && !o.marca) { o.marca = mm.n; mm.us = 1; }
    });
    return [...out.values()];
  }

  const FORA_CAP = /seguretat i salut|seguridad y salud|residus|residuos|mitjans auxiliars|medios auxiliares|enderroc|demolici|bastid|andami|control de qualitat|moviment de terres/;
  const FEINA = /^(partida al[cç]ada|p\.?a\.? |enderroc|arrenca|desmunta|repica|picad|extracci|eliminaci|retirada|neteja|limpieza|excavaci|carrega|transport|disposici|deposici|classificaci|tall |lloguer|alquiler|amorti[tz]|muntatge (i desmuntatge )?(de|d')? ?(bastid|lon)|demolici|desconnexi|encofrat|encofrado|elaboraci|realitzaci|ajud|replanteig|proves? |recerca|repas|sanejat|protecci|legalitzaci|projecte|certifica|gesti|repassos|trasllat|aplec|desinstal|buidat|rebaix|apuntalament|bastida|contenidor)/;
  const NOU = /\b(subministr\w*|suministr\w*|collocacio de|colocacion de|reposicio|substitucio per|nou|nova|noves|nous|imprimacio|aplicacio de|segellat amb|sellejat amb|pintat amb)\b/;
  const REUS = /provinent d'aplec|procedent d'aplec|recollocaci|recuperad|acopio existente/;
  const VERB = /^(subministra?(ment)?|suministro|instal+aci\w*|collocaci\w*|muntatge|formaci\w*|execuci\w*|reposici\w*|subtituci\w*|substituci\w*|aplicaci\w*|estesa|reparaci\w*|reconstrucci\w*|connexi\w*|punt|alimentaci\w*|revisi\w*|creaci\w*|fixaci\w*|treballs?|reproducci\w*|consolidaci\w*|recalc\w*|matarraco|adequaci\w*|reblert|acabat|segellat|pintat|arrebossat|enrajolat|capa|armadura|coronament)\b/;
  function dePartida(p) {
    const cap = net(p.capitol), d = net(p.descripcio), mats = p.materials || [];
    if (FORA_CAP.test(cap) || (REUS.test(d) && !/\bnou\b|\bnova\b|\bnous\b|\bnoves\b/.test(d))) return [];
    let t = junta([p.descripcio, String(p.text || '').startsWith(String(p.descripcio || '').slice(0, 40)) ? '' : p.text].filter(Boolean).join('. ')); const lloc = net(t);
    if (String(p.text || '').startsWith(String(p.descripcio || '').slice(0, 40)) && String(p.text || '').length > String(p.descripcio || '').length) t = junta(p.text);
    if (FEINA.test(d)) { const m = NOU.exec(lloc); if (!m) return []; t = t.slice(m.index); }
    else if (/^(re)?(pintat|pintado|envernissat)/.test(d)) { const m = /,? (amb|con) |,? a(l| l') ?'?esmalt|,? a la cal/.exec(lloc); if (m) t = t.slice(m.index); }
    const out = deText([t, ...mats].join('. ')).map((x) => ({ ...x, seg: true }));
    if (out.length || FEINA.test(d) || VERB.test(d)) return out;
    const n = junta(p.descripcio).split(/,|;|\.\s|\(| per a | para | col+ocad| de \d| segons | amb | format /i)[0].trim(); if (n.length < 4 || n.length > 90) return out;
    return [{ k: clau(n), n: n[0].toUpperCase() + n.slice(1), g: G.al, docs: 'fc', car: [], marca: (marques(t)[0] || {}).n || '', x: t.slice(0, 130) }];
  }

  /* Document del projecte: les línies de cada pàgina, juntes. El que comparteix paraula amb un enderroc no compta. */
  function deLinies(linies) {
    const pg = new Map(), out = new Map(); linies.forEach((l) => { const k = l.pg || 1; pg.set(k, (pg.get(k) || '') + (l.text || (l.cel || []).map((c) => c.t || c).join(' ')) + '\n'); });
    for (const [n, tx] of pg) for (const fr of junta(tx.replace(/-\n(?=[a-zà-ÿ])/g, '')).split(/(?<=[a-zà-ÿ0-9)]{2}\.) (?=[A-ZÀ-Ý])/)) {
      if (FEINA.test(net(fr).replace(/^[\d. ]+/, ''))) continue;
      for (const m of deText(fr)) { const o = out.get(m.k) || { ...m, pgs: [] }; out.set(m.k, o); if (!o.pgs.includes(n)) o.pgs.push(n); if (!o.marca && m.marca) { o.marca = m.marca; o.x = m.x; } m.car.forEach((c) => { if (!o.car.includes(c) && o.car.length < 6) o.car.push(c); }); }
    }
    return [...out.values()];
  }
  return { deText, dePartida, deLinies, clau, net, G };
})();
if (typeof module !== 'undefined') module.exports = ObradorMaterials;
