-- Obrador multiempresa: cada empresa només veu les seves dades; rols gerent, cap d'obra, encarregat i lectura;
-- historial de canvis (paperera), còpia diària de cada empresa, baixa d'empresa i acceptació de condicions.
-- Requereix 01 i 03 (i, si s'ha fet servir, 04_centres_cost: aquí se'n torna a crear la recollida lligada a l'empresa). No esborra cap dada: les dades actuals passen a ser de la primera empresa (la que té RECOPAPP).
-- Rols antics: admin → gerent, edicio → cap_obra, lectura → lectura.
begin;

/* ---------- Empreses ---------- */
create table public.obrador_empreses(
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(trim(nom)) > 0),
  nif text not null default '',
  pla text not null default 'prova',
  estat text not null default 'activa' check (estat in ('activa', 'suspesa', 'baixa')),
  baixa_sol timestamptz,                  -- quan el gerent va demanar la baixa
  recopapp boolean not null default false, -- rep els parts i el personal de RECOPAPP
  fitxers_arrel boolean not null default false, -- té fitxers antics a l'arrel del dipòsit (sense carpeta d'empresa)
  creat timestamptz not null default now());
create unique index obrador_empreses_recopapp on public.obrador_empreses(recopapp) where recopapp;

create table obrador_privat.superadmins(user_id uuid primary key references auth.users on delete cascade);

insert into public.obrador_empreses(nom, nif, recopapp, fitxers_arrel)
select coalesce(nullif(trim(dades->>'nom'), ''), 'Empresa'), coalesce(dades->>'nif', ''), true, true
from (select (select dades from public.obrador_docs where coleccio = 'config' and id = 'empresa') dades) x;
-- Qui avui és administrador de l'Obrador administra també la plataforma.
insert into obrador_privat.superadmins select user_id from public.obrador_membres where rol = 'admin';

create function obrador_privat.empresa_recop() returns uuid language sql stable set search_path = '' as
$$ select id from public.obrador_empreses where recopapp $$;

/* ---------- Membres: una fila per persona i empresa ---------- */
alter table public.obrador_membres add column empresa_id uuid references public.obrador_empreses on delete cascade;
update public.obrador_membres set empresa_id = obrador_privat.empresa_recop();
alter table public.obrador_membres alter column empresa_id set not null;
alter table public.obrador_membres drop constraint obrador_membres_pkey, add primary key (user_id, empresa_id);
alter table public.obrador_membres drop constraint if exists obrador_membres_rol_check;
update public.obrador_membres set rol = case rol when 'admin' then 'gerent' when 'edicio' then 'cap_obra' else rol end;
alter table public.obrador_membres alter column rol set default 'cap_obra',
  add constraint obrador_membres_rol_check check (rol in ('gerent', 'cap_obra', 'encarregat', 'lectura'));
alter table public.obrador_membres add column correu text not null default '',
  add column alta timestamptz not null default now(),
  add column acceptat timestamptz;        -- data en què va acceptar les condicions i la política de privadesa
update public.obrador_membres m set correu = coalesce(u.email, '') from auth.users u where u.id = m.user_id;
create index obrador_membres_empresa on public.obrador_membres(empresa_id);

/* ---------- Documents: cada fila és d'una empresa ---------- */
do $$ begin
  execute format('alter table public.obrador_docs add column empresa_id uuid not null default %L references public.obrador_empreses on delete cascade', obrador_privat.empresa_recop());
end $$;
alter table public.obrador_docs drop constraint obrador_docs_pkey, add primary key (empresa_id, coleccio, id);

/* ---------- Qui pot què ---------- */
-- Rol de qui fa la petició dins d'una empresa; null si no n'és membre o l'empresa està suspesa o donada de baixa.
create function obrador_privat.rol_a(e uuid) returns text language sql stable security definer set search_path = '' as
$$ select m.rol from public.obrador_membres m join public.obrador_empreses x on x.id = m.empresa_id
   where m.user_id = auth.uid() and m.empresa_id = e and x.estat = 'activa' $$;
-- Empreses on la persona té accés.
create function obrador_privat.meves() returns setof uuid language sql stable security definer set search_path = '' as
$$ select m.empresa_id from public.obrador_membres m join public.obrador_empreses x on x.id = m.empresa_id
   where m.user_id = auth.uid() and x.estat = 'activa' $$;
