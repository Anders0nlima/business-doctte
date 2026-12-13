/**
 * @file src/utils/businessSubscriptionHelpers.js
 * Funções puras 100% testáveis para cálculos corporativos da Central de Assinaturas:
 * - Limites efetivos da Holding (plano base + slots extras)
 * - Estimativa pró-rata e economia anual
 * - Elegibilidade rigorosa de unidades para lote (apenas ativos com aceite PIN)
 * - Consolidação em centavos para Fatura Única em Lote
 * - Validações de Pool Pix e exportação CSV segura contra CSV Injection
 */

import {
  HOLDING_PLANS,
  HOLDING_ADDONS,
  CRM_UNIT_PLANS,
  CRM_UNIT_ADDONS,
} from '../config/businessPlans.js';

const HOLDING_TIER_ORDER = ['standard', 'whitelabel', 'enterprise'];
const CRM_TIER_ORDER = ['starter', 'professional', 'elite'];

export function toCents(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function centsToBrl(cents) {
  return Number((Math.round(Number(cents || 0)) / 100).toFixed(2));
}

export function formatBrl(value) {
  const num = Number(value || 0);
  return (Number.isFinite(num) ? num : 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function resolveHoldingEntitlementLimits({ subscription, entitlements } = {}) {
  const tierKey = HOLDING_PLANS[subscription?.plan_tier]
    ? subscription.plan_tier
    : HOLDING_PLANS[entitlements?.plan_tier]
      ? entitlements.plan_tier
      : 'standard';

  const extraClinicSlots = Math.max(0, Number(subscription?.extra_clinic_slots || 0));
  const extraDomainSlots = Math.max(0, Number(subscription?.extra_domain_slots || 0));

  const isPaidActive =
    tierKey === 'standard' ||
    ['active', 'trial', 'past_due'].includes(String(subscription?.status || 'active'));

  const effectiveTier = isPaidActive ? tierKey : 'standard';
  const effectiveBase = HOLDING_PLANS[effectiveTier];

  const maxClinics = Math.max(
    Number(entitlements?.max_active_clinics || 0),
    effectiveBase.maxClinics + extraClinicSlots
  );
  const maxDomains = Math.max(
    Number(entitlements?.max_custom_domains || 0),
    effectiveBase.maxDomains + extraDomainSlots
  );

  return {
    activeTier: effectiveTier,
    planConfig: effectiveBase,
    extraClinicSlots,
    extraDomainSlots,
    maxClinics,
    maxDomains,
    whitelabelEnabled: Boolean(entitlements?.whitelabel_enabled ?? effectiveBase.whitelabelEnabled),
    hidePoweredByAllowed: Boolean(
      entitlements?.hide_powered_by_allowed ?? effectiveBase.hidePoweredByAllowed
    ),
    customEmailSenderAllowed: Boolean(
      entitlements?.custom_email_sender_allowed ?? effectiveBase.customEmailSenderAllowed
    ),
  };
}

export function calculateAnnualSavingsPct(priceMonthly, priceAnnual) {
  const m = Number(priceMonthly || 0);
  const a = Number(priceAnnual || 0);
  if (m <= 0 || a <= 0) return 0;
  const fullYear = m * 12;
  if (a >= fullYear) return 0;
  return Math.round(((fullYear - a) / fullYear) * 100);
}

export function getHoldingProrataEstimate({
  currentPlan = 'standard',
  targetPlan = 'whitelabel',
  billingCycle = 'monthly',
  periodStart = null,
  periodEnd = null,
  status = 'active',
  nowMs = Date.now(),
} = {}) {
  const curKey = HOLDING_PLANS[currentPlan] ? currentPlan : 'standard';
  const tgtKey = HOLDING_PLANS[targetPlan] ? targetPlan : 'whitelabel';
  const cycle = billingCycle === 'annual' ? 'annual' : 'monthly';

  const curIdx = HOLDING_TIER_ORDER.indexOf(curKey);
  const tgtIdx = HOLDING_TIER_ORDER.indexOf(tgtKey);

  const curPrice = cycle === 'annual' ? HOLDING_PLANS[curKey].priceAnnual : HOLDING_PLANS[curKey].priceMonthly;
  const tgtPrice = cycle === 'annual' ? HOLDING_PLANS[tgtKey].priceAnnual : HOLDING_PLANS[tgtKey].priceMonthly;

  if (curKey === tgtKey) {
    return { kind: 'same_plan', amountDueNow: 0, isUpgrade: false, isDowngrade: false };
  }

  if (tgtIdx < curIdx) {
    return {
      kind: curKey !== 'standard' && status === 'active' ? 'scheduled_downgrade' : 'immediate_downgrade',
      amountDueNow: 0,
      isUpgrade: false,
      isDowngrade: true,
    };
  }

  if (curKey === 'standard' || status !== 'active' || !periodStart || !periodEnd) {
    return {
      kind: 'full_checkout',
      amountDueNow: tgtPrice,
      isUpgrade: true,
      isDowngrade: false,
    };
  }

  const startMs = new Date(periodStart).getTime();
  const endMs = new Date(periodEnd).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || endMs <= nowMs) {
    return {
      kind: 'full_checkout',
      amountDueNow: tgtPrice,
      isUpgrade: true,
      isDowngrade: false,
    };
  }

  const ratio = Math.min(1, Math.max(0, (endMs - nowMs) / (endMs - startMs)));
  const rawDiff = (tgtPrice - curPrice) * ratio;
  return {
    kind: 'immediate_prorata',
    amountDueNow: Math.max(10, Number(rawDiff.toFixed(2))),
    isUpgrade: true,
    isDowngrade: false,
  };
}

export function getUnitProrataEstimate({
  currentPlan = 'starter',
  targetPlan = 'professional',
  billingCycle = 'monthly',
  periodStart = null,
  periodEnd = null,
  status = 'active',
  nowMs = Date.now(),
} = {}) {
  const curKey = CRM_UNIT_PLANS[currentPlan] ? currentPlan : 'starter';
  const tgtKey = CRM_UNIT_PLANS[targetPlan] ? targetPlan : 'professional';
  const cycle = billingCycle === 'annual' ? 'annual' : 'monthly';
  const curPrice = cycle === 'annual' ? CRM_UNIT_PLANS[curKey].priceAnnual : CRM_UNIT_PLANS[curKey].priceMonthly;
  const tgtPrice = cycle === 'annual' ? CRM_UNIT_PLANS[tgtKey].priceAnnual : CRM_UNIT_PLANS[tgtKey].priceMonthly;

  if (status !== 'active' || !periodStart || !periodEnd) return tgtPrice;
  const startMs = new Date(periodStart).getTime();
  const endMs = new Date(periodEnd).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || endMs <= nowMs) {
    return tgtPrice;
  }
  const ratio = Math.min(1, Math.max(0, (endMs - nowMs) / (endMs - startMs)));
  return Math.max(10, Number(((tgtPrice - curPrice) * ratio).toFixed(2)));
}

export function canHoldingManageUnitBilling(asset) {
  return Boolean(
    asset &&
      asset.connection_status === 'active' &&
      asset.billing_management_status === 'managed_by_holding'
  );
}

export function resolveCustomPriceBrl(subRow, billingCycle = 'monthly') {
  if (!subRow) return null;
  const cycle = String(billingCycle || subRow.billing_cycle || 'monthly').toLowerCase() === 'annual' ? 'annual' : 'monthly';
  const raw = cycle === 'annual' ? subRow.custom_price_annual_brl : subRow.custom_price_monthly_brl;
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? Number(num.toFixed(2)) : null;
}

export function computeHoldingAddonProrataQuote({
  fullCycleAmount = 0,
  billingCycle = 'monthly',
  periodStart = null,
  periodEnd = null,
  status = 'active',
  nowMs = Date.now(),
} = {}) {
  const fullAmt = Number(Math.max(0, Number(fullCycleAmount || 0)).toFixed(2));
  const endMs = periodEnd ? new Date(periodEnd).getTime() : NaN;
  const isActiveFuture = status === 'active' && Number.isFinite(endMs) && endMs > (nowMs + 3600_000);

  if (!isActiveFuture || fullAmt <= 0) {
    return {
      isProrated: false,
      amountDueNow: fullAmt,
      fullCycleAmount: fullAmt,
      remainingDays: 0,
      nextUnifiedDueDate: null,
    };
  }

  const cycle = String(billingCycle || 'monthly').toLowerCase() === 'annual' ? 'annual' : 'monthly';
  const fallbackMs = (cycle === 'annual' ? 365 : 30) * 86400_000;
  const startMs = periodStart ? new Date(periodStart).getTime() : NaN;
  const cycleDurationMs = Number.isFinite(startMs) && endMs > startMs ? (endMs - startMs) : fallbackMs;
  const remainingMs = Math.max(0, endMs - nowMs);
  const ratio = Math.min(1, Math.max(0, remainingMs / cycleDurationMs));
  const amountDueNow = Math.max(1.0, Number((fullAmt * ratio).toFixed(2)));

  return {
    isProrated: true,
    amountDueNow: Math.min(fullAmt, amountDueNow),
    fullCycleAmount: fullAmt,
    remainingDays: Math.max(1, Math.ceil(remainingMs / 86400_000)),
    nextUnifiedDueDate: new Date(endMs).toISOString(),
  };
}

export function computeUnitRecurringBrl(subscription) {
  if (!subscription) return 0;
  const planKey = CRM_UNIT_PLANS[subscription.plan] ? subscription.plan : null;
  if (!planKey) return 0;
  const cycle = subscription.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const planCfg = CRM_UNIT_PLANS[planKey];
  const customBase = resolveCustomPriceBrl(subscription, cycle);
  const baseCents = toCents(customBase !== null ? customBase : (cycle === 'annual' ? planCfg.priceAnnual : planCfg.priceMonthly));
  const extraDocCents =
    Math.max(0, Number(subscription.extra_doctors || 0)) *
    toCents(cycle === 'annual' ? CRM_UNIT_ADDONS.extra_doctor.priceAnnual : CRM_UNIT_ADDONS.extra_doctor.priceMonthly);
  const extraStaffCents =
    Math.max(0, Number(subscription.extra_staff || 0)) *
    toCents(cycle === 'annual' ? CRM_UNIT_ADDONS.extra_staff.priceAnnual : CRM_UNIT_ADDONS.extra_staff.priceMonthly);

  return centsToBrl(baseCents + extraDocCents + extraStaffCents);
}

export function computeUnitSeatAdjustmentPreview({
  planId = 'professional',
  billingCycle = 'monthly',
  currentExtraDoctors = 0,
  currentExtraStaff = 0,
  targetExtraDoctors = 0,
  targetExtraStaff = 0,
  customBasePrice = null,
} = {}) {
  const planKey = CRM_UNIT_PLANS[planId] ? planId : 'professional';
  const planCfg = CRM_UNIT_PLANS[planKey];
  const cycle = billingCycle === 'annual' ? 'annual' : 'monthly';

  const baseCents = toCents(
    customBasePrice !== null && customBasePrice !== undefined && Number.isFinite(Number(customBasePrice))
      ? customBasePrice
      : cycle === 'annual'
        ? planCfg.priceAnnual
        : planCfg.priceMonthly
  );
  const docCents = toCents(
    cycle === 'annual' ? CRM_UNIT_ADDONS.extra_doctor.priceAnnual : CRM_UNIT_ADDONS.extra_doctor.priceMonthly
  );
  const staffCents = toCents(
    cycle === 'annual' ? CRM_UNIT_ADDONS.extra_staff.priceAnnual : CRM_UNIT_ADDONS.extra_staff.priceMonthly
  );

  const curDoc = Math.max(0, Number(currentExtraDoctors || 0));
  const curStaff = Math.max(0, Number(currentExtraStaff || 0));
  const nextDoc = Math.max(0, Math.floor(Number(targetExtraDoctors || 0)));
  const nextStaff = Math.max(0, Math.floor(Number(targetExtraStaff || 0)));

  const currentRecurringBrl = centsToBrl(baseCents + curDoc * docCents + curStaff * staffCents);
  const nextRecurringBrl = centsToBrl(baseCents + nextDoc * docCents + nextStaff * staffCents);
  const deltaBrl = Number((nextRecurringBrl - currentRecurringBrl).toFixed(2));

  return {
    planName: planCfg.name,
    billingCycle: cycle,
    includedDoctors: planCfg.includedDoctors,
    includedStaff: planCfg.includedStaff,
    newMaxDoctors: planCfg.includedDoctors + nextDoc,
    newMaxStaff: planCfg.includedStaff + nextStaff,
    currentRecurringBrl,
    nextRecurringBrl,
    deltaBrl,
    hasChange: curDoc !== nextDoc || curStaff !== nextStaff,
    requiresCheckout: deltaBrl > 0,
  };
}

export function buildUnitBatchCandidate({ asset, subscription, openInvoices = [] }) {
  if (!canHoldingManageUnitBilling(asset)) {
    return { selectable: false, reason: 'Aguardando aprovação financeira da clínica no CRM.' };
  }

  const unpaidInvoice = openInvoices.find((inv) =>
    ['open', 'pending', 'past_due', 'failed'].includes(String(inv?.status || ''))
  );

  if (unpaidInvoice && Number(unpaidInvoice.total_brl || 0) > 0) {
    return {
      selectable: true,
      item: {
        clinicId: asset.clinic_id,
        unitName: asset.alias_name || asset.clinic?.name || 'Unidade',
        purchaseType: 'pay_invoice',
        targetInvoiceId: unpaidInvoice.id,
        planId: subscription?.plan || 'professional',
        billingCycle: subscription?.billing_cycle || 'monthly',
        amountBrl: Number(unpaidInvoice.total_brl),
        label: `Quitar fatura ${unpaidInvoice.invoice_number || ''}`.trim(),
      },
    };
  }

  const planId = CRM_UNIT_PLANS[subscription?.plan] ? subscription.plan : 'professional';
  const billingCycle = subscription?.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const planCfg = CRM_UNIT_PLANS[planId];
  const renewalAmount = computeUnitRecurringBrl({
    plan: planId,
    billing_cycle: billingCycle,
    extra_doctors: subscription?.extra_doctors || 0,
    extra_staff: subscription?.extra_staff || 0,
  });

  return {
    selectable: renewalAmount > 0,
    item: {
      clinicId: asset.clinic_id,
      unitName: asset.alias_name || asset.clinic?.name || 'Unidade',
      purchaseType: 'subscription',
      targetInvoiceId: null,
      planId,
      billingCycle,
      amountBrl: renewalAmount,
      label: `Renovar ${planCfg.name} (${billingCycle === 'annual' ? 'Anual' : 'Mensal'})`,
    },
  };
}

export function computeBatchCheckoutPreview(selectedUnitItems = []) {
  const validItems = Array.isArray(selectedUnitItems)
    ? selectedUnitItems.filter((it) => it && it.clinicId && Number(it.amountBrl || 0) > 0)
    : [];

  const totalCents = validItems.reduce((acc, it) => acc + toCents(it.amountBrl), 0);
  return {
    unitsCount: validItems.length,
    totalBrl: centsToBrl(totalCents),
    items: validItems,
  };
}

export function summarizeConsolidatedUnitsBilling({
  assets = [],
  subscriptionsByClinic = {},
  invoicesByClinic = {},
  holdingSubscription = null,
  holdingInvoices = [],
} = {}) {
  let activeCount = 0;
  let managedCount = 0;
  let pendingPinApprovalCount = 0;
  let alertUnitsCount = 0;
  let holdingPaidMonthlyCents = 0;
  let totalOpenInvoicesCents = 0;
  const countedInvoiceIds = new Set();

  const rawHoldingTier = String(holdingSubscription?.plan_tier || 'standard').toLowerCase();
  const normalizedHoldingTier = rawHoldingTier === 'network' ? 'whitelabel' : rawHoldingTier;
  const holdingStatus = String(holdingSubscription?.status || 'active').toLowerCase();
  const isHoldingActiveCommitment = Boolean(
    holdingSubscription &&
      HOLDING_PLANS[normalizedHoldingTier] &&
      normalizedHoldingTier !== 'standard' &&
      !['pending', 'canceled', 'expired'].includes(holdingStatus)
  );

  if (isHoldingActiveCommitment) {
    const holdingCycle = holdingSubscription.billing_cycle === 'annual' ? 'annual' : 'monthly';
    const customBaseBrl = resolveCustomPriceBrl(holdingSubscription, holdingCycle);
    const holdingRecurringBrl = computeHoldingRecurringBrl({
      planTier: normalizedHoldingTier,
      billingCycle: holdingCycle,
      extraClinicSlots: holdingSubscription.extra_clinic_slots || 0,
      extraDomainSlots: holdingSubscription.extra_domain_slots || 0,
      customBaseBrl,
      patientAppAdFree: Boolean(holdingSubscription.patient_app_ad_free),
    });
    holdingPaidMonthlyCents += holdingCycle === 'annual'
      ? Math.round(toCents(holdingRecurringBrl) / 12)
      : toCents(holdingRecurringBrl);
  }

  for (const inv of Array.isArray(holdingInvoices) ? holdingInvoices : []) {
    if (!inv || inv.clinic_id) continue;
    if (!['open', 'pending', 'past_due'].includes(String(inv.status || ''))) continue;
    if (inv.id) {
      if (countedInvoiceIds.has(inv.id)) continue;
      countedInvoiceIds.add(inv.id);
    }
    totalOpenInvoicesCents += toCents(inv.total_brl);
  }

  for (const asset of Array.isArray(assets) ? assets : []) {
    if (asset.connection_status !== 'active') continue;
    activeCount += 1;

    if (asset.billing_management_status === 'managed_by_holding') {
      managedCount += 1;
    } else if (asset.billing_management_status === 'pending_clinic_approval') {
      pendingPinApprovalCount += 1;
    }

    const sub = subscriptionsByClinic[asset.clinic_id] || null;
    if (sub && ['past_due_grace', 'past_due_restricted', 'past_due', 'expired', 'canceled'].includes(sub.status)) {
      alertUnitsCount += 1;
    }

    if (canHoldingManageUnitBilling(asset) && asset.billing_payer_mode === 'holding_consolidated' && sub) {
      const cycle = sub.billing_cycle === 'annual' ? 'annual' : 'monthly';
      const recurringBrl = computeUnitRecurringBrl(sub);
      holdingPaidMonthlyCents += cycle === 'annual' ? Math.round(toCents(recurringBrl) / 12) : toCents(recurringBrl);
    }

    const unitInvoices = Array.isArray(invoicesByClinic[asset.clinic_id]) ? invoicesByClinic[asset.clinic_id] : [];
    for (const inv of unitInvoices) {
      if (['open', 'pending', 'past_due', 'failed'].includes(String(inv?.status || ''))) {
        if (inv.id) {
          if (countedInvoiceIds.has(inv.id)) continue;
          countedInvoiceIds.add(inv.id);
        }
        totalOpenInvoicesCents += toCents(inv.total_brl);
      }
    }
  }

  return {
    activeCount,
    managedCount,
    pendingPinApprovalCount,
    alertUnitsCount,
    holdingPaidMonthlyBrl: centsToBrl(holdingPaidMonthlyCents),
    totalOpenInvoicesBrl: centsToBrl(totalOpenInvoicesCents),
  };
}

export function isGatewayPreapprovalId(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === 'manual') return false;
  if (/^\d+$/.test(raw)) return false;
  if (raw.startsWith('ORD') || raw.startsWith('sim_')) return false;
  return true;
}

