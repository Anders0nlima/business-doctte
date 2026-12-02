import React from 'react';
import { Copy, Check, CheckCircle2, RefreshCw, ExternalLink } from 'lucide-react';
import { formatBrl } from '../../utils/businessSubscriptionHelpers';

export default function CheckoutPixResultView({
  pixResult,
  pendingRedirect,
  amountBrl,
  copiedPix,
  checkingStatus,
  onCopyPix,
  onManualCheck,
  onSwitchPaymentMethod,
}) {
  const qrBase64 = pixResult?.qrCodeBase64 || pixResult?.pixQrCodeBase64;

  if (pendingRedirect?.initPoint) {
    return (
      <div className="bcm-pix-box">
        <div className="bcm-status-line">
          <CheckCircle2 size={18} strokeWidth={1.75} style={{ color: 'var(--accent-primary)' }} />
          <span>Autorização recorrente gerada no Mercado Pago</span>
        </div>
        <p className="bcm-helper-text">
          Conclua a vinculação do Pix Automático na aba do Mercado Pago ({formatBrl(amountBrl)}). Assim que aprovado, o status será atualizado automaticamente.
        </p>
        <div className="bcm-pix-actions">
          {onSwitchPaymentMethod && (
            <button type="button" className="btn btn-ghost" onClick={onSwitchPaymentMethod}>
              Trocar forma de pagamento
            </button>
          )}
          <a
            href={pendingRedirect.initPoint}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            <ExternalLink size={14} strokeWidth={1.75} />
            Abrir Mercado Pago
          </a>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={checkingStatus}
            onClick={onManualCheck}
          >
            <RefreshCw size={14} strokeWidth={1.75} />
            {checkingStatus ? 'Verificando...' : 'Já concluí a autorização'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bcm-pix-box">
      <div className="bcm-status-line">
        <strong>Pix gerado: {formatBrl(amountBrl)}</strong>
        <span>Aguardando compensação automática</span>
      </div>

      {qrBase64 && (
        <div className="bcm-qr-frame">
          <img
            src={`data:image/png;base64,${qrBase64}`}
            alt="QR Code Pix Doctte"
            className="bcm-qr-img"
          />
        </div>
      )}

      {pixResult?.qrCode && (
        <div className="bcm-copy-row">
          <input
            type="text"
            readOnly
            className="input-premium bcm-copy-input"
            value={pixResult.qrCode}
            aria-label="Código Pix Copia e Cola"
          />
          <button type="button" className="btn btn-secondary" onClick={onCopyPix}>
            {copiedPix ? <Check size={14} strokeWidth={1.75} /> : <Copy size={14} strokeWidth={1.75} />}
            {copiedPix ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      )}

      <div className="bcm-pix-actions">
        {onSwitchPaymentMethod && (
          <button type="button" className="btn btn-ghost" onClick={onSwitchPaymentMethod}>
            Alterar forma de pagamento
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={checkingStatus}
          onClick={onManualCheck}
        >
          <RefreshCw size={14} strokeWidth={1.75} />
          {checkingStatus ? 'Consultando banco...' : 'Já paguei via Pix'}
        </button>
      </div>
    </div>
  );
}
