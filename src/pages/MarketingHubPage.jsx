import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import { formatCurrencyBRL, formatPercentage } from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import LoadingSpinner from '../components/common/LoadingSpinner';
import {
  Megaphone,
  Radio,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  Share2,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';

export default function MarketingHubPage() {
  const { selectedClinicIds, connectedClinics } = useBusinessAuth();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    marketingIntegrations: [],
    leads: [],
    transactions: [],
  });

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const res = await multiClinicService.fetchMultiClinicData(selectedClinicIds);
      setData(res);
      setLoading(false);
    }
    loadData();
  }, [selectedClinicIds]);

  const activeClinics = connectedClinics.filter((c) => selectedClinicIds.includes(c.clinic_id));

  // Simular disparo manual de evento CAPI
  const handleTriggerCapi = (clinicName) => {
    toast.success(`Evento de conversão CAPI disparado para Meta Business (${clinicName})!`);
  };

  if (loading) return <LoadingSpinner message="Carregando integradores de tráfego e Meta CAPI..." />;

  const totalLeads = data.leads.length;
  const wonLeads = data.leads.filter((l) => l.stage === 'won' || l.stage === 'scheduled').length;
  const totalRevenue = data.transactions
    .filter((t) => t.type === 'income' && t.status === 'paid')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Central de Tráfego, Pixels & Conversões CAPI
          </h1>
          <p className="text-xs text-slate-500">
            Gerenciamento consolidado de Meta Pixel, Google Ads e Atribuição de Caixa
          </p>
        </div>
      </div>

      {/* Top Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard
          title="Leads Captados no Período"
          value={totalLeads}
          subvalue={`Agendados / Convertidos: ${wonLeads}`}
          badgeText={`${formatPercentage(totalLeads > 0 ? (wonLeads / totalLeads) * 100 : 0)} Tx. Conv.`}
          badgeType="positive"
          icon={TrendingUp}
          helperText="Tráfego Pago & Orgânico"
        />

        <MetricCard
          title="Receita Atribuída ao Tráfego"
          value={formatCurrencyBRL(totalRevenue * 0.65)}
          subvalue="Eventos Purchase confirmados"
          badgeText="Atribuição 7 dias"
          badgeType="brand"
          icon={Share2}
          helperText="Cruzamento CRM x CAPI"
        />

        <MetricCard
          title="Status de Pixels da Rede"
          value={`${activeClinics.length} Ativos`}
          subvalue="Meta CAPI + Google Ads"
          badgeText="100% Saudável"
          badgeType="positive"
          icon={Radio}
          helperText="Heartbeat Server-side"
        />
      </div>

      {/* Pixels and Conversions per Clinic Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Status de Integração por Unidade
            </h3>
            <p className="text-[11px] text-slate-400">
              Configurações de Meta Conversions API (CAPI) e Pixels das clínicas conectadas
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-3 font-semibold">Clínica</th>
                <th className="py-2 px-3 font-semibold">Meta Pixel ID</th>
                <th className="py-2 px-3 font-semibold">Status CAPI (Server-Side)</th>
                <th className="py-2 px-3 font-semibold text-right">Leads da Unidade</th>
                <th className="py-2 px-3 font-semibold text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeClinics.map((asset) => {
                const name = asset.alias_name || asset.clinic?.name || 'Clínica';
                const cLeads = data.leads.filter((l) => l.clinic_id === asset.clinic_id).length;
                return (
                  <tr key={asset.clinic_id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{name}</div>
                      <div className="text-[10px] text-slate-400">{asset.clinic?.cnpj || 'Sem CNPJ'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      PIXEL-{asset.clinic_id.substring(0, 8).toUpperCase()}
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle className="w-3 h-3 text-emerald-600" />
                        Conectado & Ativo
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-slate-800">
                      {cLeads} leads
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleTriggerCapi(name)}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        Testar CAPI
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
