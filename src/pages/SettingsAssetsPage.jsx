import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { Link, useOutletContext } from 'react-router-dom';
import { getCrmDeepLink, supabase } from '../lib/supabase';
import PageHeader from '../components/common/PageHeader';
import DataPanel from '../components/common/DataPanel';
import { Plus, ExternalLink } from 'lucide-react';

export default function SettingsAssetsPage() {
  const { connectedClinics, currentOrg } = useBusinessAuth();
  const { effectiveCrmOrigin } = useBranding();
  const { openConnectModal } = useOutletContext() || {};
  const [searchTerm, setSearchTerm] = useState('');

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

  const filteredClinics = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return connectedClinics;
    return connectedClinics.filter((asset) => {
      const originalName = String(asset.clinic?.name || '').toLowerCase();
      const alias = String(asset.alias_name || '').toLowerCase();
      const shortCode = String(asset.clinic?.short_code || '').toLowerCase();
      const region = String(asset.region_group || '').toLowerCase();
      return (
        originalName.includes(q) ||
        alias.includes(q) ||
        shortCode.includes(q) ||
        region.includes(q)
      );
    });
  }, [connectedClinics, searchTerm]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return <span className="badge badge-green">Conectada</span>;
      case 'pending_approval':
        return <span className="badge badge-orange">Aguardando aprovação</span>;
      default:
        return <span className="badge badge-neutral">{status}</span>;
    }
  };

  return (
    <div className="page-stack">
      <PageHeader
        title="Clínicas Vinculadas"
        subtitle={`Unidades conectadas ao portfólio ${currentOrg?.name || ''}`}
        actions={
          <button type="button" onClick={openConnectModal} className="btn btn-primary">
            <Plus size={14} />
            <span>Conectar clínica por ID</span>
          </button>
        }
      />

      <DataPanel
        title="Unidades vinculadas"
        count={filteredClinics.length}
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar clínica, código ou região..."
        enableSlashShortcut
        actions={
          <div className="flex items-center gap-2">
            {maxClinics && (
              <span className="badge badge-neutral badge-tag">
                Cota: {activeUnitsCount} / {maxClinics}
              </span>
            )}
            <Link to="/subscriptions?tab=holding" className="btn btn-secondary btn-sm">
              Expandir cota
            </Link>
          </div>
        }
      >
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Unidade</th>
                <th>Doctte ID</th>
                <th>Região</th>
                <th>Status</th>
                <th>Acesso</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {filteredClinics.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28, textAlign: 'center' }} className="text-muted">
                    Nenhuma clínica vinculada encontrada.
                  </td>
                </tr>
              ) : (
                filteredClinics.map((asset) => {
                  const originalName = asset.clinic?.name || 'Clínica';
                  const alias = asset.alias_name || originalName;
                  const shortCode = asset.clinic?.short_code || `DOC-${asset.clinic_id.substring(0, 6).toUpperCase()}`;

                  return (
                    <tr key={asset.id}>
                      <td>
                        <div className="font-semibold text-primary">{alias}</div>
                        {alias !== originalName && (
                          <div className="text-muted text-xs">{originalName}</div>
                        )}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {shortCode}
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>
                        {asset.region_group || '—'}
                      </td>
                      <td>{getStatusBadge(asset.connection_status)}</td>
                      <td style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                        {asset.access_level?.replace('_', ' ')}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <a
                          href={getCrmDeepLink(asset.clinic_id, effectiveCrmOrigin)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          <span>Abrir no CRM</span>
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
