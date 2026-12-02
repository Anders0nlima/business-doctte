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
import EmptyState from '../components/common/EmptyState';
import LoadingSpinner from '../components/common/LoadingSpinner';
import DashboardEvolutionChart from '../components/dashboard/DashboardEvolutionChart';
import UnitBenchmarkingTable from '../components/dashboard/UnitBenchmarkingTable';
import {
  DollarSign,
  CalendarCheck,
  UserCheck,
  TrendingUp,
  Building2,
  Plus,
  AlertTriangle,
} from 'lucide-react';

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

  if (loading) return <LoadingSpinner message="Consolidando indicadores da rede..." />;

  if (connectedClinics.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        title="Nenhuma clínica conectada ao portfólio"
        description="Conecte sua primeira clínica utilizando o Doctte ID (DOC-XXXXXX) para visualizar métricas executivas consolidadas."
        action={
          <button
            type="button"
            onClick={openConnectModal}
            className="btn btn-primary"
          >
            <Plus style={{ width: 14, height: 14 }} />
            Conectar Primeira Clínica
          </button>
        }
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Page Title & Subtitle */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-primary">
            Painel Executivo — {currentOrg?.name || 'Rede Médica'}
          </h1>
          <p className="text-xs text-muted">
            Visão consolidada de {selectedClinicIds.length} unidades conectadas
          </p>
        </div>
      </div>

      {unitSummary.alertUnitsCount > 0 && (
        <div
          className="card"
          role="alert"
          style={{
            borderColor: 'var(--warning-border)',
            backgroundColor: 'var(--warning-bg)',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#92400e', fontSize: '0.8125rem' }}>
            <AlertTriangle size={16} strokeWidth={1.75} />
            <span>
              <strong>{unitSummary.alertUnitsCount}</strong> unidade{unitSummary.alertUnitsCount === 1 ? '' : 's'} com pendência de assinatura ou carência ativa.
            </span>
          </div>
          <Link
            to="/subscriptions?tab=units"
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            Regularizar na Central
          </Link>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}
      >
        <MetricCard
          title="Faturamento Bruto Consolidado"
          value={formatCurrencyBRL(metrics.grossRevenue)}
          subvalue={`Líquido: ${formatCurrencyBRL(metrics.netIncome)}`}
          badgeText={metrics.goalProgressPercentage > 0 ? `${metrics.goalProgressPercentage.toFixed(0)}% da Meta` : 'Sem Meta'}
          badgeType="positive"
          icon={DollarSign}
          helperText="Mês Vigente"
        />

        <MetricCard
          title="Consultas Realizadas"
          value={metrics.totalAppointments}
          subvalue={`No-Show: ${formatPercentage(metrics.noShowRate)} (${metrics.noShowAppointmentsCount} faltas)`}
          badgeText={`${metrics.completedAppointmentsCount} Atendidos`}
          badgeType="brand"
          icon={CalendarCheck}
          helperText="Ocupação Geral"
        />

        <MetricCard
          title="Aquisição de Pacientes"
          value={`${metrics.newPatientsCount} Novos`}
          subvalue={`Retornos: ${metrics.returningPatientsCount}`}
          badgeText={`Ticket: ${formatCurrencyBRL(metrics.averageTicket)}`}
          badgeType="neutral"
          icon={UserCheck}
          helperText="Mix de Agenda"
        />

        <MetricCard
          title="Conversão de Leads & ROAS"
          value={metrics.roas > 0 ? `${metrics.roas.toFixed(1)}x ROAS` : 'N/A'}
          subvalue={`Conversão: ${formatPercentage(metrics.leadConversionRate)} (${metrics.convertedLeads}/${metrics.totalLeads})`}
          badgeText={metrics.cac > 0 ? `CAC ${formatCurrencyBRL(metrics.cac)}` : 'CAC N/A'}
          badgeType="positive"
          icon={TrendingUp}
          helperText="Meta CAPI & Ads"
        />
      </div>

      {/* Evolution Chart Component */}
      <DashboardEvolutionChart chartData={chartData} />

      {/* Unit Benchmarking Component */}
      <UnitBenchmarkingTable benchmarking={benchmarking} />
    </div>
  );
}
