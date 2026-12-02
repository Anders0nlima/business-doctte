-- ============================================================================
-- Migration: White-Label Color Mode (single vs dual primary+secondary)
-- Allows holdings to configure either 1 unified brand color ('single') or
-- 2 distinct colors ('dual': primary for brand/header + secondary for buttons).
-- ============================================================================

-- 1. Idempotent column & constraint on public.business_brandings
ALTER TABLE public.business_brandings
  ADD COLUMN IF NOT EXISTS color_mode TEXT NOT NULL DEFAULT 'single';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_business_brandings_color_mode'
      AND conrelid = 'public.business_brandings'::regclass
  ) THEN
    ALTER TABLE public.business_brandings
      ADD CONSTRAINT chk_business_brandings_color_mode
      CHECK (color_mode IN ('single', 'dual'));
  END IF;
END $$;

-- 2. Update public.build_public_branding_payload to expose color_mode safely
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

-- 3. Update public.publish_business_branding to persist color_mode in snapshot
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
  v_effective_color_mode TEXT;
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

  v_effective_color_mode := CASE
    WHEN COALESCE(v_brand.color_mode, 'single') = 'dual' THEN 'dual'
    ELSE 'single'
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
    'color_mode', v_effective_color_mode,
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

-- 4. Update public.create_whitelabel_preview_token to include color_mode
CREATE OR REPLACE FUNCTION public.create_whitelabel_preview_token(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_brand RECORD;
  v_ent RECORD;
  v_draft_snapshot JSONB;
  v_token TEXT;
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  IF NOT public.is_business_whitelabel_admin(p_business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão para pré-visualizar White-Label.');
  END IF;

  DELETE FROM public.business_whitelabel_preview_tokens
  WHERE business_id = p_business_id AND expires_at < now();

  SELECT * INTO v_ent FROM public.business_entitlements WHERE business_id = p_business_id;
  SELECT * INTO v_brand FROM public.business_brandings WHERE business_id = p_business_id;

  IF v_brand.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Configuração de marca não encontrada.');
  END IF;

  v_draft_snapshot := jsonb_build_object(
    'brand_name', v_brand.brand_name,
    'short_name', v_brand.short_name,
    'tagline', v_brand.tagline,
    'logo_light_url', v_brand.logo_light_url,
    'logo_dark_url', v_brand.logo_dark_url,
    'favicon_url', v_brand.favicon_url,
    'pwa_icon_192_url', v_brand.pwa_icon_192_url,
    'pwa_icon_512_url', v_brand.pwa_icon_512_url,
    'color_mode', CASE WHEN COALESCE(v_brand.color_mode, 'single') = 'dual' THEN 'dual' ELSE 'single' END,
    'primary_color', v_brand.primary_color,
    'secondary_color', v_brand.secondary_color,
    'header_style', v_brand.header_style,
    'login_bg_mode', v_brand.login_bg_mode,
    'login_bg_custom_url', v_brand.login_bg_custom_url,
    'login_hero_title', v_brand.login_hero_title,
    'login_hero_subtitle', v_brand.login_hero_subtitle,
    'allow_public_signup', v_brand.allow_public_signup,
    'powered_by_visible', CASE WHEN v_ent.hide_powered_by_allowed THEN v_brand.powered_by_visible ELSE true END,
    'support_mode', v_brand.support_mode,
    'support_whatsapp', v_brand.support_whatsapp,
    'support_email', v_brand.support_email,
    'support_url', v_brand.support_url,
    'terms_url', v_brand.terms_url,
    'privacy_url', v_brand.privacy_url,
    'email_sender_name', v_brand.email_sender_name,
    'email_reply_to', v_brand.email_reply_to,
    'pdf_footer_text', v_brand.pdf_footer_text,
    'patient_invite_code', v_brand.patient_invite_code,
    'patient_restrict_directory', COALESCE(v_brand.patient_restrict_directory, true),
    'patient_allow_mode_switch', COALESCE(v_brand.patient_allow_mode_switch, true)
  );

  INSERT INTO public.business_whitelabel_preview_tokens (business_id, snapshot, created_by)
  VALUES (p_business_id, v_draft_snapshot, v_caller_id)
  RETURNING token, expires_at INTO v_token, v_expires_at;

  RETURN jsonb_build_object(
    'success', true,
    'token', v_token,
    'expires_at', v_expires_at
  );
END;
$$;

-- 5. Update public.get_patient_whitelabel_options to include color_mode and secondary_color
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
        'color_mode', CASE
          WHEN COALESCE(bb.published_snapshot->>'color_mode', bb.color_mode, 'single') = 'dual' THEN 'dual'
          ELSE 'single'
        END,
        'primary_color', COALESCE(bb.published_snapshot->>'primary_color', bb.primary_color),
        'secondary_color', COALESCE(bb.published_snapshot->>'secondary_color', bb.secondary_color, '#0f172a'),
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

NOTIFY pgrst, 'reload schema';
