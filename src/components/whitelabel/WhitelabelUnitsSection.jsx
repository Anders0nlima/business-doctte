import React, { useState } from 'react';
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
        <h3 className="text-lg font-semibold text-primary">Unidades, Suporte & Documentos</h3>
        <p className="text-xs text-muted">
          Defina como cada clínica conectada herda a marca da rede e configure canais próprios de atendimento e PDFs.
        </p>
      </div>

      {/* Cota de Unidades */}
      <div className="wl-quota-bar-card">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-primary">Unidades Ativas no Plano</span>
          <span className="text-secondary">
            <strong>{activeClinics.length}</strong> de <strong>{maxClinics}</strong> clínicas conectadas
          </span>
        </div>
        <div className="wl-quota-track">
          <div className="wl-quota-fill" style={{ width: `${quotaPct}%` }} />
        </div>
      </div>

      {/* Tabela de Governança por Unidade */}
      <div>
        <div className="wl-divider-title">Herança de Marca por Unidade</div>
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-sm)' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Unidade</th>
                <th>Região</th>
                <th>Política de Marca no CRM & PDFs</th>
              </tr>
            </thead>
            <tbody>
              {activeClinics.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-muted" style={{ textAlign: 'center', padding: 20 }}>
                    Nenhuma clínica ativa conectada ao portfólio ainda.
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
                        <select
                          className="input-premium"
                          style={{ height: 32, padding: '4px 8px', fontSize: '0.75rem' }}
                          disabled={savingAssetId === asset.id}
                          value={currentMode}
                          onChange={(e) => handleModeChange(asset, e.target.value)}
                        >
                          {OVERRIDE_MODES.map((m) => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suporte Próprio & Jurídico */}
      <div>
        <div className="wl-divider-title">Suporte & Links Jurídicos</div>
        <div className="wl-form-grid">
          <div className="form-group" style={{ margin: 0 }}>
            <label>Canal de Suporte exibido no CRM</label>
            <select
              value={draft.support_mode || 'doctte'}
              onChange={(e) => onFieldChange('support_mode', e.target.value)}
            >
              <option value="doctte">Suporte Padrão Doctte</option>
              <option value="custom">Suporte Próprio da Rede</option>
              <option value="hidden">Ocultar Botão de Suporte</option>
            </select>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label>E-mail de Resposta (Reply-To)</label>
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
              <label>WhatsApp de Suporte da Rede</label>
              <input
                type="text"
                placeholder="5511999999999"
                value={draft.support_whatsapp || ''}
                onChange={(e) => onFieldChange('support_whatsapp', e.target.value)}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label>E-mail de Suporte da Rede (Opcional)</label>
              <input
                type="email"
                placeholder="suporte@suamarca.com.br"
                value={draft.support_email || ''}
                onChange={(e) => onFieldChange('support_email', e.target.value)}
              />
            </div>
            <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
              <label>URL ou Central de Ajuda (Opcional)</label>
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
            <label>URL de Termos de Uso Próprios (Opcional)</label>
            <input
              type="url"
              placeholder="https://suamarca.com.br/termos"
              value={draft.terms_url || ''}
              onChange={(e) => onFieldChange('terms_url', e.target.value)}
            />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>URL de Privacidade LGPD (Opcional)</label>
            <input
              type="url"
              placeholder="https://suamarca.com.br/privacidade"
              value={draft.privacy_url || ''}
              onChange={(e) => onFieldChange('privacy_url', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* E-mail & Rodapé de PDF */}
      <div className="wl-form-grid">
        <div className="form-group" style={{ margin: 0 }}>
          <label>Nome do Remetente nos E-mails</label>
          <input
            type="text"
            disabled={!canCustomEmail}
            placeholder={canCustomEmail ? 'Ex: Rede Vida Saúde' : 'Habilitado sob configuração SPF/DKIM'}
            value={draft.email_sender_name || ''}
            onChange={(e) => onFieldChange('email_sender_name', e.target.value)}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label>Texto Institucional no Rodapé de Receitas/PDF</label>
          <input
            type="text"
            maxLength={140}
            placeholder="Ex: Documento emitido pela Rede Vida — Validação digital"
            value={draft.pdf_footer_text || ''}
            onChange={(e) => onFieldChange('pdf_footer_text', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
