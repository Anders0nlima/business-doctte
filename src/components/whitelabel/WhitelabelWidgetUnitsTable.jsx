import React from 'react';
import { Code2 } from 'lucide-react';

export default function WhitelabelWidgetUnitsTable({
  readinessSummary = [],
  onSelectUnit,
}) {
  return (
    <div className="wl-widget-card">
      <div className="flex items-center gap-2">
        <Code2 style={{ width: 15, height: 15, color: 'var(--text-secondary)' }} strokeWidth={1.75} />
        <span className="text-sm font-semibold text-primary">Disponibilidade por Unidade</span>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Unidade</th>
              <th>Slug no CRM</th>
              <th>Status do Widget</th>
              <th style={{ width: 120 }}>Ação</th>
            </tr>
          </thead>
          <tbody>
            {readinessSummary.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-muted" style={{ textAlign: 'center', padding: 16 }}>
                  Nenhuma clínica ativa conectada ao portfólio.
                </td>
              </tr>
            ) : (
              readinessSummary.map(({ asset, pubProfile, readiness }) => (
                <tr key={asset.clinic_id}>
                  <td className="font-semibold text-primary">
                    {asset.alias_name || asset.clinic?.name || 'Unidade'}
                  </td>
                  <td className="text-secondary" style={{ fontFamily: 'monospace' }}>
                    {pubProfile?.slug || '—'}
                  </td>
                  <td>
                    <span className={`badge ${readiness.badgeClass}`}>{readiness.label}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                      disabled={!readiness.ready}
                      onClick={() => onSelectUnit?.(asset.clinic_id)}
                    >
                      Usar código
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
