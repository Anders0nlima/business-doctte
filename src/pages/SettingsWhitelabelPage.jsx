import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Palette, Globe, Layers, Code2, Smartphone, CheckCircle2, Save, Send } from 'lucide-react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { useWhitelabelConfig } from '../hooks/useWhitelabelConfig';
import { resolveWhitelabelTabKey } from '../utils/authSessionHelpers';
import LoadingSpinner from '../components/common/LoadingSpinner';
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
  { id: 'identity', label: 'Identidade & Logos', icon: Palette },
  { id: 'theme', label: 'Cores & Login', icon: Eye },
  { id: 'patient_app', label: 'App do Paciente', icon: Smartphone },
  { id: 'domains', label: 'Domínios & DNS', icon: Globe },
  { id: 'units', label: 'Unidades & Suporte', icon: Layers },
  { id: 'widget', label: 'Widget no Site', icon: Code2 },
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
    return <LoadingSpinner message="Carregando configurações de marca e domínios..." />;
  }

  const isEnabled = Boolean(config.entitlements?.whitelabel_enabled);

  if (!isEnabled) {
    return (
      <div className="wl-page">
        <div>
          <h1 className="text-xl font-bold text-primary">Identidade & White-Label</h1>
          <p className="text-xs text-muted">
            Governança visual e domínio próprio do portfólio {currentOrg?.name}
          </p>
        </div>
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
    <div className="wl-page">
      {/* Header + Publish Controls */}
      <div className="wl-page-header">
        <div>
          <h1 className="text-xl font-bold text-primary">Identidade & White-Label</h1>
          <p className="text-xs text-muted">
            Personalize marca, cores, domínios e governança por unidade para {currentOrg?.name}
          </p>
        </div>

        <div className="wl-page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => config.openCrmPreview(effectiveCrmOrigin)}
          >
            <Eye style={{ width: 14, height: 14 }} />
            <span>Preview no CRM</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={!config.isDirty || config.savingDraft}
            onClick={() => config.saveDraft()}
          >
            <Save style={{ width: 14, height: 14 }} />
            <span>{config.savingDraft ? 'Salvando...' : 'Salvar Rascunho'}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            disabled={config.publishing}
            onClick={config.publish}
          >
            <Send style={{ width: 14, height: 14 }} />
            <span>{config.publishing ? 'Publicando...' : 'Publicar Alterações'}</span>
          </button>
        </div>
      </div>

      {/* Publication Status Strip */}
      <div className="wl-status-strip">
        <div className="flex items-center gap-2 text-xs">
          {config.brandingRow?.is_published ? (
            <>
              <CheckCircle2 style={{ width: 14, height: 14, color: 'var(--success)' }} />
              <span className="text-secondary">
                Versão publicada em produção: <strong>v{config.brandingRow.version}</strong>
              </span>
            </>
          ) : (
            <span className="badge badge-orange">Ainda não publicado</span>
          )}

          {config.hasUnpublishedChanges && (
            <span className="badge badge-blue">Existem alterações em rascunho não publicadas</span>
          )}
        </div>

        <div className="nav-pills">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`nav-pill-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => handleTabChange(tab.id)}
              >
                <Icon style={{ width: 14, height: 14 }} strokeWidth={1.75} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2-Column Workspace: Editor + Live Preview */}
      <div className="wl-main-grid">
        <div className="card wl-editor-card">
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
