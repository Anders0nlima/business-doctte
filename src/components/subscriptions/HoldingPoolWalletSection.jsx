import React, { useState } from 'react';
import { Wallet, ArrowRightLeft, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { formatBrl, canHoldingManageUnitBilling, validatePoolAllocationAmount } from '../../utils/businessSubscriptionHelpers';
import './HoldingPoolWalletSection.css';

const LEDGER_LABELS = {
  topup_pix: 'Recarga Pix',
  pool_allocation_to_clinic: 'Transferência para Unidade',
  usage_pool_debit: 'Excedente automático',
  refund: 'Estorno',
  manual_adjustment: 'Ajuste corporativo',
};

export default function HoldingPoolWalletSection({
  poolWallet,
  poolLedger = [],
  assets = [],
  onOpenPoolTopup,
  onAllocateToClinic,
}) {
  const managedUnits = assets.filter((a) => canHoldingManageUnitBilling(a));
  const [selectedClinicId, setSelectedClinicId] = useState(managedUnits[0]?.clinic_id || '');
  const [amountInput, setAmountInput] = useState('50');
  const [transferring, setTransferring] = useState(false);

  const availableBalance = Number(poolWallet?.prepaid_balance_brl || 0);
  const resolvedClinicId =
    managedUnits.some((u) => u.clinic_id === selectedClinicId)
      ? selectedClinicId
      : managedUnits[0]?.clinic_id || '';

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!resolvedClinicId) {
      toast.error('Nenhuma unidade autorizou a gestão financeira pela Holding.');
      return;
    }

    const check = validatePoolAllocationAmount(amountInput, availableBalance);
    if (!check.valid) {
      toast.error(check.error);
      return;
    }

    setTransferring(true);
    try {
      await onAllocateToClinic({
        clinicId: resolvedClinicId,
        amountBrl: check.amountBrl,
      });
      toast.success(`Crédito de ${formatBrl(check.amountBrl)} transferido para a unidade.`);
    } catch (err) {
      toast.error(err?.message || 'Falha ao transferir créditos do Pool.');
    } finally {
      setTransferring(false);
    }
  };

  return (
    <section className="pool-section">
      <div className="pool-top-grid">
        <div className="pool-card">
          <div className="pool-balance-head">
            <div>
              <div className="pool-label">Saldo Pool Corporativo</div>
              <div className="pool-balance-value">{formatBrl(availableBalance)}</div>
            </div>
            <Wallet size={18} strokeWidth={1.75} style={{ color: 'var(--accent-primary)' }} />
          </div>

          <p className="pool-hint">
            Créditos pré-pagos centralizados (Pix ou Cartão) para transferir sob demanda às unidades aprovadas ou cobrir excedentes de IA e Telemedicina automaticamente.
          </p>

          <div>
            <button type="button" className="btn btn-primary" onClick={onOpenPoolTopup}>
              <QrCode size={15} strokeWidth={1.75} />
              Recarregar Pool (Pix / Cartão)
            </button>
          </div>
        </div>

        <form className="pool-card" onSubmit={handleTransfer}>
          <div className="pool-balance-head">
            <div>
              <div className="pool-label">Distribuir Créditos para Unidade</div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>
                Transferência atômica imediata
              </div>
            </div>
            <ArrowRightLeft size={16} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />
          </div>

          <div className="pool-form-grid">
            <label className="pool-field">
              <span className="pool-field-label">Unidade destino</span>
              <select
                className="input-premium"
                value={resolvedClinicId}
                onChange={(e) => setSelectedClinicId(e.target.value)}
                disabled={managedUnits.length === 0 || transferring}
              >
                {managedUnits.length === 0 ? (
                  <option value="">Nenhuma unidade autorizada</option>
                ) : (
                  managedUnits.map((unit) => (
                    <option key={unit.clinic_id} value={unit.clinic_id}>
                      {unit.alias_name || unit.clinic?.name || 'Unidade'}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="pool-field">
              <span className="pool-field-label">Valor (R$)</span>
              <input
                type="number"
                min={5}
                max={10000}
                step="0.01"
                className="input-premium"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                disabled={managedUnits.length === 0 || transferring}
              />
            </label>

            <button
              type="submit"
              className="btn btn-secondary"
              disabled={managedUnits.length === 0 || transferring}
            >
              {transferring ? 'Transferindo...' : 'Transferir'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="pool-label" style={{ marginBottom: 12 }}>
          Extrato do Pool Corporativo ({poolLedger.length})
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th>Descrição</th>
                <th>Valor</th>
                <th>Saldo Após</th>
              </tr>
            </thead>
            <tbody>
              {poolLedger.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 24 }} className="text-muted">
                    Nenhuma movimentação no Pool Corporativo ainda.
                  </td>
                </tr>
              ) : (
                poolLedger.map((entry) => {
                  const amt = Number(entry.amount_brl || 0);
                  return (
                    <tr key={entry.id}>
                      <td>{new Date(entry.created_at).toLocaleDateString('pt-BR')}</td>
                      <td>
                        <span className="badge badge-neutral">
                          {LEDGER_LABELS[entry.entry_type] || entry.entry_type}
                        </span>
                      </td>
                      <td>{entry.description}</td>
                      <td className={amt >= 0 ? 'pool-amount-plus' : 'pool-amount-minus'}>
                        {amt >= 0 ? `+${formatBrl(amt)}` : formatBrl(amt)}
                      </td>
                      <td className="font-semibold">{formatBrl(entry.balance_after_brl)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
