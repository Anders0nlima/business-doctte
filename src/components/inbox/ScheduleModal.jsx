import React, { useState } from 'react';
import { X } from 'lucide-react';
import { multiClinicService } from '../../services/multiClinicAnalyticsService';
import { useModalEscape } from '../../hooks/useModalEscape';
import SelectDropdown from '../common/SelectDropdown';
import { toast } from 'sonner';

export default function ScheduleModal({ isOpen, onClose, connectedClinics = [], initialLead = null, onSuccess }) {
  const [clinicId, setClinicId] = useState(
    initialLead?.clinic_id || connectedClinics[0]?.clinic_id || ''
  );
  const [patientName, setPatientName] = useState(initialLead?.name || '');
  const [patientPhone, setPatientPhone] = useState(initialLead?.phone || '');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState('09:00');
  const [procedureName, setProcedureName] = useState('Primeira Consulta Avaliativa');
  const [value, setValue] = useState('250');
  const [loading, setLoading] = useState(false);

  useModalEscape(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!clinicId || !patientName || !date || !time) {
      toast.error('Preencha os campos obrigatórios da consulta.');
      return;
    }

    setLoading(true);
    try {
      await multiClinicService.createAppointmentFromCentral({
        clinicId,
        patientName,
        patientPhone,
        date,
        time,
        procedureName,
        value: Number(value) || 0,
      });

      toast.success(`Agendamento confirmado para ${patientName}!`);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      toast.error(err.message || 'Erro ao agendar consulta na clínica.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Agendar consulta na rede"
      >
        <div className="modal-header">
          <h2>Agendar consulta na rede</h2>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="Fechar modal"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Unidade de atendimento *</label>
              <SelectDropdown
                value={clinicId}
                onChange={setClinicId}
                ariaLabel="Unidade de atendimento"
                options={connectedClinics.map((asset) => {
                  const name = asset.alias_name || asset.clinic?.name || 'Clínica';
                  return {
                    value: asset.clinic_id,
                    label: `${name}${asset.region_group ? ` (${asset.region_group})` : ''}`,
                  };
                })}
              />
            </div>

            <div className="form-group">
              <label>Nome do paciente *</label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Telefone / WhatsApp</label>
              <input
                type="text"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="form-group">
                <label>Data *</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Horário *</label>
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Procedimento</label>
                <input
                  type="text"
                  value={procedureName}
                  onChange={(e) => setProcedureName(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Valor previsto (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={loading} className="btn btn-primary">
              {loading ? 'Confirmando...' : 'Confirmar agendamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
