/* Dades de qui presta el servei Obrador. Són les úniques que cal canviar perquè surtin a tots els textos legals. */
window.PRESTADOR = {
  nom: '[Raó social del prestador]',
  nif: '[NIF]',
  adreca: '[Adreça fiscal]',
  registre: '[Dades del Registre Mercantil]',
  correu: '[correu de contacte i privadesa]',
  web: '[domini del servei]',
  actualitzat: '12/12/2026',
};
document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-p]').forEach((e) => { e.textContent = window.PRESTADOR[e.dataset.p] || ''; }));
