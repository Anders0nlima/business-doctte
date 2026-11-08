/**
 * Helper puro para análise de inteligência clínica cross-clinic e rede compartilhada.
 * 100% testável com node:test.
 */

/**
 * Identifica pacientes que transitam entre múltiplas unidades da mesma rede
 * @param {Array} appointments
 * @param {Array} patients
 * @returns {Array} Lista de pacientes transitando em 2+ clínicas
 */
export function calculateCrossClinicTransitPatients(appointments = [], patients = []) {
  const patientMap = new Map();

  patients.forEach((p) => {
    // Normaliza chave de identificação: CPF (limpo) ou Telefone/Nome
    const cleanCpf = p.cpf ? p.cpf.replace(/\D/g, '') : null;
    const key = cleanCpf && cleanCpf.length === 11 ? cleanCpf : (p.phone || p.name).trim().toLowerCase();

    if (!patientMap.has(key)) {
      patientMap.set(key, {
        key,
        name: p.name,
        cpf: p.cpf || 'N/A',
        phone: p.phone || 'N/A',
        clinicsVisited: new Set([p.clinic_id]),
        appointmentsCount: 0,
        procedures: new Set(),
      });
    } else {
      patientMap.get(key).clinicsVisited.add(p.clinic_id);
    }
  });

  appointments.forEach((appt) => {
    const patient = patients.find((p) => p.id === appt.patient_id);
    if (!patient) return;

    const cleanCpf = patient.cpf ? patient.cpf.replace(/\D/g, '') : null;
    const key = cleanCpf && cleanCpf.length === 11 ? cleanCpf : (patient.phone || patient.name).trim().toLowerCase();
    const entry = patientMap.get(key);
    if (entry) {
      entry.clinicsVisited.add(appt.clinic_id);
      entry.appointmentsCount += 1;
      if (appt.procedure_name) entry.procedures.add(appt.procedure_name);
    }
  });

  return Array.from(patientMap.values())
    .map((item) => ({
      ...item,
      clinicsCount: item.clinicsVisited.size,
      clinicsList: Array.from(item.clinicsVisited),
      proceduresList: Array.from(entryProceduresSafe(item.procedures)),
    }))
    .filter((item) => item.clinicsCount >= 2)
    .sort((a, b) => b.clinicsCount - a.clinicsCount);
}

function entryProceduresSafe(procSet) {
  return procSet || new Set();
}

/**
 * Calcula métricas de retenção de encaminhamentos internos entre especialidades
 * @param {Array} transitPatients
 * @param {Array} consentMatrix
 * @returns {Object}
 */
export function calculateNetworkReferralMetrics(transitPatients = [], consentMatrix = []) {
  const totalInTransit = transitPatients.length;

  const activeConsents = consentMatrix.filter((c) => !c.revoked_at).length;
  const revokedConsents = consentMatrix.filter((c) => Boolean(c.revoked_at)).length;
  const totalConsents = consentMatrix.length;

  const consentRate = totalConsents > 0
    ? (activeConsents / totalConsents) * 100
    : 100; // Se não houver revogações, conformidade total

  const estimatedRetainedValue = transitPatients.reduce((sum, p) => {
    // Estimativa de receita mantida na rede por cada paciente multi-unidade
    return sum + (p.appointmentsCount * 250);
  }, 0);

  return {
    totalPatientsInTransit: totalInTransit,
    activeConsentsCount: activeConsents,
    revokedConsentsCount: revokedConsents,
    consentComplianceRate: consentRate,
    estimatedRetainedValue,
  };
}
