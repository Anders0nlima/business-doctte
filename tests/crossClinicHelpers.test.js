import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCrossClinicTransitPatients,
  calculateNetworkReferralMetrics,
} from '../src/utils/crossClinicHelpers.js';

test('Identificação de Pacientes em Trânsito na Rede (Multi-Clínica)', () => {
  const patients = [
    { id: 'pat1', clinic_id: 'c1', name: 'Maria Souza', cpf: '111.222.333-44', phone: '11999990001' },
    { id: 'pat2', clinic_id: 'c2', name: 'Maria Souza', cpf: '111.222.333-44', phone: '11999990001' },
    { id: 'pat3', clinic_id: 'c1', name: 'João Lima', cpf: '222.333.444-55', phone: '11999990002' },
  ];

  const appointments = [
    { clinic_id: 'c1', patient_id: 'pat1', procedure_name: 'Consulta Geral' },
    { clinic_id: 'c2', patient_id: 'pat2', procedure_name: 'Exame de Fundo de Olho' },
    { clinic_id: 'c1', patient_id: 'pat3', procedure_name: 'Consulta Geral' },
  ];

  const inTransit = calculateCrossClinicTransitPatients(appointments, patients);

  // Maria Souza deve ser identificada por frequentar c1 e c2
  assert.equal(inTransit.length, 1);
  assert.equal(inTransit[0].name, 'Maria Souza');
  assert.equal(inTransit[0].clinicsCount, 2);
  assert.equal(inTransit[0].appointmentsCount, 2);
});

test('Métricas de Encaminhamento e Matriz LGPD de Consentimento', () => {
  const transitPatients = [
    { name: 'Maria Souza', appointmentsCount: 4 },
    { name: 'Carlos Ramos', appointmentsCount: 2 },
  ];

  const consentMatrix = [
    { id: 'm1', revoked_at: null },
    { id: 'm2', revoked_at: null },
    { id: 'm3', revoked_at: '2026-10-01' },
  ];

  const metrics = calculateNetworkReferralMetrics(transitPatients, consentMatrix);

  assert.equal(metrics.totalPatientsInTransit, 2);
  assert.equal(metrics.activeConsentsCount, 2);
  assert.equal(metrics.revokedConsentsCount, 1);
  assert.equal(Math.round(metrics.consentComplianceRate), 67); // 2 de 3 = 66.67%
  assert.equal(metrics.estimatedRetainedValue, (4 + 2) * 250); // 1500
});