export function hasActiveRecurringMethod(subscription = null, paymentMethods = []) {
  const methods = Array.isArray(paymentMethods) ? paymentMethods : [];
  const activePm =
    methods.find((pm) => pm?.status === 'active' && pm?.is_default) ||
    methods.find((pm) => pm?.status === 'active') ||
    null;
  const pendingPm = methods.find((pm) => pm?.status === 'pending_authorization') || null;
  const subGateway = String(subscription?.payment_gateway || '').toLowerCase();
  const hasGatewayPreapproval =
    subGateway === 'mercadopago' && isGatewayPreapprovalId(subscription?.payment_gateway_subscription_id);

  return {
    hasActiveRecurring: Boolean(activePm || hasGatewayPreapproval),
    activePaymentMethod: activePm,
    pendingPaymentMethod: pendingPm,
    isPendingAuthorization: !activePm && !hasGatewayPreapproval && Boolean(pendingPm),
  };
}

const STRIP_WARNING_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export function isWithinRecurringStripWindow(dueDate, status, nowMs = Date.now()) {
  const normalizedStatus = String(status || '').toLowerCase();
  if (['past_due', 'past_due_grace', 'past_due_restricted'].includes(normalizedStatus)) {
    return true;
  }
  if (!dueDate) return false;
  const dueMs = new Date(dueDate).getTime();
  if (Number.isNaN(dueMs)) return false;
  return dueMs - Number(nowMs) <= STRIP_WARNING_WINDOW_MS;
}

