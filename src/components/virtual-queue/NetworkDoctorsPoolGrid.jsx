import React, { useState, useMemo } from 'react';
import DataPanel from '../common/DataPanel';
import './NetworkDoctorsPoolGrid.css';

const STATUS_META = {
  available: { label: 'Disponível', badgeCls: 'badge-green' },
  in_virtual_call: { label: 'Em teleconsulta', badgeCls: 'badge-blue' },
  in_local_service: { label: 'Atendimento local', badgeCls: 'badge-amber' },
  paused: { label: 'Pausado', badgeCls: 'badge-amber' },
  offline: { label: 'Offline', badgeCls: 'badge-neutral' },
};

function getInitials(name) {
  if (!name) return 'DR';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function NetworkDoctorsPoolGrid({ doctors = [], getClinicName }) {
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const counts = useMemo(() => {
    const available = doctors.filter((d) => d.live_status === 'available').length;
    const inService = doctors.filter(
      (d) => d.live_status === 'in_virtual_call' || d.live_status === 'in_local_service'
    ).length;
    const paused = doctors.filter((d) => d.live_status === 'paused').length;
    const offline = doctors.filter((d) => d.live_status === 'offline').length;
    return { available, inService, paused, offline, all: doctors.length };
  }, [doctors]);

  const filterOptions = useMemo(() => {
    const opts = [
      { id: 'all', label: 'Todos', count: counts.all },
      { id: 'available', label: 'Disponíveis', count: counts.available },
    ];
    if (counts.inService > 0) {
      opts.push({ id: 'in_service', label: 'Em atendimento', count: counts.inService });
    }
    if (counts.paused > 0) {
      opts.push({ id: 'paused', label: 'Pausados', count: counts.paused });
    }
    opts.push({ id: 'offline', label: 'Offline', count: counts.offline });
    return opts;
  }, [counts]);

  const filteredDoctors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return doctors.filter((d) => {
      if (activeFilter === 'available' && d.live_status !== 'available') return false;
      if (
        activeFilter === 'in_service' &&
        d.live_status !== 'in_virtual_call' &&
        d.live_status !== 'in_local_service'
      ) {
        return false;
      }
      if (activeFilter === 'paused' && d.live_status !== 'paused') return false;
      if (activeFilter === 'offline' && d.live_status !== 'offline') return false;

      if (!q) return true;
      return (
        String(d.name || '').toLowerCase().includes(q) ||
        String(d.specialty || '').toLowerCase().includes(q) ||
        String(d.home_clinic_name || '').toLowerCase().includes(q)
      );
    });
  }, [doctors, activeFilter, searchTerm]);

  return (
    <DataPanel
      title="Corpo clínico conectado"
      count={filteredDoctors.length}
      subtitle="Presença em tempo real e produção virtual do dia"
      filterOptions={filterOptions}
      activeFilter={activeFilter}
      onFilterChange={setActiveFilter}
      filterAriaLabel="Filtrar médicos por disponibilidade"
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Buscar médico ou especialidade..."
    >
      <div key={activeFilter} className="tab-panel-enter">
        {filteredDoctors.length === 0 ? (
          <div className="network-doctors-empty">
            Nenhum profissional encontrado para o filtro selecionado.
          </div>
        ) : (
          <div className="network-doctors-list">
          {filteredDoctors.map((doc) => {
            const st = doc.live_status || 'offline';
            const meta = STATUS_META[st] || STATUS_META.offline;
            const activeClinicLabel = doc.active_patient_clinic_id
              ? getClinicName(doc.active_patient_clinic_id)
              : null;
            const initials = getInitials(doc.name);

            return (
              <div
                key={doc.professional_id || doc.user_id || doc.name}
                className={`network-doctor-row ${st === 'offline' ? 'is-offline' : ''}`}
              >
                <div className="doctor-row-main">
                  <div className={`doctor-avatar avatar-${st}`}>
                    <span>{initials}</span>
                    {st !== 'offline' && (
                      <span className={`doctor-avatar-dot dot-${st}`} aria-hidden="true" />
                    )}
                  </div>
                  <div className="doctor-info-wrap">
                    <div className="doctor-name truncate">{doc.name}</div>
                    <div className="doctor-meta truncate">
                      {doc.specialty || 'Clínica Geral'}
                      {doc.crm ? ` · CRM ${doc.crm}` : ''}
                    </div>
                  </div>
                  <span className={`badge ${meta.badgeCls}`}>{meta.label}</span>
                </div>

                <div className="doctor-row-context">
                  {doc.active_patient_name ? (
                    <span>
                      Atendendo <strong>{doc.active_patient_name}</strong>
                      {activeClinicLabel ? ` (${activeClinicLabel})` : ''}
                    </span>
                  ) : st === 'available' ? (
                    <span>Livre para novos atendimentos</span>
                  ) : st === 'paused' ? (
                    <span>Plantão pausado no consultório</span>
                  ) : (
                    <span>Desconectado do sistema</span>
                  )}
                </div>

                <div className="doctor-row-footer">
                  <span>{doc.home_clinic_name || 'Remoto'}</span>
                  <span className="tabular-nums">
                    {doc.virtual_done_today || 0} teleconsultas hoje
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </DataPanel>
  );
}
