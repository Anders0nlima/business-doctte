const DEFAULT_MARKETING_SITE_URL = 'https://www.doctte.com';

export function getMarketingSiteUrl(overrideUrl) {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_MARKETING_SITE_URL
      : '';
  const raw = String(overrideUrl || envUrl || DEFAULT_MARKETING_SITE_URL).trim();
  return (raw || DEFAULT_MARKETING_SITE_URL).replace(/\/+$/, '');
}

function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function slugifyWidgetSegment(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function resolveNetworkEmbedIdentifier(org) {
  const cleanSlug = String(org?.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  if (cleanSlug) return cleanSlug;
  return String(org?.id || '').trim().toLowerCase();
}

export function buildWidgetEmbedUrl({
  siteUrl,
  scope = 'network',
  identifier = '',
  header = 'brand',
  transparent = false,
  fullWidth = false,
  color = '',
  unitSlug = '',
} = {}) {
  const cleanScope = scope === 'clinic' ? 'clinic' : 'network';
  const cleanId = cleanScope === 'clinic'
    ? slugifyWidgetSegment(identifier)
    : String(identifier || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');

  if (!cleanId) return '';

  const baseUrl = getMarketingSiteUrl(siteUrl);
  const path = cleanScope === 'clinic'
    ? `/embed/agendar/${encodeURIComponent(cleanId)}`
    : `/embed/rede/${encodeURIComponent(cleanId)}`;

  const params = new URLSearchParams();
  if (header === 'none') params.set('header', 'none');
  if (transparent) params.set('transparent', '1');
  if (fullWidth) params.set('full', '1');
  if (color && /^#[0-9a-fA-F]{6}$/.test(String(color).trim())) {
    params.set('cor', String(color).trim().toLowerCase());
  }
  if (unitSlug) params.set('unidade', String(unitSlug).trim());

  const query = params.toString();
  return `${baseUrl}${path}${query ? `?${query}` : ''}`;
}

export function buildWidgetIframeCode({
  embedUrl = '',
  title = 'Agendamento Online',
  height = 820,
  transparent = false,
} = {}) {
  const cleanUrl = String(embedUrl || '').trim();
  if (!cleanUrl) return '';
  const safeHeight = Number.isFinite(Number(height)) && Number(height) >= 400 ? Math.round(Number(height)) : 820;
  const bgRule = transparent ? 'background:transparent;' : '';
  const transparencyAttr = transparent ? '\n  allowtransparency="true"' : '';

  return `<iframe\n  src="${escapeHtmlAttr(cleanUrl)}"\n  title="${escapeHtmlAttr(title)}"\n  style="width:100%;min-height:${safeHeight}px;border:0;border-radius:16px;${bgRule}"\n  loading="lazy"${transparencyAttr}\n></iframe>`;
}

export function buildWidgetScriptCode({
  siteUrl,
  scope = 'network',
  identifier = '',
  header = 'brand',
  transparent = false,
  fullWidth = false,
  mode = 'inline',
  buttonLabel = 'Agendar Consulta',
  buttonColor = '#0f766e',
} = {}) {
  const cleanScope = scope === 'clinic' ? 'clinic' : 'network';
  const cleanId = cleanScope === 'clinic'
    ? slugifyWidgetSegment(identifier)
    : String(identifier || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');

  if (!cleanId) return '';

  const baseUrl = getMarketingSiteUrl(siteUrl);
  const attrs = [
    'data-doctte-booking',
    `data-scope="${cleanScope}"`,
    `data-slug="${escapeHtmlAttr(cleanId)}"`,
  ];

  if (header === 'none') {
    attrs.push('data-header="none"');
  }
  if (transparent) {
    attrs.push('data-transparent="1"');
  }
  if (fullWidth) {
    attrs.push('data-full="1"');
  }

  if (mode === 'floating') {
    attrs.push('data-mode="floating"');
    attrs.push(`data-button-label="${escapeHtmlAttr(buttonLabel)}"`);
    if (/^#[0-9a-fA-F]{6}$/.test(String(buttonColor || '').trim())) {
      attrs.push(`data-button-color="${escapeHtmlAttr(String(buttonColor).trim().toLowerCase())}"`);
    }
  }

  return `<div ${attrs.join(' ')}></div>\n<script src="${escapeHtmlAttr(`${baseUrl}/widget/booking.js`)}" async></script>`;
}

export function classifyUnitBookingReadiness(publicProfile = null) {
  if (!publicProfile || !publicProfile.slug) {
    return { ready: false, label: 'Slug não configurado no CRM', badgeClass: 'badge-orange' };
  }
  if (publicProfile.status !== 'published' || !publicProfile.is_public) {
    return { ready: false, label: 'Perfil em rascunho no CRM', badgeClass: 'badge-orange' };
  }
  if (!publicProfile.online_booking_enabled) {
    return { ready: false, label: 'Agendamento online pausado', badgeClass: 'badge-orange' };
  }
  return { ready: true, label: 'Pronto para Widget', badgeClass: 'badge-green' };
}
