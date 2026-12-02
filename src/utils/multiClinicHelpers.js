/**
 * Pure helper functions for multi-clinic data aggregation, formatting, and validations.
 * No side-effects, fully testable with node:test.
 */

/**
 * Valida formato do código de conexão rápida da clínica (ex: DOC-A1B2C3)
 * @param {string} code 
 * @returns {boolean}
 */
export function isValidShortCode(code) {
  if (!code || typeof code !== 'string') return false;
  const trimmed = code.trim().toUpperCase();
  return /^DOC-[A-Z0-9]{6}$/.test(trimmed);
}

/**
 * Normaliza e formata string para short_code
 * @param {string} value 
 * @returns {string}
 */
export function formatShortCode(value) {
  if (!value || typeof value !== 'string') return '';
  let cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('DOC')) {
    cleaned = cleaned.substring(3);
  }
  cleaned = cleaned.slice(0, 6);
  return cleaned ? `DOC-${cleaned}` : '';
}

/**
 * Valida formato do PIN de conexão (6 dígitos numéricos)
 * @param {string} pin 
 * @returns {boolean}
 */
export function isValidConnectionPin(pin) {
  if (!pin) return false;
  const trimmed = String(pin).trim();
  return /^\d{6}$/.test(trimmed);
}

/**
 * Formata valor monetário em BRL
 * @param {number} value 
 * @returns {string}
 */
