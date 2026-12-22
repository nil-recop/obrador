/* Planificació: tasques de cada obra (fases, tasques i subtasques) amb Gantt, hores previstes i reals (dels parts) i càrrega de l'equip.
   Una tasca amb subtasques agafa les dates de les seves subtasques i l'avanç ponderat per hores previstes. */

navAfegeix('Obres', ['planificacio', 'Planificació', 'M3 5h8M3 10h14M3 15h10M3 20h18M14 3v4M20 8v4'], 'certificacions');
DEPT.planificacio = 'Obres';
const T_ESTATS = ['Pendent', 'En curs', 'Bloquejada', 'Feta'];

/* ---------- Fitxa de la tasca ---------- */
M.tasques.s = 'tasca';
M.tasques.camps = [
  { k: 'titol', l: 'Fase o tasca', tp: 'text', req: 1, w: 1 }, { k: 'obraId', l: 'Obra', tp: 'obra', req: 1 }, { k: 'pareId', l: 'Dins de (fase o tasca)', tp: 'tasca' },
  { k: 'inici', l: 'Inici', tp: 'date' }, { k: 'fi', l: 'Fi', tp: 'date' }, { k: 'horesPrev', l: 'Hores previstes', tp: 'num' }, { k: 'avanc', l: 'Avanç (%)', tp: 'pct' },
  { k: 'responsableId', l: 'Responsable', tp: 'persona' }, { k: 'depen', l: 'Comença després de', tp: 'tasca' },
  { k: 'estat', l: 'Estat', tp: 'sel', o: T_ESTATS }, { k: 'notes', l: 'Notes', tp: 'area', w: 1 }];
M.parts.camps.splice(M.parts.camps.findIndex((f) => f.k === 'obraId') + 1, 0, { k: 'tascaId', l: 'Tasca (planificació)', tp: 'tasca' });
const _fieldT = fieldHtml;
fieldHtml = function (f, v) {
  if (f.tp !== 'tasca') return _fieldT(f, v);
  return `<div class="fld"><label for="fld-${f.k}">${esc(f.l)}</label><select id="fld-${f.k}" name="${f.k}" data-tasques="1" data-v="${esc(v || '')}" ${CANWRITE ? '' : 'disabled'}><option value="">— Cap —</option></select></div>`;
};
/* Les opcions de tasca depenen de l'obra triada al formulari */
function tOpcions() {
  const fm = $('#frm'); if (!fm) return;
  const oid = fm.elements.obraId && fm.elements.obraId.value, jo = fm.dataset.id;
  fm.querySelectorAll('select[data-tasques]').forEach((s) => {
    const v = s.value || s.dataset.v, ts = tArbre(oid).filter((x) => x.t.id !== jo && !(s.name === 'pareId' && jo && tDesc(jo).includes(x.t.id)));
    s.innerHTML = '<option value="">— Cap —</option>' + ts.map((x) => `<option value="${esc(x.t.id)}" ${x.t.id === v ? 'selected' : ''}>${'  '.repeat(x.n)}${x.n ? '└ ' : ''}${esc(x.t.titol || '')}</option>`).join('');
  });
}
const _openT = openForm;
openForm = function (mk, id, def) {
  if (mk === 'tasques' && !id) { const d = def || {}; def = { inici: today(), fi: diesMes(today(), 7), estat: 'Pendent', ...d }; }
  _openT(mk, id, def);
  if (mk === 'tasques' || mk === 'parts') tOpcions();
};
document.addEventListener('change', (e) => { if (e.target.id === 'fld-obraId' && $('#frm') && ['tasques', 'parts'].includes($('#frm').dataset.mk)) tOpcions(); });
const _saveT = saveForm;
saveForm = function () {
  const fm = $('#frm');
  if (fm && fm.dataset.mk === 'tasques') {
    const i = fm.elements.inici.value, f = fm.elements.fi.value, a = fm.elements.avanc.value;
    if (i && f && f < i) { toast('La data de fi és anterior a la d\'inici.'); fm.elements.fi.focus(); return; }
    if (a !== '' && (+a < 0 || +a > 100)) { toast('L\'avanç ha de ser entre 0 i 100.'); return; }
    if (fm.elements.estat.value === 'Feta' && a === '') fm.elements.avanc.value = 100;
  }
  return _saveT();
};

