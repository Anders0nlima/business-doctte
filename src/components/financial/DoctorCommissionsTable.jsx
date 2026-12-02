import React from 'react';
import { formatCurrencyBRL } from '../../utils/multiClinicHelpers';
import { Stethoscope } from 'lucide-react';
import './DoctorCommissionsTable.css';

export default function DoctorCommissionsTable({ doctorCommissions = [] }) {
  return (
    <div className="card commissions-container">
      <div className="commissions-header">
        <div>
          <div className="flex items-center gap-2">
            <Stethoscope style={{ width: 16, height: 16, color: 'var(--accent-primary)' }} strokeWidth={1.5} />
            <h3 className="commissions-title">
              Repasse Médico Unificado por Profissional
            </h3>
          </div>
          <p className="commissions-subtitle">
            Consolidação unificada de comissões para profissionais que atuam em múltiplas clínicas do grupo
          </p>
        </div>
      </div>

      <div className="commissions-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Profissional & Registro</th>
              <th>Especialidade</th>
              <th className="commissions-cell-center">Unidades</th>
              <th className="commissions-cell-right">Consultas</th>
              <th className="commissions-cell-right">Produção Bruta</th>
              <th className="commissions-cell-right">Comissão Devida</th>
            </tr>
          </thead>
          <tbody>
            {doctorCommissions.length === 0 ? (
              <tr>
                <td colSpan={6} className="commissions-empty">
                  Nenhum repasse médico calculado no período ou unidades selecionadas.
                </td>
              </tr>
            ) : (
              doctorCommissions.map((doc) => (
                <tr key={doc.key}>
                  <td>
                    <div className="commissions-doctor-name">{doc.name}</div>
                    <div className="commissions-doctor-crm">
                      CRM {doc.crm}
                    </div>
                  </td>
                  <td className="text-secondary">{doc.specialty}</td>
                  <td className="commissions-cell-center">
                    <span className="badge badge-blue">
                      {doc.clinicsCount} {doc.clinicsCount === 1 ? 'clínica' : 'clínicas'}
                    </span>
                  </td>
                  <td className="commissions-cell-right font-medium">
                    {doc.appointmentsCount}
                  </td>
                  <td className="commissions-cell-right text-secondary">
                    {formatCurrencyBRL(doc.grossGenerated)}
                  </td>
                  <td className="commissions-cell-right font-bold text-success">
                    {formatCurrencyBRL(doc.commissionDue)}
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
