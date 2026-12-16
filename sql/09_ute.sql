-- UTE (unions temporals d'empreses). Cada UTE és una empresa més de l'Obrador, amb les seves dades separades,
-- lligada a l'empresa principal (la que la porta). Una UTE té dues sòcies o més, amb el seu percentatge.
-- Límit: 3 UTE actives a la vegada per empresa principal. Una UTE tancada (suspesa o de baixa) deixa lloc a una altra.
-- Una obra de l'empresa principal pot passar sencera a la UTE: a l'empresa principal hi queda una fitxa «Obra en UTE»
-- amb el percentatge, i el Control de gestió hi suma la part que li toca.
-- Requereix 05, 07 i 08. No esborra dades: els documents de l'obra canvien d'empresa.
begin;

/* ---------- Empreses: tipus, empresa principal i sòcies ---------- */
alter table public.obrador_empreses
  add column tipus text not null default 'empresa' check (tipus in ('empresa', 'ute')),
  add column mare_id uuid references public.obrador_empreses on delete restrict,
  add column socis jsonb not null default '[]',     -- [{nom, nif, pct, principal}]
  add column fi_prevista date,
  add constraint obrador_empreses_ute_mare check ((tipus = 'ute') = (mare_id is not null));
create index obrador_empreses_mare on public.obrador_empreses(mare_id) where mare_id is not null;

create function obrador_privat.limit_ute() returns int language sql immutable set search_path = '' as $$ select 3 $$;

-- Comprova i normalitza la llista de sòcies: 2 o més, noms omplerts, percentatges > 0 que sumen 100 i una sola principal.
create function obrador_privat.valida_socis(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare s jsonb; tot numeric := 0; np int := 0; r jsonb := '[]';
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) < 2 then raise exception 'Una UTE ha de tenir almenys dues empreses sòcies' using errcode = '22023'; end if;
  for s in select * from jsonb_array_elements(p) loop
    if length(trim(coalesce(s->>'nom', ''))) = 0 then raise exception 'Falta el nom d''una empresa sòcia' using errcode = '22023'; end if;
    if coalesce((s->>'pct')::numeric, 0) <= 0 then raise exception 'Cada empresa sòcia ha de tenir un percentatge més gran que 0' using errcode = '22023'; end if;
    tot := tot + (s->>'pct')::numeric;
    if coalesce((s->>'principal')::boolean, false) then np := np + 1; end if;
    r := r || jsonb_build_object('nom', trim(s->>'nom'), 'nif', upper(trim(coalesce(s->>'nif', ''))), 'pct', (s->>'pct')::numeric, 'principal', coalesce((s->>'principal')::boolean, false));
  end loop;
  if round(tot, 2) <> 100 then raise exception 'Els percentatges han de sumar 100 %% (ara sumen %)', round(tot, 2) using errcode = '22023'; end if;
  if np <> 1 then raise exception 'Hi ha d''haver una sola empresa principal entre les sòcies' using errcode = '22023'; end if;
  return r;
end $$;

-- Percentatge de l'empresa principal en una UTE.
create function obrador_privat.pct_principal(u uuid) returns numeric language sql stable security definer set search_path = '' as $$
  select (s->>'pct')::numeric from public.obrador_empreses e, jsonb_array_elements(e.socis) s
  where e.id = u and (s->>'principal')::boolean limit 1 $$;

create function obrador_privat.comprova_limit_ute(p_mare uuid, p_sense uuid default null) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from public.obrador_empreses where mare_id = p_mare and tipus = 'ute' and estat = 'activa' and id is distinct from p_sense) >= obrador_privat.limit_ute() then
    raise exception 'Ja hi ha % UTE actives. Per obrir-ne una altra, primer cal tancar-ne una.', obrador_privat.limit_ute() using errcode = '22023';
  end if;
end $$;

