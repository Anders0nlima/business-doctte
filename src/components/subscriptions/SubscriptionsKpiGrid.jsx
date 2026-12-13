import React from 'react';
import { formatBrl } from '../../utils/businessSubscriptionHelpers';
import MetricCard from '../common/MetricCard';

export default function SubscriptionsKpiGrid({ limits, unitSummary, poolBalance }) {
  return (
    <div className="subhub-kpi-grid">
      <MetricCard
        title="Plano da Holding"
        value={limits.planConfig.name}
        badgeText={`${unitSummary.activeCount}/${limits.maxClinics} unidades`}
        badgeType={limits.whitelabelEnabled ? 'brand' : 'neutral'}
      />
      <MetricCard
        title="Unidades sob gestão"
        value={`${unitSummary.managedCount} de ${unitSummary.activeCount}`}
        badgeText={
          unitSummary.pendingPinApprovalCount > 0
            ? `${unitSummary.pendingPinApprovalCount} pendente PIN`
            : `${unitSummary.alertUnitsCount} alerta(s)`
        }
        badgeType={unitSummary.alertUnitsCount > 0 ? 'warning' : 'positive'}
      />
      <MetricCard
        title="Compromisso mensal"
        value={formatBrl(unitSummary.holdingPaidMonthlyBrl)}
        badgeText={`Faturas abertas: ${formatBrl(unitSummary.totalOpenInvoicesBrl)}`}
        badgeType={unitSummary.totalOpenInvoicesBrl > 0 ? 'warning' : 'neutral'}
      />
      <MetricCard
        title="Saldo Pool corporativo"
        value={formatBrl(poolBalance)}
        badgeText={poolBalance > 0 ? 'Crédito disponível' : 'Sem saldo'}
        badgeType={poolBalance > 0 ? 'positive' : 'neutral'}
      />
    </div>
  );
}
