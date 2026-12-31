-- Repassos sobre plànol: l'encarregat/ada també pot llegir, crear i tancar els repassos de l'obra (col·lecció «repassos»).
-- Els caps ja hi tenen accés. No toca cap dada: només amplia la llista de col·leccions de la funció de permisos.
-- Va després de 12_tipus_fitxers.sql. Cal aplicar-lo alhora que es publica public/obrador-repassos.js.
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
  if col in ('parts', 'diari', 'tasques', 'fitxers', 'registre', 'fitxatges', 'absencies', 'qualitat', 'repassos') then return true; end if;
  return not escriu and col in ('obres', 'personal', 'partides', 'config', 'actius', 'tercers');
end $$;
