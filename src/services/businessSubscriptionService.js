/**
 * @file src/services/businessSubscriptionService.js
 * Serviço central de assinaturas corporativas da Holding, gestão financeira de unidades,
 * Pool de Créditos Pix e Fatura Única em Lote via Supabase & Edge Function subscription-gateway.
 */

import { supabase } from '../lib/supabase';

function isMissingSchemaError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    /does not exist|Could not find the|column .* of relation/i.test(msg)
  );
}

async function invokeGateway(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke('subscription-gateway', {
    body: {
      action,
      originScope: 'business',
      ...payload,
    },
  });

  if (error) {
    throw new Error(error.message || 'Falha ao comunicar com o gateway de pagamentos.');
  }
  if (data && data.error) {
    throw new Error(data.error);
  }
  return data;
}

export const businessSubscriptionService = {
  async fetchHoldingBillingBundle(businessId) {
    if (!businessId) return null;

    let schemaPendingMigration = false;

    const [subRes, entRes, walletRes, ledgerRes, assetsRes, holdingInvRes, pmRes] = await Promise.all([
      supabase.from('business_subscriptions').select('*').eq('business_id', businessId).maybeSingle(),
      supabase.from('business_entitlements').select('*').eq('business_id', businessId).maybeSingle(),
      supabase.from('business_pool_wallets').select('*').eq('business_id', businessId).maybeSingle(),
      supabase
        .from('business_credit_ledger')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(30),
      supabase.rpc('get_business_clinic_assets', { p_business_id: businessId }),
      supabase
        .from('invoices')
        .select('*, invoice_items!invoice_items_invoice_id_fkey(*)')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('payment_methods')
        .select('*')
        .eq('business_id', businessId)
        .order('is_default', { ascending: false }),
    ]);

    if (
      isMissingSchemaError(subRes.error) ||
      isMissingSchemaError(walletRes.error) ||
      isMissingSchemaError(assetsRes.error)
    ) {
      schemaPendingMigration = true;
    }

    let normalizedAssets = [];
    if (!assetsRes.error && Array.isArray(assetsRes.data)) {
      normalizedAssets = assetsRes.data
        .filter((row) => row.connection_status !== 'revoked')
        .sort((a, b) => new Date(b.linked_at || 0) - new Date(a.linked_at || 0))
        .map((row) => ({
          ...row,
          clinic: row.clinics || {},
        }));
    } else if (assetsRes.error || schemaPendingMigration) {
      const fallbackAssets = await supabase
        .from('business_clinic_assets')
        .select(`
          id, business_id, clinic_id, alias_name, region_group, connection_status, access_level,
          billing_management_status, billing_payer_mode, billing_approved_at,
          pool_fallback_enabled, pool_monthly_allowance_brl, linked_at,
          clinics:clinic_id ( id, name, short_code, email, cnpj )
        `)
        .eq('business_id', businessId)
        .neq('connection_status', 'revoked')
        .order('linked_at', { ascending: false });

      normalizedAssets = (fallbackAssets.data || []).map((row) => ({
        ...row,
        billing_management_status: row.billing_management_status || 'none',
        billing_payer_mode: row.billing_payer_mode || 'clinic_self',
        pool_fallback_enabled: Boolean(row.pool_fallback_enabled),
        clinic: row.clinics || {},
      }));
    }

    const activeClinicIds = normalizedAssets
      .filter((a) => a.connection_status === 'active')
      .map((a) => a.clinic_id)
      .filter(Boolean);

    const managedClinicIds = normalizedAssets
      .filter((a) => a.connection_status === 'active' && a.billing_management_status === 'managed_by_holding')
      .map((a) => a.clinic_id)
      .filter(Boolean);

    let unitSubs = [];
    let unitSpendCaps = [];
    let unitInvoices = [];
    let unitPaymentMethods = [];

    if (activeClinicIds.length > 0) {
      const [subsQuery, capsQuery, invQuery, unitPmQuery] = await Promise.all([
        supabase
          .from('subscriptions')
          .select('*')
          .in('clinic_id', activeClinicIds),
        supabase
          .from('spend_caps')
          .select('*')
          .in('clinic_id', activeClinicIds),
        managedClinicIds.length > 0
          ? supabase
              .from('invoices')
              .select('*, invoice_items!invoice_items_invoice_id_fkey(*)')
              .in('clinic_id', managedClinicIds)
              .order('created_at', { ascending: false })
              .limit(80)
          : Promise.resolve({ data: [] }),
        managedClinicIds.length > 0
          ? supabase
              .from('payment_methods')
              .select('*')
              .in('clinic_id', managedClinicIds)
              .is('business_id', null)
              .order('is_default', { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);

      unitSubs = subsQuery.data || [];
      unitSpendCaps = capsQuery.data || [];
      unitInvoices = invQuery.data || [];
      unitPaymentMethods = unitPmQuery.data || [];
    }

    const paymentMethodsByClinic = {};
    for (const pm of unitPaymentMethods) {
      if (!pm?.clinic_id) continue;
      if (!paymentMethodsByClinic[pm.clinic_id]) paymentMethodsByClinic[pm.clinic_id] = [];
      paymentMethodsByClinic[pm.clinic_id].push(pm);
    }

    const subscriptionsByClinic = {};
    for (const sub of unitSubs) {
      if (sub?.clinic_id) subscriptionsByClinic[sub.clinic_id] = sub;
    }

    const spendCapsByClinic = {};
    for (const cap of unitSpendCaps) {
      if (cap?.clinic_id) spendCapsByClinic[cap.clinic_id] = cap;
    }

    const assetNameMap = {};
    for (const asset of normalizedAssets) {
      assetNameMap[asset.clinic_id] = asset.alias_name || asset.clinic?.name || 'Unidade';
    }

    const invoicesByClinic = {};
    for (const inv of unitInvoices) {
      if (!inv?.clinic_id) continue;
      if (!invoicesByClinic[inv.clinic_id]) invoicesByClinic[inv.clinic_id] = [];
      invoicesByClinic[inv.clinic_id].push({
        ...inv,
        unit_name: assetNameMap[inv.clinic_id] || 'Unidade',
      });
    }

    const holdingInvoices = (holdingInvRes.data || []).map((inv) => ({
      ...inv,
      unit_name: inv.clinic_id ? assetNameMap[inv.clinic_id] || 'Unidade' : 'Holding Corporativa',
    }));

    const allInvoices = [...holdingInvoices, ...unitInvoices.map((inv) => ({
      ...inv,
      unit_name: assetNameMap[inv.clinic_id] || 'Unidade',
    }))].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return {
      schemaPendingMigration,
      subscription: subRes.data || { business_id: businessId, plan_tier: entRes.data?.plan_tier || 'standard', status: 'active' },
      entitlements: entRes.data || null,
      poolWallet: walletRes.data || { business_id: businessId, prepaid_balance_brl: 0, auto_topup_enabled: false },
      poolLedger: ledgerRes.data || [],
      assets: normalizedAssets,
      subscriptionsByClinic,
      spendCapsByClinic,
      invoicesByClinic,
      paymentMethodsByClinic,
      holdingInvoices,
      allInvoices,
      paymentMethods: pmRes.data || [],
    };
  },

  async getHoldingCheckoutConfig(businessId) {
    return invokeGateway('get_holding_checkout_config', { businessId });
  },

  async createHoldingCheckout(payload) {
    return invokeGateway('create_holding_checkout', payload);
  },

  async changeHoldingPlanProrata(payload) {
    return invokeGateway('change_holding_plan_prorata', payload);
  },

  async cancelHoldingSubscription({ businessId, cancelImmediately = false }) {
    return invokeGateway('cancel_holding_subscription', { businessId, cancelImmediately });
  },

  async createHoldingPoolTopup(payload) {
    return invokeGateway('create_holding_pool_topup', payload);
  },

  async createHoldingBatchCheckout(payload) {
    return invokeGateway('create_holding_batch_checkout', payload);
  },

  async checkHoldingPaymentStatus({ businessId, paymentId, invoiceId }) {
    return invokeGateway('check_holding_payment_status', { businessId, paymentId, invoiceId });
  },

  async requestClinicBillingManagement(assetId) {
    const { data, error } = await supabase.rpc('request_clinic_billing_management', {
      p_asset_id: assetId,
    });
    if (error) throw new Error(error.message);
    if (data && data.success === false) throw new Error(data.error || 'Falha na solicitação.');
    return data;
  },

  async updateHoldingUnitBillingSettings({ assetId, payerMode, poolFallbackEnabled, poolMonthlyAllowanceBrl }) {
    const { data, error } = await supabase.rpc('update_holding_unit_billing_settings', {
      p_asset_id: assetId,
      p_payer_mode: payerMode,
      p_pool_fallback_enabled: poolFallbackEnabled ?? null,
      p_pool_monthly_allowance_brl: poolMonthlyAllowanceBrl ?? null,
    });
    if (error) throw new Error(error.message);
    if (data && data.success === false) throw new Error(data.error || 'Falha ao salvar configuração financeira.');
    return data;
  },

  async updateClinicSpendCap({ clinicId, isEnabled, monthlyCapBrl, autoTopupEnabled = false, autoTopupAmountBrl = 50 }) {
    const { data, error } = await supabase.rpc('update_clinic_spend_cap', {
      p_clinic_id: clinicId,
      p_is_enabled: Boolean(isEnabled),
      p_monthly_cap_brl: Number(monthlyCapBrl || 0),
      p_auto_topup_enabled: Boolean(autoTopupEnabled),
      p_auto_topup_amount_brl: Number(autoTopupAmountBrl || 50),
    });
    if (error) throw new Error(error.message);
    if (data && data.success === false) throw new Error(data.error || 'Falha ao atualizar teto de gastos.');
    return data;
  },

  async allocatePoolToClinic({ businessId, clinicId, amountBrl, description }) {
    const { data, error } = await supabase.rpc('allocate_holding_pool_to_clinic', {
      p_business_id: businessId,
      p_clinic_id: clinicId,
      p_amount_brl: Number(amountBrl || 0),
      p_description: description || null,
    });
    if (error) throw new Error(error.message);
    if (data && data.success === false) throw new Error(data.error || 'Falha ao transferir créditos do Pool.');
    return data;
  },

  async createUnitCheckout(payload) {
    return invokeGateway('create_checkout', payload);
  },

  async createUnitPixTopup({ clinicId, businessId, amountBrl, payerEmail, payerName, payerDocument }) {
    return invokeGateway('create_pix_topup', {
      clinicId,
      businessId,
      amountBrl: Number(amountBrl || 0),
      payerEmail,
      payerName,
      payerDocument,
    });
  },

  async changeUnitPlanProrata(payload) {
    return invokeGateway('change_plan_prorata', payload);
  },

  async cancelUnitSubscription({ clinicId, businessId, cancelImmediately = false }) {
    return invokeGateway('cancel_subscription', { clinicId, businessId, cancelImmediately });
  },

  async adjustUnitSeatAddons({ businessId, clinicId, targetExtraDoctors = 0, targetExtraStaff = 0 }) {
    return invokeGateway('adjust_unit_seat_addons', {
      businessId,
      clinicId,
      targetExtraDoctors: Math.max(0, Math.floor(Number(targetExtraDoctors || 0))),
      targetExtraStaff: Math.max(0, Math.floor(Number(targetExtraStaff || 0))),
    });
  },

  async checkUnitPaymentStatus({ clinicId, businessId, paymentId, invoiceId }) {
    return invokeGateway('check_payment_status', { clinicId, businessId, paymentId, invoiceId });
  },

  async executeModalCheckout({ config, businessId, common, topupAmount, couponCode }) {
    if (config.kind === 'holding_pool') {
      return this.createHoldingPoolTopup({
        ...common,
        amountBrl: Number(topupAmount),
        payerEmail: common.email,
        payerName: common.name,
        payerDocument: common.cpf,
      });
    }
    if (config.kind === 'unit_topup') {
      return this.createUnitPixTopup({
        ...common,
        clinicId: config.clinicId,
        amountBrl: Number(topupAmount),
        payerEmail: common.email,
        payerName: common.name,
        payerDocument: common.cpf,
      });
    }
    if (config.kind === 'holding_batch') {
      return this.createHoldingBatchCheckout({ ...common, items: config.items });
    }
    if (config.kind === 'bind_holding_method') {
      return this.createHoldingCheckout({
        ...common,
        checkoutMode: 'bind_method',
        planId: config.planId,
        billingCycle: config.billingCycle,
      });
    }
    if (config.kind === 'bind_unit_method') {
      return this.createUnitCheckout({
        ...common,
        clinicId: config.clinicId,
        checkoutMode: 'bind_method',
        planId: config.planId,
        billingCycle: config.billingCycle,
      });
    }
    if (config.kind === 'holding_plan' && config.isProrataUpgrade) {
      return this.changeHoldingPlanProrata({
        businessId,
        targetPlan: config.planId,
        billingCycle: config.billingCycle,
      });
    }
    if (config.kind === 'holding_plan' || config.kind === 'holding_addon') {
      return this.createHoldingCheckout({
        ...common,
        checkoutMode: config.kind === 'holding_addon' ? 'addon' : 'subscription',
        planId: config.planId,
        addonType: config.addonType,
        billingCycle: config.billingCycle,
        couponCode: couponCode?.trim() || undefined,
      });
    }
    if (config.kind === 'pay_invoice') {
      const inv = config.invoice;
      return inv.clinic_id && !inv.business_id
        ? this.createUnitCheckout({ ...common, clinicId: inv.clinic_id, checkoutMode: 'pay_invoice', invoiceId: inv.id })
        : this.createHoldingCheckout({ ...common, checkoutMode: 'pay_invoice', invoiceId: inv.id });
    }
    if (config.kind === 'unit_checkout') {
      return config.isProrataUpgrade
        ? this.changeUnitPlanProrata({
            clinicId: config.clinicId,
            businessId,
            targetPlan: config.planId,
            billingCycle: config.billingCycle,
            paymentMethod: common.paymentMethod,
          })
        : this.createUnitCheckout({
            ...common,
            clinicId: config.clinicId,
            checkoutMode: config.checkoutMode,
            planId: config.planId,
            addonType: config.addonType,
            billingCycle: config.billingCycle,
          });
    }
    throw new Error('Tipo de checkout não suportado.');
  },
};
