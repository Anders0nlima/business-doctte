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
import PageHeader from '../components/common/PageHeader';
import PageSkeleton from '../components/common/PageSkeleton';
import TransitPatientsTable from '../components/cross-clinic/TransitPatientsTable';
import CrossClinicTimelineModal from '../components/cross-clinic/CrossClinicTimelineModal';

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

  if (loading) return <PageSkeleton kpiCount={4} rowsCount={5} />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Rede Compartilhada"
        subtitle="Pacientes atendidos em múltiplas clínicas do grupo e conformidade LGPD"
      />

      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
      >
        <MetricCard
          title="Pacientes em trânsito"
          value={metrics.totalPatientsInTransit}
          badgeText="Multi-unidade"
          badgeType="brand"
          subvalue="Frequentam 2+ clínicas"
        />

        <MetricCard
          title="Receita retida no grupo"
          value={formatCurrencyBRL(metrics.estimatedRetainedValue)}
          badgeText="Encaminhamentos"
          badgeType="positive"
          subvalue="Consultas na rede"
        />

        <MetricCard
          title="Conformidade LGPD"
          value={formatPercentage(metrics.consentComplianceRate)}
          badgeText="Termo compartilhado"
          badgeType="positive"
          subvalue={`${metrics.activeConsentsCount} ativos · ${metrics.revokedConsentsCount} revogados`}
          progress={metrics.consentComplianceRate}
        />

        <MetricCard
          title="Capilaridade ativa"
          value={`${selectedClinicIds.length} unidades`}
          badgeText="Rede integrada"
          badgeType="neutral"
          subvalue="Cooperação mútua"
        />
      </div>

      <TransitPatientsTable
        transitPatients={transitPatients}
        getClinicName={getClinicName}
        maskCpf={maskCpf}
        onOpenTimeline={handleOpenTimeline}
      />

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
