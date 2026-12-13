import React, { useMemo, useState } from 'react';
import { formatCurrencyBRL, formatPercentage } from '../../utils/multiClinicHelpers';
import DataPanel from '../common/DataPanel';

export default function UnitBenchmarkingTable({ benchmarking = [] }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return benchmarking;
    return benchmarking.filter(
      (item) =>
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.region || '').toLowerCase().includes(q)
    );
  }, [benchmarking, searchTerm]);

  return (
    <DataPanel
      title="Ranking de unidades"
      count={filtered.length}
      subtitle="Comparativo de faturamento, produtividade e retenção"
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Buscar unidade ou região..."
      enableSlashShortcut
    >
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 44 }}>#</th>
              <th>Unidade</th>
              <th style={{ textAlign: 'right' }}>Faturamento</th>
              <th style={{ textAlign: 'right' }}>Consultas</th>
              <th style={{ textAlign: 'right' }}>Ticket médio</th>
              <th style={{ textAlign: 'right' }}>No-show</th>
              <th style={{ textAlign: 'right' }}>Conversão</th>
              <th style={{ textAlign: 'right' }}>Espera média</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 28 }} className="text-muted">
                  Nenhuma unidade encontrada para o filtro informado.
                </td>
              </tr>
            ) : (
              filtered.map((item, idx) => (
                <tr key={item.clinicId}>
                  <td className="text-muted" style={{ fontWeight: 600 }}>
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td>
                    <div className="font-semibold text-primary">{item.name}</div>
                    {item.region && (
                      <div className="text-xs text-muted">{item.region}</div>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>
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
              ))
            )}
          </tbody>
        </table>
      </div>
    </DataPanel>
  );
}
