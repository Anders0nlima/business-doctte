import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    storageKey: 'doctte_business_auth_token',
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const CRM_APP_URL = import.meta.env.VITE_CRM_APP_URL || 'https://app.doctte.com';

/**
 * Retorna deep link seguro para abrir uma clínica diretamente no CRM Doctte (ou domínio customizado)
 * @param {string} clinicId 
 * @param {string} [customOrigin]
 * @returns {string}
 */
export function getCrmDeepLink(clinicId, customOrigin = null) {
  const baseUrl = (customOrigin || CRM_APP_URL).replace(/\/+$/, '');
  if (!clinicId) return baseUrl;
  return `${baseUrl}?switch_clinic=${encodeURIComponent(clinicId)}`;
}
