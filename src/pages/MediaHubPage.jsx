import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { mediaHubService } from '../services/mediaHubService';
import PageHeader from '../components/common/PageHeader';
import SegmentedControl from '../components/common/SegmentedControl';
import PageSkeleton from '../components/common/PageSkeleton';
import MediaInventoryTab from '../components/media-hub/MediaInventoryTab';
import MediaApprovalTab from '../components/media-hub/MediaApprovalTab';
import MediaBenefitsLedgerTab from '../components/media-hub/MediaBenefitsLedgerTab';
import MediaPreviewModal from '../components/media-hub/MediaPreviewModal';
import './MediaHubPage.css';

const HUB_TABS = [
  { id: 'inventory', label: 'Espaços & Regras' },
  { id: 'approval', label: 'Moderação de TV' },
  { id: 'ledger', label: 'Créditos & Desempenho' },
];

export default function MediaHubPage() {
  const { currentOrg, user } = useBusinessAuth();
  const queryClient = useQueryClient();
  const businessId = currentOrg?.id || '';

  const [activeTab, setActiveTab] = useState('inventory');
  const [previewCampaign, setPreviewCampaign] = useState(null);
  const [moderatingId, setModeratingId] = useState(null);

  const { data: bundle, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['media-hub-bundle', businessId],
    queryFn: () => mediaHubService.fetchMediaHubBundle(businessId),
    enabled: Boolean(businessId),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const saveConfigMutation = useMutation({
    mutationFn: (config) =>
      mediaHubService.saveBusinessAdConfig({
        businessId,
        userId: user?.id || null,
        config,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['media-hub-bundle', businessId] });
      toast.success('Configurações de mídia salvas.');
      if (res?.syncWarning) {
        toast.warning(res.syncWarning);
      }
    },
    onError: (err) => toast.error(err?.message || 'Erro ao salvar regras.'),
  });

  const syncInventoryMutation = useMutation({
    mutationFn: () => mediaHubService.publishClinicInventory(businessId),
    onSuccess: (res) => {
      toast.success(`Inventário sincronizado (${res?.clinics_count || 0} unidades).`);
    },
    onError: (err) => toast.error(err?.message || 'Falha na sincronização Cotapubli.'),
  });

  const handleModerate = async (campaignId, decision, reason = null) => {
    setModeratingId(campaignId);
    try {
      const res = await mediaHubService.moderateTvCampaign({
        businessId,
        campaignId,
        decision,
        reason,
      });
      await queryClient.invalidateQueries({ queryKey: ['media-hub-bundle', businessId] });
      setPreviewCampaign(null);
      toast.success('Moderação aplicada com sucesso.');
      if (res?.cotapubli_warning) {
        toast.warning(res.cotapubli_warning);
      }
    } catch (err) {
      toast.error(err?.message || 'Erro ao moderar campanha.');
    } finally {
      setModeratingId(null);
    }
  };

  if (isLoading) return <PageSkeleton kpiCount={0} rowsCount={5} />;

  const adFreeActive = Boolean(bundle?.adConfig?.patient_app_ad_free);
  const pendingCount = (bundle?.campaigns || []).filter((c) => c.approval_status === 'pending').length;

  const tabsWithCount = HUB_TABS.map((t) =>
    t.id === 'approval' ? { ...t, count: pendingCount } : t
  );

  return (
    <div className="page-stack">
      <PageHeader
        title="Mídia & Benefícios"
        subtitle={`Governança das TVs de recepção de ${currentOrg?.name || 'Doctte Business'} e créditos de mídia`}
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
            <span>{isFetching ? 'Atualizando...' : 'Atualizar'}</span>
          </button>
        }
      />

      <div className="notice-strip">
        <div className="notice-strip-main">
          <span
            className={`status-dot ${adFreeActive ? 'success' : 'brand'}`}
            aria-hidden="true"
          />
          <div>
            <strong className="text-primary">
              {adFreeActive
                ? 'App do Paciente sem anúncios (Ad-Free ativo)'
                : 'App do Paciente no modo subsidiado (Rede Doctte)'}
            </strong>
            <span className="text-muted" style={{ marginLeft: 8 }}>
              {adFreeActive
                ? 'Exibição patrocinada desativada neste portfólio.'
                : 'Remova anúncios com o adicional Ad-Free por R$ 149/mês.'}
            </span>
          </div>
        </div>

        <Link to="/subscriptions" className="btn btn-secondary btn-sm">
          {adFreeActive ? 'Gerenciar assinatura' : 'Contratar Ad-Free'}
        </Link>
      </div>

      <div>
        <SegmentedControl
          options={tabsWithCount}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Abas do Hub de Mídia"
        />
      </div>

      {activeTab === 'inventory' && (
        <MediaInventoryTab
          key={`${bundle?.adConfig?.updated_at || 'cfg'}-${bundle?.adConfig?.tv_monetization_enabled}`}
          adConfig={bundle?.adConfig}
          clinics={bundle?.clinics}
          onSaveConfig={(cfg) => saveConfigMutation.mutateAsync(cfg)}
          onSyncInventory={() => syncInventoryMutation.mutate()}
          saving={saveConfigMutation.isPending}
          syncing={syncInventoryMutation.isPending}
        />
      )}

      {activeTab === 'approval' && (
        <MediaApprovalTab
          campaigns={bundle?.campaigns}
          blockedCategories={bundle?.adConfig?.blocked_categories}
          metricsByCampaign={bundle?.metricsByCampaign}
          moderatingId={moderatingId}
          onPreview={(camp) => setPreviewCampaign(camp)}
          onModerate={handleModerate}
        />
      )}

      {activeTab === 'ledger' && (
        <MediaBenefitsLedgerTab
          adConfig={bundle?.adConfig}
          campaigns={bundle?.campaigns}
          metricsByCampaign={bundle?.metricsByCampaign}
          poolWallet={bundle?.poolWallet}
          tvLedger={bundle?.tvLedger}
        />
      )}

      {previewCampaign && (
        <MediaPreviewModal
          campaign={previewCampaign}
          submitting={moderatingId === previewCampaign.id}
          onClose={() => setPreviewCampaign(null)}
          onModerate={handleModerate}
        />
      )}
    </div>
  );
}
