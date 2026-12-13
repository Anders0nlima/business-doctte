import React from 'react';
import { Link } from 'react-router-dom';
import { formatBrl } from '../../utils/businessSubscriptionHelpers';
import { calculateTvRevenueBreakdown, computeCampaignCtr } from '../../utils/mediaHubHelpers';
import MetricCard from '../common/MetricCard';
import DataPanel from '../common/DataPanel';
import './MediaBenefitsLedgerTab.css';

export default function MediaBenefitsLedgerTab({
  adConfig,
  campaigns = [],
  metricsByCampaign = {},
  poolWallet,
  tvLedger = [],
}) {
  const totalImpressions = campaigns.reduce(
    (sum, c) => sum + Number(metricsByCampaign[c.id]?.impressions || 0),
    0
  );
  const totalQrScans = campaigns.reduce(
    (sum, c) => sum + Number(metricsByCampaign[c.id]?.qr_scans || 0),
    0
  );
  const totalEarnedBrl = tvLedger.reduce(
    (sum, row) => sum + Number(row.amount_brl || 0),
    0
  );
  const poolBalance = Number(poolWallet?.prepaid_balance_brl || 0);
  const exampleBreakdown = calculateTvRevenueBreakdown({
    grossAmountBrl: 199,
    clinicSharePct: adConfig?.revenue_share_clinic_pct ?? 80,
    bonusPct: adConfig?.tv_credit_bonus_pct ?? 5,
    payoutMode: adConfig?.tv_payout_mode || 'pool_credit',
  });

  return (
    <div className="ml-stack page-enter">
      <div className="ml-kpi-grid">
        <MetricCard
          title="Impressões na TV"
          value={totalImpressions}
          badgeType="neutral"
        />
        <MetricCard
          title="Leituras QR Code"
          value={totalQrScans}
          badgeText={`CTR ${computeCampaignCtr(totalImpressions, totalQrScans)}`}
          badgeType="brand"
        />
        <MetricCard
          title="Créditos gerados"
          value={formatBrl(totalEarnedBrl)}
          badgeType="positive"
        />
        <MetricCard
          title="Saldo Pool corporativo"
          value={formatBrl(poolBalance)}
          badgeType={poolBalance > 0 ? 'positive' : 'neutral'}
        />
      </div>

      <DataPanel
        title="Extrato de abatimentos e créditos"
        count={tvLedger.length}
        subtitle={`Cota de R$ 199,00 gera ${formatBrl(exampleBreakdown.totalClinicBrl)} no Pool (${formatBrl(exampleBreakdown.baseClinicBrl)} + ${formatBrl(exampleBreakdown.bonusBrl)} bônus)`}
        actions={
          <Link to="/subscriptions" className="btn btn-secondary btn-sm">
            Usar saldo em assinaturas
          </Link>
        }
      >
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th style={{ textAlign: 'right' }}>Creditado</th>
                <th style={{ textAlign: 'right' }}>Saldo após</th>
              </tr>
            </thead>
            <tbody>
              {tvLedger.map((entry) => (
                <tr key={entry.id}>
                  <td className="text-secondary">
                    {new Date(entry.created_at).toLocaleDateString('pt-BR')}
                  </td>
                  <td>{entry.description || 'Crédito Mídia TV Cotapubli'}</td>
                  <td style={{ textAlign: 'right' }} className="font-semibold text-success">
                    +{formatBrl(entry.amount_brl)}
                  </td>
                  <td style={{ textAlign: 'right' }} className="text-secondary">
                    {formatBrl(entry.balance_after_brl)}
                  </td>
                </tr>
              ))}
              {tvLedger.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                    Nenhum crédito de TV lançado ainda.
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
