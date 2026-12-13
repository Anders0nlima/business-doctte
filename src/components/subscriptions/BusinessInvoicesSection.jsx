import React, { useMemo, useState } from 'react';
import { Download, CreditCard, QrCode } from 'lucide-react';
import { formatBrl, buildInvoicesCsvContent } from '../../utils/businessSubscriptionHelpers';
import DataPanel from '../common/DataPanel';
import SelectDropdown from '../common/SelectDropdown';
import './BusinessInvoicesSection.css';

const INVOICE_STATUS_META = {
  paid: { label: 'Paga', tone: 'green' },
  open: { label: 'Em aberto', tone: 'orange' },
  pending: { label: 'Pendente', tone: 'orange' },
  past_due: { label: 'Vencida', tone: 'red' },
  failed: { label: 'Falhou', tone: 'red' },
  void: { label: 'Cancelada', tone: 'neutral' },
  refunded: { label: 'Estornada', tone: 'neutral' },
};

export default function BusinessInvoicesSection({
  invoices = [],
  paymentMethods = [],
  onPayInvoice,
  onBindHoldingMethod,
}) {
  const [scopeFilter, setScopeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const activeMethods = useMemo(
    () => paymentMethods.filter((pm) => pm.status === 'active' || pm.status === 'pending_authorization'),
    [paymentMethods]
  );
  const hasCreditCard = activeMethods.some((pm) => pm.method_type === 'credit_card' && pm.status === 'active');

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const isHolding = Boolean(inv.business_id && !inv.clinic_id);
      if (scopeFilter === 'holding' && !isHolding) return false;
      if (scopeFilter === 'units' && isHolding) return false;
      if (statusFilter === 'open' && !['open', 'pending', 'past_due', 'failed'].includes(inv.status)) {
        return false;
      }
      if (statusFilter === 'paid' && inv.status !== 'paid') return false;
      return true;
    });
  }, [invoices, scopeFilter, statusFilter]);

  const handleExportCsv = () => {
    const csv = buildInvoicesCsvContent(filteredInvoices);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `faturas-doctte-business-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="bi-section page-enter">
      <div className="bi-methods-card">
        <div>
          <div className="text-sm font-semibold text-primary">
            Meios de pagamento da Holding
          </div>
          <div className="text-xs text-muted" style={{ marginTop: 2 }}>
            {activeMethods.length === 0
              ? 'Nenhum método recorrente conectado para renovações automáticas.'
              : activeMethods
                  .map((pm) =>
                    pm.method_type === 'credit_card'
                      ? `${(pm.card_brand || 'Cartão').toUpperCase()} •••• ${pm.card_last4 || '0000'}${pm.is_default ? ' (Padrão)' : ''}`
                      : `Pix Automático${pm.status === 'pending_authorization' ? ' (Aguardando)' : ''}`
                  )
                  .join(' · ')}
          </div>
        </div>

        {onBindHoldingMethod && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBindHoldingMethod}>
            <CreditCard size={13} />
            <span>{hasCreditCard ? 'Trocar cartão' : 'Conectar pagamento'}</span>
          </button>
        )}
      </div>

      <DataPanel
        title="Histórico de faturas"
        count={filteredInvoices.length}
        toolbarExtra={
          <div className="bi-filters">
            <SelectDropdown
              size="toolbar"
              style={{ width: 'auto', minWidth: 215 }}
              value={scopeFilter}
              onChange={setScopeFilter}
              ariaLabel="Filtrar escopo das faturas"
              options={[
                { value: 'all', label: 'Todas (Holding + Unidades)' },
                { value: 'holding', label: 'Somente Holding / Lote / Pool' },
                { value: 'units', label: 'Somente unidades gerenciadas' },
              ]}
            />

            <SelectDropdown
              size="toolbar"
              style={{ width: 'auto', minWidth: 185 }}
              value={statusFilter}
              onChange={setStatusFilter}
              ariaLabel="Filtrar status das faturas"
              options={[
                { value: 'all', label: 'Todos os status' },
                { value: 'open', label: 'Em aberto / Pendentes' },
                { value: 'paid', label: 'Pagas' },
              ]}
            />
          </div>
        }
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            <Download size={13} />
            <span>Exportar CSV</span>
          </button>
        }
      >
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Fatura</th>
                <th>Origem / Unidade</th>
                <th>Descrição</th>
                <th style={{ textAlign: 'right' }}>Valor</th>
                <th>Status</th>
                <th>Vencimento</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="bi-empty-cell">
                    Nenhuma fatura encontrada neste filtro.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const statusMeta = INVOICE_STATUS_META[inv.status] || { label: inv.status, tone: 'neutral' };
                  const isPayable = ['open', 'pending', 'past_due', 'failed'].includes(inv.status);
                  const hasActivePix = Boolean(inv.pix_copy_paste && isPayable);

                  return (
                    <tr key={inv.id}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                        {inv.invoice_number || inv.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td>{inv.unit_name || 'Holding Corporativa'}</td>
                      <td>{inv.description || 'Cobrança Doctte'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatBrl(inv.total_brl)}</td>
                      <td>
                        <span className={`badge badge-${statusMeta.tone}`}>{statusMeta.label}</span>
                      </td>
                      <td>
                        {inv.due_date ? new Date(`${inv.due_date}T12:00:00`).toLocaleDateString('pt-BR') : '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {isPayable ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onPayInvoice(inv)}
                          >
                            {hasActivePix ? <QrCode size={13} /> : <CreditCard size={13} />}
                            <span>{hasActivePix ? 'Abrir Pix' : 'Quitar'}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted">
                            {inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('pt-BR') : '—'}
                          </span>
                        )}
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
