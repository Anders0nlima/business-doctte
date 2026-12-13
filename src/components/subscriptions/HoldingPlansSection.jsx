import React from 'react';
import { Check, Plus, CreditCard } from 'lucide-react';
import { HOLDING_PLANS, HOLDING_ADDONS } from '../../config/businessPlans';
import {
  formatBrl,
  calculateAnnualSavingsPct,
  getHoldingProrataEstimate,
  resolveCustomPriceBrl,
  computeHoldingRecurringBrl,
} from '../../utils/businessSubscriptionHelpers';
import SegmentedControl from '../common/SegmentedControl';
import './HoldingPlansSection.css';

const PLAN_ORDER = ['standard', 'whitelabel', 'enterprise'];

export default function HoldingPlansSection({
  subscription,
  limits,
  paymentMethods = [],
  activeUnitsCount = 0,
  customDomainsCount = 0,
  billingCycle,
  onBillingCycleChange,
  onSelectPlan,
  onSelectAddon,
  onBindMethod,
  onCancelPlan,
  submittingCancel = false,
}) {
  const currentTier = limits?.activeTier || 'standard';
  const currentIdx = PLAN_ORDER.indexOf(currentTier);
  const periodEndFormatted = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString('pt-BR')
    : null;
  const activeMethod = paymentMethods.find((pm) => pm.status === 'active' && pm.is_default) ||
    paymentMethods.find((pm) => pm.status === 'active');
  const activeCustomPrice = resolveCustomPriceBrl(subscription, subscription?.billing_cycle || billingCycle);
  const nextCycleTotalBrl = currentTier !== 'standard'
    ? computeHoldingRecurringBrl({
        planTier: currentTier,
        billingCycle: subscription?.billing_cycle || billingCycle,
        extraClinicSlots: subscription?.extra_clinic_slots || 0,
        extraDomainSlots: subscription?.extra_domain_slots || 0,
        customBaseBrl: activeCustomPrice,
        patientAppAdFree: Boolean(subscription?.patient_app_ad_free),
      })
    : 0;

  return (
    <section className="hp-section page-enter">
      <div className="hp-status-banner">
        <div className="hp-status-meta">
          <div className="hp-status-heading">
            <span className="hp-status-title">{limits?.planConfig?.name || 'Business Standard'}</span>
            <span className={`badge ${currentTier === 'standard' ? 'badge-neutral' : 'badge-green'}`}>
              {subscription?.cancel_at_period_end ? 'Cancelamento agendado' : 'Ativo na Holding'}
            </span>
            {activeCustomPrice !== null && subscription?.custom_price_label && (
              <span className="badge badge-green">{subscription.custom_price_label}</span>
            )}
          </div>
          <div className="hp-status-quotas">
            <span>
              Unidades: <strong>{activeUnitsCount}/{limits?.maxClinics ?? 10}</strong>
            </span>
            <span>
              Domínios: <strong>{customDomainsCount}/{limits?.maxDomains ?? 0}</strong>
            </span>
            {periodEndFormatted && (
              <span>
                Próximo ciclo: <strong>{periodEndFormatted}</strong>
                {nextCycleTotalBrl > 0 ? ` (${formatBrl(nextCycleTotalBrl)})` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="hp-toolbar">
          <SegmentedControl
            value={billingCycle}
            onChange={onBillingCycleChange}
            ariaLabel="Ciclo de cobrança da Holding"
            options={[
              { id: 'monthly', label: 'Mensal' },
              { id: 'annual', label: 'Anual (17% off)' },
            ]}
          />

          {onBindMethod && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBindMethod}>
              <CreditCard size={13} />
              <span>
                {activeMethod?.method_type === 'credit_card'
                  ? `Cartão •••• ${activeMethod.card_last4 || '0000'}`
                  : activeMethod
                    ? 'Pix Automático ativo'
                    : 'Conectar pagamento'}
              </span>
            </button>
          )}

          {currentTier !== 'standard' && !subscription?.cancel_at_period_end && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={submittingCancel}
              onClick={onCancelPlan}
            >
              {submittingCancel ? 'Cancelando...' : 'Voltar ao Standard'}
            </button>
          )}
        </div>
      </div>

      <div key={billingCycle} className="hp-plans-grid tab-panel-enter">
        {PLAN_ORDER.map((tierId) => {
          const plan = HOLDING_PLANS[tierId];
          const isCurrent = tierId === currentTier;
          const targetIdx = PLAN_ORDER.indexOf(tierId);
          const standardPrice = billingCycle === 'annual' ? plan.priceAnnual : plan.priceMonthly;
          const customCardPrice = isCurrent ? resolveCustomPriceBrl(subscription, billingCycle) : null;
          const price = customCardPrice !== null ? customCardPrice : standardPrice;
          const hasCustomDiscount = customCardPrice !== null && customCardPrice < standardPrice;
          const savingsPct = calculateAnnualSavingsPct(plan.priceMonthly, plan.priceAnnual);
          const prorata = getHoldingProrataEstimate({
            currentPlan: currentTier,
            targetPlan: tierId,
            billingCycle,
            periodStart: subscription?.current_period_start,
            periodEnd: subscription?.current_period_end,
            status: subscription?.status || 'active',
          });

          let ctaLabel = 'Assinar plano';
          if (isCurrent) ctaLabel = 'Plano atual';
          else if (targetIdx < currentIdx) ctaLabel = 'Agendar downgrade';
          else if (prorata.kind === 'immediate_prorata') {
            ctaLabel = `Upgrade (${formatBrl(prorata.amountDueNow)})`;
          }

          return (
            <div key={tierId} className={`hp-plan-card ${isCurrent ? 'current' : ''}`}>
              <div>
                <div className="hp-plan-head">
                  <div>
                    <div className="hp-plan-name">{plan.name}</div>
                    <div className="hp-plan-tagline">{plan.tagline}</div>
                  </div>
                  <span className={`badge ${isCurrent ? 'badge-blue' : 'badge-neutral badge-tag'}`}>
                    {isCurrent ? 'Ativo' : plan.badge}
                  </span>
                </div>

                <div className="hp-plan-price">
                  <span className="hp-plan-value tabular-nums">{price === 0 ? 'Gratuito' : formatBrl(price)}</span>
                  {price > 0 && (
                    <span className="hp-plan-period">
                      /{billingCycle === 'annual' ? 'ano' : 'mês'}
                      {billingCycle === 'annual' && savingsPct > 0 ? ` (${savingsPct}% off)` : ''}
                    </span>
                  )}
                  {hasCustomDiscount && (
                    <span className="hp-plan-price-strike">{formatBrl(standardPrice)}</span>
                  )}
                </div>

                {isCurrent && customCardPrice !== null && subscription?.custom_price_label && (
                  <div style={{ marginTop: 6 }}>
                    <span className="badge badge-green">{subscription.custom_price_label}</span>
                  </div>
                )}

                <ul className="hp-plan-features" style={{ marginTop: 14 }}>
                  {plan.features.map((feat) => (
                    <li key={feat} className="hp-plan-feature">
                      <Check size={13} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                className={`btn ${isCurrent ? 'btn-secondary' : 'btn-primary'} hp-cta-btn`}
                disabled={isCurrent}
                onClick={() => onSelectPlan(tierId, prorata)}
              >
                {ctaLabel}
              </button>
            </div>
          );
        })}
      </div>

      <div className="list-panel">
        <div className="list-panel-header">
          <h3 className="list-panel-title">Adicionais de escala da Holding</h3>
        </div>
        <div className="hp-addons-grid">
          {Object.values(HOLDING_ADDONS).map((addon) => {
            const addonPrice = billingCycle === 'annual' ? addon.priceAnnual : addon.priceMonthly;
            const isAlreadyActiveAdFree =
              addon.id === 'ad_free_patient_app' && Boolean(subscription?.patient_app_ad_free);
            return (
              <div key={addon.id} className="hp-addon-item">
                <div>
                  <div className="hp-addon-name">{addon.name}</div>
                  <div className="hp-addon-desc">{addon.description}</div>
                </div>
                <div className="hp-addon-footer">
                  <span className="hp-addon-price tabular-nums">
                    {formatBrl(addonPrice)}/{billingCycle === 'annual' ? 'ano' : 'mês'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isAlreadyActiveAdFree}
                    onClick={() => onSelectAddon(addon.id)}
                  >
                    {!isAlreadyActiveAdFree && <Plus size={13} />}
                    <span>{isAlreadyActiveAdFree ? 'Ativo na rede' : 'Contratar'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
