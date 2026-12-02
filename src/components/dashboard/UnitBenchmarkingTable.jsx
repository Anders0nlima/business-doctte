import React from 'react';
import { formatCurrencyBRL, formatPercentage } from '../../utils/multiClinicHelpers';

export default function UnitBenchmarkingTable({ benchmarking = [] }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3
            className="text-xs font-bold text-primary"
            style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
          >
            Ranking de Unidades (Benchmarking Multi-Clínica)
          </h3>
          <p className="text-xs text-muted">
            Comparativo direto de produtividade, ticket e retenção entre as clínicas
          </p>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Unidade / Região</th>
              <th style={{ textAlign: 'right' }}>Faturamento</th>
              <th style={{ textAlign: 'right' }}>Consultas</th>
              <th style={{ textAlign: 'right' }}>Ticket Médio</th>
              <th style={{ textAlign: 'right' }}>No-Show</th>
              <th style={{ textAlign: 'right' }}>Conversão Leads</th>
              <th style={{ textAlign: 'right' }}>Espera Média</th>
            </tr>
          </thead>
          <tbody>
            {benchmarking.map((item, idx) => (
              <tr key={item.clinicId}>
                <td>
                  <div className="font-semibold text-primary flex items-center gap-2">
                    <span
                      style={{
                        fontSize: '0.625rem',
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        backgroundColor: 'var(--bg-tertiary)',
                        color: 'var(--text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                      }}
                    >
                      {idx + 1}
                    </span>
                    {item.name}
                  </div>
                  <div className="text-xs text-muted" style={{ fontSize: '0.6875rem' }}>
                    {item.region}
                  </div>
                </td>
                <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {formatCurrencyBRL(item.revenue)}
                </td>
                <td style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {item.completedAppointments} / {item.totalAppointments}
                </td>
                <td style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {formatCurrencyBRL(item.averageTicket)}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <span className={item.noShowRate > 20 ? 'text-danger font-semibold' : 'text-secondary'}>
                    {formatPercentage(item.noShowRate)}
                  </span>
                </td>
                <td style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {formatPercentage(item.conversionRate)}
                </td>
                <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                  {item.averageWaitMinutes > 0 ? `${item.averageWaitMinutes} min` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

