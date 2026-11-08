-- ============================================================================
-- MIGRATION: INFRAESTRUTURA BUSINESS DOCTTE (META BUSINESS SUITE ARCHITECTURE)
-- ============================================================================

-- 1. Adicionar código de conexão rápida na tabela clinics existente
ALTER TABLE public.clinics
ADD COLUMN IF NOT EXISTS short_code TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS business_connection_pin TEXT;

-- Gerar short_code amigável (ex: DOC-A1B2C3) para clínicas existentes que ainda não possuem
UPDATE public.clinics
SET
  short_code = 'DOC-' || UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 6)),
  business_connection_pin = LPAD((FLOOR(RANDOM() * 900000) + 100000)::text, 6, '0')
WHERE short_code IS NULL;

-- Trigger para gerar automaticamente short_code e PIN em novas clínicas
CREATE OR REPLACE FUNCTION public.generate_clinic_short_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.short_code IS NULL THEN
    NEW.short_code := 'DOC-' || UPPER(SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 6));
  END IF;
  IF NEW.business_connection_pin IS NULL THEN
    NEW.business_connection_pin := LPAD((FLOOR(RANDOM() * 900000) + 100000)::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_clinic_short_code ON public.clinics;
CREATE TRIGGER trg_generate_clinic_short_code
BEFORE INSERT ON public.clinics
FOR EACH ROW EXECUTE FUNCTION public.generate_clinic_short_code();

-- 2. Tabela de Portfólios Empresariais (Equivalente ao Business Manager da Meta)
CREATE TABLE IF NOT EXISTS public.business_organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT,
  tax_id TEXT, -- CNPJ da Holding / Rede
  slug TEXT UNIQUE,
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  logo_url TEXT,
  primary_niche TEXT DEFAULT 'multidisciplinar',
  settings JSONB DEFAULT '{}'::jsonb,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Tabela de Pessoas do Business (Membros Corporativos)
CREATE TABLE IF NOT EXISTS public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  email TEXT,
  business_role TEXT NOT NULL DEFAULT 'analyst'
    CHECK (business_role IN ('business_owner', 'business_admin', 'finance_director', 'marketing_manager', 'call_center_supervisor', 'analyst')),
  has_all_clinics_access BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (business_id, user_id)
);

-- 4. Tabela de Clínicas Conectadas ao Business (Ativos Vinculados por ID)
CREATE TABLE IF NOT EXISTS public.business_clinic_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  alias_name TEXT, -- Nome customizado da unidade na rede (ex: "Unidade Jardins")
  region_group TEXT, -- Agrupador regional (ex: "São Paulo", "Sul", "Franquias")
  connection_status TEXT NOT NULL DEFAULT 'active'
    CHECK (connection_status IN ('pending_approval', 'active', 'suspended', 'revoked')),
  access_level TEXT NOT NULL DEFAULT 'full_management'
    CHECK (access_level IN ('full_management', 'analytics_only', 'marketing_and_leads', 'financial_only')),
  linked_by UUID REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  linked_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (business_id, clinic_id)
);

-- 5. Permissões Granulares de Membros por Ativo (Qual pessoa acessa qual clínica no Business)
CREATE TABLE IF NOT EXISTS public.business_member_asset_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_member_id UUID NOT NULL REFERENCES public.business_members(id) ON DELETE CASCADE,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  can_view_financials BOOLEAN DEFAULT false,
  can_view_clinical_kpis BOOLEAN DEFAULT true,
  can_manage_leads_inbox BOOLEAN DEFAULT true,
  can_manage_marketing BOOLEAN DEFAULT false,
  can_SingleSignOn_to_clinic BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (business_member_id, clinic_id)
);