/* ---------- Càlculs ---------- */
const tDe = (oid) => S.tasques.filter((t) => t.obraId === oid);
const tFills = (id) => S.tasques.filter((t) => t.pareId === id);
const tDesc = (id) => tFills(id).flatMap((x) => [x.id, ...tDesc(x.id)]);
const tOrd = (a, b) => (a.ordre ?? 1e9) - (b.ordre ?? 1e9) || String(a.inici || '9').localeCompare(String(b.inici || '9')) || String(a.titol).localeCompare(String(b.titol), 'ca');
function tArbre(oid) {
  const ts = tDe(oid), ids = new Set(ts.map((t) => t.id)), out = [], vist = new Set();
  const caps = ts.some(tcEs) ? capsOrd(oid) : [], ord = (l) => tcOrdena(l.sort(tOrd), caps);
  const va = (t, n) => { if (vist.has(t.id)) return; vist.add(t.id); out.push({ t, n }); ord(ts.filter((x) => x.pareId === t.id)).forEach((x) => va(x, n + 1)); };
  ord(ts.filter((t) => !t.pareId || !ids.has(t.pareId))).forEach((t) => va(t, 0));
  return out;
}
/* ---------- Tasques per capítols ----------
   Cada tasca creada des d'un capítol en guarda el nom a `capitol` ('' = partides sense capítol). Els capítols que comparteixen el començament
   («Planta baixa. Enderrocs», «Planta baixa. Paviments») van dins d'una tasca comuna, que guarda aquest començament a `capGrup`. */
