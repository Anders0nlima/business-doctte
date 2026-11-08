-- ============================================================================
-- MIGRATION: GOVERNANÇA DO CRM DOCTTE SOBRE VÍNCULOS BUSINESS
-- Arquivo: supabase/migrations/20261107000002_business_crm_governance.sql
-- ============================================================================

-- 1. Função auxiliar SECURITY DEFINER para checar se o usuário é Owner/Admin da clínica no CRM
CREATE OR REPLACE FUNCTION public.is_crm_clinic_admin(p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = p_clinic_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'admin')
      AND is_active = true
  );
END;
$$;

-- 2. Permitir que o Owner/Admin da clínica no CRM veja os vínculos (ativos ou pendentes) da sua clínica
DROP POLICY IF EXISTS "clinic_admins_view_business_links" ON public.business_clinic_assets;
CREATE POLICY "clinic_admins_view_business_links"
  ON public.business_clinic_assets FOR SELECT
  TO authenticated
  USING (public.is_crm_clinic_admin(clinic_id));

-- 3. Permitir que o Owner/Admin da clínica veja o nome das organizações que solicitaram vínculo à sua clínica
DROP POLICY IF EXISTS "clinic_admins_view_requesting_orgs" ON public.business_organizations;
CREATE POLICY "clinic_admins_view_requesting_orgs"
  ON public.business_organizations FOR SELECT
  TO authenticated
  USING (
    id IN (
      SELECT business_id FROM public.business_clinic_assets
      WHERE public.is_crm_clinic_admin(clinic_id)
    )
  );

-- 4. RPC: Regerar PIN de Pareamento da Clínica (Segurança Cenário 2)
CREATE OR REPLACE FUNCTION public.regenerate_clinic_connection_pin(p_clinic_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_pin TEXT;
  v_short_code TEXT;
BEGIN
  IF NOT public.is_crm_clinic_admin(p_clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão de administrador nesta clínica.');
  END IF;

  v_new_pin := LPAD((FLOOR(RANDOM() * 900000) + 100000)::text, 6, '0');

  UPDATE public.clinics
  SET
    business_connection_pin = v_new_pin,
    short_code = COALESCE(short_code, 'DOC-' || UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 6)))
  WHERE id = p_clinic_id
  RETURNING short_code INTO v_short_code;

  RETURN jsonb_build_object(
    'success', true,
    'short_code', v_short_code,
    'new_pin', v_new_pin
  );
END;
$$;

-- 5. RPC: Aprovar, Recusar, Alterar Escopo ou Revogar Vínculo Business pelo CRM (Cenários 3 e 5)
CREATE OR REPLACE FUNCTION public.manage_clinic_business_link(
  p_asset_id UUID,
  p_action TEXT, -- 'approve' | 'reject' | 'revoke' | 'suspend' | 'update_scope'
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

  UPDATE public.business_clinic_assets
  SET
    connection_status = v_new_status,
    access_level = p_access_level,
    approved_by = CASE WHEN p_action = 'approve' THEN auth.uid() ELSE approved_by END
  WHERE id = p_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', p_asset_id,
    'status', v_new_status,
    'access_level', p_access_level
  );
END;
$$;
