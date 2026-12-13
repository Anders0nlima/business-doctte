-- ============================================================================
-- 20261209000000_cotapubli_integration_core.sql
-- Integração Cotapubli × Doctte Business × Doctte CRM × Doctte App Paciente
-- ============================================================================

-- 1. Ampliar entry_type de business_credit_ledger para suportar créditos de TV Cotapubli
ALTER TABLE public.business_credit_ledger
  DROP CONSTRAINT IF EXISTS business_credit_ledger_entry_type_check;

ALTER TABLE public.business_credit_ledger
  ADD CONSTRAINT business_credit_ledger_entry_type_check
  CHECK (entry_type IN (
    'topup_pix',
    'pool_allocation_to_clinic',
    'usage_pool_debit',
    'refund',
    'manual_adjustment',
    'cotapubli_tv_credit'
  ));

-- 2. Coordenadas aproximadas do paciente em user_health_profiles (calculadas pelo CEP/cidade)
ALTER TABLE public.user_health_profiles
  ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);

CREATE INDEX IF NOT EXISTS idx_user_health_profiles_geo
  ON public.user_health_profiles (latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

-- 3. Configuração Corporativa de Mídia e White-Label Ad-Supported vs. Ad-Free (Doctte Business)
CREATE TABLE IF NOT EXISTS public.business_ad_configs (
  business_id UUID PRIMARY KEY REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  tv_monetization_enabled BOOLEAN NOT NULL DEFAULT false,
  tv_payout_mode TEXT NOT NULL DEFAULT 'pool_credit'
    CHECK (tv_payout_mode IN ('pool_credit', 'bank_payout')),
  tv_credit_bonus_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00
    CHECK (tv_credit_bonus_pct >= 0 AND tv_credit_bonus_pct <= 50),
  revenue_share_clinic_pct NUMERIC(5,2) NOT NULL DEFAULT 80.00
    CHECK (revenue_share_clinic_pct >= 0 AND revenue_share_clinic_pct <= 100),
  blocked_categories TEXT[] NOT NULL DEFAULT '{}',
  patient_app_ad_free BOOLEAN NOT NULL DEFAULT false,
  terms_accepted_at TIMESTAMPTZ,
  terms_accepted_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.business_ad_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Business admins select business_ad_configs" ON public.business_ad_configs;
CREATE POLICY "Business admins select business_ad_configs"
  ON public.business_ad_configs
  FOR SELECT
  TO authenticated
  USING (public.is_business_org_admin(business_id));

DROP POLICY IF EXISTS "Business admins insert business_ad_configs" ON public.business_ad_configs;
CREATE POLICY "Business admins insert business_ad_configs"
  ON public.business_ad_configs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_business_org_admin(business_id));

DROP POLICY IF EXISTS "Business admins update business_ad_configs" ON public.business_ad_configs;
CREATE POLICY "Business admins update business_ad_configs"
  ON public.business_ad_configs
  FOR UPDATE
  TO authenticated
  USING (public.is_business_org_admin(business_id))
  WITH CHECK (public.is_business_org_admin(business_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_ad_configs TO authenticated, service_role;

-- 4. Configuração Local Enxuta no CRM Doctte (Configurações -> Integrações)
CREATE TABLE IF NOT EXISTS public.clinic_ad_settings (
  clinic_id UUID PRIMARY KEY REFERENCES public.clinics(id) ON DELETE CASCADE,
  tv_ads_enabled BOOLEAN NOT NULL DEFAULT true,
  mix_ratio_own_to_ad INTEGER NOT NULL DEFAULT 1
    CHECK (mix_ratio_own_to_ad BETWEEN 1 AND 5),
  allowed_tv_device_ids UUID[] DEFAULT NULL,
  paused_campaign_ids UUID[] NOT NULL DEFAULT '{}',
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.clinic_ad_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clinic admins or business read clinic_ad_settings" ON public.clinic_ad_settings;
CREATE POLICY "Clinic admins or business read clinic_ad_settings"
  ON public.clinic_ad_settings
  FOR SELECT
  TO authenticated
  USING (
    public.is_crm_clinic_admin(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'marketing', false)
  );

DROP POLICY IF EXISTS "Clinic admins or business insert clinic_ad_settings" ON public.clinic_ad_settings;
CREATE POLICY "Clinic admins or business insert clinic_ad_settings"
  ON public.clinic_ad_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_crm_clinic_admin(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'marketing', true)
  );

DROP POLICY IF EXISTS "Clinic admins or business update clinic_ad_settings" ON public.clinic_ad_settings;
CREATE POLICY "Clinic admins or business update clinic_ad_settings"
  ON public.clinic_ad_settings
  FOR UPDATE
  TO authenticated
  USING (
    public.is_crm_clinic_admin(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'marketing', true)
  )
  WITH CHECK (
    public.is_crm_clinic_admin(clinic_id)
    OR public.can_business_access_clinic(clinic_id, 'marketing', true)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clinic_ad_settings TO authenticated, service_role;

-- 5. Cache Operacional de Campanhas Sincronizadas da Cotapubli
CREATE TABLE IF NOT EXISTS public.doctte_ad_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cotapubli_reservation_id UUID NOT NULL UNIQUE,
  cotapubli_asset_id UUID,
  placement_channel TEXT NOT NULL
    CHECK (placement_channel IN (
      'patient_app_home',
      'patient_app_contextual',
      'directory_featured',
      'clinic_tv'
    )),
  contextual_trigger TEXT
    CHECK (contextual_trigger IS NULL OR contextual_trigger IN (
      'pharmacy',
      'optical',
      'lab',
      'plans',
      'general'
    )),
  advertiser_name TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  cta_label TEXT NOT NULL DEFAULT 'Ver benefício',
  image_url TEXT,
  youtube_url TEXT,
  short_code TEXT NOT NULL UNIQUE,
  destination_url TEXT NOT NULL,
  coupon_code TEXT,
  target_city TEXT,
  target_state TEXT,
  target_lat NUMERIC(9,6),
  target_lng NUMERIC(9,6),
  target_radius_km INTEGER NOT NULL DEFAULT 5 CHECK (target_radius_km >= 1 AND target_radius_km <= 200),
  target_specialty TEXT,
  target_clinic_ids UUID[] NOT NULL DEFAULT '{}',
  target_business_id UUID REFERENCES public.business_organizations(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'paused')),
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doctte_ad_campaigns_delivery
  ON public.doctte_ad_campaigns (placement_channel, approval_status, is_active, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS idx_doctte_ad_campaigns_business
  ON public.doctte_ad_campaigns (target_business_id)
  WHERE target_business_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_doctte_ad_campaigns_clinic_ids
  ON public.doctte_ad_campaigns USING GIN (target_clinic_ids);

ALTER TABLE public.doctte_ad_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Business admins read holding campaigns" ON public.doctte_ad_campaigns;
CREATE POLICY "Business admins read holding campaigns"
  ON public.doctte_ad_campaigns
  FOR SELECT
  TO authenticated
  USING (
    (target_business_id IS NOT NULL AND public.is_business_org_admin(target_business_id))
    OR EXISTS (
      SELECT 1
      FROM public.business_clinic_assets bca
      WHERE bca.clinic_id = ANY(doctte_ad_campaigns.target_clinic_ids)
        AND bca.connection_status = 'active'
        AND public.is_business_org_admin(bca.business_id)
    )
    OR EXISTS (
      SELECT 1
      FROM public.clinic_members cm
      WHERE cm.clinic_id = ANY(doctte_ad_campaigns.target_clinic_ids)
        AND cm.user_id = (SELECT auth.uid())
        AND cm.role IN ('owner', 'admin')
        AND cm.is_active = true
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.doctte_ad_campaigns TO authenticated, service_role;

-- 6. Rollup Diário de Eventos de Mídia (Zero PII de pacientes)
CREATE TABLE IF NOT EXISTS public.doctte_ad_events_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.doctte_ad_campaigns(id) ON DELETE CASCADE,
  event_date DATE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date,
  clinic_key UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  clinic_id UUID REFERENCES public.clinics(id) ON DELETE SET NULL,
  channel TEXT NOT NULL,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  qr_scans INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_doctte_ad_events_daily UNIQUE (campaign_id, event_date, clinic_key, channel)
);

CREATE INDEX IF NOT EXISTS idx_doctte_ad_events_daily_date
  ON public.doctte_ad_events_daily (event_date DESC);

CREATE INDEX IF NOT EXISTS idx_doctte_ad_events_daily_clinic
  ON public.doctte_ad_events_daily (clinic_id)
  WHERE clinic_id IS NOT NULL;

ALTER TABLE public.doctte_ad_events_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Business admins read holding ad events" ON public.doctte_ad_events_daily;
CREATE POLICY "Business admins read holding ad events"
  ON public.doctte_ad_events_daily
  FOR SELECT
  TO authenticated
  USING (
    (clinic_id IS NOT NULL AND public.can_business_access_clinic(clinic_id, 'marketing', false))
    OR EXISTS (
      SELECT 1
      FROM public.doctte_ad_campaigns c
      WHERE c.id = doctte_ad_events_daily.campaign_id
        AND c.target_business_id IS NOT NULL
        AND public.is_business_org_admin(c.target_business_id)
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.doctte_ad_events_daily TO authenticated, service_role;

-- 7. Expor patient_app_ad_free no payload público do branding White-Label
CREATE OR REPLACE FUNCTION public.build_public_branding_payload(
  p_business_id uuid,
  p_snapshot jsonb,
  p_version integer,
  p_app_scope text DEFAULT 'crm'::text,
  p_override_mode text DEFAULT 'inherit_with_unit_logo'::text,
  p_hide_crm_billing_ui boolean DEFAULT true,
  p_hide_powered_by_allowed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'is_whitelabel', true,
    'business_id', p_business_id,
    'app_scope', COALESCE(p_app_scope, 'crm'),
    'branding_override_mode', COALESCE(p_override_mode, 'inherit_with_unit_logo'),
    'version', COALESCE(p_version, 1),
    'brand_name', COALESCE(p_snapshot->>'brand_name', 'Business Doctte'),
    'short_name', COALESCE(p_snapshot->>'short_name', 'Doctte'),
    'tagline', p_snapshot->>'tagline',
    'logo_light_url', p_snapshot->>'logo_light_url',
    'logo_dark_url', p_snapshot->>'logo_dark_url',
    'favicon_url', p_snapshot->>'favicon_url',
    'pwa_icon_192_url', p_snapshot->>'pwa_icon_192_url',
    'pwa_icon_512_url', p_snapshot->>'pwa_icon_512_url',
    'color_mode', CASE
      WHEN COALESCE(p_snapshot->>'color_mode', 'single') = 'dual' THEN 'dual'
      ELSE 'single'
    END,
    'primary_color', COALESCE(p_snapshot->>'primary_color', '#0071e3'),
    'secondary_color', COALESCE(p_snapshot->>'secondary_color', '#0f172a'),
    'header_style', COALESCE(p_snapshot->>'header_style', 'brand_solid'),
    'login_bg_mode', COALESCE(p_snapshot->>'login_bg_mode', 'time_of_day'),
    'login_bg_custom_url', p_snapshot->>'login_bg_custom_url',
    'login_hero_title', p_snapshot->>'login_hero_title',
    'login_hero_subtitle', p_snapshot->>'login_hero_subtitle',
    'allow_public_signup', COALESCE((p_snapshot->>'allow_public_signup')::boolean, false),
    'powered_by_visible', CASE
      WHEN p_hide_powered_by_allowed THEN COALESCE((p_snapshot->>'powered_by_visible')::boolean, true)
      ELSE true
    END,
    'support_mode', COALESCE(p_snapshot->>'support_mode', 'doctte'),
    'support_whatsapp', p_snapshot->>'support_whatsapp',
    'support_email', p_snapshot->>'support_email',
    'support_url', p_snapshot->>'support_url',
    'terms_url', p_snapshot->>'terms_url',
    'privacy_url', p_snapshot->>'privacy_url',
    'email_sender_name', p_snapshot->>'email_sender_name',
    'email_reply_to', p_snapshot->>'email_reply_to',
    'pdf_footer_text', p_snapshot->>'pdf_footer_text',
    'hide_crm_billing_ui', COALESCE(p_hide_crm_billing_ui, true),
    'patient_invite_code', NULLIF(TRIM(p_snapshot->>'patient_invite_code'), ''),
    'patient_restrict_directory', COALESCE((p_snapshot->>'patient_restrict_directory')::boolean, true),
    'patient_allow_mode_switch', COALESCE((p_snapshot->>'patient_allow_mode_switch')::boolean, true),
    'patient_app_ad_free', COALESCE((
      SELECT bac.patient_app_ad_free
      FROM public.business_ad_configs bac
      WHERE bac.business_id = p_business_id
    ), false),
    'network_clinic_ids', COALESCE((
      SELECT jsonb_agg(bca.clinic_id)
      FROM public.business_clinic_assets bca
      WHERE bca.business_id = p_business_id
        AND bca.connection_status = 'active'
    ), '[]'::jsonb),
    'crm_origin', (
      SELECT 'https://' || bd_crm.hostname
      FROM public.business_domains bd_crm
      WHERE bd_crm.business_id = p_business_id
        AND bd_crm.app_scope = 'crm'
        AND bd_crm.dns_status = 'active'
      ORDER BY bd_crm.is_primary DESC, bd_crm.created_at ASC
      LIMIT 1
    ),
    'patient_app_origin', (
      SELECT 'https://' || bd_pat.hostname
      FROM public.business_domains bd_pat
      WHERE bd_pat.business_id = p_business_id
        AND bd_pat.app_scope = 'patient_app'
        AND bd_pat.dns_status = 'active'
      ORDER BY bd_pat.is_primary DESC, bd_pat.created_at ASC
      LIMIT 1
    ),
    'business_origin', (
      SELECT 'https://' || bd_biz.hostname
      FROM public.business_domains bd_biz
      WHERE bd_biz.business_id = p_business_id
        AND bd_biz.app_scope = 'business'
        AND bd_biz.dns_status = 'active'
      ORDER BY bd_biz.is_primary DESC, bd_biz.created_at ASC
      LIMIT 1
    )
  );
$function$;

-- 8. RPC de entrega geolocalizada por raio (km) para o App do Paciente (LGPD + White-Label Ad-Free)
CREATE OR REPLACE FUNCTION public.get_patient_contextual_ads(
  p_profile_id UUID DEFAULT NULL,
  p_channel TEXT DEFAULT 'patient_app_home',
  p_contextual_trigger TEXT DEFAULT NULL,
  p_specialty TEXT DEFAULT NULL,
  p_city TEXT DEFAULT NULL,
  p_state TEXT DEFAULT NULL,
  p_business_id UUID DEFAULT NULL,
  p_limit INTEGER DEFAULT 3
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_lat NUMERIC(9,6);
  v_lng NUMERIC(9,6);
  v_city TEXT := translate(lower(trim(COALESCE(p_city, ''))), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
  v_state TEXT := lower(trim(COALESCE(p_state, '')));
  v_biz_id UUID := p_business_id;
  v_ad_free BOOLEAN := false;
  v_safe_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 3), 6));
  v_ads JSONB := '[]'::jsonb;
BEGIN
  IF p_profile_id IS NOT NULL AND v_uid IS NOT NULL THEN
    SELECT
      uhp.latitude,
      uhp.longitude,
      COALESCE(NULLIF(v_city, ''), translate(lower(trim(COALESCE(uhp.address_city, ''))), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')),
      COALESCE(NULLIF(v_state, ''), lower(trim(COALESCE(uhp.address_state, '')))),
      COALESCE(v_biz_id, uhp.whitelabel_business_id)
    INTO v_lat, v_lng, v_city, v_state, v_biz_id
    FROM public.user_health_profiles uhp
    WHERE uhp.id = p_profile_id
      AND uhp.auth_user_id = v_uid
    LIMIT 1;
  END IF;

  IF v_biz_id IS NOT NULL THEN
    SELECT COALESCE(bac.patient_app_ad_free, false)
    INTO v_ad_free
    FROM public.business_ad_configs bac
    JOIN public.business_entitlements be ON be.business_id = bac.business_id
    WHERE bac.business_id = v_biz_id
      AND be.whitelabel_enabled = true
    LIMIT 1;

    IF v_ad_free THEN
      RETURN '[]'::jsonb;
    END IF;
  END IF;

  WITH scored AS (
    SELECT
      c.id,
      c.placement_channel,
      c.contextual_trigger,
      c.advertiser_name,
      c.category,
      c.title,
      c.subtitle,
      c.cta_label,
      c.image_url,
      c.short_code,
      c.coupon_code,
      c.target_city,
      c.target_state,
      c.target_radius_km,
      c.target_specialty,
      c.is_demo,
      CASE
        WHEN v_lat IS NOT NULL AND v_lng IS NOT NULL AND c.target_lat IS NOT NULL AND c.target_lng IS NOT NULL THEN
          ROUND((
            6371 * 2 * ASIN(LEAST(1.0, SQRT(
              POWER(SIN(RADIANS(c.target_lat - v_lat) / 2.0), 2) +
              COS(RADIANS(v_lat)) * COS(RADIANS(c.target_lat)) *
              POWER(SIN(RADIANS(c.target_lng - v_lng) / 2.0), 2)
            )))
          )::numeric, 1)
        ELSE NULL
      END AS distance_km
    FROM public.doctte_ad_campaigns c
    WHERE c.is_active = true
      AND c.approval_status = 'approved'
      AND c.placement_channel = p_channel
      AND c.starts_at <= now()
      AND (c.ends_at IS NULL OR c.ends_at >= now())
      AND (
        p_contextual_trigger IS NULL
        OR c.contextual_trigger IS NULL
        OR c.contextual_trigger = p_contextual_trigger
        OR c.contextual_trigger = 'general'
      )
      AND (
        p_specialty IS NULL
        OR c.target_specialty IS NULL
        OR lower(c.target_specialty) = lower(trim(p_specialty))
      )
  )
  SELECT COALESCE(jsonb_agg(row_to_json(filtered)::jsonb), '[]'::jsonb)
  INTO v_ads
  FROM (
    SELECT
      id,
      placement_channel,
      contextual_trigger,
      advertiser_name,
      category,
      title,
      subtitle,
      cta_label,
      image_url,
      short_code,
      coupon_code,
      target_city,
      target_state,
      distance_km,
      is_demo
    FROM scored
    WHERE
      (
        distance_km IS NOT NULL AND distance_km <= COALESCE(target_radius_km, 5)
      )
      OR (
        distance_km IS NULL AND (
          NULLIF(trim(COALESCE(target_city, '')), '') IS NULL
          OR (
            v_city <> '' AND translate(lower(trim(target_city)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = v_city
            AND (NULLIF(trim(COALESCE(target_state, '')), '') IS NULL OR v_state = '' OR lower(trim(target_state)) = v_state)
          )
        )
      )
    ORDER BY
      (distance_km IS NULL) ASC,
      distance_km ASC NULLS LAST,
      is_demo ASC,
      title ASC
    LIMIT v_safe_limit
  ) filtered;

  RETURN v_ads;
END;
$$;

REVOKE ALL ON FUNCTION public.get_patient_contextual_ads(uuid, text, text, text, text, text, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_patient_contextual_ads(uuid, text, text, text, text, text, uuid, integer) TO anon, authenticated, service_role;

-- 9. RPC atômica de registro de eventos (impressions, clicks, qr_scans)
CREATE OR REPLACE FUNCTION public.record_ad_event(
  p_campaign_id UUID,
  p_event_type TEXT,
  p_channel TEXT,
  p_clinic_id UUID DEFAULT NULL,
  p_tv_device_token UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date;
  v_clinic_key UUID := COALESCE(p_clinic_id, '00000000-0000-0000-0000-000000000000'::uuid);
  v_campaign_exists BOOLEAN := false;
BEGIN
  IF p_campaign_id IS NULL OR p_event_type NOT IN ('impression', 'click', 'qr_scan') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Parâmetros inválidos.');
  END IF;

  IF p_tv_device_token IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.floor_tv_devices
      WHERE device_token = p_tv_device_token
        AND is_paired = true
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'TV não pareada.');
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.doctte_ad_campaigns
    WHERE id = p_campaign_id
      AND is_active = true
      AND approval_status = 'approved'
  ) INTO v_campaign_exists;

  IF NOT v_campaign_exists THEN
    RETURN jsonb_build_object('success', false, 'error', 'Campanha inativa.');
  END IF;

  INSERT INTO public.doctte_ad_events_daily (
    campaign_id,
    event_date,
    clinic_key,
    clinic_id,
    channel,
    impressions,
    clicks,
    qr_scans,
    updated_at
  ) VALUES (
    p_campaign_id,
    v_today,
    v_clinic_key,
    p_clinic_id,
    COALESCE(NULLIF(trim(p_channel), ''), 'unknown'),
    CASE WHEN p_event_type = 'impression' THEN 1 ELSE 0 END,
    CASE WHEN p_event_type = 'click' THEN 1 ELSE 0 END,
    CASE WHEN p_event_type = 'qr_scan' THEN 1 ELSE 0 END,
    now()
  )
  ON CONFLICT (campaign_id, event_date, clinic_key, channel)
  DO UPDATE SET
    impressions = public.doctte_ad_events_daily.impressions + (CASE WHEN p_event_type = 'impression' THEN 1 ELSE 0 END),
    clicks = public.doctte_ad_events_daily.clicks + (CASE WHEN p_event_type = 'click' THEN 1 ELSE 0 END),
    qr_scans = public.doctte_ad_events_daily.qr_scans + (CASE WHEN p_event_type = 'qr_scan' THEN 1 ELSE 0 END),
    updated_at = now();

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.record_ad_event(uuid, text, text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_ad_event(uuid, text, text, uuid, uuid) TO anon, authenticated, service_role;

-- 10. RPC segura para o Business aprovar/recusar/pausar campanhas de TV da holding
CREATE OR REPLACE FUNCTION public.moderate_business_tv_campaign(
  p_business_id UUID,
  p_campaign_id UUID,
  p_decision TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_campaign public.doctte_ad_campaigns%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR p_business_id IS NULL OR p_campaign_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Parâmetros inválidos.');
  END IF;

  IF p_decision NOT IN ('approved', 'rejected', 'paused') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Decisão inválida.');
  END IF;

  IF NOT public.is_business_org_admin(p_business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão administrativa nesta organização.');
  END IF;

  SELECT * INTO v_campaign
  FROM public.doctte_ad_campaigns
  WHERE id = p_campaign_id
    AND placement_channel = 'clinic_tv'
    AND (
      target_business_id = p_business_id
      OR EXISTS (
        SELECT 1 FROM public.business_clinic_assets bca
        WHERE bca.business_id = p_business_id
          AND bca.connection_status = 'active'
          AND bca.clinic_id = ANY(target_clinic_ids)
      )
    )
  LIMIT 1;

  IF v_campaign.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Campanha de TV não encontrada para esta holding.');
  END IF;

  UPDATE public.doctte_ad_campaigns
  SET
    approval_status = p_decision,
    approved_by = CASE WHEN p_decision = 'approved' THEN v_uid ELSE approved_by END,
    approved_at = CASE WHEN p_decision = 'approved' THEN now() ELSE approved_at END,
    rejection_reason = CASE WHEN p_decision = 'rejected' THEN NULLIF(trim(COALESCE(p_reason, '')), '') ELSE NULL END,
    updated_at = now()
  WHERE id = v_campaign.id;

  RETURN jsonb_build_object(
    'success', true,
    'campaign_id', v_campaign.id,
    'cotapubli_reservation_id', v_campaign.cotapubli_reservation_id,
    'approval_status', p_decision
  );
END;
$$;

REVOKE ALL ON FUNCTION public.moderate_business_tv_campaign(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_business_tv_campaign(uuid, uuid, text, text) TO authenticated, service_role;

-- 11. Atualizar get_tv_panel_state_by_token para incluir sponsored_ads aprovados + ad_settings
CREATE OR REPLACE FUNCTION public.get_tv_panel_state_by_token(p_device_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_device public.floor_tv_devices%ROWTYPE;
  v_clinic public.clinics%ROWTYPE;
  v_floor public.shared_floors%ROWTYPE;
  v_today DATE := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date;
  v_clinic_ids UUID[];
  v_rooms JSONB := '[]'::jsonb;
  v_active_call JSONB := NULL;
  v_history JSONB := '[]'::jsonb;
  v_waiting_queue JSONB := '[]'::jsonb;
  v_ad_settings public.clinic_ad_settings%ROWTYPE;
  v_sponsored_ads JSONB := '[]'::jsonb;
  v_has_active_business BOOLEAN := false;
BEGIN
  SELECT * INTO v_device
  FROM public.floor_tv_devices
  WHERE device_token = p_device_token
    AND is_paired = true
  LIMIT 1;

  IF NOT FOUND OR v_device.clinic_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_paired', 'error', 'TV não pareada ou desvinculada.');
  END IF;

  UPDATE public.floor_tv_devices
  SET last_seen_at = now()
  WHERE id = v_device.id;

  SELECT * INTO v_clinic FROM public.clinics WHERE id = v_device.clinic_id;
  IF v_device.floor_id IS NOT NULL THEN
    SELECT * INTO v_floor FROM public.shared_floors WHERE id = v_device.floor_id;
  END IF;

  SELECT ARRAY_AGG(DISTINCT cid)
  INTO v_clinic_ids
  FROM (
    SELECT v_device.clinic_id AS cid
    UNION
    SELECT fac.clinic_id AS cid
    FROM public.floor_authorized_clinics fac
    WHERE v_device.floor_id IS NOT NULL
      AND fac.floor_id = v_device.floor_id
      AND fac.status = 'approved'
  ) sub
  WHERE cid IS NOT NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'name', r.name,
    'type', r.type,
    'clinic_id', r.clinic_id,
    'is_active', r.is_active
  )), '[]'::jsonb)
  INTO v_rooms
  FROM public.rooms r
  WHERE r.clinic_id = ANY(v_clinic_ids)
    AND r.is_active = true;

  SELECT jsonb_build_object(
    'id', COALESCE(e.flow_id, e.id),
    'event_id', e.id,
    'patient_name', e.patient_name,
    'room_id', e.room_id,
    '_roomName', e.room_name,
    '_customRoomName', e.room_name,
    '_stageName', e.stage_name,
    '_callTarget', e.call_target,
    '_callerDisplay', e.doctor_name,
    'professional', e.doctor_name,
    '_calledAt', e.called_at,
    '_autoPriorityTag', e.auto_priority_tag
  )
  INTO v_active_call
  FROM public.floor_call_events e
  WHERE (
      (v_device.floor_id IS NOT NULL AND e.floor_id = v_device.floor_id)
      OR e.clinic_id = ANY(v_clinic_ids)
    )
    AND e.call_date = v_today
    AND e.status = 'calling'
    AND e.called_at >= (now() - interval '10 minutes')
    AND (v_device.filter_room_id IS NULL OR e.room_id = v_device.filter_room_id)
  ORDER BY e.called_at DESC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', COALESCE(h.flow_id, h.id),
    'patient_name', h.patient_name,
    'room_id', h.room_id,
    '_roomName', h.room_name,
    '_customRoomName', h.room_name,
    '_stageName', h.stage_name,
    '_callTarget', h.call_target,
    '_callerDisplay', h.doctor_name,
    'professional', h.doctor_name,
    '_calledAt', h.called_at,
    '_autoPriorityTag', h.auto_priority_tag
  )), '[]'::jsonb)
  INTO v_history
  FROM (
    SELECT e.*
    FROM public.floor_call_events e
    WHERE (
        (v_device.floor_id IS NOT NULL AND e.floor_id = v_device.floor_id)
        OR e.clinic_id = ANY(v_clinic_ids)
      )
      AND e.call_date = v_today
      AND e.status IN ('completed', 'dismissed')
      AND (v_device.filter_room_id IS NULL OR e.room_id = v_device.filter_room_id)
    ORDER BY e.called_at DESC
    LIMIT 5
  ) h;

  SELECT COALESCE(jsonb_agg(row_to_json(wq)::jsonb), '[]'::jsonb)
  INTO v_waiting_queue
  FROM (
    SELECT
      cf.id,
      cf.clinic_id,
      cf.patient_name,
      cf.room_id,
      r.name AS room_name,
      cf.current_stage,
      cf.status,
      cf.checked_in_at,
      cf.stage_started_at,
      cf.created_at,
      cf.professional,
      cf.is_virtual_queue,
      cf.virtual_queue_modality,
      cf.virtual_priority,
      cf.procedure_name,
      jsonb_build_object(
        'queue_order', cf.pre_checklist->'queue_order',
        'virtual_call', cf.pre_checklist->'virtual_call'
      ) AS pre_checklist
    FROM public.clinic_flow cf
    LEFT JOIN public.rooms r ON r.id = cf.room_id
    WHERE cf.clinic_id = ANY(v_clinic_ids)
      AND cf.flow_date = v_today
      AND cf.status = 'checked_in'
      AND (v_device.filter_room_id IS NULL OR cf.room_id = v_device.filter_room_id)
    ORDER BY COALESCE(cf.stage_started_at, cf.checked_in_at, cf.created_at) ASC
    LIMIT 25
  ) wq;

  -- Campanhas patrocinadas Cotapubli aprovadas no Business e permitidas na configuração local da clínica
  SELECT * INTO v_ad_settings
  FROM public.clinic_ad_settings
  WHERE clinic_id = v_device.clinic_id
  LIMIT 1;

  SELECT EXISTS (
    SELECT 1
    FROM public.business_clinic_assets bca
    JOIN public.business_ad_configs bac ON bac.business_id = bca.business_id
    WHERE bca.clinic_id = v_device.clinic_id
      AND bca.connection_status = 'active'
      AND bac.tv_monetization_enabled = true
  ) INTO v_has_active_business;

  IF v_has_active_business
     AND COALESCE(v_ad_settings.tv_ads_enabled, true) = true
     AND (v_ad_settings.allowed_tv_device_ids IS NULL OR v_device.id = ANY(v_ad_settings.allowed_tv_device_ids))
  THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', c.id,
      'title', c.title,
      'subtitle', c.subtitle,
      'advertiser_name', c.advertiser_name,
      'category', c.category,
      'image_url', c.image_url,
      'youtube_url', c.youtube_url,
      'short_code', c.short_code,
      'coupon_code', c.coupon_code,
      'is_demo', c.is_demo
    ) ORDER BY c.created_at DESC), '[]'::jsonb)
    INTO v_sponsored_ads
    FROM public.doctte_ad_campaigns c
    WHERE c.placement_channel = 'clinic_tv'
      AND c.approval_status = 'approved'
      AND c.is_active = true
      AND c.starts_at <= now()
      AND (c.ends_at IS NULL OR c.ends_at >= now())
      AND (v_device.clinic_id = ANY(c.target_clinic_ids) OR (
        c.target_business_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.business_clinic_assets bca
          WHERE bca.business_id = c.target_business_id
            AND bca.clinic_id = v_device.clinic_id
            AND bca.connection_status = 'active'
        )
      ))
      AND NOT (c.id = ANY(COALESCE(v_ad_settings.paused_campaign_ids, '{}'::uuid[])))
      AND NOT EXISTS (
        SELECT 1
        FROM public.business_clinic_assets bca
        JOIN public.business_ad_configs bac ON bac.business_id = bca.business_id
        WHERE bca.clinic_id = v_device.clinic_id
          AND bca.connection_status = 'active'
          AND lower(c.category) = ANY(SELECT lower(x) FROM unnest(COALESCE(bac.blocked_categories, '{}'::text[])) AS x)
      );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'device', jsonb_build_object(
      'id', v_device.id,
      'device_name', v_device.device_name,
      'filter_room_id', v_device.filter_room_id,
      'floor_id', v_device.floor_id
    ),
    'clinic', jsonb_build_object(
      'id', v_clinic.id,
      'name', COALESCE(
        CASE WHEN v_floor.id IS NOT NULL AND v_floor.floor_label IS DISTINCT FROM 'Recepção Principal'
          THEN v_floor.building_name || ' • ' || v_floor.floor_label
          ELSE v_clinic.name
        END,
        v_clinic.name
      ),
      'logo_url', v_clinic.logo_url,
      'address', v_clinic.address,
      'reception_settings', v_clinic.reception_settings,
      'floor_id', v_device.floor_id,
      'building_name', v_floor.building_name,
      'floor_label', v_floor.floor_label,
      'clinic_ids', to_jsonb(v_clinic_ids)
    ),
    'rooms', v_rooms,
    'active_call', v_active_call,
    'call_history', v_history,
    'waiting_queue', v_waiting_queue,
    'ad_settings', jsonb_build_object(
      'tv_ads_enabled', COALESCE(v_ad_settings.tv_ads_enabled, true),
      'mix_ratio_own_to_ad', COALESCE(v_ad_settings.mix_ratio_own_to_ad, 1)
    ),
    'sponsored_ads', v_sponsored_ads
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