const TC_SEP = '. ', tcNorm = (x) => String(x || '').trim().toLocaleLowerCase('ca');
const tcEs = (t) => t.capitol != null || t.capGrup != null;
/* Les tasques de capítols segueixen l'ordre dels capítols a Partides; la resta no es mou de lloc */
function tcOrdena(l, caps) {
  const pos = (t) => { const i = caps.findIndex((c) => (t.capitol != null ? c === t.capitol : c.startsWith(t.capGrup + TC_SEP))); return i < 0 ? 1e9 : i; };
  const q = l.filter(tcEs).sort((a, b) => pos(a) - pos(b));
  return l.map((t) => (tcEs(t) ? q.shift() : t));
}
/* Capítols de l'obra amb la cadena de grups on van i el títol que els queda. Les contradictòries rebutjades no compten */
function tcCapitols(oid) {
  const de = (mk) => S[mk].filter((p) => p.obraId === oid && p.estat !== 'Rebutjat'), ps = de('partides'), ms = de('modificats'), propis = (obra(oid) || {}).capitols || [];
  const caps = capsOrd(oid).filter((c) => (c ? propis.includes(c) || [...ps, ...ms].some((p) => p.capitol === c) : ps.some((p) => !p.capitol)));
  if (!caps.some(Boolean)) return [];
  const esGrup = (g) => /\p{L}{3}/u.test(g) && !caps.includes(g) && caps.filter((c) => c.startsWith(g + TC_SEP)).length > 1;
  return caps.map((c) => {
    const tr = c.split(TC_SEP), grups = []; let des = 0;
    for (let i = 1; i < tr.length; i++) { const g = tr.slice(0, i).join(TC_SEP); if (esGrup(g)) { grups.push({ g, titol: tr.slice(des, i).join(TC_SEP) }); des = i; } }
    const seves = ps.filter((p) => (p.capitol || '') === c);
    return { c, grups, titol: c ? tr.slice(des).join(TC_SEP) : 'Partides sense capítol', n: seves.length, hores: Math.round(sum(seves, horesPrev)) };
  });
}
/* Fases habituals creades amb el botó i que ningú no ha tocat: només tenen títol i dates */
function tcFasesBuides(oid) {
  const ts = tDe(oid), buides = ts.filter((t) => FASES.includes(t.titol) && !tcEs(t) && !t.pareId && (t.estat || 'Pendent') === 'Pendent' && !+t.horesPrev && !+t.avanc && !t.responsableId && !t.depen && !t.notes
    && !ts.some((x) => x.pareId === t.id || x.depen === t.id) && !S.parts.some((p) => p.tascaId === t.id));
  return buides.length && buides.every((t) => t.inici === buides[0].inici && t.fi === buides[0].fi) ? buides : [];
}
const tcMateixa = (oid, x, menys = []) => tDe(oid).find((t) => !tcEs(t) && !menys.some((m) => m.id === t.id) && [tcNorm(x.c), tcNorm(x.titol)].includes(tcNorm(t.titol)));
/* Capítols que encara no tenen tasca */
function tcFalten(oid) {
  const ts = tDe(oid), buides = tcFasesBuides(oid);
  return tcCapitols(oid).filter((x) => !ts.some((t) => t.capitol === x.c) && !tcMateixa(oid, x, buides));
}
function tcObre(oid) {
  const l = tcFalten(oid), b = tcFasesBuides(oid);
  const fila = (at, t, s) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--line)"><input type="checkbox" ${at} checked style="margin-top:3px"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${t}</span><span class="small" style="white-space:nowrap">${s}</span></label>`;
  drawer(`Tasques per capítols · ${obraTxt(oid)}`, `<div>${l.map((x) => fila(`data-tccap="${esc(x.c)}"`, (x.grups.length ? `<span class="small" style="display:block">${esc(x.grups.map((g) => g.titol).join(' › '))}</span>` : '') + esc(x.titol), x.n === 1 ? '1 partida' : x.n + ' partides')).join('')}</div>
    ${b.length ? `<div><b>Tasques que ja hi ha</b>${fila('id="tc-fases"', b.length === 1 ? 'Treu la fase habitual que no s\'ha fet servir' : `Treu les ${b.length} fases habituals que no s'han fet servir`, '')}</div>` : ''}`,
    `<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="tcDesa" data-id="${esc(oid)}">Crea les tasques</button>`);
}
async function tcDesa(oid, b) {
  const tria = new Set([...document.querySelectorAll('[data-tccap]')].filter((x) => x.checked).map((x) => x.dataset.tccap)), treu = $('#tc-fases') && $('#tc-fases').checked ? tcFasesBuides(oid) : [];
  const l = tcFalten(oid).filter((x) => tria.has(x.c)), o = obra(oid) || {};
  if (!l.length) { toast('Tria almenys un capítol.'); return; }
  b.disabled = true;
  const base = { obraId: oid, estat: 'Pendent', inici: o.inici || '', fi: o.fi || '' }, grups = new Map(tDe(oid).filter((t) => t.capGrup != null).map((t) => [t.capGrup, t.id]));
  let ordre = Math.max(-1, ...tDe(oid).map((t) => +t.ordre || 0)) + 1, n = 0;
  try {
    for (const x of l) {
      const igual = tcMateixa(oid, x, treu);
      if (igual) { const { id, ...r } = igual; await save('tasques', id, { ...r, capitol: x.c }); continue; }
      let pareId = '';
      for (const g of x.grups) {
        if (!grups.has(g.g)) { const id = newId('ta'); await save('tasques', id, { ...base, titol: g.titol, capGrup: g.g, pareId, ordre: ordre++ }); grups.set(g.g, id); }
        pareId = grups.get(g.g);
      }
      await save('tasques', newId('ta'), { ...base, titol: x.titol, capitol: x.c, pareId, ordre: ordre++, ...(x.hores ? { horesPrev: x.hores } : {}) });
      b.textContent = `Desant ${++n}/${l.length}`;
    }
    for (const t of treu) await remove('tasques', t.id);
  } catch (e) { b.disabled = false; b.textContent = 'Crea les tasques'; return; }
  logA(`Tasques per capítols creades a ${obraTxt(oid)}`); closeDrawer(); toast('Tasques creades. Ajusta\'n les dates.');
}
/* Quan un capítol canvia de nom a Partides, la seva tasca el segueix (el títol, només si no s'havia canviat a mà) */
async function tcReanomena(oid, canvis) {
  for (const t of tDe(oid).filter((x) => x.capitol && canvis.has(x.capitol))) {
    const { id, ...r } = t, vell = t.capitol, nou = canvis.get(vell), pre = vell.endsWith(t.titol) ? vell.slice(0, vell.length - t.titol.length) : null;
    await save('tasques', id, { ...r, capitol: nou, titol: pre == null ? t.titol : nou.startsWith(pre) ? nou.slice(pre.length) || nou : nou });
  }
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act="tcObre"],[data-act="tcDesa"]'); if (!a) return;
  if (a.dataset.act === 'tcObre') tcObre(a.dataset.id); else tcDesa(a.dataset.id, a);
});
const horesReals = (id) => sum(S.parts.filter((p) => p.tascaId === id), (p) => +p.hores || 0);
/* Valors d'una tasca, amb les subtasques incloses */
function tVal(t) {
  const fs = tFills(t.id);
  if (!fs.length) { const hp = +t.horesPrev || 0, av = t.estat === 'Feta' ? 100 : +t.avanc || 0; return { inici: t.inici || '', fi: t.fi || t.limit || '', hp, hr: horesReals(t.id), av, resum: false }; }
  const vs = fs.map(tVal), pes = (v) => v.hp || 1, ini = vs.map((v) => v.inici).filter(Boolean).sort()[0] || t.inici || '', fi = vs.map((v) => v.fi).filter(Boolean).sort().pop() || t.fi || '';
  return { inici: ini, fi, hp: sum(vs, (v) => v.hp) || +t.horesPrev || 0, hr: horesReals(t.id) + sum(vs, (v) => v.hr), av: sum(vs, (v) => v.av * pes(v)) / sum(vs, pes), resum: true };
}
const tTard = (t, v) => v.fi && v.fi < today() && v.av < 100;
const persNom = (id) => { const p = S.personal.find((x) => x.id === id); return p ? p.nom : ''; };
const dies = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

