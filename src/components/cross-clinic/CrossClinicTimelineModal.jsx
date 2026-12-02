import React from 'react';
import { X } from 'lucide-react';
import LoadingSpinner from '../common/LoadingSpinner';

export default function CrossClinicTimelineModal({
  patient,
  timelineData = [],
  loading = false,
  onClose,
  maskCpf,
}) {
  if (!patient) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <div>
            <h2>
              Linha do Tempo Cruzada — {patient.name}
            </h2>
            <span className="text-xs text-muted" style={{ fontFamily: 'monospace' }}>
              CPF {maskCpf ? maskCpf(patient.cpf) : patient.cpf}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
          >
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        <div className="modal-body">
          {loading ? (
            <LoadingSpinner message="Consultando prontuários entre unidades..." />
          ) : timelineData.length === 0 ? (
            <div className="text-xs text-muted" style={{ padding: '16px 0', textAlign: 'center' }}>
              Paciente autorizado sob consentimento da rede. Sem novos eventos cruzados pendentes.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {timelineData.map((event, idx) => {
                const rawDate = event.event_date || event.date;
                const formattedDate = rawDate
                  ? new Date(rawDate).toLocaleDateString('pt-BR')
                  : 'Data não informada';

                return (
                  <div
                    key={event.id || idx}
                    style={{
                      padding: 10,
                      border: '1px solid var(--border-light)',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-secondary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div className="font-semibold text-primary" style={{ fontSize: '0.8125rem' }}>
                        {event.title || event.event_type || 'Atendimento'}
                      </div>
                      <span className="badge badge-neutral" style={{ fontSize: '0.625rem' }}>
                        {event.event_type || 'Evento'}
                      </span>
                    </div>
                    {event.description && (
                      <div className="text-secondary" style={{ fontSize: '0.75rem' }}>
                        {event.description}
                      </div>
                    )}
                    <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                      {event.clinic_name || 'Unidade'}
                      {event.professional_name ? ` • ${event.professional_name}` : ''}
                      {event.specialty ? ` (${event.specialty})` : ''}
                      {' • '}
                      {formattedDate}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

