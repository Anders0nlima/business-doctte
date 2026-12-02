import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { HOLDING_PLANS, HOLDING_ADDONS } from '../src/config/businessPlans.js';
import {
  resolveHoldingEntitlementLimits,
  calculateAnnualSavingsPct,
  getHoldingProrataEstimate,
  canHoldingManageUnitBilling,
  computeUnitRecurringBrl,
  buildUnitBatchCandidate,
  computeBatchCheckoutPreview,
  summarizeConsolidatedUnitsBilling,
  validatePoolTopupAmount,
  validatePoolAllocationAmount,
  buildInvoicesCsvContent,
  resolveCheckoutSummaryMeta,
  getUnitProrataEstimate,
  resolveCustomPriceBrl,
  computeHoldingRecurringBrl,
  buildHoldingBindConfig,
  computeHoldingAddonProrataQuote,
  isGatewayPreapprovalId,
  evaluateBusinessRecurringAlertState,
  computeUnitSeatAdjustmentPreview,
} from '../src/utils/businessSubscriptionHelpers.js';
import {
  detectCardBrand,
  formatDocumentCpfCnpj,
  translateMpError,
} from '../src/utils/mercadoPagoCardHelpers.js';

test('resolveHoldingEntitlementLimits calcula cotas Standard, White-Label e Enterprise + extras', () => {
  const std = resolveHoldingEntitlementLimits({});
  assert.equal(std.activeTier, 'standard');
  assert.equal(std.maxClinics, 10);
  assert.equal(std.maxDomains, 0);
  assert.equal(std.whitelabelEnabled, false);

  const wl = resolveHoldingEntitlementLimits({
    subscription: { plan_tier: 'whitelabel', status: 'active', extra_clinic_slots: 2, extra_domain_slots: 1 },
    entitlements: { whitelabel_enabled: true, max_active_clinics: 12, max_custom_domains: 3 },
  });
  assert.equal(wl.activeTier, 'whitelabel');
  assert.equal(wl.maxClinics, 12);
  assert.equal(wl.maxDomains, 3);
  assert.equal(wl.hidePoweredByAllowed, false);

  const ent = resolveHoldingEntitlementLimits({
    subscription: { plan_tier: 'enterprise', status: 'active' },
  });
  assert.equal(ent.maxClinics, 30);
  assert.equal(ent.maxDomains, 6);
  assert.equal(ent.hidePoweredByAllowed, true);
  assert.equal(ent.customEmailSenderAllowed, true);
});

test('calculateAnnualSavingsPct e getHoldingProrataEstimate calculam upgrades e downgrades', () => {
  assert.equal(calculateAnnualSavingsPct(HOLDING_PLANS.whitelabel.priceMonthly, HOLDING_PLANS.whitelabel.priceAnnual), 17);

  const fromStd = getHoldingProrataEstimate({ currentPlan: 'standard', targetPlan: 'whitelabel', billingCycle: 'monthly' });
  assert.equal(fromStd.kind, 'full_checkout');
  assert.equal(fromStd.amountDueNow, 99);

  const upgradeProrata = getHoldingProrataEstimate({
    currentPlan: 'whitelabel',
    targetPlan: 'enterprise',
    billingCycle: 'monthly',
    status: 'active',
    periodStart: '2026-11-01T00:00:00.000Z',
    periodEnd: '2026-12-01T00:00:00.000Z',
    nowMs: new Date('2026-11-16T00:00:00.000Z').getTime(),
  });
  assert.equal(upgradeProrata.kind, 'immediate_prorata');
  assert.equal(upgradeProrata.amountDueNow, 75);

  const downgrade = getHoldingProrataEstimate({
    currentPlan: 'enterprise',
    targetPlan: 'whitelabel',
    billingCycle: 'monthly',
    status: 'active',
  });
  assert.equal(downgrade.kind, 'scheduled_downgrade');
  assert.equal(downgrade.amountDueNow, 0);
});

