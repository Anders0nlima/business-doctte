import React, { useMemo, useState } from 'react';
import { formatCurrencyBRL } from '../../utils/multiClinicHelpers';
import DataPanel from '../common/DataPanel';
import './DoctorCommissionsTable.css';

export default function DoctorCommissionsTable({ doctorCommissions = [] }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return doctorCommissions;
    return doctorCommissions.filter(
      (doc) =>
        String(doc.name || '').toLowerCase().includes(q) ||
        String(doc.specialty || '').toLowerCase().includes(q) ||
        String(doc.crm || '').toLowerCase().includes(q)
    );
  }, [doctorCommissions, searchTerm]);

  return (
    <DataPanel
      title="Repasse médico unificado"
      count={filtered.length}
      subtitle="Comissões consolidadas de profissionais em múltiplas clínicas"
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Buscar profissional, CRM ou especialidade..."
      enableSlashShortcut
    >
      <div className="commissions-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Profissional</th>
              <th>Especialidade</th>
              <th className="commissions-cell-center">Unidades</th>
              <th className="commissions-cell-right">Consultas</th>
              <th className="commissions-cell-right">Produção bruta</th>
              <th className="commissions-cell-right">Comissão devida</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="commissions-empty">
                  Nenhum repasse médico calculado para o filtro atual.
                </td>
              </tr>
            ) : (
              filtered.map((doc) => (
                <tr key={doc.key}>
                  <td>
                    <div className="commissions-doctor-name">{doc.name}</div>
                    <div className="commissions-doctor-crm">CRM {doc.crm}</div>
                  </td>
                  <td className="text-secondary">{doc.specialty}</td>
                  <td className="commissions-cell-center">
                    <span className="badge badge-neutral badge-tag">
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
    </DataPanel>
  );
}
