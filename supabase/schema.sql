-- ============================================================================
-- Travel Allowance (TA) Management Portal — Supabase PostgreSQL Schema
-- Egress & Log Optimized + Strict RLS & Edit-Lock Enforcement
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- A. Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cic_no text UNIQUE NOT NULL,
  code text,
  name text NOT NULL,
  place text NOT NULL,
  email text UNIQUE NOT NULL,
  phone_no text NOT NULL,
  upi_id text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_approved boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- B. Travel Allowance Applications
CREATE TABLE IF NOT EXISTS public.ta_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  travel_date date NOT NULL,
  co_travellers text,
  purpose text NOT NULL,
  from_location text NOT NULL,
  to_location text NOT NULL,
  distance_km numeric(10,2) NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  travel_fare numeric(10,2) NOT NULL DEFAULT 0 CHECK (travel_fare >= 0),
  mode text NOT NULL CHECK (length(trim(mode)) > 0),
  attachments text[] NOT NULL DEFAULT '{}',
  other_expenses_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (other_expenses_amount >= 0),
  other_expenses_desc text,
  total_amount numeric(10,2) GENERATED ALWAYS AS (travel_fare + other_expenses_amount) STORED,
  pay_amount numeric(10,2) CHECK (pay_amount IS NULL OR pay_amount >= 0),
  remarks text,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  admin_remark text,
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
  payment_medium text CHECK (payment_medium IN ('UPI', 'Bank Transfer', 'Cash', 'Other')),
  transaction_ref text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- C. Portal Settings (Single-row global feature flags)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  claims_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

INSERT INTO public.app_settings (id, claims_enabled)
VALUES (true, true)
ON CONFLICT (id) DO NOTHING;

-- Idempotent column upgrades for existing deployments
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS code text;

ALTER TABLE public.profiles
  ALTER COLUMN is_approved SET DEFAULT true;

ALTER TABLE public.ta_applications
  ADD COLUMN IF NOT EXISTS pay_amount numeric(10,2) CHECK (pay_amount IS NULL OR pay_amount >= 0);

ALTER TABLE public.ta_applications
  DROP CONSTRAINT IF EXISTS ta_applications_mode_check;

ALTER TABLE public.ta_applications
  ADD CONSTRAINT ta_applications_mode_check CHECK (length(trim(mode)) > 0);

-- ============================================================================
-- 2. INDEXES (Low-Scan, Index-Only / Fast Pagination)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_ta_applications_user_date
  ON public.ta_applications (user_id, travel_date DESC);

CREATE INDEX IF NOT EXISTS idx_ta_applications_status_date
  ON public.ta_applications (verification_status, payment_status, travel_date DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_cic_no
  ON public.profiles (cic_no);

CREATE INDEX IF NOT EXISTS idx_profiles_cic_no_upper
  ON public.profiles (upper(cic_no));

-- ============================================================================
-- 3. SECURITY HELPER FUNCTIONS (SECURITY DEFINER to avoid RLS recursion)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_approved = true
  );
$$;

CREATE OR REPLACE FUNCTION public.are_claims_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT claims_enabled FROM public.app_settings WHERE id = true LIMIT 1),
    true
  );
$$;

