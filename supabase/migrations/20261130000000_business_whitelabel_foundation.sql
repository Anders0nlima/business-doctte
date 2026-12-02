-- ============================================================================
-- MIGRATION: FUNDAÇÃO WHITE-LABEL MULTI-CLÍNICA, ENTITLEMENTS E DOMÍNIOS
-- Projeto Compartilhado: CRM Doctte + Business Doctte
-- Regras aplicadas: InitPlan (SELECT auth.uid()), zero overlapping policies,
-- search_path fixo, menor privilégio SECURITY DEFINER, índices em todas as FKs,
-- GRANT explícito e zero Base64 no Postgres (Storage bucket dedicado).
-- ============================================================================

-- 1. Tabela de Travas Comerciais / Licenciamento (Somente leitura para clientes)
CREATE TABLE IF NOT EXISTS public.business_entitlements (
  business_id UUID PRIMARY KEY REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL DEFAULT 'standard'
    CHECK (plan_tier IN ('standard', 'network', 'whitelabel', 'enterprise')),
  whitelabel_enabled BOOLEAN NOT NULL DEFAULT false,
  max_active_clinics INTEGER NOT NULL DEFAULT 3 CHECK (max_active_clinics >= 1),
  max_custom_domains INTEGER NOT NULL DEFAULT 2 CHECK (max_custom_domains >= 0),
  api_enabled BOOLEAN NOT NULL DEFAULT false,
  hide_powered_by_allowed BOOLEAN NOT NULL DEFAULT false,
  hide_crm_billing_ui BOOLEAN NOT NULL DEFAULT true,
  custom_email_sender_allowed BOOLEAN NOT NULL DEFAULT false,
  custom_login_bg_allowed BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabela de Identidade Visual e Configurações White-Label (Rascunho + Snapshot Publicado)
CREATE TABLE IF NOT EXISTS public.business_brandings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  brand_name TEXT NOT NULL DEFAULT 'Business Doctte',
  short_name TEXT NOT NULL DEFAULT 'Doctte',
  tagline TEXT DEFAULT 'Gestão Clínica Inteligente',
  logo_light_url TEXT,
  logo_dark_url TEXT,
  favicon_url TEXT,
  pwa_icon_192_url TEXT,
  pwa_icon_512_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#0071e3'
    CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color TEXT DEFAULT '#0f172a'
    CHECK (secondary_color IS NULL OR secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  header_style TEXT NOT NULL DEFAULT 'brand_solid'
    CHECK (header_style IN ('brand_solid', 'clean_light')),
  login_bg_mode TEXT NOT NULL DEFAULT 'time_of_day'
    CHECK (login_bg_mode IN ('time_of_day', 'solid_slate', 'custom_image')),
  login_bg_custom_url TEXT,
  login_hero_title TEXT,
  login_hero_subtitle TEXT,
  allow_public_signup BOOLEAN NOT NULL DEFAULT false,
  powered_by_visible BOOLEAN NOT NULL DEFAULT true,
  support_mode TEXT NOT NULL DEFAULT 'doctte'
    CHECK (support_mode IN ('doctte', 'custom', 'hidden')),
  support_whatsapp TEXT,
  support_email TEXT,
  support_url TEXT,
  terms_url TEXT,
  privacy_url TEXT,
  email_sender_name TEXT,
  email_reply_to TEXT,
  pdf_footer_text TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_snapshot JSONB,
  version INTEGER NOT NULL DEFAULT 1,
  published_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Tabela de Domínios Customizados por Organização e Escopo
CREATE TABLE IF NOT EXISTS public.business_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL,
  app_scope TEXT NOT NULL DEFAULT 'crm'
    CHECK (app_scope IN ('crm', 'business', 'booking_portal', 'patient_app')),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  verification_token TEXT NOT NULL DEFAULT ('doctte-verify=' || encode(extensions.gen_random_bytes(16), 'hex')),
  cname_target TEXT NOT NULL DEFAULT 'cname.vercel-dns.com',
  dns_status TEXT NOT NULL DEFAULT 'pending_dns'
    CHECK (dns_status IN ('pending_dns', 'verifying', 'active', 'ssl_error', 'disabled')),
  dns_error_message TEXT,
  last_checked_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_business_domains_hostname UNIQUE (hostname),
  CONSTRAINT chk_business_domains_hostname_format CHECK (
    hostname = lower(trim(hostname))
    AND hostname ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
    AND hostname NOT LIKE '%.doctte.com'
    AND hostname NOT LIKE '%.doctte.com.br'
    AND hostname NOT IN ('doctte.com', 'doctte.com.br', 'localhost')
  )
);

-- 4. Tabela de Tokens Efêmeros de Preview Seguro (15 min TTL)
CREATE TABLE IF NOT EXISTS public.business_whitelabel_preview_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(24), 'hex'),
  snapshot JSONB NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '15 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Extensão em business_clinic_assets para Governança por Unidade
