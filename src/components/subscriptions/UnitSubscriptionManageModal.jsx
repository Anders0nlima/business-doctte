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
import { useModalEscape } from '../../hooks/useModalEscape';
import SegmentedControl from '../common/SegmentedControl';
import SelectDropdown from '../common/SelectDropdown';
import ToggleSwitch from '../common/ToggleSwitch';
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

  useModalEscape(Boolean(isOpen && asset), onClose);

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
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Gerenciar ${unitName}`}
      >
        <div className="modal-header">
          <div>
            <h2>Gerenciar assinatura — {unitName}</h2>
            <p className="text-xs text-muted" style={{ marginTop: 2 }}>
              Saldo pré-pago: <strong>{formatBrl(subscription?.prepaid_credit_balance_brl || 0)}</strong> · Status:{' '}
              <strong>{subscription?.status || 'trial'}</strong>
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar modal">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body um-body">
          <div className="um-section">
            <div className="um-section-title">Governança de pagamento e Pool</div>
            <div className="um-grid-2">
              <label className="um-field">
                <span className="um-label">Responsável pelo pagamento</span>
                <SelectDropdown
                  value={payerMode}
                  onChange={setPayerMode}
                  ariaLabel="Responsável pelo pagamento"
                  options={[
                    { value: 'holding_consolidated', label: 'Holding centraliza e paga' },
                    { value: 'clinic_self', label: 'Clínica paga sua própria fatura' },
                  ]}
                />
              </label>

              <label className="um-field">
                <span className="um-label">Franquia mensal no Pool (R$)</span>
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
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <ToggleSwitch
                  size="sm"
                  checked={poolFallback}
                  onChange={(e) => setPoolFallback(e.target.checked)}
                  ariaLabel="Usar Pool como fallback se o saldo da clínica acabar"
                />
                <span>Usar Pool como fallback se o saldo da clínica acabar</span>
              </label>
              <button type="button" className="btn btn-secondary btn-sm" disabled={savingGov} onClick={handleSaveGov}>
                {savingGov ? 'Salvando...' : 'Salvar governança'}
              </button>
            </div>
          </div>

          <div className="um-section">
            <div className="um-section-head">
              <div>
                <div className="um-section-title">Plano CRM e vagas extras</div>
                <div className="text-xs text-muted">
                  Plano atual: <strong>{CRM_UNIT_PLANS[currentPlan]?.name || currentPlan}</strong>
                </div>
              </div>
              <SegmentedControl
                value={billingCycle}
                onChange={setBillingCycle}
                ariaLabel="Ciclo de cobrança da unidade"
                options={[
                  { id: 'monthly', label: 'Mensal' },
                  { id: 'annual', label: 'Anual' },
                ]}
              />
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
                  className="btn btn-secondary btn-sm"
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
                  <Plus size={13} />
                  <span>{addon.label}</span>
                </button>
              ))}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!canManageFinancial}
                title={canManageFinancial ? 'Vincular pagamento recorrente' : 'Aguardando aprovação PIN'}
                onClick={() => onOpenUnitCheckout(buildUnitBindConfig({ asset, subscription }))}
              >
                <CreditCard size={13} />
                <span>
                  {activeUnitPm?.method_type === 'credit_card'
                    ? `Cartão •••• ${activeUnitPm.card_last4 || '0000'}`
                    : 'Vincular cartão'}
                </span>
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleApplyPlanAction}>
                <CreditCard size={13} />
                <span>{tierDiff < 0 ? 'Agendar downgrade' : tierDiff > 0 ? 'Fazer upgrade' : 'Renovar plano'}</span>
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

          <div className="um-section um-section-last">
            <div className="um-section-title">Teto mensal de gastos e recarga</div>
            <div className="um-grid-2" style={{ alignItems: 'end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.8125rem', cursor: 'pointer' }}>
                <ToggleSwitch
                  size="sm"
                  checked={capEnabled}
                  onChange={(e) => setCapEnabled(e.target.checked)}
                  ariaLabel="Ativar teto mensal (Spend Cap)"
                />
                <span>Ativar teto mensal (Spend Cap)</span>
              </label>
              <label className="um-field">
                <span className="um-label">Limite mensal (R$)</span>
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
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  onOpenUnitCheckout({
                    kind: 'unit_topup',
                    clinicId: asset.clinic_id,
                    unitName,
                  })
                }
              >
                <QrCode size={13} />
                <span>Recarga Pix</span>
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: '#dc2626' }}
                  onClick={() => onDowngradeOrCancelUnit({ type: 'cancel', clinicId: asset.clinic_id })}
                >
                  Cancelar assinatura
                </button>
                <button type="button" className="btn btn-primary btn-sm" disabled={savingCap} onClick={handleSaveCap}>
                  {savingCap ? 'Salvando...' : 'Salvar teto'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
