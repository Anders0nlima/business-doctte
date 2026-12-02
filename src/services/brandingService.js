import { supabase } from '../lib/supabase';
import { validateCustomHostname } from '../utils/brandingThemeHelpers';

/**
 * Serviço de White-Label, Domínios Customizados, Storage e Publicação (Business Doctte).
 */
export const brandingService = {
  async getPublicBrandingByHost(hostname, scope = 'business') {
    if (!hostname) return { is_whitelabel: false };
    const { data, error } = await supabase.rpc('get_public_branding_by_host', {
      p_hostname: hostname,
      p_scope: scope,
    });
    if (error) {
      console.warn('[brandingService] Erro em get_public_branding_by_host:', error.message);
      return { is_whitelabel: false };
    }
    return data || { is_whitelabel: false };
  },

  async resolvePreviewToken(token) {
    if (!token) return { is_whitelabel: false };
    const { data, error } = await supabase.rpc('resolve_whitelabel_preview_token', {
      p_token: token,
    });
    if (error) {
      console.warn('[brandingService] Erro em resolve_whitelabel_preview_token:', error.message);
      return { is_whitelabel: false };
    }
    return data || { is_whitelabel: false };
  },

  async getWhitelabelConfig(businessId) {
    if (!businessId) {
      return { entitlements: null, branding: null, domains: [] };
    }

    const [entRes, brandRes, domRes] = await Promise.all([
      supabase
        .from('business_entitlements')
        .select('*')
        .eq('business_id', businessId)
        .maybeSingle(),
      supabase
        .from('business_brandings')
        .select('*')
        .eq('business_id', businessId)
        .maybeSingle(),
      supabase
        .from('business_domains')
        .select('*')
        .eq('business_id', businessId)
        .order('app_scope', { ascending: true })
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: true }),
    ]);

    if (entRes.error) throw entRes.error;
    if (brandRes.error) throw brandRes.error;
    if (domRes.error) throw domRes.error;

    return {
      entitlements: entRes.data || null,
      branding: brandRes.data || null,
      domains: domRes.data || [],
    };
  },

  async saveBrandingDraft(businessId, draftPatch) {
    if (!businessId) throw new Error('Organização não selecionada.');
    const { data: { user } } = await supabase.auth.getUser();

    const allowedKeys = [
      'brand_name',
      'short_name',
      'tagline',
      'logo_light_url',
      'logo_dark_url',
      'favicon_url',
      'pwa_icon_192_url',
      'pwa_icon_512_url',
      'color_mode',
      'primary_color',
      'secondary_color',
      'header_style',
      'login_bg_mode',
      'login_bg_custom_url',
      'login_hero_title',
      'login_hero_subtitle',
      'allow_public_signup',
      'powered_by_visible',
      'support_mode',
      'support_whatsapp',
      'support_email',
      'support_url',
      'terms_url',
      'privacy_url',
      'email_sender_name',
      'email_reply_to',
      'pdf_footer_text',
      'patient_invite_code',
      'patient_restrict_directory',
      'patient_allow_mode_switch',
    ];

    const payload = { updated_by: user?.id || null };
    allowedKeys.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(draftPatch, key)) {
        if (key === 'patient_invite_code') {
          const cleanCode = String(draftPatch[key] || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
            .slice(0, 24);
          payload[key] = cleanCode || null;
        } else {
          payload[key] = draftPatch[key];
        }
      }
    });

    const { data, error } = await supabase
      .from('business_brandings')
      .update(payload)
      .eq('business_id', businessId)
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505' && String(error.message || '').includes('patient_invite_code')) {
        throw new Error('Este código de convite já está sendo utilizado por outra rede.');
      }
      if (
        (error.code === 'PGRST204' || error.code === '42703') &&
        String(error.message || '').includes('color_mode')
      ) {
        throw new Error(
          'A coluna color_mode ainda não existe no Supabase. Aplique a migration 20261202000001_whitelabel_color_mode_secondary_buttons.sql.'
        );
      }
      throw error;
    }
    return data;
  },

  async publishBranding(businessId) {
    if (!businessId) throw new Error('Organização não selecionada.');
    const { data, error } = await supabase.rpc('publish_business_branding', {
      p_business_id: businessId,
    });
    if (error) throw error;
    if (data && data.success === false) {
      throw new Error(data.error || 'Falha ao publicar alterações.');
    }
    return data;
  },

  async createPreviewToken(businessId) {
    if (!businessId) throw new Error('Organização não selecionada.');
    const { data, error } = await supabase.rpc('create_whitelabel_preview_token', {
      p_business_id: businessId,
    });
    if (error) throw error;
    if (data && data.success === false) {
      throw new Error(data.error || 'Falha ao gerar token de pré-visualização.');
    }
    return data;
  },

  async uploadBrandAsset({ businessId, slot, fileOrBlob, extension = 'png', contentType = 'image/png' }) {
    if (!businessId || !slot || !fileOrBlob) {
      throw new Error('Parâmetros inválidos para upload de imagem.');
    }

    const safeExt = String(extension).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
    const path = `${businessId}/${slot}-${Date.now()}.${safeExt}`;

    const { error: uploadError } = await supabase.storage
      .from('branding-assets')
      .upload(path, fileOrBlob, {
        upsert: true,
        cacheControl: '31536000',
        contentType: fileOrBlob.type || contentType,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from('branding-assets').getPublicUrl(path);
    return data?.publicUrl;
  },

  async addCustomDomain({ businessId, hostname, appScope = 'crm', isPrimary = true }) {
    const check = validateCustomHostname(hostname);
    if (!check.valid) {
      throw new Error(check.error);
    }

    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('business_domains')
      .insert({
        business_id: businessId,
        hostname: check.hostname,
        app_scope: appScope,
        is_primary: Boolean(isPrimary),
        created_by: user?.id || null,
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error('Este domínio já está cadastrado em outra organização.');
      }
      throw error;
    }
    return data;
  },

  async setPrimaryDomain(domainId) {
    const { data, error } = await supabase
      .from('business_domains')
      .update({ is_primary: true })
      .eq('id', domainId)
      .select('*')
      .single();

    if (error) throw error;
    return data;
  },

  async deleteCustomDomain(domainId) {
    const { data, error } = await supabase.functions.invoke('verify-domain-dns', {
      body: { action: 'remove', domainId },
    });

    if (error) {
      const isTransportFallback =
        error.name === 'FunctionsFetchError' || error.name === 'FunctionsRelayError';
      if (!isTransportFallback) {
        throw error;
      }

      const { error: fallbackError } = await supabase
        .from('business_domains')
        .delete()
        .eq('id', domainId);

      if (fallbackError) throw fallbackError;
      return true;
    }

    if (data && data.success === false) {
      throw new Error(data.error || 'Falha ao remover domínio.');
    }
    return data || true;
  },

  async verifyDomainDns(domainId) {
    const { data, error } = await supabase.functions.invoke('verify-domain-dns', {
      body: { domainId },
    });

    if (error) throw error;
    if (data && data.success === false) {
      throw new Error(data.error || 'Falha na verificação de DNS.');
    }
    return data;
  },

  async updateClinicBrandingGovernance({ assetId, useNetworkBranding, brandingOverrideMode }) {
    const { data, error } = await supabase
      .from('business_clinic_assets')
      .update({
        use_network_branding: Boolean(useNetworkBranding),
        branding_override_mode: brandingOverrideMode,
      })
      .eq('id', assetId)
      .select('id, use_network_branding, branding_override_mode')
      .single();

    if (error) throw error;
    return data;
  },

  async getConnectedClinicBookingProfiles(clinicIds = []) {
    const cleanIds = Array.isArray(clinicIds) ? clinicIds.filter(Boolean) : [];
    if (cleanIds.length === 0) return [];

    const { data, error } = await supabase
      .from('clinic_public_profiles')
      .select('clinic_id, slug, status, is_public, online_booking_enabled')
      .in('clinic_id', cleanIds);

    if (error) {
      throw new Error(error.message || 'Erro ao consultar perfis públicos das unidades.');
    }
    return data || [];
  },
};
