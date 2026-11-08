import { supabase } from '../lib/supabase';

/**
 * Service to orchestrate multi-clinic data and business organization operations.
 * 100% Production code connected directly to shared Supabase instance.
 */
export const multiClinicService = {
  /**
   * Busca organizações Business onde o usuário é membro ou dono
   */
  async getOrganizations() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];

      const { data, error } = await supabase
        .from('business_organizations')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        console.warn('Erro ao carregar business_organizations:', error.message);
        return [];
      }
      return data || [];
    } catch (err) {
      console.error('Falha em getOrganizations:', err);
      return [];
    }
  },

  /**
   * Cria um novo portfólio empresarial (Business Organization) no banco real
   */
  async createOrganization({ name, legal_name, tax_id, primary_niche = 'multidisciplinar' }) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Usuário não autenticado.');

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const { data: org, error: orgErr } = await supabase
      .from('business_organizations')
      .insert({
        name,
        legal_name,
        tax_id,
        slug: `${slug}-${Math.floor(Math.random() * 8999 + 1000)}`,
        owner_user_id: user.id,
        primary_niche,
      })
      .select()
      .single();

    if (orgErr) throw orgErr;

    // Adiciona o criador como business_owner na tabela de membros
    const { error: memberErr } = await supabase
      .from('business_members')
      .insert({
        business_id: org.id,
        user_id: user.id,
        display_name: user.user_metadata?.full_name || user.email?.split('@')[0],
        email: user.email,
        business_role: 'business_owner',
        has_all_clinics_access: true,
      });

    if (memberErr) console.warn('Erro ao registrar membro proprietário:', memberErr.message);

    return org;
  },

  /**
   * Lista clínicas vinculadas a uma organização Business
   */
  async getClinicAssets(businessId) {
    if (!businessId) return [];
    try {
      const { data, error } = await supabase
        .from('business_clinic_assets')
        .select(`
          id,
          business_id,
          clinic_id,
          alias_name,
          region_group,
          connection_status,
          access_level,
          linked_at,
          clinics:clinic_id (
            id,
            name,
            short_code,
            business_connection_pin,
            phone,
            email,
            cnpj,
            business_niche
          )
        `)
        .eq('business_id', businessId)
        .order('linked_at', { ascending: false });

      if (error) {
        console.warn('Erro ao buscar business_clinic_assets:', error.message);
        return [];
      }

      return (data || []).map((row) => ({
        ...row,
        clinic: row.clinics || {},
      }));
    } catch (err) {
      console.error('Falha ao listar clínicas conectadas:', err);
      return [];
    }
  },

  /**
   * Conecta uma clínica ao Business pelo UUID ou Short Code (RPC connect_clinic_by_id)
   */
  async connectClinicById({ businessId, identifier, pin, aliasName, regionGroup }) {
    if (!businessId || !identifier) {
      throw new Error('ID do Business e identificador da clínica são obrigatórios.');
    }

    const { data, error } = await supabase.rpc('connect_clinic_by_id', {
      p_business_id: businessId,
      p_clinic_identifier: identifier.trim(),
      p_connection_pin: pin ? String(pin).trim() : null,
      p_alias_name: aliasName ? aliasName.trim() : null,
      p_region_group: regionGroup ? regionGroup.trim() : null,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Busca dados reais consolidados de múltiplos ativos no Supabase
   */
  async fetchMultiClinicData(clinicIds = []) {
    if (!clinicIds || clinicIds.length === 0) {
      return {
        appointments: [],
        transactions: [],
        leads: [],
        marketingIntegrations: [],
        queueEntries: [],
        professionals: [],
      };
    }

    try {
      const [
        apptsRes,
        txRes,
        leadsRes,
        mktRes,
        queueRes,
        profRes,
      ] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, clinic_id, patient_id, professional_id, date, time, duration, status, procedure_name, value, payment_status, is_return, is_telemedicine, created_at')
          .in('clinic_id', clinicIds)
          .order('date', { ascending: false })
          .limit(1000),

        supabase
          .from('financial_transactions')
          .select('id, clinic_id, type, category, description, amount, date, due_date, payment_date, status, payment_method, professional_id')
          .in('clinic_id', clinicIds)
          .order('date', { ascending: false })
          .limit(1000),

        supabase
          .from('leads')
          .select('id, clinic_id, name, phone, email, source, stage, expected_value, notes, created_at')
          .in('clinic_id', clinicIds)
          .order('created_at', { ascending: false })
          .limit(500),

        supabase
          .from('marketing_integrations')
          .select('*')
          .in('clinic_id', clinicIds),

        supabase
          .from('daily_queue')
          .select('id, clinic_id, appointment_id, patient_id, professional_id, status, arrival_time, start_time, end_time')
          .in('clinic_id', clinicIds)
          .limit(500),

        supabase
          .from('professionals')
          .select('id, clinic_id, name, crm, rqe, specialty, commission_rate, is_active')
          .in('clinic_id', clinicIds),
      ]);

      return {
        appointments: apptsRes.data || [],
        transactions: txRes.data || [],
        leads: leadsRes.data || [],
        marketingIntegrations: mktRes.data || [],
        queueEntries: queueRes.data || [],
        professionals: profRes.data || [],
      };
    } catch (err) {
      console.error('Falha em fetchMultiClinicData:', err);
      return {
        appointments: [],
        transactions: [],
        leads: [],
        marketingIntegrations: [],
        queueEntries: [],
        professionals: [],
      };
    }
  },

  /**
   * Lista membros do Business e permissões por ativo
   */
  async getBusinessMembers(businessId) {
    if (!businessId) return [];
    try {
      const { data, error } = await supabase
        .from('business_members')
        .select(`
          id,
          business_id,
          user_id,
          display_name,
          email,
          business_role,
          has_all_clinics_access,
          is_active,
          created_at,
          business_member_asset_permissions (*)
        `)
        .eq('business_id', businessId)
        .order('created_at', { ascending: true });

      if (error) {
        console.warn('Erro ao carregar business_members:', error.message);
        return [];
      }
      return data || [];
    } catch (err) {
      console.error('Falha ao carregar business members:', err);
      return [];
    }
  },

  /**
   * Cria agendamento a partir da Central Omnichannel na clínica alvo
   */
  async createAppointmentFromCentral({
    clinicId,
    patientName,
    patientPhone,
    date,
    time,
    procedureName = 'Consulta Avaliativa',
    value = 0,
    professionalId = null,
  }) {
    if (!clinicId || !patientName || !date || !time) {
      throw new Error('Campos obrigatórios incompletos para agendamento.');
    }

    let patientId = null;
    const { data: existingPatients } = await supabase
      .from('patients')
      .select('id')
      .eq('clinic_id', clinicId)
      .eq('phone', patientPhone)
      .limit(1);

    if (existingPatients && existingPatients.length > 0) {
      patientId = existingPatients[0].id;
    } else {
      const { data: newPatient, error: pErr } = await supabase
        .from('patients')
        .insert({
          clinic_id: clinicId,
          name: patientName,
          phone: patientPhone,
          origin: 'Central Business Doctte (Omnichannel)',
        })
        .select()
        .single();
      if (!pErr && newPatient) {
        patientId = newPatient.id;
      }
    }

    const { data: appointment, error: aErr } = await supabase
      .from('appointments')
      .insert({
        clinic_id: clinicId,
        patient_id: patientId,
        professional_id: professionalId,
        date,
        time,
        procedure_name: procedureName,
        value: Number(value) || 0,
        status: 'scheduled',
      })
      .select()
      .single();

    if (aErr) throw aErr;
    return appointment;
  },
};
