import React, { useState } from 'react';
import { X, Calendar, Clock, DollarSign, Building } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-sm overflow-hidden">
        <div className="h-14 px-6 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
            <h3 className="text-sm font-bold text-slate-900">
              Agendar Consulta na Rede
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Unidade de Atendimento *
            </label>
            <select
              value={clinicId}
              onChange={(e) => setClinicId(e.target.value)}
              required
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600 bg-white"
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Paciente *
            </label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Telefone / WhatsApp
            </label>
            <input
              type="text"
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Horário *
              </label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Procedimento
              </label>
              <input
                type="text"
                value={procedureName}
                onChange={(e) => setProcedureName(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Valor Previsto (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {loading ? 'Confirmando...' : 'Confirmar Agendamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
