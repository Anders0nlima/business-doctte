import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Building2, Wallet, Receipt, Layers, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBusinessSubscriptions } from '../hooks/useBusinessSubscriptions';
import { businessSubscriptionService } from '../services/businessSubscriptionService';
import { supabase } from '../lib/supabase';
import { buildHoldingBindConfig } from '../utils/businessSubscriptionHelpers';
import LoadingSpinner from '../components/common/LoadingSpinner';
import SubscriptionsKpiGrid from '../components/subscriptions/SubscriptionsKpiGrid';
import HoldingPlansSection from '../components/subscriptions/HoldingPlansSection';
import ConnectedUnitsSubscriptionsSection from '../components/subscriptions/ConnectedUnitsSubscriptionsSection';
import HoldingPoolWalletSection from '../components/subscriptions/HoldingPoolWalletSection';
import BusinessInvoicesSection from '../components/subscriptions/BusinessInvoicesSection';
import UnitSubscriptionManageModal from '../components/subscriptions/UnitSubscriptionManageModal';
import BusinessCheckoutModal from '../components/subscriptions/BusinessCheckoutModal';
import RecurringPaymentBanner from '../components/subscriptions/RecurringPaymentBanner';
import './SubscriptionsPage.css';

const SUB_TABS = [
  { id: 'units', label: 'Unidades da Rede', icon: Building2 },
  { id: 'holding', label: 'Plano Holding & White-Label', icon: Layers },
  { id: 'pool', label: 'Pool de Créditos Pix', icon: Wallet },
  { id: 'invoices', label: 'Faturas & Pagamentos', icon: Receipt },
];

