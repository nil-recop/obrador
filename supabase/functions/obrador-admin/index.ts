// Obrador · funció de servidor per a allò que la web no pot fer amb la clau pública:
// convidar persones, crear empreses (plataforma), esborrar definitivament una empresa i esborrar el compte propi (RGPD).
// La clau secreta només viu aquí (variables de Supabase). Cada petició s'autoritza amb la sessió de qui la fa.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const secrets = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); } catch { return {}; } })();
const KEY = secrets.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const adm = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }

const ROLS = ['gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'tecnic_estudis', 'administratiu', 'rrhh', 'encarregat', 'lectura'];
const correuOk = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 200;
const net = (s: unknown, n = 120) => String(s ?? '').trim().slice(0, n);

async function rolA(user: string, empresa: string) {
  const { data } = await adm.from('obrador_membres').select('rol, obrador_empreses!inner(estat)').eq('user_id', user).eq('empresa_id', empresa).maybeSingle();
  // deno-lint-ignore no-explicit-any
  return data && (data as any).obrador_empreses?.estat === 'activa' ? data.rol : null;
}
// Usuaris i rols: si l'empresa té algú de recursos humans, ho porta aquesta persona; si no, el gerent i els caps d'àrea.
async function gestionaUsuaris(user: string, empresa: string) {
  const r = await rolA(user, empresa);
  const { count } = await adm.from('obrador_membres').select('user_id', { count: 'exact', head: true }).eq('empresa_id', empresa).eq('rol', 'rrhh');
  return { pot: (count || 0) > 0 ? r === 'rrhh' : r === 'gerent' || r === 'cap_area', rol: r };
}
async function esSuper(user: string) {
  const { data, error } = await adm.rpc('obrador_es_super_de', { p_user: user });
  if (error) throw new Err(500, error.message);
  return data === true;
}
async function usuariPerCorreu(correu: string) {
  const { data, error } = await adm.rpc('obrador_usuari_per_correu', { p_correu: correu });
  if (error) throw new Err(500, error.message);
  return (data as string | null) || null;
}

// Dona d'alta la persona a l'empresa. Si encara no té compte, en crea la invitació i en torna el codi
// perquè la web en faci l'enllaç (així no depèn del correu de Supabase ni de les adreces de redirecció).
async function convida(empresa: string, correu: string, nom: string, rol: string) {
  correu = correu.toLowerCase();
  if (!correuOk(correu)) throw new Err(400, 'El correu no és vàlid.');
  if (!ROLS.includes(rol)) throw new Err(400, 'Rol no vàlid.');
  let uid = await usuariPerCorreu(correu), token: string | null = null, tipus: string | null = null;
  if (!uid) {
    const { data, error } = await adm.auth.admin.generateLink({ type: 'invite', email: correu });
    if (error || !data?.user) throw new Err(500, error?.message || 'No s\'ha pogut crear la invitació.');
    uid = data.user.id; token = data.properties.hashed_token; tipus = 'invite';
  } else {
    const { data } = await adm.auth.admin.getUserById(uid);
    if (data?.user && !data.user.last_sign_in_at) {
      // Té compte però no ha entrat mai: enllaç nou per triar la contrasenya.
      const r = await adm.auth.admin.generateLink({ type: 'recovery', email: correu });
      if (!r.error) { token = r.data.properties.hashed_token; tipus = 'recovery'; }
    }
  }
  const { error } = await adm.from('obrador_membres').upsert({ user_id: uid, empresa_id: empresa, nom: nom || correu.split('@')[0], rol, correu }, { onConflict: 'user_id,empresa_id', ignoreDuplicates: true });
  if (error) throw new Err(500, error.message);
  return { user_id: uid, token, tipus };
}

async function esborraFitxers(empresa: string) {
  let n = 0;
  for (;;) {
    const { data, error } = await adm.storage.from('obrador').list(empresa, { limit: 1000 });
    if (error) throw new Err(500, error.message);
    if (!data?.length) break;
    const { error: e2 } = await adm.storage.from('obrador').remove(data.map((f) => `${empresa}/${f.name}`));
    if (e2) throw new Err(500, e2.message);
    n += data.length;
    if (data.length < 1000) break;
  }
  return n;
}
async function esborraOrfes(ids: string[]) {
  let n = 0;
  for (const id of ids) {
    const { count } = await adm.from('obrador_membres').select('user_id', { count: 'exact', head: true }).eq('user_id', id);
    if (count || await esSuper(id)) continue;
    const { error } = await adm.auth.admin.deleteUser(id);
    if (!error) n++;
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Mètode no permès' }, 405);
  try {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u, error: ue } = await adm.auth.getUser(jwt);
    if (ue || !u?.user) throw new Err(401, 'Cal iniciar sessió.');
    const me = u.user.id;
    const b = await req.json().catch(() => ({}));
    const empresa = net(b.empresa, 40);

    switch (b.accio) {
      case 'convida': {
        const g = await gestionaUsuaris(me, empresa), super_ = !g.pot && await esSuper(me);
        if (!g.pot && !super_) throw new Err(403, 'No tens permís per convidar persones.');
        if (!super_ && net(b.rol, 20) === 'gerent' && !['gerent', 'rrhh'].includes(g.rol || '')) throw new Err(403, 'Només el gerent o recursos humans poden convidar un gerent.');
        return json(await convida(empresa, net(b.correu, 200), net(b.nom, 80), net(b.rol, 20)));
      }
      case 'enllac': {
        // Enllaç nou per a algú que encara no ha entrat (o que ha perdut la contrasenya).
        if (!(await gestionaUsuaris(me, empresa)).pot) throw new Err(403, 'No tens permís per gestionar usuaris.');
        const { data: m } = await adm.from('obrador_membres').select('correu').eq('empresa_id', empresa).eq('user_id', net(b.user, 40)).maybeSingle();
        if (!m?.correu) throw new Err(404, 'Aquesta persona no és de l\'empresa.');
        const r = await adm.auth.admin.generateLink({ type: 'recovery', email: m.correu });
        if (r.error) throw new Err(500, r.error.message);
        return json({ token: r.data.properties.hashed_token, tipus: 'recovery' });
      }
      case 'crea_empresa': {
        if (!(await esSuper(me))) throw new Err(403, 'Només la plataforma pot crear empreses.');
        const nom = net(b.nom, 120), nif = net(b.nif, 20), correu = net(b.correu, 200);
        if (!nom) throw new Err(400, 'Falta el nom de l\'empresa.');
        const { data: e, error } = await adm.from('obrador_empreses').insert({ nom, nif, pla: net(b.pla, 30) || 'prova' }).select('id').single();
        if (error) throw new Err(500, error.message);
        await adm.from('obrador_docs').insert({ empresa_id: e.id, coleccio: 'config', id: 'empresa', dades: { nom, nif } });
        const inv = correu ? await convida(e.id, correu, net(b.nomGerent, 80), 'gerent') : null;
        return json({ empresa: e.id, ...(inv || {}) });
      }
      case 'purga': {
        if (!(await esSuper(me))) throw new Err(403, 'Només la plataforma.');
        const { data: e } = await adm.from('obrador_empreses').select('estat, baixa_sol, recopapp').eq('id', empresa).maybeSingle();
        if (!e) throw new Err(404, 'No existeix.');
        if (e.recopapp) throw new Err(400, 'Aquesta empresa no es pot esborrar.');
        if (e.estat !== 'baixa' && !e.baixa_sol) throw new Err(400, 'Primer cal donar-la de baixa.');
        const { data: ms } = await adm.from('obrador_membres').select('user_id').eq('empresa_id', empresa);
        const fitxers = await esborraFitxers(empresa);
        const { data: r, error } = await adm.rpc('obrador_purga', { p_empresa: empresa });
        if (error) throw new Err(500, error.message);
        const comptes = await esborraOrfes((ms || []).map((x) => x.user_id));
        return json({ fitxers, ...(r as object), comptes });
      }
      case 'esborra_compte': {
        // Dret de supressió: treu la persona de totes les empreses i n'esborra el compte.
        const { data: ms } = await adm.from('obrador_membres').select('empresa_id, rol').eq('user_id', me);
        for (const m of ms || []) {
          if (m.rol !== 'gerent') continue;
          const { count } = await adm.from('obrador_membres').select('user_id', { count: 'exact', head: true }).eq('empresa_id', m.empresa_id).eq('rol', 'gerent');
          if ((count || 0) < 2) throw new Err(400, 'Ets l\'únic gerent d\'una empresa: abans nomena un altre gerent o demana la baixa de l\'empresa.');
        }
        if (await esSuper(me)) throw new Err(400, 'El compte de la plataforma no es pot esborrar des d\'aquí.');
        await adm.from('obrador_membres').delete().eq('user_id', me);
        const { error } = await adm.auth.admin.deleteUser(me);
        if (error) throw new Err(500, error.message);
        return json({ ok: true });
      }
      default: throw new Err(400, 'Acció desconeguda.');
    }
  } catch (e) {
    const st = e instanceof Err ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : String(e) }, st);
  }
});
