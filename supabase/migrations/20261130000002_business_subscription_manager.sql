-- ============================================================================
-- MIGRATION: GESTOR DE ASSINATURAS HOLDING, FATURA EM LOTE & POOL PIX
-- Projeto Compartilhado: CRM Doctte + Business Doctte
-- Regras aplicadas: (SELECT auth.uid()), zero policies sobrepostas,
-- SET search_path = public, menor privilégio SECURITY DEFINER, índices em FKs.
-- ============================================================================

-- 1. Tabelas da Holding (Assinatura White-Label/Rede + Carteira Pool Corporativa)
CREATE TABLE IF NOT EXISTS public.business_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL DEFAULT 'standard'
    CHECK (plan_tier IN ('standard', 'network', 'whitelabel', 'enterprise')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN (
      'pending',
      'trial',
      'active',
      'past_due',
      'past_due_grace',
      'past_due_restricted',
      'past_due_locked',
      'canceled',
      'expired'
    )),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly'
    CHECK (billing_cycle IN ('monthly', 'annual')),
  extra_clinic_slots INTEGER NOT NULL DEFAULT 0 CHECK (extra_clinic_slots >= 0),
  extra_domain_slots INTEGER NOT NULL DEFAULT 0 CHECK (extra_domain_slots >= 0),
  preferred_payment_method TEXT DEFAULT 'pix',
  payment_gateway TEXT DEFAULT NULL,
  payment_gateway_subscription_id TEXT DEFAULT NULL,
  pending_plan_change TEXT DEFAULT NULL,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  grace_period_ends_at TIMESTAMPTZ,
  dunning_stage TEXT DEFAULT 'none',
  canceled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_pool_wallets (
  business_id UUID PRIMARY KEY REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  prepaid_balance_brl NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (prepaid_balance_brl >= 0),
  monthly_cap_brl NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (monthly_cap_brl >= 0),
  current_cycle_allocated_brl NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  auto_topup_enabled BOOLEAN NOT NULL DEFAULT false,
  auto_topup_amount_brl NUMERIC(10,2) NOT NULL DEFAULT 100.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  clinic_id UUID REFERENCES public.clinics(id) ON DELETE SET NULL,
  entry_type TEXT NOT NULL
    CHECK (entry_type IN ('topup_pix', 'pool_allocation_to_clinic', 'usage_pool_debit', 'refund', 'manual_adjustment')),
  amount_brl NUMERIC(10,2) NOT NULL,
  balance_after_brl NUMERIC(10,2) NOT NULL,
  description TEXT NOT NULL,
  reference_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_credit_ledger_biz_created
  ON public.business_credit_ledger(business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_business_credit_ledger_clinic_id
  ON public.business_credit_ledger(clinic_id);

CREATE INDEX IF NOT EXISTS idx_business_credit_ledger_ref_invoice
  ON public.business_credit_ledger(reference_invoice_id);

ALTER TABLE public.business_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_pool_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_credit_ledger ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.business_subscriptions, public.business_pool_wallets, public.business_credit_ledger TO authenticated;
GRANT ALL ON public.business_subscriptions, public.business_pool_wallets, public.business_credit_ledger TO service_role;

-- 2. Ajuste da Torre de Controle Gratuita (Standard até 10 clínicas) & Trigger Auto-Provisionamento
ALTER TABLE public.business_entitlements
  ALTER COLUMN max_active_clinics SET DEFAULT 10;

UPDATE public.business_entitlements
SET max_active_clinics = 10, updated_at = now()
WHERE plan_tier = 'standard' AND max_active_clinics < 10;

CREATE OR REPLACE FUNCTION public.trg_init_business_subscription_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.business_subscriptions (business_id, plan_tier, status)
  VALUES (NEW.id, 'standard', 'active')
  ON CONFLICT (business_id) DO NOTHING;

  INSERT INTO public.business_pool_wallets (business_id)
  VALUES (NEW.id)
  ON CONFLICT (business_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_init_business_subscription_defaults() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_after_insert_business_org_subscriptions ON public.business_organizations;
CREATE TRIGGER trg_after_insert_business_org_subscriptions
  AFTER INSERT ON public.business_organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_init_business_subscription_defaults();

INSERT INTO public.business_subscriptions (
  business_id,
  plan_tier,
  status,
  payment_gateway,
  current_period_start,
  current_period_end
)
SELECT
  bo.id,
  COALESCE(be.plan_tier, 'standard'),
  'active',
  CASE WHEN COALESCE(be.whitelabel_enabled, false) THEN 'manual' ELSE NULL END,
  CASE WHEN COALESCE(be.whitelabel_enabled, false) THEN now() ELSE NULL END,
  CASE WHEN COALESCE(be.whitelabel_enabled, false) THEN (now() + interval '30 days') ELSE NULL END
FROM public.business_organizations bo
LEFT JOIN public.business_entitlements be ON be.business_id = bo.id
ON CONFLICT (business_id) DO NOTHING;

INSERT INTO public.business_pool_wallets (business_id)
SELECT id FROM public.business_organizations
ON CONFLICT (business_id) DO NOTHING;

-- 3. Extensão de Governança Financeira & Pool em business_clinic_assets
ALTER TABLE public.business_clinic_assets
  ADD COLUMN IF NOT EXISTS billing_management_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS billing_payer_mode TEXT NOT NULL DEFAULT 'clinic_self',
  ADD COLUMN IF NOT EXISTS billing_approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS billing_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pool_fallback_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pool_monthly_allowance_brl NUMERIC(10,2) DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bca_billing_management_status'
      AND conrelid = 'public.business_clinic_assets'::regclass
  ) THEN
    ALTER TABLE public.business_clinic_assets
      ADD CONSTRAINT chk_bca_billing_management_status
      CHECK (billing_management_status IN ('none', 'pending_clinic_approval', 'managed_by_holding'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bca_billing_payer_mode'
      AND conrelid = 'public.business_clinic_assets'::regclass
  ) THEN
    ALTER TABLE public.business_clinic_assets
      ADD CONSTRAINT chk_bca_billing_payer_mode
      CHECK (billing_payer_mode IN ('clinic_self', 'holding_consolidated'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bca_pool_monthly_allowance'
      AND conrelid = 'public.business_clinic_assets'::regclass
  ) THEN
    ALTER TABLE public.business_clinic_assets
      ADD CONSTRAINT chk_bca_pool_monthly_allowance
      CHECK (pool_monthly_allowance_brl IS NULL OR pool_monthly_allowance_brl >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bca_billing_approved_by
  ON public.business_clinic_assets(billing_approved_by);

CREATE INDEX IF NOT EXISTS idx_bca_clinic_billing_managed
  ON public.business_clinic_assets(clinic_id, connection_status, billing_management_status, billing_payer_mode);

-- Backfill seguro: apenas onde o dono da holding já é owner/admin ativo da própria clínica no CRM
UPDATE public.business_clinic_assets bca
SET
  billing_management_status = 'managed_by_holding',
  billing_approved_by = bo.owner_user_id,
  billing_approved_at = COALESCE(bca.billing_approved_at, bca.linked_at, now())
FROM public.business_organizations bo
JOIN public.clinic_members cm
  ON cm.user_id = bo.owner_user_id
 AND cm.role IN ('owner', 'admin')
 AND cm.is_active = true
WHERE bo.id = bca.business_id
  AND cm.clinic_id = bca.clinic_id
  AND bca.connection_status = 'active'
  AND bca.billing_management_status = 'none';

-- 4. Extensão das tabelas de faturamento para suportar Holding (business_id) e Lotes Multi-Clínica
ALTER TABLE public.invoices
  ALTER COLUMN clinic_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.business_organizations(id) ON DELETE CASCADE;

ALTER TABLE public.invoice_items
  ALTER COLUMN clinic_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS target_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_action_meta JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.payment_methods
  ALTER COLUMN clinic_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.business_organizations(id) ON DELETE CASCADE;

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.business_organizations(id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_invoices_scope' AND conrelid = 'public.invoices'::regclass
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT chk_invoices_scope CHECK (clinic_id IS NOT NULL OR business_id IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_invoice_items_scope' AND conrelid = 'public.invoice_items'::regclass
  ) THEN
    ALTER TABLE public.invoice_items
      ADD CONSTRAINT chk_invoice_items_scope CHECK (clinic_id IS NOT NULL OR business_id IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_payment_methods_scope' AND conrelid = 'public.payment_methods'::regclass
  ) THEN
    ALTER TABLE public.payment_methods
      ADD CONSTRAINT chk_payment_methods_scope CHECK (clinic_id IS NOT NULL OR business_id IS NOT NULL);
  END IF;
END $$;

ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_invoice_type_check;
ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_invoice_type_check CHECK (
    invoice_type IN (
      'subscription_renewal',
      'prepaid_topup',
      'overage_closing',
      'addon',
      'plan_upgrade_prorata',
      'holding_subscription',
      'holding_pool_topup',
      'holding_addon',
      'holding_batch'
    )
  );

ALTER TABLE public.invoice_items DROP CONSTRAINT IF EXISTS invoice_items_item_type_check;
ALTER TABLE public.invoice_items
  ADD CONSTRAINT invoice_items_item_type_check CHECK (
    item_type IN (
      'base_plan',
      'addon_seat',
      'addon_setup',
      'usage_overage',
      'prepaid_topup',
      'prepaid_credit_applied',
      'referral_discount',
      'prorata_adjustment',
      'holding_plan',
      'holding_addon',
      'holding_batch_unit',
      'holding_pool_topup'
    )
  );

ALTER TABLE public.credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_entry_type_check;
ALTER TABLE public.credit_ledger
  ADD CONSTRAINT credit_ledger_entry_type_check CHECK (
    entry_type IN (
      'topup_pix',
      'promo_credit',
      'referral_bonus',
      'usage_debit',
      'refund',
      'adjustment',
      'holding_pool_allocation'
    )
  );

CREATE INDEX IF NOT EXISTS idx_invoices_business_created
  ON public.invoices(business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_invoice_items_business_id
  ON public.invoice_items(business_id);

CREATE INDEX IF NOT EXISTS idx_invoice_items_target_invoice_id
  ON public.invoice_items(target_invoice_id);

CREATE INDEX IF NOT EXISTS idx_payment_methods_business_id
  ON public.payment_methods(business_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_business_id
  ON public.payment_transactions(business_id);

-- 5. Funções de Autorização Billing (CRM + Business Holding)
CREATE OR REPLACE FUNCTION public.is_business_billing_admin(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_business_id IS NULL OR (SELECT auth.uid()) IS NULL THEN false
    ELSE (
      EXISTS (
        SELECT 1 FROM public.business_organizations bo
        WHERE bo.id = p_business_id
          AND bo.owner_user_id = (SELECT auth.uid())
          AND bo.is_active = true
      )
      OR EXISTS (
        SELECT 1 FROM public.business_members bm
        WHERE bm.business_id = p_business_id
          AND bm.user_id = (SELECT auth.uid())
          AND bm.is_active = true
          AND bm.business_role IN ('business_owner', 'business_admin', 'finance_director')
      )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_user_manage_clinic_billing(p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_clinic_id IS NULL OR (SELECT auth.uid()) IS NULL THEN false
    ELSE (
      EXISTS (
        SELECT 1 FROM public.clinic_members cm
        WHERE cm.clinic_id = p_clinic_id
          AND cm.user_id = (SELECT auth.uid())
          AND cm.is_active = true
          AND cm.role IN ('owner', 'admin', 'financial')
      )
      OR EXISTS (
        SELECT 1
        FROM public.business_clinic_assets bca
        WHERE bca.clinic_id = p_clinic_id
          AND bca.connection_status = 'active'
          AND bca.billing_management_status = 'managed_by_holding'
          AND public.is_business_billing_admin(bca.business_id)
      )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_user_view_clinic_billing(p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_clinic_id IS NULL OR (SELECT auth.uid()) IS NULL THEN false
    ELSE (
      EXISTS (
        SELECT 1 FROM public.clinic_members cm
        WHERE cm.clinic_id = p_clinic_id
          AND cm.user_id = (SELECT auth.uid())
          AND cm.is_active = true
      )
      OR EXISTS (
        SELECT 1
        FROM public.business_clinic_assets bca
        WHERE bca.clinic_id = p_clinic_id
          AND bca.connection_status = 'active'
          AND public.is_business_billing_admin(bca.business_id)
      )
    )
  END;
$$;

GRANT EXECUTE ON FUNCTION public.is_business_billing_admin(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_user_manage_clinic_billing(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_user_view_clinic_billing(UUID) TO authenticated, service_role;

-- 6. RLS Unificada (Zero overlapping policies, InitPlan via (SELECT auth.uid()))
DROP POLICY IF EXISTS "business_subscriptions_select" ON public.business_subscriptions;
CREATE POLICY "business_subscriptions_select"
  ON public.business_subscriptions FOR SELECT TO authenticated
  USING (public.is_business_active_member(business_id));

DROP POLICY IF EXISTS "business_pool_wallets_select" ON public.business_pool_wallets;
CREATE POLICY "business_pool_wallets_select"
  ON public.business_pool_wallets FOR SELECT TO authenticated
  USING (public.is_business_active_member(business_id));

DROP POLICY IF EXISTS "business_credit_ledger_select" ON public.business_credit_ledger;
CREATE POLICY "business_credit_ledger_select"
  ON public.business_credit_ledger FOR SELECT TO authenticated
  USING (public.is_business_active_member(business_id));

DROP POLICY IF EXISTS "subscriptions_member_select" ON public.subscriptions;
CREATE POLICY "subscriptions_member_select"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (public.can_user_view_clinic_billing(clinic_id));

DROP POLICY IF EXISTS "invoices_clinic_select" ON public.invoices;
CREATE POLICY "invoices_clinic_select"
  ON public.invoices FOR SELECT TO authenticated
  USING (
    (clinic_id IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.clinic_members cm
        WHERE cm.clinic_id = invoices.clinic_id
          AND cm.user_id = (SELECT auth.uid())
          AND cm.is_active = true
      )
      OR public.can_user_manage_clinic_billing(clinic_id)
    ))
    OR (business_id IS NOT NULL AND public.is_business_billing_admin(business_id))
  );

DROP POLICY IF EXISTS "invoice_items_clinic_select" ON public.invoice_items;
CREATE POLICY "invoice_items_clinic_select"
  ON public.invoice_items FOR SELECT TO authenticated
  USING (
    (clinic_id IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.clinic_members cm
        WHERE cm.clinic_id = invoice_items.clinic_id
          AND cm.user_id = (SELECT auth.uid())
          AND cm.is_active = true
      )
      OR public.can_user_manage_clinic_billing(clinic_id)
    ))
    OR (business_id IS NOT NULL AND public.is_business_billing_admin(business_id))
  );

DROP POLICY IF EXISTS "spend_caps_clinic_select" ON public.spend_caps;
CREATE POLICY "spend_caps_clinic_select"
  ON public.spend_caps FOR SELECT TO authenticated
  USING (public.can_user_view_clinic_billing(clinic_id));

DROP POLICY IF EXISTS "payment_methods_clinic_select" ON public.payment_methods;
CREATE POLICY "payment_methods_clinic_select"
  ON public.payment_methods FOR SELECT TO authenticated
  USING (
    (clinic_id IS NOT NULL AND public.can_user_manage_clinic_billing(clinic_id))
    OR (business_id IS NOT NULL AND public.is_business_billing_admin(business_id))
  );

DROP POLICY IF EXISTS "credit_ledger_clinic_select" ON public.credit_ledger;
CREATE POLICY "credit_ledger_clinic_select"
  ON public.credit_ledger FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.clinic_members cm
      WHERE cm.clinic_id = credit_ledger.clinic_id
        AND cm.user_id = (SELECT auth.uid())
        AND cm.is_active = true
    )
    OR public.can_user_manage_clinic_billing(clinic_id)
  );

DROP POLICY IF EXISTS "usage_daily_rollups_clinic_select" ON public.usage_daily_rollups;
CREATE POLICY "usage_daily_rollups_clinic_select"
  ON public.usage_daily_rollups FOR SELECT TO authenticated
  USING (public.can_user_view_clinic_billing(clinic_id));

DROP POLICY IF EXISTS "payment_transactions_clinic_select" ON public.payment_transactions;
CREATE POLICY "payment_transactions_clinic_select"
  ON public.payment_transactions FOR SELECT TO authenticated
  USING (
    (clinic_id IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.clinic_members cm
        WHERE cm.clinic_id = payment_transactions.clinic_id
          AND cm.user_id = (SELECT auth.uid())
          AND cm.is_active = true
      )
      OR public.can_user_manage_clinic_billing(clinic_id)
    ))
    OR (business_id IS NOT NULL AND public.is_business_billing_admin(business_id))
  );

-- 7. Atualização das RPCs de Pareamento & Governança Financeira Explícita
CREATE OR REPLACE FUNCTION public.connect_clinic_by_id(
  p_business_id uuid,
  p_clinic_identifier text,
  p_connection_pin text DEFAULT NULL::text,
  p_alias_name text DEFAULT NULL::text,
  p_region_group text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_is_biz_admin BOOLEAN;
  v_target_clinic RECORD;
  v_is_clinic_owner BOOLEAN;
  v_final_status TEXT;
  v_billing_status TEXT;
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
    v_billing_status := 'managed_by_holding';
  ELSIF p_connection_pin IS NOT NULL AND TRIM(p_connection_pin) = v_target_clinic.business_connection_pin THEN
    v_final_status := 'active';
    v_billing_status := 'none'; -- Vínculo por PIN requer aprovação explícita da clínica para gestão financeira
  ELSE
    v_final_status := 'pending_approval';
    v_billing_status := 'none';
  END IF;

  IF v_final_status = 'active' THEN
    SELECT max_active_clinics INTO v_max_clinics
    FROM public.business_entitlements
    WHERE business_id = p_business_id
    FOR UPDATE;

    v_max_clinics := COALESCE(v_max_clinics, 10);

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
          'error', format('Limite de %s clínicas ativas atingido no plano atual. Expanda suas unidades em Assinaturas.', v_max_clinics)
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
    linked_at,
    billing_management_status,
    billing_approved_by,
    billing_approved_at
  )
  VALUES (
    p_business_id,
    v_target_clinic.id,
    COALESCE(NULLIF(TRIM(p_alias_name), ''), v_target_clinic.name),
    p_region_group,
    v_final_status,
    v_caller_id,
    CASE WHEN v_final_status = 'active' THEN v_caller_id ELSE NULL END,
    now(),
    v_billing_status,
    CASE WHEN v_billing_status = 'managed_by_holding' THEN v_caller_id ELSE NULL END,
    CASE WHEN v_billing_status = 'managed_by_holding' THEN now() ELSE NULL END
  )
  ON CONFLICT (business_id, clinic_id) DO UPDATE
  SET
    connection_status = EXCLUDED.connection_status,
    alias_name = COALESCE(EXCLUDED.alias_name, public.business_clinic_assets.alias_name),
    region_group = COALESCE(EXCLUDED.region_group, public.business_clinic_assets.region_group),
    approved_by = COALESCE(EXCLUDED.approved_by, public.business_clinic_assets.approved_by),
    billing_management_status = CASE
      WHEN v_is_clinic_owner THEN 'managed_by_holding'
      ELSE public.business_clinic_assets.billing_management_status
    END
  RETURNING id INTO v_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', v_asset_id,
    'clinic_id', v_target_clinic.id,
    'clinic_name', v_target_clinic.name,
    'short_code', v_target_clinic.short_code,
    'status', v_final_status,
    'billing_management_status', v_billing_status,
    'message', CASE
      WHEN v_final_status = 'active' THEN 'Clínica conectada ao Business Doctte com sucesso.'
      ELSE 'Solicitação de vínculo enviada. Aguardando aprovação do administrador da clínica.'
    END
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_clinic_billing_management(p_asset_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_asset RECORD;
  v_is_clinic_owner BOOLEAN;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  SELECT * INTO v_asset FROM public.business_clinic_assets WHERE id = p_asset_id LIMIT 1;
  IF v_asset.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Vínculo não encontrado.');
  END IF;

  IF NOT public.is_business_billing_admin(v_asset.business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão financeira neste portfólio Business.');
  END IF;

  IF v_asset.connection_status <> 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'A unidade precisa estar conectada e ativa primeiro.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clinic_members cm
    WHERE cm.clinic_id = v_asset.clinic_id
      AND cm.user_id = v_caller_id
      AND cm.role IN ('owner', 'admin')
      AND cm.is_active = true
  ) INTO v_is_clinic_owner;

  IF v_is_clinic_owner THEN
    UPDATE public.business_clinic_assets
    SET
      billing_management_status = 'managed_by_holding',
      billing_approved_by = v_caller_id,
      billing_approved_at = now()
    WHERE id = p_asset_id;

    RETURN jsonb_build_object(
      'success', true,
      'billing_management_status', 'managed_by_holding',
      'message', 'Gestão financeira da unidade ativada para esta Holding.'
    );
  END IF;

  UPDATE public.business_clinic_assets
  SET billing_management_status = 'pending_clinic_approval'
  WHERE id = p_asset_id
    AND billing_management_status <> 'managed_by_holding';

  RETURN jsonb_build_object(
    'success', true,
    'billing_management_status', 'pending_clinic_approval',
    'message', 'Solicitação enviada! O proprietário da clínica precisa aprovar em Configurações → Business Doctte no CRM.'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_clinic_billing_link(
  p_asset_id UUID,
  p_action TEXT,
  p_payer_mode TEXT DEFAULT 'holding_consolidated'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_asset RECORD;
  v_next_status TEXT;
  v_next_payer_mode TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  SELECT * INTO v_asset FROM public.business_clinic_assets WHERE id = p_asset_id LIMIT 1;
  IF v_asset.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Vínculo não encontrado.');
  END IF;

  IF NOT public.is_crm_clinic_admin(v_asset.clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Apenas o proprietário ou administrador da clínica no CRM pode autorizar a gestão financeira.');
  END IF;

  IF p_payer_mode NOT IN ('clinic_self', 'holding_consolidated') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Modo de pagamento inválido.');
  END IF;

  CASE p_action
    WHEN 'approve' THEN
      v_next_status := 'managed_by_holding';
      v_next_payer_mode := p_payer_mode;
    WHEN 'reject' THEN
      v_next_status := 'none';
      v_next_payer_mode := 'clinic_self';
    WHEN 'revoke' THEN
      v_next_status := 'none';
      v_next_payer_mode := 'clinic_self';
    WHEN 'update_payer_mode' THEN
      IF v_asset.billing_management_status <> 'managed_by_holding' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Aprove a gestão financeira antes de alterar o pagador.');
      END IF;
      v_next_status := 'managed_by_holding';
      v_next_payer_mode := p_payer_mode;
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'Ação desconhecida.');
  END CASE;

  UPDATE public.business_clinic_assets
  SET
    billing_management_status = v_next_status,
    billing_payer_mode = v_next_payer_mode,
    pool_fallback_enabled = CASE WHEN v_next_status = 'none' THEN false ELSE pool_fallback_enabled END,
    billing_approved_by = CASE WHEN p_action = 'approve' THEN v_caller_id ELSE billing_approved_by END,
    billing_approved_at = CASE WHEN p_action = 'approve' THEN now() ELSE billing_approved_at END
  WHERE id = p_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', p_asset_id,
    'billing_management_status', v_next_status,
    'billing_payer_mode', v_next_payer_mode
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_holding_unit_billing_settings(
  p_asset_id UUID,
  p_payer_mode TEXT,
  p_pool_fallback_enabled BOOLEAN DEFAULT NULL,
  p_pool_monthly_allowance_brl NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset RECORD;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  SELECT * INTO v_asset FROM public.business_clinic_assets WHERE id = p_asset_id LIMIT 1;
  IF v_asset.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Vínculo não encontrado.');
  END IF;

  IF NOT public.is_business_billing_admin(v_asset.business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão financeira neste portfólio.');
  END IF;

  IF v_asset.connection_status <> 'active' OR v_asset.billing_management_status <> 'managed_by_holding' THEN
    RETURN jsonb_build_object('success', false, 'error', 'A clínica ainda não autorizou a gestão financeira pela Holding.');
  END IF;

  IF p_payer_mode NOT IN ('clinic_self', 'holding_consolidated') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Modo de pagamento inválido.');
  END IF;

  IF p_pool_monthly_allowance_brl IS NOT NULL AND p_pool_monthly_allowance_brl < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'O limite mensal no Pool não pode ser negativo.');
  END IF;

  UPDATE public.business_clinic_assets
  SET
    billing_payer_mode = p_payer_mode,
    pool_fallback_enabled = COALESCE(p_pool_fallback_enabled, pool_fallback_enabled),
    pool_monthly_allowance_brl = CASE
      WHEN p_pool_fallback_enabled = false THEN NULL
      ELSE COALESCE(p_pool_monthly_allowance_brl, pool_monthly_allowance_brl)
    END
  WHERE id = p_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', p_asset_id,
    'billing_payer_mode', p_payer_mode
  );
END;
$$;

REVOKE ALL ON FUNCTION public.connect_clinic_by_id(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.connect_clinic_by_id(uuid, text, text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.request_clinic_billing_management(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_clinic_billing_management(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.manage_clinic_billing_link(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_clinic_billing_link(uuid, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.update_holding_unit_billing_settings(uuid, text, boolean, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_holding_unit_billing_settings(uuid, text, boolean, numeric) TO authenticated, service_role;

-- 8. Sincronia Híbrida no Branding Efetivo do CRM (respeitando quem paga por unidade)
CREATE OR REPLACE FUNCTION public.get_clinic_effective_branding(p_clinic_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_billing_gov RECORD;
  v_payload JSONB;
  v_effective_hide_billing BOOLEAN := false;
BEGIN
  IF p_clinic_id IS NULL THEN
    RETURN jsonb_build_object('is_whitelabel', false, 'hide_crm_billing_ui', false);
  END IF;

  SELECT
    bca.business_id,
    bca.billing_payer_mode,
    COALESCE(bb.brand_name, bo.name) AS managed_name,
    be.hide_crm_billing_ui
  INTO v_billing_gov
  FROM public.business_clinic_assets bca
  JOIN public.business_organizations bo ON bo.id = bca.business_id
  LEFT JOIN public.business_entitlements be ON be.business_id = bca.business_id
  LEFT JOIN public.business_brandings bb ON bb.business_id = bca.business_id
  WHERE bca.clinic_id = p_clinic_id
    AND bca.connection_status = 'active'
    AND bca.billing_management_status = 'managed_by_holding'
    AND bca.billing_payer_mode = 'holding_consolidated'
    AND bo.is_active = true
  ORDER BY bca.billing_approved_at DESC NULLS LAST, bca.linked_at ASC
  LIMIT 1;

  v_effective_hide_billing := COALESCE(
    v_billing_gov.business_id IS NOT NULL AND COALESCE(v_billing_gov.hide_crm_billing_ui, true),
    false
  );

  SELECT
    bca.business_id,
    bca.branding_override_mode,
    bb.published_snapshot,
    bb.version,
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
    RETURN jsonb_build_object(
      'is_whitelabel', false,
      'hide_crm_billing_ui', v_effective_hide_billing,
      'billing_payer_mode', COALESCE(v_billing_gov.billing_payer_mode, 'clinic_self'),
      'billing_managed_by_name', v_billing_gov.managed_name
    );
  END IF;

  v_payload := public.build_public_branding_payload(
    v_row.business_id,
    v_row.published_snapshot,
    v_row.version,
    'crm',
    v_row.branding_override_mode,
    v_effective_hide_billing,
    v_row.hide_powered_by_allowed
  );

  RETURN v_payload || jsonb_build_object(
    'billing_payer_mode', COALESCE(v_billing_gov.billing_payer_mode, 'clinic_self'),
    'billing_managed_by_name', v_billing_gov.managed_name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_clinic_effective_branding(UUID) TO anon, authenticated, service_role;

-- 9. Extensão de update_clinic_spend_cap para aceitar Gestores da Holding
CREATE OR REPLACE FUNCTION public.update_clinic_spend_cap(
  p_clinic_id uuid,
  p_is_enabled boolean,
  p_monthly_cap_brl numeric,
  p_auto_topup_enabled boolean DEFAULT false,
  p_auto_topup_amount_brl numeric DEFAULT 50.00
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_updated RECORD;
BEGIN
  IF NOT public.can_user_manage_clinic_billing(p_clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão financeira para alterar o Spend Cap desta unidade.');
  END IF;

  IF COALESCE(p_monthly_cap_brl, 0) < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'O limite mensal não pode ser negativo.');
  END IF;

  INSERT INTO public.spend_caps (
    clinic_id,
    is_enabled,
    monthly_cap_brl,
    auto_topup_enabled,
    auto_topup_amount_brl,
    updated_at
  ) VALUES (
    p_clinic_id,
    COALESCE(p_is_enabled, true),
    ROUND(COALESCE(p_monthly_cap_brl, 0), 2),
    COALESCE(p_auto_topup_enabled, false),
    ROUND(GREATEST(10, COALESCE(p_auto_topup_amount_brl, 50)), 2),
    timezone('utc'::text, now())
  )
  ON CONFLICT (clinic_id) DO UPDATE SET
    is_enabled = EXCLUDED.is_enabled,
    monthly_cap_brl = EXCLUDED.monthly_cap_brl,
    auto_topup_enabled = EXCLUDED.auto_topup_enabled,
    auto_topup_amount_brl = EXCLUDED.auto_topup_amount_brl,
    updated_at = timezone('utc'::text, now())
  RETURNING * INTO v_updated;

  RETURN jsonb_build_object(
    'success', true,
    'spend_cap', row_to_json(v_updated)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.update_clinic_spend_cap(uuid, boolean, numeric, boolean, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_clinic_spend_cap(uuid, boolean, numeric, boolean, numeric) TO authenticated, service_role;

-- 10. Carteira Pix Pool da Holding (Crédito Atômico + Alocação para Unidades)
CREATE OR REPLACE FUNCTION public.credit_holding_pool_atomic(
  p_business_id UUID,
  p_amount_brl NUMERIC,
  p_entry_type TEXT,
  p_description TEXT,
  p_reference_invoice_id UUID,
  p_idempotency_key TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_wallet RECORD;
  v_new_balance NUMERIC;
BEGIN
  IF p_business_id IS NULL OR COALESCE(p_amount_brl, 0) <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Valor de recarga inválido.');
  END IF;

  SELECT id, balance_after_brl INTO v_existing
  FROM public.business_credit_ledger
  WHERE idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'idempotent_replay', true,
      'ledger_id', v_existing.id,
      'balance_after_brl', v_existing.balance_after_brl
    );
  END IF;

  SELECT * INTO v_wallet
  FROM public.business_pool_wallets
  WHERE business_id = p_business_id
  FOR UPDATE;

  IF v_wallet.business_id IS NULL THEN
    INSERT INTO public.business_pool_wallets (business_id, prepaid_balance_brl)
    VALUES (p_business_id, 0.00)
    RETURNING * INTO v_wallet;
  END IF;

  v_new_balance := ROUND(COALESCE(v_wallet.prepaid_balance_brl, 0) + p_amount_brl, 2);

  UPDATE public.business_pool_wallets
  SET
    prepaid_balance_brl = v_new_balance,
    updated_at = now()
  WHERE business_id = p_business_id;

  INSERT INTO public.business_credit_ledger (
    business_id,
    entry_type,
    amount_brl,
    balance_after_brl,
    description,
    reference_invoice_id,
    idempotency_key,
    metadata
  ) VALUES (
    p_business_id,
    COALESCE(p_entry_type, 'topup_pix'),
    ROUND(p_amount_brl, 2),
    v_new_balance,
    COALESCE(p_description, 'Recarga de Pool Corporativo via Pix'),
    p_reference_invoice_id,
    p_idempotency_key,
    COALESCE(p_metadata, '{}'::jsonb)
  );

  RETURN jsonb_build_object(
    'success', true,
    'balance_after_brl', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.credit_holding_pool_atomic(uuid, numeric, text, text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_holding_pool_atomic(uuid, numeric, text, text, uuid, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.allocate_holding_pool_to_clinic(
  p_business_id UUID,
  p_clinic_id UUID,
  p_amount_brl NUMERIC,
  p_description TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_asset RECORD;
  v_wallet RECORD;
  v_amount NUMERIC := ROUND(COALESCE(p_amount_brl, 0), 2);
  v_new_pool_balance NUMERIC;
  v_clinic_name TEXT;
  v_credit_res JSONB;
  v_transfer_key TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  IF NOT public.is_business_billing_admin(p_business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão financeira para transferir do Pool desta Holding.');
  END IF;

  IF v_amount < 5 OR v_amount > 10000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Informe um valor entre R$ 5,00 e R$ 10.000,00.');
  END IF;

  SELECT * INTO v_asset
  FROM public.business_clinic_assets
  WHERE business_id = p_business_id
    AND clinic_id = p_clinic_id
    AND connection_status = 'active'
  LIMIT 1;

  IF v_asset.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Clínica não está ativa nesta organização.');
  END IF;

  IF v_asset.billing_management_status <> 'managed_by_holding' THEN
    RETURN jsonb_build_object('success', false, 'error', 'A clínica precisa autorizar a gestão financeira pela Holding antes de receber créditos do Pool.');
  END IF;

  SELECT * INTO v_wallet
  FROM public.business_pool_wallets
  WHERE business_id = p_business_id
  FOR UPDATE;

  IF v_wallet.business_id IS NULL OR COALESCE(v_wallet.prepaid_balance_brl, 0) < v_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Saldo insuficiente no Pool Corporativo da Holding.');
  END IF;

  SELECT name INTO v_clinic_name FROM public.clinics WHERE id = p_clinic_id LIMIT 1;

  v_new_pool_balance := ROUND(v_wallet.prepaid_balance_brl - v_amount, 2);
  v_transfer_key := 'pool_alloc:' || p_business_id::text || ':' || p_clinic_id::text || ':' || gen_random_uuid()::text;

  UPDATE public.business_pool_wallets
  SET
    prepaid_balance_brl = v_new_pool_balance,
    current_cycle_allocated_brl = ROUND(COALESCE(current_cycle_allocated_brl, 0) + v_amount, 2),
    updated_at = now()
  WHERE business_id = p_business_id;

  INSERT INTO public.business_credit_ledger (
    business_id,
    clinic_id,
    entry_type,
    amount_brl,
    balance_after_brl,
    description,
    idempotency_key,
    metadata
  ) VALUES (
    p_business_id,
    p_clinic_id,
    'pool_allocation_to_clinic',
    -v_amount,
    v_new_pool_balance,
    COALESCE(NULLIF(TRIM(p_description), ''), 'Transferência do Pool para ' || COALESCE(v_clinic_name, 'unidade')),
    v_transfer_key,
    jsonb_build_object('allocated_by', v_caller_id, 'clinic_name', v_clinic_name)
  );

  SELECT public.credit_prepaid_wallet_atomic(
    p_clinic_id,
    v_amount,
    'holding_pool_allocation',
    'Créditos transferidos pela Holding (' || COALESCE(NULLIF(TRIM(p_description), ''), 'Pool Corporativo') || ')',
    NULL,
    'clinic_' || v_transfer_key,
    jsonb_build_object('business_id', p_business_id, 'allocated_by', v_caller_id)
  ) INTO v_credit_res;

  RETURN jsonb_build_object(
    'success', true,
    'holding_pool_balance_brl', v_new_pool_balance,
    'clinic_balance_after_brl', v_credit_res ->> 'balance_after_brl',
    'amount_brl', v_amount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.allocate_holding_pool_to_clinic(uuid, uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.allocate_holding_pool_to_clinic(uuid, uuid, numeric, text) TO authenticated, service_role;

-- 11. Fallback Automático para Pool Corporativo em consume_meter_atomic
CREATE OR REPLACE FUNCTION public.consume_meter_atomic(
  p_clinic_id uuid,
  p_actor_user_id uuid,
  p_professional_id uuid,
  p_patient_id uuid,
  p_meter_key text,
  p_action_detail text,
  p_model_tier text,
  p_quantity numeric,
  p_raw_cost_usd numeric,
  p_idempotency_key text,
  p_force_allow boolean DEFAULT false,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_existing_event RECORD;
  v_sub RECORD;
  v_cap RECORD;
  v_meter RECORD;
  v_entitlement RECORD;
  v_plan TEXT;
  v_extra_doctors INTEGER := 0;
  v_total_quota NUMERIC;
  v_current_used NUMERIC := 0;
  v_new_used NUMERIC := 0;
  v_remaining_quota NUMERIC := 0;
  v_covered_qty NUMERIC := 0;
  v_overage_qty NUMERIC := 0;
  v_overage_cost_brl NUMERIC := 0;
  v_available_prepaid NUMERIC := 0;
  v_available_postpaid_cap NUMERIC := 0;
  v_debit_from_prepaid NUMERIC := 0;
  v_debit_from_postpaid NUMERIC := 0;
  v_debit_from_holding_pool NUMERIC := 0;
  v_remaining_after_unit NUMERIC := 0;
  v_new_prepaid_balance NUMERIC := 0;
  v_new_cycle_overage NUMERIC := 0;
  v_pool_asset RECORD;
  v_pool_wallet RECORD;
  v_pool_available NUMERIC := 0;
  v_pool_used_month NUMERIC := 0;
  v_new_pool_balance NUMERIC := 0;
  v_resolved_prof_id UUID := p_professional_id;
  v_actor_key TEXT;
  v_actor_name TEXT := 'Sistema / Automático';
  v_actor_role TEXT := 'system';
  v_usage_percent INTEGER := 0;
  v_alert_threshold TEXT := NULL;
  v_alerts_for_meter JSONB;
  v_today DATE := (timezone('America/Sao_Paulo', now()))::date;
BEGIN
  IF p_clinic_id IS NULL OR p_meter_key IS NULL OR COALESCE(p_quantity, 0) <= 0 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_parameters');
  END IF;

  IF p_idempotency_key IS NOT NULL AND TRIM(p_idempotency_key) <> '' THEN
    SELECT id, quantity, overage_qty, billed_amount_brl
    INTO v_existing_event
    FROM public.usage_events
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;

    IF v_existing_event.id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'allowed', true,
        'idempotent_replay', true,
        'event_id', v_existing_event.id,
        'quantity', v_existing_event.quantity,
        'overage_qty', v_existing_event.overage_qty,
        'billed_amount_brl', v_existing_event.billed_amount_brl
      );
    END IF;
  END IF;

  SELECT * INTO v_meter
  FROM public.usage_meters
  WHERE meter_key = p_meter_key
  LIMIT 1;

  IF v_meter.meter_key IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'unknown_meter');
  END IF;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE clinic_id = p_clinic_id
  LIMIT 1;

  v_plan := LOWER(COALESCE(v_sub.plan, 'starter'));
  IF v_plan NOT IN ('student', 'starter', 'professional', 'elite') THEN
    v_plan := 'starter';
  END IF;

  IF v_sub.status IN ('past_due_restricted', 'past_due_locked', 'canceled', 'expired') AND NOT p_force_allow THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'subscription_payment_pending',
      'message', 'Recursos com custo variável estão temporariamente pausados aguardando regularização da assinatura.'
    );
  END IF;

  SELECT * INTO v_cap
  FROM public.spend_caps
  WHERE clinic_id = p_clinic_id
  FOR UPDATE;

  IF v_cap.clinic_id IS NULL THEN
    INSERT INTO public.spend_caps (clinic_id, is_enabled, monthly_cap_brl, shadow_mode)
    VALUES (p_clinic_id, true, 0.00, false)
    RETURNING * INTO v_cap;
  END IF;

  SELECT * INTO v_entitlement
  FROM public.plan_entitlements
  WHERE plan_id = v_plan AND resource_key = p_meter_key
  LIMIT 1;

  IF COALESCE(v_entitlement.extra_doctor_quota_bonus, 0) > 0 THEN
    SELECT GREATEST(0, COUNT(*)::integer - CASE WHEN v_plan = 'elite' THEN 5 ELSE 1 END)
    INTO v_extra_doctors
    FROM public.professionals
    WHERE clinic_id = p_clinic_id AND is_active = true;
  END IF;

  IF v_entitlement.included_quota IS NULL THEN
    v_total_quota := NULL;
  ELSE
    v_total_quota := COALESCE(v_entitlement.included_quota, 0)
      + (v_extra_doctors * COALESCE(v_entitlement.extra_doctor_quota_bonus, 0))
      + CASE WHEN COALESCE(v_sub.preferred_payment_method, 'pix') IN ('pix', 'pix_automatic')
             THEN COALESCE(v_entitlement.pix_payment_bonus, 0)
             ELSE 0
        END;

    IF p_meter_key = 'copilot_minutes' AND COALESCE(v_sub.live_scribe_extra_minutes, 0) > 0 THEN
      v_total_quota := v_total_quota + v_sub.live_scribe_extra_minutes;
    END IF;
  END IF;

  IF v_total_quota = 0 AND NOT COALESCE(v_entitlement.allow_overage, false) AND NOT p_force_allow THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'plan_not_entitled',
      'plan', v_plan,
      'meter_key', p_meter_key,
      'used', 0,
      'quota', 0,
      'message', 'Este recurso é exclusivo dos planos Professional e Elite.'
    );
  END IF;

  v_current_used := COALESCE((v_cap.meter_usage_snapshot ->> p_meter_key)::numeric, 0);

  IF v_total_quota IS NULL THEN
    v_covered_qty := p_quantity;
    v_overage_qty := 0;
  ELSE
    v_remaining_quota := GREATEST(0, v_total_quota - v_current_used);
    v_covered_qty := LEAST(p_quantity, v_remaining_quota);
    v_overage_qty := GREATEST(0, p_quantity - v_covered_qty);
  END IF;

  v_overage_cost_brl := ROUND(v_overage_qty * COALESCE(v_meter.overage_price_brl, 0), 4);
  v_new_prepaid_balance := COALESCE(v_cap.prepaid_balance_brl, 0);
  v_new_cycle_overage := COALESCE(v_cap.current_cycle_overage_brl, 0);

  IF v_overage_qty > 0 THEN
    IF NOT COALESCE(v_entitlement.allow_overage, false) AND NOT v_cap.shadow_mode AND NOT p_force_allow THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'quota_exceeded_no_overage',
        'used', v_current_used,
        'quota', v_total_quota,
        'message', 'A franquia mensal deste recurso foi atingida.'
      );
    END IF;

    v_available_prepaid := GREATEST(0, v_new_prepaid_balance);
    IF v_cap.is_enabled THEN
      v_available_postpaid_cap := GREATEST(0, COALESCE(v_cap.monthly_cap_brl, 0) - v_new_cycle_overage);
    ELSE
      v_available_postpaid_cap := 999999.00;
    END IF;

    v_remaining_after_unit := GREATEST(0, ROUND(v_overage_cost_brl - (v_available_prepaid + v_available_postpaid_cap), 4));

    IF v_remaining_after_unit > 0 AND NOT v_cap.shadow_mode THEN
      SELECT bca.business_id, bca.pool_monthly_allowance_brl
      INTO v_pool_asset
      FROM public.business_clinic_assets bca
      JOIN public.business_organizations bo ON bo.id = bca.business_id
      WHERE bca.clinic_id = p_clinic_id
        AND bca.connection_status = 'active'
        AND bca.billing_management_status = 'managed_by_holding'
        AND bca.pool_fallback_enabled = true
        AND bo.is_active = true
      ORDER BY bca.billing_approved_at DESC NULLS LAST, bca.linked_at ASC
      LIMIT 1;

      IF v_pool_asset.business_id IS NOT NULL THEN
        SELECT * INTO v_pool_wallet
        FROM public.business_pool_wallets
        WHERE business_id = v_pool_asset.business_id
        FOR UPDATE;

        IF v_pool_wallet.business_id IS NOT NULL AND v_pool_wallet.is_enabled THEN
          v_pool_available := GREATEST(0, COALESCE(v_pool_wallet.prepaid_balance_brl, 0));

          IF v_pool_asset.pool_monthly_allowance_brl IS NOT NULL THEN
            SELECT COALESCE(SUM(ABS(amount_brl)), 0) INTO v_pool_used_month
            FROM public.business_credit_ledger
            WHERE business_id = v_pool_asset.business_id
              AND clinic_id = p_clinic_id
              AND entry_type = 'usage_pool_debit'
              AND created_at >= date_trunc('month', timezone('utc'::text, now()));

            v_pool_available := LEAST(
              v_pool_available,
              GREATEST(0, v_pool_asset.pool_monthly_allowance_brl - v_pool_used_month)
            );
          END IF;
        END IF;
      END IF;
    END IF;

    IF NOT v_cap.shadow_mode AND NOT p_force_allow THEN
      IF v_overage_cost_brl > (v_available_prepaid + v_available_postpaid_cap + v_pool_available) THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'reason', 'spend_cap_reached',
          'used', v_current_used,
          'quota', v_total_quota,
          'prepaid_balance_brl', v_new_prepaid_balance,
          'monthly_cap_brl', v_cap.monthly_cap_brl,
          'current_cycle_overage_brl', v_new_cycle_overage,
          'required_brl', v_overage_cost_brl,
          'message', 'Limite da franquia e Spend Cap atingidos. Adicione créditos via Pix ou ajuste seu teto mensal para continuar.'
        );
      END IF;
    END IF;

    IF NOT v_cap.shadow_mode THEN
      v_debit_from_prepaid := ROUND(LEAST(v_available_prepaid, v_overage_cost_brl), 2);
      v_remaining_after_unit := GREATEST(0, ROUND(v_overage_cost_brl - v_debit_from_prepaid, 4));
      v_debit_from_holding_pool := ROUND(LEAST(v_pool_available, v_remaining_after_unit), 2);
      v_debit_from_postpaid := GREATEST(0, ROUND(v_overage_cost_brl - v_debit_from_prepaid - v_debit_from_holding_pool, 4));

      v_new_prepaid_balance := ROUND(v_new_prepaid_balance - v_debit_from_prepaid, 2);
      v_new_cycle_overage := ROUND(v_new_cycle_overage + v_debit_from_postpaid, 2);

      IF v_debit_from_prepaid > 0 THEN
        INSERT INTO public.credit_ledger (
          clinic_id,
          entry_type,
          amount_brl,
          balance_after_brl,
          description,
          idempotency_key,
          metadata
        ) VALUES (
          p_clinic_id,
          'usage_debit',
          -ROUND(v_debit_from_prepaid, 2),
          v_new_prepaid_balance,
          'Consumo excedente: ' || v_meter.display_name || ' (' || ROUND(v_overage_qty, 2) || ' ' || v_meter.unit_label || ')',
          'ledger:' || COALESCE(NULLIF(TRIM(p_idempotency_key), ''), gen_random_uuid()::text),
          jsonb_build_object('meter_key', p_meter_key, 'action_detail', p_action_detail, 'overage_qty', v_overage_qty)
        );
      END IF;

      IF v_debit_from_holding_pool > 0 AND v_pool_wallet.business_id IS NOT NULL THEN
        v_new_pool_balance := ROUND(v_pool_wallet.prepaid_balance_brl - v_debit_from_holding_pool, 2);
        UPDATE public.business_pool_wallets
        SET
          prepaid_balance_brl = v_new_pool_balance,
          updated_at = now()
        WHERE business_id = v_pool_wallet.business_id;

        INSERT INTO public.business_credit_ledger (
          business_id,
          clinic_id,
          entry_type,
          amount_brl,
          balance_after_brl,
          description,
          idempotency_key,
          metadata
        ) VALUES (
          v_pool_wallet.business_id,
          p_clinic_id,
          'usage_pool_debit',
          -ROUND(v_debit_from_holding_pool, 2),
          v_new_pool_balance,
          'Consumo Pool unidade: ' || v_meter.display_name || ' (' || ROUND(v_overage_qty, 2) || ' ' || v_meter.unit_label || ')',
          'pool_ledger:' || COALESCE(NULLIF(TRIM(p_idempotency_key), ''), gen_random_uuid()::text),
          jsonb_build_object('meter_key', p_meter_key, 'action_detail', p_action_detail, 'overage_qty', v_overage_qty)
        );
      END IF;
    ELSE
      v_new_cycle_overage := ROUND(v_new_cycle_overage + v_overage_cost_brl, 2);
    END IF;
  END IF;

  v_new_used := ROUND(v_current_used + p_quantity, 4);

  IF v_total_quota IS NOT NULL AND v_total_quota > 0 THEN
    v_usage_percent := LEAST(100, FLOOR((v_new_used / v_total_quota) * 100)::integer);
    v_alerts_for_meter := COALESCE(v_cap.alerts_sent -> p_meter_key, '[]'::jsonb);

    IF v_usage_percent >= 100 AND NOT (v_alerts_for_meter @> '"100"'::jsonb) THEN
      v_alert_threshold := '100';
      v_alerts_for_meter := v_alerts_for_meter || '"100"'::jsonb;
    ELSIF v_usage_percent >= 80 AND NOT (v_alerts_for_meter @> '"80"'::jsonb) THEN
      v_alert_threshold := '80';
      v_alerts_for_meter := v_alerts_for_meter || '"80"'::jsonb;
    ELSIF v_usage_percent >= 50 AND NOT (v_alerts_for_meter @> '"50"'::jsonb) THEN
      v_alert_threshold := '50';
      v_alerts_for_meter := v_alerts_for_meter || '"50"'::jsonb;
    END IF;
  END IF;

  UPDATE public.spend_caps
  SET
    prepaid_balance_brl = v_new_prepaid_balance,
    current_cycle_overage_brl = v_new_cycle_overage,
    current_cycle_cost_usd = COALESCE(current_cycle_cost_usd, 0) + COALESCE(p_raw_cost_usd, 0),
    meter_usage_snapshot = jsonb_set(
      COALESCE(meter_usage_snapshot, '{}'::jsonb),
      ARRAY[p_meter_key],
      to_jsonb(v_new_used)
    ),
    alerts_sent = CASE
      WHEN v_alert_threshold IS NOT NULL THEN jsonb_set(COALESCE(alerts_sent, '{}'::jsonb), ARRAY[p_meter_key], v_alerts_for_meter)
      ELSE alerts_sent
    END,
    updated_at = timezone('utc'::text, now())
  WHERE clinic_id = p_clinic_id;

  IF p_meter_key = 'ai_credits' THEN
    UPDATE public.subscriptions SET ai_credits_used_month = CEIL(v_new_used)::integer WHERE clinic_id = p_clinic_id;
  ELSIF p_meter_key = 'copilot_minutes' THEN
    UPDATE public.subscriptions SET live_scribe_minutes_used = CEIL(v_new_used)::integer WHERE clinic_id = p_clinic_id;
  END IF;

  IF v_resolved_prof_id IS NULL AND p_actor_user_id IS NOT NULL THEN
    SELECT p.id
    INTO v_resolved_prof_id
    FROM public.professionals p
    WHERE p.clinic_id = p_clinic_id
      AND p.user_id = p_actor_user_id
      AND p.is_active = true
    LIMIT 1;

    IF v_resolved_prof_id IS NULL THEN
      SELECT cm.professional_id
      INTO v_resolved_prof_id
      FROM public.clinic_members cm
      WHERE cm.clinic_id = p_clinic_id
        AND cm.user_id = p_actor_user_id
        AND cm.professional_id IS NOT NULL
      ORDER BY cm.is_active DESC, cm.created_at ASC
      LIMIT 1;
    END IF;
  END IF;

  INSERT INTO public.usage_events (
    clinic_id,
    actor_user_id,
    professional_id,
    patient_id,
    meter_key,
    action_detail,
    model_tier,
    quantity,
    covered_by_quota_qty,
    overage_qty,
    raw_cost_usd,
    billed_amount_brl,
    is_shadow,
    idempotency_key,
    metadata
  ) VALUES (
    p_clinic_id,
    p_actor_user_id,
    v_resolved_prof_id,
    p_patient_id,
    p_meter_key,
    COALESCE(p_action_detail, p_meter_key),
    COALESCE(p_model_tier, 'standard'),
    p_quantity,
    v_covered_qty,
    v_overage_qty,
    COALESCE(p_raw_cost_usd, 0),
    v_overage_cost_brl,
    v_cap.shadow_mode,
    COALESCE(NULLIF(TRIM(p_idempotency_key), ''), gen_random_uuid()::text),
    COALESCE(p_metadata, '{}'::jsonb)
  );

  v_actor_key := COALESCE(v_resolved_prof_id::text, p_actor_user_id::text, 'system');

  IF v_resolved_prof_id IS NOT NULL THEN
    SELECT COALESCE(name, 'Profissional'), COALESCE(specialty, 'doctor')
    INTO v_actor_name, v_actor_role
    FROM public.professionals
    WHERE id = v_resolved_prof_id
    LIMIT 1;
  END IF;

  IF p_actor_user_id IS NOT NULL AND (v_actor_name IS NULL OR v_actor_name = 'Sistema / Automático') THEN
    SELECT COALESCE(display_name, 'Membro da Equipe'), COALESCE(role, 'staff')
    INTO v_actor_name, v_actor_role
    FROM public.clinic_members
    WHERE clinic_id = p_clinic_id AND user_id = p_actor_user_id AND is_active = true
    LIMIT 1;
  ELSIF p_actor_user_id IS NULL AND v_resolved_prof_id IS NOT NULL AND v_actor_name IS NULL THEN
    SELECT COALESCE(display_name, 'Profissional'), COALESCE(role, 'doctor')
    INTO v_actor_name, v_actor_role
    FROM public.clinic_members
    WHERE clinic_id = p_clinic_id AND professional_id = v_resolved_prof_id AND is_active = true
    LIMIT 1;
  END IF;

  INSERT INTO public.usage_daily_rollups (
    clinic_id,
    usage_date,
    actor_key,
    meter_key,
    actor_user_id,
    professional_id,
    actor_display_name,
    actor_role,
    total_quantity,
    covered_quantity,
    overage_quantity,
    total_cost_usd,
    total_billed_brl,
    event_count,
    updated_at
  ) VALUES (
    p_clinic_id,
    v_today,
    v_actor_key,
    p_meter_key,
    p_actor_user_id,
    v_resolved_prof_id,
    COALESCE(v_actor_name, 'Sistema / Automático'),
    COALESCE(v_actor_role, 'system'),
    p_quantity,
    v_covered_qty,
    v_overage_qty,
    COALESCE(p_raw_cost_usd, 0),
    v_overage_cost_brl,
    1,
    timezone('utc'::text, now())
  )
  ON CONFLICT (clinic_id, usage_date, actor_key, meter_key) DO UPDATE SET
    total_quantity = public.usage_daily_rollups.total_quantity + EXCLUDED.total_quantity,
    covered_quantity = public.usage_daily_rollups.covered_quantity + EXCLUDED.covered_quantity,
    overage_quantity = public.usage_daily_rollups.overage_quantity + EXCLUDED.overage_quantity,
    total_cost_usd = public.usage_daily_rollups.total_cost_usd + EXCLUDED.total_cost_usd,
    total_billed_brl = public.usage_daily_rollups.total_billed_brl + EXCLUDED.total_billed_brl,
    event_count = public.usage_daily_rollups.event_count + 1,
    actor_user_id = COALESCE(public.usage_daily_rollups.actor_user_id, EXCLUDED.actor_user_id),
    professional_id = COALESCE(public.usage_daily_rollups.professional_id, EXCLUDED.professional_id),
    actor_display_name = COALESCE(NULLIF(EXCLUDED.actor_display_name, 'Sistema / Automático'), public.usage_daily_rollups.actor_display_name),
    actor_role = COALESCE(NULLIF(EXCLUDED.actor_role, 'system'), public.usage_daily_rollups.actor_role),
    updated_at = timezone('utc'::text, now());

  RETURN jsonb_build_object(
    'allowed', true,
    'shadow_mode', v_cap.shadow_mode,
    'meter_key', p_meter_key,
    'quantity', p_quantity,
    'used', v_new_used,
    'quota', v_total_quota,
    'usage_percent', v_usage_percent,
    'covered_qty', v_covered_qty,
    'overage_qty', v_overage_qty,
    'overage_cost_brl', v_overage_cost_brl,
    'prepaid_balance_brl', v_new_prepaid_balance,
    'holding_pool_debited_brl', v_debit_from_holding_pool,
    'current_cycle_overage_brl', v_new_cycle_overage,
    'alert_threshold', v_alert_threshold
  );
END;
$function$;
