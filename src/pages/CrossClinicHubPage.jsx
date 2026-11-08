import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { crossClinicHubService } from '../services/crossClinicHubService';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import {
  calculateCrossClinicTransitPatients,
  calculateNetworkReferralMetrics,
} from '../utils/crossClinicHelpers';
import { formatCurrencyBRL, formatPercentage } from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import {
  GitMerge,
  ShieldCheck,
  Users,
  Repeat,
  Share2,
  FileText,
  Clock,
  Building,
} from 'lucide-react';

export default function CrossClinicHubPage() {
  const { selectedClinicIds, connectedClinics } = useBusinessAuth();

  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [consentMatrix, setConsentMatrix] = useState([]);
  const [selectedPatientForTimeline, setSelectedPatientForTimeline] = useState(null);
  const [timelineData, setTimelineData] = useState([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const [pts, apptsData, consents] = await Promise.all([
        crossClinicHubService.fetchPatientsAcrossClinics(selectedClinicIds),
        multiClinicService.fetchMultiClinicData(selectedClinicIds),
        crossClinicHubService.fetchConsentMatrix(selectedClinicIds),
      ]);

      setPatients(pts);
      setAppointments(apptsData.appointments || []);
      setConsentMatrix(consents);
      setLoading(false);
    }
    loadData();
  }, [selectedClinicIds]);

  const transitPatients = calculateCrossClinicTransitPatients(appointments, patients);
  const metrics = calculateNetworkReferralMetrics(transitPatients, consentMatrix);

  const getClinicName = (cId) => {
    const asset = connectedClinics.find((c) => c.clinic_id === cId);
    return asset?.alias_name || asset?.clinic?.name || 'Unidade';
  };

  const handleOpenTimeline = async (patient) => {
    setSelectedPatientForTimeline(patient);
    setLoadingTimeline(true);
    const timeline = await crossClinicHubService.fetchPatientCrossClinicTimeline(patient.cpf);
    setTimelineData(timeline);
    setLoadingTimeline(false);
  };

  const maskCpf = (cpf) => {
    if (!cpf || cpf === 'N/A') return 'N/A';
    const digits = cpf.replace(/\D/g, '');
    if (digits.length !== 11) return '***.***.***-**';
    return `***.${digits.substring(3, 6)}.${digits.substring(6, 9)}-**`;
  };

  if (loading) return <LoadingSpinner message="Mapeando pacientes em trânsito e rede cruzada..." />;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Inteligência Clínica & Rede Compartilhada (Cross-Clinic Hub)
          </h1>
          <p className="text-xs text-slate-500">
            Mapeamento de pacientes que transitam entre clínicas do grupo e rastreamento de encaminhamentos
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard
          title="Pacientes em Trânsito na Rede"
          value={metrics.totalPatientsInTransit}
          subvalue="Frequentam 2+ clínicas do grupo"
          badgeText="Multi-Unidade"
          badgeType="brand"
          icon={Repeat}
          helperText="Fidelização de Rede"
        />

        <MetricCard
          title="Receita Retida no Ecossistema"
          value={formatCurrencyBRL(metrics.estimatedRetainedValue)}
          subvalue="Consultas mantidas no grupo"
          badgeText="Retenção Ativa"
          badgeType="positive"
          icon={GitMerge}
          helperText="Encaminhamentos Internos"
        />

        <MetricCard
          title="Conformidade LGPD (Consentimento)"
          value={formatPercentage(metrics.consentComplianceRate)}
          subvalue={`${metrics.activeConsentsCount} ativos / ${metrics.revokedConsentsCount} revogados`}
          badgeText="Termo Compartilhado"
          badgeType="positive"
          icon={ShieldCheck}
          helperText="Matriz LGPD"
        />

        <MetricCard
          title="Capilaridade de Atendimento"
          value={`${selectedClinicIds.length} Unidades`}
          subvalue="Clínicas em cooperação mútua"
          badgeText="Rede Integrada"
          badgeType="neutral"
          icon={Share2}
          helperText="Corpo Clínico Interligado"
        />
      </div>

      {/* Transit Patients Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Pacientes com Atendimento Compartilhado ({transitPatients.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              Pacientes que possuem agendamentos ou prontuários em mais de uma unidade da sua rede
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-3 font-semibold">Paciente</th>
                <th className="py-2 px-3 font-semibold">CPF (Mascarado)</th>
                <th className="py-2 px-3 font-semibold">Unidades Frequentadas</th>
                <th className="py-2 px-3 font-semibold text-center">Consultas Totais</th>
                <th className="py-2 px-3 font-semibold text-right">Linha do Tempo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transitPatients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Nenhum paciente transitou entre mais de uma unidade nas clínicas selecionadas ainda.
                  </td>
                </tr>
              ) : (
                transitPatients.map((patient) => (
                  <tr key={patient.key} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{patient.name}</div>
                      <div className="text-[10px] text-slate-400">{patient.phone}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {maskCpf(patient.cpf)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {patient.clinicsList.map((cId) => (
                          <span
                            key={cId}
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200"
                          >
                            {getClinicName(cId)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-800">
                      {patient.appointmentsCount}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenTimeline(patient)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        <FileText className="w-3.5 h-3.5" />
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

      {/* Patient Timeline Modal */}
      {selectedPatientForTimeline && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-sm p-6">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3 mb-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Linha do Tempo Cruzada — {selectedPatientForTimeline.name}
                </h4>
                <span className="text-[11px] text-slate-400 font-mono">
                  CPF {maskCpf(selectedPatientForTimeline.cpf)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPatientForTimeline(null)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                Fechar
              </button>
            </div>

            {loadingTimeline ? (
              <LoadingSpinner message="Consultando prontuários entre unidades..." />
            ) : timelineData.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                Paciente autorizado sob consentimento da rede. Sem novos eventos cruzados pendentes.
              </div>
            ) : (
              <div className="space-y-3 max-h-60 overflow-y-auto">
                {timelineData.map((event, idx) => (
                  <div key={idx} className="p-2 border border-slate-200 rounded text-xs bg-slate-50">
                    <div className="font-semibold text-slate-800">{event.event_type || 'Atendimento'}</div>
                    <div className="text-[10px] text-slate-500">{event.clinic_name} • {event.date}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
