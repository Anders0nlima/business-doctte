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
import LoadingSpinner from '../components/common/LoadingSpinner';
import DREStatementTable from '../components/financial/DREStatementTable';
import DoctorCommissionsTable from '../components/financial/DoctorCommissionsTable';
import { DollarSign, PieChart, TrendingDown, TrendingUp, Calendar } from 'lucide-react';
import './FinancialDREPage.css';

const PERIOD_OPTIONS = [
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'month', label: 'Este Mês' },
  { id: '90d', label: 'Últimos 90 dias' },
  { id: 'year', label: 'Ano Atual' },
  { id: 'all', label: 'Todo o Histórico' },
];

export default function FinancialDREPage() {
  const { selectedClinicIds } = useBusinessAuth();
  const { data, loading } = useMultiClinicData(selectedClinicIds);

  // Persistência da aba selecionada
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

  // Persistência do filtro de período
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

  // Filtragem temporal dos agendamentos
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

  const dre = useMemo(() => {
    return calculateDRE(filteredTransactions);
  }, [filteredTransactions]);

  const doctorCommissions = useMemo(() => {
    return calculateUnifiedDoctorCommissions(filteredAppointments, data.professionals, filteredTransactions);
  }, [filteredAppointments, data.professionals, filteredTransactions]);

  if (loading) return <LoadingSpinner message="Calculando DRE e conciliação de repasses..." />;

  const isPositiveEbitda = dre.operatingResult >= 0;

  return (
    <div className="financial-dre-page">
      {/* Cabeçalho Executivo */}
      <div className="financial-dre-header">
        <div className="financial-dre-title-group">
          <h1>DRE Multi-Unidade & Inteligência Financeira</h1>
          <p>
            Demonstrativo consolidado do resultado das clínicas conectadas e conciliação unificada de corpo médico
          </p>
        </div>

        <div className="financial-dre-controls">
          {/* Seletor de Período */}
          <div className="financial-period-selector">
            <Calendar style={{ width: 14, height: 14, color: 'var(--text-muted)', marginLeft: 4 }} strokeWidth={1.5} />
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPeriod(opt.id)}
                className={`financial-period-btn ${selectedPeriod === opt.id ? 'active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Abas DRE vs Repasses */}
          <div className="financial-tabs-nav">
            <button
              type="button"
              onClick={() => handleSelectTab('dre')}
              className={`financial-tab-btn ${activeTab === 'dre' ? 'active' : ''}`}
            >
              DRE Gerencial
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('commissions')}
              className={`financial-tab-btn ${activeTab === 'commissions' ? 'active' : ''}`}
            >
              Repasse Médico ({doctorCommissions.length})
            </button>
          </div>
        </div>
      </div>

      {/* Grid de KPIs Financeiros Executivos */}
      <div className="financial-kpi-grid">
        <MetricCard
          title="Receita Bruta da Rede"
          value={formatCurrencyBRL(dre.grossRevenue)}
          subvalue={`Deduções: ${formatCurrencyBRL(dre.deductions)}`}
          badgeText={dre.grossRevenue > 0 ? 'Faturamento Total' : 'Sem movimentação'}
          badgeType="brand"
          icon={DollarSign}
        />

        <MetricCard
          title="Receita Líquida"
          value={formatCurrencyBRL(dre.netRevenue)}
          subvalue="Após taxas de meios de pgto e tributos"
          badgeText={formatPercentage(dre.grossRevenue > 0 ? (dre.netRevenue / dre.grossRevenue) * 100 : 0)}
          badgeType="brand"
          icon={TrendingUp}
        />

        <MetricCard
          title="Margem de Contribuição"
          value={formatCurrencyBRL(dre.contributionMargin)}
          subvalue={`Custos Variáveis: ${formatCurrencyBRL(dre.variableCosts)}`}
          badgeText={formatPercentage(dre.contributionMarginPercentage)}
          badgeType="positive"
          icon={PieChart}
        />

        <MetricCard
          title="Resultado Operacional (EBITDA)"
          value={formatCurrencyBRL(dre.operatingResult)}
          subvalue={`Despesas Fixas: ${formatCurrencyBRL(dre.fixedExpenses)}`}
          badgeText={formatPercentage(dre.operatingMarginPercentage)}
          badgeType={isPositiveEbitda ? 'positive' : 'negative'}
          icon={isPositiveEbitda ? TrendingUp : TrendingDown}
        />
      </div>

      {/* Painéis de Conteúdo */}
      {activeTab === 'dre' ? (
        <DREStatementTable dre={dre} />
      ) : (
        <DoctorCommissionsTable doctorCommissions={doctorCommissions} />
      )}
    </div>
  );
}
