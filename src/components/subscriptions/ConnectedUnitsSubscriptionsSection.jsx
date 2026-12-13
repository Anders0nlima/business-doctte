import React, { useMemo, useState } from 'react';
import { CreditCard } from 'lucide-react';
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
import DataPanel from '../common/DataPanel';
import './ConnectedUnitsSubscriptionsSection.css';

const FILTER_TABS = [
  { id: 'all', label: 'Todas' },
  { id: 'holding_consolidated', label: 'Holding paga' },
  { id: 'clinic_self', label: 'Clínica paga' },
  { id: 'alerts', label: 'Alertas' },
  { id: 'pending', label: 'Pendente PIN' },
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
    <section className="cu-section page-enter">
      {eligibleBatchClinics.length > 0 && (
        <div className="notice-strip">
          <div className="notice-strip-main">
            <div>
              <span className="cu-batch-title">
                Fatura única em lote ({batchPreview.unitsCount} selecionada{batchPreview.unitsCount === 1 ? '' : 's'})
              </span>
              <span className="cu-batch-sub">
                {batchPreview.unitsCount > 0
                  ? ` · Total: ${formatBrl(batchPreview.totalBrl)}`
                  : ' · Selecione unidades para quitar em um único Pix ou Cartão.'}
              </span>
            </div>
          </div>

          <div className="cu-batch-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleSelectAllEligible}>
              Selecionar elegíveis ({eligibleBatchClinics.length})
            </button>
            {batchPreview.unitsCount > 0 && (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedBatchMap({})}>
                  Limpar
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onStartBatchCheckout(batchPreview)}
                >
                  <CreditCard size={13} />
                  <span>Pagar lote ({formatBrl(batchPreview.totalBrl)})</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <DataPanel
        title="Assinaturas por unidade"
        count={filteredAssets.length}
        filterOptions={FILTER_TABS}
        activeFilter={filterTab}
        onFilterChange={setFilterTab}
        filterAriaLabel="Filtro de unidades"
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar clínica ou DOC-ID..."
        enableSlashShortcut
      >
        <div key={filterTab} className="cu-table-scroll tab-panel-enter">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 42 }}>Lote</th>
                <th>Unidade</th>
                <th>Plano & recorrência</th>
                <th>Status</th>
                <th>Pagador & governança</th>
                <th>Créditos / teto</th>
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
                  const needsRecurring =
                    canManage &&
                    asset.billing_payer_mode === 'holding_consolidated' &&
                    !hasActiveRecurringMethod(sub, paymentMethodsByClinic[asset.clinic_id]).hasActiveRecurring;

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
                          {(sub?.extra_doctors || 0) > 0 ? ` · +${sub.extra_doctors} prof.` : ''}
                          {(sub?.extra_staff || 0) > 0 ? ` · +${sub.extra_staff} op.` : ''}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${statusMeta.tone}`}>{statusMeta.label}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span className="font-medium text-primary text-xs">
                            {canManage
                              ? BILLING_PAYER_MODE_LABELS[asset.billing_payer_mode] || 'Clínica paga'
                              : BILLING_MANAGEMENT_LABELS[asset.billing_management_status] || 'Pendente PIN'}
                          </span>
                          {needsRecurring && (
                            <span className="text-xs text-warning">Sem Pix/Cartão recorrente</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="cu-plan-main">{formatBrl(sub?.prepaid_credit_balance_brl || 0)}</div>
                        <div className="cu-plan-sub">
                          {cap?.is_enabled ? `Teto ${formatBrl(cap.monthly_cap_brl)}` : 'Sem teto'}
                          {asset.pool_fallback_enabled ? ' · Pool ativo' : ''}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {canManage ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onManageUnit(asset)}
                          >
                            Gerenciar
                          </button>
                        ) : asset.billing_management_status === 'pending_clinic_approval' ? (
                          <span className="badge badge-neutral">Aguardando CRM</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={requestingAssetId === asset.id}
                            onClick={() => handleRequestApproval(asset.id)}
                          >
                            {requestingAssetId === asset.id ? 'Enviando...' : 'Solicitar gestão'}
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
      </DataPanel>
    </section>
  );
}
