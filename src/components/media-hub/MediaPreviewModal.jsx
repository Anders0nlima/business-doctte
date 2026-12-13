import React from 'react';
import { X, QrCode, Monitor } from 'lucide-react';
import { extractYoutubeVideoId, CAMPAIGN_STATUS_META } from '../../utils/mediaHubHelpers';
import { useModalEscape } from '../../hooks/useModalEscape';
import './MediaPreviewModal.css';

export default function MediaPreviewModal({
  campaign,
  submitting = false,
  onClose,
  onModerate,
}) {
  useModalEscape(Boolean(campaign), onClose);

  if (!campaign) return null;

  const ytId = extractYoutubeVideoId(campaign.youtube_url);
  const statusInfo = CAMPAIGN_STATUS_META[campaign.approval_status] || {
    label: campaign.approval_status,
    badgeClass: 'badge-neutral',
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Prévia de exibição na TV"
    >
      <div className="modal-box" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{campaign.title}</h2>
            <p className="text-xs text-muted" style={{ marginTop: 2 }}>
              {campaign.advertiser_name} · {campaign.category}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="mh-tv-frame">
            <div className="mh-tv-topbar">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Monitor size={14} />
                Simulação do Painel de Chamada
              </span>
              <span>Pausa automática ao chamar paciente</span>
            </div>

            <div className="mh-tv-stage">
              <div className="mh-tv-media">
                {ytId ? (
                  <img
                    src={`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                    alt={campaign.title}
                  />
                ) : campaign.image_url ? (
                  <img src={campaign.image_url} alt={campaign.title} />
                ) : (
                  <span style={{ color: '#94a3b8', fontSize: '0.8125rem' }}>
                    Prévia visual em texto
                  </span>
                )}
              </div>

              <div className="mh-tv-sidebar">
                <span className="mh-tv-tag">{campaign.category}</span>
                <h4 className="mh-tv-ad-title">{campaign.title}</h4>
                {campaign.subtitle && <p className="mh-tv-ad-sub">{campaign.subtitle}</p>}

                <div className="mh-tv-qr-card">
                  <QrCode size={28} style={{ color: '#0f172a', flexShrink: 0 }} />
                  <div style={{ fontSize: '0.75rem', lineHeight: 1.35 }}>
                    <div style={{ fontWeight: 700 }}>Aponte a câmera para acessar</div>
                    {campaign.coupon_code ? (
                      <div>Cupom: <strong>{campaign.coupon_code}</strong></div>
                    ) : (
                      <div>{campaign.cta_label || 'Benefício para pacientes'}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span className={`badge ${statusInfo.badgeClass}`}>
            {statusInfo.label}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={() => onModerate(campaign.id, 'paused')}
            >
              Pausar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={() => {
                const reason = window.prompt('Motivo da recusa para o anunciante (opcional):') || '';
                onModerate(campaign.id, 'rejected', reason);
              }}
            >
              Recusar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={() => onModerate(campaign.id, 'approved')}
            >
              Aprovar na TV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
