-- EN ESPERA (decisió del Nil, 12-12-2026): no s'executa fins que es vulgui activar la connexió de centres de cost.
-- Requereix 01, 03 i 05_multiempresa (només treballa amb l'empresa de RECOPAPP). Després, a config.js, recopCentres: true. Porta els centres de cost de RèCOP a l'Obrador perquè les hores fitxades es converteixin en cost per partida.
-- A RèCOP cada obra té una llista de centres de cost (obres.cost_centers) i l'encarregat assigna cada dia els treballadors a un centre (assignacions_cc).
-- Aquesta funció ho copia a la fitxa de l'obra (recopCentres) i a cada part recollit (recopCentres: [{id, nom}]).
-- Només llegeix RECOPAPP. No toca hores, imports ni imputacions: una edició feta a l'Obrador es conserva igual que fins ara.
-- S'executa sola cada nit dins de la recollida (obrador_privat.recull). Es pot tornar a executar tantes vegades com calgui.
begin;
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
revoke all on function obrador_privat.recull_centres(), obrador_privat.recull() from public, anon, authenticated;
commit;
-- Primera càrrega, sense esperar a la nit:
-- select obrador_privat.recull_centres();
