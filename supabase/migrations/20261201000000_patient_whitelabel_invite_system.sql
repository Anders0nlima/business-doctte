-- ============================================================================
-- Migration: Patient App White-Label Invite Code, QR Flow & Mode Switching
-- ============================================================================

-- 1. Columns on business_brandings
ALTER TABLE public.business_brandings
  ADD COLUMN IF NOT EXISTS patient_invite_code TEXT,
  ADD COLUMN IF NOT EXISTS patient_restrict_directory BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS patient_allow_mode_switch BOOLEAN NOT NULL DEFAULT true;

-- Backfill unique alphanumeric invite codes where empty
DO $$
DECLARE
  v_row RECORD;
  v_base TEXT;
  v_candidate TEXT;
  v_suffix INT;
BEGIN
  FOR v_row IN
    SELECT
      bb.id,
      bb.business_id,
      COALESCE(NULLIF(TRIM(bb.short_name), ''), bb.brand_name, bo.slug, 'CLINICA') AS source_name
    FROM public.business_brandings bb
    LEFT JOIN public.business_organizations bo ON bo.id = bb.business_id
    WHERE bb.patient_invite_code IS NULL OR TRIM(bb.patient_invite_code) = ''
  LOOP
    v_base := UPPER(LEFT(REGEXP_REPLACE(
      translate(v_row.source_name, 'áàãâäéèêëíìîïóòõôöúùûüçÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'),
      '[^A-Za-z0-9]', '', 'g'
    ), 16));
    IF v_base = '' THEN
      v_base := 'REDE' || UPPER(LEFT(REPLACE(v_row.business_id::text, '-', ''), 4));
    END IF;

    v_candidate := v_base;
    v_suffix := 2;
    WHILE EXISTS (
      SELECT 1 FROM public.business_brandings other
      WHERE other.id <> v_row.id
        AND UPPER(TRIM(other.patient_invite_code)) = v_candidate
    ) LOOP
      v_candidate := LEFT(v_base, 14) || v_suffix::text;
      v_suffix := v_suffix + 1;
    END LOOP;

    UPDATE public.business_brandings
    SET patient_invite_code = v_candidate
    WHERE id = v_row.id;
  END LOOP;
END $$;

UPDATE public.business_brandings
SET published_snapshot = published_snapshot || jsonb_build_object(
  'patient_invite_code', patient_invite_code,
  'patient_restrict_directory', COALESCE(patient_restrict_directory, true),
  'patient_allow_mode_switch', COALESCE(patient_allow_mode_switch, true)
)
WHERE is_published = true
  AND published_snapshot IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_business_brandings_patient_invite_code_unique
  ON public.business_brandings (UPPER(TRIM(patient_invite_code)))
  WHERE patient_invite_code IS NOT NULL AND TRIM(patient_invite_code) <> '';

