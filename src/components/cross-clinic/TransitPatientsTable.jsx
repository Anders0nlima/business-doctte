import React from 'react';
import { FileText } from 'lucide-react';

export default function TransitPatientsTable({
  transitPatients = [],
  getClinicName,
  maskCpf,
  onOpenTimeline,
}) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3
            className="text-xs font-bold text-primary"
            style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
          >
            Pacientes com Atendimento Compartilhado ({transitPatients.length})
          </h3>
          <p className="text-xs text-muted">
            Pacientes que possuem agendamentos ou prontuários em mais de uma unidade da sua rede
          </p>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Paciente</th>
              <th>CPF (Mascarado)</th>
              <th>Unidades Frequentadas</th>
              <th style={{ textAlign: 'center' }}>Consultas Totais</th>
              <th style={{ textAlign: 'right' }}>Linha do Tempo</th>
            </tr>
          </thead>
          <tbody>
            {transitPatients.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 24, textAlign: 'center' }} className="text-muted">
                  Nenhum paciente transitou entre mais de uma unidade nas clínicas selecionadas ainda.
                </td>
              </tr>
            ) : (
              transitPatients.map((patient) => (
                <tr key={patient.key}>
                  <td>
                    <div className="font-semibold text-primary">{patient.name}</div>
                    <div className="text-xs text-muted" style={{ fontSize: '0.6875rem' }}>
                      {patient.phone}
                    </div>
                  </td>
                  <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                    {maskCpf(patient.cpf)}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {patient.clinicsList.map((cId) => (
                        <span key={cId} className="badge badge-blue">
                          {getClinicName(cId)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {patient.appointmentsCount}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => onOpenTimeline(patient)}
                      className="btn btn-ghost"
                      style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--accent-primary)' }}
                    >
                      <FileText style={{ width: 14, height: 14, marginRight: 4 }} />
                      <span>Ver Histórico</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

