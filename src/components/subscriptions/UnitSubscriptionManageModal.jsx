import React, { useState } from 'react';
import { X, CreditCard, QrCode, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { CRM_UNIT_PLANS, CRM_UNIT_ADDONS } from '../../config/businessPlans';
import {
  formatBrl,
  compareCrmTiers,
  canHoldingManageUnitBilling,
  buildUnitBindConfig,
  getUnitProrataEstimate,
} from '../../utils/businessSubscriptionHelpers';
import UnitSeatAdjustmentSection from './UnitSeatAdjustmentSection';
import './UnitSubscriptionManageModal.css';

export default function UnitSubscriptionManageModal({
  isOpen,
  asset,
  subscription,
  spendCap,
  paymentMethods = [],
  onClose,
  onSaveGovernance,
  onSaveSpendCap,
  onOpenUnitCheckout,
  onDowngradeOrCancelUnit,
  onAdjustUnitSeats,
}) {
  const [payerMode, setPayerMode] = useState(asset?.billing_payer_mode || 'clinic_self');
  const [poolFallback, setPoolFallback] = useState(Boolean(asset?.pool_fallback_enabled));
  const [poolAllowance, setPoolAllowance] = useState(
    asset?.pool_monthly_allowance_brl != null ? String(asset.pool_monthly_allowance_brl) : ''
  );
  const [capEnabled, setCapEnabled] = useState(Boolean(spendCap?.is_enabled));
  const [monthlyCap, setMonthlyCap] = useState(String(spendCap?.monthly_cap_brl ?? 200));
  const [selectedPlan, setSelectedPlan] = useState(subscription?.plan || 'professional');
  const [billingCycle, setBillingCycle] = useState(subscription?.billing_cycle === 'annual' ? 'annual' : 'monthly');
  const [savingGov, setSavingGov] = useState(false);
  const [savingCap, setSavingCap] = useState(false);

  if (!isOpen || !asset) return null;

  const unitName = asset.alias_name || asset.clinic?.name || 'Unidade';
  const currentPlan = subscription?.plan || 'professional';
  const tierDiff = compareCrmTiers(currentPlan, selectedPlan);
  const canManageFinancial = canHoldingManageUnitBilling(asset);
  const activeUnitPm =
    paymentMethods.find((pm) => pm.status === 'active' && pm.is_default) ||
    paymentMethods.find((pm) => pm.status === 'active') ||
    null;

  const handleSaveGov = async () => {
    setSavingGov(true);
    try {
      await onSaveGovernance({
        assetId: asset.id,
        payerMode,
        poolFallbackEnabled: poolFallback,
        poolMonthlyAllowanceBrl: poolAllowance.trim() === '' ? null : Number(poolAllowance),
      });
      toast.success('Governança financeira da unidade salva.');
    } catch (err) {
      toast.error(err?.message || 'Erro ao salvar governança.');
    } finally {
      setSavingGov(false);
    }
  };

  const handleSaveCap = async () => {
    setSavingCap(true);
    try {
      await onSaveSpendCap({
        clinicId: asset.clinic_id,
        isEnabled: capEnabled,
        monthlyCapBrl: Number(monthlyCap || 0),
      });
      toast.success('Teto mensal de consumo (Spend Cap) atualizado.');
    } catch (err) {
      toast.error(err?.message || 'Erro ao atualizar teto de gastos.');
    } finally {
      setSavingCap(false);
    }
  };

  const handleApplyPlanAction = async () => {
    if (tierDiff < 0 && subscription?.status === 'active') {
      await onDowngradeOrCancelUnit({
        type: 'downgrade',
        clinicId: asset.clinic_id,
        targetPlan: selectedPlan,
        billingCycle,
      });
      return;
    }

    const isProrataUpgrade = tierDiff > 0 && subscription?.status === 'active';
    onOpenUnitCheckout({
      kind: 'unit_checkout',
      clinicId: asset.clinic_id,
      unitName,
      checkoutMode: 'subscription',
      planId: selectedPlan,
      billingCycle,
      unitSubscription: subscription,
      isProrataUpgrade,
      prorataAmount: isProrataUpgrade
        ? getUnitProrataEstimate({
            currentPlan,
            targetPlan: selectedPlan,
            billingCycle,
            periodStart: subscription?.current_period_start,
            periodEnd: subscription?.current_period_end,
            status: subscription?.status,
          })
        : undefined,
    });
  };

  return (
    <div className="um-overlay" onClick={onClose}>
      <div className="um-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Gerenciar ${unitName}`}>
        <div className="um-header">
          <div>
            <h2 className="um-title">Gerenciar Assinatura — {unitName}</h2>
            <p className="um-subtitle">
              Saldo pré-pago atual: <strong>{formatBrl(subscription?.prepaid_credit_balance_brl || 0)}</strong> • Status:{' '}
              <strong>{subscription?.status || 'trial'}</strong>
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Fechar modal">
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="um-section">
          <div className="um-section-title">Governança de Pagamento & Pool Corporativo</div>
          <div className="um-grid-2">
            <label className="um-field">
              <span className="um-label">Responsável pelo Pagamento</span>
              <select className="input-premium" value={payerMode} onChange={(e) => setPayerMode(e.target.value)}>
                <option value="holding_consolidated">Holding centraliza e paga (oculta cobrança no CRM)</option>
                <option value="clinic_self">Clínica paga sua própria fatura no CRM</option>
              </select>
            </label>

            <label className="um-field">
              <span className="um-label">Franquia Mensal no Pool (Opcional, R$)</span>
              <input
                type="number"
                min={0}
                step="10"
                className="input-premium"
                placeholder="Sem limite extra"
                value={poolAllowance}
                onChange={(e) => setPoolAllowance(e.target.value)}
              />
            </label>
          </div>

          <div className="um-switch-row">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={poolFallback}
                onChange={(e) => setPoolFallback(e.target.checked)}
              />
              <span>Usar Pool Corporativo como fallback automático se o saldo pré-pago da clínica acabar</span>
            </label>
            <button type="button" className="btn btn-secondary" disabled={savingGov} onClick={handleSaveGov}>
              {savingGov ? 'Salvando...' : 'Salvar Governança'}
            </button>
          </div>
        </div>

        <div className="um-section">
          <div className="um-section-title">Plano CRM & Add-ons da Unidade</div>
          <div className="um-grid-2" style={{ alignItems: 'center' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Plano atual: <strong>{CRM_UNIT_PLANS[currentPlan]?.name || currentPlan}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button
                type="button"
                className={`btn ${billingCycle === 'monthly' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setBillingCycle('monthly')}
              >
                Mensal
              </button>
              <button
                type="button"
                className={`btn ${billingCycle === 'annual' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setBillingCycle('annual')}
              >
                Anual
              </button>
            </div>
          </div>

          <div className="um-plan-pills">
            {Object.values(CRM_UNIT_PLANS).map((plan) => (
              <button
                key={plan.id}
                type="button"
                className={`um-plan-btn ${selectedPlan === plan.id ? 'active' : ''}`}
                onClick={() => setSelectedPlan(plan.id)}
              >
                <div className="um-plan-btn-name">{plan.name}</div>
                <div className="um-plan-btn-price">
                  {formatBrl(billingCycle === 'annual' ? plan.priceAnnual : plan.priceMonthly)}/{billingCycle === 'annual' ? 'ano' : 'mês'}
                </div>
              </button>
            ))}
          </div>

          <div className="um-actions-row">
            {Object.values(CRM_UNIT_ADDONS).map((addon) => (
              <button
                key={addon.id}
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  onOpenUnitCheckout({
                    kind: 'unit_checkout',
                    clinicId: asset.clinic_id,
                    unitName,
                    checkoutMode: 'addon',
                    addonType: addon.id,
                    billingCycle: addon.kind === 'one_time' ? 'one_time' : billingCycle,
                    unitSubscription: subscription,
                  })
                }
              >
                <Plus size={13} strokeWidth={1.75} />
                {addon.label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!canManageFinancial}
              title={canManageFinancial ? 'Vincular cartão ou Pix automático para cobrança recorrente da unidade' : 'Aguardando aprovação PIN financeira da clínica'}
              onClick={() => onOpenUnitCheckout(buildUnitBindConfig({ asset, subscription }))}
            >
              <CreditCard size={14} strokeWidth={1.75} />
              {activeUnitPm?.method_type === 'credit_card'
                ? `Cartão •••• ${activeUnitPm.card_last4 || '0000'}`
                : 'Vincular Cartão Recorrente'}
            </button>
            <button type="button" className="btn btn-primary" onClick={handleApplyPlanAction}>
              <CreditCard size={14} strokeWidth={1.75} />
              {tierDiff < 0 ? 'Agendar Downgrade' : tierDiff > 0 ? 'Fazer Upgrade' : 'Renovar / Pagar Plano'}
            </button>
          </div>

          <UnitSeatAdjustmentSection
            asset={asset}
            subscription={subscription}
            canManageFinancial={canManageFinancial}
            onAdjustUnitSeats={onAdjustUnitSeats}
            onOpenUnitCheckout={onOpenUnitCheckout}
          />
        </div>

        <div className="um-section">
          <div className="um-section-title">Teto de Gastos Variáveis (Spend Cap) & Recarga</div>
          <div className="um-grid-2" style={{ alignItems: 'end' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8125rem' }}>
              <input type="checkbox" checked={capEnabled} onChange={(e) => setCapEnabled(e.target.checked)} />
              <span>Ativar teto mensal (Spend Cap)</span>
            </label>
            <label className="um-field">
              <span className="um-label">Limite Mensal (R$)</span>
              <input
                type="number"
                min={0}
                step="10"
                className="input-premium"
                value={monthlyCap}
                disabled={!capEnabled}
                onChange={(e) => setMonthlyCap(e.target.value)}
              />
            </label>
          </div>
          <div className="um-actions-row" style={{ justifyContent: 'space-between' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                onOpenUnitCheckout({
                  kind: 'unit_topup',
                  clinicId: asset.clinic_id,
                  unitName,
                })
              }
            >
              <QrCode size={14} strokeWidth={1.75} />
              Recarga Pix na Clínica
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ color: '#b91c1c' }}
                onClick={() => onDowngradeOrCancelUnit({ type: 'cancel', clinicId: asset.clinic_id })}
              >
                Cancelar Assinatura
              </button>
              <button type="button" className="btn btn-primary" disabled={savingCap} onClick={handleSaveCap}>
                {savingCap ? 'Salvando...' : 'Salvar Teto'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