test('Segurança PIN: lote e gestão financeira bloqueiam unidades não aprovadas pela clínica', () => {
  const unapproved = { id: 'a1', clinic_id: 'c1', connection_status: 'active', billing_management_status: 'pending_clinic_approval' };
  const approved = {
    id: 'a2',
    clinic_id: 'c2',
    alias_name: 'Unidade Jardins',
    connection_status: 'active',
    billing_management_status: 'managed_by_holding',
    billing_payer_mode: 'holding_consolidated',
  };

  assert.equal(canHoldingManageUnitBilling(unapproved), false);
  assert.equal(canHoldingManageUnitBilling(approved), true);

  const blockedCand = buildUnitBatchCandidate({ asset: unapproved, subscription: { plan: 'professional' } });
  assert.equal(blockedCand.selectable, false);

  const invoiceCand = buildUnitBatchCandidate({
    asset: approved,
    subscription: { plan: 'professional' },
    openInvoices: [{ id: 'inv-1', invoice_number: 'SUB-01', status: 'open', total_brl: 150 }],
  });
  assert.equal(invoiceCand.selectable, true);
  assert.equal(invoiceCand.item.purchaseType, 'pay_invoice');

  const renewalCand = buildUnitBatchCandidate({
    asset: { ...approved, clinic_id: 'c3', alias_name: 'Unidade Sul' },
    subscription: { plan: 'elite', billing_cycle: 'monthly', extra_doctors: 2, extra_staff: 1 },
    openInvoices: [],
  });
  assert.equal(renewalCand.item.amountBrl, 634); // 450 + 2*80 + 1*24

  const preview = computeBatchCheckoutPreview([invoiceCand.item, renewalCand.item]);
  assert.equal(preview.unitsCount, 2);
  assert.equal(preview.totalBrl, 784);
});

test('summarizeConsolidatedUnitsBilling distingue pagador Holding vs Clínica e contas em alerta', () => {
  const assets = [
    { clinic_id: 'c1', connection_status: 'active', billing_management_status: 'managed_by_holding', billing_payer_mode: 'holding_consolidated' },
    { clinic_id: 'c2', connection_status: 'active', billing_management_status: 'managed_by_holding', billing_payer_mode: 'clinic_self' },
    { clinic_id: 'c3', connection_status: 'active', billing_management_status: 'pending_clinic_approval', billing_payer_mode: 'clinic_self' },
  ];
  const subs = {
    c1: { plan: 'professional', billing_cycle: 'monthly', status: 'active', extra_doctors: 1 },
    c2: { plan: 'starter', billing_cycle: 'monthly', status: 'past_due_grace' },
    c3: { plan: 'elite', billing_cycle: 'monthly', status: 'active' },
  };
  const invs = {
    c1: [{ status: 'open', total_brl: 230 }],
    c2: [{ status: 'past_due', total_brl: 80 }],
  };

  assert.equal(computeUnitRecurringBrl(subs.c1), 230);
  const summary = summarizeConsolidatedUnitsBilling({ assets, subscriptionsByClinic: subs, invoicesByClinic: invs });
  assert.equal(summary.activeCount, 3);
  assert.equal(summary.managedCount, 2);
  assert.equal(summary.pendingPinApprovalCount, 1);
  assert.equal(summary.alertUnitsCount, 1);
  assert.equal(summary.holdingPaidMonthlyBrl, 230);
  assert.equal(summary.totalOpenInvoicesBrl, 310);
});

