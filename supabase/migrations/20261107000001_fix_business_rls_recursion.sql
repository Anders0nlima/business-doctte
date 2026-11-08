-- ============================================================================
-- FIX DEFINITIVO: Elimina a recursão mútua do RLS no Postgres
-- ============================================================================

-- 1. Dropar todas as políticas com recursão
DROP POLICY IF EXISTS "Membros podem ver membros da mesma organização" ON public.business_members;
DROP POLICY IF EXISTS "Admins podem gerenciar membros" ON public.business_members;
DROP POLICY IF EXISTS "Membros podem ver sua organização" ON public.business_organizations;
DROP POLICY IF EXISTS "Owners podem atualizar sua organização" ON public.business_organizations;
DROP POLICY IF EXISTS "Membros podem ver ativos da organização" ON public.business_clinic_assets;
DROP POLICY IF EXISTS "Admins podem gerenciar ativos da organização" ON public.business_clinic_assets;
DROP POLICY IF EXISTS "Membros podem ver permissoes por ativo" ON public.business_member_asset_permissions;

DROP POLICY IF EXISTS "business_members_user_select" ON public.business_members;
DROP POLICY IF EXISTS "business_members_admin_all" ON public.business_members;
DROP POLICY IF EXISTS "business_organizations_select" ON public.business_organizations;
DROP POLICY IF EXISTS "business_organizations_insert" ON public.business_organizations;
DROP POLICY IF EXISTS "business_organizations_update" ON public.business_organizations;
DROP POLICY IF EXISTS "business_clinic_assets_select" ON public.business_clinic_assets;
DROP POLICY IF EXISTS "business_clinic_assets_all" ON public.business_clinic_assets;
DROP POLICY IF EXISTS "business_member_asset_permissions_select" ON public.business_member_asset_permissions;

-- 2. Políticas de business_members (SEM SUBQUERY = ZERO RECURSÃO)
CREATE POLICY "business_members_user_select"
  ON public.business_members FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "business_members_admin_all"
  ON public.business_members FOR ALL
  TO authenticated
  USING (
    business_role IN ('business_owner', 'business_admin')
    AND user_id = auth.uid()
  );

-- 3. Políticas de business_organizations
CREATE POLICY "business_organizations_select"
  ON public.business_organizations FOR SELECT
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR id IN (
      SELECT business_id FROM public.business_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "business_organizations_insert"
  ON public.business_organizations FOR INSERT
  TO authenticated
  WITH CHECK (owner_user_id = auth.uid());

CREATE POLICY "business_organizations_update"
  ON public.business_organizations FOR UPDATE
  TO authenticated
  USING (owner_user_id = auth.uid());

-- 4. Políticas de business_clinic_assets
CREATE POLICY "business_clinic_assets_select"
  ON public.business_clinic_assets FOR SELECT
  TO authenticated
  USING (
    business_id IN (
      SELECT business_id FROM public.business_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "business_clinic_assets_all"
  ON public.business_clinic_assets FOR ALL
  TO authenticated
  USING (
    business_id IN (
      SELECT business_id FROM public.business_members
      WHERE user_id = auth.uid() AND business_role IN ('business_owner', 'business_admin')
    )
  );

-- 5. Políticas de business_member_asset_permissions
CREATE POLICY "business_member_asset_permissions_select"
  ON public.business_member_asset_permissions FOR SELECT
  TO authenticated
  USING (
    business_member_id IN (
      SELECT id FROM public.business_members WHERE user_id = auth.uid()
    )
  );
