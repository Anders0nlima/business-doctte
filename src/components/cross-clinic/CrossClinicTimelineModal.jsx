import React from 'react';
import { X } from 'lucide-react';
import LoadingSpinner from '../common/LoadingSpinner';
import { useModalEscape } from '../../hooks/useModalEscape';

export default function CrossClinicTimelineModal({
  patient,
  timelineData = [],
  loading = false,
  onClose,
  maskCpf,
}) {
  useModalEscape(Boolean(patient), onClose);

  if (!patient) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Linha do tempo de ${patient.name}`}
      >
        <div className="modal-header">
          <div>
            <h2>Linha do tempo — {patient.name}</h2>
            <span className="text-xs text-muted" style={{ fontFamily: 'monospace' }}>
              CPF {maskCpf ? maskCpf(patient.cpf) : patient.cpf}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="Fechar modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: '8px 20px' }}>
          {loading ? (
            <LoadingSpinner message="Consultando prontuários entre unidades..." />
          ) : timelineData.length === 0 ? (
            <div className="text-xs text-muted" style={{ padding: '24px 0', textAlign: 'center' }}>
              Paciente autorizado sob consentimento da rede. Sem novos eventos cruzados.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {timelineData.map((event, idx) => {
                const rawDate = event.event_date || event.date;
                const formattedDate = rawDate
                  ? new Date(rawDate).toLocaleDateString('pt-BR')
                  : 'Data não informada';
                const isLast = idx === timelineData.length - 1;

                return (
                  <div
                    key={event.id || idx}
                    style={{
                      padding: '12px 0',
                      borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-primary" style={{ fontSize: 'var(--font-size-sm)' }}>
                        {event.title || event.event_type || 'Atendimento'}
                      </div>
                      <span className="badge badge-neutral badge-tag">
                        {event.event_type || 'Evento'}
                      </span>
                    </div>
                    {event.description && (
                      <div className="text-secondary text-xs">{event.description}</div>
                    )}
                    <div className="text-muted text-xs">
                      {event.clinic_name || 'Unidade'}
                      {event.professional_name ? ` · ${event.professional_name}` : ''}
                      {event.specialty ? ` (${event.specialty})` : ''}
                      {' · '}
                      <span className="tabular-nums">{formattedDate}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
