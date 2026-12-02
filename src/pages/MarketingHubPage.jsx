import React from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import {
  formatCurrencyBRL,
  formatPercentage,
  summarizeMarketingNetwork,
} from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { CRM_APP_URL } from '../lib/supabase';
import {
  Radio,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  Share2,
  ExternalLink,
} from 'lucide-react';

const NORMALIZED_CRM_URL = String(CRM_APP_URL || 'https://app.doctte.com').replace(/\/$/, '');

const STATUS_BADGE = {
  active: { label: 'CAPI & Eventos Ativos', cls: 'badge-green' },
  partial: { label: 'Pixel Parcial (Eventos off)', cls: 'badge-amber' },
  unconfigured: { label: 'Não Configurado no CRM', cls: 'badge-neutral' },
};

export default function MarketingHubPage() {
  const { selectedClinicIds, connectedClinics } = useBusinessAuth();
  const { data, loading } = useMultiClinicData(selectedClinicIds);

  const activeClinics = connectedClinics.filter((c) => selectedClinicIds.includes(c.clinic_id));

  if (loading) return <LoadingSpinner message="Carregando integradores de tráfego e Meta CAPI..." />;

  const totalLeads = data.leads.length;
  const wonLeads = data.leads.filter((l) => l.converted_patient_id || l.stage === 'won' || l.stage === 'scheduled').length;
  const summary = summarizeMarketingNetwork({
    activeClinics,
    marketingIntegrations: data.marketingIntegrations,
    leads: data.leads,
    appointments: data.appointments,
    transactions: data.transactions,
  });

  const healthyCount = summary.configuredCount;
  const healthBadge = activeClinics.length === 0
    ? 'Sem unidades'
    : `${healthyCount}/${activeClinics.length} Configuradas`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-primary">
            Central de Tráfego, Pixels & Conversões CAPI
          </h1>
          <p className="text-xs text-muted">
            Monitoramento consolidado de Meta Pixel, Google Ads e atribuição real de campanhas
          </p>
        </div>
      </div>

      {/* Top Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <MetricCard
          title="Leads & Origem no Período"
          value={totalLeads}
          subvalue={`Convertidos: ${wonLeads} • Rastreados UTM/Click: ${summary.trackedAppointmentsCount}`}
          badgeText={`${formatPercentage(totalLeads > 0 ? (wonLeads / totalLeads) * 100 : 0)} Tx. Conv.`}
          badgeType={wonLeads > 0 ? 'positive' : 'neutral'}
          icon={TrendingUp}
          helperText="Tráfego Pago & Orgânico"
        />

        <MetricCard
          title="Receita Atribuída ao Tráfego"
          value={formatCurrencyBRL(summary.attributedRevenue)}
          subvalue={`Base total paga: ${formatCurrencyBRL(summary.totalPaidRevenue)}`}
          badgeText={summary.attributedRevenue > 0 ? 'Atribuição Real' : 'Sem UTM/Origem'}
          badgeType={summary.attributedRevenue > 0 ? 'brand' : 'neutral'}
          icon={Share2}
          helperText="Cruzamento CRM x Origem"
        />

        <MetricCard
          title="Status de Pixels da Rede"
          value={`${summary.activeEventsCount} CAPI Ativo`}
          subvalue={`Total de unidades selecionadas: ${activeClinics.length}`}
          badgeText={healthBadge}
          badgeType={healthyCount > 0 ? 'positive' : 'neutral'}
          icon={Radio}
          helperText="Meta CAPI & Google Tag"
        />
      </div>

      {/* Pixels and Conversions per Clinic Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold text-primary" style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Status de Integração por Unidade
            </h3>
            <p className="text-xs text-muted">
              Status real das integrações configuradas nas clínicas conectadas (tokens OAuth isolados)
            </p>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Clínica</th>
                <th>Meta Pixel / Google Tag</th>
                <th>Status CAPI & Eventos</th>
                <th style={{ textAlign: 'right' }}>Leads da Unidade</th>
                <th style={{ textAlign: 'right' }}>Configuração</th>
              </tr>
            </thead>
            <tbody>
              {summary.clinicStatuses.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 24, textAlign: 'center' }} className="text-muted">
                    Nenhuma unidade selecionada no filtro atual.
                  </td>
                </tr>
              ) : (
                summary.clinicStatuses.map((unit) => {
                  const statusMeta = STATUS_BADGE[unit.integrationStatus] || STATUS_BADGE.unconfigured;
                  return (
                    <tr key={unit.clinicId}>
                      <td>
                        <div className="font-semibold text-primary">{unit.clinicName}</div>
                        <div className="text-xs text-muted" style={{ fontSize: '0.6875rem' }}>{unit.cnpj}</div>
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <div>Meta: {unit.metaPixelId || 'Não configurado'}</div>
                        <div className="text-muted">Google: {unit.googleTagId || 'Não configurado'}</div>
                      </td>
                      <td>
                        <span className={`badge ${statusMeta.cls} flex items-center gap-1`} style={{ width: 'fit-content' }}>
                          {unit.integrationStatus === 'active' ? (
                            <CheckCircle style={{ width: 12, height: 12 }} />
                          ) : (
                            <AlertCircle style={{ width: 12, height: 12 }} />
                          )}
                          {statusMeta.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {unit.leadsCount} leads
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <a
                          href={`${NORMALIZED_CRM_URL}/settings`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost"
                          style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                        >
                          <span>Configurar no CRM</span>
                          <ExternalLink style={{ width: 12, height: 12 }} />
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
