import React from 'react';
import { AlertCircle, CreditCard, QrCode, X } from 'lucide-react';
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
        : `${holdingPlanName} sem Pix Automático ou Cartão conectado para faturas recorrentes.`
      : `${stripUnitsCount} ${stripUnitsCount === 1 ? 'unidade gerenciada está' : 'unidades gerenciadas estão'} sem Pix Automático ou Cartão conectado.`;

    return (
      <div className="rpb-strip" role="status">
        <div className="rpb-strip-content">
          <span className="rpb-icon-pill">
            <AlertCircle size={14} strokeWidth={1.75} />
          </span>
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
            className="rpb-strip-btn"
            onClick={() => (stripForHolding ? onConnectMethod?.('credit_card') : onViewUnits?.())}
          >
            <CreditCard size={13} strokeWidth={1.75} />
            <span>{stripForHolding ? 'Conectar Pix ou Cartão' : 'Revisar Unidades'}</span>
          </button>
          {onDismiss && (
            <button
              type="button"
              className="rpb-dismiss-btn"
              onClick={onDismiss}
              aria-label="Ocultar aviso"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rpb-notice" role="alert">
      <div className="rpb-notice-main">
        <div className="rpb-notice-icon-wrap">
          <AlertCircle size={16} strokeWidth={1.75} />
        </div>
        <div className="rpb-notice-text">
          <div className="rpb-notice-title">
            {holdingNeedsRecurring
              ? holdingPendingAuthorization
                ? 'Autorização de pagamento recorrente pendente'
                : 'Nenhum Pix Automático ou Cartão conectado para faturas recorrentes'
              : `${unitsCount} ${unitsCount === 1 ? 'unidade centralizada' : 'unidades centralizadas'} sem recorrência vinculada`}
          </div>
          <p className="rpb-notice-desc">
            {holdingNeedsRecurring ? (
              <>
                Seu plano <strong>{holdingPlanName}</strong> está sem cobrança automática vinculada
                {dueLabel ? (
                  <> — a próxima renovação em <strong>{dueLabel}</strong> ({formatBrl(holdingNextAmountBrl)}) exigirá quitação manual caso não conecte um meio recorrente.</>
                ) : (
                  '. Conecte um Cartão de Crédito ou autorize o Pix Automático para evitar atraso na renovação.'
                )}
              </>
            ) : (
              <>
                As seguintes unidades com pagamento pela Holding estão sem Pix Automático ou Cartão conectado:{' '}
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
              className="btn btn-secondary"
              onClick={() => onConnectMethod?.('pix_recurring_mp')}
            >
              <QrCode size={14} strokeWidth={1.75} />
              <span>Autorizar Pix Automático</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onConnectMethod?.('credit_card')}
            >
              <CreditCard size={14} strokeWidth={1.75} />
              <span>Vincular Cartão</span>
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-secondary" onClick={onViewUnits}>
            <span>Gerenciar Unidades</span>
          </button>
        )}
      </div>
    </div>
  );
}
