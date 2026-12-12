-- Rols d'obra: cap d'àrea, cap de grup i cap de producció (a més de gerent, cap d'obra, encarregat i lectura).
-- Els tres rols nous tenen els mateixos permisos de dades que el cap d'obra. Quines obres veu cadascú ho decideix la web
-- segons el nom que consta a la fitxa de l'obra (Cap d'àrea, Cap de grup, Cap d'obra, Cap de producció).
-- Va després de 05_multiempresa.sql. No toca cap dada: només amplia la llista de rols vàlids.
begin;

alter table public.obrador_membres drop constraint if exists obrador_membres_rol_check;
alter table public.obrador_membres add constraint obrador_membres_rol_check
  check (rol in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'encarregat', 'lectura'));

-- Rols que ho poden editar tot (excepte usuaris, que són del gerent).
create or replace function obrador_privat.es_cap(r text) returns boolean language sql immutable set search_path = '' as
$$ select r in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio') $$;
revoke all on function obrador_privat.es_cap(text) from public;
grant execute on function obrador_privat.es_cap(text) to authenticated;

create or replace function obrador_privat.pot(e uuid, col text, doc text, escriu boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare r text := obrador_privat.rol_a(e);
begin
  if r is null then return false; end if;
  if obrador_privat.es_cap(r) then return true; end if;
  if r = 'lectura' then return not escriu; end if;
  -- encarregat
  if col in ('parts', 'diari', 'tasques', 'fitxers', 'registre', 'fitxatges', 'absencies', 'qualitat') then return true; end if;
  if col = 'config' and doc = 'pref-' || auth.uid()::text then return true; end if;
  return not escriu and col in ('obres', 'personal', 'partides', 'config', 'actius', 'tercers');
end $$;

drop policy obrador_fitxers_pujar on storage.objects;
create policy obrador_fitxers_pujar on storage.objects for insert to authenticated
  with check (bucket_id = 'obrador' and position('/' in name) > 0
    and (obrador_privat.es_cap(obrador_privat.rol_a(obrador_privat.empresa_fitxer(name))) or obrador_privat.rol_a(obrador_privat.empresa_fitxer(name)) = 'encarregat'));

create or replace function public.obrador_esborrats(p_empresa uuid) returns table(n bigint, coleccio text, id text, dades jsonb, qui uuid, quan timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (h.coleccio, h.id) h.n, h.coleccio, h.id, h.dades, h.qui, h.quan from obrador_privat.historial h
  where h.empresa_id = p_empresa and h.accio = 'esborrat' and obrador_privat.es_cap(obrador_privat.rol_a(p_empresa))
    and not exists (select 1 from public.obrador_docs d where d.empresa_id = h.empresa_id and d.coleccio = h.coleccio and d.id = h.id)
  order by h.coleccio, h.id, h.n desc $$;

create or replace function public.obrador_recupera(p_n bigint) returns void language plpgsql security definer set search_path = '' as $$
declare h obrador_privat.historial;
begin
  select * into h from obrador_privat.historial where n = p_n;
  if not found or not coalesce(obrador_privat.es_cap(obrador_privat.rol_a(h.empresa_id)), false) then raise exception 'Sense permís' using errcode = '42501'; end if;
  insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (h.empresa_id, h.coleccio, h.id, h.dades)
  on conflict (empresa_id, coleccio, id) do update set dades = excluded.dades;
end $$;

create or replace function public.obrador_canvia_rol(p_empresa uuid, p_user uuid, p_rol text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if obrador_privat.rol_a(p_empresa) is distinct from 'gerent' then raise exception 'Només el gerent' using errcode = '42501'; end if;
  if p_rol not in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'encarregat', 'lectura') then raise exception 'Rol no vàlid' using errcode = '22023'; end if;
  if p_user = auth.uid() and p_rol <> 'gerent' and (select count(*) from public.obrador_membres where empresa_id = p_empresa and rol = 'gerent') < 2 then
    raise exception 'Ha de quedar almenys un gerent' using errcode = '22023'; end if;
  update public.obrador_membres set rol = p_rol where empresa_id = p_empresa and user_id = p_user;
end $$;

commit;
