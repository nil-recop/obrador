/* Menú personalitzat: cada usuari tria quins departaments veu al tauler lateral. Es desa per usuari (config/pref-<usuari>),
   i per a qui només pot llegir, en aquest navegador. Un departament amagat continua funcionant si s'hi arriba amb un enllaç. */
(() => { const s = document.createElement('style'); s.textContent = '.nav .menu-pers{display:block;width:calc(100% - 16px);margin:14px 8px 4px;background:none;border:1px dashed color-mix(in srgb,currentColor 30%,transparent);color:inherit;opacity:.7;border-radius:5px;padding:6px 8px;font:inherit;font-size:12px;cursor:pointer;text-align:left}.nav .menu-pers:hover{opacity:1}'; document.head.append(s); })();
const prefId = () => 'pref-' + ((ME && ME.id) || 'local');
function menuAmagats() {
  const d = S.config.find((x) => x.id === prefId());
  if (d && Array.isArray(d.amagats)) return new Set(d.amagats);
  try { return new Set(JSON.parse(localStorage.getItem('obrador-menu-amagats') || '[]')); } catch (e) { return new Set(); }
}
const _navMenu = navHtml;
navHtml = function (r) {
  const am = menuAmagats(), tots = NAV.slice(), treu = tots.filter((g) => g.g && am.has(g.g));
  NAV.splice(0, NAV.length, ...tots.filter((g) => !treu.includes(g)));
  let h; try { h = _navMenu(r); } finally { NAV.splice(0, NAV.length, ...tots); }
  return h + `<button class="menu-pers" data-act="menuPers" type="button">Personalitza el menú${treu.length ? ` · ${treu.length} amagat${treu.length > 1 ? 's' : ''}` : ''}</button>`;
};
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return; const t = a.dataset.act;
  if (t === 'menuPers') {
    const am = menuAmagats(), gs = NAV.filter((g) => g.g);
    drawer('Departaments del menú', `<div class="small">Tria quins departaments vols veure al tauler lateral. Els amagats continuen funcionant; només deixen de sortir al menú. Només afecta el teu usuari.</div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">${gs.map((g) => `<label style="display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:6px;padding:9px 12px;cursor:pointer"><input type="checkbox" data-menug="${esc(g.g)}" ${am.has(g.g) ? '' : 'checked'}><span><b>${esc(g.g)}</b><span class="small" style="display:block">${g.items.map((i) => esc(i[1])).join(' · ')}</span></span></label>`).join('')}</div>`,
      '<span class="sp"></span><button class="btn" data-act="close">Cancel·la</button><button class="btn pri" data-act="menuDesa">Desa</button>');
  } else if (t === 'menuDesa') {
    const l = [...document.querySelectorAll('[data-menug]')].filter((x) => !x.checked).map((x) => x.dataset.menug);
    if (l.length === NAV.filter((g) => g.g).length) { toast('Deixa almenys un departament visible.'); return; }
    if (CANWRITE && ME) { const d = S.config.find((x) => x.id === prefId()) || {}, { id, ...r } = d; try { await save('config', prefId(), { ...r, amagats: l }); } catch (x) { return; } }
    else { try { localStorage.setItem('obrador-menu-amagats', JSON.stringify(l)); } catch (x) { /* sense emmagatzematge: no es recorda */ } }
    closeDrawer(); toast(l.length ? `Menú desat: ${l.length} departament${l.length > 1 ? 's' : ''} amagat${l.length > 1 ? 's' : ''}.` : 'Menú desat: es veuen tots els departaments.'); paint();
  }
});