ALTER TABLE public.business_clinic_assets
  ADD COLUMN IF NOT EXISTS use_network_branding BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS branding_override_mode TEXT NOT NULL DEFAULT 'inherit_with_unit_logo';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_business_clinic_assets_override_mode'
      AND conrelid = 'public.business_clinic_assets'::regclass
  ) THEN
    ALTER TABLE public.business_clinic_assets
      ADD CONSTRAINT chk_business_clinic_assets_override_mode
      CHECK (branding_override_mode IN ('inherit_with_unit_logo', 'force_network_logo', 'independent'));
  END IF;
END $$;

-- 6. Índices para Novas Tabelas e FKs Pendentes na Família business_*
CREATE INDEX IF NOT EXISTS idx_business_brandings_updated_by
  ON public.business_brandings(updated_by) WHERE updated_by IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_business_domains_primary_scope
  ON public.business_domains(business_id, app_scope) WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS idx_business_domains_business_scope
  ON public.business_domains(business_id, app_scope, dns_status);

CREATE INDEX IF NOT EXISTS idx_business_domains_created_by
  ON public.business_domains(created_by) WHERE created_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bwpt_business_id
  ON public.business_whitelabel_preview_tokens(business_id);

CREATE INDEX IF NOT EXISTS idx_bwpt_created_by
  ON public.business_whitelabel_preview_tokens(created_by) WHERE created_by IS NOT NULL;

-- Índices para FKs existentes de business_* apontadas pelo Performance Advisor
CREATE INDEX IF NOT EXISTS idx_business_organizations_owner_user_id
  ON public.business_organizations(owner_user_id);

CREATE INDEX IF NOT EXISTS idx_business_members_user_id
  ON public.business_members(user_id);

CREATE INDEX IF NOT EXISTS idx_business_clinic_assets_clinic_id
  ON public.business_clinic_assets(clinic_id);

CREATE INDEX IF NOT EXISTS idx_business_clinic_assets_linked_by
  ON public.business_clinic_assets(linked_by) WHERE linked_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_business_clinic_assets_approved_by
  ON public.business_clinic_assets(approved_by) WHERE approved_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_business_member_asset_permissions_clinic_id
  ON public.business_member_asset_permissions(clinic_id);