/* ---------- Gantt ---------- */
(() => { const s = document.createElement('style'); s.textContent = `.gantt td{vertical-align:middle}.gantt .gc{position:relative;height:26px;min-width:120px}.gantt .gb{position:absolute;top:6px;height:14px;border-radius:3px;background:color-mix(in srgb,var(--accent) 28%,transparent);border:1px solid var(--accent);overflow:hidden;box-sizing:border-box}.gantt .gb i{position:absolute;inset:0 auto 0 0;background:var(--accent)}.gantt .gb.resum{height:8px;top:9px;border-radius:0;background:var(--ink);border-color:var(--ink)}.gantt .gb.resum i{background:var(--ink)}.gantt .gb.ok{border-color:var(--ok)}.gantt .gb.ok i{background:var(--ok)}.gantt .gb.bad{border-color:var(--bad)}.gantt .gb.bad i{background:var(--bad)}.gantt .gb.tard{outline:2px solid var(--warn);outline-offset:1px}.gantt .avui{position:absolute;top:0;bottom:0;width:0;border-left:2px dashed var(--bad);opacity:.6}.gantt .gm{position:absolute;top:0;font-size:10.5px;color:var(--muted);white-space:nowrap;border-left:1px solid var(--line);padding-left:3px;height:100%}.gantt th.gh{position:relative;height:30px;padding:0}.carrega td.num{font-variant-numeric:tabular-nums}.carrega td.alt{background:color-mix(in srgb,var(--bad) 14%,transparent);font-weight:600}.carrega td.abs{background:color-mix(in srgb,var(--info,#3b82f6) 14%,transparent)}`; document.head.append(s); })();
function ganttEscala(a, b) {
  const ini = a.slice(0, 7) + '-01', fi = diesMes(mesMes(b.slice(0, 7), 1) + '-01', -1), n = Math.max(1, dies(ini, fi) + 1);
  const pos = (d) => Math.max(0, Math.min(100, dies(ini, d) / n * 100)), ms = mesosEntre(ini.slice(0, 7), fi.slice(0, 7)), pas = Math.ceil(ms.length / 8);
  const cap = ms.map((m, i) => (i % pas ? '' : `<span class="gm" style="left:${pos(m + '-01')}%">${esc(nomMesC(m).replace(/ de /, ' ').slice(0, 3) + ' ' + m.slice(2, 4))}</span>`)).join('');
  const t = today(), avui = t >= ini && t <= fi ? `<span class="avui" style="left:${pos(t)}%"></span>` : '';
  return { pos, cap, avui, n, ini };
}
const barra = (E, a, b, av, cls, tip) => (a && b ? `<span class="gb ${cls}" style="left:${E.pos(a)}%;width:${Math.max(0.6, E.pos(diesMes(b, 1)) - E.pos(a))}%" title="${esc(tip)}"><i style="width:${Math.max(0, Math.min(100, av || 0))}%"></i></span>` : '');

