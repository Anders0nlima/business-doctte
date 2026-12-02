-- ============================================================================
-- MIGRATION: Evitar criação automática de "Nova Clínica" fantasma ao cadastrar
-- conta executiva pelo Business Doctte (account_type = 'business') e limpar a
-- clínica vazia gerada anteriormente para business@oftalmoaqui.com.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  new_clinic_id UUID;
  pending_invite clinic_members%ROWTYPE;
  v_plan_id TEXT;
  v_billing_cycle TEXT;
  v_account_type TEXT;
  v_full_name TEXT;
  v_handle TEXT;
BEGIN
  v_plan_id := COALESCE(new.raw_user_meta_data->>'plan_id', 'professional');
  v_billing_cycle := COALESCE(new.raw_user_meta_data->>'billing_cycle', 'monthly');
  v_account_type := COALESCE(new.raw_user_meta_data->>'account_type', 'owner');
  v_full_name := COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(new.email, '@', 1), 'Profissional');
  v_handle := NULLIF(LOWER(REGEXP_REPLACE(TRIM(COALESCE(new.raw_user_meta_data->>'handle', '')), '^@+', '')), '');

  -- Se o handle já estiver em uso por outro usuário, ignora no insert inicial para nunca bloquear o signUp
  IF v_handle IS NOT NULL AND EXISTS (SELECT 1 FROM public.professional_profiles WHERE LOWER(handle) = v_handle) THEN
    v_handle := NULL;
  END IF;

  -- 1. Sempre criar o Passaporte Global do Profissional (professional_profiles)
  INSERT INTO public.professional_profiles (
    user_id,
    doctte_id,
    handle,
    full_name,
    email,
    specialty,
    council_type,
    crm,
    rqe,
    cpf,
    phone
  )
  VALUES (
    new.id,
    public.generate_professional_doctte_id(new.id),
    v_handle,
    v_full_name,
    LOWER(TRIM(new.email)),
    NULLIF(TRIM(COALESCE(new.raw_user_meta_data->>'specialty', '')), ''),
    COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'council_type'), ''), 'CRM'),
    NULLIF(TRIM(COALESCE(new.raw_user_meta_data->>'crm', '')), ''),
    NULLIF(TRIM(COALESCE(new.raw_user_meta_data->>'rqe', '')), ''),
    NULLIF(TRIM(COALESCE(new.raw_user_meta_data->>'cpf', '')), ''),
    NULLIF(TRIM(COALESCE(new.raw_user_meta_data->>'phone', '')), '')
  )
  ON CONFLICT (user_id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        specialty = COALESCE(EXCLUDED.specialty, public.professional_profiles.specialty),
        crm = COALESCE(EXCLUDED.crm, public.professional_profiles.crm),
        rqe = COALESCE(EXCLUDED.rqe, public.professional_profiles.rqe),
        cpf = COALESCE(EXCLUDED.cpf, public.professional_profiles.cpf),
        phone = COALESCE(EXCLUDED.phone, public.professional_profiles.phone);

  -- 2. Verificar se existe um convite pendente para este email
  SELECT * INTO pending_invite
  FROM public.clinic_members
  WHERE LOWER(TRIM(COALESCE(preferences->>'pending_email', ''))) = LOWER(TRIM(new.email))
    AND user_id IS NULL
  ORDER BY invited_at DESC
  LIMIT 1;

  IF FOUND AND (v_account_type = 'invitee' OR new.raw_user_meta_data->>'invite_id' IS NOT NULL) THEN
    -- ===== FLUXO DE CONVITE ACEITO NO CADASTRO =====
    UPDATE public.clinic_members
    SET
      user_id = new.id,
      is_active = true,
      accepted_at = now(),
      display_name = COALESCE(v_full_name, pending_invite.display_name)
    WHERE id = pending_invite.id;

    IF pending_invite.professional_id IS NOT NULL THEN
      UPDATE public.professionals
      SET
        user_id = new.id,
        name = COALESCE(v_full_name, name),
        specialty = COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'specialty'), ''), specialty),
        crm = COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'crm'), ''), crm),
        rqe = COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'rqe'), ''), rqe),
        cpf = COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'cpf'), ''), cpf),
        phone = COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'phone'), ''), phone)
      WHERE id = pending_invite.professional_id;
    END IF;

    new.raw_user_meta_data = jsonb_set(
      COALESCE(new.raw_user_meta_data, '{}'::jsonb),
      '{clinic_id}',
      to_jsonb(pending_invite.clinic_id::text)
    );

    new.raw_app_meta_data = jsonb_set(
      COALESCE(new.raw_app_meta_data, '{}'::jsonb),
      '{clinic_id}',
      to_jsonb(pending_invite.clinic_id::text)
    );

    new.raw_user_meta_data = jsonb_set(
      new.raw_user_meta_data,
      '{clinic_name}',
      to_jsonb((SELECT name FROM public.clinics WHERE id = pending_invite.clinic_id))
    );

  ELSIF v_account_type IN ('professional', 'business') THEN
    -- ===== FLUXO PROFISSIONAL AUTÔNOMO / CONTA EXECUTIVA BUSINESS (SEM CLÍNICA FANTASMA) =====
    new.raw_user_meta_data = jsonb_set(
      COALESCE(new.raw_user_meta_data, '{}'::jsonb),
      '{standalone_professional}',
      'true'::jsonb
    );
    IF v_account_type = 'business' THEN
      new.raw_user_meta_data = jsonb_set(
        new.raw_user_meta_data,
        '{business_account}',
        'true'::jsonb
      );
    END IF;

  ELSE
    -- ===== FLUXO GESTOR / NOVA CLÍNICA =====
    INSERT INTO public.clinics (name, doctor_name, business_niche)
    VALUES (
      COALESCE(NULLIF(TRIM(new.raw_user_meta_data->>'clinic_name'), ''), 'Nova Clínica'),
      v_full_name,
      COALESCE(new.raw_user_meta_data->>'business_niche', 'medico')
    )
    RETURNING id INTO new_clinic_id;

    new.raw_user_meta_data = jsonb_set(
      COALESCE(new.raw_user_meta_data, '{}'::jsonb),
      '{clinic_id}',
      to_jsonb(new_clinic_id::text)
    );

    new.raw_app_meta_data = jsonb_set(
      COALESCE(new.raw_app_meta_data, '{}'::jsonb),
      '{clinic_id}',
      to_jsonb(new_clinic_id::text)
    );

    INSERT INTO public.clinic_members (clinic_id, user_id, role, display_name, is_active, accepted_at)
    VALUES (
      new_clinic_id,
      new.id,
      'owner',
      v_full_name,
      true,
      now()
    );

    INSERT INTO public.subscriptions (
      clinic_id,
      plan,
      status,
      billing_cycle,
      trial_starts_at,
      trial_ends_at
    )
    VALUES (
      new_clinic_id,
      v_plan_id,
      'trial',
      v_billing_cycle,
      NOW(),
      NOW() + INTERVAL '14 days'
    )
    ON CONFLICT (clinic_id) DO UPDATE
      SET plan = EXCLUDED.plan,
          status = EXCLUDED.status,
          updated_at = NOW();
  END IF;

  RETURN new;
END;
$function$;

DO $$
DECLARE
  v_ghost_clinic_id UUID := '130ff9e2-f1a6-4d3f-8aba-e175d3e1b2bf';
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.clinics c
    WHERE c.id = v_ghost_clinic_id
      AND c.name = 'Nova Clínica'
      AND NOT EXISTS (SELECT 1 FROM public.patients p WHERE p.clinic_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM public.appointments a WHERE a.clinic_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM public.business_clinic_assets bca WHERE bca.clinic_id = c.id)
  ) THEN
    DELETE FROM public.clinic_members WHERE clinic_id = v_ghost_clinic_id;
    DELETE FROM public.subscriptions WHERE clinic_id = v_ghost_clinic_id;
    DELETE FROM public.clinics WHERE id = v_ghost_clinic_id;

    UPDATE auth.users
    SET
      raw_user_meta_data = (COALESCE(raw_user_meta_data, '{}'::jsonb) - 'clinic_id' - 'clinic_name')
        || jsonb_build_object('account_type', 'business', 'standalone_professional', true, 'business_account', true),
      raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) - 'clinic_id'
    WHERE id = '5a669114-3e30-439b-a3df-f567a539e9bf';
  END IF;
END $$;