/* ---------- Traspàs d'una obra a la UTE ---------- */
-- Passen a la UTE la fitxa de l'obra i tot el que hi penja (partides, certificacions, compres, parts, tasques, documents...),
-- menys el personal, que continua sent de l'empresa principal. A l'empresa principal hi queda la fitxa amb la marca «ute».
create function obrador_privat.traspassa_obra(p_mare uuid, p_obra text, p_ute uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n int; v_ob jsonb; v_cfg jsonb; v_u record;
begin
  select * into v_u from public.obrador_empreses where id = p_ute and tipus = 'ute' and mare_id = p_mare;
  if not found then raise exception 'La UTE no és d''aquesta empresa' using errcode = '22023'; end if;
  select dades into v_ob from public.obrador_docs where empresa_id = p_mare and coleccio = 'obres' and id = p_obra for update;
  if v_ob is null then raise exception 'No es troba l''obra' using errcode = '22023'; end if;
  if v_ob ? 'ute' then raise exception 'Aquesta obra ja és d''una UTE' using errcode = '22023'; end if;
  perform set_config('obrador.purga', 'on', true);   -- no és un esborrat: que no surti a la paperera
  insert into public.obrador_docs(empresa_id, coleccio, id, dades, versio, actualitzat)
    select p_ute, d.coleccio, d.id, d.dades, d.versio, d.actualitzat from public.obrador_docs d
    where d.empresa_id = p_mare and ((d.coleccio = 'obres' and d.id = p_obra)
      or (d.coleccio not in ('obres', 'personal', 'registre', 'config') and d.dades->>'obraId' = p_obra)
      or (d.coleccio = 'fitxers' and d.dades->>'owner' = p_obra));
  get diagnostics n = row_count;
  delete from public.obrador_docs d where d.empresa_id = p_mare and (
       (d.coleccio not in ('obres', 'personal', 'registre', 'config') and d.dades->>'obraId' = p_obra)
    or (d.coleccio = 'fitxers' and d.dades->>'owner' = p_obra));
  update public.obrador_docs set dades = dades || jsonb_build_object('ute', jsonb_build_object('empresa', p_ute, 'nom', v_u.nom, 'pct', obrador_privat.pct_principal(p_ute)))
    where empresa_id = p_mare and coleccio = 'obres' and id = p_obra;
  perform set_config('obrador.purga', 'off', true);
  return n;
end $$;

/* ---------- Alta i canvis d'una UTE (des de Plataforma) ---------- */
create function public.obrador_crea_ute(p_mare uuid, p_nom text, p_nif text, p_socis jsonb, p_fi date default null, p_obra text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_s jsonb; n int := 0; v_cfg jsonb;
begin
  if not obrador_privat.es_super() then raise exception 'Només la plataforma pot donar d''alta una UTE' using errcode = '42501'; end if;
  if length(trim(coalesce(p_nom, ''))) = 0 then raise exception 'Falta el nom de la UTE' using errcode = '22023'; end if;
  if not exists (select 1 from public.obrador_empreses where id = p_mare and tipus = 'empresa') then raise exception 'L''empresa principal no és vàlida' using errcode = '22023'; end if;
  v_s := obrador_privat.valida_socis(p_socis);
  perform obrador_privat.comprova_limit_ute(p_mare);
  insert into public.obrador_empreses(nom, nif, pla, tipus, mare_id, socis, fi_prevista)
    values (trim(p_nom), upper(trim(coalesce(p_nif, ''))), 'inclosa', 'ute', p_mare, v_s, p_fi) returning id into v_id;
  -- Els gerents de l'empresa principal (i qui la crea, si n'és membre) són gerents de la UTE.
  insert into public.obrador_membres(user_id, empresa_id, nom, rol, correu, acceptat)
    select m.user_id, v_id, m.nom, 'gerent', m.correu, m.acceptat from public.obrador_membres m
    where m.empresa_id = p_mare and (m.rol = 'gerent' or m.user_id = auth.uid());
  -- Dades de l'empresa per a factures i documents: les de la UTE, amb la configuració de l'empresa principal però sense el seu logotip.
  select dades into v_cfg from public.obrador_docs where empresa_id = p_mare and coleccio = 'config' and id = 'empresa';
  insert into public.obrador_docs(empresa_id, coleccio, id, dades)
    values (v_id, 'config', 'empresa', coalesce(v_cfg, '{}') - 'logo' || jsonb_build_object('nom', trim(p_nom), 'nif', upper(trim(coalesce(p_nif, '')))));
  if nullif(trim(coalesce(p_obra, '')), '') is not null then n := obrador_privat.traspassa_obra(p_mare, trim(p_obra), v_id); end if;
  return jsonb_build_object('id', v_id, 'docs', n);
end $$;

create function public.obrador_ute_canvia(p_ute uuid, p_nom text, p_nif text, p_socis jsonb, p_fi date) returns void language plpgsql security definer set search_path = '' as $$
declare v_s jsonb;
begin
  if not obrador_privat.es_super() then raise exception 'Només la plataforma' using errcode = '42501'; end if;
  if not exists (select 1 from public.obrador_empreses where id = p_ute and tipus = 'ute') then raise exception 'No és una UTE' using errcode = '22023'; end if;
  v_s := obrador_privat.valida_socis(p_socis);
  update public.obrador_empreses set nom = coalesce(nullif(trim(p_nom), ''), nom), nif = upper(trim(coalesce(p_nif, nif))), socis = v_s, fi_prevista = p_fi where id = p_ute;
  -- El percentatge i el nom que es veuen a la fitxa «Obra en UTE» de l'empresa principal.
  perform set_config('obrador.purga', 'on', true);
  update public.obrador_docs d set dades = d.dades || jsonb_build_object('ute', (d.dades->'ute') || jsonb_build_object('nom', e.nom, 'pct', obrador_privat.pct_principal(e.id)))
    from public.obrador_empreses e where e.id = p_ute and d.empresa_id = e.mare_id and d.coleccio = 'obres' and d.dades->'ute'->>'empresa' = p_ute::text;
  perform set_config('obrador.purga', 'off', true);
end $$;

-- Traspàs d'una altra obra a una UTE ja creada.
create function public.obrador_ute_traspassa(p_ute uuid, p_obra text) returns int language plpgsql security definer set search_path = '' as $$
begin
  if not obrador_privat.es_super() then raise exception 'Només la plataforma' using errcode = '42501'; end if;
  return obrador_privat.traspassa_obra((select mare_id from public.obrador_empreses where id = p_ute), p_obra, p_ute);
end $$;

-- Plataforma: ara també amb el tipus, l'empresa principal i les sòcies.
drop function public.obrador_plataforma();
create function public.obrador_plataforma() returns table(id uuid, nom text, nif text, pla text, estat text, baixa_sol timestamptz, creat timestamptz, membres bigint, docs bigint, darrer timestamptz,
  tipus text, mare_id uuid, socis jsonb, fi_prevista date)
language sql stable security definer set search_path = '' as $$
  select e.id, e.nom, e.nif, e.pla, e.estat, e.baixa_sol, e.creat,
    (select count(*) from public.obrador_membres m where m.empresa_id = e.id),
    (select count(*) from public.obrador_docs d where d.empresa_id = e.id),
    (select max(d.actualitzat) from public.obrador_docs d where d.empresa_id = e.id),
    e.tipus, e.mare_id, e.socis, e.fi_prevista
  from public.obrador_empreses e where obrador_privat.es_super() order by e.creat $$;

-- Reactivar una UTE també ha de respectar el límit.
create or replace function public.obrador_plataforma_canvia(p_empresa uuid, p_estat text, p_pla text) returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  if not obrador_privat.es_super() then raise exception 'Només la plataforma' using errcode = '42501'; end if;
  select * into v from public.obrador_empreses where id = p_empresa;
  if v.tipus = 'ute' and p_estat = 'activa' and v.estat <> 'activa' then perform obrador_privat.comprova_limit_ute(v.mare_id, p_empresa); end if;
  update public.obrador_empreses set estat = coalesce(p_estat, estat), pla = coalesce(nullif(trim(p_pla), ''), pla) where id = p_empresa;
end $$;

/* ---------- La part de les UTE, vista des de l'empresa principal ---------- */
-- Per a la fitxa «Obra en UTE» i el Control de gestió: les dades de gestió de les UTE de l'empresa (sense documents, diari ni personal).
-- Només per als caps (gerent, caps d'àrea, de grup, d'obra i de producció) de l'empresa principal.
create function public.obrador_ute_dades(p_empresa uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nom', e.nom, 'nif', e.nif, 'estat', e.estat, 'socis', e.socis,
      'pct', obrador_privat.pct_principal(e.id), 'docs',
      (select coalesce(jsonb_agg(jsonb_build_object('c', d.coleccio, 'id', d.id, 'd', d.dades)), '[]') from public.obrador_docs d
        where d.empresa_id = e.id and d.coleccio not in ('fitxers', 'registre', 'config', 'diari', 'personal', 'fitxatges', 'absencies', 'fora')))), '[]')
  from public.obrador_empreses e
  where e.mare_id = p_empresa and e.tipus = 'ute' and obrador_privat.es_cap(obrador_privat.rol_a(p_empresa))