-- Normalize patient_invite_code automatically on write
CREATE OR REPLACE FUNCTION public.normalize_patient_invite_code(p_code TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT NULLIF(
    LEFT(
      UPPER(REGEXP_REPLACE(TRIM(COALESCE(p_code, '')), '[^A-Za-z0-9_-]', '', 'g')),
      24
    ),
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.trg_normalize_business_branding_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.patient_invite_code IS NOT NULL THEN
    NEW.patient_invite_code := public.normalize_patient_invite_code(NEW.patient_invite_code);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_business_branding_code ON public.business_brandings;
CREATE TRIGGER trg_normalize_business_branding_code
  BEFORE INSERT OR UPDATE OF patient_invite_code
  ON public.business_brandings
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_normalize_business_branding_code();

-- Auto-init trigger update to populate initial invite code for new organizations
CREATE OR REPLACE FUNCTION public.trg_init_business_whitelabel_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_base TEXT;
  v_code TEXT;
  v_suffix INT := 2;
BEGIN
  INSERT INTO public.business_entitlements (business_id)
  VALUES (NEW.id)
  ON CONFLICT (business_id) DO NOTHING;

  v_base := UPPER(LEFT(REGEXP_REPLACE(
    translate(COALESCE(NULLIF(TRIM(NEW.name), ''), 'REDE'), 'áàãâäéèêëíìîïóòõôöúùûüçÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'),
    '[^A-Za-z0-9]', '', 'g'
  ), 16));
  IF v_base = '' THEN
    v_base := 'REDE' || UPPER(LEFT(REPLACE(NEW.id::text, '-', ''), 4));
  END IF;

  v_code := v_base;
  WHILE EXISTS (
    SELECT 1 FROM public.business_brandings
    WHERE UPPER(TRIM(patient_invite_code)) = v_code
  ) LOOP
    v_code := LEFT(v_base, 14) || v_suffix::text;
    v_suffix := v_suffix + 1;
  END LOOP;

  INSERT INTO public.business_brandings (business_id, brand_name, short_name, patient_invite_code)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(TRIM(NEW.name), ''), 'Minha Rede'),
    LEFT(COALESCE(NULLIF(TRIM(NEW.name), ''), 'Doctte'), 24),
    v_code
  )
  ON CONFLICT (business_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. Columns on user_health_profiles
ALTER TABLE public.user_health_profiles
  ADD COLUMN IF NOT EXISTS whitelabel_business_id UUID REFERENCES public.business_organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invited_by_business_id UUID REFERENCES public.business_organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_user_health_profiles_whitelabel_business_id
  ON public.user_health_profiles (whitelabel_business_id)
  WHERE whitelabel_business_id IS NOT NULL;

-- 3. Update publish_business_branding & build_public_branding_payload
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
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
$$;

CREATE OR REPLACE FUNCTION public.publish_business_branding(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_ent RECORD;
  v_brand RECORD;
  v_snapshot JSONB;
  v_new_version INTEGER;
  v_effective_powered_by BOOLEAN;
  v_effective_bg_mode TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  IF NOT public.is_business_whitelabel_admin(p_business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'White-Label não habilitado ou sem permissão administrativa neste portfólio.');
  END IF;

  SELECT * INTO v_ent FROM public.business_entitlements WHERE business_id = p_business_id;
  SELECT * INTO v_brand FROM public.business_brandings WHERE business_id = p_business_id FOR UPDATE;

  IF v_brand.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Configuração de marca não encontrada.');
  END IF;

  v_effective_powered_by := CASE
    WHEN v_ent.hide_powered_by_allowed THEN COALESCE(v_brand.powered_by_visible, true)
    ELSE true
  END;

  v_effective_bg_mode := CASE
    WHEN v_ent.custom_login_bg_allowed THEN COALESCE(v_brand.login_bg_mode, 'time_of_day')
    WHEN v_brand.login_bg_mode = 'custom_image' THEN 'time_of_day'
    ELSE COALESCE(v_brand.login_bg_mode, 'time_of_day')
  END;

  v_snapshot := jsonb_build_object(
    'brand_name', v_brand.brand_name,
    'short_name', v_brand.short_name,
    'tagline', v_brand.tagline,
    'logo_light_url', v_brand.logo_light_url,
    'logo_dark_url', v_brand.logo_dark_url,
    'favicon_url', v_brand.favicon_url,
    'pwa_icon_192_url', v_brand.pwa_icon_192_url,
    'pwa_icon_512_url', v_brand.pwa_icon_512_url,
    'primary_color', v_brand.primary_color,
    'secondary_color', v_brand.secondary_color,
    'header_style', v_brand.header_style,
    'login_bg_mode', v_effective_bg_mode,
    'login_bg_custom_url', CASE WHEN v_ent.custom_login_bg_allowed THEN v_brand.login_bg_custom_url ELSE NULL END,
    'login_hero_title', v_brand.login_hero_title,
    'login_hero_subtitle', v_brand.login_hero_subtitle,
    'allow_public_signup', v_brand.allow_public_signup,
    'powered_by_visible', v_effective_powered_by,
    'support_mode', v_brand.support_mode,
    'support_whatsapp', v_brand.support_whatsapp,
    'support_email', v_brand.support_email,
    'support_url', v_brand.support_url,
    'terms_url', v_brand.terms_url,
    'privacy_url', v_brand.privacy_url,
    'email_sender_name', CASE WHEN v_ent.custom_email_sender_allowed THEN v_brand.email_sender_name ELSE NULL END,
    'email_reply_to', v_brand.email_reply_to,
    'pdf_footer_text', v_brand.pdf_footer_text,
    'patient_invite_code', v_brand.patient_invite_code,
    'patient_restrict_directory', COALESCE(v_brand.patient_restrict_directory, true),
    'patient_allow_mode_switch', COALESCE(v_brand.patient_allow_mode_switch, true)
  );

  v_new_version := COALESCE(v_brand.version, 0) + 1;

  UPDATE public.business_brandings
  SET
    is_published = true,
    published_snapshot = v_snapshot,
    version = v_new_version,
    published_at = now(),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE business_id = p_business_id;

  RETURN jsonb_build_object(
    'success', true,
    'version', v_new_version,
    'published_at', now(),
    'snapshot', v_snapshot
  );
END;
$$;

-- 4. Resolve active White-Label business for a given clinic
CREATE OR REPLACE FUNCTION public.resolve_whitelabel_business_for_clinic(p_clinic_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT bca.business_id
  FROM public.business_clinic_assets bca
  JOIN public.business_organizations bo ON bo.id = bca.business_id
  JOIN public.business_entitlements be ON be.business_id = bca.business_id
  JOIN public.business_brandings bb ON bb.business_id = bca.business_id
  WHERE bca.clinic_id = p_clinic_id
    AND bca.connection_status = 'active'
    AND bca.use_network_branding = true
    AND bca.branding_override_mode <> 'independent'
    AND bo.is_active = true
    AND be.whitelabel_enabled = true
    AND bb.is_published = true
    AND bb.published_snapshot IS NOT NULL
  ORDER BY bca.linked_at ASC
  LIMIT 1;
$$;

-- 5. Auto-assign initial White-Label from CRM clinic if patient hasn't explicitly configured/disabled it
CREATE OR REPLACE FUNCTION public.auto_assign_patient_whitelabel_if_unselected(p_profile_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile RECORD;
  v_target_business UUID;
  v_link_clinic UUID;
BEGIN
  SELECT id, whitelabel_business_id, invited_by_business_id, created_by_clinic_id
  INTO v_profile
  FROM public.user_health_profiles
  WHERE id = p_profile_id;

  IF v_profile.id IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_profile.invited_by_business_id IS NOT NULL OR v_profile.whitelabel_business_id IS NOT NULL THEN
    RETURN v_profile.whitelabel_business_id;
  END IF;

  IF v_profile.created_by_clinic_id IS NOT NULL THEN
    v_target_business := public.resolve_whitelabel_business_for_clinic(v_profile.created_by_clinic_id);
  END IF;

  IF v_target_business IS NULL THEN
    FOR v_link_clinic IN
      SELECT phl.clinic_id
      FROM public.patient_health_links phl
      WHERE phl.health_profile_id = p_profile_id
      ORDER BY phl.sharing_approved DESC, phl.created_at ASC
    LOOP
      v_target_business := public.resolve_whitelabel_business_for_clinic(v_link_clinic);
      EXIT WHEN v_target_business IS NOT NULL;
    END LOOP;
  END IF;

  IF v_target_business IS NOT NULL THEN
    UPDATE public.user_health_profiles
    SET
      whitelabel_business_id = v_target_business,
      invited_by_business_id = v_target_business,
      updated_at = NOW()
    WHERE id = p_profile_id;
  END IF;

  RETURN v_target_business;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_active_profile_from_crm(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_profile RECORD;
  v_patient RECORD;
  v_core RECORD;
  v_clean_cpf TEXT;
  v_sex TEXT;
  v_blood_type TEXT;
  v_links_count INTEGER := 0;
  v_updated public.user_health_profiles;
BEGIN
  PERFORM public.validate_profile_ownership(p_profile_id);

  SELECT * INTO v_profile
  FROM public.user_health_profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  v_clean_cpf := regexp_replace(COALESCE(v_profile.cpf_normalized, v_profile.cpf, ''), '\D', '', 'g');
  IF length(v_clean_cpf) <> 11 THEN
    PERFORM public.auto_assign_patient_whitelabel_if_unselected(p_profile_id);
    SELECT * INTO v_updated FROM public.user_health_profiles WHERE id = p_profile_id;
    RETURN jsonb_build_object('success', true, 'synced', false, 'linked_clinics_count', 0, 'profile', to_jsonb(v_updated));
  END IF;

  INSERT INTO public.patient_health_links (
    health_profile_id, patient_id, clinic_id, linked_by, sharing_approved, approved_at
  )
  SELECT
    p_profile_id,
    p.id,
    p.clinic_id,
    'cpf_match',
    COALESCE(v_profile.sharing_enabled, true),
    CASE WHEN COALESCE(v_profile.sharing_enabled, true) THEN NOW() ELSE NULL END
  FROM public.patients p
  WHERE COALESCE(p.is_deleted, false) = false
    AND (
      p.cpf_normalized = v_clean_cpf
      OR regexp_replace(COALESCE(p.cpf, ''), '\D', '', 'g') = v_clean_cpf
    )
  ON CONFLICT (health_profile_id, clinic_id) DO UPDATE
    SET patient_id = EXCLUDED.patient_id
    WHERE patient_health_links.patient_id IS DISTINCT FROM EXCLUDED.patient_id;

  SELECT
    p.id,
    p.name,
    p.birth_date,
    COALESCE(NULLIF(trim(p.phone), ''), NULLIF(trim(p.whatsapp), '')) AS phone,
    NULLIF(lower(trim(p.email)), '') AS email,
    p.gender
  INTO v_patient
  FROM public.patients p
  WHERE COALESCE(p.is_deleted, false) = false
    AND (
      p.cpf_normalized = v_clean_cpf
      OR regexp_replace(COALESCE(p.cpf, ''), '\D', '', 'g') = v_clean_cpf
    )
  ORDER BY
    (p.birth_date IS NOT NULL) DESC,
    (NULLIF(trim(p.phone), '') IS NOT NULL) DESC,
    p.updated_at DESC NULLS LAST,
    p.created_at DESC
  LIMIT 1;

  SELECT
    MAX(NULLIF(trim(pcd.blood_type), '')) FILTER (WHERE pcd.blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')) AS blood_type,
    (ARRAY_AGG(pcd.chronic_conditions) FILTER (WHERE jsonb_array_length(public.safe_jsonb_array(pcd.chronic_conditions)) > 0))[1] AS chronic_conditions,
    (ARRAY_AGG(pcd.continuous_medications) FILTER (WHERE jsonb_array_length(public.safe_jsonb_array(pcd.continuous_medications)) > 0))[1] AS continuous_medications,
    (ARRAY_AGG(pcd.allergies) FILTER (WHERE jsonb_array_length(public.safe_jsonb_array(pcd.allergies)) > 0))[1] AS allergies,
    (ARRAY_AGG(pcd.family_history) FILTER (WHERE jsonb_array_length(public.safe_jsonb_array(pcd.family_history)) > 0))[1] AS family_history
  INTO v_core
  FROM public.patients p
  JOIN public.patient_core_data pcd ON pcd.patient_id = p.id
  WHERE COALESCE(p.is_deleted, false) = false
    AND (
      p.cpf_normalized = v_clean_cpf
      OR regexp_replace(COALESCE(p.cpf, ''), '\D', '', 'g') = v_clean_cpf
    );

  v_sex := public.normalize_gender_to_biological_sex(v_patient.gender);
  v_blood_type := v_core.blood_type;

  UPDATE public.user_health_profiles
  SET
    cpf_normalized = COALESCE(NULLIF(cpf_normalized, ''), v_clean_cpf),
    display_name = CASE
      WHEN NULLIF(trim(display_name), '') IS NULL OR trim(display_name) IN ('Usuário', 'Paciente')
        THEN COALESCE(NULLIF(trim(v_patient.name), ''), display_name)
      ELSE display_name
    END,
    birth_date = COALESCE(birth_date, v_patient.birth_date),
    phone = COALESCE(NULLIF(trim(phone), ''), v_patient.phone),
    email = COALESCE(NULLIF(trim(email), ''), v_patient.email),
    biological_sex = COALESCE(NULLIF(trim(biological_sex), ''), v_sex),
    blood_type = COALESCE(NULLIF(trim(blood_type), ''), v_blood_type),
    chronic_conditions = CASE
      WHEN jsonb_array_length(public.safe_jsonb_array(chronic_conditions)) > 0 THEN chronic_conditions
      ELSE COALESCE(public.safe_jsonb_array(v_core.chronic_conditions), '[]'::jsonb)
    END,
    current_medications = CASE
      WHEN jsonb_array_length(public.safe_jsonb_array(current_medications)) > 0 THEN current_medications
      ELSE COALESCE(public.safe_jsonb_array(v_core.continuous_medications), '[]'::jsonb)
    END,
    allergies = CASE
      WHEN jsonb_array_length(public.safe_jsonb_array(allergies)) > 0 THEN allergies
      ELSE COALESCE(public.safe_jsonb_array(v_core.allergies), '[]'::jsonb)
    END,
    family_history = CASE
      WHEN jsonb_array_length(public.safe_jsonb_array(family_history)) > 0 THEN family_history
      ELSE COALESCE(public.safe_jsonb_array(v_core.family_history), '[]'::jsonb)
    END,
    updated_at = NOW()
  WHERE id = p_profile_id;

  PERFORM public.auto_assign_patient_whitelabel_if_unselected(p_profile_id);

  SELECT * INTO v_updated
  FROM public.user_health_profiles
  WHERE id = p_profile_id;

  SELECT COUNT(*)::INT INTO v_links_count
  FROM public.patient_health_links
  WHERE health_profile_id = p_profile_id;

  RETURN jsonb_build_object(
    'success', true,
    'synced', true,
    'linked_clinics_count', v_links_count,
    'profile', to_jsonb(v_updated)
  );
END;
$function$;

-- 6. Public/Patient RPC: resolve White-Label branding by Invite Code or Org Slug
CREATE OR REPLACE FUNCTION public.get_patient_branding_by_invite_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_raw TEXT;
  v_norm_code TEXT;
  v_norm_slug TEXT;
  v_row RECORD;
BEGIN
  v_raw := TRIM(COALESCE(p_code, ''));
  IF v_raw = '' THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  v_norm_code := public.normalize_patient_invite_code(v_raw);
  v_norm_slug := LOWER(v_raw);

  SELECT
    bb.business_id,
    bb.published_snapshot,
    bb.version,
    be.hide_crm_billing_ui,
    be.hide_powered_by_allowed
  INTO v_row
  FROM public.business_brandings bb
  JOIN public.business_organizations bo ON bo.id = bb.business_id
  JOIN public.business_entitlements be ON be.business_id = bb.business_id
  WHERE bo.is_active = true
    AND be.whitelabel_enabled = true
    AND bb.is_published = true
    AND bb.published_snapshot IS NOT NULL
    AND (
      (v_norm_code IS NOT NULL AND UPPER(TRIM(bb.patient_invite_code)) = v_norm_code)
      OR LOWER(bo.slug) = v_norm_slug
    )
  LIMIT 1;

  IF v_row.business_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  RETURN public.build_public_branding_payload(
    v_row.business_id,
    v_row.published_snapshot,
    v_row.version,
    'patient_app',
    'inherit_with_unit_logo',
    v_row.hide_crm_billing_ui,
    v_row.hide_powered_by_allowed
  );
END;
$$;

-- 7. Patient RPC: resolve White-Label branding by business_id
CREATE OR REPLACE FUNCTION public.get_patient_branding_by_business_id(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF p_business_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  SELECT
    bb.business_id,
    bb.published_snapshot,
    bb.version,
    be.hide_crm_billing_ui,
    be.hide_powered_by_allowed
  INTO v_row
  FROM public.business_brandings bb
  JOIN public.business_organizations bo ON bo.id = bb.business_id
  JOIN public.business_entitlements be ON be.business_id = bb.business_id
  WHERE bb.business_id = p_business_id
    AND bo.is_active = true
    AND be.whitelabel_enabled = true
    AND bb.is_published = true
    AND bb.published_snapshot IS NOT NULL
  LIMIT 1;

  IF v_row.business_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  RETURN public.build_public_branding_payload(
    v_row.business_id,
    v_row.published_snapshot,
    v_row.version,
    'patient_app',
    'inherit_with_unit_logo',
    v_row.hide_crm_billing_ui,
    v_row.hide_powered_by_allowed
  );
END;
$$;

-- 8. Patient RPC: apply invite code to user_health_profiles
CREATE OR REPLACE FUNCTION public.apply_patient_invite_code(p_profile_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_branding JSONB;
  v_business_id UUID;
  v_updated public.user_health_profiles;
BEGIN
  PERFORM public.validate_profile_ownership(p_profile_id);

  v_branding := public.get_patient_branding_by_invite_code(p_code);
  IF COALESCE((v_branding->>'is_whitelabel')::boolean, false) = false THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Código da clínica não encontrado ou White-Label não publicado.'
    );
  END IF;

  v_business_id := (v_branding->>'business_id')::uuid;

  UPDATE public.user_health_profiles
  SET
    whitelabel_business_id = v_business_id,
    invited_by_business_id = v_business_id,
    updated_at = NOW()
  WHERE id = p_profile_id
  RETURNING * INTO v_updated;

  RETURN jsonb_build_object(
    'success', true,
    'branding', v_branding,
    'profile', to_jsonb(v_updated)
  );
END;
$$;

-- 9. Patient RPC: toggle between White-Label clinic mode and standard Doctte Saúde mode
CREATE OR REPLACE FUNCTION public.set_patient_whitelabel_preference(p_profile_id uuid, p_business_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile RECORD;
  v_current_branding JSONB;
  v_target_branding JSONB;
  v_updated public.user_health_profiles;
BEGIN
  PERFORM public.validate_profile_ownership(p_profile_id);

  SELECT * INTO v_profile
  FROM public.user_health_profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF p_business_id IS NULL THEN
    IF v_profile.whitelabel_business_id IS NOT NULL THEN
      v_current_branding := public.get_patient_branding_by_business_id(v_profile.whitelabel_business_id);
      IF COALESCE((v_current_branding->>'is_whitelabel')::boolean, false) = true
         AND COALESCE((v_current_branding->>'patient_allow_mode_switch')::boolean, true) = false THEN
        RETURN jsonb_build_object(
          'success', false,
          'error', 'Esta clínica mantém a experiência exclusiva ativada no momento.'
        );
      END IF;
    END IF;

    UPDATE public.user_health_profiles
    SET
      whitelabel_business_id = NULL,
      updated_at = NOW()
    WHERE id = p_profile_id
    RETURNING * INTO v_updated;

    RETURN jsonb_build_object(
      'success', true,
      'branding', jsonb_build_object('is_whitelabel', false),
      'profile', to_jsonb(v_updated)
    );
  END IF;

  v_target_branding := public.get_patient_branding_by_business_id(p_business_id);
  IF COALESCE((v_target_branding->>'is_whitelabel')::boolean, false) = false THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Identidade White-Label desta rede não está disponível no momento.'
    );
  END IF;

  UPDATE public.user_health_profiles
  SET
    whitelabel_business_id = p_business_id,
    invited_by_business_id = COALESCE(invited_by_business_id, p_business_id),
    updated_at = NOW()
  WHERE id = p_profile_id
  RETURNING * INTO v_updated;

  RETURN jsonb_build_object(
    'success', true,
    'branding', v_target_branding,
    'profile', to_jsonb(v_updated)
  );
END;
$$;

-- 10. Patient RPC: list available White-Label networks linked/invited for this patient
CREATE OR REPLACE FUNCTION public.get_patient_whitelabel_options(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile RECORD;
  v_options JSONB;
BEGIN
  PERFORM public.validate_profile_ownership(p_profile_id);

  SELECT id, whitelabel_business_id, invited_by_business_id, created_by_clinic_id
  INTO v_profile
  FROM public.user_health_profiles
  WHERE id = p_profile_id;

  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_options
  FROM (
    SELECT DISTINCT ON (bb.business_id)
      jsonb_build_object(
        'business_id', bb.business_id,
        'brand_name', COALESCE(bb.published_snapshot->>'brand_name', bb.brand_name),
        'short_name', COALESCE(bb.published_snapshot->>'short_name', bb.short_name),
        'primary_color', COALESCE(bb.published_snapshot->>'primary_color', bb.primary_color),
        'logo_light_url', COALESCE(bb.published_snapshot->>'logo_light_url', bb.logo_light_url),
        'patient_invite_code', NULLIF(TRIM(bb.published_snapshot->>'patient_invite_code'), ''),
        'patient_restrict_directory', COALESCE((bb.published_snapshot->>'patient_restrict_directory')::boolean, true),
        'patient_allow_mode_switch', COALESCE((bb.published_snapshot->>'patient_allow_mode_switch')::boolean, true),
        'is_active_mode', (v_profile.whitelabel_business_id = bb.business_id)
      ) AS item
    FROM public.business_brandings bb
    JOIN public.business_organizations bo ON bo.id = bb.business_id
    JOIN public.business_entitlements be ON be.business_id = bb.business_id
    WHERE bo.is_active = true
      AND be.whitelabel_enabled = true
      AND bb.is_published = true
      AND bb.published_snapshot IS NOT NULL
      AND (
        bb.business_id = v_profile.whitelabel_business_id
        OR bb.business_id = v_profile.invited_by_business_id
        OR bb.business_id = public.resolve_whitelabel_business_for_clinic(v_profile.created_by_clinic_id)
        OR bb.business_id IN (
          SELECT public.resolve_whitelabel_business_for_clinic(phl.clinic_id)
          FROM public.patient_health_links phl
          WHERE phl.health_profile_id = p_profile_id
        )
      )
    ORDER BY bb.business_id
  ) sub;

  RETURN v_options;
END;
$$;

-- 11. CRM RPC: clinic patient app invite & plaque configuration
CREATE OR REPLACE FUNCTION public.get_clinic_patient_whitelabel_config(p_clinic_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_clinic RECORD;
  v_business_id UUID;
  v_branding JSONB;
BEGIN
  IF NOT public.is_clinic_member(p_clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso não autorizado para esta clínica.');
  END IF;

  SELECT id, name, logo_url
  INTO v_clinic
  FROM public.clinics
  WHERE id = p_clinic_id;

  IF v_clinic.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Clínica não encontrada.');
  END IF;

  v_business_id := public.resolve_whitelabel_business_for_clinic(p_clinic_id);
  IF v_business_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'clinic_id', v_clinic.id,
      'clinic_name', v_clinic.name,
      'clinic_logo_url', v_clinic.logo_url,
      'has_whitelabel', false,
      'branding', jsonb_build_object('is_whitelabel', false)
    );
  END IF;

  v_branding := public.get_patient_branding_by_business_id(v_business_id);

  RETURN jsonb_build_object(
    'success', true,
    'clinic_id', v_clinic.id,
    'clinic_name', v_clinic.name,
    'clinic_logo_url', v_clinic.logo_url,
    'has_whitelabel', COALESCE((v_branding->>'is_whitelabel')::boolean, false),
    'branding', v_branding
  );
END;
$$;

-- 12. Strict GRANT / REVOKE privileges
REVOKE ALL ON FUNCTION public.normalize_patient_invite_code(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resolve_whitelabel_business_for_clinic(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.auto_assign_patient_whitelabel_if_unselected(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_patient_branding_by_invite_code(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_patient_branding_by_business_id(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.apply_patient_invite_code(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_patient_whitelabel_preference(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_patient_whitelabel_options(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_clinic_patient_whitelabel_config(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_patient_branding_by_invite_code(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_patient_branding_by_business_id(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apply_patient_invite_code(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_patient_whitelabel_preference(UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_patient_whitelabel_options(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_clinic_patient_whitelabel_config(UUID) TO authenticated, service_role;
