-- ============================================================================
-- Migration: Business Doctte Operational Access, Permissions & Safe RPCs
-- Applied cleanly across sub-migrations 20261202000001..20261202000004.
-- Preserves single-policy-per-command RLS (via ALTER POLICY + CREATE POLICY)
-- and isolates secret columns (clinics pins/keys, marketing tokens, doctor OAuth).
-- ============================================================================

-- 1. Helper: check whether caller is active org owner or business_owner/business_admin
CREATE OR REPLACE FUNCTION public.is_business_org_admin(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    p_business_id IS NOT NULL
    AND (SELECT auth.uid()) IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.business_organizations bo
        WHERE bo.id = p_business_id
          AND bo.owner_user_id = (SELECT auth.uid())
          AND bo.is_active = true
      )
      OR EXISTS (
        SELECT 1
        FROM public.business_members bm
        INNER JOIN public.business_organizations bo ON bo.id = bm.business_id
        WHERE bm.business_id = p_business_id
          AND bm.user_id = (SELECT auth.uid())
          AND bm.is_active = true
          AND bm.business_role IN ('business_owner', 'business_admin')
          AND bo.is_active = true
      )
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_business_org_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_org_admin(uuid) TO authenticated, service_role;

-- 2. Helper: granular check for Business holding access to a linked clinic
CREATE OR REPLACE FUNCTION public.can_business_access_clinic(
  p_clinic_id uuid,
  p_feature text DEFAULT 'analytics',
  p_write boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_feature text := LOWER(COALESCE(NULLIF(TRIM(p_feature), ''), 'analytics'));
BEGIN
  IF p_clinic_id IS NULL OR v_uid IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.business_clinic_assets bca
    INNER JOIN public.business_organizations bo
      ON bo.id = bca.business_id
     AND bo.is_active = true
    LEFT JOIN public.business_members bm
      ON bm.business_id = bo.id
     AND bm.user_id = v_uid
     AND bm.is_active = true
    LEFT JOIN public.business_member_asset_permissions bmap
      ON bmap.business_member_id = bm.id
     AND bmap.clinic_id = bca.clinic_id
    WHERE bca.clinic_id = p_clinic_id
      AND bca.connection_status = 'active'
      AND (bo.owner_user_id = v_uid OR bm.id IS NOT NULL)
      AND (
        CASE
          WHEN v_feature = 'financials'
            THEN bca.access_level IN ('full_management', 'financial_only')
          WHEN v_feature IN ('marketing', 'public_profile', 'leads')
            THEN bca.access_level IN ('full_management', 'marketing_and_leads')
          WHEN v_feature IN ('clinical', 'queue')
            THEN bca.access_level IN ('full_management', 'analytics_only')
          ELSE true
        END
      )
      AND (
        NOT p_write
        OR bca.access_level = 'full_management'
        OR (v_feature IN ('leads', 'marketing', 'public_profile') AND bca.access_level = 'marketing_and_leads')
      )
      AND (
        bo.owner_user_id = v_uid
        OR bm.business_role = 'business_owner'
        OR (
          bm.id IS NOT NULL
          AND (
            NOT p_write
            OR bm.business_role IN ('business_admin', 'call_center_supervisor', 'marketing_manager')
          )
          AND (
            bm.has_all_clinics_access = true
            OR CASE
              WHEN v_feature = 'financials' THEN COALESCE(bmap.can_view_financials, false)
              WHEN v_feature = 'leads' THEN COALESCE(bmap.can_manage_leads_inbox, false)
              WHEN v_feature IN ('marketing', 'public_profile') THEN COALESCE(bmap.can_manage_marketing, false)
              WHEN p_write AND v_feature IN ('clinical', 'queue') THEN COALESCE(bmap.can_manage_leads_inbox, false)
              ELSE COALESCE(bmap.can_view_clinical_kpis, false)
            END
          )
        )
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.can_business_access_clinic(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_business_access_clinic(uuid, text, boolean) TO authenticated, service_role;

-- 3. RPC: safe clinic assets list (omits PINs and Daily/OAuth secrets on clinics)
CREATE OR REPLACE FUNCTION public.get_business_clinic_assets(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_unrestricted boolean := false;
  v_member_id uuid;
  v_result jsonb := '[]'::jsonb;
BEGIN
  IF p_business_id IS NULL OR v_uid IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  IF NOT public.is_business_active_member(p_business_id) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT
    (
      bo.owner_user_id = v_uid
      OR COALESCE(bm.business_role, '') IN ('business_owner', 'business_admin')
      OR COALESCE(bm.has_all_clinics_access, false) = true
    ),
    bm.id
  INTO v_is_unrestricted, v_member_id
  FROM public.business_organizations bo
  LEFT JOIN public.business_members bm
    ON bm.business_id = bo.id
   AND bm.user_id = v_uid
   AND bm.is_active = true
  WHERE bo.id = p_business_id
    AND bo.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', bca.id,
        'business_id', bca.business_id,
        'clinic_id', bca.clinic_id,
        'alias_name', bca.alias_name,
        'region_group', bca.region_group,
        'connection_status', bca.connection_status,
        'access_level', bca.access_level,
        'linked_at', bca.linked_at,
        'use_network_branding', bca.use_network_branding,
        'branding_override_mode', bca.branding_override_mode,
        'billing_management_status', bca.billing_management_status,
        'billing_payer_mode', bca.billing_payer_mode,
        'billing_approved_at', bca.billing_approved_at,
        'pool_fallback_enabled', bca.pool_fallback_enabled,
        'pool_monthly_allowance_brl', bca.pool_monthly_allowance_brl,
        'clinics', CASE
          WHEN c.id IS NULL THEN '{}'::jsonb
          ELSE jsonb_build_object(
            'id', c.id,
            'name', c.name,
            'short_code', c.short_code,
            'phone', c.phone,
            'email', c.email,
            'cnpj', c.cnpj,
            'business_niche', c.business_niche
          )
        END
      )
      ORDER BY bca.linked_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.business_clinic_assets bca
  LEFT JOIN public.clinics c ON c.id = bca.clinic_id
  WHERE bca.business_id = p_business_id
    AND (
      v_is_unrestricted
      OR (
        v_member_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.business_member_asset_permissions bmap
          WHERE bmap.business_member_id = v_member_id
            AND bmap.clinic_id = bca.clinic_id
            AND (
              bmap.can_view_clinical_kpis
              OR bmap.can_view_financials
              OR bmap.can_manage_leads_inbox
              OR bmap.can_manage_marketing
            )
        )
      )
    );

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_business_clinic_assets(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_clinic_assets(uuid) TO authenticated, service_role;

-- 4. RPC: consolidated holding analytics & operational dataset (strips all OAuth/API secrets)
CREATE OR REPLACE FUNCTION public.get_business_multi_clinic_data(
  p_business_id uuid,
  p_clinic_ids uuid[] DEFAULT NULL,
  p_days_back integer DEFAULT 180
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_cutoff_date date;
  v_accessible_ids uuid[] := ARRAY[]::uuid[];
  v_clinical_ids uuid[] := ARRAY[]::uuid[];
  v_financial_ids uuid[] := ARRAY[]::uuid[];
  v_lead_ids uuid[] := ARRAY[]::uuid[];
  v_marketing_ids uuid[] := ARRAY[]::uuid[];
  v_appt_ids uuid[] := ARRAY[]::uuid[];
  v_appointments jsonb := '[]'::jsonb;
  v_transactions jsonb := '[]'::jsonb;
  v_leads jsonb := '[]'::jsonb;
  v_conversations jsonb := '[]'::jsonb;
  v_marketing jsonb := '[]'::jsonb;
  v_queue_entries jsonb := '[]'::jsonb;
  v_professionals jsonb := '[]'::jsonb;
BEGIN
  IF p_business_id IS NULL OR v_uid IS NULL OR NOT public.is_business_active_member(p_business_id) THEN
    RETURN jsonb_build_object(
      'appointments', '[]'::jsonb,
      'transactions', '[]'::jsonb,
      'leads', '[]'::jsonb,
      'conversations', '[]'::jsonb,
      'marketingIntegrations', '[]'::jsonb,
      'queueEntries', '[]'::jsonb,
      'professionals', '[]'::jsonb
    );
  END IF;

  v_cutoff_date := (CURRENT_DATE - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days_back, 180), 730))))::date;

  WITH resolved AS (
    SELECT
      bca.clinic_id,
      bca.access_level,
      (
        bo.owner_user_id = v_uid
        OR COALESCE(bm.business_role, '') = 'business_owner'
        OR COALESCE(bm.has_all_clinics_access, false) = true
      ) AS is_full_member,
      COALESCE(bmap.can_view_clinical_kpis, false) AS flag_clinical,
      COALESCE(bmap.can_view_financials, false) AS flag_financials,
      COALESCE(bmap.can_manage_leads_inbox, false) AS flag_leads,
      COALESCE(bmap.can_manage_marketing, false) AS flag_marketing
    FROM public.business_clinic_assets bca
    INNER JOIN public.business_organizations bo
      ON bo.id = bca.business_id
     AND bo.is_active = true
    LEFT JOIN public.business_members bm
      ON bm.business_id = bo.id
     AND bm.user_id = v_uid
     AND bm.is_active = true
    LEFT JOIN public.business_member_asset_permissions bmap
      ON bmap.business_member_id = bm.id
     AND bmap.clinic_id = bca.clinic_id
    WHERE bca.business_id = p_business_id
      AND bca.connection_status = 'active'
      AND (bo.owner_user_id = v_uid OR bm.id IS NOT NULL)
      AND (
        p_clinic_ids IS NULL
        OR ARRAY_LENGTH(p_clinic_ids, 1) IS NULL
        OR bca.clinic_id = ANY(p_clinic_ids)
      )
  ),
  scoped AS (
    SELECT
      clinic_id,
      (access_level IN ('full_management', 'analytics_only') AND (is_full_member OR flag_clinical)) AS allow_clinical,
      (access_level IN ('full_management', 'financial_only') AND (is_full_member OR flag_financials)) AS allow_financials,
      (access_level IN ('full_management', 'marketing_and_leads') AND (is_full_member OR flag_leads)) AS allow_leads,
      (access_level IN ('full_management', 'marketing_and_leads') AND (is_full_member OR flag_marketing)) AS allow_marketing
    FROM resolved
  )
  SELECT
    COALESCE(ARRAY_AGG(clinic_id) FILTER (WHERE allow_clinical OR allow_financials OR allow_leads OR allow_marketing), ARRAY[]::uuid[]),
    COALESCE(ARRAY_AGG(clinic_id) FILTER (WHERE allow_clinical), ARRAY[]::uuid[]),
    COALESCE(ARRAY_AGG(clinic_id) FILTER (WHERE allow_financials), ARRAY[]::uuid[]),
    COALESCE(ARRAY_AGG(clinic_id) FILTER (WHERE allow_leads), ARRAY[]::uuid[]),
    COALESCE(ARRAY_AGG(clinic_id) FILTER (WHERE allow_marketing), ARRAY[]::uuid[]),
    COALESCE(ARRAY_AGG(clinic_id) FILTER (WHERE allow_clinical OR allow_leads OR allow_marketing), ARRAY[]::uuid[])
  INTO
    v_accessible_ids,
    v_clinical_ids,
    v_financial_ids,
    v_lead_ids,
    v_marketing_ids,
    v_appt_ids
  FROM scoped;

  IF ARRAY_LENGTH(v_appt_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(a)), '[]'::jsonb)
    INTO v_appointments
    FROM (
      SELECT
        ap.id,
        ap.clinic_id,
        ap.appointment_date,
        ap.start_time,
        ap.end_time,
        ap.duration_minutes,
        ap.status,
        ap.patient_id,
        ap.patient_name,
        ap.patient_phone,
        ap.professional_id,
        ap.professional_name,
        ap.procedure_name,
        ap.estimate_id,
        ap.is_return,
        ap.lead_id,
        ap.is_virtual_queue,
        ap.is_telemedicine,
        ap.utm_source,
        ap.utm_medium,
        ap.utm_campaign,
        ap.fbclid,
        ap.gclid,
        ap.ctwa_clid,
        ap.created_at
      FROM public.appointments ap
      WHERE ap.clinic_id = ANY(v_appt_ids)
        AND ap.appointment_date >= v_cutoff_date
      ORDER BY ap.appointment_date DESC, ap.start_time DESC NULLS LAST
      LIMIT 2500
    ) a;
  END IF;

  IF ARRAY_LENGTH(v_financial_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
    INTO v_transactions
    FROM (
      SELECT
        tx.id,
        tx.clinic_id,
        tx.patient_id,
        tx.estimate_id,
        tx.type,
        tx.status,
        tx.amount,
        tx.net_amount,
        tx.fee_amount,
        tx.discount_amount,
        tx.cost_amount,
        tx.category,
        tx.description,
        tx.payment_method,
        tx.due_date,
        tx.paid_date,
        tx.paid_at,
        tx.professional_id,
        tx.professional_name,
        tx.procedure_name,
        tx.commission_percent_snapshot,
        tx.commission_amount,
        tx.repasse_status,
        tx.lead_source,
        tx.created_at
      FROM public.transactions tx
      WHERE tx.clinic_id = ANY(v_financial_ids)
        AND COALESCE(tx.paid_date, tx.due_date, tx.created_at::date) >= v_cutoff_date
      ORDER BY COALESCE(tx.paid_date, tx.due_date, tx.created_at::date) DESC, tx.created_at DESC
      LIMIT 3500
    ) t;
  END IF;

  IF ARRAY_LENGTH(v_lead_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(l)), '[]'::jsonb)
    INTO v_leads
    FROM (
      SELECT
        ld.id,
        ld.clinic_id,
        ld.name,
        ld.phone,
        ld.email,
        ld.status,
        ld.lead_source,
        ld.estimated_value,
        ld.notes,
        ld.converted_patient_id,
        ld.won_at,
        ld.conversation_id,
        ld.created_at,
        ld.updated_at
      FROM public.leads ld
      WHERE ld.clinic_id = ANY(v_lead_ids)
      ORDER BY ld.created_at DESC
      LIMIT 1500
    ) l;

    SELECT COALESCE(jsonb_agg(to_jsonb(cv)), '[]'::jsonb)
    INTO v_conversations
    FROM (
      SELECT
        c.id,
        c.clinic_id,
        c.patient_id,
        c.lead_id,
        c.channel,
        c.external_contact_id,
        c.phone,
        c.contact_name,
        c.status,
        c.priority,
        c.assigned_to,
        c.attended_by,
        c.unread_count,
        c.last_message_at,
        c.last_message_preview,
        c.tags,
        c.ctwa_clid,
        c.ctwa_source_id,
        c.ctwa_headline,
        c.created_at,
        c.updated_at
      FROM public.conversations c
      WHERE c.clinic_id = ANY(v_lead_ids)
      ORDER BY COALESCE(c.last_message_at, c.updated_at, c.created_at) DESC
      LIMIT 500
    ) cv;
  END IF;

  IF ARRAY_LENGTH(v_marketing_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(mk)), '[]'::jsonb)
    INTO v_marketing
    FROM (
      SELECT
        mi.id,
        mi.clinic_id,
        mi.meta_pixel_id,
        mi.meta_ad_account_id,
        mi.meta_enabled,
        mi.meta_test_mode,
        mi.google_tag_id,
        mi.google_customer_id,
        mi.google_conversion_action_id,
        mi.google_enabled,
        mi.events_enabled,
        mi.audience_sync_enabled,
        mi.updated_at
      FROM public.marketing_integrations mi
      WHERE mi.clinic_id = ANY(v_marketing_ids)
      ORDER BY mi.updated_at DESC NULLS LAST
    ) mk;
  END IF;

  IF ARRAY_LENGTH(v_clinical_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(cf)), '[]'::jsonb)
    INTO v_queue_entries
    FROM (
      SELECT
        q.id,
        q.clinic_id,
        q.appointment_id,
        q.patient_id,
        q.patient_name,
        q.procedure_name,
        q.professional,
        q.professional_id,
        q.flow_date,
        q.status,
        q.current_stage,
        q.checked_in_at,
        q.service_started_at,
        q.service_ended_at,
        q.checkout_at,
        q.done_at,
        q.is_telemedicine,
        q.is_virtual_queue,
        q.virtual_queue_modality,
        q.virtual_priority,
        q.satisfaction_score,
        q.created_at
      FROM public.clinic_flow q
      WHERE q.clinic_id = ANY(v_clinical_ids)
        AND COALESCE(q.flow_date, q.created_at::date) >= v_cutoff_date
      ORDER BY q.flow_date DESC NULLS LAST, q.created_at DESC
      LIMIT 1500
    ) cf;
  END IF;

  IF ARRAY_LENGTH(v_accessible_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(pr)), '[]'::jsonb)
    INTO v_professionals
    FROM (
      SELECT
        p.id,
        p.clinic_id,
        p.name,
        p.specialty,
        p.crm,
        p.rqe,
        p.registry_type,
        p.registry_number,
        p.commission_percent,
        p.is_active,
        p.is_virtual_duty_active,
        p.virtual_duty_updated_at
      FROM public.professionals p
      WHERE p.clinic_id = ANY(v_accessible_ids)
        AND p.is_active = true
      ORDER BY p.name ASC
    ) pr;
  END IF;

  RETURN jsonb_build_object(
    'appointments', COALESCE(v_appointments, '[]'::jsonb),
    'transactions', COALESCE(v_transactions, '[]'::jsonb),
    'leads', COALESCE(v_leads, '[]'::jsonb),
    'conversations', COALESCE(v_conversations, '[]'::jsonb),
    'marketingIntegrations', COALESCE(v_marketing, '[]'::jsonb),
    'queueEntries', COALESCE(v_queue_entries, '[]'::jsonb),
    'professionals', COALESCE(v_professionals, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_business_multi_clinic_data(uuid, uuid[], integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_multi_clinic_data(uuid, uuid[], integer) TO authenticated, service_role;

-- 5. RPC: Cross-Clinic Timeline across holding units (LGPD aware for clinical notes)
CREATE OR REPLACE FUNCTION public.get_business_cross_clinic_timeline(
  p_business_id uuid,
  p_patient_cpf text,
  p_clinic_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_cpf_clean text;
  v_clinical_clinics uuid[] := ARRAY[]::uuid[];
  v_share_between_clinics boolean := false;
  v_health_profile_id uuid := NULL;
  v_timeline jsonb := '[]'::jsonb;
BEGIN
  IF p_business_id IS NULL OR v_uid IS NULL OR NOT public.is_business_active_member(p_business_id) THEN
    RETURN '[]'::jsonb;
  END IF;

  v_cpf_clean := REGEXP_REPLACE(COALESCE(p_patient_cpf, ''), '\D', '', 'g');
  IF LENGTH(v_cpf_clean) < 11 THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(ARRAY_AGG(bca.clinic_id), ARRAY[]::uuid[])
  INTO v_clinical_clinics
  FROM public.business_clinic_assets bca
  WHERE bca.business_id = p_business_id
    AND bca.connection_status = 'active'
    AND (
      p_clinic_ids IS NULL
      OR ARRAY_LENGTH(p_clinic_ids, 1) IS NULL
      OR bca.clinic_id = ANY(p_clinic_ids)
    )
    AND public.can_business_access_clinic(bca.clinic_id, 'clinical', false);

  IF ARRAY_LENGTH(v_clinical_clinics, 1) IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT
    uhp.id,
    COALESCE((uhp.data_sharing_preferences->>'share_between_clinics')::boolean, false)
  INTO v_health_profile_id, v_share_between_clinics
  FROM public.user_health_profiles uhp
  WHERE REGEXP_REPLACE(COALESCE(uhp.cpf_normalized, uhp.cpf, ''), '\D', '', 'g') = v_cpf_clean
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(item ORDER BY (item->>'event_date') DESC NULLS LAST),
    '[]'::jsonb
  )
  INTO v_timeline
  FROM (
    SELECT jsonb_build_object(
      'id', 'appt-' || ap.id::text,
      'event_type', CASE WHEN ap.is_telemedicine THEN 'Teleconsulta' ELSE 'Atendimento' END,
      'title', COALESCE(NULLIF(TRIM(ap.procedure_name), ''), CASE WHEN ap.is_telemedicine THEN 'Teleconsulta' ELSE 'Consulta' END),
      'description', COALESCE(NULLIF(TRIM(ap.notes), ''), 'Status: ' || COALESCE(ap.status, 'scheduled')),
      'event_date', COALESCE(ap.appointment_date::timestamptz, ap.created_at),
      'date', ap.appointment_date,
      'clinic_id', ap.clinic_id,
      'clinic_name', COALESCE(bca.alias_name, c.name, 'Unidade'),
      'professional_name', COALESCE(ap.professional_name, pr.name, 'Profissional'),
      'specialty', pr.specialty,
      'status', ap.status
    ) AS item
    FROM public.appointments ap
    INNER JOIN public.clinics c ON c.id = ap.clinic_id
    LEFT JOIN public.business_clinic_assets bca
      ON bca.business_id = p_business_id
     AND bca.clinic_id = ap.clinic_id
    LEFT JOIN public.patients p ON p.id = ap.patient_id
    LEFT JOIN public.professionals pr ON pr.id = ap.professional_id
    WHERE ap.clinic_id = ANY(v_clinical_clinics)
      AND (
        REGEXP_REPLACE(COALESCE(p.cpf_normalized, p.cpf, ''), '\D', '', 'g') = v_cpf_clean
        OR REGEXP_REPLACE(COALESCE(ap.patient_cpf, ''), '\D', '', 'g') = v_cpf_clean
      )

    UNION ALL

    SELECT jsonb_build_object(
      'id', 'evo-' || evo.id::text,
      'event_type', COALESCE(NULLIF(TRIM(evo.type), ''), 'Evolução Clínica'),
      'title', COALESCE(NULLIF(TRIM(evo.type), ''), 'Evolução Clínica'),
      'description', evo.description,
      'event_date', COALESCE(evo.date, mr.created_at),
      'date', COALESCE(evo.date, mr.created_at),
      'clinic_id', mr.clinic_id,
      'clinic_name', COALESCE(bca.alias_name, c.name, 'Unidade'),
      'professional_name', COALESCE(evo.professional, pr.name, 'Profissional'),
      'specialty', COALESCE(evo.specialty, pr.specialty),
      'status', 'shared'
    ) AS item
    FROM public.medical_record_evolutions evo
    INNER JOIN public.medical_records mr ON mr.id = evo.medical_record_id
    INNER JOIN public.patients p ON p.id = mr.patient_id
    INNER JOIN public.clinics c ON c.id = mr.clinic_id
    LEFT JOIN public.business_clinic_assets bca
      ON bca.business_id = p_business_id
     AND bca.clinic_id = mr.clinic_id
    LEFT JOIN public.professionals pr ON pr.id = COALESCE(evo.professional_id, mr.professional_id)
    WHERE mr.clinic_id = ANY(v_clinical_clinics)
      AND COALESCE(evo.is_deleted, false) = false
      AND COALESCE(mr.is_deleted, false) = false
      AND REGEXP_REPLACE(COALESCE(p.cpf_normalized, p.cpf, ''), '\D', '', 'g') = v_cpf_clean
      AND (
        (
          v_share_between_clinics = true
          AND v_health_profile_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.patient_health_links phl
            WHERE phl.health_profile_id = v_health_profile_id
              AND phl.clinic_id = mr.clinic_id
              AND phl.sharing_approved = true
          )
        )
        OR EXISTS (
          SELECT 1
          FROM public.patient_consent_matrix pcm
          WHERE pcm.patient_id = p.id
            AND pcm.clinic_id = mr.clinic_id
            AND pcm.revoked_at IS NULL
        )
      )
  ) events;

  RETURN COALESCE(v_timeline, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_business_cross_clinic_timeline(uuid, text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_cross_clinic_timeline(uuid, text, uuid[]) TO authenticated, service_role;

-- 6. Supporting indexes for RLS and Business lookups
CREATE INDEX IF NOT EXISTS idx_bca_clinic_active_lookup
  ON public.business_clinic_assets (clinic_id, business_id)
  WHERE connection_status = 'active';

CREATE INDEX IF NOT EXISTS idx_business_members_active_lookup
  ON public.business_members (user_id, business_id)
  WHERE is_active = true;

-- 7. Unified RLS policies via ALTER POLICY + CREATE POLICY
ALTER POLICY appointments_member_access ON public.appointments
  USING (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'clinical', false)
    OR public.can_business_access_clinic(clinic_id, 'leads', false)
  )
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'clinical', true)
    OR public.can_business_access_clinic(clinic_id, 'leads', true)
  );

ALTER POLICY leads_member_access ON public.leads
  USING (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'leads', false)
  )
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'leads', true)
  );