/* Pestanya Planificació de l'obra */
function planObraHtml(oid) {
  const o = obra(oid) || {}, arbre = tArbre(oid), falten = CANWRITE ? tcFalten(oid) : [], vs = new Map(arbre.map((x) => [x.t.id, tVal(x.t)]));
  const ds = [o.inici, o.fi, ...[...vs.values()].flatMap((v) => [v.inici, v.fi])].filter((d) => /^\d{4}-\d\d-\d\d$/.test(d || '')).sort();
  const tools = `<div class="tools"><span class="small">Les hores reals surten dels parts de treball que porten la tasca.</span><span style="flex:1"></span>${falten.length && arbre.length ? `<button class="btn sm" data-act="tcObre" data-id="${esc(oid)}">Crea tasques per capítols</button>` : ''}${CANWRITE ? `<button class="btn pri sm" data-act="new" data-mk="tasques" data-def='${esc(JSON.stringify({ obraId: oid }))}'>+ Fase o tasca</button>` : ''}</div>`;
  if (!arbre.length) return tools + `<div class="empty"><b>Encara no hi ha planificació</b>${falten.length ? `Crea una tasca per a cada capítol de l'obra.<div><button class="btn pri" data-act="tcObre" data-id="${esc(oid)}">Crea tasques per capítols</button></div>` : `Crea les fases de l'obra i, dins de cada fase, les tasques amb dates i hores previstes.${CANWRITE ? `<div><button class="btn pri" data-act="tFases" data-id="${esc(oid)}">Crea les fases habituals</button></div>` : ''}`}</div>`;
  const E = ganttEscala(ds[0] || today(), ds[ds.length - 1] || today());
  const tot =arbre.filter((x) => !x.n).map((x) => vs.get(x.t.id)), hp = sum(tot, (v) => v.hp), hr = sum(tot, (v) => v.hr), av = tot.length ? sum(tot, (v) => v.av * (v.hp || 1)) / sum(tot, (v) => v.hp || 1) : 0;
  const tard = arbre.filter((x) => !vs.get(x.t.id).resum && tTard(x.t, vs.get(x.t.id))).length;
  return tools + `<div class="kpis" style="margin-bottom:14px"><div class="kpi"><div class="l">Avanç planificat</div><div class="v">${fmtN(av, 0)}%</div><div class="s">Ponderat per hores previstes</div></div><div class="kpi"><div class="l">Hores</div><div class="v">${fmtN(hr, 0)} / ${fmtN(hp, 0)}</div><div class="s">Reals dels parts / previstes</div></div><div class="kpi"><div class="l">Tasques endarrerides</div><div class="v" style="color:${tard ? 'var(--warn)' : 'inherit'}">${tard}</div><div class="s">Data de fi passada i sense acabar</div></div><div class="kpi"><div class="l">Termini de l'obra</div><div class="v" style="font-size:17px">${fmtD(o.inici)} → ${fmtD(o.fi)}</div><div class="s">${E.ini ? 'Planificació fins a ' + fmtD(ds[ds.length - 1]) : ''}</div></div></div>
  <div class="tw"><table class="gantt"><thead><tr><th style="width:34%">Fase / tasca</th><th class="num" style="width:12%">Hores<br>reals / prev.</th><th class="num" style="width:8%">Avanç</th><th class="gh">${E.cap}</th></tr></thead><tbody>
  ${arbre.map(({ t, n }) => { const v = vs.get(t.id), dep = t.depen && S.tasques.find((x) => x.id === t.depen), dv = dep && tVal(dep), conflicte = dv && v.inici && dv.fi && v.inici <= dv.fi;
    const cls = v.resum ? 'resum' : t.estat === 'Feta' ? 'ok' : t.estat === 'Bloquejada' ? 'bad' : '';
    return `<tr data-act="edit" data-mk="tasques" data-id="${esc(t.id)}"><td class="t-main" style="padding-left:${8 + n * 18}px;font-weight:${v.resum ? 600 : 400}">${esc(t.titol || '')}<span class="l2">${[fmtD(v.inici) + ' → ' + fmtD(v.fi), persNom(t.responsableId), !v.resum && t.estat !== 'Pendent' ? t.estat : '', dep ? 'després de ' + (dep.titol || '') : ''].filter(Boolean).map(esc).join(' · ')}${conflicte ? ' <b style="color:var(--warn)">· comença abans que acabi la tasca anterior</b>' : ''}</span></td>
    <td class="num">${fmtN(v.hr, 1)} / ${fmtN(v.hp, 1)}${v.hp && v.hr > v.hp ? '<span class="l2" style="color:var(--bad)">Per sobre</span>' : ''}</td><td class="num">${fmtN(v.av, 0)}%</td>
    <td class="gc">${E.avui}${barra(E, v.inici, v.fi, v.av, cls + (tTard(t, v) && !v.resum ? ' tard' : ''), `${t.titol}: ${fmtD(v.inici)} → ${fmtD(v.fi)} · ${fmtN(v.av, 0)}%`)}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}
