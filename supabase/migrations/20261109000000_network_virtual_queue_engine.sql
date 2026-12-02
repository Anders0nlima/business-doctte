-- ============================================================================
-- MIGRATION: MOTOR DE FILA VIRTUAL MULTI-CLÍNICA (BUSINESS DOCTTE + CRM DOCTTE)
-- Arquivo: supabase/migrations/20261109000000_network_virtual_queue_engine.sql
-- Descrição:
--   1. Adiciona colunas de fila virtual compartilhada em `clinic_flow` e `appointments`.
--   2. Cria função `get_connected_network_clinic_ids` para resolver as clínicas
--      ativas da mesma Holding / Portfólio (`business_organizations`).
--   3. Cria RPCs SECURITY DEFINER para operação Cross-Clinic segura:
--      - `get_network_virtual_queue`: Lista fila virtual e status dos médicos da rede.
--      - `claim_virtual_queue_entry`: Travamento atômico anti-colisão (Pool Aberto).
--      - `enqueue_patient_to_virtual_queue`: Envia paciente (Híbrido ou Remoto) para o pool.
--      - `dispatch_virtual_queue_entry`: Roteamento/priorização pela Torre Business Doctte.
--      - `complete_virtual_queue_entry`: Finalização cross-clinic e evolução segura.
-- ============================================================================

BEGIN;

