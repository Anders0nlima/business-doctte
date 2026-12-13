import React, { useState } from 'react';
import { Save, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { MEDIA_BLOCKABLE_CATEGORIES } from '../../utils/mediaHubHelpers';
import DataPanel from '../common/DataPanel';
import ToggleSwitch from '../common/ToggleSwitch';
import './MediaInventoryTab.css';

export default function MediaInventoryTab({
  adConfig,
  clinics = [],
  onSaveConfig,
  onSyncInventory,
  saving = false,
  syncing = false,
}) {
  const [tvEnabled, setTvEnabled] = useState(Boolean(adConfig?.tv_monetization_enabled));
  const [payoutMode, setPayoutMode] = useState(adConfig?.tv_payout_mode || 'pool_credit');
  const [blockedCategories, setBlockedCategories] = useState(
    Array.isArray(adConfig?.blocked_categories) ? adConfig.blocked_categories : []
  );
  const [termsChecked, setTermsChecked] = useState(Boolean(adConfig?.terms_accepted_at));

  const toggleCategory = (catId) => {
    setBlockedCategories((prev) =>
      prev.includes(catId) ? prev.filter((item) => item !== catId) : [...prev, catId]
    );
  };

  const handleSave = async () => {
    if (tvEnabled && !termsChecked) {
      toast.error('Aceite os termos de autorização de exibição antes de ativar as TVs.');
      return;
    }

    await onSaveConfig({
      tv_monetization_enabled: tvEnabled,
      tv_payout_mode: payoutMode,
      blocked_categories: blockedCategories,
      terms_accepted_at: adConfig?.terms_accepted_at || (termsChecked ? new Date().toISOString() : null),
      terms_accepted_by: adConfig?.terms_accepted_by || null,
    });
  };

  return (
    <div className="mi-stack page-enter">
      {/* Painel Único de Regras da Holding (Zero Cards-em-Cards) */}
      <div className="card mi-rules-card">
        <div className="mi-grid-2">
          <div className="mi-subblock">
            <div>
              <h3 className="mi-section-title">Monetização das TVs</h3>
              <p className="mi-section-sub">
                Exibição de ofertas aprovadas entre chamadas de pacientes (80% clínica / 20% plataforma).
              </p>
            </div>

            <div className="mi-flat-list">
              <label className="mi-flat-row">
                <span className="mi-flat-label">Ativar inventário de TVs na Cotapubli</span>
                <ToggleSwitch
                  checked={tvEnabled}
                  onChange={(e) => setTvEnabled(e.target.checked)}
                  ariaLabel="Ativar inventário de TVs na Cotapubli"
                />
              </label>

              <label className="mi-flat-row mi-flat-row-top">
                <input
                  type="checkbox"
                  className="ui-checkbox"
                  checked={termsChecked}
                  onChange={(e) => setTermsChecked(e.target.checked)}
                />
                <span className="mi-terms-text">
                  Confirmo autorização das unidades para veiculação de mídia parceira nas recepções, sujeita à moderação prévia neste painel.
                </span>
              </label>
            </div>
          </div>

          <div className="mi-subblock">
            <div>
              <h3 className="mi-section-title">Destino dos ganhos de TV</h3>
              <p className="mi-section-sub">
                Forma de recebimento da participação pelas cotas vendidas.
              </p>
            </div>

            <div className="mi-payout-options">
              <label className={`mi-payout-option ${payoutMode === 'pool_credit' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="tv-payout-mode"
                  checked={payoutMode === 'pool_credit'}
                  onChange={() => setPayoutMode('pool_credit')}
                />
                <div>
                  <div className="mi-payout-name">Crédito no Pool Doctte (+5% bônus)</div>
                  <div className="mi-payout-desc">
                    Abate mensalidades SaaS, excedentes de IA e Telemedicina.
                  </div>
                </div>
              </label>

              <label className={`mi-payout-option ${payoutMode === 'bank_payout' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="tv-payout-mode"
                  checked={payoutMode === 'bank_payout'}
                  onChange={() => setPayoutMode('bank_payout')}
                />
                <div>
                  <div className="mi-payout-name">Repasse financeiro mensal (80% líquidos)</div>
                  <div className="mi-payout-desc">
                    Acumula ganhos aprovados para repasse consolidado à holding.
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="mi-divider" />

        <div className="mi-subblock">
          <div>
            <h3 className="mi-section-title">Bloqueio de categorias concorrentes</h3>
            <p className="mi-section-sub">
              Categorias marcadas são bloqueadas automaticamente nos painéis de chamada.
            </p>
          </div>

          <div className="mi-categories-grid">
            {MEDIA_BLOCKABLE_CATEGORIES.map((cat) => {
              const blocked = blockedCategories.includes(cat.id);
              return (
                <label key={cat.id} className={`mi-cat-chip ${blocked ? 'blocked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={blocked}
                    onChange={() => toggleCategory(cat.id)}
                  />
                  <span>{cat.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="mi-actions-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={syncing}
            onClick={onSyncInventory}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            <span>{syncing ? 'Sincronizando...' : 'Sincronizar inventário'}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={handleSave}
          >
            <Save size={14} />
            <span>{saving ? 'Salvando...' : 'Salvar regras'}</span>
          </button>
        </div>
      </div>

      <DataPanel
        title="Unidades e telas pareadas"
        count={clinics.length}
        subtitle="Autonomia local configurada no CRM de cada unidade"
      >
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Unidade conectada</th>
                <th>TVs pareadas</th>
                <th>Status local</th>
                <th>Proporção local</th>
              </tr>
            </thead>
            <tbody>
              {clinics.map((unit) => (
                <tr key={unit.clinicId}>
                  <td className="font-semibold text-primary">{unit.displayName}</td>
                  <td className="text-secondary">{unit.pairedTvCount} tela(s)</td>
                  <td>
                    <span className={`badge ${unit.localSettings?.tv_ads_enabled !== false ? 'badge-green' : 'badge-neutral'}`}>
                      {unit.localSettings?.tv_ads_enabled !== false ? 'Ativo na clínica' : 'Pausado'}
                    </span>
                  </td>
                  <td className="text-secondary">
                    {unit.localSettings?.mix_ratio_own_to_ad || 1}:1 (própria : patrocinada)
                  </td>
                </tr>
              ))}
              {clinics.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 24 }}>
                    Nenhuma clínica ativa vinculada a esta organização.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </DataPanel>
    </div>
  );
}
