import React from 'react';
import './PageSkeleton.css';

export default function PageSkeleton({
  kpiCount = 4,
  showChart = false,
  rowsCount = 5,
}) {
  return (
    <div className="page-stack page-skeleton" aria-busy="true" aria-label="Carregando dados">
      <div className="page-skeleton-header">
        <div className="skeleton-block" style={{ width: 240, height: 26 }} />
        <div className="skeleton-block" style={{ width: 320, height: 14, marginTop: 8 }} />
      </div>

      {kpiCount > 0 && (
        <div
          className="page-skeleton-kpis"
          style={{ gridTemplateColumns: `repeat(${Math.min(kpiCount, 4)}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: kpiCount }).map((_, idx) => (
            <div key={idx} className="page-skeleton-kpi-card">
              <div className="skeleton-block" style={{ width: '55%', height: 12 }} />
              <div className="skeleton-block" style={{ width: '70%', height: 28, marginTop: 12 }} />
              <div className="skeleton-block" style={{ width: '48%', height: 11, marginTop: 10 }} />
            </div>
          ))}
        </div>
      )}

      {showChart && (
        <div className="card">
          <div className="skeleton-block" style={{ width: 200, height: 14, marginBottom: 18 }} />
          <div className="skeleton-block" style={{ width: '100%', height: 220 }} />
        </div>
      )}

      {rowsCount > 0 && (
        <div className="list-panel">
          <div className="list-panel-header">
            <div className="skeleton-block" style={{ width: 180, height: 16 }} />
            <div className="skeleton-block" style={{ width: 140, height: 32 }} />
          </div>
          <div className="page-skeleton-rows">
            {Array.from({ length: rowsCount }).map((_, idx) => (
              <div key={idx} className="page-skeleton-row">
                <div className="skeleton-block" style={{ width: '28%', height: 14 }} />
                <div className="skeleton-block" style={{ width: '22%', height: 14 }} />
                <div className="skeleton-block" style={{ width: '18%', height: 14 }} />
                <div className="skeleton-block" style={{ width: '14%', height: 14 }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
