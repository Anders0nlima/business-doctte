import React, { useState } from 'react';
import SelectDropdown from '../common/SelectDropdown';
import './WhitelabelUnitsSection.css';

const OVERRIDE_MODES = [
  { value: 'inherit_with_unit_logo', label: 'Tema da Rede + Logo da Unidade' },
  { value: 'force_network_logo', label: 'Forçar Logo Central da Rede' },
  { value: 'independent', label: 'Sem White-Label (Padrão Doctte)' },
];

export default function WhitelabelUnitsSection({
  connectedClinics = [],
  entitlements,
  draft,
  onFieldChange,
  onUpdateUnit,
}) {
  const [savingAssetId, setSavingAssetId] = useState(null);

  const activeClinics = connectedClinics.filter((c) => c.connection_status === 'active');
  const maxClinics = entitlements?.max_active_clinics ?? 3;
  const quotaPct = Math.min(100, Math.round((activeClinics.length / Math.max(1, maxClinics)) * 100));
  const canCustomEmail = Boolean(entitlements?.custom_email_sender_allowed);

  const handleModeChange = async (asset, nextMode) => {
    setSavingAssetId(asset.id);
    const useNetwork = nextMode !== 'independent';
    await onUpdateUnit(asset.id, useNetwork, nextMode);
    setSavingAssetId(null);
  };

  return (
    <div className="wl-units-section">
      <div>
        <h3 className="text-md font-semibold text-primary">Unidades, suporte e documentos</h3>
        <p className="text-xs text-muted">
          Herança visual por unidade conectada, canais de suporte e rodapé de PDFs.
        </p>
      </div>

      <div className="wl-quota-strip">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-secondary">Unidades ativas no plano</span>
          <span className="text-primary tabular-nums">
            <strong>{activeClinics.length}</strong> de <strong>{maxClinics}</strong>
          </span>
        </div>
        <div className="wl-quota-track">
          <div className="wl-quota-fill" style={{ width: `${quotaPct}%` }} />
        </div>
      </div>

      <div>
        <div className="wl-section-label">Herança de marca por unidade</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Unidade</th>
                <th>Região</th>
                <th>Política de marca</th>
              </tr>
            </thead>
            <tbody>
              {activeClinics.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-muted" style={{ textAlign: 'center', padding: 20 }}>
                    Nenhuma clínica ativa conectada.
                  </td>
                </tr>
              ) : (
                activeClinics.map((asset) => {
                  const currentMode = asset.use_network_branding === false
                    ? 'independent'
                    : (asset.branding_override_mode || 'inherit_with_unit_logo');
                  return (
                    <tr key={asset.id}>
                      <td>
                        <div className="font-semibold text-primary">
                          {asset.alias_name || asset.clinic?.name || 'Unidade'}
                        </div>
                        <div className="text-xs text-muted">
                          {asset.clinic?.short_code || asset.clinic_id.slice(0, 8)}
                        </div>
                      </td>
                      <td className="text-secondary">{asset.region_group || '—'}</td>
                      <td>
                        <SelectDropdown
                          size="sm"
                          disabled={savingAssetId === asset.id}
                          value={currentMode}
                          onChange={(nextVal) => handleModeChange(asset, nextVal)}
                          ariaLabel="Modo White-Label da unidade"
                          options={OVERRIDE_MODES}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="wl-units-divider" />

      <div>
        <div className="wl-section-label">Suporte e links jurídicos</div>
        <div className="wl-form-grid">
          <div className="form-group" style={{ margin: 0 }}>
            <label>Canal de suporte no CRM</label>
            <SelectDropdown
              value={draft.support_mode || 'doctte'}
              onChange={(nextVal) => onFieldChange('support_mode', nextVal)}
              ariaLabel="Canal de suporte no CRM"
              options={[
                { value: 'doctte', label: 'Suporte padrão Doctte' },
                { value: 'custom', label: 'Suporte próprio da rede' },
                { value: 'hidden', label: 'Ocultar botão de suporte' },
              ]}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label>E-mail de resposta (Reply-To)</label>
            <input
              type="email"
              placeholder="atendimento@suamarca.com.br"
              value={draft.email_reply_to || ''}
              onChange={(e) => onFieldChange('email_reply_to', e.target.value)}
            />
          </div>
        </div>

        {draft.support_mode === 'custom' && (
          <div className="wl-form-grid" style={{ marginTop: 12 }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label>WhatsApp de suporte</label>
              <input
                type="text"
                placeholder="5511999999999"
                value={draft.support_whatsapp || ''}
                onChange={(e) => onFieldChange('support_whatsapp', e.target.value)}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label>E-mail de suporte</label>
              <input
                type="email"
                placeholder="suporte@suamarca.com.br"
                value={draft.support_email || ''}
                onChange={(e) => onFieldChange('support_email', e.target.value)}
              />
            </div>
            <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
              <label>URL da central de ajuda</label>
              <input
                type="url"
                placeholder="https://suporte.suamarca.com.br"
                value={draft.support_url || ''}
                onChange={(e) => onFieldChange('support_url', e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="wl-form-grid" style={{ marginTop: 12 }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label>URL de Termos de Uso</label>
            <input
              type="url"
              placeholder="https://suamarca.com.br/termos"
              value={draft.terms_url || ''}
              onChange={(e) => onFieldChange('terms_url', e.target.value)}
            />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>URL de Privacidade LGPD</label>
            <input
              type="url"
              placeholder="https://suamarca.com.br/privacidade"
              value={draft.privacy_url || ''}
              onChange={(e) => onFieldChange('privacy_url', e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="wl-form-grid">
        <div className="form-group" style={{ margin: 0 }}>
          <label>Nome do remetente nos e-mails</label>
          <input
            type="text"
            disabled={!canCustomEmail}
            placeholder={canCustomEmail ? 'Ex: Rede Vida Saúde' : 'Sob configuração SPF/DKIM'}
            value={draft.email_sender_name || ''}
            onChange={(e) => onFieldChange('email_sender_name', e.target.value)}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label>Rodapé de receitas e PDFs</label>
          <input
            type="text"
            maxLength={140}
            placeholder="Ex: Documento emitido pela Rede Vida"
            value={draft.pdf_footer_text || ''}
            onChange={(e) => onFieldChange('pdf_footer_text', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