-- Minimal login / password-reset lookup by CIC No.
-- Returns ONLY id, email, is_approved without opening profiles SELECT to anon.
CREATE OR REPLACE FUNCTION public.lookup_login_by_cic(p_cic_no text)
RETURNS TABLE (
  id uuid,
  email text,
  is_approved boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.email, p.is_approved
  FROM public.profiles p
  WHERE upper(p.cic_no) = upper(trim(p_cic_no))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.lookup_login_by_cic(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_login_by_cic(text) TO anon, authenticated;

-- ============================================================================
-- 4. TRIGGERS (Auth Profile Sync + Strict Edit Lock + Status Rules)
-- ============================================================================

-- Auto-create profile row on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cic text;
BEGIN
  v_cic := upper(trim(COALESCE(NEW.raw_user_meta_data ->> 'cic_no', '')));
  IF v_cic = '' THEN
    v_cic := 'CIC-' || substr(NEW.id::text, 1, 8);
  END IF;

  INSERT INTO public.profiles (
    id,
    cic_no,
    code,
    name,
    place,
    email,
    phone_no,
    upi_id,
    role,
    is_approved
  )
  VALUES (
    NEW.id,
    v_cic,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'code', '')), ''),
    trim(COALESCE(NEW.raw_user_meta_data ->> 'name', 'User')),
    trim(COALESCE(NEW.raw_user_meta_data ->> 'place', '')),
    lower(trim(NEW.email)),
    trim(COALESCE(NEW.raw_user_meta_data ->> 'phone_no', '')),
    trim(COALESCE(NEW.raw_user_meta_data ->> 'upi_id', '')),
    'user',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Sync auth.users email updates into public.profiles.email so CIC login stays in sync
CREATE OR REPLACE FUNCTION public.sync_user_email_to_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    UPDATE public.profiles
    SET email = lower(trim(NEW.email))
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_updated ON auth.users;
CREATE TRIGGER on_auth_user_email_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_email_to_profile();

