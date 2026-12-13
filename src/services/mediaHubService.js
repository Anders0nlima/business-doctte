import { supabase } from '../lib/supabase';
import { aggregateMetricsByCampaign } from '../utils/mediaHubHelpers';

async function invokeCotapubliGateway(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke('cotapubli-sync-gateway', {
    body: { action, ...payload },
  });

  if (error) {
    throw new Error(error.message || 'Falha ao comunicar com gateway Cotapubli.');
  }
  if (data?.success === false) {
    throw new Error(data.error || 'Operação recusada pelo gateway Cotapubli.');
  }
  return data;
}

export const mediaHubService = {
  async fetchMediaHubBundle(businessId) {
    if (!businessId) throw new Error('Organização não selecionada.');

    const [adConfigRes, assetsRes, walletRes, ledgerRes] = await Promise.all([
      supabase
        .from('business_ad_configs')
        .select('*')
        .eq('business_id', businessId)
        .maybeSingle(),
      supabase
        .from('business_clinic_assets')
        .select('id, clinic_id, alias_name, connection_status, clinic:clinics(id, name, address)')
        .eq('business_id', businessId)
        .eq('connection_status', 'active'),
      supabase
        .from('business_pool_wallets')
        .select('*')
        .eq('business_id', businessId)
        .maybeSingle(),
      supabase
        .from('business_credit_ledger')
        .select('*')
        .eq('business_id', businessId)
        .eq('entry_type', 'cotapubli_tv_credit')
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    if (adConfigRes.error) throw adConfigRes.error;
    if (assetsRes.error) throw assetsRes.error;

    const clinicIds = (assetsRes.data || []).map((a) => a.clinic_id).filter(Boolean);

    const [tvDevicesRes, clinicSettingsRes, campaignsRes] = await Promise.all([
      clinicIds.length > 0
        ? supabase
            .from('floor_tv_devices')
            .select('id, clinic_id, device_name, is_paired')
            .in('clinic_id', clinicIds)
            .eq('is_paired', true)
        : Promise.resolve({ data: [], error: null }),
      clinicIds.length > 0
        ? supabase
            .from('clinic_ad_settings')
            .select('*')
            .in('clinic_id', clinicIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('doctte_ad_campaigns')
        .select('*')
        .eq('placement_channel', 'clinic_tv')
        .order('created_at', { ascending: false })
        .limit(60),
    ]);

    if (campaignsRes.error) throw campaignsRes.error;

    const tvDevicesByClinic = {};
    for (const dev of tvDevicesRes.data || []) {
      tvDevicesByClinic[dev.clinic_id] = (tvDevicesByClinic[dev.clinic_id] || 0) + 1;
    }

    const clinicSettingsMap = {};
    for (const st of clinicSettingsRes.data || []) {
      clinicSettingsMap[st.clinic_id] = st;
    }

    const clinics = (assetsRes.data || []).map((row) => ({
      clinicId: row.clinic_id,
      displayName: row.alias_name || row.clinic?.name || 'Unidade Conectada',
      pairedTvCount: tvDevicesByClinic[row.clinic_id] || 0,
      localSettings: clinicSettingsMap[row.clinic_id] || {
        tv_ads_enabled: true,
        mix_ratio_own_to_ad: 1,
      },
    }));

    const campaigns = campaignsRes.data || [];
    const campaignIds = campaigns.map((c) => c.id);

    let eventsRows = [];
    if (campaignIds.length > 0) {
      const { data: evData } = await supabase
        .from('doctte_ad_events_daily')
        .select('campaign_id, event_date, channel, impressions, clicks, qr_scans')
        .in('campaign_id', campaignIds)
        .limit(200);
      eventsRows = evData || [];
    }

    const metricsByCampaign = aggregateMetricsByCampaign(eventsRows);

    return {
      adConfig: adConfigRes.data || {
        business_id: businessId,
        tv_monetization_enabled: false,
        tv_payout_mode: 'pool_credit',
        tv_credit_bonus_pct: 5,
        revenue_share_clinic_pct: 80,
        blocked_categories: [],
        patient_app_ad_free: false,
        terms_accepted_at: null,
        terms_accepted_by: null,
      },
      clinics,
      campaigns,
      metricsByCampaign,
      poolWallet: walletRes.data || { prepaid_balance_brl: 0 },
      tvLedger: ledgerRes.data || [],
    };
  },

  async saveBusinessAdConfig({ businessId, userId, config }) {
    const nowIso = new Date().toISOString();
    const payload = {
      business_id: businessId,
      tv_monetization_enabled: Boolean(config.tv_monetization_enabled),
      tv_payout_mode: config.tv_payout_mode === 'bank_payout' ? 'bank_payout' : 'pool_credit',
      blocked_categories: Array.isArray(config.blocked_categories) ? config.blocked_categories : [],
      terms_accepted_at: config.terms_accepted_at || (config.tv_monetization_enabled ? nowIso : null),
      terms_accepted_by: config.terms_accepted_by || (config.tv_monetization_enabled ? userId : null),
      updated_at: nowIso,
    };

    const { data, error } = await supabase
      .from('business_ad_configs')
      .upsert(payload, { onConflict: 'business_id' })
      .select('*')
      .single();

    if (error) throw error;

    let syncWarning = null;
    try {
      await invokeCotapubliGateway('publish_clinic_inventory', { businessId });
    } catch (syncErr) {
      syncWarning = syncErr?.message || 'Alterações salvas localmente; sincronização com Cotapubli pendente.';
    }

    return { config: data, syncWarning };
  },

  async publishClinicInventory(businessId) {
    return invokeCotapubliGateway('publish_clinic_inventory', { businessId });
  },

  async moderateTvCampaign({ businessId, campaignId, decision, reason = null }) {
    return invokeCotapubliGateway('moderate_tv_campaign', {
      businessId,
      campaignId,
      decision,
      reason,
    });
  },
};
