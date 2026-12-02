import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { Link, useOutletContext } from 'react-router-dom';
import { getCrmDeepLink, supabase } from '../lib/supabase';
import {
  Plus,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from 'lucide-react';

export default function SettingsAssetsPage() {
  const { connectedClinics, currentOrg } = useBusinessAuth();
  const { effectiveCrmOrigin } = useBranding();
  const { openConnectModal } = useOutletContext() || {};

  const { data: entitlement } = useQuery({
    queryKey: ['business-entitlements', currentOrg?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('business_entitlements')
        .select('max_active_clinics, plan_tier')
        .eq('business_id', currentOrg.id)
        .maybeSingle();
      return data;
    },
    enabled: Boolean(currentOrg?.id),
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });

  const activeUnitsCount = connectedClinics.filter((a) => a.connection_status === 'active').length;
  const maxClinics = entitlement?.max_active_clinics;

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return (
          <span className="badge badge-green flex items-center gap-1">
            <CheckCircle2 style={{ width: 12, height: 12, color: 'var(--success)' }} />
            Conectada (Ativa)
          </span>
        );
      case 'pending_approval':
        return (
          <span className="badge badge-orange flex items-center gap-1">
            <Clock style={{ width: 12, height: 12, color: 'var(--warning)' }} />
            Aguardando Aprovação
          </span>
        );
      default:
        return (
          <span className="badge badge-neutral flex items-center gap-1">
            <AlertTriangle style={{ width: 12, height: 12 }} />
            {status}
          </span>
        );
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-primary">
            Ativos Empresariais — Clínicas Conectadas
          </h1>
          <p className="text-xs text-muted">
            Gerenciamento de unidades vinculadas ao portfólio {currentOrg?.name}
          </p>
        </div>

        <button
          type="button"
          onClick={openConnectModal}
          className="btn btn-primary"
        >
          <Plus style={{ width: 14, height: 14 }} />
          <span>+ Adicionar Clínica por ID</span>
        </button>
      </div>

      {/* Asset Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-primary" style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Unidades Vinculadas ({connectedClinics.length})
          </h3>
          <div className="flex items-center gap-2">
            {maxClinics && (
              <span className="badge badge-neutral">
                Cota Ativa: {activeUnitsCount} / {maxClinics} unidades
              </span>
            )}
            <Link
              to="/subscriptions?tab=holding"
              className="btn btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              Expandir Cota / Assinaturas
            </Link>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Unidade / Apelido na Rede</th>
                <th>Doctte ID (Código)</th>
                <th>Região</th>
                <th>Status</th>
                <th>Nível de Acesso</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {connectedClinics.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 24, textAlign: 'center' }} className="text-muted">
                    Nenhuma clínica vinculada a esta organização ainda.
                  </td>
                </tr>
              ) : (
                connectedClinics.map((asset) => {
                  const originalName = asset.clinic?.name || 'Clínica';
                  const alias = asset.alias_name || originalName;
                  const shortCode = asset.clinic?.short_code || `DOC-${asset.clinic_id.substring(0, 6).toUpperCase()}`;

                  return (
                    <tr key={asset.id}>
                      <td>
                        <div className="font-semibold text-primary">{alias}</div>
                        {alias !== originalName && (
                          <div className="text-muted" style={{ fontSize: '0.6875rem' }}>Nome Oficial: {originalName}</div>
                        )}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {shortCode}
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>
                        {asset.region_group || '—'}
                      </td>
                      <td>
                        {getStatusBadge(asset.connection_status)}
                      </td>
                      <td style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                        {asset.access_level?.replace('_', ' ')}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <a
                          href={getCrmDeepLink(asset.clinic_id, effectiveCrmOrigin)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost"
                          style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--accent-primary)' }}
                        >
                          <span>Abrir no CRM</span>
                          <ExternalLink style={{ width: 12, height: 12, marginLeft: 4 }} />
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
