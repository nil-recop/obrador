-- Administració: rols nous d'administratiu/va d'obra i de recursos humans, i qui gestiona els usuaris.
-- - administratiu: mateixos permisos de dades que els caps (la web decideix què veu: Administració i les seves obres en consulta).
-- - rrhh: personal, expedients, fitxatges i documents; porta Usuaris i rols.
-- - Usuaris i rols: si l'empresa té algú amb el rol rrhh, ho porta aquesta persona i el gerent només ho consulta.
--   Si no n'hi ha, ho porten el gerent i els caps d'àrea. Els caps d'àrea sempre poden canviar rols
--   (però no poden nomenar gerents ni canviar el rol d'un gerent).
-- Els noms de les persones també els canvia qui gestiona els usuaris.
-- Va després de 07_rols_obra.sql. No toca cap dada: amplia la llista de rols i canvia permisos de funcions.
begin;

alter table public.obrador_membres drop constraint if exists obrador_membres_rol_check;
alter table public.obrador_membres add constraint obrador_membres_rol_check
  check (rol in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'administratiu', 'rrhh', 'encarregat', 'lectura'));

create or replace function obrador_privat.es_cap(r text) returns boolean language sql immutable set search_path = '' as
$$ select r in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'administratiu') $$;

create or replace function obrador_privat.pot(e uuid, col text, doc text, escriu boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare r text := obrador_privat.rol_a(e);
begin
  if r is null then return false; end if;
  if obrador_privat.es_cap(r) then return true; end if;
  if r = 'lectura' then return not escriu; end if;
  if col = 'config' and doc = 'pref-' || auth.uid()::text then return true; end if;
  if r = 'rrhh' then
    if col in ('personal', 'fitxers', 'registre', 'fitxatges', 'absencies') then return true; end if;
    return not escriu and col in ('obres', 'config', 'actius', 'tercers', 'parts', 'partsMes');
  end if;
  -- encarregat
  if col in ('parts', 'diari', 'tasques', 'fitxers', 'registre', 'fitxatges', 'absencies', 'qualitat') then return true; end if;
  return not escriu and col in ('obres', 'personal', 'partides', 'config', 'actius', 'tercers');
end $$;

drop policy if exists obrador_fitxers_pujar on storage.objects;
create policy obrador_fitxers_pujar on storage.objects for insert to authenticated
  with check (bucket_id = 'obrador' and position('/' in name) > 0
    and (obrador_privat.es_cap(obrador_privat.rol_a(obrador_privat.empresa_fitxer(name)))
         or obrador_privat.rol_a(obrador_privat.empresa_fitxer(name)) in ('encarregat', 'rrhh')));

-- Qui pot convidar, treure persones i canviar rols a l'empresa.
create or replace function obrador_privat.gestiona_usuaris(e uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.obrador_membres where empresa_id = e and rol = 'rrhh') then obrador_privat.rol_a(e) = 'rrhh'
    else obrador_privat.rol_a(e) in ('gerent', 'cap_area') end $$;
revoke all on function obrador_privat.gestiona_usuaris(uuid) from public;
grant execute on function obrador_privat.gestiona_usuaris(uuid) to authenticated, service_role;

create or replace function public.obrador_canvia_rol(p_empresa uuid, p_user uuid, p_rol text) returns void language plpgsql security definer set search_path = '' as $$
declare jo text := obrador_privat.rol_a(p_empresa), abans text;
begin
  if not (obrador_privat.gestiona_usuaris(p_empresa) or jo = 'cap_area') then raise exception 'Sense permís per canviar rols' using errcode = '42501'; end if;
  if p_rol not in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'administratiu', 'rrhh', 'encarregat', 'lectura') then raise exception 'Rol no vàlid' using errcode = '22023'; end if;
  select rol into abans from public.obrador_membres where empresa_id = p_empresa and user_id = p_user;
  if jo not in ('gerent', 'rrhh') and (p_rol = 'gerent' or abans = 'gerent') then raise exception 'Només el gerent o recursos humans poden nomenar o canviar gerents' using errcode = '42501'; end if;
  if abans = 'gerent' and p_rol <> 'gerent' and (select count(*) from public.obrador_membres where empresa_id = p_empresa and rol = 'gerent') < 2 then
    raise exception 'Ha de quedar almenys un gerent' using errcode = '22023'; end if;
  update public.obrador_membres set rol = p_rol where empresa_id = p_empresa and user_id = p_user;
end $$;

create or replace function public.obrador_treu_membre(p_empresa uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare jo text := obrador_privat.rol_a(p_empresa), abans text;
begin
  select rol into abans from public.obrador_membres where empresa_id = p_empresa and user_id = p_user;
  if p_user is distinct from auth.uid() then
    if not obrador_privat.gestiona_usuaris(p_empresa) then raise exception 'Sense permís per treure persones' using errcode = '42501'; end if;
    if abans = 'gerent' and jo not in ('gerent', 'rrhh') then raise exception 'Només el gerent o recursos humans poden treure un gerent' using errcode = '42501'; end if;
  end if;
  if abans = 'gerent' and (select count(*) from public.obrador_membres where empresa_id = p_empresa and rol = 'gerent') < 2 then
    raise exception 'Ha de quedar almenys un gerent' using errcode = '22023'; end if;
  delete from public.obrador_membres where empresa_id = p_empresa and user_id = p_user;
end $$;

-- Nom visible d'una persona de l'empresa: el canvia qui gestiona els usuaris (recursos humans si n'hi ha; si no, gerent i caps d'àrea).
create or replace function public.obrador_reanomena(p_empresa uuid, p_user uuid, p_nom text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not obrador_privat.gestiona_usuaris(p_empresa) then raise exception 'Sense permís per canviar noms' using errcode = '42501'; end if;
  if length(trim(coalesce(p_nom, ''))) = 0 then raise exception 'Falta el nom' using errcode = '22023'; end if;
  update public.obrador_membres set nom = left(trim(p_nom), 80) where empresa_id = p_empresa and user_id = p_user;
end $$;
revoke all on function public.obrador_reanomena(uuid, uuid, text) from public, anon;
grant execute on function public.obrador_reanomena(uuid, uuid, text) to authenticated;

-- La paperera també per a l'administratiu (es_cap ja l'inclou).
commit;
