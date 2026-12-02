import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidShortCode,
  formatShortCode,
  isValidConnectionPin,
  calculateConsolidatedExecutiveMetrics,
  calculateDRE,
  calculateClinicBenchmarking,
  calculateUnifiedDoctorCommissions,
} from '../src/utils/multiClinicHelpers.js';

test('Validação de Short Code da Clínica', () => {
  assert.equal(isValidShortCode('DOC-A1B2C3'), true);
  assert.equal(isValidShortCode('doc-a1b2c3'), true);
  assert.equal(isValidShortCode('DOC-123456'), true);
  assert.equal(isValidShortCode('INVALID'), false);
  assert.equal(isValidShortCode('DOC-12345'), false); // 5 chars
  assert.equal(isValidShortCode(''), false);
  assert.equal(isValidShortCode(null), false);

  assert.equal(formatShortCode('a1b2c3'), 'DOC-A1B2C3');
  assert.equal(formatShortCode('DOC-x9y8z7'), 'DOC-X9Y8Z7');
});

test('Validação de PIN de Pareamento de 6 dígitos', () => {
  assert.equal(isValidConnectionPin('123456'), true);
  assert.equal(isValidConnectionPin('000000'), true);
  assert.equal(isValidConnectionPin('12345'), false);
  assert.equal(isValidConnectionPin('1234567'), false);
  assert.equal(isValidConnectionPin('abcdef'), false);
  assert.equal(isValidConnectionPin(null), false);
});

test('Cálculo de Métricas Executivas Consolidadas', () => {
  const transactions = [
    { type: 'income', status: 'paid', amount: 1000 },
    { type: 'income', status: 'paid', amount: 500 },
    { type: 'income', status: 'pending', amount: 300 }, // não pago
    { type: 'expense', status: 'paid', amount: 400 },
  ];

  const appointments = [
    { status: 'completed', is_return: false, value: 500 },
    { status: 'completed', is_return: true, value: 250 },
    { status: 'no_show', is_return: false, value: 500 },
    { status: 'cancelled', is_return: false, value: 250 },
  ];

  const leads = [
    { stage: 'won' },
    { stage: 'scheduled' },
    { stage: 'lost' },
    { stage: 'new' },
  ];

  const marketingIntegrations = [
    { monthly_budget: 300 },
  ];

  const metrics = calculateConsolidatedExecutiveMetrics({
    appointments,
    transactions,
    leads,
    marketingIntegrations,
    monthlyRevenueGoal: 3000,
  });

  assert.equal(metrics.grossRevenue, 1500);
  assert.equal(metrics.totalExpenses, 400);
  assert.equal(metrics.netIncome, 1100);
  assert.equal(metrics.goalProgressPercentage, 50);

  assert.equal(metrics.totalAppointments, 4);
  assert.equal(metrics.completedAppointmentsCount, 2);
  assert.equal(metrics.noShowAppointmentsCount, 1);
  assert.equal(metrics.noShowRate, 25); // 1 de 4 = 25%

  assert.equal(metrics.newPatientsCount, 3);
  assert.equal(metrics.returningPatientsCount, 1);
  assert.equal(metrics.averageTicket, 750); // 1500 / 2 completed

  assert.equal(metrics.totalLeads, 4);
  assert.equal(metrics.convertedLeads, 2); // won + scheduled
  assert.equal(metrics.leadConversionRate, 50); // 2 de 4 = 50%
  assert.equal(metrics.totalAdSpend, 300);
  assert.equal(metrics.cac, 150); // 300 / 2
  assert.equal(metrics.roas, 5); // 1500 / 300
});

test('Cálculo de DRE Gerencial de Rede', () => {
  const transactions = [
    { type: 'income', status: 'paid', amount: 10000 },
    { type: 'expense', status: 'paid', category: 'taxas', amount: 500 },
    { type: 'expense', status: 'paid', category: 'insumos', amount: 2000 },
    { type: 'expense', status: 'paid', category: 'comissao', amount: 1500 },
    { type: 'expense', status: 'paid', category: 'aluguel', amount: 2000 },
  ];

  const dre = calculateDRE(transactions);

  assert.equal(dre.grossRevenue, 10000);
  assert.equal(dre.deductions, 500);
  assert.equal(dre.netRevenue, 9500);
  assert.equal(dre.variableCosts, 3500); // 2000 insumos + 1500 comissao
  assert.equal(dre.contributionMargin, 6000); // 9500 - 3500
  assert.equal(dre.fixedExpenses, 2000); // aluguel
  assert.equal(dre.operatingResult, 4000); // 6000 - 2000
});