export function evaluateBusinessRecurringAlertState({
  subscription = null,
  paymentMethods = [],
  assets = [],
  subscriptionsByClinic = {},
  paymentMethodsByClinic = {},
  nowMs = Date.now(),
} = {}) {
  const rawTier = String(subscription?.plan_tier || 'standard').toLowerCase();
  const normalizedTier = rawTier === 'network' ? 'whitelabel' : rawTier;
  const holdingStatus = String(subscription?.status || 'active').toLowerCase();
  const hasPaidHoldingPlan = Boolean(
    subscription &&
      HOLDING_PLANS[normalizedTier] &&
      normalizedTier !== 'standard' &&
      !['pending', 'canceled', 'expired'].includes(holdingStatus) &&
      !subscription.cancel_at_period_end
  );

  const holdingBinding = hasActiveRecurringMethod(subscription, paymentMethods);
  const holdingNeedsRecurring = hasPaidHoldingPlan && !holdingBinding.hasActiveRecurring;

  const holdingCycle = subscription?.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const customHoldingBase = resolveCustomPriceBrl(subscription, holdingCycle);
  const holdingNextAmountBrl = hasPaidHoldingPlan
    ? computeHoldingRecurringBrl({
        planTier: normalizedTier,
        billingCycle: holdingCycle,
        extraClinicSlots: subscription?.extra_clinic_slots || 0,
        extraDomainSlots: subscription?.extra_domain_slots || 0,
        customBaseBrl: customHoldingBase,
        patientAppAdFree: Boolean(subscription?.patient_app_ad_free),
      })
    : 0;

  const unitsMissingRecurring = [];
  for (const asset of Array.isArray(assets) ? assets : []) {
    if (!canHoldingManageUnitBilling(asset) || asset.billing_payer_mode !== 'holding_consolidated') {
      continue;
    }
    const unitSub = subscriptionsByClinic[asset.clinic_id] || null;
    const unitStatus = String(unitSub?.status || '').toLowerCase();
    if (!unitSub || ['trial', 'pending', 'canceled', 'expired'].includes(unitStatus) || unitSub.cancel_at_period_end) {
      continue;
    }
    const unitPms = paymentMethodsByClinic[asset.clinic_id] || [];
    const unitBinding = hasActiveRecurringMethod(unitSub, unitPms);
    if (!unitBinding.hasActiveRecurring) {
      unitsMissingRecurring.push({
        clinicId: asset.clinic_id,
        unitName: asset.alias_name || asset.clinic?.name || 'Unidade',
        isPendingAuthorization: unitBinding.isPendingAuthorization,
        nextBillingDate: unitSub.current_period_end || null,
        status: unitStatus,
      });
    }
  }

  const holdingNeedsStrip =
    holdingNeedsRecurring &&
    isWithinRecurringStripWindow(subscription?.current_period_end, holdingStatus, nowMs);
  const unitsNeedingStrip = unitsMissingRecurring.filter((unit) =>
    isWithinRecurringStripWindow(unit.nextBillingDate, unit.status, nowMs)
  );

  return {
    hasPaidHoldingPlan,
    holdingPlanName: HOLDING_PLANS[normalizedTier]?.name || 'White-Label',
    hasActiveHoldingRecurring: holdingBinding.hasActiveRecurring,
    holdingPendingAuthorization: holdingBinding.isPendingAuthorization,
    holdingNeedsRecurring,
    holdingNeedsStrip,
    holdingNextAmountBrl,
    holdingNextBillingDate: subscription?.current_period_end || null,
    unitsMissingRecurring,
    unitsNeedingStrip,
    shouldShowAlert: holdingNeedsRecurring || unitsMissingRecurring.length > 0,
    shouldShowStrip: Boolean(holdingNeedsStrip || unitsNeedingStrip.length > 0),
  };
}

