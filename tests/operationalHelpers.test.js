import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyEvolutionSeries,
  summarizeMarketingNetwork,
  mergeInboxItems,
} from '../src/utils/multiClinicHelpers.js';

describe('operationalHelpers', () => {
  it('buildWeeklyEvolutionSeries aggregates real weekly revenue and non-cancelled appointments', () => {
    const transactions = [
      { id: 't1', type: 'receita', status: 'pago', amount: 350, paid_date: '2026-12-01' },
      { id: 't2', type: 'income', status: 'paid', amount: 150, paid_date: '2026-11-26' },
      { id: 't3', type: 'receita', status: 'pending', amount: 900, due_date: '2026-11-26' },
      { id: 't4', type: 'despesa', status: 'pago', amount: 200, paid_date: '2026-11-12' },
      { id: 't5', type: 'receita', status: 'pago', amount: 420.5, paid_date: '2026-11-12' },
    ];

    const appointments = [
      { id: 'a1', status: 'completed', appointment_date: '2026-12-01' },
      { id: 'a2', status: 'scheduled', appointment_date: '2026-11-27' },
      { id: 'a3', status: 'cancelled', appointment_date: '2026-11-28' },
      { id: 'a4', status: 'completed', appointment_date: '2026-11-14' },
    ];

    const series = buildWeeklyEvolutionSeries(transactions, appointments, {
      weeksCount: 4,
      referenceDate: '2026-12-01',
    });

    assert.equal(series.length, 4);
    assert.equal(series[1].receita, 420.5);
    assert.equal(series[1].consultas, 1);
    assert.equal(series[3].receita, 500);
    assert.equal(series[3].consultas, 2);
  });

  it('summarizeMarketingNetwork reports real integration statuses and real attributed revenue', () => {
    const activeClinics = [
      { clinic_id: 'c1', alias_name: 'Unidade Norte', clinic: { name: 'Norte', cnpj: '11.111.111/0001-11' } },
      { clinic_id: 'c2', alias_name: 'Unidade Sul', clinic: { name: 'Sul', cnpj: '22.222.222/0001-22' } },
      { clinic_id: 'c3', alias_name: 'Unidade Centro', clinic: { name: 'Centro', cnpj: '' } },
    ];

    const marketingIntegrations = [
      { clinic_id: 'c1', meta_enabled: true, meta_pixel_id: '998877', events_enabled: true },
      { clinic_id: 'c2', google_enabled: true, google_tag_id: 'G-1234', events_enabled: false },
    ];

    const leads = [
      { id: 'l1', clinic_id: 'c1', converted_patient_id: 'p1' },
      { id: 'l2', clinic_id: 'c1', converted_patient_id: null },
    ];

    const appointments = [
      { id: 'ap1', clinic_id: 'c1', patient_id: 'p1', fbclid: 'fb.1.123' },
      { id: 'ap2', clinic_id: 'c2', patient_id: 'p2', utm_source: null },
    ];

    const transactions = [
      { id: 'tx1', clinic_id: 'c1', patient_id: 'p1', type: 'income', status: 'paid', amount: 400 },
      { id: 'tx2', clinic_id: 'c2', patient_id: 'p2', type: 'income', status: 'paid', amount: 600, lead_source: 'direct' },
      { id: 'tx3', clinic_id: 'c1', patient_id: 'p3', type: 'income', status: 'paid', amount: 250, lead_source: 'meta_ads' },
    ];

    const summary = summarizeMarketingNetwork({
      activeClinics,
      marketingIntegrations,
      leads,
      appointments,
      transactions,
    });

    assert.equal(summary.configuredCount, 2);
    assert.equal(summary.activeEventsCount, 1);
    assert.equal(summary.trackedAppointmentsCount, 1);
    assert.equal(summary.attributedRevenue, 650);
    assert.equal(summary.totalPaidRevenue, 1250);
    assert.equal(summary.clinicStatuses[0].integrationStatus, 'active');
    assert.equal(summary.clinicStatuses[1].integrationStatus, 'partial');
    assert.equal(summary.clinicStatuses[2].integrationStatus, 'unconfigured');
  });

  it('mergeInboxItems unifies real conversations and standalone leads sorted newest first', () => {
    const conversations = [
      {
        id: 'conv-1',
        clinic_id: 'c1',
        lead_id: 'lead-1',
        contact_name: 'Maria Silva',
        phone: '5591999990001',
        channel: 'whatsapp',
        status: 'open',
        unread_count: 2,
        last_message_preview: 'Gostaria de agendar exame',
        last_message_at: '2026-12-01T14:00:00Z',
      },
    ];

    const leads = [
      {
        id: 'lead-1',
        clinic_id: 'c1',
        name: 'Maria Silva',
        estimated_value: 320,
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 'lead-2',
        clinic_id: 'c1',
        name: 'João Costa',
        phone: '5591999990002',
        status: 'qualified',
        estimated_value: 450,
        notes: 'Interesse em cirurgia refrativa',
        created_at: '2026-12-01T15:00:00Z',
      },
    ];

    const merged = mergeInboxItems({ conversations, leads });
    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, 'lead-lead-2');
    assert.equal(merged[1].id, 'conv-1');
    assert.equal(merged[1].expected_value, 320);
    assert.equal(merged[1].unreadCount, 2);
  });
});
