-- Formats de fitxer admesos a l'emmagatzematge de l'Obrador.
-- Fins ara només s'hi podien pujar PDF, imatges, vídeo, CSV i text: els Excel, els BC3 i els formats de TCQ, Presto i Arquímedes
-- (que el navegador envia com a application/octet-stream) es rebutjaven, tant a Estudis com a Certificacions.
-- El dipòsit continua sent privat i amb el límit de 20 MB. Es pot executar més d'una vegada.
update storage.buckets set allowed_mime_types = (
  select array_agg(distinct t) from unnest(coalesce(allowed_mime_types, '{}') || array[
    'application/octet-stream',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.ms-excel.sheet.macroEnabled.12',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/zip',
    'application/x-zip-compressed']) t)
where id = 'obrador' and allowed_mime_types is not null;
