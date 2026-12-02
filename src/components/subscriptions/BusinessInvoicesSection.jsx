import React, { useMemo, useState } from 'react';
import { Download, CreditCard, QrCode } from 'lucide-react';
import { formatBrl, buildInvoicesCsvContent } from '../../utils/businessSubscriptionHelpers';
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
    <section className="bi-section">
      <div className="bi-methods-card">
        <div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
            Meios de Pagamento da Holding
          </div>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Vinculados automaticamente ao assinar planos White-Label ou quitar faturas no checkout.
          </div>
        </div>

        <div className="bi-methods-list">
          {activeMethods.length === 0 ? (
            <span className="badge badge-neutral">Nenhum método recorrente ativo</span>
          ) : (
            activeMethods.map((pm) => (
              <div key={pm.id} className="bi-method-chip">
                <CreditCard size={14} strokeWidth={1.75} style={{ color: 'var(--accent-primary)' }} />
                <span>
                  {pm.method_type === 'credit_card'
                    ? `${(pm.card_brand || 'Cartão').toUpperCase()} •••• ${pm.card_last4 || '0000'}`
                    : 'Pix Automático Mercado Pago'}
                </span>
                {pm.status === 'pending_authorization' ? (
                  <span className="badge badge-neutral">Aguardando</span>
                ) : (
                  pm.is_default && <span className="badge badge-blue">Padrão</span>
                )}
              </div>
            ))
          )}
          {onBindHoldingMethod && (
            <button type="button" className="btn btn-secondary" onClick={onBindHoldingMethod}>
              <CreditCard size={14} strokeWidth={1.75} />
              {hasCreditCard ? 'Trocar Cartão Recorrente' : 'Conectar Pix ou Cartão'}
            </button>
          )}
        </div>
      </div>

      <div className="bi-toolbar">
        <div className="bi-filters">
          <select
            className="input-premium bi-select"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            aria-label="Filtrar escopo das faturas"
          >
            <option value="all">Todas (Holding + Unidades)</option>
            <option value="holding">Somente Holding / Lote / Pool</option>
            <option value="units">Somente Unidades Gerenciadas</option>
          </select>

          <select
            className="input-premium bi-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrar status das faturas"
          >
            <option value="all">Todos os status</option>
            <option value="open">Em aberto / Pendentes</option>
            <option value="paid">Pagas</option>
          </select>
        </div>

        <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
          <Download size={14} strokeWidth={1.75} />
          Exportar CSV
        </button>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Fatura</th>
                <th>Origem / Unidade</th>
                <th>Descrição</th>
                <th>Valor</th>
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
                      <td style={{ fontWeight: 600 }}>{formatBrl(inv.total_brl)}</td>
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
                            className="btn btn-primary"
                            onClick={() => onPayInvoice(inv)}
                          >
                            {hasActivePix ? <QrCode size={13} strokeWidth={1.75} /> : <CreditCard size={13} strokeWidth={1.75} />}
                            {hasActivePix ? 'Abrir Pix' : 'Quitar Agora'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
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
      </div>
    </section>
  );
}