$$;

revoke all on function public.obrador_crea_ute(uuid, text, text, jsonb, date, text), public.obrador_ute_canvia(uuid, text, text, jsonb, date),
  public.obrador_ute_traspassa(uuid, text), public.obrador_plataforma(), public.obrador_ute_dades(uuid) from public, anon;
grant execute on function public.obrador_crea_ute(uuid, text, text, jsonb, date, text), public.obrador_ute_canvia(uuid, text, text, jsonb, date),
  public.obrador_ute_traspassa(uuid, text), public.obrador_plataforma(), public.obrador_ute_dades(uuid) to authenticated;
revoke all on function obrador_privat.traspassa_obra(uuid, text, uuid), obrador_privat.valida_socis(jsonb), obrador_privat.pct_principal(uuid),
  obrador_privat.comprova_limit_ute(uuid, uuid), obrador_privat.limit_ute() from public, anon, authenticated;

/* ---------- Fitxers antics de l'obra: els pot obrir la UTE ---------- */
-- Els documents traspassats continuen al dipòsit a la carpeta de l'empresa principal; la UTE els pot llegir si són d'un document seu.
create function obrador_privat.fitxer_de_les_meves(nom text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.obrador_docs d where d.coleccio = 'fitxers' and d.empresa_id in (select obrador_privat.meves())
    and d.dades->'versions' @> jsonb_build_array(jsonb_build_object('asset', nom))) $$;
