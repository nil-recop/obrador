// Adreça i clau PÚBLICA (publishable/anon) del projecte de Supabase. Mai la clau secreta ni service_role.
window.OBRADOR_CONFIG = { url: 'https://rtpsjbtvvnjigpuygrek.supabase.co', clauPublica: 'sb_publishable_1VoCxRb15wE5fLnQS_tQBQ_kx1cGgKZ',
  // IA (Claude): en espera fins que hi hagi clau. Per activar-la: desplegar la funció obrador-ia, posar el secret ANTHROPIC_API_KEY a Supabase i canviar-ho a true.
  ia: false,
  // Centres de cost de RèCOP → partides (pestanya «Mà d'obra»): en espera. Per activar-ho: executar sql/06_centres_cost.sql i canviar-ho a true.
  recopCentres: false };
