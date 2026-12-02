import React, { useState, useEffect } from 'react';
import { X, UserCheck } from 'lucide-react';
import './DispatchVirtualPatientModal.css';

export default function DispatchVirtualPatientModal({
  entry,
  doctors = [],
  onClose,
  onConfirmDispatch,
  submitting = false,
}) {
  const [selectedDoctorKey, setSelectedDoctorKey] = useState('pool');
  const [priority, setPriority] = useState('normal');
  const [modality, setModality] = useState('remote_direct');

  useEffect(() => {
    if (entry) {
      setPriority(entry.virtual_priority || 'normal');
      setModality(entry.virtual_queue_modality || 'remote_direct');
      if (entry.target_network_user_id) {
        setSelectedDoctorKey(`user:${entry.target_network_user_id}`);
      } else if (entry.target_network_doctor_name) {
        setSelectedDoctorKey(`name:${entry.target_network_doctor_name}`);
      } else {
        setSelectedDoctorKey('pool');
      }
    }
  }, [entry]);

  const sortedDoctors = React.useMemo(() => {
    return [...(doctors || [])].sort((a, b) => {
      const order = { available: 0, in_virtual_call: 1, in_local_service: 2, paused: 3, offline: 4 };
      const aRank = order[a.live_status] ?? 4;
      const bRank = order[b.live_status] ?? 4;
      if (aRank !== bRank) return aRank - bRank;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [doctors]);

  if (!entry) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    let targetUserId = null;
    let targetDoctorName = null;

    if (selectedDoctorKey !== 'pool') {
      const matched = doctors.find(
        (d) =>
          `user:${d.user_id}` === selectedDoctorKey ||
          `name:${d.name}` === selectedDoctorKey ||
          `id:${d.professional_id}` === selectedDoctorKey
      );
      if (matched) {
        targetUserId = matched.user_id || null;
        targetDoctorName = matched.name || null;
      }
    }

    onConfirmDispatch({
      flowId: entry.id,
      targetUserId,
      targetDoctorName,
      priority,
      modality,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Roteamento de Paciente na Fila Virtual</h2>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="dispatch-patient-summary">
              <div className="dispatch-patient-name">{entry.patient_name}</div>
              <div className="dispatch-patient-meta">
                Unidade de Origem: <strong>{entry.clinic_name || 'Unidade'}</strong> ·{' '}
                {entry.procedure_name || 'Teleconsulta'}
              </div>
            </div>

            <div className="form-group">
              <label>Profissional Destinatário na Rede</label>
              <select
                value={selectedDoctorKey}
                onChange={(e) => setSelectedDoctorKey(e.target.value)}
              >
                <option value="pool">
                  Pool Aberto da Rede (Qualquer médico disponível assume)
                </option>
                {sortedDoctors.map((doc) => {
                  const key = doc.user_id
                    ? `user:${doc.user_id}`
                    : doc.professional_id
                    ? `id:${doc.professional_id}`
                    : `name:${doc.name}`;
                  const statusLabel =
                    doc.live_status === 'available'
                      ? 'Disponível'
                      : doc.live_status === 'in_virtual_call'
                      ? 'Em Teleconsulta'
                      : doc.live_status === 'in_local_service'
                      ? 'Em Consulta Local'
                      : doc.live_status === 'paused'
                      ? 'Plantão Pausado'
                      : 'Offline';

                  return (
                    <option key={key} value={key}>
                      {doc.name} ({doc.specialty || 'Médico'} · {doc.home_clinic_name} · {statusLabel})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="form-group">
              <label>Modalidade de Teleconsulta</label>
              <div className="dispatch-radio-group">
                <label
                  className={`dispatch-radio-option ${modality === 'hybrid_unit' ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="modality"
                    value="hybrid_unit"
                    checked={modality === 'hybrid_unit'}
                    onChange={() => setModality('hybrid_unit')}
                  />
                  <span>Na Unidade (Com Técnico)</span>
                </label>

                <label
                  className={`dispatch-radio-option ${modality === 'remote_direct' ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="modality"
                    value="remote_direct"
                    checked={modality === 'remote_direct'}
                    onChange={() => setModality('remote_direct')}
                  />
                  <span>Remoto (Paciente em Casa)</span>
                </label>
              </div>
            </div>

            <div className="form-group">
              <label>Nível de Prioridade no Pool</label>
              <div className="dispatch-radio-group">
                <label
                  className={`dispatch-radio-option ${priority === 'normal' ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="priority"
                    value="normal"
                    checked={priority === 'normal'}
                    onChange={() => setPriority('normal')}
                  />
                  <span>Prioridade Normal (Ordem de Chegada)</span>
                </label>

                <label
                  className={`dispatch-radio-option ${priority === 'urgent' ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="priority"
                    value="urgent"
                    checked={priority === 'urgent'}
                    onChange={() => setPriority('urgent')}
                  />
                  <span>Prioridade Urgente (Topo da Fila)</span>
                </label>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <UserCheck size={15} />
              <span>{submitting ? 'Salvando...' : 'Aplicar Roteamento'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