test('Validação Pool Pix, CSV seguro e helpers de cartão Mercado Pago', () => {
  assert.equal(validatePoolTopupAmount(5).valid, false);
  assert.equal(validatePoolTopupAmount(250).amountBrl, 250);
  assert.equal(validatePoolAllocationAmount(100, 80).valid, false);
  assert.equal(validatePoolAllocationAmount(50, 80).valid, true);

  const csv = buildInvoicesCsvContent([
    { invoice_number: 'SUB-1', unit_name: '=SUM(A1:A2)', description: 'Plano', total_brl: 99, status: 'paid' },
  ]);
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));

  assert.equal(detectCardBrand('4111111111111111'), 'visa');
  assert.equal(formatDocumentCpfCnpj('12345678901'), '123.456.789-01');
  assert.equal(translateMpError({ message: 'cc_rejected_insufficient_amount' }), 'Limite ou saldo insuficiente no cartão.');

  const addonMeta = resolveCheckoutSummaryMeta(
    { kind: 'holding_addon', addonType: 'extra_clinic_pack_5', billingCycle: 'monthly' },
    0,
    HOLDING_ADDONS
  );
  assert.equal(addonMeta.amountBrl, 69);

  const poolMeta = resolveCheckoutSummaryMeta({ kind: 'holding_pool' }, 250, HOLDING_ADDONS);
  assert.equal(poolMeta.pixOnly, false);
  assert.equal(poolMeta.amountBrl, 250);

  const bindMeta = resolveCheckoutSummaryMeta(
    { kind: 'bind_holding_method', planId: 'enterprise', billingCycle: 'monthly', recurringAmount: 249 },
    0,
    HOLDING_ADDONS
  );
  assert.equal(bindMeta.recurringOnly, true);
  assert.equal(bindMeta.defaultMethod, 'credit_card');
  assert.equal(bindMeta.allowInstallments, false);

  const unitProrata = getUnitProrataEstimate({
    currentPlan: 'starter',
    targetPlan: 'professional',
    billingCycle: 'monthly',
    status: 'active',
    periodStart: '2026-11-01T00:00:00.000Z',
    periodEnd: '2026-12-01T00:00:00.000Z',
    nowMs: new Date('2026-11-16T00:00:00.000Z').getTime(),
  });
  assert.equal(unitProrata, 35);
  const unitProrataMeta = resolveCheckoutSummaryMeta({
    kind: 'unit_checkout',
    unitName: 'Clínica Norte',
    checkoutMode: 'subscription',
    planId: 'professional',
    billingCycle: 'monthly',
    isProrataUpgrade: true,
    prorataAmount: unitProrata,
  });
  assert.equal(unitProrataMeta.amountBrl, 35);
});

test('Design System & Modularidade: componentes novos respeitam <=350 linhas e CSS plano sem blur/gradientes/preto', () => {
  const root = process.cwd();
  const jsxFiles = [
    'src/pages/SubscriptionsPage.jsx',
    'src/components/subscriptions/SubscriptionsKpiGrid.jsx',
    'src/components/subscriptions/HoldingPlansSection.jsx',
    'src/components/subscriptions/ConnectedUnitsSubscriptionsSection.jsx',
    'src/components/subscriptions/HoldingPoolWalletSection.jsx',
    'src/components/subscriptions/BusinessInvoicesSection.jsx',
    'src/components/subscriptions/UnitSubscriptionManageModal.jsx',
    'src/components/subscriptions/BusinessCheckoutModal.jsx',
    'src/components/subscriptions/CheckoutCardFields.jsx',
    'src/components/subscriptions/CheckoutPixResultView.jsx',
    'src/components/subscriptions/RecurringPaymentBanner.jsx',
    'src/components/subscriptions/UnitSeatAdjustmentSection.jsx',
    'src/pages/SettingsMembersPage.jsx',
  ];
  for (const rel of jsxFiles) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    const lines = content.split(/\r?\n/).length;
    assert.ok(lines <= 350, `${rel} excede 350 linhas (${lines})`);
  }

  const cssFiles = [
    'src/pages/SubscriptionsPage.css',
    'src/components/subscriptions/HoldingPlansSection.css',
    'src/components/subscriptions/ConnectedUnitsSubscriptionsSection.css',
    'src/components/subscriptions/HoldingPoolWalletSection.css',
    'src/components/subscriptions/BusinessInvoicesSection.css',
    'src/components/subscriptions/UnitSubscriptionManageModal.css',
    'src/components/subscriptions/BusinessCheckoutModal.css',
    'src/components/subscriptions/RecurringPaymentBanner.css',
    'src/pages/SettingsMembersPage.css',
  ];
  for (const rel of cssFiles) {
    const css = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(/backdrop-filter/i.test(css), false, `${rel} não pode usar backdrop-filter`);
    assert.equal(/linear-gradient|radial-gradient/i.test(css), false, `${rel} não pode usar gradientes`);
    assert.equal(/#000000\b/i.test(css), false, `${rel} não pode usar preto puro #000000`);
  }
});

