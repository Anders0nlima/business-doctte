import React, { useMemo, useState } from 'react';
import { Search, CreditCard, Settings2, Send } from 'lucide-react';
import {
  CRM_UNIT_PLANS,
  UNIT_SUBSCRIPTION_STATUS_META,
  BILLING_MANAGEMENT_LABELS,
  BILLING_PAYER_MODE_LABELS,
} from '../../config/businessPlans';
import {
  formatBrl,
  canHoldingManageUnitBilling,
  computeUnitRecurringBrl,
  buildUnitBatchCandidate,
  computeBatchCheckoutPreview,
  hasActiveRecurringMethod,
} from '../../utils/businessSubscriptionHelpers';
import './ConnectedUnitsSubscriptionsSection.css';

const FILTER_TABS = [
  { id: 'all', label: 'Todas' },
  { id: 'holding_consolidated', label: 'Holding Centraliza' },
  { id: 'clinic_self', label: 'Clínica Paga' },
  { id: 'alerts', label: 'Alertas / Carência' },
  { id: 'pending', label: 'Pendente Aceite PIN' },
];

export default function ConnectedUnitsSubscriptionsSection({
  assets = [],
  subscriptionsByClinic = {},
  spendCapsByClinic = {},
  invoicesByClinic = {},
  paymentMethodsByClinic = {},
  onRequestBillingApproval,
  onManageUnit,
  onStartBatchCheckout,
}) {
  const [filterTab, setFilterTab] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBatchMap, setSelectedBatchMap] = useState({});
  const [requestingAssetId, setRequestingAssetId] = useState(null);

  const activeAssets = useMemo(
    () => assets.filter((a) => a.connection_status === 'active'),
    [assets]
  );

  const batchCandidatesByClinic = useMemo(() => {
    const map = {};
    for (const asset of activeAssets) {
      map[asset.clinic_id] = buildUnitBatchCandidate({
        asset,
        subscription: subscriptionsByClinic[asset.clinic_id],
        openInvoices: invoicesByClinic[asset.clinic_id] || [],
      });
    }
    return map;
  }, [activeAssets, subscriptionsByClinic, invoicesByClinic]);

  const eligibleBatchClinics = useMemo(
    () => activeAssets.filter((a) => batchCandidatesByClinic[a.clinic_id]?.selectable),
    [activeAssets, batchCandidatesByClinic]
  );

  const filteredAssets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeAssets.filter((asset) => {
      const sub = subscriptionsByClinic[asset.clinic_id];
      const name = String(asset.alias_name || asset.clinic?.name || '').toLowerCase();
      const shortCode = String(asset.clinic?.short_code || '').toLowerCase();
      if (q && !name.includes(q) && !shortCode.includes(q)) return false;

      if (filterTab === 'holding_consolidated') {
        return canHoldingManageUnitBilling(asset) && asset.billing_payer_mode === 'holding_consolidated';
      }
      if (filterTab === 'clinic_self') {
        return asset.billing_payer_mode !== 'holding_consolidated';
      }
      if (filterTab === 'alerts') {
        return sub && ['past_due_grace', 'past_due_restricted', 'past_due', 'expired', 'canceled'].includes(sub.status);
      }
      if (filterTab === 'pending') {
        return asset.billing_management_status !== 'managed_by_holding';
      }
      return true;
    });
  }, [activeAssets, subscriptionsByClinic, searchTerm, filterTab]);

  const selectedBatchItems = useMemo(() => {
    return Object.entries(selectedBatchMap)
      .filter(([, checked]) => Boolean(checked))
      .map(([cid]) => batchCandidatesByClinic[cid]?.item)
      .filter(Boolean);
  }, [selectedBatchMap, batchCandidatesByClinic]);

  const batchPreview = useMemo(
    () => computeBatchCheckoutPreview(selectedBatchItems),
    [selectedBatchItems]
  );

  const handleToggleClinicBatch = (clinicId) => {
    setSelectedBatchMap((prev) => ({ ...prev, [clinicId]: !prev[clinicId] }));
  };

  const handleSelectAllEligible = () => {
    const next = {};
    for (const unit of eligibleBatchClinics) {
      next[unit.clinic_id] = true;
    }
    setSelectedBatchMap(next);
  };

  const handleRequestApproval = async (assetId) => {
    setRequestingAssetId(assetId);
    try {
      await onRequestBillingApproval(assetId);
    } finally {
      setRequestingAssetId(null);
    }
  };

  return (
    <section className="cu-section">
      <div className="cu-controls-bar">
        <div className="cu-filter-pills" role="tablist" aria-label="Filtro de unidades">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterTab === tab.id}
              className={`cu-filter-pill ${filterTab === tab.id ? 'active' : ''}`}
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="cu-search-wrap">
          <Search size={14} strokeWidth={1.75} className="cu-search-icon" />
          <input
            type="search"
            className="input-premium cu-search-input"
            placeholder="Buscar clínica ou DOC-ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {eligibleBatchClinics.length > 0 && (
        <div className="cu-batch-bar">
          <div className="cu-batch-summary">
            <span className="cu-batch-title">
              Fatura Única em Lote ({batchPreview.unitsCount} selecionada{batchPreview.unitsCount === 1 ? '' : 's'})
            </span>
            <span className="cu-batch-sub">
              {batchPreview.unitsCount > 0
                ? `Total consolidado: ${formatBrl(batchPreview.totalBrl)} em 1 Pix ou Cartão`
                : `Selecione unidades autorizadas para quitar ou renovar em um único checkout.`}
            </span>
          </div>

          <div className="cu-batch-actions">
            <button type="button" className="btn btn-secondary" onClick={handleSelectAllEligible}>
              Selecionar elegíveis ({eligibleBatchClinics.length})
            </button>
            {batchPreview.unitsCount > 0 && (
              <>
                <button type="button" className="btn btn-ghost" onClick={() => setSelectedBatchMap({})}>
                  Limpar
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onStartBatchCheckout(batchPreview)}
                >
                  <CreditCard size={14} strokeWidth={1.75} />
                  Pagar Lote ({formatBrl(batchPreview.totalBrl)})
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="cu-table-card">
        <div className="cu-table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 42 }}>Lote</th>
                <th>Unidade</th>
                <th>Plano & Recorrência</th>
                <th>Status</th>
                <th>Governança & Pagador</th>
                <th>Créditos / Teto</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="cu-empty-cell">
                    Nenhuma clínica encontrada para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => {
                  const sub = subscriptionsByClinic[asset.clinic_id];
                  const cap = spendCapsByClinic[asset.clinic_id];
                  const canManage = canHoldingManageUnitBilling(asset);
                  const batchCand = batchCandidatesByClinic[asset.clinic_id];
                  const planCfg = CRM_UNIT_PLANS[sub?.plan] || { name: sub?.plan || 'Não definido' };
                  const statusMeta = UNIT_SUBSCRIPTION_STATUS_META[sub?.status] || {
                    label: sub?.status || 'Sem assinatura',
                    tone: 'neutral',
                  };
                  const recurring = computeUnitRecurringBrl(sub);

                  return (
                    <tr key={asset.id}>
                      <td>
                        <input
                          type="checkbox"
                          className="cu-checkbox"
                          disabled={!batchCand?.selectable}
                          checked={Boolean(selectedBatchMap[asset.clinic_id])}
                          onChange={() => handleToggleClinicBatch(asset.clinic_id)}
                          aria-label={`Selecionar ${asset.alias_name || asset.clinic?.name} para lote`}
                        />
                      </td>
                      <td>
                        <div className="cu-unit-name">{asset.alias_name || asset.clinic?.name || 'Unidade'}</div>
                        <div className="cu-unit-code">
                          {asset.clinic?.short_code || asset.clinic_id.slice(0, 8).toUpperCase()}
                        </div>
                      </td>
                      <td>
                        <div className="cu-plan-main">
                          {planCfg.name} {sub?.billing_cycle === 'annual' ? '(Anual)' : '(Mensal)'}
                        </div>
                        <div className="cu-plan-sub">
                          {recurring > 0 ? formatBrl(recurring) : '—'}
                          {(sub?.extra_doctors || 0) > 0 ? ` • +${sub.extra_doctors} prof.` : ''}
                          {(sub?.extra_staff || 0) > 0 ? ` • +${sub.extra_staff} op.` : ''}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${statusMeta.tone}`}>{statusMeta.label}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                          <span
                            className={`badge ${
                              canManage
                                ? asset.billing_payer_mode === 'holding_consolidated'
                                  ? 'badge-blue'
                                  : 'badge-neutral'
                                : 'badge-orange'
                            }`}
                          >
                            {canManage
                              ? BILLING_PAYER_MODE_LABELS[asset.billing_payer_mode] || 'Clínica paga'
                              : BILLING_MANAGEMENT_LABELS[asset.billing_management_status] || 'Pendente PIN'}
                          </span>
                          {canManage &&
                            asset.billing_payer_mode === 'holding_consolidated' &&
                            !hasActiveRecurringMethod(sub, paymentMethodsByClinic[asset.clinic_id]).hasActiveRecurring && (
                              <span className="badge badge-orange">Sem Pix/Cartão</span>
                            )}
                        </div>
                      </td>
                      <td>
                        <div className="cu-plan-main">{formatBrl(sub?.prepaid_credit_balance_brl || 0)}</div>
                        <div className="cu-plan-sub">
                          {cap?.is_enabled ? `Teto ${formatBrl(cap.monthly_cap_brl)}` : 'Sem teto'}
                          {asset.pool_fallback_enabled ? ' • Pool ativo' : ''}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {canManage ? (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => onManageUnit(asset)}
                          >
                            <Settings2 size={14} strokeWidth={1.75} />
                            Gerenciar
                          </button>
                        ) : asset.billing_management_status === 'pending_clinic_approval' ? (
                          <span className="badge badge-neutral">Aguardando CRM</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={requestingAssetId === asset.id}
                            onClick={() => handleRequestApproval(asset.id)}
                          >
                            <Send size={13} strokeWidth={1.75} />
                            {requestingAssetId === asset.id ? 'Enviando...' : 'Solicitar Gestão'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
