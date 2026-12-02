import React from 'react';
import { formatCardExpiry, formatCardNumber } from '../../utils/mercadoPagoCardHelpers';

export default function CheckoutCardFields({
  cardNumber,
  cardExpiry,
  cardCvc,
  cardHolder,
  installments,
  allowInstallments = true,
  onChangeCardNumber,
  onChangeCardExpiry,
  onChangeCardCvc,
  onChangeCardHolder,
  onChangeInstallments,
}) {
  return (
    <>
      <label className="bcm-field">
        <span className="bcm-label">Número do Cartão de Crédito</span>
        <input
          type="text"
          required
          className="input-premium"
          value={cardNumber}
          onChange={(e) => onChangeCardNumber(formatCardNumber(e.target.value))}
        />
      </label>
      <div className="bcm-row-2">
        <label className="bcm-field">
          <span className="bcm-label">Validade (MM/AA)</span>
          <input
            type="text"
            required
            className="input-premium"
            value={cardExpiry}
            onChange={(e) => onChangeCardExpiry(formatCardExpiry(e.target.value))}
          />
        </label>
        <label className="bcm-field">
          <span className="bcm-label">CVV</span>
          <input
            type="text"
            required
            maxLength={4}
            className="input-premium"
            value={cardCvc}
            onChange={(e) => onChangeCardCvc(e.target.value.replace(/\D/g, ''))}
          />
        </label>
      </div>
      <div className="bcm-row-2">
        <label className="bcm-field">
          <span className="bcm-label">Titular impresso</span>
          <input
            type="text"
            required
            className="input-premium"
            value={cardHolder}
            onChange={(e) => onChangeCardHolder(e.target.value)}
          />
        </label>
        <label className="bcm-field">
          <span className="bcm-label">Parcelas</span>
          <select
            className="input-premium"
            value={installments}
            onChange={(e) => onChangeInstallments(e.target.value)}
          >
            <option value={1}>1x (Recorrente / À vista)</option>
            {allowInstallments && <option value={2}>2x sem juros</option>}
            {allowInstallments && <option value={3}>3x sem juros</option>}
          </select>
        </label>
      </div>
    </>
  );
}
