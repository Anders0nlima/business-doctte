import React, { useState } from 'react';
import { X, Calendar } from 'lucide-react';
import { multiClinicService } from '../../services/multiClinicAnalyticsService';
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
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <div className="flex items-center gap-2">
            <Calendar style={{ width: 16, height: 16, color: 'var(--text-secondary)' }} strokeWidth={1.75} />
            <h2>Agendar Consulta na Rede</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
          >
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Unidade de Atendimento *</label>
              <select
                value={clinicId}
                onChange={(e) => setClinicId(e.target.value)}
                required
              >
                {connectedClinics.map((asset) => {
                  const name = asset.alias_name || asset.clinic?.name || 'Clínica';
                  return (
                    <option key={asset.clinic_id} value={asset.clinic_id}>
                      {name} {asset.region_group ? `(${asset.region_group})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="form-group">
              <label>Nome do Paciente *</label>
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
              <div className="form-group">
                <label>Procedimento</label>
                <input
                  type="text"
                  value={procedureName}
                  onChange={(e) => setProcedureName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Valor Previsto (R$)</label>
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
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
            >
              {loading ? 'Confirmando...' : 'Confirmar Agendamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
