import React from 'react';
import { CreditCard, QrCode, X } from 'lucide-react';
import { formatBrl } from '../../utils/businessSubscriptionHelpers';
import './RecurringPaymentBanner.css';

function formatDueDate(dateValue) {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toLocaleDateString('pt-BR');
}

export default function RecurringPaymentBanner({
  variant = 'notice',
  recurringAlert,
  onConnectMethod,
  onViewUnits,
  onDismiss,
}) {
  const isStrip = variant === 'strip';
  const isVisible = isStrip
    ? Boolean(recurringAlert?.shouldShowStrip)
    : Boolean(recurringAlert?.shouldShowAlert);
  if (!isVisible) return null;

  const {
    holdingNeedsRecurring,
    holdingNeedsStrip,
    holdingPendingAuthorization,
    holdingPlanName,
    holdingNextAmountBrl,
    holdingNextBillingDate,
    unitsMissingRecurring = [],
    unitsNeedingStrip = [],
  } = recurringAlert;

  const dueLabel = formatDueDate(holdingNextBillingDate);
  const unitsCount = unitsMissingRecurring.length;
  const stripForHolding = Boolean(holdingNeedsStrip);
  const stripUnitsCount = unitsNeedingStrip.length || unitsCount;

  if (isStrip) {
    const stripText = stripForHolding
      ? holdingPendingAuthorization
        ? `${holdingPlanName}: autorização de recorrência pendente no Mercado Pago.`
        : `${holdingPlanName} sem Pix Automático ou Cartão conectado.`
      : `${stripUnitsCount} ${stripUnitsCount === 1 ? 'unidade está' : 'unidades estão'} sem Pix Automático ou Cartão conectado.`;

    return (
      <div className="rpb-strip" role="status">
        <div className="rpb-strip-content">
          <span className="status-dot warning" aria-hidden="true" />
          <span>{stripText}</span>
          {stripForHolding && dueLabel && (
            <span className="rpb-meta">
              Próx. ciclo: <strong>{dueLabel}</strong> ({formatBrl(holdingNextAmountBrl)})
            </span>
          )}
        </div>

        <div className="rpb-strip-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => (stripForHolding ? onConnectMethod?.('credit_card') : onViewUnits?.())}
          >
            <CreditCard size={13} />
            <span>{stripForHolding ? 'Conectar pagamento' : 'Revisar unidades'}</span>
          </button>
          {onDismiss && (
            <button
              type="button"
              className="rpb-dismiss-btn"
              onClick={onDismiss}
              aria-label="Ocultar aviso"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rpb-notice" role="alert">
      <div className="rpb-notice-main">
        <span className="status-dot warning" style={{ marginTop: 6 }} aria-hidden="true" />
        <div className="rpb-notice-text">
          <div className="rpb-notice-title">
            {holdingNeedsRecurring
              ? holdingPendingAuthorization
                ? 'Autorização de pagamento recorrente pendente'
                : 'Nenhum meio recorrente conectado para renovação'
              : `${unitsCount} ${unitsCount === 1 ? 'unidade centralizada' : 'unidades centralizadas'} sem recorrência`}
          </div>
          <p className="rpb-notice-desc">
            {holdingNeedsRecurring ? (
              <>
                Seu plano <strong>{holdingPlanName}</strong> está sem cobrança automática
                {dueLabel ? (
                  <> — próxima renovação em <strong>{dueLabel}</strong> ({formatBrl(holdingNextAmountBrl)}).</>
                ) : (
                  '. Conecte Cartão ou Pix Automático para evitar atraso na renovação.'
                )}
              </>
            ) : (
              <>
                Unidades sem pagamento recorrente vinculado:{' '}
                <strong>{unitsMissingRecurring.map((u) => u.unitName).join(', ')}</strong>.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="rpb-notice-actions">
        {holdingNeedsRecurring ? (
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onConnectMethod?.('pix_recurring_mp')}
            >
              <QrCode size={13} />
              <span>Pix Automático</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onConnectMethod?.('credit_card')}
            >
              <CreditCard size={13} />
              <span>Vincular cartão</span>
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onViewUnits}>
            Gerenciar unidades
          </button>
        )}
      </div>
    </div>
  );
}
