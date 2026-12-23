-- 016_enforce_verified_email_domains.sql
-- Memblokir pendaftaran akun baru dengan email temporary/disposable/spam/tidak terverifikasi
-- langsung di level Supabase Auth (Before User Created Hook).
--
-- Cara mengaktifkan di Supabase Dashboard:
--   1. Jalankan SQL ini di SQL Editor / migrasi database.
--   2. Buka Authentication -> Hooks -> Before User Created.
--   3. Pilih Postgres function: public.hook_block_unverified_email_domains.
--
-- Catatan:
--   - Hanya berjalan untuk pendaftaran akun BARU (user lama tidak terpengaruh).
--   - Akun Google OAuth asli (termasuk Google Workspace) tetap diizinkan selama
--     bukan domain temporary/disposable.
--   - Pendaftaran manual via email/password hanya mengizinkan domain penyedia email
--     besar yang memerlukan verifikasi nomor telepon.

CREATE OR REPLACE FUNCTION public.is_allowed_registration_email(p_email text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_email text;
  v_local text;
  v_domain text;
  v_allowed_domains text[] := ARRAY[
    -- Google
    'gmail.com',
    'googlemail.com',
    -- Yahoo & AOL
    'yahoo.com',
    'yahoo.co.id',
    'yahoo.co.uk',
    'yahoo.com.sg',
    'yahoo.com.my',
    'yahoo.com.au',
    'yahoo.co.jp',
    'yahoo.co.in',
    'yahoo.ca',
    'yahoo.de',
    'yahoo.fr',
    'yahoo.es',
    'yahoo.it',
    'yahoo.com.br',
    'yahoo.com.ph',
    'yahoo.com.tw',
    'yahoo.com.hk',
    'ymail.com',
    'rocketmail.com',
    'myyahoo.com',
    'aol.com',
    -- Microsoft
    'outlook.com',
    'outlook.co.id',
    'outlook.sg',
    'outlook.my',
    'outlook.co.uk',
    'outlook.com.au',
    'outlook.de',
    'outlook.fr',
    'outlook.es',
    'outlook.it',
    'outlook.jp',
    'outlook.kr',
    'outlook.com.br',
    'hotmail.com',
    'hotmail.co.id',
    'hotmail.co.uk',
    'hotmail.sg',
    'hotmail.my',
    'hotmail.fr',
    'hotmail.de',
    'hotmail.es',
    'hotmail.it',
    'hotmail.co.jp',
    'live.com',
    'live.co.id',
    'live.co.uk',
    'live.com.sg',
    'live.com.my',
    'live.com.au',
    'msn.com',
    -- Apple iCloud
    'icloud.com',
    'me.com',
    'mac.com',
    -- Zoho Mail (phone-verified)
    'zoho.com',
    'zohomail.com',
    'zohomail.in',
    'zohomail.eu',
    'zohomail.com.au',
    -- Major phone-verified Asian providers
    'qq.com',
    'foxmail.com',
    '163.com',
    '126.com',
    'yeah.net',
    'naver.com',
    'kakao.com',
    'daum.net',
    'hanmail.net'
  ];
BEGIN
  IF p_email IS NULL THEN
    RETURN false;
  END IF;

  v_email := lower(btrim(p_email));

  -- Internal system whitelist accounts
  IF v_email IN ('demo@idcashier.com', 'testing@idcashier.com', 'jho.j80@gmail.com') THEN
    RETURN true;
  END IF;

  IF length(v_email) = 0 OR length(v_email) > 254 OR position('@' IN v_email) = 0 THEN
    RETURN false;
  END IF;

  -- Must contain exactly one '@'
  IF array_length(string_to_array(v_email, '@'), 1) <> 2 THEN
    RETURN false;
  END IF;

  v_local := split_part(v_email, '@', 1);
  v_domain := split_part(v_email, '@', 2);

  -- Strict local part check + block '+' sub-addressing aliases
  IF length(v_local) = 0 OR length(v_local) > 64 THEN
    RETURN false;
  END IF;
  IF left(v_local, 1) = '.' OR right(v_local, 1) = '.' OR position('..' IN v_local) > 0 THEN
    RETURN false;
  END IF;
  IF position('+' IN v_local) > 0 THEN
    RETURN false;
  END IF;
  IF v_local !~ '^[a-z0-9._%-]+$' THEN
    RETURN false;
  END IF;

  -- Strict ASCII domain check + allowlist match
  IF v_domain !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' THEN
    RETURN false;
  END IF;

  RETURN v_domain = ANY(v_allowed_domains);
END;
$$;

CREATE OR REPLACE FUNCTION public.hook_block_unverified_email_domains(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_email text;
  v_provider text;
BEGIN
  v_email := lower(btrim(COALESCE(event->'user'->>'email', '')));
  v_provider := lower(btrim(COALESCE(event->'user'->'app_metadata'->>'provider', '')));

  -- Allow genuine Google OAuth accounts (including Google Workspace) unless empty
  IF v_provider = 'google' AND length(v_email) > 0 THEN
    RETURN '{}'::jsonb;
  END IF;

  IF NOT public.is_allowed_registration_email(v_email) THEN
    RETURN jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 400,
        'message',
        'Email tidak sah. Hanya penyedia email besar yang memerlukan verifikasi nomor telepon yang diizinkan (Gmail, Yahoo, Outlook/Hotmail, iCloud, Zoho, dll.). | Invalid email. Temporary, spam, or unverified email domains are not allowed. Please use a major phone-verified email provider (Gmail, Yahoo, Outlook/Hotmail, iCloud, Zoho, etc.).'
      )
    );
  END IF;

  RETURN '{}'::jsonb;
END;
$$;

GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.is_allowed_registration_email(text) TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.hook_block_unverified_email_domains(jsonb) TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.is_allowed_registration_email(text) FROM authenticated, anon, public;
REVOKE EXECUTE ON FUNCTION public.hook_block_unverified_email_domains(jsonb) FROM authenticated, anon, public;
