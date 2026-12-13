import React, { useState, useMemo, useCallback } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import {
  calculateDRE,
  calculateUnifiedDoctorCommissions,
  formatCurrencyBRL,
  formatPercentage,
} from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import PageHeader from '../components/common/PageHeader';
import SegmentedControl from '../components/common/SegmentedControl';
import SelectDropdown from '../components/common/SelectDropdown';
import PageSkeleton from '../components/common/PageSkeleton';
import DREStatementTable from '../components/financial/DREStatementTable';
import DoctorCommissionsTable from '../components/financial/DoctorCommissionsTable';
import './FinancialDREPage.css';

const PERIOD_OPTIONS = [
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'month', label: 'Este mês' },
  { id: '90d', label: 'Últimos 90 dias' },
  { id: 'year', label: 'Ano atual' },
  { id: 'all', label: 'Todo o histórico' },
];

export default function FinancialDREPage() {
  const { selectedClinicIds } = useBusinessAuth();
  const { data, loading } = useMultiClinicData(selectedClinicIds);

  const [activeTab, setActiveTab] = useState(() => {
    try {
      return localStorage.getItem('business_doctte_dre_active_tab') || 'dre';
    } catch {
      return 'dre';
    }
  });

  const handleSelectTab = useCallback((tab) => {
    setActiveTab(tab);
    try {
      localStorage.setItem('business_doctte_dre_active_tab', tab);
    } catch (e) {
      console.debug('Erro ao persistir aba DRE:', e);
    }
  }, []);

  const [selectedPeriod, setSelectedPeriod] = useState(() => {
    try {
      return localStorage.getItem('business_doctte_dre_period') || '30d';
    } catch {
      return '30d';
    }
  });

  const handleSelectPeriod = useCallback((periodId) => {
    setSelectedPeriod(periodId);
    try {
      localStorage.setItem('business_doctte_dre_period', periodId);
    } catch (e) {
      console.debug('Erro ao persistir período DRE:', e);
    }
  }, []);

  const filteredTransactions = useMemo(() => {
    if (!data.transactions || data.transactions.length === 0) return [];
    if (selectedPeriod === 'all') return data.transactions;

    const now = new Date();
    let cutoff = new Date();

    if (selectedPeriod === '30d') {
      cutoff.setDate(now.getDate() - 30);
    } else if (selectedPeriod === '90d') {
      cutoff.setDate(now.getDate() - 90);
    } else if (selectedPeriod === 'month') {
      cutoff = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (selectedPeriod === 'year') {
      cutoff = new Date(now.getFullYear(), 0, 1);
    }

    return data.transactions.filter((t) => {
      const dateStr = t.payment_date || t.date || t.due_date;
      if (!dateStr) return true;
      const d = new Date(dateStr);
      return d >= cutoff;
    });
  }, [data.transactions, selectedPeriod]);

  const filteredAppointments = useMemo(() => {
    if (!data.appointments || data.appointments.length === 0) return [];
    if (selectedPeriod === 'all') return data.appointments;

    const now = new Date();
    let cutoff = new Date();

    if (selectedPeriod === '30d') {
      cutoff.setDate(now.getDate() - 30);
    } else if (selectedPeriod === '90d') {
      cutoff.setDate(now.getDate() - 90);
    } else if (selectedPeriod === 'month') {
      cutoff = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (selectedPeriod === 'year') {
      cutoff = new Date(now.getFullYear(), 0, 1);
    }

    return data.appointments.filter((a) => {
      const dateStr = a.appointment_date || a.start_time || a.created_at;
      if (!dateStr) return true;
      const d = new Date(dateStr);
      return d >= cutoff;
    });
  }, [data.appointments, selectedPeriod]);

  const dre = useMemo(() => calculateDRE(filteredTransactions), [filteredTransactions]);

  const doctorCommissions = useMemo(
    () => calculateUnifiedDoctorCommissions(filteredAppointments, data.professionals, filteredTransactions),
    [filteredAppointments, data.professionals, filteredTransactions]
  );

  if (loading) return <PageSkeleton kpiCount={4} rowsCount={6} />;

  const isPositiveEbitda = dre.operatingResult >= 0;

  return (
    <div className="page-stack">
      <PageHeader
        title="DRE Multi-Clínica"
        subtitle="Demonstrativo consolidado e conciliação de repasses médicos"
        actions={
          <div className="financial-dre-controls">
            <SelectDropdown
              className="financial-period-select"
              value={selectedPeriod}
              onChange={handleSelectPeriod}
              ariaLabel="Período de apuração"
              options={PERIOD_OPTIONS.map((opt) => ({
                value: opt.id,
                label: opt.label,
              }))}
            />

            <SegmentedControl
              value={activeTab}
              onChange={handleSelectTab}
              ariaLabel="Visão financeira"
              options={[
                { id: 'dre', label: 'DRE Gerencial' },
                { id: 'commissions', label: 'Repasse Médico', count: doctorCommissions.length },
              ]}
            />
          </div>
        }
      />

      <div className="financial-kpi-grid">
        <MetricCard
          title="Receita bruta"
          value={formatCurrencyBRL(dre.grossRevenue)}
          badgeText={dre.grossRevenue > 0 ? 'Consolidado' : 'Sem movimento'}
          badgeType="brand"
          subvalue={`Deduções: ${formatCurrencyBRL(dre.deductions)}`}
        />

        <MetricCard
          title="Receita líquida"
          value={formatCurrencyBRL(dre.netRevenue)}
          badgeText={formatPercentage(dre.grossRevenue > 0 ? (dre.netRevenue / dre.grossRevenue) * 100 : 0)}
          badgeType="brand"
          subvalue="Após taxas e tributos"
          progress={dre.grossRevenue > 0 ? (dre.netRevenue / dre.grossRevenue) * 100 : undefined}
        />

        <MetricCard
          title="Margem de contribuição"
          value={formatCurrencyBRL(dre.contributionMargin)}
          badgeText={formatPercentage(dre.contributionMarginPercentage)}
          badgeType="positive"
          subvalue={`Custos variáveis: ${formatCurrencyBRL(dre.variableCosts)}`}
          progress={dre.grossRevenue > 0 ? Math.max(0, dre.contributionMarginPercentage) : undefined}
        />

        <MetricCard
          title="Resultado operacional (EBITDA)"
          value={formatCurrencyBRL(dre.operatingResult)}
          badgeText={formatPercentage(dre.operatingMarginPercentage)}
          badgeType={isPositiveEbitda ? 'positive' : 'negative'}
          subvalue={`Despesas fixas: ${formatCurrencyBRL(dre.fixedExpenses)}`}
          progress={dre.grossRevenue > 0 ? Math.max(0, dre.operatingMarginPercentage) : undefined}
        />
      </div>

      <div key={activeTab} className="tab-panel-enter">
        {activeTab === 'dre' ? (
          <DREStatementTable dre={dre} />
        ) : (
          <DoctorCommissionsTable doctorCommissions={doctorCommissions} />
        )}
      </div>
    </div>
  );
}
