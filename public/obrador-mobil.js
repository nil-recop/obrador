/* Mòbil: barra superior amb el nom de la pàgina i un botó «Menú» que obre el menú per departaments a pantalla completa.
   Camps a 16 px perquè el telèfon no faci zoom en escriure, botons més grans per al dit i taules que es tornen fitxes. */
(() => {
  const s = document.createElement('style');
  s.textContent = `.menu-btn{display:none}
@media (max-width:820px){
  .app{display:block}
  .side{position:sticky;top:0;z-index:35;height:auto;max-height:100dvh;display:flex;flex-direction:column;box-shadow:0 1px 0 var(--side-hi)}
  .brand{display:flex;flex-direction:row;align-items:center;gap:10px;padding:8px max(12px,env(safe-area-inset-right,0px)) 8px max(14px,env(safe-area-inset-left,0px))}
  .brand>span{display:none}
  .menu-btn{display:inline-flex;align-items:center;gap:8px;margin-left:auto;min-height:40px;max-width:62%;border:1px solid var(--side-hi);background:none;color:var(--side-ink);border-radius:6px;padding:6px 12px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
  .menu-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
  .menu-btn svg{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:2}
  .nav,.who,.surt{display:none!important}
  body.menu-obert .side{height:100dvh}
  body.menu-obert .nav{display:flex!important;flex-direction:column;overflow-y:auto;overflow-x:hidden;flex:1;padding:4px max(10px,env(safe-area-inset-left,0px)) 12px}
  body.menu-obert .nav h6{display:block}
  body.menu-obert .nav a{min-height:46px;font-size:15.5px}
  body.menu-obert .nav a.on{box-shadow:inset 3px 0 0 var(--accent)}
  body.menu-obert .who{display:flex!important}
  body.menu-obert .surt{display:block!important;padding:4px 16px calc(12px + env(safe-area-inset-bottom,0px))}
  body.menu-obert .main{display:none}
  .main{padding-top:14px}
  .fld input,.fld select,.fld textarea,.tools input,.tools select,.ed,.drawer input,.drawer select,.drawer textarea,#visor input{font-size:16px!important}
  .btn{min-height:38px}.btn.sm{min-height:34px;padding:5px 10px}
  .head{gap:10px}.head .sp{display:none}.head>.btn,.head>a.btn{flex:1 1 auto;justify-content:center}
  .tools>*{flex:1 1 140px}.tools>span[style*="flex:1"]{display:none}
  .kpi .v{font-size:21px}
  .panel>h2{flex-wrap:wrap;row-gap:6px}.panel>h2 .small{flex-basis:100%;order:9}.panel>h2 .btn,.panel>h2 label.btn{white-space:normal}
  .cpcard .duo{grid-template-columns:minmax(0,1fr)}
  .barra{position:sticky;bottom:0;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));gap:6px}.barra .btn{flex:1 1 auto;justify-content:center}.barra .sp{display:none}.barra>span.small{flex:1 1 100%}
  .drawer{width:100%}.drawer>footer .btn{flex:1 1 auto;justify-content:center}.drawer>footer .sp{display:none}
  .tabs{scrollbar-width:none;margin-left:-4px;margin-right:-4px}.tabs button{padding:10px 12px}
  .cpcards{grid-template-columns:minmax(0,1fr)}
  .kan{grid-auto-flow:row;grid-template-columns:minmax(0,1fr);overflow:visible}.col{min-height:0}
  table.fitxes tr{grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr))}
  .gantt th:nth-child(2),.gantt td:nth-child(2){display:none}
  .org ul{margin-left:12px;padding-left:10px}
}
@media (max-width:480px){.gantt th:nth-child(3),.gantt td:nth-child(3){display:none}}`;
  document.head.append(s);
  const ic = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'menu-btn'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'nav');
  b.innerHTML = ic + '<span>Menú</span>';
  const brand = document.querySelector('.side .brand'); if (brand) brand.append(b);
  const tanca = () => { document.body.classList.remove('menu-obert'); b.setAttribute('aria-expanded', 'false'); b.innerHTML = ic + '<span></span>'; b.querySelector('span').textContent = actual(); };
  const actual = () => { const a = document.querySelector('#nav a.on'); return a ? a.textContent.trim() : 'Menú'; };
  b.addEventListener('click', () => {
    const obert = document.body.classList.toggle('menu-obert');
    b.setAttribute('aria-expanded', String(obert));
    if (obert) { b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg><span>Tanca el menú</span>'; window.scrollTo(0, 0); const on = document.querySelector('#nav a.on'); if (on) on.scrollIntoView({ block: 'center' }); }
    else tanca();
  });
  document.addEventListener('click', (e) => { if (document.body.classList.contains('menu-obert') && e.target.closest('#nav a')) tanca(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu-obert')) { tanca(); b.focus(); } });
  window.addEventListener('hashchange', () => { if (document.body.classList.contains('menu-obert')) tanca(); });
  // El botó porta el nom de la pàgina on ets
  const _paintM = paint;
  paint = function () { _paintM(); if (!document.body.classList.contains('menu-obert')) { const t = actual(), sp = b.querySelector('span'); if (sp && sp.textContent !== t) sp.textContent = t; } };
  const nav = document.getElementById('nav'); if (nav) nav.id = 'nav';
})();
