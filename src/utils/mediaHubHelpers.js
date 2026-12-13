export const MEDIA_BLOCKABLE_CATEGORIES = [
  { id: 'Estética', label: 'Estética e Harmonização' },
  { id: 'Farmácia', label: 'Farmácias e Drogarias' },
  { id: 'Ótica', label: 'Óticas e Oftalmologia Varejo' },
  { id: 'Laboratório', label: 'Laboratórios Externos' },
  { id: 'Planos de Saúde', label: 'Planos e Seguros de Saúde' },
  { id: 'Odontologia', label: 'Clínicas Odontológicas' },
  { id: 'Suplementos', label: 'Suplementos e Nutrição' },
];

export const CAMPAIGN_STATUS_META = {
  pending: { label: 'Aguardando Aprovação', badgeClass: 'badge-amber' },
  approved: { label: 'No Ar na TV', badgeClass: 'badge-green' },
  paused: { label: 'Pausada', badgeClass: 'badge-neutral' },
  rejected: { label: 'Recusada', badgeClass: 'badge-rose' },
};

export function calculateTvRevenueBreakdown({
  grossAmountBrl = 0,
  clinicSharePct = 80,
  bonusPct = 5,
  payoutMode = 'pool_credit',
} = {}) {
  const gross = Math.max(0, Number(grossAmountBrl || 0));
  const sharePct = Math.max(0, Math.min(100, Number(clinicSharePct ?? 80)));
  const effBonusPct = payoutMode === 'pool_credit' ? Math.max(0, Number(bonusPct ?? 5)) : 0;

  const baseClinicBrl = Number(((gross * sharePct) / 100).toFixed(2));
  const platformBrl = Number((gross - baseClinicBrl).toFixed(2));
  const bonusBrl = Number(((baseClinicBrl * effBonusPct) / 100).toFixed(2));
  const totalClinicBrl = Number((baseClinicBrl + bonusBrl).toFixed(2));

  return {
    grossBrl: Number(gross.toFixed(2)),
    clinicSharePct: sharePct,
    baseClinicBrl,
    platformBrl,
    bonusPct: effBonusPct,
    bonusBrl,
    totalClinicBrl,
    payoutMode,
  };
}

export function isCategoryBlocked(category, blockedCategories = []) {
  const cleanCat = String(category || '').trim().toLowerCase();
  if (!cleanCat || !Array.isArray(blockedCategories)) return false;
  return blockedCategories.some((item) => String(item || '').trim().toLowerCase() === cleanCat);
}

export function filterMediaCampaigns(campaigns = [], statusFilter = 'all') {
  const list = Array.isArray(campaigns) ? campaigns : [];
  if (statusFilter === 'all') return list;
  if (statusFilter === 'archived') {
    return list.filter((c) => c.approval_status === 'paused' || c.approval_status === 'rejected');
  }
  return list.filter((c) => c.approval_status === statusFilter);
}

export function computeCampaignCtr(impressions = 0, clicksOrScans = 0) {
  const impr = Number(impressions || 0);
  const eng = Number(clicksOrScans || 0);
  if (impr <= 0) return '0,0%';
  return `${((eng / impr) * 100).toFixed(1).replace('.', ',')}%`;
}

export function extractYoutubeVideoId(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const match = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export function aggregateMetricsByCampaign(eventsRows = []) {
  const map = {};
  for (const row of Array.isArray(eventsRows) ? eventsRows : []) {
    const cid = row?.campaign_id;
    if (!cid) continue;
    if (!map[cid]) {
      map[cid] = { impressions: 0, clicks: 0, qr_scans: 0 };
    }
    map[cid].impressions += Number(row.impressions || 0);
    map[cid].clicks += Number(row.clicks || 0);
    map[cid].qr_scans += Number(row.qr_scans || 0);
  }
  return map;
}
