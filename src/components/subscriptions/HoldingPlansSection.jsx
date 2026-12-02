import React from 'react';
import { Check, Layers, Plus, CreditCard } from 'lucide-react';
import { HOLDING_PLANS, HOLDING_ADDONS } from '../../config/businessPlans';
import {
  formatBrl,
  calculateAnnualSavingsPct,
  getHoldingProrataEstimate,
  resolveCustomPriceBrl,
  computeHoldingRecurringBrl,
} from '../../utils/businessSubscriptionHelpers';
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
      })
    : 0;

  return (
    <section className="hp-section">
      <div className="hp-status-banner">
        <div className="hp-status-meta">
          <div className="hp-status-heading">
            <Layers size={16} strokeWidth={1.75} style={{ color: 'var(--accent-primary)' }} />
            <span className="hp-status-title">{limits?.planConfig?.name || 'Business Standard'}</span>
            <span className={`badge ${currentTier === 'standard' ? 'badge-neutral' : 'badge-green'}`}>
              {subscription?.cancel_at_period_end ? 'Cancelamento agendado' : 'Ativo na Holding'}
            </span>
            {activeCustomPrice !== null && subscription?.custom_price_label && (
              <span className="hp-custom-badge">{subscription.custom_price_label}</span>
            )}
          </div>
          <div className="hp-status-quotas">
            <span>
              Unidades ativas: <strong>{activeUnitsCount} / {limits?.maxClinics ?? 10}</strong>
            </span>
            <span>
              Domínios próprios: <strong>{customDomainsCount} / {limits?.maxDomains ?? 0}</strong>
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
          <div className="hp-cycle-toggle" role="tablist" aria-label="Ciclo de cobrança da Holding">
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === 'monthly'}
              className={`hp-cycle-btn ${billingCycle === 'monthly' ? 'active' : ''}`}
              onClick={() => onBillingCycleChange('monthly')}
            >
              Mensal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === 'annual'}
              className={`hp-cycle-btn ${billingCycle === 'annual' ? 'active' : ''}`}
              onClick={() => onBillingCycleChange('annual')}
            >
              Anual (17% off)
            </button>
          </div>

          {onBindMethod && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onBindMethod}
            >
              <CreditCard size={14} strokeWidth={1.75} />
              {activeMethod?.method_type === 'credit_card'
                ? `Cartão •••• ${activeMethod.card_last4 || '0000'}`
                : activeMethod
                  ? 'Pix Automático Ativo'
                  : 'Conectar Pix ou Cartão'}
            </button>
          )}

          {currentTier !== 'standard' && !subscription?.cancel_at_period_end && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submittingCancel}
              onClick={onCancelPlan}
            >
              {submittingCancel ? 'Cancelando...' : 'Voltar ao Standard'}
            </button>
          )}
        </div>
      </div>

      <div className="hp-plans-grid">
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
            ctaLabel = `Upgrade Pró-Rata (${formatBrl(prorata.amountDueNow)})`;
          }

          return (
            <div key={tierId} className={`hp-plan-card ${isCurrent ? 'current' : ''}`}>
              <div>
                <div className="hp-plan-head">
                  <div>
                    <div className="hp-plan-name">{plan.name}</div>
                    <div className="hp-plan-tagline">{plan.tagline}</div>
                  </div>
                  <span className={`badge ${isCurrent ? 'badge-blue' : 'badge-neutral'}`}>
                    {isCurrent ? 'Ativo' : plan.badge}
                  </span>
                </div>

                <div className="hp-plan-price">
                  <span className="hp-plan-value">{price === 0 ? 'Gratuito' : formatBrl(price)}</span>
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
                    <span className="hp-custom-badge">{subscription.custom_price_label}</span>
                  </div>
                )}

                <ul className="hp-plan-features" style={{ marginTop: 14 }}>
                  {plan.features.map((feat) => (
                    <li key={feat} className="hp-plan-feature">
                      <Check size={14} strokeWidth={1.75} />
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

      <div className="hp-addons-card">
        <div className="hp-addons-title">Adicionais de Escala da Holding</div>
        <div className="hp-addons-grid">
          {Object.values(HOLDING_ADDONS).map((addon) => {
            const addonPrice = billingCycle === 'annual' ? addon.priceAnnual : addon.priceMonthly;
            return (
              <div key={addon.id} className="hp-addon-item">
                <div>
                  <div className="hp-addon-name">{addon.name}</div>
                  <div className="hp-addon-desc">{addon.description}</div>
                </div>
                <div className="hp-addon-footer">
                  <span className="hp-addon-price">
                    {formatBrl(addonPrice)}/{billingCycle === 'annual' ? 'ano' : 'mês'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => onSelectAddon(addon.id)}
                  >
                    <Plus size={14} strokeWidth={1.75} />
                    Contratar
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