-- 7. Trigger de Auto-Provisionamento ao Criar Nova Organização Business
CREATE OR REPLACE FUNCTION public.trg_init_business_whitelabel_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.business_entitlements (business_id)
  VALUES (NEW.id)
  ON CONFLICT (business_id) DO NOTHING;

  INSERT INTO public.business_brandings (business_id, brand_name, short_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(TRIM(NEW.name), ''), 'Minha Rede'),
    LEFT(COALESCE(NULLIF(TRIM(NEW.name), ''), 'Doctte'), 24)
  )
  ON CONFLICT (business_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_init_business_whitelabel_defaults ON public.business_organizations;
CREATE TRIGGER trg_init_business_whitelabel_defaults
AFTER INSERT ON public.business_organizations
FOR EACH ROW EXECUTE FUNCTION public.trg_init_business_whitelabel_defaults();

-- Backfill idempotente para organizações existentes
INSERT INTO public.business_entitlements (business_id)
SELECT id FROM public.business_organizations
ON CONFLICT (business_id) DO NOTHING;

INSERT INTO public.business_brandings (business_id, brand_name, short_name)
SELECT
  id,
  COALESCE(NULLIF(TRIM(name), ''), 'Minha Rede'),
  LEFT(COALESCE(NULLIF(TRIM(name), ''), 'Doctte'), 24)
FROM public.business_organizations
ON CONFLICT (business_id) DO NOTHING;

-- 8. Triggers de Normalização de Domínio e Trava de Limite de Domínios
CREATE OR REPLACE FUNCTION public.trg_before_business_domain_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_domains INTEGER;
  v_current_count INTEGER;
BEGIN
  NEW.hostname := lower(trim(NEW.hostname));
  NEW.updated_at := now();

  IF TG_OP = 'INSERT' THEN
    SELECT max_custom_domains INTO v_max_domains
    FROM public.business_entitlements
    WHERE business_id = NEW.business_id
    FOR UPDATE;

    v_max_domains := COALESCE(v_max_domains, 0);

    SELECT COUNT(*) INTO v_current_count
    FROM public.business_domains
    WHERE business_id = NEW.business_id
      AND dns_status <> 'disabled';

    IF v_current_count >= v_max_domains THEN
      RAISE EXCEPTION 'Limite máximo de domínios customizados (%) atingido para este portfólio.', v_max_domains
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.is_primary = true THEN
    UPDATE public.business_domains
    SET is_primary = false
    WHERE business_id = NEW.business_id
      AND app_scope = NEW.app_scope
      AND id <> NEW.id
      AND is_primary = true;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_before_business_domain_write ON public.business_domains;
CREATE TRIGGER trg_before_business_domain_write
BEFORE INSERT OR UPDATE ON public.business_domains
FOR EACH ROW EXECUTE FUNCTION public.trg_before_business_domain_write();

-- Trigger updated_at para business_brandings
CREATE OR REPLACE FUNCTION public.trg_touch_business_whitelabel_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_business_brandings_updated_at ON public.business_brandings;
CREATE TRIGGER trg_touch_business_brandings_updated_at
BEFORE UPDATE ON public.business_brandings
FOR EACH ROW EXECUTE FUNCTION public.trg_touch_business_whitelabel_updated_at();

-- 9. Funções Auxiliares de Autorização (InitPlan + search_path fixo + menor privilégio)
CREATE OR REPLACE FUNCTION public.is_business_active_member(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_organizations bo
    WHERE bo.id = p_business_id
      AND bo.owner_user_id = (SELECT auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.business_members bm
    WHERE bm.business_id = p_business_id
      AND bm.user_id = (SELECT auth.uid())
      AND bm.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_business_whitelabel_admin(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    EXISTS (
      SELECT 1 FROM public.business_organizations bo
      WHERE bo.id = p_business_id
        AND bo.owner_user_id = (SELECT auth.uid())
    ) OR EXISTS (
      SELECT 1 FROM public.business_members bm
      WHERE bm.business_id = p_business_id
        AND bm.user_id = (SELECT auth.uid())
        AND bm.business_role IN ('business_owner', 'business_admin')
        AND bm.is_active = true
    )
  ) AND EXISTS (
    SELECT 1 FROM public.business_entitlements be
    WHERE be.business_id = p_business_id
      AND be.whitelabel_enabled = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_business_active_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_active_member(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_business_whitelabel_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_whitelabel_admin(UUID) TO authenticated, service_role;

-- 10. Row Level Security (Zero auth_rls_initplan e Zero multiple_permissive_policies)
ALTER TABLE public.business_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_brandings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_whitelabel_preview_tokens ENABLE ROW LEVEL SECURITY;

-- 10.1 business_entitlements (SOMENTE SELECT para autenticados)
DROP POLICY IF EXISTS "business_entitlements_select" ON public.business_entitlements;
CREATE POLICY "business_entitlements_select"
  ON public.business_entitlements FOR SELECT
  TO authenticated
  USING (public.is_business_active_member(business_id));

-- 10.2 business_brandings
DROP POLICY IF EXISTS "business_brandings_select" ON public.business_brandings;
DROP POLICY IF EXISTS "business_brandings_insert" ON public.business_brandings;
DROP POLICY IF EXISTS "business_brandings_update" ON public.business_brandings;
DROP POLICY IF EXISTS "business_brandings_delete" ON public.business_brandings;

CREATE POLICY "business_brandings_select"
  ON public.business_brandings FOR SELECT
  TO authenticated
  USING (public.is_business_active_member(business_id));

CREATE POLICY "business_brandings_insert"
  ON public.business_brandings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_business_whitelabel_admin(business_id));

CREATE POLICY "business_brandings_update"
  ON public.business_brandings FOR UPDATE
  TO authenticated
  USING (public.is_business_whitelabel_admin(business_id))
  WITH CHECK (public.is_business_whitelabel_admin(business_id));

CREATE POLICY "business_brandings_delete"
  ON public.business_brandings FOR DELETE
  TO authenticated
  USING (public.is_business_whitelabel_admin(business_id));

-- 10.3 business_domains
DROP POLICY IF EXISTS "business_domains_select" ON public.business_domains;
DROP POLICY IF EXISTS "business_domains_insert" ON public.business_domains;
DROP POLICY IF EXISTS "business_domains_update" ON public.business_domains;
DROP POLICY IF EXISTS "business_domains_delete" ON public.business_domains;

CREATE POLICY "business_domains_select"
  ON public.business_domains FOR SELECT
  TO authenticated
  USING (public.is_business_active_member(business_id));

CREATE POLICY "business_domains_insert"
  ON public.business_domains FOR INSERT
  TO authenticated
  WITH CHECK (public.is_business_whitelabel_admin(business_id));

CREATE POLICY "business_domains_update"
  ON public.business_domains FOR UPDATE
  TO authenticated
  USING (public.is_business_whitelabel_admin(business_id))
  WITH CHECK (public.is_business_whitelabel_admin(business_id));

CREATE POLICY "business_domains_delete"
  ON public.business_domains FOR DELETE
  TO authenticated
  USING (public.is_business_whitelabel_admin(business_id));

-- 10.4 business_whitelabel_preview_tokens
DROP POLICY IF EXISTS "bwpt_select" ON public.business_whitelabel_preview_tokens;
DROP POLICY IF EXISTS "bwpt_delete" ON public.business_whitelabel_preview_tokens;

CREATE POLICY "bwpt_select"
  ON public.business_whitelabel_preview_tokens FOR SELECT
  TO authenticated
  USING (public.is_business_whitelabel_admin(business_id));

CREATE POLICY "bwpt_delete"
  ON public.business_whitelabel_preview_tokens FOR DELETE
  TO authenticated
  USING (public.is_business_whitelabel_admin(business_id));

-- 11. Concessões Explícitas (GRANT Data API)
GRANT SELECT ON public.business_entitlements TO authenticated;
GRANT ALL ON public.business_entitlements TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_brandings TO authenticated;
GRANT ALL ON public.business_brandings TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_domains TO authenticated;
GRANT ALL ON public.business_domains TO service_role;

GRANT SELECT, DELETE ON public.business_whitelabel_preview_tokens TO authenticated;
GRANT ALL ON public.business_whitelabel_preview_tokens TO service_role;

-- 12. Supabase Storage Bucket: branding-assets (Leitura pública, escrita restrita)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'branding-assets',
  'branding-assets',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon']::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "branding_assets_public_read" ON storage.objects;
DROP POLICY IF EXISTS "branding_assets_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "branding_assets_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "branding_assets_admin_delete" ON storage.objects;

CREATE POLICY "branding_assets_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'branding-assets');

CREATE POLICY "branding_assets_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'branding-assets'
    AND public.is_business_whitelabel_admin(public.safe_uuid((storage.foldername(name))[1]))
  );

CREATE POLICY "branding_assets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'branding-assets'
    AND public.is_business_whitelabel_admin(public.safe_uuid((storage.foldername(name))[1]))
  )
  WITH CHECK (
    bucket_id = 'branding-assets'
    AND public.is_business_whitelabel_admin(public.safe_uuid((storage.foldername(name))[1]))
  );

CREATE POLICY "branding_assets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'branding-assets'
    AND public.is_business_whitelabel_admin(public.safe_uuid((storage.foldername(name))[1]))
  );

-- 13. Helper Interno para Construir Payload Visual Público (Reutilizado pelas RPCs)
CREATE OR REPLACE FUNCTION public.build_public_branding_payload(
  p_business_id UUID,
  p_snapshot JSONB,
  p_version INTEGER,
  p_app_scope TEXT DEFAULT 'crm',
  p_override_mode TEXT DEFAULT 'inherit_with_unit_logo',
  p_hide_crm_billing_ui BOOLEAN DEFAULT true,
  p_hide_powered_by_allowed BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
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
    'crm_origin', (
      SELECT 'https://' || bd_crm.hostname
      FROM public.business_domains bd_crm
      WHERE bd_crm.business_id = p_business_id
        AND bd_crm.app_scope = 'crm'
        AND bd_crm.dns_status = 'active'
      ORDER BY bd_crm.is_primary DESC, bd_crm.created_at ASC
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

REVOKE ALL ON FUNCTION public.build_public_branding_payload(UUID, JSONB, INTEGER, TEXT, TEXT, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.build_public_branding_payload(UUID, JSONB, INTEGER, TEXT, TEXT, BOOLEAN, BOOLEAN) TO service_role;

-- 14. RPC Pública: Resolver Branding pelo Hostname
CREATE OR REPLACE FUNCTION public.get_public_branding_by_host(
  p_hostname TEXT,
  p_scope TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_host TEXT;
  v_row RECORD;
BEGIN
  IF p_hostname IS NULL OR TRIM(p_hostname) = '' THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  v_clean_host := split_part(lower(trim(p_hostname)), ':', 1);

  SELECT
    bd.business_id,
    bd.app_scope,
    bb.published_snapshot,
    bb.version,
    be.hide_crm_billing_ui,
    be.hide_powered_by_allowed
  INTO v_row
  FROM public.business_domains bd
  JOIN public.business_organizations bo ON bo.id = bd.business_id
  JOIN public.business_entitlements be ON be.business_id = bd.business_id
  JOIN public.business_brandings bb ON bb.business_id = bd.business_id
  WHERE bd.hostname = v_clean_host
    AND bd.dns_status = 'active'
    AND (p_scope IS NULL OR bd.app_scope = p_scope)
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
    v_row.app_scope,
    'inherit_with_unit_logo',
    v_row.hide_crm_billing_ui,
    v_row.hide_powered_by_allowed
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_branding_by_host(TEXT, TEXT) TO anon, authenticated, service_role;

-- 15. RPC Pública: Resolver Branding Efetivo por Clínica (usado após login no app.doctte.com, portais e e-mails)
CREATE OR REPLACE FUNCTION public.get_clinic_effective_branding(p_clinic_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF p_clinic_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  SELECT
    bca.business_id,
    bca.branding_override_mode,
    bb.published_snapshot,
    bb.version,
    be.hide_crm_billing_ui,
    be.hide_powered_by_allowed
  INTO v_row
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
  ORDER BY
    EXISTS (
      SELECT 1 FROM public.business_domains bd
      WHERE bd.business_id = bca.business_id
        AND bd.app_scope = 'crm'
        AND bd.dns_status = 'active'
    ) DESC,
    bca.linked_at ASC
  LIMIT 1;

  IF v_row.business_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  RETURN public.build_public_branding_payload(
    v_row.business_id,
    v_row.published_snapshot,
    v_row.version,
    'crm',
    v_row.branding_override_mode,
    v_row.hide_crm_billing_ui,
    v_row.hide_powered_by_allowed
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_clinic_effective_branding(UUID) TO anon, authenticated, service_role;

-- 16. RPC Autenticada: Publicar Rascunho de Branding (Snapshot Atômico)
CREATE OR REPLACE FUNCTION public.publish_business_branding(p_business_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
    'pdf_footer_text', v_brand.pdf_footer_text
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

REVOKE ALL ON FUNCTION public.publish_business_branding(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_business_branding(UUID) TO authenticated, service_role;

-- 17. RPCs de Preview Seguro (Rascunho antes de publicar / propagar DNS)
CREATE OR REPLACE FUNCTION public.create_whitelabel_preview_token(p_business_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  -- Limpar tokens expirados deste portfólio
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
    'pdf_footer_text', v_brand.pdf_footer_text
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

REVOKE ALL ON FUNCTION public.create_whitelabel_preview_token(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_whitelabel_preview_token(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resolve_whitelabel_preview_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF p_token IS NULL OR TRIM(p_token) = '' THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  SELECT
    t.business_id,
    t.snapshot,
    be.hide_crm_billing_ui,
    be.hide_powered_by_allowed
  INTO v_row
  FROM public.business_whitelabel_preview_tokens t
  JOIN public.business_entitlements be ON be.business_id = t.business_id
  WHERE t.token = TRIM(p_token)
    AND t.expires_at > now()
    AND be.whitelabel_enabled = true
  LIMIT 1;

  IF v_row.business_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false);
  END IF;

  RETURN public.build_public_branding_payload(
    v_row.business_id,
    v_row.snapshot,
    0,
    'crm',
    'inherit_with_unit_logo',
    v_row.hide_crm_billing_ui,
    v_row.hide_powered_by_allowed
  ) || jsonb_build_object('is_preview', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_whitelabel_preview_token(TEXT) TO anon, authenticated, service_role;

-- 18. RPC para Isolamento Estrito de Clínicas em Domínio Customizado do CRM
CREATE OR REPLACE FUNCTION public.get_holding_clinic_ids_by_host(p_hostname TEXT)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT bca.clinic_id
  FROM public.business_domains bd
  JOIN public.business_organizations bo ON bo.id = bd.business_id
  JOIN public.business_entitlements be ON be.business_id = bd.business_id
  JOIN public.business_clinic_assets bca ON bca.business_id = bd.business_id
  WHERE bd.hostname = split_part(lower(trim(p_hostname)), ':', 1)
    AND bd.dns_status = 'active'
    AND bo.is_active = true
    AND be.whitelabel_enabled = true
    AND bca.connection_status = 'active';
$$;

REVOKE ALL ON FUNCTION public.get_holding_clinic_ids_by_host(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_holding_clinic_ids_by_host(TEXT) TO authenticated, service_role;

-- 19. Atualização de connect_clinic_by_id e manage_clinic_business_link com Trava max_active_clinics
CREATE OR REPLACE FUNCTION public.connect_clinic_by_id(
  p_business_id UUID,
  p_clinic_identifier TEXT,
  p_connection_pin TEXT DEFAULT NULL,
  p_alias_name TEXT DEFAULT NULL,
  p_region_group TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_is_biz_admin BOOLEAN;
  v_target_clinic RECORD;
  v_is_clinic_owner BOOLEAN;
  v_final_status TEXT;
  v_asset_id UUID;
  v_max_clinics INTEGER;
  v_active_count INTEGER;
  v_existing_status TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  SELECT (
    EXISTS (
      SELECT 1 FROM public.business_organizations
      WHERE id = p_business_id AND owner_user_id = v_caller_id
    ) OR EXISTS (
      SELECT 1 FROM public.business_members
      WHERE business_id = p_business_id
        AND user_id = v_caller_id
        AND business_role IN ('business_owner', 'business_admin')
        AND is_active = true
    )
  ) INTO v_is_biz_admin;

  IF NOT v_is_biz_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão administrativa neste portfólio Business.');
  END IF;

  SELECT id, name, short_code, business_connection_pin
  INTO v_target_clinic
  FROM public.clinics
  WHERE id::text = TRIM(p_clinic_identifier)
     OR UPPER(short_code) = UPPER(TRIM(p_clinic_identifier))
  LIMIT 1;

  IF v_target_clinic.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nenhuma clínica encontrada com o ID informado.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = v_target_clinic.id
      AND user_id = v_caller_id
      AND role IN ('owner', 'admin')
      AND is_active = true
  ) INTO v_is_clinic_owner;

  IF v_is_clinic_owner THEN
    v_final_status := 'active';
  ELSIF p_connection_pin IS NOT NULL AND TRIM(p_connection_pin) = v_target_clinic.business_connection_pin THEN
    v_final_status := 'active';
  ELSE
    v_final_status := 'pending_approval';
  END IF;

  -- Trava transacional de limite contratado de clínicas ativas
  IF v_final_status = 'active' THEN
    SELECT max_active_clinics INTO v_max_clinics
    FROM public.business_entitlements
    WHERE business_id = p_business_id
    FOR UPDATE;

    v_max_clinics := COALESCE(v_max_clinics, 3);

    SELECT connection_status INTO v_existing_status
    FROM public.business_clinic_assets
    WHERE business_id = p_business_id AND clinic_id = v_target_clinic.id;

    IF v_existing_status IS DISTINCT FROM 'active' THEN
      SELECT COUNT(*) INTO v_active_count
      FROM public.business_clinic_assets
      WHERE business_id = p_business_id AND connection_status = 'active';

      IF v_active_count >= v_max_clinics THEN
        RETURN jsonb_build_object(
          'success', false,
          'error', format('Limite de %s clínicas ativas atingido no plano atual. Solicite expansão de unidades.', v_max_clinics)
        );
      END IF;
    END IF;
  END IF;

  INSERT INTO public.business_clinic_assets (
    business_id,
    clinic_id,
    alias_name,
    region_group,
    connection_status,
    linked_by,
    approved_by,
    linked_at
  )
  VALUES (
    p_business_id,
    v_target_clinic.id,
    COALESCE(NULLIF(TRIM(p_alias_name), ''), v_target_clinic.name),
    p_region_group,
    v_final_status,
    v_caller_id,
    CASE WHEN v_final_status = 'active' THEN v_caller_id ELSE NULL END,
    now()
  )
  ON CONFLICT (business_id, clinic_id) DO UPDATE
  SET
    connection_status = EXCLUDED.connection_status,
    alias_name = COALESCE(EXCLUDED.alias_name, public.business_clinic_assets.alias_name),
    region_group = COALESCE(EXCLUDED.region_group, public.business_clinic_assets.region_group),
    approved_by = COALESCE(EXCLUDED.approved_by, public.business_clinic_assets.approved_by)
  RETURNING id INTO v_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', v_asset_id,
    'clinic_id', v_target_clinic.id,
    'clinic_name', v_target_clinic.name,
    'short_code', v_target_clinic.short_code,
    'status', v_final_status,
    'message', CASE
      WHEN v_final_status = 'active' THEN 'Clínica conectada ao Business Doctte com sucesso.'
      ELSE 'Solicitação de vínculo enviada. Aguardando aprovação do administrador da clínica.'
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.connect_clinic_by_id(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.connect_clinic_by_id(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.manage_clinic_business_link(
  p_asset_id UUID,
  p_action TEXT,
  p_access_level TEXT DEFAULT 'full_management'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset RECORD;
  v_new_status TEXT;
  v_max_clinics INTEGER;
  v_active_count INTEGER;
BEGIN
  SELECT * INTO v_asset
  FROM public.business_clinic_assets
  WHERE id = p_asset_id
  LIMIT 1;

  IF v_asset.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Vínculo não encontrado.');
  END IF;

  IF NOT public.is_crm_clinic_admin(v_asset.clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Apenas o proprietário ou administrador da clínica pode gerenciar este vínculo.');
  END IF;

  IF p_access_level NOT IN ('full_management', 'analytics_only', 'marketing_and_leads', 'financial_only') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nível de acesso inválido.');
  END IF;

  CASE p_action
    WHEN 'approve' THEN v_new_status := 'active';
    WHEN 'reject' THEN v_new_status := 'revoked';
    WHEN 'revoke' THEN v_new_status := 'revoked';
    WHEN 'suspend' THEN v_new_status := 'suspended';
    WHEN 'update_scope' THEN v_new_status := v_asset.connection_status;
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'Ação desconhecida.');
  END CASE;

  IF p_action = 'approve' AND v_asset.connection_status IS DISTINCT FROM 'active' THEN
    SELECT max_active_clinics INTO v_max_clinics
    FROM public.business_entitlements
    WHERE business_id = v_asset.business_id
    FOR UPDATE;

    v_max_clinics := COALESCE(v_max_clinics, 3);

    SELECT COUNT(*) INTO v_active_count
    FROM public.business_clinic_assets
    WHERE business_id = v_asset.business_id AND connection_status = 'active';

    IF v_active_count >= v_max_clinics THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', format('A rede atingiu o limite máximo de %s clínicas ativas.', v_max_clinics)
      );
    END IF;
  END IF;

  UPDATE public.business_clinic_assets
  SET
    connection_status = v_new_status,
    access_level = p_access_level,
    approved_by = CASE WHEN p_action = 'approve' THEN (SELECT auth.uid()) ELSE approved_by END
  WHERE id = p_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', p_asset_id,
    'status', v_new_status,
    'access_level', p_access_level
  );
END;
$$;

REVOKE ALL ON FUNCTION public.manage_clinic_business_link(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_clinic_business_link(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.trg_init_business_whitelabel_defaults() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_before_business_domain_write() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