-- Prevent non-admins from escalating role, approval, or changing CIC No.
CREATE OR REPLACE FUNCTION public.enforce_profile_update_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow direct SQL / service_role maintenance or auth.users email-sync trigger (depth > 1)
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() AND pg_trigger_depth() <= 1 THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Only administrators can change user roles';
    END IF;
    IF NEW.is_approved IS DISTINCT FROM OLD.is_approved THEN
      RAISE EXCEPTION 'Only administrators can change approval status';
    END IF;
    IF NEW.cic_no IS DISTINCT FROM OLD.cic_no THEN
      RAISE EXCEPTION 'CIC No. cannot be changed by user';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Email must be updated via account email verification';
    END IF;
  END IF;

  NEW.cic_no := upper(trim(NEW.cic_no));
  NEW.email := lower(trim(NEW.email));
  NEW.code := NULLIF(trim(NEW.code), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_profile_update_rules ON public.profiles;
CREATE TRIGGER trg_enforce_profile_update_rules
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_update_rules();

-- Enforce strict edit-lock & workflow transitions on ta_applications
CREATE OR REPLACE FUNCTION public.enforce_ta_application_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();

  -- Allow direct DB / service_role operations when auth.uid() is NULL
  IF auth.uid() IS NULL OR public.is_admin() THEN
    -- Admin workflow timestamps & approved pay amount
    IF NEW.verification_status = 'verified' THEN
      NEW.pay_amount := COALESCE(NEW.pay_amount, OLD.total_amount);
    END IF;

    IF NEW.verification_status IN ('verified', 'rejected')
       AND OLD.verification_status IS DISTINCT FROM NEW.verification_status THEN
      NEW.verified_by := COALESCE(NEW.verified_by, auth.uid());
      NEW.verified_at := COALESCE(NEW.verified_at, now());
    ELSIF NEW.verification_status = 'pending'
       AND OLD.verification_status IS DISTINCT FROM 'pending' THEN
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.pay_amount := NULL;
    END IF;

    IF NEW.verification_status = 'rejected' THEN
      NEW.pay_amount := NULL;
      NEW.payment_status := 'unpaid';
      NEW.payment_medium := NULL;
      NEW.transaction_ref := NULL;
      NEW.paid_at := NULL;
    END IF;

    IF NEW.payment_status = 'paid' AND OLD.payment_status IS DISTINCT FROM 'paid' THEN
      IF NEW.verification_status <> 'verified' THEN
        RAISE EXCEPTION 'Only verified claims can be marked as paid';
      END IF;
      NEW.paid_at := COALESCE(NEW.paid_at, now());
    ELSIF NEW.payment_status = 'unpaid' AND OLD.payment_status IS DISTINCT FROM 'unpaid' THEN
      NEW.paid_at := NULL;
      NEW.payment_medium := NULL;
      NEW.transaction_ref := NULL;
    END IF;

    RETURN NEW;
  END IF;

  -- Non-admin restrictions
  IF OLD.verification_status = 'verified' THEN
    RAISE EXCEPTION 'Verified TA claims are locked and cannot be edited';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.pay_amount IS DISTINCT FROM OLD.pay_amount
     OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
     OR NEW.payment_medium IS DISTINCT FROM OLD.payment_medium
     OR NEW.transaction_ref IS DISTINCT FROM OLD.transaction_ref
     OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
     OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
     OR NEW.paid_at IS DISTINCT FROM OLD.paid_at THEN
    RAISE EXCEPTION 'Non-admin users cannot modify verification, pay amount, or payment metadata';
  END IF;

  -- If owner updates a rejected claim, reset back to pending and clear admin remark
  IF OLD.verification_status = 'rejected' THEN
    NEW.verification_status := 'pending';
    NEW.admin_remark := NULL;
    NEW.verified_by := NULL;
    NEW.verified_at := NULL;
    NEW.pay_amount := NULL;
  ELSIF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
    RAISE EXCEPTION 'Non-admin users cannot change verification status';
  ELSIF NEW.admin_remark IS DISTINCT FROM OLD.admin_remark THEN
    RAISE EXCEPTION 'Non-admin users cannot change admin remarks';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ta_application_rules ON public.ta_applications;
CREATE TRIGGER trg_enforce_ta_application_rules
  BEFORE UPDATE ON public.ta_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_ta_application_rules();

-- ============================================================================
-- 5. LIGHTWEIGHT KPI AGGREGATION RPCs (Zero Full-Table Row Fetching)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_user_ta_kpis()
RETURNS TABLE (
  total_claimed numeric,
  pending_verification numeric,
  verified_unpaid numeric,
  total_paid numeric,
  total_count bigint,
  pending_count bigint,
  verified_unpaid_count bigint,
  paid_count bigint,
  rejected_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(total_amount), 0)::numeric AS total_claimed,
    COALESCE(SUM(total_amount) FILTER (WHERE verification_status = 'pending'), 0)::numeric AS pending_verification,
    COALESCE(SUM(COALESCE(pay_amount, total_amount)) FILTER (WHERE verification_status = 'verified' AND payment_status = 'unpaid'), 0)::numeric AS verified_unpaid,
    COALESCE(SUM(COALESCE(pay_amount, total_amount)) FILTER (WHERE payment_status = 'paid'), 0)::numeric AS total_paid,
    COUNT(*)::bigint AS total_count,
    COUNT(*) FILTER (WHERE verification_status = 'pending')::bigint AS pending_count,
    COUNT(*) FILTER (WHERE verification_status = 'verified' AND payment_status = 'unpaid')::bigint AS verified_unpaid_count,
    COUNT(*) FILTER (WHERE payment_status = 'paid')::bigint AS paid_count,
    COUNT(*) FILTER (WHERE verification_status = 'rejected')::bigint AS rejected_count
  FROM public.ta_applications
  WHERE user_id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.get_user_ta_kpis() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_admin_ta_kpis()
RETURNS TABLE (
  total_claimed numeric,
  pending_verification numeric,
  verified_unpaid numeric,
  total_paid numeric,
  total_count bigint,
  pending_count bigint,
  verified_unpaid_count bigint,
  paid_count bigint,
  rejected_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(SUM(total_amount), 0)::numeric AS total_claimed,
    COALESCE(SUM(total_amount) FILTER (WHERE verification_status = 'pending'), 0)::numeric AS pending_verification,
    COALESCE(SUM(COALESCE(pay_amount, total_amount)) FILTER (WHERE verification_status = 'verified' AND payment_status = 'unpaid'), 0)::numeric AS verified_unpaid,
    COALESCE(SUM(COALESCE(pay_amount, total_amount)) FILTER (WHERE payment_status = 'paid'), 0)::numeric AS total_paid,
    COUNT(*)::bigint AS total_count,
    COUNT(*) FILTER (WHERE verification_status = 'pending')::bigint AS pending_count,
    COUNT(*) FILTER (WHERE verification_status = 'verified' AND payment_status = 'unpaid')::bigint AS verified_unpaid_count,
    COUNT(*) FILTER (WHERE payment_status = 'paid')::bigint AS paid_count,
    COUNT(*) FILTER (WHERE verification_status = 'rejected')::bigint AS rejected_count
  FROM public.ta_applications;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_ta_kpis() TO authenticated;

-- ============================================================================
-- 6. TABLE GRANTS & ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.ta_applications FROM anon;
REVOKE ALL ON public.app_settings FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ta_applications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ta_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- App Settings RLS
DROP POLICY IF EXISTS "app_settings_select_authenticated" ON public.app_settings;
CREATE POLICY "app_settings_select_authenticated"
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "app_settings_insert_admin" ON public.app_settings;
CREATE POLICY "app_settings_insert_admin"
  ON public.app_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "app_settings_update_admin" ON public.app_settings;
CREATE POLICY "app_settings_update_admin"
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Profiles RLS
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role = 'user'
    AND is_approved = true
  );

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- TA Applications RLS
DROP POLICY IF EXISTS "ta_select_own_or_admin" ON public.ta_applications;
CREATE POLICY "ta_select_own_or_admin"
  ON public.ta_applications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "ta_insert_approved_own" ON public.ta_applications;
CREATE POLICY "ta_insert_approved_own"
  ON public.ta_applications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.are_claims_enabled()
    AND (
      (
        auth.uid() = user_id
        AND public.is_approved_user()
        AND verification_status = 'pending'
        AND payment_status = 'unpaid'
        AND pay_amount IS NULL
        AND verified_by IS NULL
        AND verified_at IS NULL
        AND paid_at IS NULL
      )
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "ta_update_own_unlocked_or_admin" ON public.ta_applications;
CREATE POLICY "ta_update_own_unlocked_or_admin"
  ON public.ta_applications
  FOR UPDATE
  TO authenticated
  USING (
    (auth.uid() = user_id AND verification_status != 'verified')
    OR public.is_admin()
  )
  WITH CHECK (
    (auth.uid() = user_id AND verification_status != 'verified')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "ta_delete_own_unlocked_or_admin" ON public.ta_applications;
CREATE POLICY "ta_delete_own_unlocked_or_admin"
  ON public.ta_applications
  FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = user_id AND verification_status IN ('pending', 'rejected'))
    OR public.is_admin()
  );

-- ============================================================================
-- 7. SUPABASE STORAGE BUCKET & POLICIES (ta-receipts)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ta-receipts',
  'ta-receipts',
  false,
  512000,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "receipts_insert_own_approved" ON storage.objects;
CREATE POLICY "receipts_insert_own_approved"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'ta-receipts'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.is_approved_user()
  );

DROP POLICY IF EXISTS "receipts_select_own_or_admin" ON storage.objects;
CREATE POLICY "receipts_select_own_or_admin"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'ta-receipts'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "receipts_delete_own_or_admin" ON storage.objects;
CREATE POLICY "receipts_delete_own_or_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'ta-receipts'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ============================================================================
-- 8. FIRST ADMIN PROMOTION SNIPPET (Run manually after registering user)
-- ============================================================================
-- Replace 'CIC1001' with your registered admin CIC No.:
--
-- UPDATE public.profiles
-- SET role = 'admin', is_approved = true
-- WHERE upper(cic_no) = upper('CIC1001');
