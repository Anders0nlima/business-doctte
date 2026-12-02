/**
 * Pure helpers for Business Doctte session lifecycle, login error localization,
 * and UI state/draft persistence across tab switches and reloads.
 */

export const WHITELABEL_DRAFT_STORAGE_PREFIX = 'business_doctte_wl_draft_v1:';

const REDUNDANT_SESSION_EVENTS = new Set([
  'INITIAL_SESSION',
  'SIGNED_IN',
  'TOKEN_REFRESHED',
  'USER_UPDATED',
]);

/**
 * Determines whether an incoming Supabase Auth event should trigger full
 * organization/asset hydration. Prevents unmounting or reloading the app
 * when returning focus to a browser tab triggers `SIGNED_IN` / `TOKEN_REFRESHED`
 * for the same authenticated user.
 *
 * @param {Object} params
 * @param {string} [params.event]
 * @param {string|null} [params.sessionUserId]
 * @param {string|null} [params.activeUserId]
 * @param {boolean} [params.isAuthReady]
 * @param {boolean} [params.isHydrating]
 * @returns {boolean}
 */
export function shouldRehydrateSession({
  event,
  sessionUserId = null,
  activeUserId = null,
  isAuthReady = false,
  isHydrating = false,
} = {}) {
  if (event === 'SIGNED_OUT') {
    return true;
  }

  if (!sessionUserId) {
    if (isAuthReady && activeUserId === null) {
      return false;
    }
    return true;
  }

  if (isHydrating) {
    return false;
  }

  if (
    REDUNDANT_SESSION_EVENTS.has(event) &&
    isAuthReady &&
    activeUserId === sessionUserId
  ) {
    return false;
  }

  return true;
}

/**
 * Translates common Supabase Auth error strings into user-facing Portuguese copy.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function translateAuthErrorMessage(error) {
  const raw =
    typeof error === 'string'
      ? error
      : error?.message || error?.error_description || '';
  const lower = String(raw).toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos. Verifique suas credenciais.';
  }
  if (lower.includes('email not confirmed')) {
    return 'E-mail ainda não confirmado. Verifique sua caixa de entrada.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já possui cadastro. Faça login ou recupere sua senha.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'Escolha uma senha diferente da senha atual.';
  }
  return raw || 'Falha na autenticação. Tente novamente.';
}

/**
 * Resolves a valid tab key from query params, falling back to the first tab.
 *
 * @param {string|null|undefined} rawTab
 * @param {string[]} validTabIds
 * @returns {string}
 */
export function resolveWhitelabelTabKey(rawTab, validTabIds = []) {
  if (!Array.isArray(validTabIds) || validTabIds.length === 0) {
    return 'identity';
  }
  const normalized = String(rawTab || '').trim();
  return validTabIds.includes(normalized) ? normalized : validTabIds[0];
}

function getDefaultSessionStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage || null;
  } catch {
    return null;
  }
}

/**
 * Reads an unsaved White-Label draft for a business organization from sessionStorage.
 *
 * @param {string|null|undefined} businessId
 * @param {Storage|null} [storage]
 * @returns {Record<string, unknown>|null}
 */
export function readUnsavedWhitelabelDraft(businessId, storage = getDefaultSessionStorage()) {
  if (!businessId || !storage) return null;
  try {
    const raw = storage.getItem(`${WHITELABEL_DRAFT_STORAGE_PREFIX}${businessId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Persists or clears unsaved White-Label draft state in sessionStorage.
 *
 * @param {string|null|undefined} businessId
 * @param {Record<string, unknown>|null} draft
 * @param {boolean} isDirty
 * @param {Storage|null} [storage]
 */
export function syncUnsavedWhitelabelDraft(
  businessId,
  draft,
  isDirty,
  storage = getDefaultSessionStorage()
) {
  if (!businessId || !storage) return;
  const key = `${WHITELABEL_DRAFT_STORAGE_PREFIX}${businessId}`;
  try {
    if (isDirty && draft && typeof draft === 'object') {
      storage.setItem(key, JSON.stringify(draft));
    } else {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage quota / privacy mode restrictions
  }
}
