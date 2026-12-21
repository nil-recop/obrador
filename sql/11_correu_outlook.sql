-- Correu d'Outlook (Microsoft 365) al CRM: cada usuari connecta el seu compte.
-- Es guarda només el «refresh token» de Microsoft, xifrat per la funció obrador-correu (AES-GCM amb el secret CORREU_SECRET).
-- La taula és a l'esquema privat i només s'hi accedeix amb aquestes funcions, que només pot cridar la funció de servidor (service_role).
-- Va després de 10_tecnic_estudis.sql.
begin;

create table if not exists obrador_privat.correu_comptes (
  user_id uuid not null references auth.users(id) on delete cascade,
  empresa_id uuid not null references public.obrador_empreses(id) on delete cascade,
  correu text not null,
  token text not null,
  actualitzat timestamptz not null default now(),
  primary key (user_id, empresa_id)
);
alter table obrador_privat.correu_comptes enable row level security;

create or replace function public.obrador_correu_desa(p_user uuid, p_empresa uuid, p_correu text, p_token text) returns void
language sql security definer set search_path = '' as $$
  insert into obrador_privat.correu_comptes (user_id, empresa_id, correu, token, actualitzat) values (p_user, p_empresa, p_correu, p_token, now())
  on conflict (user_id, empresa_id) do update set correu = excluded.correu, token = excluded.token, actualitzat = now() $$;
create or replace function public.obrador_correu_llegeix(p_user uuid, p_empresa uuid) returns table (correu text, token text)
language sql stable security definer set search_path = '' as $$
  select c.correu, c.token from obrador_privat.correu_comptes c where c.user_id = p_user and c.empresa_id = p_empresa $$;
create or replace function public.obrador_correu_esborra(p_user uuid, p_empresa uuid) returns void
language sql security definer set search_path = '' as $$
  delete from obrador_privat.correu_comptes where user_id = p_user and empresa_id = p_empresa $$;

revoke all on function public.obrador_correu_desa(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.obrador_correu_llegeix(uuid, uuid) from public, anon, authenticated;
revoke all on function public.obrador_correu_esborra(uuid, uuid) from public, anon, authenticated;
grant execute on function public.obrador_correu_desa(uuid, uuid, text, text) to service_role;
grant execute on function public.obrador_correu_llegeix(uuid, uuid) to service_role;
grant execute on function public.obrador_correu_esborra(uuid, uuid) to service_role;

commit;
