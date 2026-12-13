import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, QrCode, CreditCard, CheckCircle2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { HOLDING_ADDONS } from '../../config/businessPlans';
import {
  formatBrl,
  resolveCheckoutSummaryMeta,
  validatePoolTopupAmount,
} from '../../utils/businessSubscriptionHelpers';
import {
  MP_PAYMENT_METHOD_IDS,
  detectCardBrand,
  formatCardExpiry,
  formatDocumentCpfCnpj,
  loadMercadoPagoSdk,
  translateMpError,
} from '../../utils/mercadoPagoCardHelpers';
import { businessSubscriptionService } from '../../services/businessSubscriptionService';
import { useModalEscape } from '../../hooks/useModalEscape';
import CheckoutPixResultView from './CheckoutPixResultView';
import CheckoutCardFields from './CheckoutCardFields';
import './BusinessCheckoutModal.css';

export default function BusinessCheckoutModal({ config, businessId, currentOrg, userEmail, onClose, onCompleted }) {
  const [topupAmount, setTopupAmount] = useState('250');
  const meta = useMemo(
    () => resolveCheckoutSummaryMeta(config, topupAmount, HOLDING_ADDONS),
    [config, topupAmount]
  );

  const [paymentMethod, setPaymentMethod] = useState(() => meta.defaultMethod || 'pix');
  const [payerName, setPayerName] = useState(currentOrg?.name || '');
  const [payerEmail, setPayerEmail] = useState(userEmail || '');
  const [payerDoc, setPayerDoc] = useState(currentOrg?.tax_id ? formatDocumentCpfCnpj(currentOrg.tax_id) : '');
  const [couponCode, setCouponCode] = useState('');
  const [mpPublicKey, setMpPublicKey] = useState(import.meta.env.VITE_MP_PUBLIC_KEY || '');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [installments, setInstallments] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pixResult, setPixResult] = useState(() => (config?.kind === 'pay_invoice' && config?.invoice?.pix_copy_paste ? { paymentId: config.invoice.gateway_payment_id, qrCode: config.invoice.pix_copy_paste, qrCodeBase64: config.invoice.pix_qr_code_base64 } : null));
  const [pendingRedirect, setPendingRedirect] = useState(null);
  const [invoiceId, setInvoiceId] = useState(config?.invoice?.id || null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [success, setSuccess] = useState(false);
  const mpRef = useRef(null);

  useModalEscape(true, () => (success ? onCompleted() : onClose()));

  useEffect(() => {
    if (!businessId) return;
    businessSubscriptionService.getHoldingCheckoutConfig(businessId).then((cfg) => {
      if (cfg?.mpPublicKey && !mpPublicKey) setMpPublicKey(cfg.mpPublicKey);
      if (cfg?.payerDefaultName) setPayerName((prev) => prev || cfg.payerDefaultName);
      if (cfg?.payerDefaultEmail) setPayerEmail((prev) => prev || cfg.payerDefaultEmail);
      if (cfg?.business?.cnpj) setPayerDoc((prev) => prev || formatDocumentCpfCnpj(cfg.business.cnpj));
    }).catch(() => {});
  }, [businessId, mpPublicKey]);

  useEffect(() => {
    if (paymentMethod !== 'credit_card' || !mpPublicKey) return;
    loadMercadoPagoSdk().then((ok) => {
      if (ok && window.MercadoPago && !mpRef.current) {
        try {
          mpRef.current = new window.MercadoPago(mpPublicKey, { locale: 'pt-BR' });
        } catch {
          // Guard de inicialização
        }
      }
    });
  }, [paymentMethod, mpPublicKey]);

  const isBindMode = config?.kind === 'bind_holding_method' || config?.kind === 'bind_unit_method';
  const isUnitTarget = Boolean(
    config?.kind === 'unit_checkout' ||
    config?.kind === 'unit_topup' ||
    config?.kind === 'bind_unit_method' ||
    (config?.kind === 'pay_invoice' && config?.invoice?.clinic_id && !config?.invoice?.business_id)
  );

  useEffect(() => {
    const activeId = pixResult?.paymentId || pendingRedirect?.subscriptionId;
    if (!activeId || success) return undefined;

    const timer = setInterval(async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = isUnitTarget
          ? await businessSubscriptionService.checkUnitPaymentStatus({ clinicId: config.clinicId || config.invoice?.clinic_id, businessId, paymentId: activeId, invoiceId })
          : await businessSubscriptionService.checkHoldingPaymentStatus({ businessId, paymentId: activeId, invoiceId });
        if (res?.paid || res?.bound) {
          setSuccess(true);
          toast.success('Pagamento confirmado com sucesso.');
        }
      } catch {
        // Polling silencioso
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [pixResult?.paymentId, pendingRedirect?.subscriptionId, success, config, businessId, invoiceId, isUnitTarget]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanDoc = payerDoc.replace(/\D/g, '');
    if (config.kind === 'holding_pool' || config.kind === 'unit_topup') {
      const check = validatePoolTopupAmount(topupAmount);
      if (!check.valid) return setErrorMsg(check.error);
    }
    if (paymentMethod !== 'pix_recurring_mp' && cleanDoc.length < 11) {
      return setErrorMsg('Informe CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
    }

    setSubmitting(true);
    try {
      let cardToken;
      let brandId;
      if (paymentMethod === 'credit_card') {
        if (!mpRef.current) throw new Error('Chave pública Mercado Pago não configurada.');
        const cleanNum = cardNumber.replace(/\D/g, '');
        brandId = detectCardBrand(cleanNum);
        const [mm, yy] = formatCardExpiry(cardExpiry).split('/');
        const tok = await mpRef.current.createCardToken({
          cardNumber: cleanNum,
          cardholderName: cardHolder || payerName,
          cardExpirationMonth: mm,
          cardExpirationYear: yy?.length === 4 ? yy : `20${yy || '00'}`,
          securityCode: cardCvc,
          identificationType: cleanDoc.length > 11 ? 'CNPJ' : 'CPF',
          identificationNumber: cleanDoc,
        });
        cardToken = tok?.id;
        if (!cardToken) throw new Error('Não foi possível tokenizar os dados do cartão.');
      }

      const common = {
        businessId,
        paymentMethod,
        name: payerName.trim(),
        email: payerEmail.trim(),
        cpf: cleanDoc,
        token: cardToken,
        paymentMethodId: brandId ? MP_PAYMENT_METHOD_IDS[brandId] : undefined,
        cardBrand: brandId || undefined,
        cardLast4: cardNumber.replace(/\D/g, '').slice(-4) || undefined,
        installments: Number(installments || 1),
      };

      const res = await businessSubscriptionService.executeModalCheckout({ config, businessId, common, topupAmount, couponCode });

      if (res?.isSubscriptionRedirect && res?.initPoint) {
        if (res.invoiceId) setInvoiceId(res.invoiceId);
        setPendingRedirect({ initPoint: res.initPoint, subscriptionId: res.subscriptionId || res.paymentId });
        window.open(res.initPoint, '_blank', 'noopener,noreferrer');
      } else if (res?.pix) {
        setPixResult(res.pix);
        setInvoiceId(res.invoice?.id || invoiceId);
      } else if (res?.bound || res?.activated || res?.status === 'approved') {
        setSuccess(true);
      }
    } catch (err) {
      setErrorMsg(translateMpError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualCheck = async () => {
    const activeId = pixResult?.paymentId || pendingRedirect?.subscriptionId;
    if (!activeId) return;
    setCheckingStatus(true);
    try {
      const res = isUnitTarget
        ? await businessSubscriptionService.checkUnitPaymentStatus({ clinicId: config.clinicId || config.invoice?.clinic_id, businessId, paymentId: activeId, invoiceId })
        : await businessSubscriptionService.checkHoldingPaymentStatus({ businessId, paymentId: activeId, invoiceId });
      if (res?.paid || res?.bound) setSuccess(true);
      else toast.info('Pagamento ainda não compensado pelo banco.');
    } catch (err) {
      toast.error(err?.message || 'Erro ao consultar status.');
    } finally {
      setCheckingStatus(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => (success ? onCompleted() : onClose())}>
      <div className="modal-box" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2>{meta.title}</h2>
            <p className="text-xs text-muted" style={{ marginTop: 2 }}>{meta.subtitle}</p>
          </div>
          <button type="button" className="modal-close" onClick={() => (success ? onCompleted() : onClose())} aria-label="Fechar checkout">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {success ? (
            <div className="bcm-success-box">
              <CheckCircle2 size={28} color="var(--success)" />
              <strong>Pagamento confirmado</strong>
              <span className="text-xs text-secondary">Os acessos, cotas e registros financeiros já foram atualizados.</span>
              <button type="button" className="btn btn-primary" onClick={onCompleted}>Concluir e atualizar painel</button>
            </div>
          ) : (
            <div className="bcm-grid">
              <div className="bcm-summary-panel">
                <div className="bcm-summary-heading">Resumo da cobrança</div>
                {config.kind === 'holding_batch' && (
                  <div className="bcm-batch-list">
                    {config.items.map((it) => (
                      <div key={it.clinicId} className="bcm-batch-row">
                        <span>{it.unitName}</span>
                        <strong>{formatBrl(it.amountBrl)}</strong>
                      </div>
                    ))}
                  </div>
                )}
                {(config.kind === 'holding_pool' || config.kind === 'unit_topup') && !pixResult && (
                  <label className="bcm-field">
                    <span className="bcm-label">Valor da recarga (R$)</span>
                    <input type="number" min={10} max={15000} step="10" className="input-premium" value={topupAmount} onChange={(e) => setTopupAmount(e.target.value)} />
                  </label>
                )}
                {config.kind === 'holding_plan' && !config.isProrataUpgrade && !pixResult && (
                  <label className="bcm-field">
                    <span className="bcm-label">Cupom corporativo (opcional)</span>
                    <input type="text" className="input-premium" placeholder="DOCTTE..." value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} />
                  </label>
                )}
                <div className="bcm-summary-total tabular-nums"><span>Total</span><span>{formatBrl(meta.amountBrl)}</span></div>
                <div className="bcm-helper-text" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={14} /><span>Processamento criptografado via Mercado Pago</span>
                </div>
              </div>

              <div className="bcm-form-panel">
                {pixResult || pendingRedirect ? (
                  <CheckoutPixResultView
                    pixResult={pixResult}
                    pendingRedirect={pendingRedirect}
                    amountBrl={meta.amountBrl}
                    copiedPix={copiedPix}
                    checkingStatus={checkingStatus}
                    onCopyPix={() => {
                      navigator.clipboard.writeText(pixResult.qrCode);
                      setCopiedPix(true);
                      setTimeout(() => setCopiedPix(false), 2000);
                    }}
                    onManualCheck={handleManualCheck}
                    onSwitchPaymentMethod={() => {
                      setPixResult(null);
                      setPendingRedirect(null);
                      setErrorMsg('');
                    }}
                  />
                ) : (
                  <form onSubmit={handleSubmit} className="bcm-form-panel">
                    <div className="bcm-methods-tabs">
                      {!meta.recurringOnly && (
                        <button type="button" className={`bcm-method-btn ${paymentMethod === 'pix' ? 'active' : ''}`} onClick={() => setPaymentMethod('pix')}>
                          <QrCode size={13} /> Pix instantâneo
                        </button>
                      )}
                      {!meta.pixOnly && (
                        <>
                          <button type="button" className={`bcm-method-btn ${paymentMethod === 'credit_card' ? 'active' : ''}`} onClick={() => setPaymentMethod('credit_card')}>
                            <CreditCard size={13} /> Crédito
                          </button>
                          {meta.allowPixRecurring && (
                            <button type="button" className={`bcm-method-btn ${paymentMethod === 'pix_recurring_mp' ? 'active' : ''}`} onClick={() => setPaymentMethod('pix_recurring_mp')}>
                              <QrCode size={13} /> Pix Automático
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    <div className="bcm-row-2">
                      <label className="bcm-field">
                        <span className="bcm-label">Nome / Razão Social</span>
                        <input type="text" required className="input-premium" value={payerName} onChange={(e) => setPayerName(e.target.value)} />
                      </label>
                      <label className="bcm-field">
                        <span className="bcm-label">CPF ou CNPJ</span>
                        <input type="text" required className="input-premium" value={payerDoc} onChange={(e) => setPayerDoc(formatDocumentCpfCnpj(e.target.value))} />
                      </label>
                    </div>

                    <label className="bcm-field">
                      <span className="bcm-label">E-mail de faturamento</span>
                      <input type="email" required className="input-premium" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} />
                    </label>

                    {paymentMethod === 'credit_card' && (
                      <CheckoutCardFields
                        cardNumber={cardNumber}
                        cardExpiry={cardExpiry}
                        cardCvc={cardCvc}
                        cardHolder={cardHolder}
                        installments={installments}
                        allowInstallments={Boolean(meta.allowInstallments)}
                        onChangeCardNumber={setCardNumber}
                        onChangeCardExpiry={setCardExpiry}
                        onChangeCardCvc={setCardCvc}
                        onChangeCardHolder={setCardHolder}
                        onChangeInstallments={setInstallments}
                      />
                    )}

                    {errorMsg && <div className="bcm-error-box">{errorMsg}</div>}
                    <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Processando...' : isBindMode ? (config?.nextBillingDate ? 'Vincular recorrência' : `Vincular e ativar (${formatBrl(meta.amountBrl)})`) : `Confirmar ${formatBrl(meta.amountBrl)}`}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