export function validatePoolTopupAmount(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num < 10 || num > 15000) {
    return { valid: false, error: 'Informe um valor entre R$ 10,00 e R$ 15.000,00 para recarga do Pool.' };
  }
  return { valid: true, amountBrl: Number(num.toFixed(2)), error: null };
}

export function validatePoolAllocationAmount(amount, availableBalanceBrl = 0) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num < 5 || num > 10000) {
    return { valid: false, error: 'Informe um valor entre R$ 5,00 e R$ 10.000,00 para transferência.' };
  }
  if (toCents(num) > toCents(availableBalanceBrl)) {
    return { valid: false, error: 'Saldo insuficiente no Pool Corporativo da Holding.' };
  }
  return { valid: true, amountBrl: Number(num.toFixed(2)), error: null };
}

function sanitizeCsvCell(value) {
  const str = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildInvoicesCsvContent(invoices = []) {
  const header = ['Fatura', 'Escopo', 'Unidade', 'Descricao', 'Metodo', 'Valor_BRL', 'Status', 'Vencimento', 'Pago_Em'];
  const rows = (Array.isArray(invoices) ? invoices : []).map((inv) => [
    inv.invoice_number || inv.id?.slice(0, 8) || '',
    inv.business_id && !inv.clinic_id ? 'Holding' : 'Unidade',
    inv.unit_name || 'Holding Corporativa',
    inv.description || 'Cobrança Doctte',
    inv.payment_method || '',
    Number(inv.total_brl || 0).toFixed(2).replace('.', ','),
    inv.status || '',
    inv.due_date || '',
    inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('pt-BR') : '',
  ]);
  return [header, ...rows].map((line) => line.map(sanitizeCsvCell).join(';')).join('\n');
}

export function compareCrmTiers(currentPlan, targetPlan) {
  const curIdx = CRM_TIER_ORDER.indexOf(currentPlan);
  const tgtIdx = CRM_TIER_ORDER.indexOf(targetPlan);
  if (curIdx === -1 || tgtIdx === -1) return 0;
  return Math.sign(tgtIdx - curIdx);
}

export function computeHoldingRecurringBrl({
  planTier = 'whitelabel',
  billingCycle = 'monthly',
  extraClinicSlots = 0,
  extraDomainSlots = 0,
  customBaseBrl = null,
  patientAppAdFree = false,
} = {}) {
  const tierKey = HOLDING_PLANS[planTier] && planTier !== 'standard' ? planTier : 'whitelabel';
  const cycle = billingCycle === 'annual' ? 'annual' : 'monthly';
  const cfg = HOLDING_PLANS[tierKey];
  const base = customBaseBrl !== null && customBaseBrl !== undefined && Number.isFinite(Number(customBaseBrl))
    ? Number(customBaseBrl)
    : (cycle === 'annual' ? cfg.priceAnnual : cfg.priceMonthly);
  const clinicAdd =
    Math.max(0, Number(extraClinicSlots || 0)) *
    (cycle === 'annual' ? HOLDING_ADDONS.extra_clinic_slot.priceAnnual : HOLDING_ADDONS.extra_clinic_slot.priceMonthly);
  const domainAdd =
    Math.max(0, Number(extraDomainSlots || 0)) *
    (cycle === 'annual' ? HOLDING_ADDONS.extra_domain_slot.priceAnnual : HOLDING_ADDONS.extra_domain_slot.priceMonthly);
  const adFreeAdd = patientAppAdFree
    ? (cycle === 'annual'
        ? (HOLDING_ADDONS.ad_free_patient_app?.priceAnnual || 1490)
        : (HOLDING_ADDONS.ad_free_patient_app?.priceMonthly || 149))
    : 0;
  return Number((base + clinicAdd + domainAdd + adFreeAdd).toFixed(2));
}

export function buildHoldingBindConfig({
  subscription,
  billingCycle = 'monthly',
  defaultPaymentMethod = 'credit_card',
} = {}) {
  const currentTier = subscription?.plan_tier;
  const targetTier = HOLDING_PLANS[currentTier] && currentTier !== 'standard' ? currentTier : 'whitelabel';
  const cycle = billingCycle === 'annual' || subscription?.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const customBase = currentTier === targetTier ? resolveCustomPriceBrl(subscription, cycle) : null;
  const endMs = subscription?.current_period_end ? new Date(subscription.current_period_end).getTime() : 0;
  const hasFuture = Boolean(
    subscription?.status === 'active' &&
      currentTier !== 'standard' &&
      Number.isFinite(endMs) &&
      endMs > Date.now() + 3600_000
  );
  return {
    kind: 'bind_holding_method',
    planId: targetTier,
    billingCycle: cycle,
    recurringAmount: computeHoldingRecurringBrl({
      planTier: targetTier,
      billingCycle: cycle,
      extraClinicSlots: subscription?.extra_clinic_slots || 0,
      extraDomainSlots: subscription?.extra_domain_slots || 0,
      customBaseBrl: customBase,
      patientAppAdFree: Boolean(subscription?.patient_app_ad_free),
    }),
    nextBillingDate: hasFuture ? subscription.current_period_end : null,
    defaultPaymentMethod: defaultPaymentMethod === 'pix_recurring_mp' ? 'pix_recurring_mp' : 'credit_card',
  };
}

export function buildUnitBindConfig({ asset, subscription } = {}) {
  const planId = CRM_UNIT_PLANS[subscription?.plan] ? subscription.plan : 'professional';
  const cycle = subscription?.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const endMs = subscription?.current_period_end ? new Date(subscription.current_period_end).getTime() : 0;
  const hasFuture = Boolean(
    subscription?.status === 'active' && Number.isFinite(endMs) && endMs > Date.now() + 3600_000
  );
  return {
    kind: 'bind_unit_method',
    clinicId: asset?.clinic_id,
    unitName: asset?.alias_name || asset?.clinic?.name || 'Unidade',
    planId,
    billingCycle: cycle,
    recurringAmount: computeUnitRecurringBrl({
      plan: planId,
      billing_cycle: cycle,
      extra_doctors: subscription?.extra_doctors || 0,
      extra_staff: subscription?.extra_staff || 0,
    }),
    nextBillingDate: hasFuture ? subscription.current_period_end : null,
    defaultPaymentMethod: 'credit_card',
  };
}

export function resolveCheckoutSummaryMeta(config, topupAmount = 0, holdingAddonsMap = {}) {
  if (!config) return { title: 'Checkout Corporativo', subtitle: '', amountBrl: 0, pixOnly: true, defaultMethod: 'pix' };
  if (config.kind === 'holding_pool') {
    return {
      title: 'Recarregar Pool Corporativo',
      subtitle: 'Créditos pré-pagos da Holding (Pix ou Cartão)',
      amountBrl: Number(topupAmount || 0),
      pixOnly: false,
      recurringOnly: false,
      allowPixRecurring: false,
      allowInstallments: true,
      defaultMethod: config.defaultPaymentMethod || 'pix',
    };
  }
  if (config.kind === 'bind_holding_method') {
    const planCfg = HOLDING_PLANS[config.planId] || HOLDING_PLANS.whitelabel;
    const cycleLabel = config.billingCycle === 'annual' ? 'Anual' : 'Mensal';
    return {
      title: 'Vincular Recorrência da Holding',
      subtitle: `${planCfg.name} (${cycleLabel}) — cobrança automática na renovação`,
      amountBrl: Number(config.recurringAmount || planCfg.priceMonthly || 99),
      pixOnly: false,
      recurringOnly: true,
      allowPixRecurring: true,
      allowInstallments: false,
      defaultMethod: config.defaultPaymentMethod || 'credit_card',
    };
  }
  if (config.kind === 'bind_unit_method') {
    const planCfg = CRM_UNIT_PLANS[config.planId] || CRM_UNIT_PLANS.professional;
    const cycleLabel = config.billingCycle === 'annual' ? 'Anual' : 'Mensal';
    return {
      title: `Vincular Recorrência — ${config.unitName}`,
      subtitle: `${planCfg.name} (${cycleLabel}) — cobrança no próximo vencimento`,
      amountBrl: Number(config.recurringAmount || planCfg.priceMonthly || 150),
      pixOnly: false,
      recurringOnly: true,
      allowPixRecurring: true,
      allowInstallments: false,
      defaultMethod: config.defaultPaymentMethod || 'credit_card',
    };
  }
  if (config.kind === 'unit_topup') {
    return {
      title: `Recarga Pix — ${config.unitName}`,
      subtitle: 'Créditos pré-pagos da unidade',
      amountBrl: Number(topupAmount || 0),
      pixOnly: true,
      defaultMethod: 'pix',
    };
  }
  if (config.kind === 'holding_batch') {
    return {
      title: `Fatura Única em Lote (${config.unitsCount} unidades)`,
      subtitle: 'Liquidação consolidada em 1 checkout',
      amountBrl: Number(config.totalBrl || 0),
      pixOnly: false,
      allowInstallments: true,
      defaultMethod: config.defaultPaymentMethod || 'pix',
    };
  }
  if (config.kind === 'pay_invoice') {
    const inv = config.invoice;
    return {
      title: `Quitar ${inv?.invoice_number || 'Fatura'}`,
      subtitle: inv?.unit_name || 'Cobrança Doctte',
      amountBrl: Number(inv?.total_brl || 0),
      pixOnly: false,
      allowInstallments: true,
      defaultMethod: config.defaultPaymentMethod || 'pix',
    };
  }
  if (config.kind === 'holding_addon') {
    const addon = holdingAddonsMap[config.addonType];
    const amt = config.billingCycle === 'annual' ? addon?.priceAnnual : addon?.priceMonthly;
    const prorata = config.holdingSubscription
      ? computeHoldingAddonProrataQuote({
          fullCycleAmount: Number(amt || 0),
          billingCycle: config.billingCycle,
          periodStart: config.holdingSubscription.current_period_start,
          periodEnd: config.holdingSubscription.current_period_end,
          status: config.holdingSubscription.status,
        })
      : null;
    const finalAmt = config.isProrataUpgrade && config.prorataAmount
      ? config.prorataAmount
      : prorata?.isProrated
        ? prorata.amountDueNow
        : Number(amt || 0);
    return {
      title: addon?.name || 'Adicional Holding',
      subtitle: prorata?.isProrated && prorata?.nextUnifiedDueDate
        ? `Pró-rata (${prorata.remainingDays}d até ${new Date(prorata.nextUnifiedDueDate).toLocaleDateString('pt-BR')})`
        : 'Expansão corporativa',
      amountBrl: Number(finalAmt || 0),
      pixOnly: false,
      allowPixRecurring: false,
      allowInstallments: true,
      defaultMethod: config.defaultPaymentMethod || 'pix',
    };
  }
  if (config.kind === 'unit_checkout') {
    const isAddon = config.checkoutMode === 'addon';
    const item = isAddon ? CRM_UNIT_ADDONS[config.addonType] : CRM_UNIT_PLANS[config.planId];
    const amt = config.billingCycle === 'annual' ? item?.priceAnnual : item?.priceMonthly;
    const isRecurringAddon = isAddon && item?.kind === 'recurring';
    const unitAddonProrata = isRecurringAddon && config.unitSubscription
      ? computeHoldingAddonProrataQuote({
          fullCycleAmount: Number(amt || 0),
          billingCycle: config.billingCycle,
          periodStart: config.unitSubscription.current_period_start,
          periodEnd: config.unitSubscription.current_period_end,
          status: config.unitSubscription.status,
        })
      : null;
    const customUnitAmt = !isAddon && config.unitSubscription?.plan === config.planId
      ? resolveCustomPriceBrl(config.unitSubscription, config.billingCycle)
      : null;
    const resolvedUnitAmount = config.isProrataUpgrade && config.prorataAmount
      ? config.prorataAmount
      : unitAddonProrata?.isProrated
        ? unitAddonProrata.amountDueNow
        : (customUnitAmt !== null ? customUnitAmt : amt || 0);
    return {
      title: isAddon ? `${item?.label || 'Adicional'} — ${config.unitName}` : `${item?.name || 'Plano'} — ${config.unitName}`,
      subtitle: config.isProrataUpgrade
        ? 'Upgrade pró-rata imediato via Pix'
        : isRecurringAddon && unitAddonProrata?.isProrated && unitAddonProrata?.nextUnifiedDueDate
          ? `Pró-rata (${unitAddonProrata.remainingDays}d até ${new Date(unitAddonProrata.nextUnifiedDueDate).toLocaleDateString('pt-BR')})`
          : isRecurringAddon
            ? 'Adicional recorrente vinculado à unidade'
            : 'Assinatura da unidade',
      amountBrl: Number(resolvedUnitAmount || 0),
      pixOnly: Boolean(config.isProrataUpgrade),
      recurringOnly: isRecurringAddon && !unitAddonProrata?.isProrated,
      allowPixRecurring: !config.isProrataUpgrade,
      allowInstallments: isAddon && !isRecurringAddon,
      defaultMethod: isRecurringAddon && unitAddonProrata?.isProrated
        ? 'pix'
        : isRecurringAddon
          ? 'credit_card'
          : config.defaultPaymentMethod || 'pix',
    };
  }
  const plan = HOLDING_PLANS[config.planId] || HOLDING_PLANS.whitelabel;
  const fullAmt = config.billingCycle === 'annual' ? plan.priceAnnual : plan.priceMonthly;
  const customHoldingAmt =
    !config.isProrataUpgrade &&
    config.holdingSubscription?.plan_tier === config.planId
      ? resolveCustomPriceBrl(config.holdingSubscription, config.billingCycle)
      : null;
  return {
    title: config.isProrataUpgrade ? `Upgrade Pró-Rata — ${plan.name}` : `Assinar ${plan.name}`,
    subtitle: `Ciclo ${config.billingCycle === 'annual' ? 'anual' : 'mensal'} da Holding`,
    amountBrl: Number(config.prorataAmount || (customHoldingAmt !== null ? customHoldingAmt : fullAmt) || 0),
    pixOnly: Boolean(config.isProrataUpgrade),
    allowPixRecurring: !config.isProrataUpgrade,
    allowInstallments: false,
    defaultMethod: config.defaultPaymentMethod || 'pix',
  };
}
