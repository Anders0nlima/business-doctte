import { supabase } from '../lib/supabase';

export const crossClinicHubService = {
  /**
   * Busca registros de pacientes de múltiplas unidades para detecção de trânsito na rede
   */
  async fetchPatientsAcrossClinics(clinicIds = []) {
    if (!clinicIds || clinicIds.length === 0) return [];
    try {
      const { data, error } = await supabase
        .from('patients')
        .select('id, clinic_id, name, cpf, phone, email, origin, created_at')
        .in('clinic_id', clinicIds)
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) {
        console.warn('Erro ao carregar pacientes cross-clinic:', error.message);
        return [];
      }
      return data || [];
    } catch (err) {
      console.error('Falha em fetchPatientsAcrossClinics:', err);
      return [];
    }
  },

  /**
   * Busca a matriz de consentimento LGPD de compartilhamento entre clínicas
   */
  async fetchConsentMatrix(clinicIds = []) {
    if (!clinicIds || clinicIds.length === 0) return [];
    try {
      const { data, error } = await supabase
        .from('patient_consent_matrix')
        .select('*')
        .in('clinic_id', clinicIds)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Erro ao carregar patient_consent_matrix:', error.message);
        return [];
      }
      return data || [];
    } catch (err) {
      console.error('Falha em fetchConsentMatrix:', err);
      return [];
    }
  },

  /**
   * Consulta histórico e prontuário cruzado de um paciente usando as RPCs nativas
   */
  async fetchPatientCrossClinicTimeline(cpf) {
    if (!cpf) return [];
    const cleanCpf = cpf.replace(/\D/g, '');
    try {
      const { data, error } = await supabase.rpc('get_cross_clinic_timeline', {
        p_patient_cpf: cleanCpf,
      });
      if (error) {
        console.warn('Erro em get_cross_clinic_timeline:', error.message);
        return [];
      }
      return data || [];
    } catch (err) {
      console.error('Falha ao buscar timeline cross-clinic:', err);
      return [];
    }
  },
};
