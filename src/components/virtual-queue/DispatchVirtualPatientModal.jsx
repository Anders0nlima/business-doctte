import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useModalEscape } from '../../hooks/useModalEscape';
import SelectDropdown from '../common/SelectDropdown';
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

  useModalEscape(Boolean(entry), onClose);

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
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Roteamento de paciente"
      >
        <div className="modal-header">
          <div>
            <h2>Direcionar atendimento</h2>
            <p className="text-xs text-muted" style={{ marginTop: 2 }}>
              {entry.patient_name} · {entry.clinic_name || 'Unidade'} · {entry.procedure_name || 'Teleconsulta'}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Profissional destinatário</label>
              <SelectDropdown
                value={selectedDoctorKey}
                onChange={setSelectedDoctorKey}
                ariaLabel="Profissional destinatário"
                options={[
                  { value: 'pool', label: 'Pool aberto da rede (qualquer médico disponível)' },
                  ...sortedDoctors.map((doc) => {
                    const key = doc.user_id
                      ? `user:${doc.user_id}`
                      : doc.professional_id
                      ? `id:${doc.professional_id}`
                      : `name:${doc.name}`;
                    const statusLabel =
                      doc.live_status === 'available'
                        ? 'Disponível'
                        : doc.live_status === 'in_virtual_call'
                        ? 'Em teleconsulta'
                        : doc.live_status === 'in_local_service'
                        ? 'Consulta local'
                        : doc.live_status === 'paused'
                        ? 'Pausado'
                        : 'Offline';

                    return {
                      value: key,
                      label: `${doc.name} (${doc.specialty || 'Médico'} · ${doc.home_clinic_name} · ${statusLabel})`,
                    };
                  }),
                ]}
              />
            </div>

            <div className="form-group">
              <label>Modalidade</label>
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
                  <span>Na unidade (com técnico)</span>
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
                  <span>Remoto (em casa)</span>
                </label>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Prioridade na fila</label>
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
                  <span>Normal (chegada)</span>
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
                  <span>Urgente (topo)</span>
                </label>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <span>{submitting ? 'Salvando...' : 'Aplicar roteamento'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
