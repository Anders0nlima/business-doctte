/**
 * @file virtualQueueHelpers.js
 * Funções puras para classificação, métricas de SLA, balanceamento de carga médica
 * e apuração de repasse (clearing inter-clínicas) da Fila Virtual da Rede.
 */

const DONE_STATUSES = ['done', 'checkout', 'post_care', 'completed', 'atendido', 'finalizado'];

/**
 * Calcula minutos decorridos desde um timestamp ISO até o momento de referência.
 */
export function getWaitMinutes(isoTimestamp, nowMs = Date.now()) {
  if (!isoTimestamp) return 0;
  const start = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(start)) return 0;
  const diff = Math.floor((nowMs - start) / 60000);
  return diff > 0 ? diff : 0;
}

/**
 * Formata minutos em string compacta executiva (ex: "8 min", "1h 15m").
 */
export function formatWaitDuration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

/**
 * Classifica as entradas retornadas pela Fila Virtual da Rede em:
 * - waitingPool: prontos aguardando médico assumir
 * - activeCalls: em teleconsulta ativa com algum médico da rede
 * - expectedOnline: agendados hoje ainda sem check-in liberado
 * - completedToday: teleconsultas finalizadas hoje
 */
export function classifyVirtualQueueEntries(entries = [], nowMs = Date.now()) {
  const waitingPool = [];
  const activeCalls = [];
  const expectedOnline = [];
  const completedToday = [];

  (entries || []).forEach((item) => {
    const status = (item.status || 'expected').toLowerCase();
    const waitMinutes = getWaitMinutes(item.stage_started_at || item.checked_in_at, nowMs);
    const serviceMinutes = getWaitMinutes(item.service_started_at, nowMs);

    const enriched = {
      ...item,
      waitMinutes,
      serviceMinutes,
      isSlaBreached: waitMinutes >= 15,
      isHybridUnit: item.virtual_queue_modality === 'hybrid_unit',
      isUrgent: item.virtual_priority === 'urgent',
    };

    if (DONE_STATUSES.includes(status)) {
      completedToday.push(enriched);
      return;
    }

    if (status === 'in_service') {
      activeCalls.push(enriched);
      return;
    }

    if (status === 'expected' || status === 'scheduled') {
      expectedOnline.push(enriched);
      return;
    }

    const stageId = (item.current_stage || '').toLowerCase();
    const isPreConsultationStage =
      ['triage', 'pre_exam', 'prep', 'procedure', 'dilating', 'timed_prep', 'complementary_exam'].includes(stageId) ||
      (stageId === 'reception' && !item.is_virtual_queue);

    if (isPreConsultationStage) {
      expectedOnline.push(enriched);
      return;
    }

    waitingPool.push(enriched);
  });

  // Ordena waitingPool: Urgentes primeiro -> Maior tempo de espera primeiro
  waitingPool.sort((a, b) => {
    if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
    return b.waitMinutes - a.waitMinutes;
  });

  return {
    waitingPool,
    activeCalls,
    expectedOnline,
    completedToday,
  };
}

/**
 * Calcula os KPIs executivos da Torre de Controle da Fila Virtual.
 */
export function calculateVirtualQueueKPIs(entries = [], doctors = [], nowMs = Date.now()) {
  const { waitingPool, activeCalls, expectedOnline, completedToday } = classifyVirtualQueueEntries(
    entries,
    nowMs
  );

  const totalWaiting = waitingPool.length;
  const slaBreachedCount = waitingPool.filter((e) => e.isSlaBreached).length;
  const hybridWaitingCount = waitingPool.filter((e) => e.isHybridUnit).length;
  const remoteWaitingCount = totalWaiting - hybridWaitingCount;

  const avgWaitMinutes =
    totalWaiting > 0
      ? Math.round(waitingPool.reduce((acc, item) => acc + item.waitMinutes, 0) / totalWaiting)
      : 0;

  const availableDoctorsCount = (doctors || []).filter((d) => d.live_status === 'available').length;
  const busyVirtualDoctorsCount = (doctors || []).filter((d) => d.live_status === 'in_virtual_call').length;
  const busyLocalDoctorsCount = (doctors || []).filter((d) => d.live_status === 'in_local_service').length;
  const pausedDoctorsCount = (doctors || []).filter((d) => d.live_status === 'paused').length;
  const offlineDoctorsCount = (doctors || []).filter((d) => d.live_status === 'offline').length;
  const onlineDoctorsCount = (doctors || []).filter((d) => d.live_status && d.live_status !== 'offline').length;

  // Atendimentos Cross-Clinic (onde a clínica do médico ou quem atendeu difere da origem ou veio do pool)
  const crossClinicCompletedCount = completedToday.filter(
    (c) =>
      c.is_virtual_queue ||
      (c.claimed_from_clinic_id && String(c.claimed_from_clinic_id) !== String(c.clinic_id))
  ).length;

  return {
    totalWaiting,
    slaBreachedCount,
    hybridWaitingCount,
    remoteWaitingCount,
    avgWaitMinutes,
    activeCallsCount: activeCalls.length,
    expectedOnlineCount: expectedOnline.length,
    completedTodayCount: completedToday.length,
    crossClinicCompletedCount,
    totalDoctorsCount: (doctors || []).length,
    onlineDoctorsCount,
    availableDoctorsCount,
    pausedDoctorsCount,
    offlineDoctorsCount,
    busyVirtualDoctorsCount,
    busyLocalDoctorsCount,
  };
}

