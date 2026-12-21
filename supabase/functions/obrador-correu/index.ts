// Obrador · correu d'Outlook (Microsoft 365) per al CRM.
// Cada usuari connecta el seu compte (OAuth delegat de Microsoft). La funció guarda el «refresh token» xifrat i, quan la web ho demana,
// busca els correus intercanviats amb les adreces dels contactes d'un client i envia correus en nom de l'usuari.
// Variables (secrets de Supabase): MS_CLIENT_ID, MS_CLIENT_SECRET, MS_TENANT (id del directori o «organizations»),
// CORREU_SECRET (text llarg aleatori: xifra els tokens i signa l'estat) i APP_URL (adreça de l'Obrador, per tornar-hi).
// Desplegar amb verify_jwt=false: la tornada de Microsoft (GET) no porta la sessió; la resta de peticions la comproven aquí.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const secrets = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); } catch { return {}; } })();
const KEY = secrets.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const adm = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const env = (k: string) => Deno.env.get(k) || '';
const TENANT = () => env('MS_TENANT') || 'organizations';
const SCOPES = 'offline_access User.Read Mail.Read Mail.Send';
const RETORN = () => `${URL_}/functions/v1/obrador-correu`;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-obrador-empresa',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }
const correuOk = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 200;

/* ---------- Xifrat i signatura ---------- */
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (u: Uint8Array) => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function clauAes() { return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('aes:' + env('CORREU_SECRET'))), 'AES-GCM', false, ['encrypt', 'decrypt']); }
async function xifra(t: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await clauAes(), enc.encode(t))); return b64(iv) + '.' + b64(c); }
async function desxifra(s: string) { const [iv, c] = s.split('.'); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await clauAes(), unb64(c))); }
async function signa(t: string) { const k = await crypto.subtle.importKey('raw', enc.encode('hmac:' + env('CORREU_SECRET')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(t)))); }

/* ---------- Sessió i empresa ---------- */
async function qui(req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u, error } = await adm.auth.getUser(jwt);
  if (error || !u?.user) throw new Err(401, 'Cal iniciar sessió.');
  const empresa = req.headers.get('x-obrador-empresa') || '';
  const { data } = await adm.from('obrador_membres').select('rol, obrador_empreses!inner(estat)').eq('user_id', u.user.id).eq('empresa_id', empresa).maybeSingle();
  // deno-lint-ignore no-explicit-any
  if (!data || (data as any).obrador_empreses?.estat !== 'activa' || ['encarregat', 'lectura', 'rrhh'].includes(data.rol)) throw new Err(403, 'Sense permís.');
  return { user: u.user.id, empresa };
}

