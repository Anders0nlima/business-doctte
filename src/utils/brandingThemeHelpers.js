/**
 * Motor puro de derivação de tema, auditoria WCAG 2.1, validação de domínios
 * e resolução hierárquica de marca White-Label.
 * 100% livre de efeitos colaterais em testes unitários (node:test).
 */

export const DEFAULT_DOCTTE_BRANDING = Object.freeze({
  is_whitelabel: false,
  business_id: null,
  app_scope: 'business',
  branding_override_mode: 'inherit_with_unit_logo',
  version: 0,
  brand_name: 'Business Doctte',
  short_name: 'Doctte',
  tagline: 'Meta Suite Saúde',
  logo_light_url: null,
  logo_dark_url: null,
  favicon_url: null,
  pwa_icon_192_url: null,
  pwa_icon_512_url: null,
  color_mode: 'single',
  primary_color: '#0071e3',
  secondary_color: '#0f172a',
  header_style: 'brand_solid',
  login_bg_mode: 'time_of_day',
  login_bg_custom_url: null,
  login_hero_title: null,
  login_hero_subtitle: null,
  allow_public_signup: true,
  powered_by_visible: true,
  support_mode: 'doctte',
  support_whatsapp: null,
  support_email: null,
  support_url: null,
  terms_url: null,
  privacy_url: null,
  email_sender_name: null,
  email_reply_to: null,
  pdf_footer_text: null,
  hide_crm_billing_ui: false,
  patient_invite_code: null,
  patient_restrict_directory: true,
  patient_allow_mode_switch: true,
  network_clinic_ids: [],
  crm_origin: null,
  patient_app_origin: null,
  business_origin: null,
});

