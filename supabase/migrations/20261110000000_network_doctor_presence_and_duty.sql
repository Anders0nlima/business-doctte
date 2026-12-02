-- ============================================================================
-- MIGRATION: GESTÃO DE PRESENÇA (ONLINE/OFFLINE) E PLANTÃO MÉDICO NA REDE
-- Arquivo: supabase/migrations/20261110000000_network_doctor_presence_and_duty.sql
-- ============================================================================

-- 1. Colunas de controle de plantão em professionals e professional_profiles
ALTER TABLE public.professionals
  ADD COLUMN IF NOT EXISTS is_virtual_duty_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS virtual_duty_updated_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.professional_profiles
  ADD COLUMN IF NOT EXISTS is_virtual_duty_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS virtual_duty_updated_at TIMESTAMPTZ DEFAULT now();

-- 2. RPC: Médico ativa/pausa seu status de plantão para a Fila Virtual da Rede
CREATE OR REPLACE FUNCTION public.set_doctor_virtual_duty(
  p_is_active BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_count INT := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  UPDATE public.professionals
  SET
    is_virtual_duty_active = p_is_active,
    virtual_duty_updated_at = now()
  WHERE user_id = v_user_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  UPDATE public.professional_profiles
  SET
    is_virtual_duty_active = p_is_active,
    virtual_duty_updated_at = now()
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'is_virtual_duty_active', p_is_active,
    'updated_count', v_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_doctor_virtual_duty(BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_doctor_virtual_duty(BOOLEAN) TO service_role;

-- 3. Atualizar get_network_virtual_queue para incorporar presença real e plantão
CREATE OR REPLACE FUNCTION public.get_network_virtual_queue(
  p_clinic_id UUID DEFAULT NULL,
  p_business_id UUID DEFAULT NULL,
  p_clinic_ids UUID[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_today DATE := CURRENT_DATE;
  v_target_clinics UUID[];
  v_entries JSONB := '[]'::jsonb;
  v_doctors JSONB := '[]'::jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.', 'entries', '[]'::jsonb, 'doctors', '[]'::jsonb);
  END IF;

  -- Resolver clínicas do escopo
  SELECT ARRAY_AGG( DISTINCT cid )
  INTO v_target_clinics
  FROM (
    SELECT public.get_connected_network_clinic_ids(p_clinic_id, p_business_id) AS cid
  ) sub
  WHERE cid IS NOT NULL
    AND (p_clinic_ids IS NULL OR ARRAY_LENGTH(p_clinic_ids, 1) IS NULL OR cid = ANY(p_clinic_ids));

  IF v_target_clinics IS NULL OR ARRAY_LENGTH(v_target_clinics, 1) IS NULL THEN
    RETURN jsonb_build_object('success', true, 'entries', '[]'::jsonb, 'doctors', '[]'::jsonb, 'clinic_ids', '[]'::jsonb);
  END IF;

  -- 1. Garantir que agendamentos de teleconsulta de hoje nas clínicas da rede existam no clinic_flow
  INSERT INTO public.clinic_flow (
    clinic_id,
    appointment_id,
    patient_id,
    patient_name,
    procedure_name,
    professional,
    flow_date,
    status,
    is_telemedicine,
    daily_room_url,
    is_virtual_queue,
    virtual_queue_modality,
    target_network_user_id
  )
  SELECT
    a.clinic_id,
    a.id,
    a.patient_id,
    COALESCE(p.name, 'Paciente'),
    COALESCE(a.procedure_name, 'Teleconsulta'),
    COALESCE(prof.name, ''),
    v_today,
    CASE WHEN a.status = 'completed' THEN 'done' WHEN a.status = 'checked_in' THEN 'checked_in' ELSE 'expected' END,
    true,
    COALESCE(a.daily_room_url, 'https://doctte.daily.co/consult-' || a.id::text),
    COALESCE(a.is_virtual_queue, true),
    COALESCE(a.virtual_queue_modality, 'remote_direct'),
    a.target_network_user_id
  FROM public.appointments a
  LEFT JOIN public.patients p ON p.id = a.patient_id
  LEFT JOIN public.professionals prof ON prof.id = a.professional_id
  WHERE a.clinic_id = ANY(v_target_clinics)
    AND a.appointment_date = v_today
    AND (a.is_telemedicine = true OR a.is_virtual_queue = true)
    AND a.status NOT IN ('cancelled', 'no_show')
    AND NOT EXISTS (
      SELECT 1 FROM public.clinic_flow cf
      WHERE cf.clinic_id = a.clinic_id
        AND cf.flow_date = v_today
        AND cf.appointment_id = a.id
    );

  -- 2. Consultar todas as entradas virtuais / telemedicina de hoje nas clínicas da rede
  SELECT COALESCE(jsonb_agg(row_to_json(q)::jsonb), '[]'::jsonb)
  INTO v_entries
  FROM (
    SELECT
      cf.id,
      cf.clinic_id,
      COALESCE(bca.alias_name, c.name, 'Unidade') AS clinic_name,
      bca.region_group,
      COALESCE(c.business_niche, 'medico') AS clinic_niche,
      cf.appointment_id,
      cf.patient_id,
      cf.patient_name,
      p.phone AS patient_phone,
      p.birth_date AS patient_birth_date,
      p.cpf AS patient_cpf,
      cf.procedure_name,
      cf.professional,
      a.professional_id,
      COALESCE(a.is_any_professional, true) AS is_any_professional,
      cf.flow_date,
      cf.status,
      cf.current_stage,
      cf.checked_in_at,
      cf.stage_started_at,
      cf.service_started_at,
      cf.service_ended_at,
      cf.checkout_at,
      cf.done_at,
      COALESCE(cf.is_telemedicine, a.is_telemedicine, false) AS is_telemedicine,
      COALESCE(cf.is_virtual_queue, a.is_virtual_queue, false) AS is_virtual_queue,
      COALESCE(cf.virtual_queue_modality, a.virtual_queue_modality, 'remote_direct') AS virtual_queue_modality,
      COALESCE(cf.virtual_priority, 'normal') AS virtual_priority,
      COALESCE(cf.daily_room_url, a.daily_room_url, 'https://doctte.daily.co/consult-' || COALESCE(cf.appointment_id, cf.id)::text) AS daily_room_url,
      cf.target_network_user_id,
      cf.target_network_doctor_name,
      cf.claimed_by_user_id,
      cf.claimed_from_clinic_id,
      COALESCE(cf.executor_name, cf.pre_checklist->>'executor_name') AS executor_name,
      cf.patient_connected_at,
      cf.pre_checklist,
      cf.notes,
      a.start_time AS scheduled_time,
      0::numeric AS appointment_value
    FROM public.clinic_flow cf
    INNER JOIN public.clinics c ON c.id = cf.clinic_id
    LEFT JOIN LATERAL (
      SELECT asset.alias_name, asset.region_group
      FROM public.business_clinic_assets asset
      WHERE asset.clinic_id = cf.clinic_id
        AND asset.connection_status = 'active'
      ORDER BY asset.linked_at DESC
      LIMIT 1
    ) bca ON true
    LEFT JOIN public.appointments a ON a.id = cf.appointment_id
    LEFT JOIN public.patients p ON p.id = cf.patient_id
    WHERE cf.clinic_id = ANY(v_target_clinics)
      AND cf.flow_date = v_today
      AND (
        cf.is_virtual_queue = true
        OR cf.is_telemedicine = true
        OR a.is_telemedicine = true
        OR a.is_virtual_queue = true
      )
    ORDER BY
      CASE WHEN COALESCE(cf.virtual_priority, 'normal') = 'urgent' THEN 0 ELSE 1 END,
      COALESCE(cf.stage_started_at, cf.checked_in_at, cf.created_at) ASC
  ) q;

  -- 3. Consultar todos os médicos / profissionais da rede e seu status em tempo real com presença e plantão
  SELECT COALESCE(jsonb_agg(row_to_json(d)::jsonb), '[]'::jsonb)
  INTO v_doctors
  FROM (
    WITH network_profs AS (
      SELECT DISTINCT ON (COALESCE(p.user_id::text, LOWER(TRIM(p.name))))
        p.id AS professional_id,
        p.user_id,
        p.clinic_id AS home_clinic_id,
        COALESCE(bca.alias_name, c.name, 'Base Digital') AS home_clinic_name,
        COALESCE(pp.full_name, p.name) AS name,
        COALESCE(pp.crm, p.crm) AS crm,
        COALESCE(pp.specialty, p.specialty, 'Clínica Médica') AS specialty,
        pp.doctte_id,
        COALESCE(p.is_virtual_duty_active, pp.is_virtual_duty_active, true) AS is_virtual_duty_active
      FROM public.professionals p
      INNER JOIN public.clinics c ON c.id = p.clinic_id
      LEFT JOIN public.professional_profiles pp ON pp.user_id = p.user_id
      LEFT JOIN LATERAL (
        SELECT asset.alias_name
        FROM public.business_clinic_assets asset
        WHERE asset.clinic_id = p.clinic_id
          AND asset.connection_status = 'active'
        LIMIT 1
      ) bca ON true
      WHERE p.clinic_id = ANY(v_target_clinics)
        AND p.is_active = true
      ORDER BY COALESCE(p.user_id::text, LOWER(TRIM(p.name))), p.user_id NULLS LAST
    )
    SELECT
      np.professional_id,
      np.user_id,
      np.home_clinic_id,
      np.home_clinic_name,
      np.name,
      np.crm,
      np.specialty,
      np.doctte_id,
      np.is_virtual_duty_active,
      member_seen.last_seen_at,
      (member_seen.last_seen_at IS NOT NULL AND member_seen.last_seen_at >= (now() - interval '15 minutes')) AS is_online,
      active_srv.id AS active_flow_id,
      active_srv.patient_name AS active_patient_name,
      active_srv.clinic_id AS active_patient_clinic_id,
      active_srv.is_telemedicine AS active_is_telemedicine,
      active_srv.service_started_at AS active_started_at,
      CASE
        -- 1. Em atendimento ativo no momento
        WHEN active_srv.id IS NOT NULL AND active_srv.is_telemedicine = true THEN 'in_virtual_call'
        WHEN active_srv.id IS NOT NULL THEN 'in_local_service'
        -- 2. Offline: Sem atividade recente no CRM (últimos 15 minutos) ou sem usuário vinculado
        WHEN member_seen.last_seen_at IS NULL OR member_seen.last_seen_at < (now() - interval '15 minutes') THEN 'offline'
        -- 3. Online mas pausou o plantão voluntariamente
        WHEN np.is_virtual_duty_active = false THEN 'paused'
        -- 4. Online, de plantão e livre para receber chamadas da rede
        ELSE 'available'
      END AS live_status,
      COALESCE(done_counts.virtual_done_today, 0) AS virtual_done_today,
      COALESCE(done_counts.local_done_today, 0) AS local_done_today
    FROM network_profs np
    -- Buscar última presença registrada do usuário
    LEFT JOIN LATERAL (
      SELECT MAX(cm.last_seen_at) AS last_seen_at
      FROM public.clinic_members cm
      WHERE np.user_id IS NOT NULL AND cm.user_id = np.user_id
    ) member_seen ON true
    -- Atendimento ativo neste momento
    LEFT JOIN LATERAL (
      SELECT cf.id, cf.patient_name, cf.clinic_id, COALESCE(cf.is_telemedicine, cf.is_virtual_queue, false) AS is_telemedicine, cf.service_started_at
      FROM public.clinic_flow cf
      WHERE cf.clinic_id = ANY(v_target_clinics)
        AND cf.flow_date = v_today
        AND cf.status = 'in_service'
        AND (
          (np.user_id IS NOT NULL AND cf.claimed_by_user_id = np.user_id)
          OR LOWER(TRIM(COALESCE(cf.executor_name, cf.pre_checklist->>'executor_name', cf.professional, ''))) = LOWER(TRIM(np.name))
        )
      ORDER BY cf.service_started_at DESC NULLS LAST
      LIMIT 1
    ) active_srv ON true
    -- Total de consultas concluídas hoje
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (WHERE COALESCE(cf2.is_telemedicine, cf2.is_virtual_queue, false) = true) AS virtual_done_today,
        COUNT(*) FILTER (WHERE COALESCE(cf2.is_telemedicine, cf2.is_virtual_queue, false) = false) AS local_done_today
      FROM public.clinic_flow cf2
      WHERE cf2.clinic_id = ANY(v_target_clinics)
        AND cf2.flow_date = v_today
        AND cf2.status IN ('done', 'checkout', 'post_care', 'completed')
        AND (
          (np.user_id IS NOT NULL AND cf2.claimed_by_user_id = np.user_id)
          OR LOWER(TRIM(COALESCE(cf2.executor_name, cf2.pre_checklist->>'executor_name', cf2.professional, ''))) = LOWER(TRIM(np.name))
        )
    ) done_counts ON true
  ) d;

  RETURN jsonb_build_object(
    'success', true,
    'entries', v_entries,
    'doctors', v_doctors,
    'clinic_ids', to_jsonb(v_target_clinics)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_network_virtual_queue(UUID, UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_network_virtual_queue(UUID, UUID, UUID[]) TO service_role;

