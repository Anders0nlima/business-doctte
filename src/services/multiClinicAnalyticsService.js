import { supabase } from '../lib/supabase';

/**
 * Service to orchestrate multi-clinic data and business organization operations.
 * 100% Production code connected directly to shared Supabase instance.
 */
function normalizeMultiClinicPayload(raw = {}) {
  const appointments = (raw.appointments || []).map((a) => ({
    ...a,
    date: a.appointment_date || a.date || null,
    time: a.start_time || a.time || null,
    duration: a.duration_minutes ?? a.duration ?? null,
  }));

  const transactions = (raw.transactions || []).map((t) => ({
    ...t,
    date: t.paid_date || t.due_date || t.created_at || t.date || null,
    payment_date: t.paid_at || t.paid_date || t.payment_date || null,
  }));

  const leads = (raw.leads || []).map((l) => ({
    ...l,
    source: l.lead_source || l.source || null,
    stage: l.status || l.stage || null,
    expected_value: l.estimated_value ?? l.expected_value ?? null,
  }));

  const conversations = (raw.conversations || []).map((c) => ({
    ...c,
    contact_name: c.contact_name || c.phone || 'Contato',
    last_message_at: c.last_message_at || c.updated_at || c.created_at || null,
  }));

  const queueEntries = (raw.queueEntries || []).map((q) => ({
    ...q,
    arrival_time: q.checked_in_at || q.arrival_time || null,
    start_time: q.service_started_at || q.start_time || null,
    end_time: q.service_ended_at || q.end_time || null,
  }));

  const professionals = (raw.professionals || []).map((p) => ({
    ...p,
    commission_rate: p.commission_percent ?? p.commission_rate ?? 0,
  }));

  return {
    appointments,
    transactions,
    leads,
    conversations,
    marketingIntegrations: raw.marketingIntegrations || [],
    queueEntries,
    professionals,
  };
}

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
      const { data: rpcData, error: rpcError } = await supabase.rpc('get_business_clinic_assets', {
        p_business_id: businessId,
      });

      if (!rpcError && Array.isArray(rpcData)) {
        return rpcData
          .slice()
          .sort((a, b) => new Date(b.linked_at || 0) - new Date(a.linked_at || 0))
          .map((row) => ({
            ...row,
            clinic: row.clinics || {},
          }));
      }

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
          use_network_branding,
          branding_override_mode,
          linked_at,
          clinics:clinic_id (
            id,
            name,
            short_code,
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
   * Busca dados reais consolidados de múltiplos ativos no Supabase (via RPC segura + fallback RLS)
   */
  async fetchMultiClinicData(clinicIds = [], { daysBack = 180, businessId = null } = {}) {
    if (!clinicIds || clinicIds.length === 0) {
      return normalizeMultiClinicPayload();
    }

    if (businessId) {
      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('get_business_multi_clinic_data', {
          p_business_id: businessId,
          p_clinic_ids: clinicIds,
          p_days_back: daysBack,
        });

        if (!rpcError && rpcData && typeof rpcData === 'object') {
          return normalizeMultiClinicPayload(rpcData);
        }
        if (rpcError) {
          console.warn('Fallback em fetchMultiClinicData após erro RPC:', rpcError.message);
        }
      } catch (rpcErr) {
        console.warn('Exceção em get_business_multi_clinic_data:', rpcErr);
      }
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysBack);
    const cutoffDateStr = cutoff.toISOString().split('T')[0];
    const cutoffIso = cutoff.toISOString();

    try {
      const [
        apptsRes,
        txRes,
        leadsRes,
        convRes,
        mktRes,
        flowRes,
        profRes,
      ] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, clinic_id, patient_id, patient_name, patient_phone, professional_id, professional_name, appointment_date, start_time, end_time, duration_minutes, status, procedure_name, estimate_id, is_return, is_telemedicine, utm_source, utm_medium, utm_campaign, fbclid, gclid, ctwa_clid, created_at')
          .in('clinic_id', clinicIds)
          .gte('appointment_date', cutoffDateStr)
          .order('appointment_date', { ascending: false })
          .limit(1000),

        supabase
          .from('transactions')
          .select('id, clinic_id, patient_id, estimate_id, type, category, description, amount, fee_amount, discount_amount, due_date, paid_date, paid_at, status, payment_method, professional_id, professional_name, procedure_name, commission_percent_snapshot, commission_amount, cost_amount, net_amount, repasse_status, lead_source, created_at')
          .in('clinic_id', clinicIds)
          .gte('created_at', cutoffIso)
          .order('created_at', { ascending: false })
          .limit(1000),

        supabase
          .from('leads')
          .select('id, clinic_id, name, phone, email, lead_source, status, estimated_value, notes, converted_patient_id, won_at, conversation_id, created_at, updated_at')
          .in('clinic_id', clinicIds)
          .gte('created_at', cutoffIso)
          .order('created_at', { ascending: false })
          .limit(500),

        supabase
          .from('conversations')
          .select('id, clinic_id, patient_id, lead_id, channel, external_contact_id, phone, contact_name, status, priority, assigned_to, attended_by, unread_count, last_message_at, last_message_preview, tags, ctwa_clid, ctwa_source_id, ctwa_headline, created_at, updated_at')
          .in('clinic_id', clinicIds)
          .order('last_message_at', { ascending: false, nullsFirst: false })
          .limit(300),

        supabase
          .from('marketing_integrations')
          .select('id, clinic_id, meta_pixel_id, meta_ad_account_id, meta_enabled, meta_test_mode, google_tag_id, google_customer_id, google_conversion_action_id, google_enabled, events_enabled, audience_sync_enabled, updated_at')
          .in('clinic_id', clinicIds),

        supabase
          .from('clinic_flow')
          .select('id, clinic_id, appointment_id, patient_id, patient_name, procedure_name, professional, professional_id, flow_date, status, current_stage, checked_in_at, service_started_at, service_ended_at, checkout_at, done_at, is_telemedicine, is_virtual_queue, created_at')
          .in('clinic_id', clinicIds)
          .gte('flow_date', cutoffDateStr)
          .order('flow_date', { ascending: false })
          .limit(500),

        supabase
          .from('professionals')
          .select('id, clinic_id, name, crm, rqe, specialty, commission_percent, is_active')
          .in('clinic_id', clinicIds)
          .eq('is_active', true),
      ]);

      return normalizeMultiClinicPayload({
        appointments: apptsRes.data || [],
        transactions: txRes.data || [],
        leads: leadsRes.data || [],
        conversations: convRes.data || [],
        marketingIntegrations: mktRes.data || [],
        queueEntries: flowRes.data || [],
        professionals: profRes.data || [],
      });
    } catch (err) {
      console.error('Falha em fetchMultiClinicData:', err);
      return normalizeMultiClinicPayload();
    }
  },

  /**
   * Lista membros do Business e permissões por ativo (com foto e Doctte ID quando disponíveis)
   */
  async getBusinessMembers(businessId) {
    if (!businessId) return [];
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('get_business_members_enriched', {
        p_business_id: businessId,
      });

      if (!rpcError && Array.isArray(rpcData)) {
        return rpcData;
      }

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

      const rows = data || [];
      const userIds = Array.from(new Set(rows.map((m) => m.user_id).filter(Boolean)));
      if (userIds.length > 0) {
        try {
          const { data: profiles } = await supabase
            .from('professional_profiles')
            .select('user_id, avatar_url, doctte_id, handle, specialty')
            .in('user_id', userIds);
          if (Array.isArray(profiles) && profiles.length > 0) {
            const byUser = new Map(profiles.map((p) => [p.user_id, p]));
            return rows.map((m) => {
              const pp = m.user_id ? byUser.get(m.user_id) : null;
              if (!pp) return m;
              return {
                ...m,
                avatar_url: pp.avatar_url || null,
                doctte_id: pp.doctte_id || null,
                handle: pp.handle || null,
                specialty: pp.specialty || null,
              };
            });
          }
        } catch {
          // Fallback silencioso
        }
      }

      return rows;
    } catch (err) {
      console.error('Falha ao carregar business members:', err);
      return [];
    }
  },

  /**
   * Persiste permissões granulares por ativo para um membro do Business
   */
  async saveMemberAssetPermissions(memberId, permissionsMap = {}) {
    if (!memberId) {
      throw new Error('Identificador do membro inválido.');
    }

    const rows = Object.entries(permissionsMap || {})
      .filter(([clinicId]) => Boolean(clinicId))
      .map(([clinicId, perms]) => ({
        business_member_id: memberId,
        clinic_id: clinicId,
        can_view_financials: Boolean(perms?.can_view_financials),
        can_view_clinical_kpis: Boolean(perms?.can_view_clinical_kpis),
        can_manage_leads_inbox: Boolean(perms?.can_manage_leads_inbox),
        can_manage_marketing: Boolean(perms?.can_manage_marketing),
        can_singlesignon_to_clinic: Boolean(
          perms?.can_singlesignon_to_clinic ?? perms?.can_SingleSignOn_to_clinic
        ),
      }));

    if (rows.length === 0) return [];

    const { data, error } = await supabase
      .from('business_member_asset_permissions')
      .upsert(rows, { onConflict: 'business_member_id,clinic_id' })
      .select('*');

    if (error) throw error;
    return data || [];
  },

  /**
   * Busca mensagens reais de uma conversa vinculada a uma clínica da rede
   */
  async fetchConversationMessages(conversationId) {
    if (!conversationId) return [];
    const { data, error } = await supabase
      .from('messages')
      .select('id, conversation_id, clinic_id, sender_type, sender_name, content_type, body, delivery_status, is_deleted, created_at')
      .eq('conversation_id', conversationId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: true })
      .limit(120);

    if (error) {
      console.warn('Erro ao carregar mensagens da conversa:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Registra nota / instrução da Central no histórico da conversa ou nas notas do lead
   */
  async sendInboxNoteOrReply({ item, body, senderUserId = null, senderName = 'Central Business' }) {
    const text = String(body || '').trim();
    if (!item || !text) {
      throw new Error('Conteúdo da mensagem não pode ficar vazio.');
    }

    if (item.conversationId && item.clinic_id) {
      const { data: inserted, error: msgError } = await supabase
        .from('messages')
        .insert({
          conversation_id: item.conversationId,
          clinic_id: item.clinic_id,
          sender_type: 'staff',
          sender_id: senderUserId,
          sender_name: senderName,
          content_type: 'internal_note',
          body: text,
          delivery_status: 'sent',
        })
        .select('id, conversation_id, clinic_id, sender_type, sender_name, content_type, body, delivery_status, created_at')
        .single();

      if (msgError) throw msgError;

      await supabase
        .from('conversations')
        .update({
          attended_by: 'human',
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.conversationId);

      return { kind: 'message', record: inserted };
    }

    if (item.leadId) {
      const timestamp = new Date().toLocaleString('pt-BR');
      const nextNotes = item.preview && item.preview !== 'Lead registrado sem histórico de WhatsApp'
        ? `${item.preview}\n[Central ${timestamp}] ${text}`
        : `[Central ${timestamp}] ${text}`;

      const { data: updatedLead, error: leadError } = await supabase
        .from('leads')
        .update({
          notes: nextNotes,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.leadId)
        .select('id, notes, updated_at')
        .single();

      if (leadError) throw leadError;
      return { kind: 'lead_note', record: updatedLead };
    }

    throw new Error('Este contato não possui conversa ou lead vinculado para registro.');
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
    if (patientPhone) {
      const { data: existingPatients } = await supabase
        .from('patients')
        .select('id')
        .eq('clinic_id', clinicId)
        .eq('phone', patientPhone)
        .limit(1);

      if (existingPatients && existingPatients.length > 0) {
        patientId = existingPatients[0].id;
      }
    }

    if (!patientId) {
      const { data: newPatient, error: pErr } = await supabase
        .from('patients')
        .insert({
          clinic_id: clinicId,
          name: patientName,
          phone: patientPhone || null,
          source: 'business_omnichannel',
          source_detail: 'Central Business Doctte (Omnichannel)',
        })
        .select('id')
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
        patient_name: patientName,
        patient_phone: patientPhone || null,
        professional_id: professionalId,
        appointment_date: date,
        start_time: time,
        duration_minutes: 30,
        procedure_name: procedureName,
        notes: Number(value) > 0 ? `Valor previsto via Central: R$ ${Number(value).toFixed(2)}` : null,
        source: 'business_omnichannel',
        status: 'scheduled',
      })
      .select('id, clinic_id, patient_id, appointment_date, start_time, status')
      .single();

    if (aErr) throw aErr;
    return appointment;
  },
};
