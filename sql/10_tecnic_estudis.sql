-- Rol nou: tècnic d'estudis. Porta el departament d'Estudis (licitacions i pressupostos, clients, embut comercial, estudis de costos).
-- Mateixos permisos de dades que els caps (la web decideix què veu: només Estudis). Crea l'obra quan s'adjudica una licitació.
-- Si l'empresa té algun tècnic d'estudis, els caps de grup i d'obra deixen de veure Clients (ho decideix la web).
-- Va després de 09_ute.sql. No toca cap dada: amplia la llista de rols.
begin;

alter table public.obrador_membres drop constraint if exists obrador_membres_rol_check;
alter table public.obrador_membres add constraint obrador_membres_rol_check
  check (rol in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'tecnic_estudis', 'administratiu', 'rrhh', 'encarregat', 'lectura'));

create or replace function obrador_privat.es_cap(r text) returns boolean language sql immutable set search_path = '' as
$$ select r in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'tecnic_estudis', 'administratiu') $$;

create or replace function public.obrador_canvia_rol(p_empresa uuid, p_user uuid, p_rol text) returns void language plpgsql security definer set search_path = '' as $$
declare jo text := obrador_privat.rol_a(p_empresa); abans text;
begin
  if not (obrador_privat.gestiona_usuaris(p_empresa) or jo = 'cap_area') then raise exception 'Sense permís per canviar rols' using errcode = '42501'; end if;
  if p_rol not in ('gerent', 'cap_area', 'cap_grup', 'cap_obra', 'cap_produccio', 'tecnic_estudis', 'administratiu', 'rrhh', 'encarregat', 'lectura') then raise exception 'Rol no vàlid' using errcode = '22023'; end if;
  select rol into abans from public.obrador_membres where empresa_id = p_empresa and user_id = p_user;
  if jo not in ('gerent', 'rrhh') and (p_rol = 'gerent' or abans = 'gerent') then raise exception 'Només el gerent o recursos humans poden nomenar o canviar gerents' using errcode = '42501'; end if;
  if abans = 'gerent' and p_rol <> 'gerent' and (select count(*) from public.obrador_membres where empresa_id = p_empresa and rol = 'gerent') < 2 then
    raise exception 'Ha de quedar almenys un gerent' using errcode = '22023'; end if;
  update public.obrador_membres set rol = p_rol where empresa_id = p_empresa and user_id = p_user;
end $$;

commit;
