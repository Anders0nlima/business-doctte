import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import {
  calculateConsolidatedExecutiveMetrics,
  calculateClinicBenchmarking,
  formatCurrencyBRL,
  formatPercentage,
} from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import EmptyState from '../components/common/EmptyState';
import LoadingSpinner from '../components/common/LoadingSpinner';
import {
  DollarSign,
  CalendarCheck,
  UserCheck,
  TrendingUp,
  Building2,
  Plus,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import { useOutletContext } from 'react-router-dom';

export default function DashboardPage() {
  const { selectedClinicIds, connectedClinics, currentOrg } = useBusinessAuth();
  const { openConnectModal } = useOutletContext() || {};

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    appointments: [],
    transactions: [],
    leads: [],
    marketingIntegrations: [],
    queueEntries: [],
  });

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      const res = await multiClinicService.fetchMultiClinicData(selectedClinicIds);
      if (isMounted) {
        setData(res);
        setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [selectedClinicIds]);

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

  // Mock aggregated trend for graph display
  const chartData = [
    { name: 'Sem 1', receita: metrics.grossRevenue * 0.2, consultas: Math.round(metrics.totalAppointments * 0.22) },
    { name: 'Sem 2', receita: metrics.grossRevenue * 0.25, consultas: Math.round(metrics.totalAppointments * 0.24) },
    { name: 'Sem 3', receita: metrics.grossRevenue * 0.28, consultas: Math.round(metrics.totalAppointments * 0.26) },
    { name: 'Sem 4', receita: metrics.grossRevenue * 0.27, consultas: Math.round(metrics.totalAppointments * 0.28) },
  ];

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
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            Conectar Primeira Clínica
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Subtitle */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Painel Executivo — {currentOrg?.name || 'Rede Médica'}
          </h1>
          <p className="text-xs text-slate-500">
            Visão consolidada de {selectedClinicIds.length} unidades conectadas
          </p>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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

      {/* Evolution Chart */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Evolução de Faturamento e Volume de Consultas
            </h3>
            <p className="text-[11px] text-slate-400">Distribuição semanal das clínicas selecionadas</p>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(val, name) => [
                  name === 'receita' ? formatCurrencyBRL(val) : val,
                  name === 'receita' ? 'Faturamento' : 'Consultas',
                ]}
                contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', fontSize: '12px' }}
              />
              <Area type="monotone" dataKey="receita" stroke="#0071e3" fill="#eff6ff" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Unit Benchmarking Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Ranking de Unidades (Benchmarking Multi-Clínica)
            </h3>
            <p className="text-[11px] text-slate-400">
              Comparativo direto de produtividade, ticket e retenção entre as clínicas
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-3 font-semibold">Unidade / Região</th>
                <th className="py-2 px-3 font-semibold text-right">Faturamento</th>
                <th className="py-2 px-3 font-semibold text-right">Consultas</th>
                <th className="py-2 px-3 font-semibold text-right">Ticket Médio</th>
                <th className="py-2 px-3 font-semibold text-right">No-Show</th>
                <th className="py-2 px-3 font-semibold text-right">Conversão Leads</th>
                <th className="py-2 px-3 font-semibold text-right">Espera Média</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {benchmarking.map((item, idx) => (
                <tr key={item.clinicId} className="hover:bg-slate-50 transition-colors">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span className="text-[10px] w-4 h-4 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold">
                        {idx + 1}
                      </span>
                      {item.name}
                    </div>
                    <div className="text-[10px] text-slate-400">{item.region}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                    {formatCurrencyBRL(item.revenue)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {item.completedAppointments} / {item.totalAppointments}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {formatCurrencyBRL(item.averageTicket)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    <span className={item.noShowRate > 20 ? 'text-rose-600 font-semibold' : ''}>
                      {formatPercentage(item.noShowRate)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {formatPercentage(item.conversionRate)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-500">
                    {item.averageWaitMinutes > 0 ? `${item.averageWaitMinutes} min` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
