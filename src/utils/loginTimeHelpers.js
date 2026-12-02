/**
 * Business Doctte - Helpers puros de atmosfera temporal, sazonalidade e atalho de login.
 * 100% livre de efeitos colaterais para testes unitários via node:test.
 */

export const DEFAULT_DOCTTE_LIGHT_LOGO = '/doctte-logo-light.png';
export const DEFAULT_DOCTTE_DARK_LOGO = '/doctte-logo-dark.png';

export const TIME_PERIODS = {
  MORNING: 'morning',
  AFTERNOON: 'afternoon',
  NIGHT: 'night',
};

export const LOGIN_SEASONS = {
  DEFAULT: 'default',
  CHRISTMAS: 'christmas',
};

export const LOGIN_BACKGROUND_IMAGES = {
  [LOGIN_SEASONS.DEFAULT]: {
    [TIME_PERIODS.MORNING]: '/login-morning.png',
    [TIME_PERIODS.AFTERNOON]: '/login-afternoon.png',
    [TIME_PERIODS.NIGHT]: '/login-night.png',
  },
  [LOGIN_SEASONS.CHRISTMAS]: {
    [TIME_PERIODS.MORNING]: '/login-morning-christmas.jpg',
    [TIME_PERIODS.AFTERNOON]: '/login-afternoon-christmas.jpg',
    [TIME_PERIODS.NIGHT]: '/login-night-christmas.jpg',
  },
};

const PERIOD_GREETING_BASE = {
  [TIME_PERIODS.MORNING]: {
    period: TIME_PERIODS.MORNING,
    greeting: 'Bom dia',
    salutation: 'Bom dia!',
    heroTitle: 'Toda grande rede começa com boa gestão.',
    heroSubtitle: 'Bom dia. Acesse sua conta corporativa e continue crescendo.',
    isNight: false,
    iconName: 'Sunrise',
  },
  [TIME_PERIODS.AFTERNOON]: {
    period: TIME_PERIODS.AFTERNOON,
    greeting: 'Boa tarde',
    salutation: 'Boa tarde!',
    heroTitle: 'Decisões ágeis e visão em tempo real.',
    heroSubtitle: 'Boa tarde. Acesse sua conta corporativa e continue crescendo.',
    isNight: false,
    iconName: 'Sun',
  },
  [TIME_PERIODS.NIGHT]: {
    period: TIME_PERIODS.NIGHT,
    greeting: 'Boa noite',
    salutation: 'Boa noite!',
    heroTitle: 'Feche o seu dia com clareza nos números.',
    heroSubtitle: 'Boa noite. Acesse sua conta corporativa e continue crescendo.',
    isNight: true,
    iconName: 'Moon',
  },
};

/**
 * Verifica se a data está na janela sazonal de Natal (01/12 a 06/01 inclusive).
 *
 * @param {Date} [date]
 * @returns {boolean}
 */
export function isChristmasSeason(date = new Date()) {
  const target = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const month = target.getMonth() + 1;
  const day = target.getDate();
  return month === 12 || (month === 1 && day <= 6);
}

/**
 * Resolve a temporada ativa dos fundos de login ('christmas' | 'default').
 *
 * @param {Date} [date]
 * @param {string} [seasonOverride]
 * @returns {'christmas'|'default'}
 */
export function resolveLoginSeason(date = new Date(), seasonOverride) {
  const normalized = typeof seasonOverride === 'string' ? seasonOverride.trim().toLowerCase() : '';
  if (normalized === LOGIN_SEASONS.CHRISTMAS || normalized === 'natal') {
    return LOGIN_SEASONS.CHRISTMAS;
  }
  if (normalized === LOGIN_SEASONS.DEFAULT || normalized === 'normal') {
    return LOGIN_SEASONS.DEFAULT;
  }
  return isChristmasSeason(date) ? LOGIN_SEASONS.CHRISTMAS : LOGIN_SEASONS.DEFAULT;
}

/**
 * Lista as URLs de fundo para a temporada ativa.
 *
 * @param {Date} [date]
 * @param {string} [seasonOverride]
 * @returns {string[]}
 */
export function getLoginBackgroundPreloadUrls(date = new Date(), seasonOverride) {
  const season = resolveLoginSeason(date, seasonOverride);
  return Object.values(LOGIN_BACKGROUND_IMAGES[season] || LOGIN_BACKGROUND_IMAGES[LOGIN_SEASONS.DEFAULT]);
}

/**
 * Resolve o período do dia ('morning' | 'afternoon' | 'night') com base na hora (0-23).
 *
 * @param {Date|number} [dateOrHour]
 * @returns {'morning'|'afternoon'|'night'}
 */
export function resolvePeriodOfDay(dateOrHour = new Date()) {
  const hour = typeof dateOrHour === 'number'
    ? dateOrHour
    : (dateOrHour instanceof Date ? dateOrHour.getHours() : new Date().getHours());

  if (hour >= 5 && hour < 12) {
    return TIME_PERIODS.MORNING;
  }
  if (hour >= 12 && hour < 18) {
    return TIME_PERIODS.AFTERNOON;
  }
  return TIME_PERIODS.NIGHT;
}

