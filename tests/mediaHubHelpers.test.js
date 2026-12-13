import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTvRevenueBreakdown,
  isCategoryBlocked,
  filterMediaCampaigns,
  computeCampaignCtr,
  extractYoutubeVideoId,
  aggregateMetricsByCampaign,
} from '../src/utils/mediaHubHelpers.js';
import { computeHoldingRecurringBrl } from '../src/utils/businessSubscriptionHelpers.js';

describe('mediaHubHelpers', () => {
  it('calculates 80/20 split with +5% pool credit bonus when payoutMode is pool_credit', () => {
    const res = calculateTvRevenueBreakdown({
      grossAmountBrl: 100,
      clinicSharePct: 80,
      bonusPct: 5,
      payoutMode: 'pool_credit',
    });

    assert.equal(res.baseClinicBrl, 80);
    assert.equal(res.platformBrl, 20);
    assert.equal(res.bonusBrl, 4);
    assert.equal(res.totalClinicBrl, 84);
  });

  it('calculates 80/20 without bonus when payoutMode is bank_payout', () => {
    const res = calculateTvRevenueBreakdown({
      grossAmountBrl: 200,
      clinicSharePct: 80,
      bonusPct: 5,
      payoutMode: 'bank_payout',
    });

    assert.equal(res.baseClinicBrl, 160);
    assert.equal(res.bonusBrl, 0);
    assert.equal(res.totalClinicBrl, 160);
  });

  it('detects blocked competitor categories case-insensitively', () => {
    assert.equal(isCategoryBlocked('otica', ['Estética', 'OTICA']), true);
    assert.equal(isCategoryBlocked('Ótica', ['Estética', 'Ótica']), true);
    assert.equal(isCategoryBlocked('Farmácia', ['Ótica']), false);
  });

  it('filters campaigns by status and archived bucket', () => {
    const list = [
      { id: '1', approval_status: 'pending' },
      { id: '2', approval_status: 'approved' },
      { id: '3', approval_status: 'paused' },
      { id: '4', approval_status: 'rejected' },
    ];
    assert.equal(filterMediaCampaigns(list, 'pending').length, 1);
    assert.equal(filterMediaCampaigns(list, 'approved').length, 1);
    assert.equal(filterMediaCampaigns(list, 'archived').length, 2);
    assert.equal(filterMediaCampaigns(list, 'all').length, 4);
  });

  it('formats CTR safely and aggregates metrics by campaign', () => {
    assert.equal(computeCampaignCtr(0, 5), '0,0%');
    assert.equal(computeCampaignCtr(200, 10), '5,0%');
    const agg = aggregateMetricsByCampaign([
      { campaign_id: 'c1', impressions: 100, clicks: 4, qr_scans: 6 },
      { campaign_id: 'c1', impressions: 50, clicks: 1, qr_scans: 2 },
    ]);
    assert.deepEqual(agg.c1, { impressions: 150, clicks: 5, qr_scans: 8 });
  });

  it('extracts YouTube video IDs cleanly', () => {
    assert.equal(
      extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'dQw4w9WgXcQ'
    );
    assert.equal(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://example.com'), null);
  });

  it('includes ad_free_patient_app recurring cost when enabled on holding subscription', () => {
    const monthlyWithAdFree = computeHoldingRecurringBrl({
      planTier: 'whitelabel',
      billingCycle: 'monthly',
      patientAppAdFree: true,
    });
    assert.equal(monthlyWithAdFree, 248);

    const annualWithAdFree = computeHoldingRecurringBrl({
      planTier: 'enterprise',
      billingCycle: 'annual',
      patientAppAdFree: true,
    });
    assert.equal(annualWithAdFree, 3980);
  });
});
