import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Save, Send } from 'lucide-react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { useWhitelabelConfig } from '../hooks/useWhitelabelConfig';
import { resolveWhitelabelTabKey } from '../utils/authSessionHelpers';
import PageHeader from '../components/common/PageHeader';
import SegmentedControl from '../components/common/SegmentedControl';
import PageSkeleton from '../components/common/PageSkeleton';
import WhitelabelLockedState from '../components/whitelabel/WhitelabelLockedState';
import WhitelabelIdentitySection from '../components/whitelabel/WhitelabelIdentitySection';
import WhitelabelThemeSection from '../components/whitelabel/WhitelabelThemeSection';
import WhitelabelDomainsSection from '../components/whitelabel/WhitelabelDomainsSection';
import WhitelabelUnitsSection from '../components/whitelabel/WhitelabelUnitsSection';
import WhitelabelWidgetSection from '../components/whitelabel/WhitelabelWidgetSection';
import WhitelabelPatientAppSection from '../components/whitelabel/WhitelabelPatientAppSection';
import WhitelabelLivePreview from '../components/whitelabel/WhitelabelLivePreview';
import './SettingsWhitelabelPage.css';

const TABS = [
  { id: 'identity', label: 'Identidade' },
  { id: 'theme', label: 'Cores & Login' },
  { id: 'patient_app', label: 'App Paciente' },
  { id: 'domains', label: 'Domínios' },
  { id: 'units', label: 'Unidades' },
  { id: 'widget', label: 'Widget' },
];

const VALID_TAB_IDS = TABS.map((t) => t.id);

export default function SettingsWhitelabelPage() {
  const { currentOrg, connectedClinics, refreshAssets } = useBusinessAuth();
  const { effectiveCrmOrigin, refreshOrgBranding } = useBranding();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveWhitelabelTabKey(searchParams.get('tab'), VALID_TAB_IDS);

  const handleTabChange = (tabId) => {
    const resolved = resolveWhitelabelTabKey(tabId, VALID_TAB_IDS);
    setSearchParams({ tab: resolved }, { replace: true });
  };

  const config = useWhitelabelConfig(currentOrg, {
    onPublished: refreshOrgBranding,
  });

  if (config.loading) {
    return <PageSkeleton kpiCount={0} rowsCount={5} />;
  }

  const isEnabled = Boolean(config.entitlements?.whitelabel_enabled);

  if (!isEnabled) {
    return (
      <div className="page-stack">
        <PageHeader
          title="Identidade & White-Label"
          subtitle={`Governança visual e domínio próprio de ${currentOrg?.name || ''}`}
        />
        <WhitelabelLockedState orgName={currentOrg?.name} entitlements={config.entitlements} />
      </div>
    );
  }

  const handleUpdateUnit = async (assetId, useNetworkBranding, brandingOverrideMode) => {
    const ok = await config.updateUnitGovernance(assetId, useNetworkBranding, brandingOverrideMode);
    if (ok) {
      await refreshAssets();
    }
    return ok;
  };

  return (
    <div className="page-stack">
      <PageHeader
        title="Identidade & White-Label"
        subtitle={`Marca, cores, domínios e governança de ${currentOrg?.name || ''}`}
        actions={
          <div className="wl-page-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => config.openCrmPreview(effectiveCrmOrigin)}
            >
              <Eye size={14} />
              <span>Preview no CRM</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={!config.isDirty || config.savingDraft}
              onClick={() => config.saveDraft()}
            >
              <Save size={14} />
              <span>{config.savingDraft ? 'Salvando...' : 'Salvar rascunho'}</span>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              disabled={config.publishing}
              onClick={config.publish}
            >
              <Send size={14} />
              <span>{config.publishing ? 'Publicando...' : 'Publicar'}</span>
            </button>
          </div>
        }
      />

      <div className="wl-status-strip">
        <SegmentedControl
          options={TABS}
          value={activeTab}
          onChange={handleTabChange}
          ariaLabel="Seções White-Label"
        />

        <div className="flex items-center gap-2 text-xs flex-wrap">
          {config.brandingRow?.is_published ? (
            <span className="badge badge-green">
              Publicado · v{config.brandingRow.version}
            </span>
          ) : (
            <span className="badge badge-orange">Não publicado</span>
          )}

          {config.hasUnpublishedChanges && (
            <span className="badge badge-blue">Alterações em rascunho</span>
          )}
        </div>
      </div>

      <div className="wl-main-grid">
        <div key={activeTab} className="card wl-editor-card page-enter">
          {activeTab === 'identity' && (
            <WhitelabelIdentitySection
              draft={config.draft}
              uploadingSlot={config.uploadingSlot}
              onFieldChange={config.updateField}
              onUploadSingle={config.uploadSingleImage}
              onUploadIconBundle={config.uploadAppIconBundle}
            />
          )}

          {activeTab === 'theme' && (
            <WhitelabelThemeSection
              draft={config.draft}
              entitlements={config.entitlements}
              uploadingSlot={config.uploadingSlot}
              onFieldChange={config.updateField}
              onUploadSingle={config.uploadSingleImage}
            />
          )}

          {activeTab === 'patient_app' && (
            <WhitelabelPatientAppSection
              draft={config.draft}
              domains={config.domains}
              onFieldChange={config.updateField}
            />
          )}

          {activeTab === 'domains' && (
            <WhitelabelDomainsSection
              domains={config.domains}
              entitlements={config.entitlements}
              verifyingDomainId={config.verifyingDomainId}
              verifyTelemetryByDomain={config.verifyTelemetryByDomain}
              onAddDomain={config.addDomain}
              onVerifyDomain={config.verifyDomain}
              onSetPrimary={config.setPrimaryDomain}
              onRemoveDomain={config.removeDomain}
            />
          )}

          {activeTab === 'units' && (
            <WhitelabelUnitsSection
              connectedClinics={connectedClinics}
              entitlements={config.entitlements}
              draft={config.draft}
              onFieldChange={config.updateField}
              onUpdateUnit={handleUpdateUnit}
            />
          )}

          {activeTab === 'widget' && (
            <WhitelabelWidgetSection
              currentOrg={currentOrg}
              connectedClinics={connectedClinics}
              draft={config.draft}
            />
          )}
        </div>

        <WhitelabelLivePreview draft={config.draft} domains={config.domains} />
      </div>
    </div>
  );
}