ALTER POLICY clinic_flow_member_access ON public.clinic_flow
  USING (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'queue', false)
  )
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'queue', true)
  );

ALTER POLICY patients_member_access ON public.patients
  USING (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'clinical', false)
  )
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'leads', true)
  );

ALTER POLICY pcm_clinic_access ON public.patient_consent_matrix
  USING (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'clinical', false)
  )
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'clinical', true)
  );

ALTER POLICY conversations_clinic_isolation ON public.conversations
  USING (
    (clinic_id IN (
      SELECT cm.clinic_id
      FROM public.clinic_members cm
      WHERE cm.user_id = (SELECT auth.uid())
        AND cm.is_active = true
    ))
    OR public.can_business_access_clinic(clinic_id, 'leads', false)
  )
  WITH CHECK (
    (clinic_id IN (
      SELECT cm.clinic_id
      FROM public.clinic_members cm
      WHERE cm.user_id = (SELECT auth.uid())
        AND cm.is_active = true
    ))
    OR public.can_business_access_clinic(clinic_id, 'leads', true)
  );

ALTER POLICY messages_clinic_isolation ON public.messages
  USING (
    (clinic_id IN (
      SELECT cm.clinic_id
      FROM public.clinic_members cm
      WHERE cm.user_id = (SELECT auth.uid())
        AND cm.is_active = true
    ))
    OR public.can_business_access_clinic(clinic_id, 'leads', false)
  )
  WITH CHECK (
    (clinic_id IN (
      SELECT cm.clinic_id
      FROM public.clinic_members cm
      WHERE cm.user_id = (SELECT auth.uid())
        AND cm.is_active = true
    ))
    OR public.can_business_access_clinic(clinic_id, 'leads', true)
  );

