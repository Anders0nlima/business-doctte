import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import {
  calculateDRE,
  calculateUnifiedDoctorCommissions,
  formatCurrencyBRL,
  formatPercentage,
} from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { DollarSign, PieChart, Users, TrendingDown, TrendingUp } from 'lucide-react';

export default function FinancialDREPage() {
  const { selectedClinicIds, connectedClinics } = useBusinessAuth();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    transactions: [],
    appointments: [],
    professionals: [],
  });
  const [activeTab, setActiveTab] = useState('dre'); // 'dre' | 'commissions'

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const res = await multiClinicService.fetchMultiClinicData(selectedClinicIds);
      setData(res);
      setLoading(false);
    }
    loadData();
  }, [selectedClinicIds]);

  const dre = calculateDRE(data.transactions);
  const doctorCommissions = calculateUnifiedDoctorCommissions(data.appointments, data.professionals);

  if (loading) return <LoadingSpinner message="Calculando DRE e conciliação de repasses..." />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            DRE Multi-Clínica & Inteligência Financeira
          </h1>
          <p className="text-xs text-slate-500">
            Demonstrativo do Resultado do Exercício consolidado e repasse unificado de médicos
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex bg-slate-200 p-0.5 rounded text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('dre')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === 'dre' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            DRE Gerencial Consolidado
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('commissions')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === 'commissions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Repasse Médico Unificado ({doctorCommissions.length})
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard
          title="Receita Bruta da Rede"
          value={formatCurrencyBRL(dre.grossRevenue)}
          subvalue={`Deduções: ${formatCurrencyBRL(dre.deductions)}`}
          badgeText="100%"
          badgeType="neutral"
          icon={DollarSign}
        />

        <MetricCard
          title="Receita Líquida"
          value={formatCurrencyBRL(dre.netRevenue)}
          subvalue="Após taxas de cartão e tributos"
          badgeText={formatPercentage(dre.grossRevenue > 0 ? (dre.netRevenue / dre.grossRevenue) * 100 : 0)}
          badgeType="brand"
          icon={TrendingUp}
        />

        <MetricCard
          title="Margem de Contribuição"
          value={formatCurrencyBRL(dre.contributionMargin)}
          subvalue={`Custos Var.: ${formatCurrencyBRL(dre.variableCosts)}`}
          badgeText={formatPercentage(dre.contributionMarginPercentage)}
          badgeType="positive"
          icon={PieChart}
        />

        <MetricCard
          title="Resultado Operacional (EBITDA)"
          value={formatCurrencyBRL(dre.operatingResult)}
          subvalue={`Despesas Fixas: ${formatCurrencyBRL(dre.fixedExpenses)}`}
          badgeText={formatPercentage(dre.operatingMarginPercentage)}
          badgeType={dre.operatingResult >= 0 ? 'positive' : 'negative'}
          icon={dre.operatingResult >= 0 ? TrendingUp : TrendingDown}
        />
      </div>

      {activeTab === 'dre' ? (
        /* DRE Table View */
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">
            Demonstrativo Consolidado de Contas
          </h3>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-200 font-bold text-slate-900">
              <span>(=) RECEITA OPERACIONAL BRUTA</span>
              <span>{formatCurrencyBRL(dre.grossRevenue)}</span>
            </div>

            <div className="flex justify-between py-1.5 text-slate-600 pl-4">
              <span>(-) Deduções da Receita Bruta (Taxas de Meios de Pagamento & Impostos)</span>
              <span className="text-rose-600">({formatCurrencyBRL(dre.deductions)})</span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-200 font-semibold text-slate-900 bg-slate-50 px-2 rounded">
              <span>(=) RECEITA OPERACIONAL LÍQUIDA</span>
              <span>{formatCurrencyBRL(dre.netRevenue)}</span>
            </div>

            <div className="flex justify-between py-1.5 text-slate-600 pl-4">
              <span>(-) Custos Variáveis (Insumos Médicos, Repasses & Exames)</span>
              <span className="text-rose-600">({formatCurrencyBRL(dre.variableCosts)})</span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-200 font-semibold text-slate-900 bg-slate-50 px-2 rounded">
              <span>(=) MARGEM DE CONTRIBUIÇÃO BRUTA</span>
              <span>{formatCurrencyBRL(dre.contributionMargin)} ({formatPercentage(dre.contributionMarginPercentage)})</span>
            </div>

            <div className="flex justify-between py-1.5 text-slate-600 pl-4">
              <span>(-) Despesas Operacionais e Administrativas Fixas</span>
              <span className="text-rose-600">({formatCurrencyBRL(dre.fixedExpenses)})</span>
            </div>

            <div className="flex justify-between py-3 border-t-2 border-slate-900 font-bold text-sm text-slate-900 bg-slate-100 px-3 rounded">
              <span>(=) RESULTADO OPERACIONAL LÍQUIDO / EBITDA DA REDE</span>
              <span className={dre.operatingResult >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                {formatCurrencyBRL(dre.operatingResult)} ({formatPercentage(dre.operatingMarginPercentage)})
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* Unified Doctor Commissions View */
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Repasse Médico Unificado por Profissional
              </h3>
              <p className="text-[11px] text-slate-400">
                Consolidação de comissões para profissionais que atendem em múltiplas clínicas do grupo
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                  <th className="py-2 px-3 font-semibold">Profissional & Registro</th>
                  <th className="py-2 px-3 font-semibold">Especialidade</th>
                  <th className="py-2 px-3 font-semibold text-center">Unidades</th>
                  <th className="py-2 px-3 font-semibold text-right">Consultas</th>
                  <th className="py-2 px-3 font-semibold text-right">Produção Bruta</th>
                  <th className="py-2 px-3 font-semibold text-right">Comissão Devida</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctorCommissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-slate-400">
                      Nenhum repasse médico calculado no período selecionado.
                    </td>
                  </tr>
                ) : (
                  doctorCommissions.map((doc) => (
                    <tr key={doc.key} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{doc.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">CRM {doc.crm}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{doc.specialty}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {doc.clinicsCount} {doc.clinicsCount === 1 ? 'clínica' : 'clínicas'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-800">
                        {doc.appointmentsCount}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700">
                        {formatCurrencyBRL(doc.grossGenerated)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {formatCurrencyBRL(doc.totalCommissionDue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
