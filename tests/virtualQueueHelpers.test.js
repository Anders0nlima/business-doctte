import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWaitMinutes,
  formatWaitDuration,
  classifyVirtualQueueEntries,
  calculateVirtualQueueKPIs,
} from '../src/utils/virtualQueueHelpers.js';

test('Classificação e ordenação de prioridade da Fila Virtual Multi-Clínica', () => {
  const nowMs = new Date('2026-11-09T14:30:00Z').getTime();

  const rawEntries = [
    {
      id: 'f1',
      clinic_id: 'c1',
      clinic_name: 'Oftalmo Max',
      patient_name: 'Carlos Mendes',
      status: 'checked_in',
      checked_in_at: '2026-11-09T14:20:00Z', // 10 min atrás
      virtual_priority: 'normal',
      virtual_queue_modality: 'hybrid_unit',
      is_virtual_queue: true,
    },
    {
      id: 'f2',
      clinic_id: 'c2',
      clinic_name: 'Clínica Psi Saúde',
      patient_name: 'Ana Paula',
      status: 'checked_in',
      checked_in_at: '2026-11-09T14:25:00Z', // 5 min atrás, porém URGENTE
      virtual_priority: 'urgent',
      virtual_queue_modality: 'remote_direct',
      is_virtual_queue: true,
    },
    {
      id: 'f3',
      clinic_id: 'c3',
      clinic_name: 'Medmed Matriz',
      patient_name: 'Roberto Alves',
      status: 'in_service',
      service_started_at: '2026-11-09T14:18:00Z',
      virtual_queue_modality: 'hybrid_unit',
      is_virtual_queue: true,
    },
    {
      id: 'f4',
      clinic_id: 'c1',
      clinic_name: 'Oftalmo Max',
      patient_name: 'Fernanda Costa',
      status: 'checkout',
      claimed_from_clinic_id: 'c2',
      is_virtual_queue: true,
    },
  ];

  const classified = classifyVirtualQueueEntries(rawEntries, nowMs);

  assert.equal(classified.waitingPool.length, 2);
  // Ana Paula deve vir primeiro por ter virtual_priority = 'urgent'
  assert.equal(classified.waitingPool[0].patient_name, 'Ana Paula');
  assert.equal(classified.waitingPool[1].patient_name, 'Carlos Mendes');
  assert.equal(classified.activeCalls.length, 1);
  assert.equal(classified.completedToday.length, 1);
});

test('Cálculo de KPIs da Torre de Controle e disponibilidade dos 4 médicos', () => {
  const nowMs = new Date('2026-11-09T15:00:00Z').getTime();

  const entries = [
    {
      id: 'e1',
      clinic_id: 'c1',
      status: 'checked_in',
      checked_in_at: '2026-11-09T14:40:00Z', // 20 min (SLA estourado >= 15)
      virtual_queue_modality: 'hybrid_unit',
      is_virtual_queue: true,
    },
    {
      id: 'e2',
      clinic_id: 'c2',
      status: 'checked_in',
      checked_in_at: '2026-11-09T14:50:00Z', // 10 min
      virtual_queue_modality: 'remote_direct',
      is_virtual_queue: true,
    },
  ];

  const doctors = [
    { professional_id: 'd1', name: 'Dr. Lucas (Casa)', live_status: 'available' },
    { professional_id: 'd2', name: 'Dra. Camila (Clínica 1)', live_status: 'in_virtual_call' },
    { professional_id: 'd3', name: 'Dr. Marcos (Clínica 2)', live_status: 'in_local_service' },
    { professional_id: 'd4', name: 'Dra. Sofia (Clínica 3)', live_status: 'available' },
    { professional_id: 'd5', name: 'Dr. Plantão Pausado', live_status: 'paused' },
    { professional_id: 'd6', name: 'Dr. Desconectado', live_status: 'offline' },
  ];

  const kpis = calculateVirtualQueueKPIs(entries, doctors, nowMs);

  assert.equal(kpis.totalWaiting, 2);
  assert.equal(kpis.slaBreachedCount, 1);
  assert.equal(kpis.hybridWaitingCount, 1);
  assert.equal(kpis.remoteWaitingCount, 1);
  assert.equal(kpis.avgWaitMinutes, 15);
  assert.equal(kpis.totalDoctorsCount, 6);
  assert.equal(kpis.onlineDoctorsCount, 5);
  assert.equal(kpis.availableDoctorsCount, 2);
  assert.equal(kpis.pausedDoctorsCount, 1);
  assert.equal(kpis.offlineDoctorsCount, 1);
  assert.equal(kpis.busyVirtualDoctorsCount, 1);
  assert.equal(kpis.busyLocalDoctorsCount, 1);
  assert.equal(formatWaitDuration(getWaitMinutes('2026-11-09T13:45:00Z', nowMs)), '1h 15m');
});

