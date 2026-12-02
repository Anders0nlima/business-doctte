import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  formatBrl,
  resolveCustomPriceBrl,
  computeUnitSeatAdjustmentPreview,
} from '../../utils/businessSubscriptionHelpers';

export default function UnitSeatAdjustmentSection({
  asset,
  subscription,
  canManageFinancial,
  onAdjustUnitSeats,
  onOpenUnitCheckout,
}) {
  const [targetExtraDoctors, setTargetExtraDoctors] = useState(
    Math.max(0, Number(subscription?.extra_doctors || 0))
  );
  const [targetExtraStaff, setTargetExtraStaff] = useState(
    Math.max(0, Number(subscription?.extra_staff || 0))
  );
  const [saving, setSaving] = useState(false);

  if (!subscription || ['canceled', 'expired'].includes(String(subscription.status || '').toLowerCase())) {
    return null;
  }

  const cycle = subscription.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const curDoctors = Math.max(0, Number(subscription.extra_doctors || 0));
  const curStaff = Math.max(0, Number(subscription.extra_staff || 0));
  const preview = computeUnitSeatAdjustmentPreview({
    planId: subscription.pending_plan_change || subscription.plan || 'professional',
    billingCycle: cycle,
    currentExtraDoctors: curDoctors,
    currentExtraStaff: curStaff,
    targetExtraDoctors,
    targetExtraStaff,
    customBasePrice: resolveCustomPriceBrl(subscription, cycle),
  });

  const handleApply = async () => {
    if (!preview.hasChange || !canManageFinancial) return;
    if (preview.requiresCheckout) {
      const addDocs = targetExtraDoctors - curDoctors;
      const addStaff = targetExtraStaff - curStaff;
      onOpenUnitCheckout?.({
        kind: 'unit_checkout',
        clinicId: asset.clinic_id,
        unitName: asset.alias_name || asset.clinic?.name || 'Unidade',
        checkoutMode: 'addon',
        addonType: addDocs > 0 ? 'extra_doctor' : 'extra_staff',
        addonQuantity: Math.max(1, addDocs > 0 ? addDocs : addStaff),
        billingCycle: cycle,
        unitSubscription: subscription,
      });
      return;
    }

    setSaving(true);
    try {
      await onAdjustUnitSeats({
        clinicId: asset.clinic_id,
        targetExtraDoctors,
        targetExtraStaff,
      });
      toast.success(`Vagas da unidade ajustadas para ${formatBrl(preview.nextRecurringBrl)}/${cycle === 'annual' ? 'ano' : 'mês'}.`);
    } catch (err) {
      toast.error(err?.message || 'Não foi possível ajustar as vagas da unidade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="um-seat-box">
      <div className="um-seat-head">
        <span>Vagas Extras ({preview.planName}: {preview.includedDoctors} méd. + {preview.includedStaff} ap. inclusos)</span>
        <strong>
          Previsto: {formatBrl(preview.nextRecurringBrl)}/{cycle === 'annual' ? 'ano' : 'mês'}
        </strong>
      </div>

      <div className="um-grid-2">
        <div className="um-seat-stepper-row">
          <div>
            <div className="um-seat-title">Médicos Extras</div>
            <div className="um-seat-meta">Total médicos: {preview.newMaxDoctors}</div>
          </div>
          <div className="um-stepper">
            <button
              type="button"
              className="um-step-btn"
              disabled={!canManageFinancial || targetExtraDoctors <= 0}
              onClick={() => setTargetExtraDoctors((v) => Math.max(0, v - 1))}
              aria-label="Reduzir médicos extras da unidade"
            >
              <Minus size={13} strokeWidth={1.75} />
            </button>
            <span className="um-step-val">{targetExtraDoctors}</span>
            <button
              type="button"
              className="um-step-btn"
              disabled={!canManageFinancial}
              onClick={() => setTargetExtraDoctors((v) => v + 1)}
              aria-label="Aumentar médicos extras da unidade"
            >
              <Plus size={13} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="um-seat-stepper-row">
          <div>
            <div className="um-seat-title">Apoio / Admin Extra</div>
            <div className="um-seat-meta">Total apoio: {preview.newMaxStaff}</div>
          </div>
          <div className="um-stepper">
            <button
              type="button"
              className="um-step-btn"
              disabled={!canManageFinancial || targetExtraStaff <= 0}
              onClick={() => setTargetExtraStaff((v) => Math.max(0, v - 1))}
              aria-label="Reduzir apoios extras da unidade"
            >
              <Minus size={13} strokeWidth={1.75} />
            </button>
            <span className="um-step-val">{targetExtraStaff}</span>
            <button
              type="button"
              className="um-step-btn"
              disabled={!canManageFinancial}
              onClick={() => setTargetExtraStaff((v) => v + 1)}
              aria-label="Aumentar apoios extras da unidade"
            >
              <Plus size={13} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {preview.hasChange && (
        <div className="um-actions-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!canManageFinancial || saving}
            onClick={handleApply}
          >
            {saving
              ? 'Aplicando...'
              : preview.requiresCheckout
                ? 'Contratar Aumento no Checkout'
                : 'Salvar Ajuste de Vagas'}
          </button>
        </div>
      )}
    </div>
  );
}
