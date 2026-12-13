import React from 'react';

export default function WhitelabelWidgetUnitsTable({
  readinessSummary = [],
  onSelectUnit,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span className="text-sm font-semibold text-primary">Disponibilidade por unidade</span>

      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Unidade</th>
              <th>Slug no CRM</th>
              <th>Status</th>
              <th style={{ width: 110, textAlign: 'right' }}>Ação</th>
            </tr>
          </thead>
          <tbody>
            {readinessSummary.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-muted" style={{ textAlign: 'center', padding: 16 }}>
                  Nenhuma clínica ativa conectada.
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
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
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