create function obrador_privat.es_super() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from obrador_privat.superadmins where user_id = auth.uid()) $$;
-- Empresa per defecte quan el navegador no la indica (versions antigues de la web): la única de la persona.
create function obrador_privat.empresa_defecte() returns uuid language sql stable security definer set search_path = '' as
$$ select case when count(*) = 1 then min(e::text)::uuid end from obrador_privat.meves() e $$;

-- L'encarregat veu l'obra i el dia a dia, però no l'economia (factures, compres, ofertes, estudis, certificacions…).
create function obrador_privat.pot(e uuid, col text, doc text, escriu boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare r text := obrador_privat.rol_a(e);
begin
  if r is null then return false; end if;
  if r in ('gerent', 'cap_obra') then return true; end if;
  if r = 'lectura' then return not escriu; end if;
  -- encarregat
  if col in ('parts', 'diari', 'tasques', 'fitxers', 'registre', 'fitxatges', 'absencies', 'qualitat') then return true; end if;
  if col = 'config' and doc = 'pref-' || auth.uid()::text then return true; end if;
  return not escriu and col in ('obres', 'personal', 'partides', 'config', 'actius', 'tercers');
end $$;

revoke all on function obrador_privat.rol_a(uuid), obrador_privat.meves(), obrador_privat.es_super(), obrador_privat.empresa_defecte(),
  obrador_privat.pot(uuid, text, text, boolean), obrador_privat.empresa_recop() from public;
grant execute on function obrador_privat.rol_a(uuid), obrador_privat.meves(), obrador_privat.es_super(), obrador_privat.empresa_defecte(),
  obrador_privat.pot(uuid, text, text, boolean) to authenticated;

-- Omple l'empresa si el navegador no la porta.
create function obrador_privat.posa_empresa() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.empresa_id is null then new.empresa_id := obrador_privat.empresa_defecte(); end if;
  return new;
end $$;
alter table public.obrador_docs alter column empresa_id drop default;
create trigger posa_empresa before insert on public.obrador_docs for each row execute function obrador_privat.posa_empresa();
-- Una fila no pot canviar d'empresa.
create function obrador_privat.empresa_fixa() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.empresa_id is distinct from old.empresa_id then raise exception 'No es pot canviar l''empresa d''un document' using errcode = '42501'; end if;
  return new;
end $$;
create trigger empresa_fixa before update on public.obrador_docs for each row execute function obrador_privat.empresa_fixa();

drop policy membres_llegir on public.obrador_membres;
drop policy docs_llegir on public.obrador_docs;
drop policy docs_crear on public.obrador_docs;
drop policy docs_canviar on public.obrador_docs;
drop policy docs_esborrar on public.obrador_docs;
alter table public.obrador_empreses enable row level security;
revoke all on public.obrador_empreses from public, anon, authenticated;
grant select on public.obrador_empreses to authenticated;
create policy empreses_llegir on public.obrador_empreses for select to authenticated
  using (id in (select obrador_privat.meves()) or (select obrador_privat.es_super()));
create policy membres_llegir on public.obrador_membres for select to authenticated
  using (empresa_id in (select obrador_privat.meves()) or (select obrador_privat.es_super()));
create policy docs_llegir on public.obrador_docs for select to authenticated
  using (empresa_id in (select obrador_privat.meves()) and obrador_privat.pot(empresa_id, coleccio, id, false));
create policy docs_crear on public.obrador_docs for insert to authenticated
  with check (empresa_id in (select obrador_privat.meves()) and obrador_privat.pot(empresa_id, coleccio, id, true));
create policy docs_canviar on public.obrador_docs for update to authenticated
  using (empresa_id in (select obrador_privat.meves()) and obrador_privat.pot(empresa_id, coleccio, id, true))
  with check (obrador_privat.pot(empresa_id, coleccio, id, true));
create policy docs_esborrar on public.obrador_docs for delete to authenticated
  using (empresa_id in (select obrador_privat.meves()) and obrador_privat.pot(empresa_id, coleccio, id, true));

-- Empremta d'una empresa (la web la consulta cada 15 s). Sense empresa, la de la persona si només en té una.
drop function public.obrador_empremta();
create function public.obrador_empremta(p_empresa uuid default null) returns text language sql stable security invoker set search_path = '' as
$$ select count(*) || ':' || coalesce(sum(versio), 0) || ':' || coalesce(max(actualitzat)::text, '') from public.obrador_docs
   where empresa_id = coalesce(p_empresa, obrador_privat.empresa_defecte()) $$;
revoke all on function public.obrador_empremta(uuid) from public, anon;
grant execute on function public.obrador_empremta(uuid) to authenticated;

/* ---------- Fitxers: carpeta per empresa (<empresa>/<fitxer>) ---------- */
-- Els fitxers antics, sense carpeta, són de l'empresa que té fitxers_arrel.
create function obrador_privat.empresa_fitxer(nom text) returns uuid language sql stable security definer set search_path = '' as $$
  select case when position('/' in nom) = 0 then (select id from public.obrador_empreses where fitxers_arrel limit 1)
    when split_part(nom, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(nom, '/', 1)::uuid end $$;
revoke all on function obrador_privat.empresa_fitxer(text) from public;
grant execute on function obrador_privat.empresa_fitxer(text) to authenticated;
drop policy obrador_fitxers_llegir on storage.objects;
drop policy obrador_fitxers_pujar on storage.objects;
drop policy obrador_fitxers_esborrar on storage.objects;
create policy obrador_fitxers_llegir on storage.objects for select to authenticated
  using (bucket_id = 'obrador' and obrador_privat.empresa_fitxer(name) in (select obrador_privat.meves()));
create policy obrador_fitxers_pujar on storage.objects for insert to authenticated
  with check (bucket_id = 'obrador' and position('/' in name) > 0 and obrador_privat.rol_a(obrador_privat.empresa_fitxer(name)) in ('gerent', 'cap_obra', 'encarregat'));
create policy obrador_fitxers_esborrar on storage.objects for delete to authenticated
  using (bucket_id = 'obrador' and obrador_privat.rol_a(obrador_privat.empresa_fitxer(name)) = 'gerent');

/* ---------- Historial de canvis i paperera (90 dies) ---------- */
create table obrador_privat.historial(
  n bigint generated always as identity primary key,
  empresa_id uuid not null references public.obrador_empreses on delete cascade,
  coleccio text not null, id text not null, dades jsonb not null, versio bigint not null,
  accio text not null check (accio in ('canvi', 'esborrat')),
  qui uuid, quan timestamptz not null default now());
create index historial_doc on obrador_privat.historial(empresa_id, coleccio, id, n desc);
create index historial_esb on obrador_privat.historial(empresa_id, quan desc) where accio = 'esborrat';
create function obrador_privat.desa_historial() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.coleccio = 'registre' or current_setting('obrador.purga', true) = 'on' then return null; end if;   -- el registre d'activitat es reescriu sovint
  insert into obrador_privat.historial(empresa_id, coleccio, id, dades, versio, accio, qui)
    values (old.empresa_id, old.coleccio, old.id, old.dades, old.versio, case when tg_op = 'DELETE' then 'esborrat' else 'canvi' end, auth.uid());
  return null;
end $$;
revoke all on function obrador_privat.desa_historial() from public;
create trigger desa_historial after update or delete on public.obrador_docs for each row execute function obrador_privat.desa_historial();

-- Documents esborrats de l'empresa que encara es poden recuperar (gerent i cap d'obra).
create function public.obrador_esborrats(p_empresa uuid) returns table(n bigint, coleccio text, id text, dades jsonb, qui uuid, quan timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (h.coleccio, h.id) h.n, h.coleccio, h.id, h.dades, h.qui, h.quan from obrador_privat.historial h
  where h.empresa_id = p_empresa and h.accio = 'esborrat' and obrador_privat.rol_a(p_empresa) in ('gerent', 'cap_obra')
    and not exists (select 1 from public.obrador_docs d where d.empresa_id = h.empresa_id and d.coleccio = h.coleccio and d.id = h.id)
  order by h.coleccio, h.id, h.n desc $$;
-- Versions anteriors d'un document.
create function public.obrador_versions(p_empresa uuid, p_coleccio text, p_id text) returns table(n bigint, versio bigint, accio text, dades jsonb, qui uuid, quan timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.n, h.versio, h.accio, h.dades, h.qui, h.quan from obrador_privat.historial h
  where h.empresa_id = p_empresa and h.coleccio = p_coleccio and h.id = p_id and obrador_privat.pot(p_empresa, p_coleccio, p_id, true)
  order by h.n desc limit 50 $$;
-- Torna un document esborrat o una versió anterior.
create function public.obrador_recupera(p_n bigint) returns void language plpgsql security definer set search_path = '' as $$
declare h obrador_privat.historial;
begin
  select * into h from obrador_privat.historial where n = p_n;
  if not found or obrador_privat.rol_a(h.empresa_id) not in ('gerent', 'cap_obra') then raise exception 'Sense permís' using errcode = '42501'; end if;
  insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (h.empresa_id, h.coleccio, h.id, h.dades)
  on conflict (empresa_id, coleccio, id) do update set dades = excluded.dades;
end $$;
revoke all on function public.obrador_esborrats(uuid), public.obrador_versions(uuid, text, text), public.obrador_recupera(bigint) from public, anon;
grant execute on function public.obrador_esborrats(uuid), public.obrador_versions(uuid, text, text), public.obrador_recupera(bigint) to authenticated;

/* ---------- Còpia diària de cada empresa (30 dies) ---------- */
create table obrador_privat.copies(
  empresa_id uuid not null references public.obrador_empreses on delete cascade,
  dia date not null, docs int not null, dades jsonb not null,
  primary key (empresa_id, dia));
create function obrador_privat.fes_copies() returns int language plpgsql security definer set search_path = '' as $$
declare k int;
begin
  insert into obrador_privat.copies(empresa_id, dia, docs, dades)
  select d.empresa_id, current_date, count(*), jsonb_agg(jsonb_build_object('coleccio', d.coleccio, 'id', d.id, 'versio', d.versio, 'dades', d.dades) order by d.coleccio, d.id)
  from public.obrador_docs d join public.obrador_empreses e on e.id = d.empresa_id where e.estat <> 'baixa' group by d.empresa_id
  on conflict (empresa_id, dia) do update set docs = excluded.docs, dades = excluded.dades;
  get diagnostics k = row_count;
  delete from obrador_privat.copies where dia < current_date - 30;
  delete from obrador_privat.historial where quan < now() - interval '90 days';
  return k;
end $$;
create function public.obrador_copies(p_empresa uuid) returns table(dia date, docs int, mida bigint) language sql stable security definer set search_path = '' as $$
  select c.dia, c.docs, pg_column_size(c.dades)::bigint from obrador_privat.copies c
  where c.empresa_id = p_empresa and obrador_privat.rol_a(p_empresa) = 'gerent' order by c.dia desc $$;
create function public.obrador_copia(p_empresa uuid, p_dia date) returns jsonb language sql stable security definer set search_path = '' as $$
  select c.dades from obrador_privat.copies c where c.empresa_id = p_empresa and c.dia = p_dia and obrador_privat.rol_a(p_empresa) = 'gerent' $$;
revoke all on function obrador_privat.fes_copies(), public.obrador_copies(uuid), public.obrador_copia(uuid, date) from public, anon;
grant execute on function public.obrador_copies(uuid), public.obrador_copia(uuid, date) to authenticated;
select obrador_privat.fes_copies();
select cron.schedule('obrador-copies', '30 2 * * *', $$select obrador_privat.fes_copies()$$);

/* ---------- Usuaris de l'empresa (gerent) ---------- */
create function public.obrador_canvia_rol(p_empresa uuid, p_user uuid, p_rol text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if obrador_privat.rol_a(p_empresa) is distinct from 'gerent' then raise exception 'Només el gerent' using errcode = '42501'; end if;
  if p_rol not in ('gerent', 'cap_obra', 'encarregat', 'lectura') then raise exception 'Rol no vàlid' using errcode = '22023'; end if;
  if p_user = auth.uid() and p_rol <> 'gerent' and (select count(*) from public.obrador_membres where empresa_id = p_empresa and rol = 'gerent') < 2 then
    raise exception 'Ha de quedar almenys un gerent' using errcode = '22023'; end if;
  update public.obrador_membres set rol = p_rol where empresa_id = p_empresa and user_id = p_user;
end $$;
create function public.obrador_treu_membre(p_empresa uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if obrador_privat.rol_a(p_empresa) is distinct from 'gerent' and p_user is distinct from auth.uid() then raise exception 'Només el gerent' using errcode = '42501'; end if;
  if (select rol from public.obrador_membres where empresa_id = p_empresa and user_id = p_user) = 'gerent'
     and (select count(*) from public.obrador_membres where empresa_id = p_empresa and rol = 'gerent') < 2 then
    raise exception 'Ha de quedar almenys un gerent' using errcode = '22023'; end if;
  delete from public.obrador_membres where empresa_id = p_empresa and user_id = p_user;
end $$;
-- Nom visible de la persona (a totes les seves empreses).
create function public.obrador_canvia_nom(p_nom text) returns void language sql security definer set search_path = '' as $$
  update public.obrador_membres set nom = left(trim(p_nom), 80) where user_id = auth.uid() and length(trim(p_nom)) > 0 $$;
-- Acceptació de les condicions i la política de privadesa.
create function public.obrador_accepta() returns void language sql security definer set search_path = '' as $$
  update public.obrador_membres set acceptat = now() where user_id = auth.uid() and acceptat is null $$;
-- Dades de l'empresa (gerent): nom i NIF; o demanar-ne la baixa, o anul·lar-la.
create function public.obrador_empresa_dades(p_empresa uuid, p_nom text, p_nif text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if obrador_privat.rol_a(p_empresa) is distinct from 'gerent' then raise exception 'Només el gerent' using errcode = '42501'; end if;
  update public.obrador_empreses set nom = coalesce(nullif(trim(p_nom), ''), nom), nif = coalesce(trim(p_nif), nif) where id = p_empresa;
end $$;
create function public.obrador_demana_baixa(p_empresa uuid, p_baixa boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if obrador_privat.rol_a(p_empresa) is distinct from 'gerent' then raise exception 'Només el gerent' using errcode = '42501'; end if;
  update public.obrador_empreses set baixa_sol = case when p_baixa then now() end where id = p_empresa;
end $$;
-- Plataforma (superadministrador): llista d'empreses i canvi d'estat o pla.
create function public.obrador_plataforma() returns table(id uuid, nom text, nif text, pla text, estat text, baixa_sol timestamptz, creat timestamptz, membres bigint, docs bigint, darrer timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.nom, e.nif, e.pla, e.estat, e.baixa_sol, e.creat,
    (select count(*) from public.obrador_membres m where m.empresa_id = e.id),
    (select count(*) from public.obrador_docs d where d.empresa_id = e.id),
    (select max(d.actualitzat) from public.obrador_docs d where d.empresa_id = e.id)
  from public.obrador_empreses e where obrador_privat.es_super() order by e.creat $$;
create function public.obrador_plataforma_canvia(p_empresa uuid, p_estat text, p_pla text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not obrador_privat.es_super() then raise exception 'Només la plataforma' using errcode = '42501'; end if;
  update public.obrador_empreses set estat = coalesce(p_estat, estat), pla = coalesce(nullif(trim(p_pla), ''), pla) where id = p_empresa;
end $$;
revoke all on function public.obrador_canvia_rol(uuid, uuid, text), public.obrador_treu_membre(uuid, uuid), public.obrador_canvia_nom(text), public.obrador_accepta(),
  public.obrador_empresa_dades(uuid, text, text), public.obrador_demana_baixa(uuid, boolean), public.obrador_plataforma(), public.obrador_plataforma_canvia(uuid, text, text) from public, anon;
grant execute on function public.obrador_canvia_rol(uuid, uuid, text), public.obrador_treu_membre(uuid, uuid), public.obrador_canvia_nom(text), public.obrador_accepta(),
  public.obrador_empresa_dades(uuid, text, text), public.obrador_demana_baixa(uuid, boolean), public.obrador_plataforma(), public.obrador_plataforma_canvia(uuid, text, text) to authenticated;


-- Esborrat definitiu d'una empresa donada de baixa. Només el servidor (funció obrador-admin), després d'esborrar-ne els fitxers.
create function public.obrador_purga(p_empresa uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if (select recopapp from public.obrador_empreses where id = p_empresa) then raise exception 'No es pot esborrar l''empresa de RECOPAPP' using errcode = '42501'; end if;
  perform set_config('obrador.purga', 'on', true);
  delete from public.obrador_docs where empresa_id = p_empresa;
  get diagnostics n = row_count;
  delete from public.obrador_empreses where id = p_empresa;
  return jsonb_build_object('docs', n);
end $$;
revoke all on function public.obrador_purga(uuid) from public, anon, authenticated;
grant execute on function public.obrador_purga(uuid) to service_role;
-- Què pot fer la persona a nivell de servei (la web ho fa servir per mostrar el panell de plataforma).
create function public.obrador_jo() returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('super', obrador_privat.es_super()) $$;
revoke all on function public.obrador_jo() from public, anon;
grant execute on function public.obrador_jo() to authenticated;
-- Ajudes només per a la funció de servidor.
create function public.obrador_es_super_de(p_user uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from obrador_privat.superadmins where user_id = p_user) $$;
create function public.obrador_usuari_per_correu(p_correu text) returns uuid language sql stable security definer set search_path = '' as
$$ select id from auth.users where lower(email) = lower(p_correu) limit 1 $$;
revoke all on function public.obrador_es_super_de(uuid), public.obrador_usuari_per_correu(text) from public, anon, authenticated;
grant execute on function public.obrador_es_super_de(uuid), public.obrador_usuari_per_correu(text) to service_role;
drop function obrador_privat.rol();

/* ---------- Recollida de RECOPAPP: només per a la seva empresa ---------- */
create or replace function obrador_privat.recull_parts() returns jsonb language plpgsql security invoker set search_path = '' as $$
declare f record; v_obra text; v_imp jsonb; v_font text; v_docid text; n int := 0; c int := 0; ara text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_e uuid := obrador_privat.empresa_recop();
begin
  if v_e is null then return jsonb_build_object('sense_empresa', true); end if;
  if not pg_try_advisory_xact_lock(7326471) then return jsonb_build_object('ocupat', true); end if;
  select coalesce(dades->'importats', '[]') into v_imp from public.obrador_docs where empresa_id = v_e and coleccio = 'registre' and id = 'recopapp';
  v_imp := coalesce(v_imp, '[]');
  for f in
    select x.*, concat_ws('|', x.date, x.codi, x.treballador, x.ofici, x.hores, x.preu, x.dietes, x.despl) font from (
      select t.id, t.date, left(o.name, 5) codi, substr(o.name, 7) nom, coalesce(o.address, '') adreca,
        w.name || case when w.external and coalesce(w.company, '') <> '' then ' (' || w.company || ')' else '' end treballador,
        coalesce(w.position, '') ofici, t.hours::float8 hores, coalesce(t.hourly_rate, 0)::float8 preu,
        (case when t.dieta then coalesce(t.dieta_rate, 0) else 0 end)::float8 dietes,
        (case when t.desplacament then coalesce(t.desplacament_rate, 0) else 0 end)::float8 despl,
        coalesce(t.comment, '') feina
      from public.fitxatges t join public.workers w on w.id = t.worker_id join public.obres o on o.id = t.obra_id
      where not t.baixa and o.name ~ '^[0-9]{5} ') x order by x.date
  loop
    v_docid := 'rc-' || left(f.id::text, 8);
    v_font := null;
    select dades->>'recopFont' into v_font from public.obrador_docs where empresa_id = v_e and coleccio = 'parts' and id = v_docid;
    if found then
      continue when v_font is not distinct from f.font;       -- conserva les edicions fetes a l'Obrador
    else
      continue when v_imp ? v_docid;                          -- algú el va esborrar a l'Obrador
    end if;
    v_obra := null;
    select id into v_obra from public.obrador_docs where empresa_id = v_e and coleccio = 'obres' and dades->>'codi' = f.codi order by id limit 1;
    if v_obra is null then
      v_obra := 'rc-' || f.codi;
      insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_e, 'obres', v_obra, jsonb_build_object('codi', f.codi, 'nom', f.nom, 'ubicacio', f.adreca, 'client', '', 'tipus', '', 'estat', 'En execució', 'cap', '', 'superficie', null, 'inici', '', 'fi', '', 'pressupost', null, 'avanc', null, 'origen', 'RECOPAPP', 'actualitzat', ara));
    end if;
    if v_font is null and not exists (select 1 from public.obrador_docs where empresa_id = v_e and coleccio = 'parts' and id = v_docid) then n := n + 1; else c := c + 1; end if;
    insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_e, 'parts', v_docid,
      jsonb_build_object('data', f.date, 'obraId', v_obra, 'treballador', f.treballador, 'ofici', f.ofici, 'hores', f.hores, 'preuHora', f.preu, 'dietes', f.dietes, 'desplacament', f.despl, 'feina', f.feina, 'origen', 'RECOPAPP', 'recopId', f.id, 'recopFont', f.font, 'actualitzat', ara))
    on conflict (empresa_id, coleccio, id) do update set dades = public.obrador_docs.dades || case when f.feina = '' then excluded.dades - 'feina' else excluded.dades end;
    if not v_imp ? v_docid then v_imp := v_imp || to_jsonb(v_docid); end if;
  end loop;
  if n + c > 0 then
    insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_e, 'registre', 'recopapp', jsonb_build_object('importats', v_imp, 'ultima', ara))
    on conflict (empresa_id, coleccio, id) do update set dades = excluded.dades;
  end if;
  return jsonb_build_object('nous', n, 'corregits', c);
end $$;

create or replace function obrador_privat.recull_personal() returns jsonb language plpgsql security invoker set search_path = '' as $$
declare w record; v_vist jsonb; v_docid text; v_font text; n int := 0; c int := 0; e int := 0; ara text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_e uuid := obrador_privat.empresa_recop();
begin
  if v_e is null then return jsonb_build_object('sense_empresa', true); end if;
  if not pg_try_advisory_xact_lock(7326472) then return jsonb_build_object('ocupat', true); end if;
  select dades->'creades' into v_vist from public.obrador_docs where empresa_id = v_e and coleccio = 'registre' and id = 'persones';
  v_vist := coalesce(v_vist, '[]');
  for w in
    select x.*, concat_ws('|', x.nom, x.rol, x.categoria, x.vinculacio, x.cost, x.estat) font from (
      select t.id, t.active,
        t.name || case when t.external and coalesce(t.company, '') <> '' then ' (' || t.company || ')' else '' end nom,
        case when t.role = 'encarregat' then 'Encarregat/ada' else 'Treballador/a' end rol,
        coalesce(t.position, '') categoria, case when t.external then 'Subcontracta' else 'Plantilla' end vinculacio,
        coalesce(t.hourly_rate, 0)::float8 cost, case when t.active then 'Actiu' else 'Inactiu' end estat
      from public.workers t where t.role in ('treballador', 'encarregat')) x order by x.nom
  loop
    v_docid := 'rp-' || w.id::text;
    v_font := null;
    select dades->>'recopFont' into v_font from public.obrador_docs where empresa_id = v_e and coleccio = 'personal' and id = v_docid;
    if found then
      continue when v_font is not distinct from w.font;
      update public.obrador_docs set dades = dades || jsonb_build_object('nom', w.nom, 'rol', w.rol, 'categoria', w.categoria, 'vinculacio', w.vinculacio, 'costHora', w.cost, 'estat', w.estat, 'recopFont', w.font, 'actualitzat', ara)
        where empresa_id = v_e and coleccio = 'personal' and id = v_docid;
      c := c + 1;
    else
      continue when not w.active or v_vist ? v_docid;         -- inactiu, o fitxa esborrada a l'Obrador
      insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_e, 'personal', v_docid, jsonb_build_object('nom', w.nom, 'rol', w.rol, 'categoria', w.categoria, 'vinculacio', w.vinculacio, 'obraId', '', 'costHora', w.cost, 'estat', w.estat, 'prl', '', 'aptitud', '', 'habilitacio', '', 'notes', '', 'origen', 'RECOPAPP', 'recopId', w.id, 'recopFont', w.font, 'actualitzat', ara));
      v_vist := v_vist || to_jsonb(v_docid);
      n := n + 1;
    end if;
  end loop;
  update public.obrador_docs d set dades = d.dades || jsonb_build_object('personaId', p.id)
    from public.fitxatges f join public.obrador_docs p on p.empresa_id = v_e and p.coleccio = 'personal' and p.id = 'rp-' || f.worker_id::text
    where d.empresa_id = v_e and d.coleccio = 'parts' and d.dades->>'recopId' = f.id::text and not d.dades ? 'personaId';
  get diagnostics e = row_count;
  if n > 0 then
    insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_e, 'registre', 'persones', jsonb_build_object('creades', v_vist, 'ultima', ara))
    on conflict (empresa_id, coleccio, id) do update set dades = excluded.dades;
  end if;
  return jsonb_build_object('nous', n, 'corregits', c, 'enllacats', e);
end $$;

-- Centres de cost de RèCOP (04_centres_cost.sql), només per a l'empresa de RECOPAPP.
create or replace function obrador_privat.recull_centres() returns jsonb language plpgsql security invoker set search_path = '' as $$
declare n int := 0; m int := 0; v_e uuid := obrador_privat.empresa_recop();
begin
  if v_e is null then return jsonb_build_object('sense_empresa', true); end if;
  if not pg_try_advisory_xact_lock(7326473) then return jsonb_build_object('ocupat', true); end if;
  update public.obrador_docs d set dades = d.dades || jsonb_build_object('recopCentres', x.cc)
  from (
    select left(o.name, 5) codi, coalesce((
      select jsonb_agg(jsonb_build_object('id', e->>'id', 'nom', coalesce(e->>'name', '')) order by t.ord)
      from jsonb_array_elements(case when jsonb_typeof(o.cost_centers) = 'array' then o.cost_centers else '[]'::jsonb end) with ordinality t(e, ord)
      where coalesce(e->>'id', '') <> ''), '[]'::jsonb) cc
    from public.obres o where o.name ~ '^[0-9]{5} ') x
  where d.empresa_id = v_e and d.coleccio = 'obres' and d.dades->>'codi' = x.codi and d.dades->'recopCentres' is distinct from x.cc;
  get diagnostics n = row_count;
  with cc as (
    select f.id::text rid, jsonb_agg(jsonb_build_object('id', x.ccid, 'nom', x.nom) order by x.nom, x.ccid) centres
    from public.fitxatges f
    join lateral (
      select distinct a.cost_center_id::text ccid, coalesce((
        select e->>'name' from public.obres o, jsonb_array_elements(case when jsonb_typeof(o.cost_centers) = 'array' then o.cost_centers else '[]'::jsonb end) e
        where o.id = a.obra_id and e->>'id' = a.cost_center_id::text limit 1), '') nom
      from public.assignacions_cc a
      where a.date = f.date and a.obra_id = f.obra_id and f.worker_id = any(a.worker_ids) and a.cost_center_id is not null) x on true
    where not f.baixa
    group by f.id)
  update public.obrador_docs d set dades = case when c.centres is null then d.dades - 'recopCentres' else d.dades || jsonb_build_object('recopCentres', c.centres) end
  from (select p.id, cc.centres from public.obrador_docs p left join cc on cc.rid = p.dades->>'recopId' where p.empresa_id = v_e and p.coleccio = 'parts' and p.dades ? 'recopId') c
  where d.empresa_id = v_e and d.coleccio = 'parts' and d.id = c.id and d.dades->'recopCentres' is distinct from c.centres;
  get diagnostics m = row_count;
  return jsonb_build_object('obres', n, 'parts', m);
end $$;
create or replace function obrador_privat.recull() returns jsonb language plpgsql security invoker set search_path = '' as $$
declare a jsonb; b jsonb; c jsonb;
begin
  a := obrador_privat.recull_parts();
  b := obrador_privat.recull_personal();
  c := obrador_privat.recull_centres();
  return jsonb_build_object('parts', a, 'personal', b, 'centres', c);
end $$;
revoke all on function obrador_privat.recull_parts(), obrador_privat.recull_personal(), obrador_privat.fes_copies(),
  obrador_privat.posa_empresa(), obrador_privat.empresa_fixa(), obrador_privat.recull_centres(), obrador_privat.recull() from public, anon, authenticated;
commit;