test('Benchmarking e Ranking de Unidades', () => {
  const clinicAssets = [
    { clinic_id: 'c1', alias_name: 'Unidade Centro', region_group: 'SP', connection_status: 'active' },
    { clinic_id: 'c2', alias_name: 'Unidade Jardins', region_group: 'SP', connection_status: 'active' },
  ];

  const transactions = [
    { clinic_id: 'c1', type: 'income', status: 'paid', amount: 2000 },
    { clinic_id: 'c2', type: 'income', status: 'paid', amount: 8000 },
  ];

  const appointments = [
    { clinic_id: 'c1', status: 'completed' },
    { clinic_id: 'c2', status: 'completed' },
  ];

  const ranking = calculateClinicBenchmarking({
    clinicAssets,
    transactions,
    appointments,
    leads: [],
    queueEntries: [],
  });

  assert.equal(ranking.length, 2);
  // Unidade Jardins deve estar em primeiro por receita maior
  assert.equal(ranking[0].name, 'Unidade Jardins');
  assert.equal(ranking[0].revenue, 8000);
  assert.equal(ranking[1].name, 'Unidade Centro');
  assert.equal(ranking[1].revenue, 2000);
});

test('Repasse Médico Unificado cruzando Clínicas', () => {
  const professionals = [
    { id: 'p1', clinic_id: 'c1', name: 'Dr. Silva', crm: '12345-SP', specialty: 'Oftalmologia', commission_rate: 40 },
    { id: 'p2', clinic_id: 'c2', name: 'Dr. Silva', crm: '12345-SP', specialty: 'Oftalmologia', commission_rate: 40 },
  ];

  const appointments = [
    { clinic_id: 'c1', professional_id: 'p1', status: 'completed', value: 1000 },
    { clinic_id: 'c2', professional_id: 'p2', status: 'completed', value: 1000 },
  ];

  const comms = calculateUnifiedDoctorCommissions(appointments, professionals);

  assert.equal(comms.length, 1);
  assert.equal(comms[0].name, 'Dr. Silva');
  assert.equal(comms[0].clinicsCount, 2); // Atendeu em 2 clínicas
  assert.equal(comms[0].grossGenerated, 2000);
  assert.equal(comms[0].totalCommissionDue, 800); // 40% de 2000
  assert.equal(comms[0].commissionDue, 800);
});

test('Compatibilidade com schema real do CRM (receita/pago e commission_percent)', () => {
  const transactions = [
    { clinic_id: 'c1', type: 'receita', status: 'pago', amount: 1200, professional_id: 'p1', commission_amount: 360 },
    { clinic_id: 'c1', type: 'despesa', status: 'pago', category: 'insumos', amount: 200 },
  ];
  const professionals = [
    { id: 'p1', clinic_id: 'c1', name: 'Dra. Ana', crm: '9988-SP', specialty: 'Dermatologia', commission_percent: 30 },
  ];
  const leads = [
    { clinic_id: 'c1', status: 'hot', converted_patient_id: 'pat-1' },
    { clinic_id: 'c1', status: 'warm', converted_patient_id: null },
  ];

  const metrics = calculateConsolidatedExecutiveMetrics({
    appointments: [{ clinic_id: 'c1', status: 'completed', is_return: false }],
    transactions,
    leads,
  });

  assert.equal(metrics.grossRevenue, 1200);
  assert.equal(metrics.totalExpenses, 200);
  assert.equal(metrics.netIncome, 1000);
  assert.equal(metrics.convertedLeads, 1);
  assert.equal(metrics.leadConversionRate, 50);

  const comms = calculateUnifiedDoctorCommissions([], professionals, transactions);
  assert.equal(comms.length, 1);
  assert.equal(comms[0].grossGenerated, 1200);
  assert.equal(comms[0].commissionDue, 360);
});
