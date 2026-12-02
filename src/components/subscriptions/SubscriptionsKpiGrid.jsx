import React from 'react';
import { Layers, Building2, Receipt, Wallet } from 'lucide-react';
import { formatBrl } from '../../utils/businessSubscriptionHelpers';
import MetricCard from '../common/MetricCard';

export default function SubscriptionsKpiGrid({ limits, unitSummary, poolBalance }) {
  return (
    <div className="subhub-kpi-grid">
      <MetricCard
        title="Plano da Holding"
        value={limits.planConfig.name}
        helperText={`${unitSummary.activeCount} / ${limits.maxClinics} unidades ativas`}
        badgeType={limits.whitelabelEnabled ? 'brand' : 'neutral'}
        icon={Layers}
      />
      <MetricCard
        title="Unidades Sob Gestão"
        value={`${unitSummary.managedCount} / ${unitSummary.activeCount}`}
        helperText={
          unitSummary.pendingPinApprovalCount > 0
            ? `${unitSummary.pendingPinApprovalCount} aguardando aceite no CRM`
            : `${unitSummary.alertUnitsCount} unidades com alerta de faturamento`
        }
        badgeType={unitSummary.alertUnitsCount > 0 ? 'warning' : 'positive'}
        icon={Building2}
      />
      <MetricCard
        title="Compromisso Consolidado"
        value={formatBrl(unitSummary.holdingPaidMonthlyBrl)}
        helperText={`Faturas abertas: ${formatBrl(unitSummary.totalOpenInvoicesBrl)}`}
        badgeType={unitSummary.totalOpenInvoicesBrl > 0 ? 'warning' : 'neutral'}
        icon={Receipt}
      />
      <MetricCard
        title="Saldo Pool Corporativo"
        value={formatBrl(poolBalance)}
        helperText="Crédito compartilhado para unidades"
        badgeType={poolBalance > 0 ? 'positive' : 'neutral'}
        icon={Wallet}
      />
    </div>
  );
}