test('Preço customizado (Membro Fundador R$ 99) e pró-rata unificado de add-on na Holding', () => {
  const customSub = {
    plan_tier: 'enterprise',
    status: 'active',
    billing_cycle: 'monthly',
    custom_price_monthly_brl: 99,
    custom_price_label: 'Desconto Membro Fundador',
    current_period_start: '2026-11-18T18:34:43.713Z',
    current_period_end: '2026-12-18T18:34:43.713Z',
    extra_clinic_slots: 0,
    extra_domain_slots: 0,
  };
  assert.equal(resolveCustomPriceBrl(customSub, 'monthly'), 99);
  assert.equal(computeHoldingRecurringBrl({ planTier: 'enterprise', billingCycle: 'monthly', customBaseBrl: 99 }), 99);

  const bindCfg = buildHoldingBindConfig({ subscription: customSub, billingCycle: 'monthly' });
  assert.equal(bindCfg.recurringAmount, 99);

  const planMeta = resolveCheckoutSummaryMeta({
    kind: 'holding_plan',
    planId: 'enterprise',
    billingCycle: 'monthly',
    holdingSubscription: customSub,
  }, 0, HOLDING_ADDONS);
  assert.equal(planMeta.amountBrl, 99);

  const addonQuote = computeHoldingAddonProrataQuote({
    fullCycleAmount: 29,
    billingCycle: 'monthly',
    periodStart: '2026-12-01T00:00:00.000Z',
    periodEnd: '2026-12-31T00:00:00.000Z',
    status: 'active',
    nowMs: new Date('2026-12-16T00:00:00.000Z').getTime(),
  });
  assert.equal(addonQuote.isProrated, true);
  assert.equal(addonQuote.remainingDays, 15);
  assert.equal(addonQuote.amountDueNow, 14.5);

  const summaryWithHolding = summarizeConsolidatedUnitsBilling({
    assets: [],
    subscriptionsByClinic: {},
    invoicesByClinic: {},
    holdingSubscription: customSub,
    holdingInvoices: [
      { id: 'inv-h1', clinic_id: null, status: 'open', total_brl: 99 },
      { id: 'inv-h2', clinic_id: null, status: 'failed', total_brl: 250 },
      { id: 'inv-h3', clinic_id: 'c1', status: 'open', total_brl: 150 },
    ],
  });
  assert.equal(summaryWithHolding.holdingPaidMonthlyBrl, 99);
  assert.equal(summaryWithHolding.totalOpenInvoicesBrl, 99);

  assert.equal(isGatewayPreapprovalId('manual'), false);
  assert.equal(isGatewayPreapprovalId('ORD01XYZ'), false);
  assert.equal(isGatewayPreapprovalId('2c9380849999abcdef'), true);

  const missingAlert = evaluateBusinessRecurringAlertState({
    subscription: { ...customSub, payment_gateway: 'manual', payment_gateway_subscription_id: null },
    paymentMethods: [],
    assets: [
      {
        clinic_id: 'c1',
        alias_name: 'Unidade Centro',
        connection_status: 'active',
        billing_management_status: 'managed_by_holding',
        billing_payer_mode: 'holding_consolidated',
      },
    ],
    subscriptionsByClinic: {
      c1: { plan: 'professional', status: 'active', payment_gateway: 'manual' },
    },
    paymentMethodsByClinic: { c1: [] },
  });
  assert.equal(missingAlert.holdingNeedsRecurring, true);
  assert.equal(missingAlert.holdingNextAmountBrl, 99);
  assert.equal(missingAlert.unitsMissingRecurring.length, 1);
  assert.equal(missingAlert.shouldShowAlert, true);

  const farDueAlert = evaluateBusinessRecurringAlertState({
    subscription: {
      ...customSub,
      payment_gateway: 'manual',
      payment_gateway_subscription_id: null,
      current_period_end: '2026-12-18T18:34:43.713Z',
    },
    paymentMethods: [],
    assets: [
      {
        clinic_id: 'c1',
        alias_name: 'Unidade Centro',
        connection_status: 'active',
        billing_management_status: 'managed_by_holding',
        billing_payer_mode: 'holding_consolidated',
      },
    ],
    subscriptionsByClinic: {
      c1: {
        plan: 'professional',
        status: 'active',
        payment_gateway: 'manual',
        current_period_end: '2026-12-18T18:34:43.713Z',
      },
    },
    paymentMethodsByClinic: { c1: [] },
    nowMs: Date.parse('2026-12-02T12:00:00.000Z'),
  });
  assert.equal(farDueAlert.shouldShowAlert, true);
  assert.equal(farDueAlert.shouldShowStrip, false);

  const nearDueAlert = evaluateBusinessRecurringAlertState({
    subscription: {
      ...customSub,
      payment_gateway: 'manual',
      payment_gateway_subscription_id: null,
      current_period_end: '2026-12-18T18:34:43.713Z',
    },
    paymentMethods: [],
    assets: [],
    nowMs: Date.parse('2026-12-15T19:00:00.000Z'),
  });
  assert.equal(nearDueAlert.holdingNeedsStrip, true);
  assert.equal(nearDueAlert.shouldShowStrip, true);

  const unitNearDueAlert = evaluateBusinessRecurringAlertState({
    subscription: {
      ...customSub,
      payment_gateway: 'manual',
      payment_gateway_subscription_id: null,
      current_period_end: '2027-01-10T00:00:00.000Z',
    },
    paymentMethods: [],
    assets: [
      {
        clinic_id: 'c1',
        alias_name: 'Unidade Centro',
        connection_status: 'active',
        billing_management_status: 'managed_by_holding',
        billing_payer_mode: 'holding_consolidated',
      },
    ],
    subscriptionsByClinic: {
      c1: {
        plan: 'professional',
        status: 'active',
        payment_gateway: 'manual',
        current_period_end: '2026-12-18T18:34:43.713Z',
      },
    },
    paymentMethodsByClinic: { c1: [] },
    nowMs: Date.parse('2026-12-16T00:00:00.000Z'),
  });
  assert.equal(unitNearDueAlert.holdingNeedsStrip, false);
  assert.equal(unitNearDueAlert.unitsNeedingStrip.length, 1);
  assert.equal(unitNearDueAlert.shouldShowStrip, true);

  const pastDueAlert = evaluateBusinessRecurringAlertState({
    subscription: {
      ...customSub,
      status: 'past_due_grace',
      payment_gateway: 'manual',
      payment_gateway_subscription_id: null,
      current_period_end: null,
    },
    paymentMethods: [],
    assets: [],
    nowMs: Date.parse('2026-12-02T12:00:00.000Z'),
  });
  assert.equal(pastDueAlert.shouldShowStrip, true);

  const okAlert = evaluateBusinessRecurringAlertState({
    subscription: { ...customSub, payment_gateway: 'mercadopago', payment_gateway_subscription_id: '2c9380849999abcdef' },
    paymentMethods: [{ id: 'pm1', method_type: 'pix_automatic', status: 'active', is_default: true }],
    assets: [],
  });
  assert.equal(okAlert.holdingNeedsRecurring, false);
  assert.equal(okAlert.shouldShowAlert, false);
  assert.equal(okAlert.shouldShowStrip, false);
});

test('computeUnitSeatAdjustmentPreview calcula reequilíbrio de médicos e apoio na unidade', () => {
  const rebalanced = computeUnitSeatAdjustmentPreview({
    planId: 'professional',
    billingCycle: 'monthly',
    currentExtraDoctors: 2,
    currentExtraStaff: 0,
    targetExtraDoctors: 1,
    targetExtraStaff: 1,
  });
  assert.equal(rebalanced.currentRecurringBrl, 310);
  assert.equal(rebalanced.nextRecurringBrl, 254);
  assert.equal(rebalanced.deltaBrl, -56);
  assert.equal(rebalanced.requiresCheckout, false);
  assert.equal(rebalanced.newMaxDoctors, 2);
  assert.equal(rebalanced.newMaxStaff, 2);

  const upgradeSeats = computeUnitSeatAdjustmentPreview({
    planId: 'professional',
    billingCycle: 'monthly',
    currentExtraDoctors: 1,
    currentExtraStaff: 1,
    targetExtraDoctors: 2,
    targetExtraStaff: 1,
  });
  assert.equal(upgradeSeats.nextRecurringBrl, 334);
  assert.equal(upgradeSeats.requiresCheckout, true);
});
