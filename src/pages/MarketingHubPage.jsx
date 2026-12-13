import React, { useMemo, useState } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import {
  formatCurrencyBRL,
  formatPercentage,
  summarizeMarketingNetwork,
} from '../utils/multiClinicHelpers';
import MetricCard from '../components/common/MetricCard';
import PageHeader from '../components/common/PageHeader';
import DataPanel from '../components/common/DataPanel';
import PageSkeleton from '../components/common/PageSkeleton';
import { CRM_APP_URL } from '../lib/supabase';
import { ExternalLink } from 'lucide-react';

const NORMALIZED_CRM_URL = String(CRM_APP_URL || 'https://app.doctte.com').replace(/\/$/, '');

const STATUS_BADGE = {
  active: { label: 'CAPI & Eventos ativos', cls: 'badge-green' },
  partial: { label: 'Pixel parcial', cls: 'badge-amber' },
  unconfigured: { label: 'Não configurado', cls: 'badge-neutral' },
};

export default function MarketingHubPage() {
  const { selectedClinicIds, connectedClinics } = useBusinessAuth();
  const { data, loading } = useMultiClinicData(selectedClinicIds);
  const [searchTerm, setSearchTerm] = useState('');

  const activeClinics = connectedClinics.filter((c) => selectedClinicIds.includes(c.clinic_id));

  const totalLeads = data.leads.length;
  const wonLeads = data.leads.filter((l) => l.converted_patient_id || l.stage === 'won' || l.stage === 'scheduled').length;
  const summary = useMemo(
    () =>
      summarizeMarketingNetwork({
        activeClinics,
        marketingIntegrations: data.marketingIntegrations,
        leads: data.leads,
        appointments: data.appointments,
        transactions: data.transactions,
      }),
    [activeClinics, data.marketingIntegrations, data.leads, data.appointments, data.transactions]
  );

  const filteredStatuses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return summary.clinicStatuses;
    return summary.clinicStatuses.filter(
      (unit) =>
        String(unit.clinicName || '').toLowerCase().includes(q) ||
        String(unit.metaPixelId || '').toLowerCase().includes(q) ||
        String(unit.googleTagId || '').toLowerCase().includes(q)
    );
  }, [summary.clinicStatuses, searchTerm]);

  if (loading) return <PageSkeleton kpiCount={3} rowsCount={5} />;

  const healthyCount = summary.configuredCount;
  const healthBadge = activeClinics.length === 0
    ? 'Sem unidades'
    : `${healthyCount}/${activeClinics.length} configuradas`;

  return (
    <div className="page-stack">
      <PageHeader
        title="Tráfego, Pixels & Conversões CAPI"
        subtitle="Monitoramento consolidado de Meta Pixel, Google Tag e atribuição de campanhas"
      />

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <MetricCard
          title="Leads no período"
          value={totalLeads}
          badgeText={`${formatPercentage(totalLeads > 0 ? (wonLeads / totalLeads) * 100 : 0)} conversão`}
          badgeType={wonLeads > 0 ? 'positive' : 'neutral'}
          subvalue={`Convertidos: ${wonLeads} · Rastreados: ${summary.trackedAppointmentsCount}`}
          progress={totalLeads > 0 ? (wonLeads / totalLeads) * 100 : undefined}
        />

        <MetricCard
          title="Receita atribuída ao tráfego"
          value={formatCurrencyBRL(summary.attributedRevenue)}
          badgeText={summary.attributedRevenue > 0 ? 'Atribuição real' : 'Sem UTM'}
          badgeType={summary.attributedRevenue > 0 ? 'brand' : 'neutral'}
          subvalue={`Base paga total: ${formatCurrencyBRL(summary.totalPaidRevenue)}`}
        />

        <MetricCard
          title="Pixels ativos na rede"
          value={`${summary.activeEventsCount} CAPI`}
          badgeText={healthBadge}
          badgeType={healthyCount > 0 ? 'positive' : 'neutral'}
          subvalue={`${activeClinics.length} ${activeClinics.length === 1 ? 'unidade selecionada' : 'unidades selecionadas'}`}
        />
      </div>

      <DataPanel
        title="Integrações por unidade"
        count={filteredStatuses.length}
        subtitle="Tokens e identificadores configurados no CRM de cada clínica"
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar clínica ou Pixel ID..."
        enableSlashShortcut
      >
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Clínica</th>
                <th>Meta Pixel / Google Tag</th>
                <th>Status CAPI</th>
                <th style={{ textAlign: 'right' }}>Leads</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {filteredStatuses.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 28, textAlign: 'center' }} className="text-muted">
                    Nenhuma unidade encontrada para o filtro atual.
                  </td>
                </tr>
              ) : (
                filteredStatuses.map((unit) => {
                  const statusMeta = STATUS_BADGE[unit.integrationStatus] || STATUS_BADGE.unconfigured;
                  return (
                    <tr key={unit.clinicId}>
                      <td>
                        <div className="font-semibold text-primary">{unit.clinicName}</div>
                        {unit.cnpj && <div className="text-xs text-muted">{unit.cnpj}</div>}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <div>Meta: {unit.metaPixelId || '—'}</div>
                        <div className="text-muted">Google: {unit.googleTagId || '—'}</div>
                      </td>
                      <td>
                        <span className={`badge ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {unit.leadsCount}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <a
                          href={`${NORMALIZED_CRM_URL}/settings`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          <span>Configurar no CRM</span>
                          <ExternalLink size={12} />
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </DataPanel>
    </div>
  );
}
