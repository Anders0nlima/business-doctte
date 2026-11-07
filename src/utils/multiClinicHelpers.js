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
    (t) => t.type === 'income' && t.status === 'paid'
  );
  const paidExpenseTransactions = transactions.filter(
    (t) => t.type === 'expense' && t.status === 'paid'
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
  const convertedLeads = leads.filter(
    (l) => l.stage === 'won' || l.stage === 'scheduled' || l.stage === 'agendado'
  ).length;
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
  const paidIncome = transactions.filter((t) => t.type === 'income' && t.status === 'paid');
  const paidExpense = transactions.filter((t) => t.type === 'expense' && t.status === 'paid');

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

    const clinicTx = transactions.filter((t) => t.clinic_id === cId && t.status === 'paid');
    const incomeTx = clinicTx.filter((t) => t.type === 'income');
    const revenue = incomeTx.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const clinicAppts = appointments.filter((a) => a.clinic_id === cId);
    const completedAppts = clinicAppts.filter((a) => a.status === 'completed');
    const noShowAppts = clinicAppts.filter((a) => a.status === 'no_show');
    const totalAppts = clinicAppts.length;
    const noShowRate = totalAppts > 0 ? (noShowAppts.length / totalAppts) * 100 : 0;
    const avgTicket = completedAppts.length > 0 ? revenue / completedAppts.length : 0;

    const clinicLeads = leads.filter((l) => l.clinic_id === cId);
    const wonLeads = clinicLeads.filter((l) => l.stage === 'won' || l.stage === 'scheduled');
    const conversionRate = clinicLeads.length > 0 ? (wonLeads.length / clinicLeads.length) * 100 : 0;

    // Tempo médio de espera da fila (em minutos)
    const clinicQueue = queueEntries.filter((q) => q.clinic_id === cId && q.start_time && q.arrival_time);
    let avgWaitMinutes = 0;
    if (clinicQueue.length > 0) {
      const totalWait = clinicQueue.reduce((acc, q) => {
        const diff = (new Date(q.start_time).getTime() - new Date(q.arrival_time).getTime()) / 60000;
        return acc + Math.max(0, diff);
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
 * @param {Array} appointments
 * @param {Array} professionals
 * @returns {Array}
 */
export function calculateUnifiedDoctorCommissions(appointments = [], professionals = []) {
  const profMap = new Map();

  professionals.forEach((p) => {
    // Chave de agrupamento: CRM + Especialidade ou Nome
    const key = (p.crm ? `${p.crm}_${p.specialty || ''}` : p.name).trim().toLowerCase();
    if (!profMap.has(key)) {
      profMap.set(key, {
        key,
        name: p.name,
        crm: p.crm || 'N/A',
        specialty: p.specialty || 'Clínico Geral',
        commissionRate: Number(p.commission_rate) || 0,
        clinicsInvolved: new Set(),
        appointmentsCount: 0,
        grossGenerated: 0,
        totalCommissionDue: 0,
      });
    }
  });

  appointments.filter((a) => a.status === 'completed').forEach((appt) => {
    const prof = professionals.find((p) => p.id === appt.professional_id);
    if (!prof) return;

    const key = (prof.crm ? `${prof.crm}_${prof.specialty || ''}` : prof.name).trim().toLowerCase();
    const entry = profMap.get(key);
    if (entry) {
      const val = Number(appt.value) || 0;
      const rate = Number(prof.commission_rate) || 0;
      entry.clinicsInvolved.add(appt.clinic_id);
      entry.appointmentsCount += 1;
      entry.grossGenerated += val;
      entry.totalCommissionDue += (val * rate) / 100;
    }
  });

  return Array.from(profMap.values())
    .map((item) => ({
      ...item,
      clinicsCount: item.clinicsInvolved.size,
    }))
    .filter((item) => item.appointmentsCount > 0 || item.totalCommissionDue > 0)
    .sort((a, b) => b.totalCommissionDue - a.totalCommissionDue);
}
