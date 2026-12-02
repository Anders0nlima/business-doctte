import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { crossClinicHubService } from '../services/crossClinicHubService';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import {
  calculateCrossClinicTransitPatients,
  calculateNetworkReferralMetrics,
} from '../utils/crossClinicHelpers';
import { formatCurrencyBRL, formatPercentage } from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import LoadingSpinner from '../components/common/LoadingSpinner';
import TransitPatientsTable from '../components/cross-clinic/TransitPatientsTable';
import CrossClinicTimelineModal from '../components/cross-clinic/CrossClinicTimelineModal';
import {
  GitMerge,
  ShieldCheck,
  Repeat,
  Share2,
} from 'lucide-react';

export default function CrossClinicHubPage() {
  const { currentOrg, selectedClinicIds, connectedClinics } = useBusinessAuth();
  const { data: multiData, loading: loadingMulti } = useMultiClinicData(selectedClinicIds);

  const sortedIds = [...(selectedClinicIds || [])].filter(Boolean).sort();
  const { data: crossData, isLoading: loadingCross } = useQuery({
    queryKey: ['cross-clinic-hub', sortedIds.join(',')],
    queryFn: async () => {
      const [pts, consents] = await Promise.all([
        crossClinicHubService.fetchPatientsAcrossClinics(sortedIds),
        crossClinicHubService.fetchConsentMatrix(sortedIds),
      ]);
      return { patients: pts, consentMatrix: consents };
    },
    enabled: sortedIds.length > 0,
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: false,
  });

  const patients = crossData?.patients || [];
  const consentMatrix = crossData?.consentMatrix || [];
  const appointments = multiData.appointments || [];
  const loading = sortedIds.length > 0 && (loadingMulti || loadingCross);

  const [selectedPatientForTimeline, setSelectedPatientForTimeline] = useState(null);
  const [timelineData, setTimelineData] = useState([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  const transitPatients = calculateCrossClinicTransitPatients(appointments, patients);
  const metrics = calculateNetworkReferralMetrics(transitPatients, consentMatrix);

  const getClinicName = (cId) => {
    const asset = connectedClinics.find((c) => c.clinic_id === cId);
    return asset?.alias_name || asset?.clinic?.name || 'Unidade';
  };

  const handleOpenTimeline = async (patient) => {
    setSelectedPatientForTimeline(patient);
    setLoadingTimeline(true);
    const timeline = await crossClinicHubService.fetchPatientCrossClinicTimeline({
      businessId: currentOrg?.id,
      cpf: patient.cpf,
      clinicIds: selectedClinicIds,
    });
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Page Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-primary">
            Inteligência Clínica & Rede Compartilhada (Cross-Clinic Hub)
          </h1>
          <p className="text-xs text-muted">
            Mapeamento de pacientes que transitam entre clínicas do grupo e rastreamento de encaminhamentos
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        className="grid grid-cols-1 md:grid-cols-4 gap-4"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
      >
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

      {/* Transit Patients Table Component */}
      <TransitPatientsTable
        transitPatients={transitPatients}
        getClinicName={getClinicName}
        maskCpf={maskCpf}
        onOpenTimeline={handleOpenTimeline}
      />

      {/* Patient Timeline Modal Component */}
      <CrossClinicTimelineModal
        patient={selectedPatientForTimeline}
        timelineData={timelineData}
        loading={loadingTimeline}
        onClose={() => setSelectedPatientForTimeline(null)}
        maskCpf={maskCpf}
      />
    </div>
  );
}
