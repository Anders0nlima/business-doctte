import React from 'react';
import { formatCardExpiry, formatCardNumber } from '../../utils/mercadoPagoCardHelpers';
import SelectDropdown from '../common/SelectDropdown';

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
          <SelectDropdown
            value={String(installments)}
            onChange={(val) => onChangeInstallments(String(val))}
            ariaLabel="Parcelas"
            options={[
              { value: '1', label: '1x (Recorrente / À vista)' },
              ...(allowInstallments
                ? [
                    { value: '2', label: '2x sem juros' },
                    { value: '3', label: '3x sem juros' },
                  ]
                : []),
            ]}
          />
        </label>
      </div>
    </>
  );
}
