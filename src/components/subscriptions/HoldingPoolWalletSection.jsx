import React, { useState } from 'react';
import { QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { formatBrl, canHoldingManageUnitBilling, validatePoolAllocationAmount } from '../../utils/businessSubscriptionHelpers';
import DataPanel from '../common/DataPanel';
import SelectDropdown from '../common/SelectDropdown';
import './HoldingPoolWalletSection.css';

const LEDGER_LABELS = {
  topup_pix: 'Recarga Pix',
  pool_allocation_to_clinic: 'Transferência para Unidade',
  usage_pool_debit: 'Excedente automático',
  refund: 'Estorno',
  manual_adjustment: 'Ajuste corporativo',
  cotapubli_tv_credit: 'Crédito Mídia TV (Cotapubli)',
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
    <section className="pool-section page-enter">
      <div className="pool-top-grid">
        <div className="pool-card">
          <div>
            <div className="pool-label">Saldo Pool corporativo</div>
            <div className="pool-balance-value tabular-nums">{formatBrl(availableBalance)}</div>
          </div>

          <p className="pool-hint">
            Créditos pré-pagos para transferir às unidades ou cobrir excedentes de IA e Telemedicina.
          </p>

          <div>
            <button type="button" className="btn btn-primary" onClick={onOpenPoolTopup}>
              <QrCode size={14} />
              <span>Recarregar Pool</span>
            </button>
          </div>
        </div>

        <form className="pool-card" onSubmit={handleTransfer}>
          <div>
            <div className="pool-label">Distribuir créditos para unidade</div>
            <div className="text-sm font-semibold text-primary" style={{ marginTop: 2 }}>
              Transferência imediata do saldo da holding
            </div>
          </div>

          <div className="pool-form-grid">
            <label className="pool-field">
              <span className="pool-field-label">Unidade destino</span>
              <SelectDropdown
                value={resolvedClinicId}
                onChange={setSelectedClinicId}
                disabled={managedUnits.length === 0 || transferring}
                ariaLabel="Unidade destino"
                options={
                  managedUnits.length === 0
                    ? [{ value: '', label: 'Nenhuma unidade autorizada' }]
                    : managedUnits.map((unit) => ({
                        value: unit.clinic_id,
                        label: unit.alias_name || unit.clinic?.name || 'Unidade',
                      }))
                }
              />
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

      <DataPanel title="Extrato do Pool corporativo" count={poolLedger.length}>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th>Descrição</th>
                <th style={{ textAlign: 'right' }}>Valor</th>
                <th style={{ textAlign: 'right' }}>Saldo após</th>
              </tr>
            </thead>
            <tbody>
              {poolLedger.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 28 }} className="text-muted">
                    Nenhuma movimentação no Pool corporativo ainda.
                  </td>
                </tr>
              ) : (
                poolLedger.map((entry) => {
                  const amt = Number(entry.amount_brl || 0);
                  return (
                    <tr key={entry.id}>
                      <td className="text-secondary">{new Date(entry.created_at).toLocaleDateString('pt-BR')}</td>
                      <td>
                        <span className="badge badge-neutral badge-tag">
                          {LEDGER_LABELS[entry.entry_type] || entry.entry_type}
                        </span>
                      </td>
                      <td>{entry.description}</td>
                      <td style={{ textAlign: 'right' }} className={amt >= 0 ? 'pool-amount-plus' : 'pool-amount-minus'}>
                        {amt >= 0 ? `+${formatBrl(amt)}` : formatBrl(amt)}
                      </td>
                      <td style={{ textAlign: 'right' }} className="font-semibold">
                        {formatBrl(entry.balance_after_brl)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </DataPanel>
    </section>
  );
}