-- ============================================================================
-- 6. FUNÇÃO RPC: CONECTAR CLÍNICA POR ID (FLUXO META BUSINESS SUITE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.connect_clinic_by_id(
  p_business_id UUID,
  p_clinic_identifier TEXT, -- Aceita UUID da clínica OU short_code (ex: DOC-1A2B3C)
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
  v_caller_id UUID := auth.uid();
  v_is_biz_admin BOOLEAN;
  v_target_clinic RECORD;
  v_is_clinic_owner BOOLEAN;
  v_final_status TEXT;
  v_asset_id UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  -- 1. Verificar se quem chama é owner ou admin do Business
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = p_business_id
      AND user_id = v_caller_id
      AND business_role IN ('business_owner', 'business_admin')
      AND is_active = true
  ) INTO v_is_biz_admin;

  IF NOT v_is_biz_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão administrativa neste portfólio Business.');
  END IF;

  -- 2. Localizar a clínica pelo UUID ou pelo Short Code (ex: DOC-XXXXXX)
  SELECT id, name, short_code, business_connection_pin
  INTO v_target_clinic
  FROM public.clinics
  WHERE id::text = TRIM(p_clinic_identifier)
     OR UPPER(short_code) = UPPER(TRIM(p_clinic_identifier))
  LIMIT 1;

  IF v_target_clinic.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nenhuma clínica encontrada com o ID informado.');
  END IF;

  -- 3. Verificar se o usuário já é Owner/Admin dessa clínica no CRM Doctte
  SELECT EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = v_target_clinic.id
      AND user_id = v_caller_id
      AND role IN ('owner', 'admin')
      AND is_active = true
  ) INTO v_is_clinic_owner;

  -- 4. Determinar aprovação imediata vs solicitação pendente
  IF v_is_clinic_owner THEN
    v_final_status := 'active';
  ELSIF p_connection_pin IS NOT NULL AND TRIM(p_connection_pin) = v_target_clinic.business_connection_pin THEN
    v_final_status := 'active';
  ELSE
    v_final_status := 'pending_approval';
  END IF;

  -- 5. Inserir ou atualizar vínculo na tabela business_clinic_assets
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
    region_group = COALESCE(EXCLUDED.region_group, public.business_clinic_assets.region_group)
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

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.business_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_clinic_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_member_asset_permissions ENABLE ROW LEVEL SECURITY;

-- Funções SECURITY DEFINER para quebrar a recursão mútua do RLS
CREATE OR REPLACE FUNCTION public.get_user_business_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT business_id FROM public.business_members WHERE user_id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.get_user_admin_business_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT business_id FROM public.business_members
  WHERE user_id = auth.uid() AND business_role IN ('business_owner', 'business_admin') AND is_active = true;
$$;

-- Políticas de RLS básicas
CREATE POLICY "Membros podem ver sua organização"
  ON public.business_organizations FOR SELECT
  USING (
    id IN (SELECT public.get_user_business_ids())
    OR owner_user_id = auth.uid()
  );

CREATE POLICY "Owners podem atualizar sua organização"
  ON public.business_organizations FOR UPDATE
  USING (owner_user_id = auth.uid());

CREATE POLICY "Membros podem ver membros da mesma organização"
  ON public.business_members FOR SELECT
  USING (
    user_id = auth.uid()
    OR business_id IN (SELECT public.get_user_business_ids())
  );

CREATE POLICY "Admins podem gerenciar membros"
  ON public.business_members FOR ALL
  USING (
    business_id IN (SELECT public.get_user_admin_business_ids())
  );

CREATE POLICY "Membros podem ver ativos da organização"
  ON public.business_clinic_assets FOR SELECT
  USING (
    business_id IN (SELECT public.get_user_business_ids())
  );

CREATE POLICY "Admins podem gerenciar ativos da organização"
  ON public.business_clinic_assets FOR ALL
  USING (
    business_id IN (SELECT public.get_user_admin_business_ids())
  );

CREATE POLICY "Membros podem ver permissoes por ativo"
  ON public.business_member_asset_permissions FOR SELECT
  USING (
    business_member_id IN (
      SELECT id FROM public.business_members
      WHERE user_id = auth.uid() OR business_id IN (SELECT public.get_user_business_ids())
    )
  );