export default function SubscriptionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentOrg, user } = useBusinessAuth();
  const businessId = currentOrg?.id;
  const { bundle, limits, unitSummary, recurringAlert, loading, fetching, refresh } = useBusinessSubscriptions(businessId);

  const [activeTab, setActiveTab] = useState(() => {
    const paramTab = searchParams.get('tab');
    return SUB_TABS.some((t) => t.id === paramTab) ? paramTab : 'units';
  });
  const [holdingBillingCycle, setHoldingBillingCycle] = useState('monthly');
  const [managingAssetId, setManagingAssetId] = useState(null);
  const [checkoutConfig, setCheckoutConfig] = useState(null);
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const { data: customDomainsCount = 0 } = useQuery({
    queryKey: ['business-domains-count', businessId],
    queryFn: async () => {
      const { count } = await supabase
        .from('business_domains')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId);
      return count || 0;
    },
    enabled: Boolean(businessId),
    staleTime: 1000 * 60 * 3,
  });

  const openBindHoldingModal = useCallback((method = 'credit_card') => {
    setCheckoutConfig(buildHoldingBindConfig({
      subscription: bundle?.subscription,
      billingCycle: holdingBillingCycle,
      defaultPaymentMethod: method,
    }));
  }, [bundle?.subscription, holdingBillingCycle]);

  useEffect(() => {
    const requestedPlan = searchParams.get('checkout');
    const planParam = searchParams.get('plan');
    if (requestedPlan === 'bind_holding') {
      const methodParam = searchParams.get('method') === 'pix_recurring_mp' ? 'pix_recurring_mp' : 'credit_card';
      setActiveTab('holding');
      openBindHoldingModal(methodParam);
      setSearchParams({ tab: 'holding' }, { replace: true });
    } else if (requestedPlan === 'holding' && (planParam === 'whitelabel' || planParam === 'enterprise')) {
      setActiveTab('holding');
      setCheckoutConfig({ kind: 'holding_plan', planId: planParam, billingCycle: holdingBillingCycle });
      setSearchParams({ tab: 'holding' }, { replace: true });
    } else if (searchParams.get('checkout') === 'success') {
      toast.success('Retorno do Mercado Pago recebido. Sincronizando assinatura...');
      refresh();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, holdingBillingCycle, refresh, openBindHoldingModal]);

  if (loading && !bundle) {
    return <LoadingSpinner message="Carregando Central de Assinaturas e Faturamento..." />;
  }

  const assets = bundle?.assets || [];
  const managingAsset = assets.find((a) => a.id === managingAssetId) || null;
  const poolBalance = Number(bundle?.poolWallet?.prepaid_balance_brl || 0);

  const handleSelectHoldingPlan = async (tierId, prorata) => {
    if (prorata?.kind === 'scheduled_downgrade') {
      try {
        const res = await businessSubscriptionService.changeHoldingPlanProrata({
          businessId,
          targetPlan: tierId,
          billingCycle: holdingBillingCycle,
        });
        toast.success(res?.message || 'Downgrade agendado para o fim do ciclo.');
        await refresh();
      } catch (err) {
        toast.error(err?.message || 'Falha ao agendar downgrade.');
      }
      return;
    }

    setCheckoutConfig({
      kind: 'holding_plan',
      planId: tierId,
      billingCycle: holdingBillingCycle,
      isProrataUpgrade: prorata?.kind === 'immediate_prorata',
      prorataAmount: prorata?.amountDueNow,
      holdingSubscription: bundle?.subscription,
    });
  };

  const handleCancelHolding = async () => {
    setSubmittingCancel(true);
    try {
      const res = await businessSubscriptionService.cancelHoldingSubscription({ businessId });
      toast.success(
        res?.cancelAtPeriodEnd
          ? 'Cancelamento agendado para o fim do período vigente.'
          : 'Plano retornado para Business Standard gratuito.'
      );
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Falha ao cancelar plano da Holding.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleDowngradeOrCancelUnit = async ({ type, clinicId, targetPlan, billingCycle }) => {
    try {
      if (type === 'downgrade') {
        const res = await businessSubscriptionService.changeUnitPlanProrata({
          clinicId,
          businessId,
          targetPlan,
          billingCycle,
        });
        toast.success(res?.message || 'Downgrade da unidade agendado.');
      } else {
        await businessSubscriptionService.cancelUnitSubscription({ clinicId, businessId });
        toast.success('Cancelamento da assinatura da unidade processado.');
      }
      setManagingAssetId(null);
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Falha ao atualizar assinatura da unidade.');
    }
  };

  return (
    <div className="subhub-page">
      <div className="subhub-header">
        <div>
          <h1 className="subhub-title">Central de Assinaturas & Faturamento</h1>
          <p className="subhub-subtitle">
            Gestão financeira unificada de {currentOrg?.name || 'sua Holding'}, planos White-Label e unidades conectadas.
          </p>
        </div>

        <div className="subhub-header-actions">
          <button type="button" className="btn btn-secondary" onClick={refresh} disabled={fetching}>
            <RefreshCw size={14} strokeWidth={1.75} />
            {fetching ? 'Sincronizando...' : 'Atualizar'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCheckoutConfig({ kind: 'holding_pool' })}
          >
            <CreditCard size={14} strokeWidth={1.75} />
            Recarregar Pool
          </button>
        </div>
      </div>

      {bundle?.schemaPendingMigration && (
        <div className="subhub-migration-alert" role="alert">
          <AlertTriangle size={16} strokeWidth={1.75} />
          <span>
            Estrutura SQL da Central de Assinaturas ainda não aplicada neste banco. Execute a migration pendente no Supabase para habilitar cobranças em lote e Pool Pix.
          </span>
        </div>
      )}

      <SubscriptionsKpiGrid
        limits={limits}
        unitSummary={unitSummary}
        poolBalance={poolBalance}
      />

      <RecurringPaymentBanner
        variant="notice"
        recurringAlert={recurringAlert}
        onConnectMethod={openBindHoldingModal}
        onViewUnits={() => setActiveTab('units')}
      />

      <div className="subhub-tabs" role="tablist" aria-label="Seções de assinaturas">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`subhub-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} strokeWidth={1.75} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'units' && (
        <ConnectedUnitsSubscriptionsSection
          assets={assets}
          subscriptionsByClinic={bundle?.subscriptionsByClinic}
          spendCapsByClinic={bundle?.spendCapsByClinic}
          invoicesByClinic={bundle?.invoicesByClinic}
          paymentMethodsByClinic={bundle?.paymentMethodsByClinic}
          onRequestBillingApproval={async (assetId) => {
            try {
              const res = await businessSubscriptionService.requestClinicBillingManagement(assetId);
              toast.success(res?.message || 'Solicitação enviada.');
              await refresh();
            } catch (err) {
              toast.error(err?.message || 'Falha na solicitação.');
            }
          }}
          onManageUnit={(asset) => setManagingAssetId(asset.id)}
          onStartBatchCheckout={(batchPreview) =>
            setCheckoutConfig({
              kind: 'holding_batch',
              items: batchPreview.items,
              unitsCount: batchPreview.unitsCount,
              totalBrl: batchPreview.totalBrl,
            })
          }
        />
      )}

      {activeTab === 'holding' && (
        <HoldingPlansSection
          subscription={bundle?.subscription}
          limits={limits}
          paymentMethods={bundle?.paymentMethods}
          activeUnitsCount={unitSummary.activeCount}
          customDomainsCount={customDomainsCount}
          billingCycle={holdingBillingCycle}
          onBillingCycleChange={setHoldingBillingCycle}
          onSelectPlan={handleSelectHoldingPlan}
          onSelectAddon={(addonType) =>
            setCheckoutConfig({
              kind: 'holding_addon',
              addonType,
              billingCycle: holdingBillingCycle,
              holdingSubscription: bundle?.subscription,
            })
          }
          onBindMethod={openBindHoldingModal}
          onCancelPlan={handleCancelHolding}
          submittingCancel={submittingCancel}
        />
      )}

      {activeTab === 'pool' && (
        <HoldingPoolWalletSection
          poolWallet={bundle?.poolWallet}
          poolLedger={bundle?.poolLedger}
          assets={assets}
          onOpenPoolTopup={() => setCheckoutConfig({ kind: 'holding_pool' })}
          onAllocateToClinic={async ({ clinicId, amountBrl }) => {
            await businessSubscriptionService.allocatePoolToClinic({ businessId, clinicId, amountBrl });
            await refresh();
          }}
        />
      )}

      {activeTab === 'invoices' && (
        <BusinessInvoicesSection
          invoices={bundle?.allInvoices}
          paymentMethods={bundle?.paymentMethods}
          onPayInvoice={(invoice) => setCheckoutConfig({ kind: 'pay_invoice', invoice })}
          onBindHoldingMethod={openBindHoldingModal}
        />
      )}

      {managingAsset && (
        <UnitSubscriptionManageModal
          key={managingAsset.id}
          isOpen
          asset={managingAsset}
          subscription={bundle?.subscriptionsByClinic?.[managingAsset.clinic_id]}
          spendCap={bundle?.spendCapsByClinic?.[managingAsset.clinic_id]}
          paymentMethods={bundle?.paymentMethodsByClinic?.[managingAsset.clinic_id] || []}
          onClose={() => setManagingAssetId(null)}
          onSaveGovernance={async (payload) => {
            await businessSubscriptionService.updateHoldingUnitBillingSettings(payload);
            await refresh();
          }}
          onSaveSpendCap={async (payload) => {
            await businessSubscriptionService.updateClinicSpendCap(payload);
            await refresh();
          }}
          onOpenUnitCheckout={(nextCfg) => {
            setManagingAssetId(null);
            setCheckoutConfig(nextCfg);
          }}
          onDowngradeOrCancelUnit={handleDowngradeOrCancelUnit}
          onAdjustUnitSeats={async ({ clinicId, targetExtraDoctors, targetExtraStaff }) => {
            await businessSubscriptionService.adjustUnitSeatAddons({
              businessId,
              clinicId,
              targetExtraDoctors,
              targetExtraStaff,
            });
            await refresh();
          }}
        />
      )}

      {checkoutConfig && (
        <BusinessCheckoutModal
          key={`${checkoutConfig.kind}-${checkoutConfig.clinicId || checkoutConfig.planId || checkoutConfig.invoice?.id || 'chk'}`}
          config={checkoutConfig}
          businessId={businessId}
          currentOrg={currentOrg}
          userEmail={user?.email || ''}
          onClose={() => setCheckoutConfig(null)}
          onCompleted={async () => {
            setCheckoutConfig(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