/* ---------- Microsoft ---------- */
async function tokenMs(params: Record<string, string>) {
  const r = await fetch(`https://login.microsoftonline.com/${TENANT()}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('MS_CLIENT_ID'), client_secret: env('MS_CLIENT_SECRET'), scope: SCOPES, ...params }) });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Err(502, 'Microsoft no ha acceptat la connexió. Torna a connectar el compte.');
  return d as { access_token: string; refresh_token?: string };
}
async function accesDe(user: string, empresa: string) {
  const { data, error } = await adm.rpc('obrador_correu_llegeix', { p_user: user, p_empresa: empresa });
  if (error) throw new Err(500, error.message);
  const row = (data as { correu: string; token: string }[] | null)?.[0]; if (!row) throw new Err(409, 'No has connectat el teu Outlook.');
  const t = await tokenMs({ grant_type: 'refresh_token', refresh_token: await desxifra(row.token) });
  if (t.refresh_token) await adm.rpc('obrador_correu_desa', { p_user: user, p_empresa: empresa, p_correu: row.correu, p_token: await xifra(t.refresh_token) });
  return { token: t.access_token, correu: row.correu };
}
const graph = async (token: string, path: string, init: RequestInit = {}) => {
  const r = await fetch('https://graph.microsoft.com/v1.0' + path, { ...init, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Err(502, 'Outlook no ha respost bé (' + r.status + ').');
  return r.status === 202 || r.status === 204 ? null : r.json();
};

/* ---------- Accions ---------- */
async function inici(user: string, empresa: string) {
  if (!env('MS_CLIENT_ID') || !env('CORREU_SECRET')) throw new Err(503, "La connexió amb Outlook encara no està configurada.");
  const st = b64url(enc.encode(JSON.stringify({ u: user, e: empresa, t: Date.now(), n: crypto.randomUUID() })));
  const state = st + '.' + await signa(st);
  const q = new URLSearchParams({ client_id: env('MS_CLIENT_ID'), response_type: 'code', redirect_uri: RETORN(), response_mode: 'query', scope: SCOPES, state, prompt: 'select_account' });
  return { url: `https://login.microsoftonline.com/${TENANT()}/oauth2/v2.0/authorize?${q}` };
}
async function retorn(url: URL) {
  const app = env('APP_URL') || '/', torna = (r: string) => Response.redirect(`${app.replace(/#.*$/, '')}#clients?outlook=${r}`, 302);
  const code = url.searchParams.get('code'), state = url.searchParams.get('state') || '';
  const [st, sg] = state.split('.');
  if (!code || !st || !sg || sg !== await signa(st)) return torna('error');
  const s = JSON.parse(dec.decode(unb64(st.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((st.length + 3) % 4))));
  if (Date.now() - s.t > 15 * 60e3) return torna('caducat');
  const t = await tokenMs({ grant_type: 'authorization_code', code, redirect_uri: RETORN() });
  if (!t.refresh_token) return torna('error');
  const me = await graph(t.access_token, '/me?$select=mail,userPrincipalName');
  await adm.rpc('obrador_correu_desa', { p_user: s.u, p_empresa: s.e, p_correu: me.mail || me.userPrincipalName, p_token: await xifra(t.refresh_token) });
  return torna('ok');
}
async function estat(user: string, empresa: string) {
  const { data } = await adm.rpc('obrador_correu_llegeix', { p_user: user, p_empresa: empresa });
  const row = (data as { correu: string }[] | null)?.[0];
  return { configurat: !!env('MS_CLIENT_ID'), connectat: !!row, correu: row?.correu || null };
}
async function llista(user: string, empresa: string, adreces: string[]) {
  const as = [...new Set((adreces || []).map((a) => String(a).trim().toLowerCase()).filter(correuOk))].slice(0, 10);
  if (!as.length) return { correus: [] };
  const { token, correu } = await accesDe(user, empresa);
  const q = encodeURIComponent('"' + as.map((a) => `participants:${a}`).join(' OR ') + '"');
  const d = await graph(token, `/me/messages?$search=${q}&$top=40&$select=id,internetMessageId,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,webLink`);
  // deno-lint-ignore no-explicit-any
  const correus = (d.value || []).map((m: any) => ({ id: m.internetMessageId || m.id, assumpte: m.subject || '', resum: String(m.bodyPreview || '').slice(0, 400),
    de: m.from?.emailAddress?.address || '', deNom: m.from?.emailAddress?.name || '', per: (m.toRecipients || []).map((r: any) => r.emailAddress?.address).filter(Boolean),
    data: m.sentDateTime || m.receivedDateTime, enviat: String(m.from?.emailAddress?.address || '').toLowerCase() === String(correu).toLowerCase(), enllac: m.webLink || '' }));
  return { correu, correus };
}
async function envia(user: string, empresa: string, b: { a?: string[]; cc?: string[]; assumpte?: string; cos?: string }) {
  const a = (b.a || []).map((x) => String(x).trim()).filter(correuOk), cc = (b.cc || []).map((x) => String(x).trim()).filter(correuOk);
  if (!a.length) throw new Err(400, 'Falta el destinatari.');
  const assumpte = String(b.assumpte || '').slice(0, 250), cos = String(b.cos || '').slice(0, 20000);
  if (!assumpte.trim()) throw new Err(400, "Falta l'assumpte.");
  const { token } = await accesDe(user, empresa);
  const r = (x: string) => ({ emailAddress: { address: x } });
  await graph(token, '/me/sendMail', { method: 'POST', body: JSON.stringify({ message: { subject: assumpte, body: { contentType: 'Text', content: cos }, toRecipients: a.map(r), ccRecipients: cc.map(r) }, saveToSentItems: true }) });
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    if (req.method === 'GET') return await retorn(new URL(req.url));
    const { user, empresa } = await qui(req);
    const b = await req.json().catch(() => ({}));
    if (b.accio === 'inici') return json(await inici(user, empresa));
    if (b.accio === 'estat') return json(await estat(user, empresa));
    if (b.accio === 'llista') return json(await llista(user, empresa, b.adreces));
    if (b.accio === 'envia') return json(await envia(user, empresa, b));
    if (b.accio === 'desconnecta') { await adm.rpc('obrador_correu_esborra', { p_user: user, p_empresa: empresa }); return json({ ok: true }); }
    throw new Err(400, 'Acció desconeguda.');
  } catch (e) {
    return json({ error: e instanceof Err ? e.message : 'Error del servidor.' }, e instanceof Err ? e.status : 500);
  }
});