ALTER POLICY public_read_published_clinic_profiles ON public.clinic_public_profiles
  USING (
    ((is_public = true) AND (status = 'published'::text))
    OR public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'public_profile', false)
  );

ALTER POLICY members_insert_clinic_public_profiles ON public.clinic_public_profiles
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'public_profile', true)
  );

ALTER POLICY members_update_clinic_public_profiles ON public.clinic_public_profiles
  USING (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'public_profile', true)
  )
  WITH CHECK (
    public.is_clinic_member(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'public_profile', true)
  );

ALTER POLICY business_clinic_assets_select ON public.business_clinic_assets
  USING (
    public.is_business_active_member(business_id)
    OR public.is_crm_clinic_admin(clinic_id)
  );

ALTER POLICY business_clinic_assets_insert ON public.business_clinic_assets
  WITH CHECK (public.is_business_org_admin(business_id));

ALTER POLICY business_clinic_assets_update ON public.business_clinic_assets
  USING (public.is_business_org_admin(business_id))
  WITH CHECK (public.is_business_org_admin(business_id));

ALTER POLICY business_clinic_assets_delete ON public.business_clinic_assets
  USING (public.is_business_org_admin(business_id));

ALTER POLICY business_members_user_select ON public.business_members
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_business_active_member(business_id)
  );