/**
 * Retorna saudação, copy executiva, modo claro/escuro e imagem de fundo para a tela de login.
 *
 * @param {Date|number|string} [input]
 * @param {{ date?: Date, season?: string }} [options]
 * @returns {object}
 */
export function getLoginTimeGreeting(input = new Date(), options = {}) {
  const period = (input === TIME_PERIODS.MORNING || input === TIME_PERIODS.AFTERNOON || input === TIME_PERIODS.NIGHT)
    ? input
    : resolvePeriodOfDay(input);

  const referenceDate = input instanceof Date
    ? input
    : (options?.date instanceof Date ? options.date : new Date());

  const season = resolveLoginSeason(referenceDate, options?.season);
  const base = PERIOD_GREETING_BASE[period] || PERIOD_GREETING_BASE[TIME_PERIODS.NIGHT];
  const bgImage = LOGIN_BACKGROUND_IMAGES[season]?.[base.period]
    || LOGIN_BACKGROUND_IMAGES[LOGIN_SEASONS.DEFAULT][base.period];

  return {
    ...base,
    bgImage,
    season,
    isChristmas: season === LOGIN_SEASONS.CHRISTMAS,
  };
}

/**
 * Resolve o logotipo exibido na tela de login conforme white-label e contraste de superfície.
 *
 * @param {object} [branding]
 * @param {boolean} [isWhitelabel]
 * @param {'light'|'dark'} [surface]
 * @returns {string|null}
 */
export function resolveLoginLogoUrl(branding, isWhitelabel = false, surface = 'light') {
  if (isWhitelabel) {
    if (surface === 'dark') {
      return branding?.logo_dark_url || branding?.logo_light_url || null;
    }
    return branding?.logo_light_url || branding?.logo_dark_url || null;
  }
  return surface === 'dark' ? DEFAULT_DOCTTE_DARK_LOGO : DEFAULT_DOCTTE_LIGHT_LOGO;
}

function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Gera documento HTML leve para o botão "Baixar atalho de acesso rápido".
 *
 * @param {string} origin
 * @param {string} title
 * @returns {{ filename: string, content: string }}
 */
export function buildLoginShortcutDocument(origin, title = 'Business Doctte') {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const shortcutUrl = escapeHtmlAttr(`${cleanOrigin}/login`);
  const safeTitle = escapeHtmlAttr(title);
  const safeFilePrefix = String(title).replace(/[\\/:*?"<>|]/g, '').trim() || 'Business Doctte';

  const content = [
    '<!doctype html>',
    '<html lang="pt-BR">',
    '<head>',
    '  <meta charset="utf-8" />',
    `  <meta http-equiv="refresh" content="0; url=${shortcutUrl}" />`,
    `  <title>${safeTitle}</title>`,
    '</head>',
    '<body>',
    `  <p><a href="${shortcutUrl}">Abrir ${safeTitle}</a></p>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');

  return {
    filename: `${safeFilePrefix} - Atalho.html`,
    content,
  };
}

/**
 * Retorna títulos, subtítulos e rótulo do botão por modo de autenticação.
 *
 * @param {'login'|'signup'|'forgot'|'recovery'} mode
 * @param {boolean} isWhitelabelLogin
 * @returns {{ title: string, subtitle: string, submitLabel: string }}
 */
export function getLoginFormCopy(mode, isWhitelabelLogin = false) {
  const map = {
    login: {
      title: 'Acesse sua conta',
      subtitle: isWhitelabelLogin
        ? 'Utilize seu e-mail corporativo e senha de acesso.'
        : 'Utilize o mesmo e-mail e senha cadastrados no CRM Doctte.',
      submitLabel: 'Entrar na Suite',
    },
    signup: {
      title: 'Criar Conta Executiva',
      subtitle: 'Cadastre um acesso corporativo para gerenciar suas clínicas.',
      submitLabel: 'Criar Conta',
    },
    forgot: {
      title: 'Recuperar Senha',
      subtitle: 'Informe seu e-mail para receber o link de redefinição.',
      submitLabel: 'Enviar link de recuperação',
    },
    recovery: {
      title: 'Definir Nova Senha',
      subtitle: 'Escolha uma nova senha com pelo menos 6 caracteres.',
      submitLabel: 'Salvar nova senha',
    },
  };
  return map[mode] || map.login;
}

/**
 * Valida senha mínima (6 caracteres) e confirmação idêntica para cadastro e redefinição.
 *
 * @param {string} password
 * @param {string} confirmPassword
 * @param {boolean} [isRecovery]
 * @returns {string|null} Mensagem de erro ou null se válido
 */
export function validatePasswordConfirmation(password, confirmPassword, isRecovery = false) {
  if (!password || password.length < 6) {
    return isRecovery
      ? 'A nova senha deve ter pelo menos 6 caracteres.'
      : 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (password !== confirmPassword) {
    return 'A confirmação da senha não confere.';
  }
  return null;
}
