import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import { useBusinessSubscriptions } from '../hooks/useBusinessSubscriptions';
import {
  calculateConsolidatedExecutiveMetrics,
  calculateClinicBenchmarking,
  buildWeeklyEvolutionSeries,
  formatCurrencyBRL,
  formatPercentage,
} from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import PageHeader from '../components/common/PageHeader';
import EmptyState from '../components/common/EmptyState';
import PageSkeleton from '../components/common/PageSkeleton';
import DashboardEvolutionChart from '../components/dashboard/DashboardEvolutionChart';
import UnitBenchmarkingTable from '../components/dashboard/UnitBenchmarkingTable';
import { Building2, Plus } from 'lucide-react';

export default function DashboardPage() {
  const { selectedClinicIds, connectedClinics, currentOrg } = useBusinessAuth();
  const { openConnectModal } = useOutletContext() || {};
  const { data, loading } = useMultiClinicData(selectedClinicIds);
  const { unitSummary } = useBusinessSubscriptions(currentOrg?.id);

  const metrics = calculateConsolidatedExecutiveMetrics({
    appointments: data.appointments,
    transactions: data.transactions,
    leads: data.leads,
    marketingIntegrations: data.marketingIntegrations,
    monthlyRevenueGoal: 150000,
  });

  const benchmarking = calculateClinicBenchmarking({
    clinicAssets: connectedClinics.filter((c) => selectedClinicIds.includes(c.clinic_id)),
    appointments: data.appointments,
    transactions: data.transactions,
    leads: data.leads,
    queueEntries: data.queueEntries,
  });

  const chartData = buildWeeklyEvolutionSeries(data.transactions, data.appointments, {
    weeksCount: 4,
  });

  if (loading) return <PageSkeleton kpiCount={4} showChart rowsCount={4} />;

  if (connectedClinics.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        title="Nenhuma clínica conectada ao portfólio"
        description="Conecte sua primeira clínica utilizando o Doctte ID (DOC-XXXXXX) para acompanhar indicadores consolidados."
        action={
          <button
            type="button"
            onClick={openConnectModal}
            className="btn btn-primary"
          >
            <Plus size={14} />
            <span>Conectar primeira clínica</span>
          </button>
        }
      />
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        title={`Painel Executivo — ${currentOrg?.name || 'Rede Médica'}`}
        subtitle={`${selectedClinicIds.length} ${selectedClinicIds.length === 1 ? 'unidade conectada' : 'unidades conectadas'}`}
      />

      {unitSummary.alertUnitsCount > 0 && (
        <div className="notice-strip" role="alert">
          <div className="notice-strip-main">
            <span className="status-dot warning" aria-hidden="true" />
            <span>
              <strong>{unitSummary.alertUnitsCount}</strong> unidade{unitSummary.alertUnitsCount === 1 ? '' : 's'} com pendência de assinatura ou carência ativa.
            </span>
          </div>
          <Link to="/subscriptions?tab=units" className="btn btn-secondary btn-sm">
            Regularizar
          </Link>
        </div>
      )}

      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}
      >
        <MetricCard
          title="Faturamento bruto"
          value={formatCurrencyBRL(metrics.grossRevenue)}
          badgeText={metrics.goalProgressPercentage > 0 ? `${metrics.goalProgressPercentage.toFixed(0)}% da meta` : 'Sem meta'}
          badgeType="positive"
          subvalue={`Líquido: ${formatCurrencyBRL(metrics.netIncome)}`}
          progress={metrics.goalProgressPercentage > 0 ? metrics.goalProgressPercentage : undefined}
        />

        <MetricCard
          title="Consultas realizadas"
          value={metrics.totalAppointments}
          badgeText={`${metrics.completedAppointmentsCount} atendidos`}
          badgeType="brand"
          subvalue={`No-show: ${formatPercentage(metrics.noShowRate)} (${metrics.noShowAppointmentsCount} faltas)`}
          progress={
            metrics.totalAppointments > 0
              ? (metrics.completedAppointmentsCount / metrics.totalAppointments) * 100
              : undefined
          }
        />

        <MetricCard
          title="Aquisição de pacientes"
          value={`${metrics.newPatientsCount} novos`}
          badgeText={`Ticket ${formatCurrencyBRL(metrics.averageTicket)}`}
          badgeType="neutral"
          subvalue={`Retornos: ${metrics.returningPatientsCount}`}
        />

        <MetricCard
          title="Conversão & ROAS"
          value={metrics.roas > 0 ? `${metrics.roas.toFixed(1)}x ROAS` : 'N/A'}
          badgeText={metrics.cac > 0 ? `CAC ${formatCurrencyBRL(metrics.cac)}` : 'CAC N/A'}
          badgeType="positive"
          subvalue={`Conversão: ${formatPercentage(metrics.leadConversionRate)} (${metrics.convertedLeads}/${metrics.totalLeads})`}
          progress={metrics.totalLeads > 0 ? metrics.leadConversionRate : undefined}
        />
      </div>

      <DashboardEvolutionChart chartData={chartData} />

      <UnitBenchmarkingTable benchmarking={benchmarking} />
    </div>
  );
}