export function formatCurrencyBRL(value) {
  const num = Number(value) || 0;
  return num.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Formata percentual
 * @param {number} rate (0 a 100)
 * @param {number} decimals 
 * @returns {string}
 */
export function formatPercentage(rate, decimals = 1) {
  const num = Number(rate) || 0;
  return `${num.toFixed(decimals)}%`;
}

function isPaidTransaction(tx) {
  const status = String(tx?.status || '').toLowerCase();
  return status === 'paid' || status === 'pago' || status === 'settled' || status === 'received';
}

function isIncomeTransaction(tx) {
  const type = String(tx?.type || '').toLowerCase();
  return type === 'income' || type === 'receita';
}

function isExpenseTransaction(tx) {
  const type = String(tx?.type || '').toLowerCase();
  return type === 'expense' || type === 'despesa';
}

function isConvertedLead(lead) {
  if (!lead) return false;
  if (lead.converted_patient_id || lead.won_at) return true;
  const stage = String(lead.stage || lead.status || '').toLowerCase();
  return stage === 'won' || stage === 'scheduled' || stage === 'agendado' || stage === 'converted';
}

/**
 * Agrega métricas executivas consolidadas a partir de listas brutas
 * @param {Object} params
 * @param {Array} params.appointments
 * @param {Array} params.transactions
 * @param {Array} params.leads
 * @param {Array} params.marketingIntegrations
 * @param {number} params.monthlyRevenueGoal
 * @returns {Object}
 */
export function calculateConsolidatedExecutiveMetrics({
  appointments = [],
  transactions = [],
  leads = [],
  marketingIntegrations = [],
  monthlyRevenueGoal = 0,
}) {
  // Financeiro
  const paidIncomeTransactions = transactions.filter(
    (t) => isIncomeTransaction(t) && isPaidTransaction(t)
  );
  const paidExpenseTransactions = transactions.filter(
    (t) => isExpenseTransaction(t) && isPaidTransaction(t)
  );

  const grossRevenue = paidIncomeTransactions.reduce(
    (sum, t) => sum + (Number(t.amount) || 0),
    0
  );
  const totalExpenses = paidExpenseTransactions.reduce(
    (sum, t) => sum + (Number(t.amount) || 0),
    0
  );
  const netIncome = grossRevenue - totalExpenses;

  const goalProgressPercentage = monthlyRevenueGoal > 0
    ? Math.min(100, (grossRevenue / monthlyRevenueGoal) * 100)
    : 0;

  // Agendamentos
  const totalAppointments = appointments.length;
  const completedAppointments = appointments.filter((a) => a.status === 'completed');
  const noShowAppointments = appointments.filter((a) => a.status === 'no_show');
  const cancelledAppointments = appointments.filter((a) => a.status === 'cancelled');

  const noShowRate = totalAppointments > 0
    ? (noShowAppointments.length / totalAppointments) * 100
    : 0;

  const newPatientsCount = appointments.filter(
    (a) => a.is_return === false || a.is_return === null
  ).length;
  const returningPatientsCount = appointments.filter((a) => a.is_return === true).length;

  const averageTicket = completedAppointments.length > 0
    ? grossRevenue / completedAppointments.length
    : (appointments.length > 0 ? grossRevenue / appointments.length : 0);

  // Leads e Marketing
  const totalLeads = leads.length;
  const convertedLeads = leads.filter(isConvertedLead).length;
  const leadConversionRate = totalLeads > 0
    ? (convertedLeads / totalLeads) * 100
    : 0;

  // Ad Spend consolidado (soma do orcamento/gasto estimado em marketingIntegrations)
  const totalAdSpend = marketingIntegrations.reduce((sum, item) => {
    return sum + (Number(item.monthly_budget) || Number(item.ad_spend) || 0);
  }, 0);

  const cac = convertedLeads > 0 ? totalAdSpend / convertedLeads : 0;
  const roas = totalAdSpend > 0 ? grossRevenue / totalAdSpend : 0;

  return {
    grossRevenue,
    totalExpenses,
    netIncome,
    monthlyRevenueGoal,
    goalProgressPercentage,
    totalAppointments,
    completedAppointmentsCount: completedAppointments.length,
    noShowAppointmentsCount: noShowAppointments.length,
    cancelledAppointmentsCount: cancelledAppointments.length,
    noShowRate,
    newPatientsCount,
    returningPatientsCount,
    averageTicket,
    totalLeads,
    convertedLeads,
    leadConversionRate,
    totalAdSpend,
    cac,
    roas,
  };
}

/**
 * Calcula DRE consolidado ou por clínica
 * @param {Array} transactions 
 * @returns {Object}
 */
export function calculateDRE(transactions = []) {
  const paidIncome = transactions.filter((t) => isIncomeTransaction(t) && isPaidTransaction(t));
  const paidExpense = transactions.filter((t) => isExpenseTransaction(t) && isPaidTransaction(t));

  const grossRevenue = paidIncome.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  // Categorização de deduções/taxas (cartão, impostos, estornos)
  const deductions = paidExpense
    .filter((t) => ['taxa_cartao', 'taxas', 'impostos', 'estorno'].includes(t.category?.toLowerCase()))
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const netRevenue = Math.max(0, grossRevenue - deductions);

  // Custos variáveis (insumos, comissões médicas, exames laboratoriais)
  const variableCosts = paidExpense
    .filter((t) => ['insumo', 'insumos', 'comissao', 'repasse', 'laboratorio'].includes(t.category?.toLowerCase()))
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const contributionMargin = netRevenue - variableCosts;
  const contributionMarginPercentage = netRevenue > 0
    ? (contributionMargin / netRevenue) * 100
    : 0;

  // Despesas fixas (aluguel, salários, software, marketing fixo, utilidades)
  const fixedExpenses = paidExpense
    .filter((t) => !['taxa_cartao', 'taxas', 'impostos', 'estorno', 'insumo', 'insumos', 'comissao', 'repasse', 'laboratorio'].includes(t.category?.toLowerCase()))
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const operatingResult = contributionMargin - fixedExpenses; // EBITDA aproximado
  const operatingMarginPercentage = netRevenue > 0
    ? (operatingResult / netRevenue) * 100
    : 0;

  return {
    grossRevenue,
    deductions,
    netRevenue,
    variableCosts,
    contributionMargin,
    contributionMarginPercentage,
    fixedExpenses,
    operatingResult,
    operatingMarginPercentage,
    totalTransactionsCount: transactions.length,
  };
}

/**
 * Benchmarking e Ranking de Performance entre Clínicas Conectadas
 * @param {Array} clinicAssets Lista de clínicas conectadas ({ clinic_id, alias_name, region_group, clinic: { name } })
 * @param {Array} appointments 
 * @param {Array} transactions 
 * @param {Array} leads 
 * @param {Array} queueEntries 
 * @returns {Array} Clínicas ordenadas por receita decrescente
 */
export function calculateClinicBenchmarking({
  clinicAssets = [],
  appointments = [],
  transactions = [],
  leads = [],
  queueEntries = [],
}) {
  return clinicAssets.map((asset) => {
    const cId = asset.clinic_id;
    const name = asset.alias_name || asset.clinic?.name || 'Clínica';
    const region = asset.region_group || 'Geral';

    const clinicTx = transactions.filter((t) => t.clinic_id === cId && isPaidTransaction(t));
    const incomeTx = clinicTx.filter(isIncomeTransaction);
    const revenue = incomeTx.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const clinicAppts = appointments.filter((a) => a.clinic_id === cId);
    const completedAppts = clinicAppts.filter((a) => a.status === 'completed');
    const noShowAppts = clinicAppts.filter((a) => a.status === 'no_show');
    const totalAppts = clinicAppts.length;
    const noShowRate = totalAppts > 0 ? (noShowAppts.length / totalAppts) * 100 : 0;
    const avgTicket = completedAppts.length > 0 ? revenue / completedAppts.length : 0;

    const clinicLeads = leads.filter((l) => l.clinic_id === cId);
    const wonLeads = clinicLeads.filter(isConvertedLead);
    const conversionRate = clinicLeads.length > 0 ? (wonLeads.length / clinicLeads.length) * 100 : 0;

    // Tempo médio de espera da fila (em minutos)
    const clinicQueue = queueEntries.filter(
      (q) => q.clinic_id === cId && (q.start_time || q.service_started_at) && (q.arrival_time || q.checked_in_at)
    );
    let avgWaitMinutes = 0;
    if (clinicQueue.length > 0) {
      const totalWait = clinicQueue.reduce((acc, q) => {
        const startMs = new Date(q.start_time || q.service_started_at).getTime();
        const arrivalMs = new Date(q.arrival_time || q.checked_in_at).getTime();
        const diff = (startMs - arrivalMs) / 60000;
        return acc + (Number.isFinite(diff) ? Math.max(0, diff) : 0);
      }, 0);
      avgWaitMinutes = Math.round(totalWait / clinicQueue.length);
    }

    return {
      clinicId: cId,
      name,
      region,
      status: asset.connection_status,
      revenue,
      totalAppointments: totalAppts,
      completedAppointments: completedAppts.length,
      noShowRate,
      averageTicket: avgTicket,
      totalLeads: clinicLeads.length,
      conversionRate,
      averageWaitMinutes: avgWaitMinutes,
    };
  }).sort((a, b) => b.revenue - a.revenue);
}

/**
 * Agrupa repasses médicos unificados entre clínicas para profissionais da rede
 * Usa transações pagas quando disponíveis (schema real CRM) com fallback para appointments.value.
 * @param {Array} appointments
 * @param {Array} professionals
 * @param {Array} transactions
 * @returns {Array}
 */
export function calculateUnifiedDoctorCommissions(appointments = [], professionals = [], transactions = []) {
  const profMap = new Map();
  const profById = new Map();

  professionals.forEach((p) => {
    profById.set(p.id, p);
    const rate = Number(p.commission_percent ?? p.commission_rate) || 0;
    const key = (p.crm ? `${p.crm}_${p.specialty || ''}` : p.name).trim().toLowerCase();
    if (!profMap.has(key)) {
      profMap.set(key, {
        key,
        name: p.name,
        crm: p.crm || 'N/A',
        specialty: p.specialty || 'Clínico Geral',
        commissionRate: rate,
        clinicsInvolved: new Set(),
        appointmentsCount: 0,
        grossGenerated: 0,
        totalCommissionDue: 0,
        commissionDue: 0,
      });
    }
  });

  const getEntryByProf = (prof) => {
    if (!prof) return null;
    const key = (prof.crm ? `${prof.crm}_${prof.specialty || ''}` : prof.name).trim().toLowerCase();
    return profMap.get(key) || null;
  };

  appointments.filter((a) => a.status === 'completed').forEach((appt) => {
    const prof = profById.get(appt.professional_id);
    const entry = getEntryByProf(prof);
    if (!entry) return;

    const val = Number(appt.value) || 0;
    const rate = Number(prof.commission_percent ?? prof.commission_rate) || 0;
    entry.clinicsInvolved.add(appt.clinic_id);
    entry.appointmentsCount += 1;
    if (val > 0) {
      entry.grossGenerated += val;
      const due = (val * rate) / 100;
      entry.totalCommissionDue += due;
      entry.commissionDue += due;
    }
  });

  transactions
    .filter((t) => isIncomeTransaction(t) && isPaidTransaction(t) && t.professional_id)
    .forEach((tx) => {
      const prof = profById.get(tx.professional_id);
      const entry = getEntryByProf(prof);
      if (!entry) return;

      const gross = Number(tx.amount) || 0;
      const cost = Number(tx.cost_amount) || 0;
      const netBase = Math.max(0, gross - cost);
      const rate = Number(tx.commission_percent_snapshot ?? prof.commission_percent ?? prof.commission_rate) || 0;
      const due = tx.commission_amount !== null && tx.commission_amount !== undefined
        ? Number(tx.commission_amount) || 0
        : (netBase * rate) / 100;

      entry.clinicsInvolved.add(tx.clinic_id);
      entry.grossGenerated += gross;
      entry.totalCommissionDue += due;
      entry.commissionDue += due;
    });

  return Array.from(profMap.values())
    .map((item) => ({
      ...item,
      clinicsCount: item.clinicsInvolved.size,
    }))
    .filter((item) => item.appointmentsCount > 0 || item.totalCommissionDue > 0)
    .sort((a, b) => b.totalCommissionDue - a.totalCommissionDue);
}

function toLocalDateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Constrói série semanal real (últimas N janelas de 7 dias até a data de referência)
 * para o gráfico de evolução executiva no Dashboard.
 */
export function buildWeeklyEvolutionSeries(
  transactions = [],
  appointments = [],
  { weeksCount = 4, referenceDate = new Date() } = {}
) {
  const safeWeeks = Math.max(1, Math.min(Number(weeksCount) || 4, 12));
  const refDay = toLocalDateOnly(referenceDate) || toLocalDateOnly(new Date());
  const msPerDay = 24 * 60 * 60 * 1000;

  const buckets = Array.from({ length: safeWeeks }, (_, index) => {
    const offsetFromEnd = safeWeeks - 1 - index;
    const endDay = new Date(refDay.getTime() - offsetFromEnd * 7 * msPerDay);
    const startDay = new Date(endDay.getTime() - 6 * msPerDay);
    const label = startDay.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return {
      name: label,
      startMs: startDay.getTime(),
      endMs: endDay.getTime(),
      receita: 0,
      consultas: 0,
    };
  });

  (transactions || []).forEach((tx) => {
    if (!isIncomeTransaction(tx) || !isPaidTransaction(tx)) return;
    const day = toLocalDateOnly(tx.paid_date || tx.due_date || tx.date || tx.created_at);
    if (!day) return;
    const ms = day.getTime();
    const bucket = buckets.find((b) => ms >= b.startMs && ms <= b.endMs);
    if (bucket) {
      bucket.receita += Number(tx.amount) || 0;
    }
  });

  (appointments || []).forEach((appt) => {
    const st = String(appt.status || '').toLowerCase();
    if (st === 'cancelled' || st === 'cancelado') return;
    const day = toLocalDateOnly(appt.appointment_date || appt.date);
    if (!day) return;
    const ms = day.getTime();
    const bucket = buckets.find((b) => ms >= b.startMs && ms <= b.endMs);
    if (bucket) {
      bucket.consultas += 1;
    }
  });

  return buckets.map(({ name, receita, consultas }) => ({
    name,
    receita: Math.round(receita * 100) / 100,
    consultas,
  }));
}

/**
 * Consolida status real de pixels (Meta/Google) e receita atribuída via UTM / Click ID / Leads.
 */
export function summarizeMarketingNetwork({
  activeClinics = [],
  marketingIntegrations = [],
  leads = [],
  appointments = [],
  transactions = [],
} = {}) {
  const integrationByClinic = new Map();
  (marketingIntegrations || []).forEach((row) => {
    if (row?.clinic_id) {
      integrationByClinic.set(row.clinic_id, row);
    }
  });

  const trackedPatientIds = new Set();
  let trackedAppointmentsCount = 0;

  (appointments || []).forEach((appt) => {
    const hasAttribution = Boolean(
      appt.utm_source ||
      appt.utm_campaign ||
      appt.fbclid ||
      appt.gclid ||
      appt.ctwa_clid ||
      appt.lead_id
    );
    if (hasAttribution) {
      trackedAppointmentsCount += 1;
      if (appt.patient_id) trackedPatientIds.add(appt.patient_id);
    }
  });

  (leads || []).forEach((lead) => {
    if (lead.converted_patient_id) {
      trackedPatientIds.add(lead.converted_patient_id);
    }
  });

  let attributedRevenue = 0;
  let totalPaidRevenue = 0;

  (transactions || []).forEach((tx) => {
    if (!isIncomeTransaction(tx) || !isPaidTransaction(tx)) return;
    const val = Number(tx.amount) || 0;
    totalPaidRevenue += val;

    const leadSource = String(tx.lead_source || '').trim().toLowerCase();
    const hasSource = Boolean(leadSource && leadSource !== 'direct' && leadSource !== 'direto' && leadSource !== 'balcao');
    if (hasSource || (tx.patient_id && trackedPatientIds.has(tx.patient_id))) {
      attributedRevenue += val;
    }
  });

  const clinicStatuses = (activeClinics || []).map((asset) => {
    const mi = integrationByClinic.get(asset.clinic_id) || null;
    const hasMeta = Boolean(mi?.meta_enabled && mi?.meta_pixel_id);
    const hasGoogle = Boolean(mi?.google_enabled && mi?.google_tag_id);
    const eventsEnabled = Boolean(mi?.events_enabled);
    const clinicLeads = (leads || []).filter((l) => l.clinic_id === asset.clinic_id).length;

    let integrationStatus = 'unconfigured';
    if ((hasMeta || hasGoogle) && eventsEnabled) {
      integrationStatus = 'active';
    } else if (hasMeta || hasGoogle) {
      integrationStatus = 'partial';
    }

    return {
      clinicId: asset.clinic_id,
      clinicName: asset.alias_name || asset.clinic?.name || 'Clínica',
      cnpj: asset.clinic?.cnpj || 'Sem CNPJ',
      metaPixelId: mi?.meta_pixel_id || null,
      googleTagId: mi?.google_tag_id || null,
      hasMeta,
      hasGoogle,
      eventsEnabled,
      integrationStatus,
      leadsCount: clinicLeads,
    };
  });

  const configuredCount = clinicStatuses.filter((c) => c.hasMeta || c.hasGoogle).length;
  const activeEventsCount = clinicStatuses.filter((c) => c.integrationStatus === 'active').length;

  return {
    clinicStatuses,
    configuredCount,
    activeEventsCount,
    trackedAppointmentsCount,
    attributedRevenue: Math.round(attributedRevenue * 100) / 100,
    totalPaidRevenue: Math.round(totalPaidRevenue * 100) / 100,
  };
}

/**
 * Unifica conversas reais do WhatsApp/Inbox com leads sem thread iniciada, em ordem cronológica descendente.
 */
export function mergeInboxItems({ conversations = [], leads = [] } = {}) {
  const leadById = new Map();
  const leadByConversationId = new Map();

  (leads || []).forEach((lead) => {
    if (lead?.id) leadById.set(lead.id, lead);
    if (lead?.conversation_id) leadByConversationId.set(lead.conversation_id, lead);
  });

  const coveredLeadIds = new Set();
  const items = [];

  (conversations || []).forEach((conv) => {
    if (!conv?.id) return;
    const linkedLead =
      (conv.lead_id && leadById.get(conv.lead_id)) ||
      leadByConversationId.get(conv.id) ||
      null;
    if (linkedLead?.id) coveredLeadIds.add(linkedLead.id);

    items.push({
      id: conv.id,
      kind: 'conversation',
      conversationId: conv.id,
      leadId: linkedLead?.id || conv.lead_id || null,
      clinic_id: conv.clinic_id,
      name: conv.contact_name || linkedLead?.name || conv.phone || 'Contato WhatsApp',
      phone: conv.phone || linkedLead?.phone || '',
      email: linkedLead?.email || null,
      channel: conv.channel || 'whatsapp',
      stage: conv.status || 'open',
      attended_by: conv.attended_by || 'unassigned',
      unreadCount: Number(conv.unread_count) || 0,
      source: conv.ctwa_headline
        ? `Meta Ads: ${conv.ctwa_headline}`
        : (linkedLead?.source || linkedLead?.lead_source || conv.channel || 'WhatsApp'),
      expected_value: linkedLead?.estimated_value ?? linkedLead?.expected_value ?? null,
      preview: conv.last_message_preview || linkedLead?.notes || 'Conversa ativa na unidade',
      created_at: conv.last_message_at || conv.updated_at || conv.created_at,
    });
  });

  (leads || []).forEach((lead) => {
    if (!lead?.id || coveredLeadIds.has(lead.id)) return;
    items.push({
      id: `lead-${lead.id}`,
      kind: 'lead',
      conversationId: lead.conversation_id || null,
      leadId: lead.id,
      clinic_id: lead.clinic_id,
      name: lead.name || lead.phone || 'Lead sem nome',
      phone: lead.phone || '',
      email: lead.email || null,
      channel: 'lead',
      stage: lead.stage || lead.status || 'new',
      attended_by: 'unassigned',
      unreadCount: 0,
      source: lead.source || lead.lead_source || 'Captação CRM',
      expected_value: lead.expected_value ?? lead.estimated_value ?? null,
      preview: lead.notes || 'Lead registrado sem histórico de WhatsApp',
      created_at: lead.updated_at || lead.created_at,
    });
  });

  return items.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
}