revoke all on function obrador_privat.fitxer_de_les_meves(text) from public;
grant execute on function obrador_privat.fitxer_de_les_meves(text) to authenticated;
drop policy obrador_fitxers_llegir on storage.objects;
create policy obrador_fitxers_llegir on storage.objects for select to authenticated
  using (bucket_id = 'obrador' and (obrador_privat.empresa_fitxer(name) in (select obrador_privat.meves()) or obrador_privat.fitxer_de_les_meves(name)));

/* ---------- Parts de RECOPAPP d'una obra en UTE: van a la UTE ---------- */
create or replace function obrador_privat.recull_parts() returns jsonb language plpgsql security invoker set search_path = '' as $$
declare f record; v_obra text; v_t uuid; v_ute jsonb; v_imp jsonb; v_font text; v_docid text; n int := 0; c int := 0; ara text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_e uuid := obrador_privat.empresa_recop(); v_hi boolean;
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
    -- Obra de destinació: la de l'empresa; si és en UTE, la mateixa obra dins de la UTE.
    v_obra := null; v_ute := null;
    select id, dades->'ute' into v_obra, v_ute from public.obrador_docs where empresa_id = v_e and coleccio = 'obres' and dades->>'codi' = f.codi order by id limit 1;
    v_t := coalesce((v_ute->>'empresa')::uuid, v_e);
    v_font := null;
    select true, dades->>'recopFont' into v_hi, v_font from public.obrador_docs where empresa_id = v_t and coleccio = 'parts' and id = v_docid;
    if found then
      continue when v_font is not distinct from f.font;
    else
      continue when v_imp ? v_docid;
    end if;
    if v_obra is null then
      v_obra := 'rc-' || f.codi;
      insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_e, 'obres', v_obra, jsonb_build_object('codi', f.codi, 'nom', f.nom, 'ubicacio', f.adreca, 'client', '', 'tipus', '', 'estat', 'En execució', 'cap', '', 'superficie', null, 'inici', '', 'fi', '', 'pressupost', null, 'avanc', null, 'origen', 'RECOPAPP', 'actualitzat', ara));
    end if;
    if v_font is null and not exists (select 1 from public.obrador_docs where empresa_id = v_t and coleccio = 'parts' and id = v_docid) then n := n + 1; else c := c + 1; end if;
    insert into public.obrador_docs(empresa_id, coleccio, id, dades) values (v_t, 'parts', v_docid,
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

commit;
