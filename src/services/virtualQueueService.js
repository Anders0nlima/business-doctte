import { supabase } from '../lib/supabase';

/**
 * Serviço da Torre de Controle de Fila Virtual Multi-Clínica (Business Doctte).
 * Opera via RPCs SECURITY DEFINER com fallback resiliente sobre as tabelas base.
 */
export const virtualQueueService = {
  /**
   * Busca a fila virtual consolidada da holding + status ao vivo dos médicos da rede.
   */
  async fetchNetworkVirtualQueue({ businessId = null, clinicIds = [], connectedClinics = [] }) {
    if (!clinicIds || clinicIds.length === 0) {
      return { entries: [], doctors: [] };
    }

    try {
      const { data, error } = await supabase.rpc('get_network_virtual_queue', {
        p_clinic_id: clinicIds[0] || null,
        p_business_id: businessId || null,
        p_clinic_ids: clinicIds,
      });

      if (error) {
        console.warn('get_network_virtual_queue RPC aviso/erro:', error?.message);
      } else if (data && data.success) {
        return {
          entries: data.entries || [],
          doctors: data.doctors || [],
        };
      }
    } catch (rpcErr) {
      console.warn('Fallback get_network_virtual_queue:', rpcErr?.message);
    }

    // Fallback direto caso a migration RPC ainda não tenha sido aplicada no banco remoto
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const clinicNameMap = {};
      (connectedClinics || []).forEach((asset) => {
        clinicNameMap[asset.clinic_id] = asset.alias_name || asset.clinic?.name || 'Unidade';
      });

      const [flowRes, apptsRes, profsRes] = await Promise.all([
        supabase
          .from('clinic_flow')
          .select('*')
          .in('clinic_id', clinicIds)
          .eq('flow_date', todayStr)
          .order('created_at', { ascending: true }),
        supabase
          .from('appointments')
          .select('*')
          .in('clinic_id', clinicIds)
          .eq('appointment_date', todayStr),
        supabase
          .from('professionals')
          .select('*')
          .in('clinic_id', clinicIds)
          .eq('is_active', true),
      ]);

      const apptsById = {};
      (apptsRes.data || []).forEach((a) => {
        apptsById[a.id] = a;
      });

      const rawFlow = flowRes.data || [];
      const entries = rawFlow
        .filter((cf) => {
          const linkedAppt = cf.appointment_id ? apptsById[cf.appointment_id] : null;
          return (
            Boolean(cf.is_virtual_queue) ||
            Boolean(cf.is_telemedicine) ||
            Boolean(linkedAppt?.is_telemedicine) ||
            Boolean(linkedAppt?.is_virtual_queue)
          );
        })
        .map((cf) => {
          const linkedAppt = cf.appointment_id ? apptsById[cf.appointment_id] : null;
          return {
            ...cf,
            clinic_name: clinicNameMap[cf.clinic_id] || 'Unidade',
            is_telemedicine: Boolean(cf.is_telemedicine || linkedAppt?.is_telemedicine),
            is_virtual_queue: Boolean(cf.is_virtual_queue || linkedAppt?.is_virtual_queue || cf.is_telemedicine),
            virtual_queue_modality: cf.virtual_queue_modality || linkedAppt?.virtual_queue_modality || 'remote_direct',
            virtual_priority: cf.virtual_priority || 'normal',
            daily_room_url:
              cf.daily_room_url ||
              linkedAppt?.daily_room_url ||
              `https://doctte.daily.co/consult-${cf.appointment_id || cf.id}`,
            executor_name: cf.executor_name || cf.pre_checklist?.executor_name || null,
          };
        });

      const seenProfs = new Set();
      const doctors = [];
      (profsRes.data || []).forEach((p) => {
        const dedupeKey = p.user_id || p.name?.toLowerCase().trim() || p.id;
        if (seenProfs.has(dedupeKey)) return;
        seenProfs.add(dedupeKey);

        const activeSrv = rawFlow.find(
          (cf) =>
            cf.status === 'in_service' &&
            ((p.user_id && cf.claimed_by_user_id === p.user_id) ||
              (cf.executor_name || cf.pre_checklist?.executor_name || cf.professional || '')
                .toLowerCase()
                .trim() === (p.name || '').toLowerCase().trim())
        );

        const doneToday = rawFlow.filter(
          (cf) =>
            ['done', 'checkout', 'post_care', 'completed'].includes(cf.status) &&
            ((p.user_id && cf.claimed_by_user_id === p.user_id) ||
              (cf.executor_name || cf.pre_checklist?.executor_name || cf.professional || '')
                .toLowerCase()
                .trim() === (p.name || '').toLowerCase().trim())
        );

        const virtualDone = doneToday.filter((cf) => cf.is_telemedicine || cf.is_virtual_queue).length;

        doctors.push({
          professional_id: p.id,
          user_id: p.user_id || null,
          home_clinic_id: p.clinic_id,
          home_clinic_name: clinicNameMap[p.clinic_id] || 'Unidade',
          name: p.name,
          crm: p.crm,
          specialty: p.specialty || 'Clínica Médica',
          active_flow_id: activeSrv?.id || null,
          active_patient_name: activeSrv?.patient_name || null,
          active_patient_clinic_id: activeSrv?.clinic_id || null,
          active_is_telemedicine: Boolean(activeSrv?.is_telemedicine || activeSrv?.is_virtual_queue),
          live_status: activeSrv
            ? activeSrv.is_telemedicine || activeSrv.is_virtual_queue
              ? 'in_virtual_call'
              : 'in_local_service'
            : 'available',
          virtual_done_today: virtualDone,
          local_done_today: doneToday.length - virtualDone,
        });
      });

      return { entries, doctors };
    } catch (err) {
      console.error('Erro ao buscar fila virtual:', err);
      return { entries: [], doctors: [] };
    }
  },

  /**
   * Executa ação de despacho na Fila Virtual (assign, prioritize, release, enqueue).
   */
  async dispatchVirtualEntry({
    flowId,
    action,
    targetUserId = null,
    targetDoctorName = null,
    priority = 'normal',
    modality = null,
  }) {
    const { data, error } = await supabase.rpc('dispatch_virtual_queue_entry', {
      p_flow_id: flowId,
      p_action: action,
      p_target_user_id: targetUserId,
      p_target_doctor_name: targetDoctorName,
      p_priority: priority,
      p_modality: modality,
    });

    if (!error && data?.success) {
      return data.entry;
    }

    // Fallback direto em clinic_flow
    const updates = {};
    if (action === 'assign') {
      updates.professional = targetDoctorName || '';
      updates.status = 'checked_in';
      updates.current_stage = 'ready_doctor';
    } else if (action === 'release') {
      updates.status = 'checked_in';
      updates.current_stage = 'ready_doctor';
    } else if (action === 'enqueue') {
      updates.status = 'checked_in';
      updates.current_stage = 'ready_doctor';
    }

    const { data: fallbackRow, error: fbErr } = await supabase
      .from('clinic_flow')
      .update(updates)
      .eq('id', flowId)
      .select()
      .maybeSingle();

    if (fbErr) throw fbErr;
    return fallbackRow;
  },
};