const _listPl = listHtml;
listHtml = function (mk, fo) { if (mk === 'planificacio' && fo) return planObraHtml(fo); return _listPl(mk, fo); };
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act="tFases"]'); if (!a) return;
  a.disabled = true; const oid = a.dataset.id, o = obra(oid) || {};
  try { for (let i = 0; i < FASES.length; i++) await save('tasques', newId('ta'), { titol: FASES[i], obraId: oid, estat: 'Pendent', ordre: i, inici: o.inici || '', fi: o.fi || '' }); } catch (x) { a.disabled = false; return; }
  logA(`Fases habituals creades a ${obraTxt(oid)}`); toast('Fases creades. Ajusta\'n les dates i afegeix-hi tasques.');
});

/* ---------- Pàgina general: obres i càrrega de l'equip ---------- */
const _routePl = route;
route = function () { const h = decodeURIComponent(location.hash.slice(1)); return h === 'planificacio' ? { v: h } : _routePl(); };
const _viewPl = viewHtml;
viewHtml = function (r) {
  if (r.v !== 'planificacio') return _viewPl(r);
  if (!LOCAL && !COLS.every((c) => loaded[c])) return '<div class="loading">Carregant dades de l\'empresa…</div>';
  return planHtml();
};
const dilluns = (d) => { const x = new Date(d + 'T12:00:00'), w = (x.getDay() + 6) % 7; x.setDate(x.getDate() - w); return x.toISOString().slice(0, 10); };
/* Hores previstes de cada persona per setmana: les de la tasca repartides pels dies feiners que dura */
function carrega(setmanes) {
  const out = {}, feiners = (a, b) => { let n = 0; for (let d = a; d <= b; d = diesMes(d, 1)) { const w = new Date(d + 'T12:00:00').getDay(); if (w && w < 6) n++; } return n; };
  S.tasques.forEach((t) => {
    if (!t.responsableId || tFills(t.id).length || t.estat === 'Feta' || !t.inici || !t.fi || !(+t.horesPrev > 0)) return;
    const resta = (+t.horesPrev) * (1 - (+t.avanc || 0) / 100), nd = feiners(t.inici, t.fi); if (!nd) return;
    setmanes.forEach((s) => { const a = s > t.inici ? s : t.inici, b = diesMes(s, 6) < t.fi ? diesMes(s, 6) : t.fi; if (a > b) return; const h = resta * feiners(a, b) / nd; if (!h) return; ((out[t.responsableId] = out[t.responsableId] || {})[s] = (out[t.responsableId][s] || 0) + h); });
  });
  return out;
}
function planHtml() {
  const ob = S.obres.filter((o) => !['Tancada', 'Licitació'].includes(o.estat)).sort((a, b) => String(a.inici || '9').localeCompare(String(b.inici || '9')));
  const ds = ob.flatMap((o) => { const ts = tDe(o.id).map(tVal); return [o.inici, o.fi, ...ts.map((v) => v.inici), ...ts.map((v) => v.fi)]; }).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d || '')).sort();
  const E = ds.length ? ganttEscala(ds[0], ds[ds.length - 1]) : null;
  const s0 = dilluns(today()), setm = Array.from({ length: 12 }, (_, i) => diesMes(s0, i * 7)), C = carrega(setm), hs = +((cfgEmp().horesSetmana) || 40);
  const pers = Object.keys(C).map((id) => S.personal.find((p) => p.id === id)).filter(Boolean).sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'ca'));
  const abs = typeof horariAbsencies === 'function' ? horariAbsencies : null;
  return `<div class="head"><div><div class="eyebrow">Obres</div><h1>Planificació</h1></div></div>
  <section class="panel" style="margin-bottom:16px"><h2>Obres en curs</h2>${ob.length && E ? `<div class="tw"><table class="gantt"><thead><tr><th style="width:34%">Obra</th><th class="num" style="width:10%">Avanç</th><th class="num" style="width:10%">Tasques</th><th class="gh">${E.cap}</th></tr></thead><tbody>
   ${ob.map((o) => { const a = avancObra(o.id), n = tDe(o.id).length; return `<tr data-act="plObra" data-id="${esc(o.id)}"><td class="t-main"><span class="code">${esc(o.codi || '')}</span> ${esc(o.nom || '')}<span class="l2">${fmtD(o.inici)} → ${fmtD(o.fi)} · ${esc(o.estat || '')}</span></td><td class="num">${a == null ? '—' : fmtN(a, 0) + '%'}</td><td class="num">${n || '—'}</td><td class="gc">${E.avui}${barra(E, o.inici, o.fi, a, o.fi && o.fi < today() && (a || 0) < 100 ? 'tard' : '', `${o.codi} ${o.nom}: ${fmtD(o.inici)} → ${fmtD(o.fi)}`)}</td></tr>`; }).join('')}
   </tbody></table></div>` : '<div class="empty">Cap obra en curs amb dates. Posa l\'inici i la fi a la fitxa de l\'obra.</div>'}</section>
  <section class="panel"><h2>Càrrega de l'equip<span class="sp"></span><span class="small">Hores previstes pendents de les tasques assignades · ${hs} h per setmana</span></h2>${pers.length ? `<div class="tw"><table class="carrega"><thead><tr><th>Persona</th>${setm.map((s) => `<th class="num">${s.slice(8, 10)}/${s.slice(5, 7)}</th>`).join('')}</tr></thead><tbody>
   ${pers.map((p) => `<tr style="cursor:default"><td class="t-main">${esc(p.nom)}</td>${setm.map((s) => { const h = (C[p.id] || {})[s] || 0, ab = abs ? abs(p.id, s) : 0; return `<td class="num ${h > hs ? 'alt' : ''} ${ab ? 'abs' : ''}" title="${ab ? ab + ' dies d\'absència' : ''}">${h ? fmtN(h, 0) : '·'}${ab ? '<span class="l2">abs.</span>' : ''}</td>`; }).join('')}</tr>`).join('')}
   </tbody></table></div><div class="pb small">En vermell, setmanes amb més hores que la jornada. Columnes: setmana que comença el dilluns indicat.</div>` : '<div class="empty">Encara no hi ha tasques amb responsable, dates i hores previstes.</div>'}</section>`;
}
document.addEventListener('click', (e) => { const a = e.target.closest('[data-act="plObra"]'); if (a) { V.obraTab = 'planificacio'; location.hash = 'obra-' + a.dataset.id; } });
