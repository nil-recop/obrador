# Obrador

Plataforma de gestió d'obra i documents. Web autònoma: no depèn de Claude.

- `public/`: la web. No cal compilar res. Per veure PDF, llegir Excel i reconèixer text es carreguen pdf.js, SheetJS, Tesseract i jsPDF amb versió fixa; els documents es llegeixen al navegador.
- `sql/`: taules, permisos i recollida automàtica dels parts de RECOPAPP.
- `proves/`: proves amb dades inventades.

**Aquest repositori és públic: no hi pugeu mai dades reals, contrasenyes ni claus secretes.** Les dades són a Supabase, només per a membres.

## Com funciona

Cada persona entra amb correu i contrasenya. L'Obrador serveix diverses empreses: cada fila de `obrador_docs` porta `empresa_id` i la base de dades (RLS) només deixa veure i canviar les de les empreses on la persona és membre (`obrador_membres`, una fila per persona i empresa).

Rols: `gerent` (tot, usuaris, exportació, còpies, baixa), `cap_obra` (tot excepte usuaris), `encarregat` (obres, diari, parts, planificació, personal, maquinària i documents; no veu l'economia) i `lectura`. Qui és a `obrador_privat.superadmins` veu el panell *Plataforma* (crear empreses, suspendre-les, esborrar les donades de baixa), però no les dades de les altres empreses.

La funció de servidor `supabase/functions/obrador-admin` fa el que demana la clau secreta: convidar persones (torna un enllaç d'accés que la web mostra al gerent; no depèn del correu de Supabase), crear empreses, esborrar-ne una definitivament i esborrar el compte propi (RGPD).

Còpies: cada nit (02.30 UTC) es desa una còpia de cada empresa a `obrador_privat.copies` (30 dies) i cada canvi o esborrat queda a `obrador_privat.historial` (90 dies), recuperable des de *Paperera*. El gerent pot exportar-ho tot en JSON, Excel i ZIP. Textos legals a `public/legal/`; les dades del prestador són a `public/legal/prestador.js`.
La recollida s'executa dins de Supabase cada dia a les 00:00 (hora de Madrid). Només llegeix RECOPAPP; no en copia baixes ni PIN. Una edició feta a l'Obrador es conserva fins que el mateix part canvia a RECOPAPP. Un part esborrat a l'Obrador no es torna a crear.
Els treballadors i encarregats no tenen compte: cadascú té una fitxa a *Personal i parts*, enllaçada amb els seus parts.

## Posada en marxa

1. Feu una còpia de seguretat i executeu `sql/01_obrador.sql` al projecte de Supabase de RECOPAPP.
2. Supabase → Authentication: desactiveu l'alta pública i poseu l'adreça de la web a *URL Configuration*.
3. Convideu cada persona des de *Users* i doneu-la d'alta:
   `insert into public.obrador_membres select id, 'Nom', 'admin' from auth.users where email = '...';`
4. Ompliu `public/config.js` amb l'adreça i la clau **pública**.
5. Importeu les dades de l'Obrador antic, **inclòs `registre/recopapp`**. Conserveu els identificadors.
6. Executeu `sql/03_personal.sql` i després `sql/02_automatic.sql`, i desactiveu la tasca programada de Claude.
7. Publiqueu la carpeta `public/`. Netlify llegeix `netlify.toml`.

## Façanes

*Estudis → Façanes*: rendiments reals per tipus de feina i per oficial (m²/h, a partir de les hores dels parts imputades a cada partida i de la producció mensual), biblioteca de preus unitaris de totes les obres (venda, cost previst, cost real i subcontracta adjudicada) i plantilles de partides (repicat, fons, estucat…) per crear les partides d'una obra des de la pestanya *Partides*.
### Pas a multiempresa (una sola vegada)

1. Executeu `sql/05_multiempresa.sql`. No esborra res: les dades actuals passen a la primera empresa (la de RECOPAPP), `admin` passa a `gerent` i `edicio` a `cap_obra`, i els administradors actuals passen a administrar la plataforma.
2. Desplegueu `supabase/functions/obrador-admin` amb `verify_jwt = false` (la funció comprova la sessió ella mateixa).
3. Publiqueu la web nova al mateix temps (la versió antiga no envia l'empresa).
4. Domini propi: a Netlify, *Domain management* → afegiu el domini (p. ex. `app.elvostredomini.cat`) i creeu el registre CNAME que indica. A Supabase → *Authentication* → *URL Configuration*, poseu-lo com a *Site URL* i a *Redirect URLs*.
5. Per enviar correus de recuperació de contrasenya a persones de fora, configureu un SMTP propi a Supabase (*Authentication* → *SMTP*); el correu de Supabase per defecte només arriba als membres del projecte.

## Proves

`python -m http.server 8765 --bind 127.0.0.1` i obriu `http://localhost:8765/proves/` i `proves/lectura.html` (lectura de documents i d'Excel). Per veure la web amb dades inventades, obriu `proves/app.html`.

## Certificacions de TCQ, Presto i Arquímedes (CYPE)

A *Certificacions* de cada obra, «Adjunta TCQ, Presto o CYPE» desa el fitxer amb la certificació (carpeta «03 Certificacions») i n'omple els amidaments a origen amb els preus de l'obra. Llegeix BC3 (tipus 3, certificació), Excel i PDF; els formats propis (.tcq, .pzh, .presto…) només s'adjunten. Codi: `public/obrador-certfitxers.js`. Prova: `proves/certificacio-prova.bc3`. Cal haver executat `sql/12_tipus_fitxers.sql`, que permet pujar Excel, BC3 i formats propis.

## Pressupostos BC3 i hores per partida

- *Partides → Importa Excel o BC3* llegeix arxius FIEBDC-3 (Presto, Arquímedes, TCQ…): capítols, amidaments, preus, text llarg i, de la descomposició, hores i cost de mà d'obra per unitat (`horesUnit`, `moUnit`, `matUnit`, `maqUnit`).
- **En espera**: `sql/06_centres_cost.sql` (després del 05) copia de RèCOP els centres de cost de cada obra i els del treballador cada dia (`recopCentres`). A la pestanya *Mà d'obra* de l'obra s'enllaça cada centre amb una partida, un capítol o un industrial (`centresImp` de l'obra), i les hores fitxades passen a ser cost real de la partida. Una imputació feta a mà al part mana. La pestanya només apareix amb `recopCentres: true` a `config.js`.
- Per a altres mòduls: `impEfectives('parts', part)` dona les línies d'imputació (manuals o automàtiques) amb `hores`; `horesA(partidaId)` dona les hores imputades a una partida.
## IA (Claude)

**En espera** fins que hi hagi clau d'API: la web no carrega `obrador-ia.js` mentre `config.js` tingui `ia: false`, i la funció no està desplegada. Per activar-ho: desplegar la funció, posar el secret i canviar-ho a `ia: true`.

La IA corre al servidor: funció `supabase/functions/obrador-ia` (Supabase Edge Functions). La clau de Claude **no** és mai a la web: es desa com a secret `ANTHROPIC_API_KEY` a Supabase → Edge Functions → Secrets. Només hi poden cridar els membres amb rol `gerent`, `cap_obra` o `encarregat` (o els antics `edicio`/`admin`); amb multiempresa, la web envia l'empresa activa a la capçalera `x-obrador-empresa`.

- **Comparatius**: en adjuntar una oferta en PDF o foto, Claude posa els preus a cada línia, marca el que no inclou o inclou en part i omple l'empresa i les condicions. La taula «Abast homogeneïtzat» valora el que falta amb la mitjana de les altres ofertes (o el cost objectiu). Per desactivar la lectura automàtica: `localStorage['obrador-ia-auto'] = '0'` (queda el botó «Llegeix amb IA»).
- **Obra → Partides → Revisió d'amidaments amb IA**: compara partides i amidaments amb el plec (col·lecció `revisions`).
- **Parts de treball / Diari → Part amb IA**: text dictat, fotos o full de parts → parts i diari.
- **Tauler → Resum setmanal de desviacions** (col·lecció `resums`).
- Altres mòduls poden fer servir `ObradorIA.crida(tasca, dades)` i `ObradorIA.fitxerB64(blob)`; les tasques són al mapa `TASQUES` de la funció.

Instal·lació: desplegueu la funció (`supabase functions deploy obrador-ia --no-verify-jwt`; la funció comprova ella mateixa la sessió i el rol) i poseu el secret `ANTHROPIC_API_KEY`.
