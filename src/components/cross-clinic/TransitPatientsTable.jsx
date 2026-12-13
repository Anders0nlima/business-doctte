import React, { useMemo, useState } from 'react';
import DataPanel from '../common/DataPanel';

export default function TransitPatientsTable({
  transitPatients = [],
  getClinicName,
  maskCpf,
  onOpenTimeline,
}) {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return transitPatients;
    return transitPatients.filter(
      (patient) =>
        String(patient.name || '').toLowerCase().includes(q) ||
        String(patient.phone || '').includes(q) ||
        String(patient.cpf || '').includes(q)
    );
  }, [transitPatients, searchTerm]);

  return (
    <DataPanel
      title="Pacientes com atendimento compartilhado"
      count={filtered.length}
      subtitle="Agendamentos ou prontuários em mais de uma clínica"
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Buscar paciente ou telefone..."
      enableSlashShortcut
    >
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Paciente</th>
              <th>CPF</th>
              <th>Unidades frequentadas</th>
              <th style={{ textAlign: 'right' }}>Consultas</th>
              <th style={{ textAlign: 'right' }}>Histórico</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 28, textAlign: 'center' }} className="text-muted">
                  Nenhum paciente transitou entre unidades para o filtro selecionado.
                </td>
              </tr>
            ) : (
              filtered.map((patient) => (
                <tr key={patient.key}>
                  <td>
                    <div className="font-semibold text-primary">{patient.name}</div>
                    {patient.phone && (
                      <div className="text-xs text-muted">{patient.phone}</div>
                    )}
                  </td>
                  <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                    {maskCpf(patient.cpf)}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {patient.clinicsList.map((cId) => (
                        <span key={cId} className="badge badge-neutral badge-tag">
                          {getClinicName(cId)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>
                    {patient.appointmentsCount}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => onOpenTimeline(patient)}
                      className="btn btn-secondary btn-sm"
                    >
                      Ver linha do tempo
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </DataPanel>
  );
}