export function normalizePatientInviteCode(code) {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function buildPatientInviteLink({
  inviteCode = '',
  patientAppOrigin = '',
  defaultPortalOrigin = 'https://meu.doctte.com',
} = {}) {
  const base = String(patientAppOrigin || defaultPortalOrigin).trim().replace(/\/+$/, '');
  const cleanCode = normalizePatientInviteCode(inviteCode);
  if (!cleanCode) return `${base}/login`;
  return `${base}/login?convite=${encodeURIComponent(cleanCode)}`;
}

export function buildDefaultBranding(scope = 'business') {
  if (scope === 'crm') {
    return {
      ...DEFAULT_DOCTTE_BRANDING,
      app_scope: 'crm',
      brand_name: 'Doctte',
      short_name: 'Doctte',
      tagline: 'Sistema Inteligente de Gestão e Retenção para Clínicas Médicas',
    };
  }
  return { ...DEFAULT_DOCTTE_BRANDING };
}

export const CORPORATE_COLOR_PRESETS = Object.freeze([
  { id: 'sapphire', label: 'Safira Corporativo', hex: '#0071e3' },
  { id: 'navy', label: 'Azul Executivo', hex: '#1e3a8a' },
  { id: 'emerald', label: 'Esmeralda Clínica', hex: '#047857' },
  { id: 'teal', label: 'Petróleo Saúde', hex: '#0f766e' },
  { id: 'indigo', label: 'Índigo Médico', hex: '#4338ca' },
  { id: 'slate', label: 'Slate Sóbrio', hex: '#334155' },
  { id: 'burgundy', label: 'Vinho Institucional', hex: '#9f1239' },
  { id: 'amber', label: 'Âmbar Dourado', hex: '#b45309' },
]);

/**
 * Normaliza cor HEX no formato #rrggbb minúsculo.
 */
export function normalizeHexColor(hex, fallback = '#0071e3') {
  if (typeof hex !== 'string') return fallback;
  let cleaned = hex.trim();
  if (!cleaned.startsWith('#')) {
    cleaned = `#${cleaned}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex) {
  const norm = normalizeHexColor(hex);
  const intVal = parseInt(norm.slice(1), 16);
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
}

export function hexToRgbTuple(hex) {
  const { r, g, b } = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHexColors(hexA, hexB, weight = 0.5) {
  const w = Math.max(0, Math.min(1, Number(weight) || 0));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

export function darkenHex(hex, amount = 0.18) {
  return mixHexColors(hex, '#0f172a', amount);
}

export function lightenHex(hex, amount = 0.14) {
  return mixHexColors(hex, '#ffffff', amount);
}

export function getRelativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA, hexB) {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Calcula saturação HSL (0-1) para detectar cores neon/estridentes.
 */
function getHslSaturationAndLightness(hex) {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return { s, l };
}

/**
 * Normaliza o modo de paleta corporativa ('single' = 1 cor única, 'dual' = primária + secundária).
 */
export function normalizeColorMode(mode) {
  return mode === 'dual' ? 'dual' : 'single';
}

/**
 * Resolve a cor efetiva aplicada em botões e ações principais.
 */
export function resolveActionColor(branding = DEFAULT_DOCTTE_BRANDING) {
  const primary = normalizeHexColor(branding?.primary_color, '#0071e3');
  if (normalizeColorMode(branding?.color_mode) === 'dual') {
    return normalizeHexColor(branding?.secondary_color, primary);
  }
  return primary;
}

/**
 * Avalia contraste WCAG 2.1 e sobriedade corporativa de uma cor da marca.
 */
export function evaluateBrandColorAccessibility(rawHex, fallback = '#0071e3') {
  const hex = normalizeHexColor(rawHex, fallback);
  const contrastWithWhiteText = Number(getContrastRatio(hex, '#ffffff').toFixed(2));
  const contrastWithDarkText = Number(getContrastRatio(hex, '#0f172a').toFixed(2));
  const contrastOnWhiteSurface = contrastWithWhiteText;

  const recommendedTextColor = contrastWithWhiteText >= 4.5 || contrastWithWhiteText >= contrastWithDarkText
    ? '#ffffff'
    : '#0f172a';

  const bestButtonContrast = Math.max(contrastWithWhiteText, contrastWithDarkText);
  const warnings = [];

  if (contrastOnWhiteSurface < 3.0) {
    warnings.push('Baixo contraste sobre fundo branco; links e ícones podem perder legibilidade.');
  }

  if (recommendedTextColor === '#0f172a') {
    warnings.push('Cor muito clara para botões com texto branco; o texto dos botões será ajustado para Slate escuro.');
  }

  const { s, l } = getHslSaturationAndLightness(hex);
  if (s >= 0.92 && l >= 0.45 && l <= 0.72) {
    warnings.push('Tonalidade muito saturada (aspecto neon). Tons corporativos mais sóbrios trazem melhor conforto visual.');
  }

  let level = 'AA';
  if (bestButtonContrast >= 7 && contrastOnWhiteSurface >= 4.5) {
    level = 'AAA';
  } else if (contrastOnWhiteSurface < 3.0 || bestButtonContrast < 4.5) {
    level = 'WARN';
  }

  return {
    hex,
    contrastOnWhiteSurface,
    contrastWithWhiteText,
    contrastWithDarkText,
    recommendedTextColor,
    level,
    warnings,
  };
}

/**
 * Deriva o conjunto completo de tokens CSS para injeção segura no :root.
 */
export function buildBrandCssVariables(branding = DEFAULT_DOCTTE_BRANDING) {
  const primary = normalizeHexColor(branding?.primary_color, '#0071e3');
  const colorMode = normalizeColorMode(branding?.color_mode);
  const actionColor = resolveActionColor({ ...branding, color_mode: colorMode, primary_color: primary });
  const hoverDark = darkenHex(primary, 0.18);
  const hoverLight = lightenHex(primary, 0.08);
  const rgbTuple = hexToRgbTuple(primary);
  const audit = evaluateBrandColorAccessibility(primary);
  const actionDark = darkenHex(actionColor, 0.18);
  const actionDeepDark = darkenHex(actionColor, 0.28);
  const actionLight = lightenHex(actionColor, 0.08);
  const actionRgb = hexToRgbTuple(actionColor);
  const actionAudit = evaluateBrandColorAccessibility(actionColor, primary);
  const headerStyle = branding?.header_style === 'clean_light' ? 'clean_light' : 'brand_solid';

  const isCleanLightHeader = headerStyle === 'clean_light';

  return {
    '--accent-primary': primary,
    '--accent-primary-rgb': rgbTuple,
    '--accent-secondary': hoverLight,
    '--accent-dark': hoverDark,
    '--accent-bg': `rgba(${rgbTuple}, 0.08)`,
    '--accent-contrast-text': audit.recommendedTextColor,
    '--brand-secondary': actionColor,
    '--btn-primary-bg': actionColor,
    '--btn-primary-light': actionLight,
    '--btn-primary-hover': actionDark,
    '--btn-primary-deep': actionDeepDark,
    '--btn-primary-rgb': actionRgb,
    '--btn-primary-text': actionAudit.recommendedTextColor,
    '--border-focus': primary,
    '--primary-color': primary,
    '--primary-color-alpha': `rgba(${rgbTuple}, 0.1)`,
    '--topnav-blue': isCleanLightHeader ? '#ffffff' : primary,
    '--topnav-blue-dark': isCleanLightHeader ? '#f8fafc' : darkenHex(primary, 0.16),
    '--topnav-text': isCleanLightHeader ? '#0f172a' : audit.recommendedTextColor,
  };
}

/**
 * Normaliza entrada de hostname removendo protocolo, path, porta e espaços.
 */
export function normalizeHostname(rawHost) {
  if (typeof rawHost !== 'string') return '';
  let host = rawHost.trim().toLowerCase();
  host = host.replace(/^https?:\/\//i, '');
  host = host.split('/')[0].split('?')[0].split('#')[0];
  host = host.split(':')[0];
  host = host.replace(/\.+$/, '');
  return host;
}

/**
 * Valida se o hostname é um domínio customizado válido e não reservado pela Doctte.
 */
export function validateCustomHostname(rawHost) {
  const hostname = normalizeHostname(rawHost);

  if (!hostname) {
    return { valid: false, hostname: '', error: 'Informe um domínio ou subdomínio válido.' };
  }

  if (hostname === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    return { valid: false, hostname, error: 'Não é permitido cadastrar localhost ou endereços IP.' };
  }

  if (
    hostname === 'doctte.com' ||
    hostname === 'doctte.com.br' ||
    hostname.endsWith('.doctte.com') ||
    hostname.endsWith('.doctte.com.br')
  ) {
    return { valid: false, hostname, error: 'Domínios da plataforma Doctte são reservados.' };
  }

  const domainRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
  if (!domainRegex.test(hostname) || hostname.length > 253) {
    return { valid: false, hostname, error: 'Formato de domínio inválido. Exemplo: crm.suaclinica.com.br' };
  }

  return { valid: true, hostname, error: null };
}

const VERCEL_DNS_IP_PREFIXES = Object.freeze(['76.76.21.', '64.29.17.', '216.198.79.', '66.33.60.']);

/**
 * Valida se o valor de um CNAME aponta para a infraestrutura DNS da Vercel
 * (legado cname.vercel-dns.com ou alvos específicos por projeto *.vercel-dns-XXX.com).
 */
export function isAcceptedVercelCname(rawCname, expectedCname = 'cname.vercel-dns.com') {
  const normalized = String(rawCname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!normalized) return false;
  const cleanExpected = String(expectedCname || '').trim().toLowerCase().replace(/\.$/, '');
  if (cleanExpected && normalized === cleanExpected) return true;
  return /^[a-z0-9-]+\.vercel-dns(?:-\d+)?\.com$/.test(normalized);
}

/**
 * Valida se um IPv4 retornado em registro A pertence à borda Anycast da Vercel.
 */
export function isAcceptedVercelIp(rawIp) {
  const normalized = String(rawIp || '').trim();
  if (!normalized) return false;
  return VERCEL_DNS_IP_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/**
 * Identifica se o hostname atual pertence aos domínios oficiais da plataforma Doctte ou ambiente local.
 */
export function isOfficialDoctteHost(rawHost) {
  const hostname = normalizeHostname(rawHost);
  if (!hostname) return true;
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('192.168.') ||
    hostname.endsWith('.local')
  ) {
    return true;
  }
  return (
    hostname === 'doctte.com' ||
    hostname === 'doctte.com.br' ||
    hostname.endsWith('.doctte.com') ||
    hostname.endsWith('.doctte.com.br')
  );
}

/**
 * Resolve qual logo deve ser exibida respeitando a governança por unidade.
 * @param {object} params
 * @param {object} params.branding Branding da Holding
 * @param {string|null} [params.clinicLogoUrl] Logo individual da clínica no CRM
 * @param {'inherit_with_unit_logo'|'force_network_logo'|'independent'} [params.overrideMode]
 * @param {'light'|'dark'} [params.variant]
 */
export function resolveEffectiveBrandLogo({
  branding,
  clinicLogoUrl = null,
  overrideMode = null,
  variant = 'light',
} = {}) {
  const mode = overrideMode || branding?.branding_override_mode || 'inherit_with_unit_logo';
  const isWhitelabel = Boolean(branding?.is_whitelabel);

  if (!isWhitelabel || mode === 'independent') {
    return clinicLogoUrl || null;
  }

  const networkLogo =
    variant === 'dark'
      ? branding?.logo_dark_url || branding?.logo_light_url || null
      : branding?.logo_light_url || branding?.logo_dark_url || null;

  if (mode === 'force_network_logo') {
    return networkLogo || clinicLogoUrl || null;
  }

  // inherit_with_unit_logo: prioriza logo da unidade se existir; fallback para logo da rede
  return clinicLogoUrl || networkLogo || null;
}

/**
 * Aplica variáveis CSS e metadados do documento (título, favicon e theme-color).
 */
export function applyBrandToDocument(branding, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.documentElement) return;

  const vars = buildBrandCssVariables(branding);
  const rootStyle = doc.documentElement.style;
  Object.entries(vars).forEach(([key, value]) => {
    rootStyle.setProperty(key, value);
  });

  if (branding?.brand_name) {
    const suffix = branding.app_scope === 'business' ? 'Gestão Corporativa' : 'Gestão Clínica';
    doc.title = branding.is_whitelabel
      ? `${branding.brand_name} — ${suffix}`
      : branding.app_scope === 'business'
        ? 'Business Doctte — Suite de Gestão Corporativa Multi-Clínica'
        : 'Doctte';
  }

  const themeMeta = doc.querySelector('meta[name="theme-color"]');
  if (themeMeta && vars['--accent-primary']) {
    themeMeta.setAttribute('content', vars['--accent-primary']);
  }

  const appleTitle = doc.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) {
    appleTitle.setAttribute('content', branding?.short_name || branding?.brand_name || 'Doctte');
  }

  let iconLink = doc.querySelector('link[rel="icon"]');
  if (!iconLink) {
    iconLink = doc.createElement('link');
    iconLink.setAttribute('rel', 'icon');
    doc.head.appendChild(iconLink);
  }
  const targetFavicon =
    branding?.is_whitelabel && branding?.favicon_url
      ? branding.favicon_url
      : '/favicon.png';
  iconLink.setAttribute('href', targetFavicon);
  iconLink.setAttribute('type', targetFavicon.endsWith('.svg') ? 'image/svg+xml' : 'image/png');
}