ALTER POLICY business_members_admin_insert ON public.business_members
  WITH CHECK (
    public.is_business_org_admin(business_id)
    OR (
      user_id = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1
        FROM public.business_organizations bo
        WHERE bo.id = business_id
          AND bo.owner_user_id = (SELECT auth.uid())
      )
    )
  );

ALTER POLICY business_members_admin_update ON public.business_members
  USING (public.is_business_org_admin(business_id))
  WITH CHECK (public.is_business_org_admin(business_id));

ALTER POLICY business_members_admin_delete ON public.business_members
  USING (
    public.is_business_org_admin(business_id)
    AND business_role <> 'business_owner'
  );

ALTER POLICY business_member_asset_permissions_select ON public.business_member_asset_permissions
  USING (
    EXISTS (
      SELECT 1
      FROM public.business_members bm
      WHERE bm.id = business_member_id
        AND (bm.user_id = (SELECT auth.uid()) OR public.is_business_org_admin(bm.business_id))
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'business_member_asset_permissions'
      AND policyname = 'business_member_asset_permissions_insert'
  ) THEN
    CREATE POLICY business_member_asset_permissions_insert
      ON public.business_member_asset_permissions
      FOR INSERT TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM public.business_members bm
          WHERE bm.id = business_member_id
            AND public.is_business_org_admin(bm.business_id)
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'business_member_asset_permissions'
      AND policyname = 'business_member_asset_permissions_update'
  ) THEN
    CREATE POLICY business_member_asset_permissions_update
      ON public.business_member_asset_permissions
      FOR UPDATE TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.business_members bm
          WHERE bm.id = business_member_id
            AND public.is_business_org_admin(bm.business_id)
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM public.business_members bm
          WHERE bm.id = business_member_id
            AND public.is_business_org_admin(bm.business_id)
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'business_member_asset_permissions'
      AND policyname = 'business_member_asset_permissions_delete'
  ) THEN
    CREATE POLICY business_member_asset_permissions_delete
      ON public.business_member_asset_permissions
      FOR DELETE TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.business_members bm
          WHERE bm.id = business_member_id
            AND public.is_business_org_admin(bm.business_id)
        )
      );
  END IF;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_clinic_assets TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_members TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_member_asset_permissions TO authenticated, service_role;