-- 1. Colunas de Fila Virtual na tabela `clinic_flow`
ALTER TABLE public.clinic_flow
  ADD COLUMN IF NOT EXISTS is_telemedicine BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS daily_room_url TEXT,
  ADD COLUMN IF NOT EXISTS is_virtual_queue BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS virtual_queue_modality TEXT DEFAULT 'remote_direct',
  ADD COLUMN IF NOT EXISTS target_network_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_network_doctor_name TEXT,
  ADD COLUMN IF NOT EXISTS claimed_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS claimed_from_clinic_id UUID REFERENCES public.clinics(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS virtual_priority TEXT DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS executor_name TEXT,
  ADD COLUMN IF NOT EXISTS patient_connected_at TIMESTAMPTZ;

-- 2. Colunas de Fila Virtual na tabela `appointments`
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS is_virtual_queue BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS virtual_queue_modality TEXT DEFAULT 'remote_direct',
  ADD COLUMN IF NOT EXISTS target_network_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. Índices de performance para busca em tempo real da Fila Virtual
CREATE INDEX IF NOT EXISTS idx_clinic_flow_virtual_queue
  ON public.clinic_flow (flow_date, clinic_id, is_virtual_queue, status);

CREATE INDEX IF NOT EXISTS idx_clinic_flow_telemedicine_date
  ON public.clinic_flow (flow_date, clinic_id, is_telemedicine, status);

-- ============================================================================
-- 4. FUNÇÃO AUXILIAR: Resolver todas as clínicas ativas da mesma rede/holding
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_connected_network_clinic_ids(
  p_clinic_id UUID DEFAULT NULL,
  p_business_id UUID DEFAULT NULL
)
RETURNS SETOF UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  -- Caso 1: p_business_id explícito informado (ex: Torre de Controle no Business Doctte)
  IF p_business_id IS NOT NULL THEN
    RETURN QUERY
    SELECT DISTINCT bca.clinic_id
    FROM public.business_clinic_assets bca
    WHERE bca.business_id = p_business_id
      AND bca.connection_status = 'active'
      AND (
        EXISTS (
          SELECT 1 FROM public.business_members bm
          WHERE bm.business_id = p_business_id
            AND bm.user_id = v_user_id
            AND bm.is_active = true
        )
        OR EXISTS (
          SELECT 1 FROM public.business_organizations bo
          WHERE bo.id = p_business_id
            AND bo.owner_user_id = v_user_id
        )
      );
    RETURN;
  END IF;

  -- Caso 2: Descobrir todas as holdings (business_id) às quais a clínica atual OU o médico pertence
  RETURN QUERY
  WITH user_linked_businesses AS (
    -- Holdings onde a clínica atual está ativa
    SELECT bca.business_id
    FROM public.business_clinic_assets bca
    WHERE p_clinic_id IS NOT NULL
      AND bca.clinic_id = p_clinic_id
      AND bca.connection_status = 'active'
    UNION
    -- Holdings onde o usuário logado é membro corporativo
    SELECT bm.business_id
    FROM public.business_members bm
    WHERE bm.user_id = v_user_id
      AND bm.is_active = true
    UNION
    -- Holdings onde o usuário logado é dono
    SELECT bo.id AS business_id
    FROM public.business_organizations bo
    WHERE bo.owner_user_id = v_user_id
    UNION
    -- Holdings que contêm qualquer clínica da qual o usuário logado é membro ativo no CRM
    SELECT bca2.business_id
    FROM public.business_clinic_assets bca2
    INNER JOIN public.clinic_members cm ON cm.clinic_id = bca2.clinic_id
    WHERE cm.user_id = v_user_id
      AND cm.is_active = true
      AND bca2.connection_status = 'active'
  )
  SELECT DISTINCT asset.clinic_id
  FROM public.business_clinic_assets asset
  INNER JOIN user_linked_businesses ulb ON ulb.business_id = asset.business_id
  WHERE asset.connection_status = 'active'
  UNION
  SELECT p_clinic_id WHERE p_clinic_id IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_connected_network_clinic_ids(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_connected_network_clinic_ids(UUID, UUID) TO service_role;

-- ============================================================================
-- 5. RPC: OBTER FILA VIRTUAL DA REDE + STATUS DOS PROFISSIONAIS DO POOL
-- ============================================================================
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

  -- 3. Consultar todos os médicos / profissionais da rede e seu status em tempo real hoje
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
        pp.doctte_id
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
      active_srv.id AS active_flow_id,
      active_srv.patient_name AS active_patient_name,
      active_srv.clinic_id AS active_patient_clinic_id,
      active_srv.is_telemedicine AS active_is_telemedicine,
      active_srv.service_started_at AS active_started_at,
      CASE
        WHEN active_srv.id IS NOT NULL AND active_srv.is_telemedicine = true THEN 'in_virtual_call'
        WHEN active_srv.id IS NOT NULL THEN 'in_local_service'
        ELSE 'available'
      END AS live_status,
      COALESCE(done_counts.virtual_done_today, 0) AS virtual_done_today,
      COALESCE(done_counts.local_done_today, 0) AS local_done_today
    FROM network_profs np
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

-- ============================================================================
-- 6. RPC: TRAVAMENTO ATÔMICO (CLAIM) DE PACIENTE DA FILA VIRTUAL PELO MÉDICO
-- ============================================================================
CREATE OR REPLACE FUNCTION public.claim_virtual_queue_entry(
  p_flow_id UUID,
  p_claiming_clinic_id UUID DEFAULT NULL,
  p_doctor_name TEXT DEFAULT NULL,
  p_doctor_crm TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_flow public.clinic_flow%ROWTYPE;
  v_patient public.patients%ROWTYPE;
  v_doc_name TEXT;
  v_room_url TEXT;
  v_allowed_clinics UUID[];
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  SELECT ARRAY_AGG(cid) INTO v_allowed_clinics
  FROM (SELECT public.get_connected_network_clinic_ids(p_claiming_clinic_id, NULL) AS cid) sub;

  -- Lock atômico da linha para evitar que 2 médicos puxem o mesmo paciente simultaneamente
  SELECT * INTO v_flow
  FROM public.clinic_flow
  WHERE id = p_flow_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Atendimento não encontrado na fila virtual.');
  END IF;

  IF v_allowed_clinics IS NULL OR NOT (v_flow.clinic_id = ANY(v_allowed_clinics)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Esta clínica não pertence à sua rede compartilhada.');
  END IF;

  -- Verificar se já foi assumido por outro médico
  IF v_flow.status = 'in_service'
     AND v_flow.claimed_by_user_id IS NOT NULL
     AND v_flow.claimed_by_user_id <> v_user_id THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'already_claimed',
      'error', 'Este paciente acabou de ser assumido por ' || COALESCE(v_flow.executor_name, 'outro médico da rede') || '.'
    );
  END IF;

  v_doc_name := COALESCE(
    NULLIF(TRIM(p_doctor_name), ''),
    (SELECT full_name FROM public.professional_profiles WHERE user_id = v_user_id LIMIT 1),
    'Médico da Rede'
  );

  v_room_url := COALESCE(
    NULLIF(TRIM(v_flow.daily_room_url), ''),
    'https://doctte.daily.co/consult-' || COALESCE(v_flow.appointment_id, v_flow.id)::text
  );

  UPDATE public.clinic_flow
  SET
    status = 'in_service',
    current_stage = 'consultation',
    service_started_at = COALESCE(service_started_at, now()),
    stage_started_at = now(),
    is_telemedicine = true,
    is_virtual_queue = true,
    daily_room_url = v_room_url,
    claimed_by_user_id = v_user_id,
    claimed_from_clinic_id = COALESCE(p_claiming_clinic_id, v_flow.clinic_id),
    executor_name = v_doc_name,
    professional = v_doc_name,
    pre_checklist = jsonb_set(
      COALESCE(pre_checklist, '{}'::jsonb),
      '{executor_name}',
      to_jsonb(v_doc_name)
    )
  WHERE id = p_flow_id
  RETURNING * INTO v_flow;

  -- Sincronizar daily_room_url e is_telemedicine no agendamento se houver
  IF v_flow.appointment_id IS NOT NULL THEN
    UPDATE public.appointments
    SET
      is_telemedicine = true,
      daily_room_url = v_room_url
    WHERE id = v_flow.appointment_id;
  END IF;

  IF v_flow.patient_id IS NOT NULL THEN
    SELECT * INTO v_patient FROM public.patients WHERE id = v_flow.patient_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'entry', row_to_json(v_flow)::jsonb,
    'patient', CASE WHEN v_patient.id IS NOT NULL THEN row_to_json(v_patient)::jsonb ELSE NULL END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_virtual_queue_entry(UUID, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_virtual_queue_entry(UUID, UUID, TEXT, TEXT) TO service_role;

-- ============================================================================
-- 7. RPC: ENVIAR PACIENTE PARA A FILA VIRTUAL DA REDE (RECEPÇÃO / SALA TÉCNICA)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.enqueue_patient_to_virtual_queue(
  p_flow_id UUID,
  p_modality TEXT DEFAULT 'hybrid_unit', -- 'hybrid_unit' | 'remote_direct'
  p_priority TEXT DEFAULT 'normal',      -- 'normal' | 'urgent'
  p_target_user_id UUID DEFAULT NULL,
  p_target_doctor_name TEXT DEFAULT NULL,
  p_triage_summary TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_flow public.clinic_flow%ROWTYPE;
  v_room_url TEXT;
  v_checklist JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Não autenticado.');
  END IF;

  SELECT * INTO v_flow FROM public.clinic_flow WHERE id = p_flow_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Registro de fluxo não encontrado.');
  END IF;

  v_room_url := COALESCE(
    NULLIF(TRIM(v_flow.daily_room_url), ''),
    'https://doctte.daily.co/consult-' || COALESCE(v_flow.appointment_id, v_flow.id)::text
  );

  v_checklist := COALESCE(v_flow.pre_checklist, '{}'::jsonb);
  IF p_triage_summary IS NOT NULL AND TRIM(p_triage_summary) <> '' THEN
    v_checklist := jsonb_set(v_checklist, '{triage_summary}', to_jsonb(TRIM(p_triage_summary)));
  END IF;

  UPDATE public.clinic_flow
  SET
    is_virtual_queue = true,
    is_telemedicine = true,
    virtual_queue_modality = COALESCE(p_modality, 'hybrid_unit'),
    virtual_priority = COALESCE(p_priority, 'normal'),
    target_network_user_id = p_target_user_id,
    target_network_doctor_name = p_target_doctor_name,
    daily_room_url = v_room_url,
    status = CASE WHEN status = 'expected' THEN 'checked_in' ELSE status END,
    current_stage = 'ready_doctor',
    checked_in_at = COALESCE(checked_in_at, now()),
    stage_started_at = now(),
    claimed_by_user_id = NULL,
    executor_name = NULL,
    pre_checklist = v_checklist
  WHERE id = p_flow_id
  RETURNING * INTO v_flow;

  IF v_flow.appointment_id IS NOT NULL THEN
    UPDATE public.appointments
    SET
      is_telemedicine = true,
      is_virtual_queue = true,
      virtual_queue_modality = COALESCE(p_modality, 'hybrid_unit'),
      daily_room_url = v_room_url,
      status = CASE WHEN status = 'scheduled' THEN 'checked_in' ELSE status END
    WHERE id = v_flow.appointment_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'entry', row_to_json(v_flow)::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.enqueue_patient_to_virtual_queue(UUID, TEXT, TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_patient_to_virtual_queue(UUID, TEXT, TEXT, UUID, TEXT, TEXT) TO service_role;

-- ============================================================================
-- 8. RPC: DESPACHAR / DIRECIONAR / PRIORIZAR PELA TORRE BUSINESS DOCTTE
-- ============================================================================
CREATE OR REPLACE FUNCTION public.dispatch_virtual_queue_entry(
  p_flow_id UUID,
  p_action TEXT, -- 'assign' | 'prioritize' | 'release' | 'enqueue'
  p_target_user_id UUID DEFAULT NULL,
  p_target_doctor_name TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT 'normal',
  p_modality TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_flow public.clinic_flow%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Não autenticado.');
  END IF;

  SELECT * INTO v_flow FROM public.clinic_flow WHERE id = p_flow_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Atendimento não encontrado.');
  END IF;

  IF p_action = 'assign' THEN
    UPDATE public.clinic_flow
    SET
      is_virtual_queue = true,
      is_telemedicine = true,
      target_network_user_id = p_target_user_id,
      target_network_doctor_name = p_target_doctor_name,
      virtual_priority = COALESCE(p_priority, virtual_priority, 'normal'),
      virtual_queue_modality = COALESCE(p_modality, virtual_queue_modality, 'remote_direct'),
      status = CASE WHEN status = 'expected' THEN 'checked_in' ELSE status END,
      current_stage = CASE WHEN status = 'expected' THEN 'ready_doctor' ELSE current_stage END,
      checked_in_at = COALESCE(checked_in_at, now()),
      stage_started_at = COALESCE(stage_started_at, now())
    WHERE id = p_flow_id
    RETURNING * INTO v_flow;

  ELSIF p_action = 'prioritize' THEN
    UPDATE public.clinic_flow
    SET
      virtual_priority = COALESCE(p_priority, 'urgent'),
      is_virtual_queue = true
    WHERE id = p_flow_id
    RETURNING * INTO v_flow;

  ELSIF p_action = 'release' THEN
    UPDATE public.clinic_flow
    SET
      status = 'checked_in',
      current_stage = 'ready_doctor',
      claimed_by_user_id = NULL,
      claimed_from_clinic_id = NULL,
      executor_name = NULL,
      stage_started_at = now(),
      pre_checklist = pre_checklist - 'executor_name'
    WHERE id = p_flow_id
    RETURNING * INTO v_flow;

  ELSIF p_action = 'enqueue' THEN
    UPDATE public.clinic_flow
    SET
      is_virtual_queue = true,
      is_telemedicine = true,
      status = 'checked_in',
      current_stage = 'ready_doctor',
      checked_in_at = COALESCE(checked_in_at, now()),
      stage_started_at = now(),
      virtual_queue_modality = COALESCE(p_modality, virtual_queue_modality, 'remote_direct')
    WHERE id = p_flow_id
    RETURNING * INTO v_flow;

  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Ação de despacho inválida.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'entry', row_to_json(v_flow)::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.dispatch_virtual_queue_entry(UUID, TEXT, UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_virtual_queue_entry(UUID, TEXT, UUID, TEXT, TEXT, TEXT) TO service_role;

-- ============================================================================
-- 9. RPC: FINALIZAR ATENDIMENTO VIRTUAL CROSS-CLINIC COM SEGURANÇA
-- ============================================================================
CREATE OR REPLACE FUNCTION public.complete_virtual_queue_entry(
  p_flow_id UUID,
  p_doctor_name TEXT DEFAULT NULL,
  p_reception_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_flow public.clinic_flow%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Não autenticado.');
  END IF;

  UPDATE public.clinic_flow
  SET
    status = 'checkout',
    current_stage = 'checkout',
    service_ended_at = now(),
    checkout_at = now(),
    stage_started_at = now(),
    executor_name = COALESCE(p_doctor_name, executor_name),
    notes = CASE WHEN p_reception_note IS NOT NULL AND TRIM(p_reception_note) <> '' THEN TRIM(p_reception_note) ELSE notes END
  WHERE id = p_flow_id
  RETURNING * INTO v_flow;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Atendimento não encontrado.');
  END IF;

  IF v_flow.appointment_id IS NOT NULL THEN
    UPDATE public.appointments
    SET status = 'completed'
    WHERE id = v_flow.appointment_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'entry', row_to_json(v_flow)::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.complete_virtual_queue_entry(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_virtual_queue_entry(UUID, TEXT, TEXT) TO service_role;

COMMIT;

