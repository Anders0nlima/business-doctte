/**
 * @file src/utils/mercadoPagoCardHelpers.js
 * Utilitários puros e loader sob demanda do Mercado Pago SDK v2 para checkout corporativo.
 */

const MP_SDK_URL = 'https://sdk.mercadopago.com/js/v2';

export const MP_PAYMENT_METHOD_IDS = {
  visa: 'visa',
  mastercard: 'master',
  elo: 'elo',
  amex: 'amex',
  hipercard: 'hipercard',
};

const MP_ERROR_TRANSLATIONS = {
  cc_rejected_bad_filled_card_number: 'O número do cartão está incorreto.',
  cc_rejected_bad_filled_date: 'Data de validade do cartão inválida.',
  cc_rejected_bad_filled_security_code: 'Código de segurança (CVV) inválido.',
  cc_rejected_insufficient_amount: 'Limite ou saldo insuficiente no cartão.',
  cc_rejected_call_for_authorize: 'Necessário autorizar a compra com a operadora.',
  cc_rejected_high_risk: 'Pagamento recusado por prevenção antifraude.',
  'Invalid card_number': 'Número do cartão inválido.',
  'Invalid expiration_date': 'Data de validade inválida.',
  'Invalid security_code_length': 'Tamanho do CVV inválido.',
  'Invalid identification_number': 'CPF ou CNPJ do titular inválido.',
  'Invalid cardholder_name': 'Nome do titular no cartão inválido.',
};

export function translateMpError(err) {
  let msg = '';
  if (typeof err === 'string') msg = err;
  else if (Array.isArray(err)) msg = err.map((e) => e?.message || JSON.stringify(e)).join(', ');
  else msg = err?.message || 'Erro ao processar pagamento.';

  for (const [key, ptMsg] of Object.entries(MP_ERROR_TRANSLATIONS)) {
    if (msg.includes(key)) return ptMsg;
  }
  return msg;
}

export function loadMercadoPagoSdk() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.MercadoPago) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${MP_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.MercadoPago)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = MP_SDK_URL;
    script.async = true;
    script.onload = () => resolve(Boolean(window.MercadoPago));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function detectCardBrand(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  if (/^(4011|4312|4389|4514|4576|5041|5066|509|6277|6362|6363|650|6516|6550)/.test(digits)) return 'elo';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^(606282|3841)/.test(digits)) return 'hipercard';
  return '';
}

export function formatDocumentCpfCnpj(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return digits
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

export function formatCardNumber(raw) {
  return String(raw || '')
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatCardExpiry(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}
