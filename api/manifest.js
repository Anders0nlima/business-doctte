export default async function handler(req, res) {
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
  const hostname = String(rawHost).split(':')[0].toLowerCase().trim();

  const fallback = {
    name: 'Business Doctte',
    short_name: 'Business',
    description: 'Suite de Gestão Corporativa Multi-Clínica',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#0071e3',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey || !hostname) {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).json(fallback);
  }

  try {
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/get_public_branding_by_host`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ p_hostname: hostname, p_scope: 'business' }),
    });

    if (rpcRes.ok) {
      const data = await rpcRes.json();
      if (data && data.is_whitelabel) {
        const icons = [];
        if (data.pwa_icon_192_url) {
          icons.push({ src: data.pwa_icon_192_url, sizes: '192x192', type: 'image/png', purpose: 'any' });
        }
        if (data.pwa_icon_512_url) {
          icons.push({ src: data.pwa_icon_512_url, sizes: '512x512', type: 'image/png', purpose: 'any' });
        }
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.status(200).json({
          ...fallback,
          name: data.brand_name || fallback.name,
          short_name: data.short_name || data.brand_name || fallback.short_name,
          description: data.tagline || fallback.description,
          theme_color: data.primary_color || fallback.theme_color,
          icons: icons.length > 0 ? icons : fallback.icons,
        });
      }
    }
  } catch {
    // fallback silencioso
  }

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.status(200).json(fallback);
}
