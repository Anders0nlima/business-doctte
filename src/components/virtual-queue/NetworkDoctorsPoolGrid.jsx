import React, { useState, useMemo } from 'react';
import {
  Stethoscope,
  Video,
  Building2,
  CheckCircle2,
  PauseCircle,
  PowerOff,
} from 'lucide-react';
import './NetworkDoctorsPoolGrid.css';

const STATUS_LABELS = {
  available: 'Disponível',
  in_virtual_call: 'Em Teleconsulta',
  in_local_service: 'Atendimento Local',
  paused: 'Plantão Pausado',
  offline: 'Offline',
};

function getInitials(name) {
  if (!name) return 'DR';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function NetworkDoctorsPoolGrid({ doctors = [], getClinicName }) {
  const [activeFilter, setActiveFilter] = useState('all');

  const counts = useMemo(() => {
    const available = doctors.filter((d) => d.live_status === 'available').length;
    const inService = doctors.filter(
      (d) => d.live_status === 'in_virtual_call' || d.live_status === 'in_local_service'
    ).length;
    const paused = doctors.filter((d) => d.live_status === 'paused').length;
    const offline = doctors.filter((d) => d.live_status === 'offline').length;
    return { available, inService, paused, offline, all: doctors.length };
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    if (activeFilter === 'available') {
      return doctors.filter((d) => d.live_status === 'available');
    }
    if (activeFilter === 'in_service') {
      return doctors.filter(
        (d) => d.live_status === 'in_virtual_call' || d.live_status === 'in_local_service'
      );
    }
    if (activeFilter === 'paused') {
      return doctors.filter((d) => d.live_status === 'paused');
    }
    if (activeFilter === 'offline') {
      return doctors.filter((d) => d.live_status === 'offline');
    }
    return doctors;
  }, [doctors, activeFilter]);

  return (
    <div className="network-doctors-section">
      <div className="network-doctors-header">
        <div>
          <div className="network-doctors-title">
            <Stethoscope style={{ width: 16, height: 16, color: 'var(--accent-primary)' }} strokeWidth={1.5} />
            <span>Corpo Clínico Conectado ({doctors.length})</span>
          </div>
          <p className="network-doctors-subtitle">
            Disponibilidade em tempo real baseada em atividade recente no sistema e controle de plantão
          </p>
        </div>

        {/* Filtros Rápidos por Status de Presença */}
        <div className="doctor-filter-tabs">
          <button
            type="button"
            className={`doctor-filter-pill ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            Todos ({counts.all})
          </button>
          <button
            type="button"
            className={`doctor-filter-pill ${activeFilter === 'available' ? 'active' : ''}`}
            onClick={() => setActiveFilter('available')}
          >
            Disponíveis ({counts.available})
          </button>
          {counts.inService > 0 && (
            <button
              type="button"
              className={`doctor-filter-pill ${activeFilter === 'in_service' ? 'active' : ''}`}
              onClick={() => setActiveFilter('in_service')}
            >
              Em Atendimento ({counts.inService})
            </button>
          )}
          {counts.paused > 0 && (
            <button
              type="button"
              className={`doctor-filter-pill ${activeFilter === 'paused' ? 'active' : ''}`}
              onClick={() => setActiveFilter('paused')}
            >
              Pausados ({counts.paused})
            </button>
          )}
          <button
            type="button"
            className={`doctor-filter-pill ${activeFilter === 'offline' ? 'active' : ''}`}
            onClick={() => setActiveFilter('offline')}
          >
            Offline ({counts.offline})
          </button>
        </div>
      </div>

      {filteredDoctors.length === 0 ? (
        <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
          Nenhum médico encontrado com o filtro selecionado.
        </div>
      ) : (
        <div className="network-doctors-grid">
          {filteredDoctors.map((doc) => {
            const st = doc.live_status || 'offline';
            const activeClinicLabel = doc.active_patient_clinic_id
              ? getClinicName(doc.active_patient_clinic_id)
              : null;
            const initials = getInitials(doc.name);

            return (
              <div
                key={doc.professional_id || doc.user_id || doc.name}
                className={`network-doctor-card status-${st}`}
              >
                <div className="doctor-card-top">
                  <div className="doctor-avatar">
                    {initials}
                  </div>
                  <div className="doctor-info-wrap">
                    <div className="doctor-name">{doc.name}</div>
                    <div className="doctor-meta">
                      {doc.specialty || 'Clínica Geral'}
                      {doc.crm ? ` · CRM ${doc.crm}` : ''}
                    </div>
                  </div>
                  <span className={`doctor-status-pill ${st}`}>
                    <span className="status-dot-sm" />
                    <span>{STATUS_LABELS[st] || 'Offline'}</span>
                  </span>
                </div>

                <div className="doctor-current-status-banner">
                  {doc.active_patient_name ? (
                    <>
                      <div className="font-semibold text-primary">
                        Atendendo: {doc.active_patient_name}
                      </div>
                      {activeClinicLabel && (
                        <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                          Origem: {activeClinicLabel}
                        </div>
                      )}
                    </>
                  ) : st === 'available' ? (
                    <div className="flex items-center gap-1 text-muted" style={{ fontSize: '0.75rem' }}>
                      <CheckCircle2 style={{ width: 13, height: 13, color: 'var(--success)' }} strokeWidth={1.5} />
                      <span>Livre para novos atendimentos da rede</span>
                    </div>
                  ) : st === 'paused' ? (
                    <div className="flex items-center gap-1 text-muted" style={{ fontSize: '0.75rem' }}>
                      <PauseCircle style={{ width: 13, height: 13, color: 'var(--warning)' }} strokeWidth={1.5} />
                      <span>Plantão pausado no consultório</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-muted" style={{ fontSize: '0.75rem' }}>
                      <PowerOff style={{ width: 13, height: 13, color: 'var(--text-muted)' }} strokeWidth={1.5} />
                      <span>Desconectado do sistema</span>
                    </div>
                  )}
                </div>

                <div className="doctor-card-footer">
                  <span className="doctor-footer-item">
                    <Building2 style={{ width: 13, height: 13, color: 'var(--text-muted)' }} strokeWidth={1.5} />
                    <span>{doc.home_clinic_name || 'Remoto'}</span>
                  </span>
                  <span className="doctor-footer-item font-medium text-secondary">
                    <Video style={{ width: 13, height: 13, color: 'var(--accent-primary)' }} strokeWidth={1.5} />
                    <span>{doc.virtual_done_today || 0} teleconsultas hoje</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
