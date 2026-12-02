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
        .select('id, clinic_id, name, cpf, phone, email, source, lead_source, created_at')
        .in('clinic_id', clinicIds)
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) {
        console.warn('Erro ao carregar pacientes cross-clinic:', error.message);
        return [];
      }
      return (data || []).map((p) => ({
        ...p,
        origin: p.source || p.lead_source || null,
      }));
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
  async fetchPatientCrossClinicTimeline(cpfOrParams, legacyClinicIds = []) {
    const params = typeof cpfOrParams === 'object' && cpfOrParams !== null
      ? cpfOrParams
      : { cpf: cpfOrParams, clinicIds: legacyClinicIds };

    const { businessId = null, cpf = '', clinicIds = [] } = params;
    if (!cpf) return [];
    const cleanCpf = String(cpf).replace(/\D/g, '');
    if (cleanCpf.length < 11) return [];

    try {
      if (businessId) {
        const { data, error } = await supabase.rpc('get_business_cross_clinic_timeline', {
          p_business_id: businessId,
          p_patient_cpf: cleanCpf,
          p_clinic_ids: clinicIds && clinicIds.length > 0 ? clinicIds : null,
        });

        if (!error) {
          return Array.isArray(data) ? data : (data?.data || []);
        }
        console.warn('Erro em get_business_cross_clinic_timeline:', error.message);
      }

      if (clinicIds && clinicIds[0]) {
        const { data, error } = await supabase.rpc('get_cross_clinic_timeline', {
          p_patient_cpf: cleanCpf,
          p_caller_clinic_id: clinicIds[0],
        });
        if (!error) {
          return Array.isArray(data) ? data : (data?.data || []);
        }
      }

      return [];
    } catch (err) {
      console.error('Falha ao buscar timeline cross-clinic:', err);
      return [];
    }
  },
};
