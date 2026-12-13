import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import {
  CAMPAIGN_STATUS_META,
  computeCampaignCtr,
  filterMediaCampaigns,
  isCategoryBlocked,
} from '../../utils/mediaHubHelpers';
import SegmentedControl from '../common/SegmentedControl';
import './MediaApprovalTab.css';

const FILTER_TABS = [
  { id: 'pending', label: 'Pendentes' },
  { id: 'approved', label: 'No ar na TV' },
  { id: 'archived', label: 'Pausadas / Recusadas' },
  { id: 'all', label: 'Todas' },
];

export default function MediaApprovalTab({
  campaigns = [],
  blockedCategories = [],
  metricsByCampaign = {},
  moderatingId = null,
  onPreview,
  onModerate,
}) {
  const [filter, setFilter] = useState('all');
  const visibleCampaigns = filterMediaCampaigns(campaigns, filter);

  return (
    <div className="ma-stack page-enter">
      <div>
        <SegmentedControl
          options={FILTER_TABS}
          value={filter}
          onChange={setFilter}
          ariaLabel="Filtrar campanhas de TV"
        />
      </div>

      <div key={filter} className="tab-panel-enter">
        {visibleCampaigns.length === 0 ? (
          <div className="ma-empty">
            Nenhuma campanha de TV encontrada para este filtro.
          </div>
        ) : (
          <div className="ma-cards-grid">
            {visibleCampaigns.map((camp) => {
              const statusMeta = CAMPAIGN_STATUS_META[camp.approval_status] || {
                label: camp.approval_status,
                badgeClass: 'badge-neutral',
              };
              const blockedByPolicy = isCategoryBlocked(camp.category, blockedCategories);
              const m = metricsByCampaign[camp.id] || { impressions: 0, clicks: 0, qr_scans: 0 };
              const isBusy = moderatingId === camp.id;

              return (
                <div key={camp.id} className="ma-card">
                  <div className="ma-card-top">
                    <div className="min-w-0">
                      <h4 className="ma-card-title truncate">{camp.title}</h4>
                      <div className="ma-card-meta">
                        {camp.advertiser_name} · {camp.category}
                        {camp.is_demo ? ' · Demo' : ''}
                      </div>
                    </div>
                    <span className={`badge ${statusMeta.badgeClass}`}>
                      {statusMeta.label}
                    </span>
                  </div>

                  {blockedByPolicy && (
                    <span className="badge badge-rose" style={{ alignSelf: 'flex-start' }}>
                      Categoria bloqueada pela holding
                    </span>
                  )}

                  <div className="ma-metrics-row">
                    <div>
                      <div className="ma-metric-label">Impressões</div>
                      <div className="ma-metric-val">{m.impressions}</div>
                    </div>
                    <div>
                      <div className="ma-metric-label">Scans QR</div>
                      <div className="ma-metric-val">{m.qr_scans}</div>
                    </div>
                    <div>
                      <div className="ma-metric-label">Engajamento</div>
                      <div className="ma-metric-val">{computeCampaignCtr(m.impressions, m.qr_scans)}</div>
                    </div>
                  </div>

                  <div className="ma-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onPreview(camp)}
                    >
                      <Eye size={13} />
                      <span>Prévia</span>
                    </button>

                    {camp.approval_status !== 'approved' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isBusy}
                        onClick={() => onModerate(camp.id, 'approved')}
                      >
                        Aprovar
                      </button>
                    )}

                    {camp.approval_status === 'approved' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isBusy}
                        onClick={() => onModerate(camp.id, 'paused')}
                      >
                        Pausar
                      </button>
                    )}

                    {camp.approval_status !== 'rejected' && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={isBusy}
                        onClick={() => {
                          const reason = window.prompt('Motivo da recusa (opcional):') || '';
                          onModerate(camp.id, 'rejected', reason);
                        }}
                      >
                        Recusar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
