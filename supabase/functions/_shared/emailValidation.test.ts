import { describe, expect, it } from 'vitest';
import {
  ALLOWED_EMAIL_DOMAINS,
  buildInvalidEmailErrorPayload,
  hasVerifiedGoogleOAuthIdentity,
  INVALID_EMAIL_ERROR_CODE,
  isKnownDisposableDomain,
  validateRegistrationEmail,
} from './emailValidation';

describe('emailValidation (backend)', () => {
  it('allows major phone-verified providers', () => {
    expect(validateRegistrationEmail('toko@gmail.com').valid).toBe(true);
    expect(validateRegistrationEmail('toko@yahoo.co.id').valid).toBe(true);
    expect(validateRegistrationEmail('toko@outlook.com').valid).toBe(true);
    expect(validateRegistrationEmail('toko@hotmail.com').valid).toBe(true);
    expect(validateRegistrationEmail('toko@icloud.com').valid).toBe(true);
    expect(validateRegistrationEmail('toko@zoho.com').valid).toBe(true);
  });

  it('blocks disposable, spam, and unverified custom domains', () => {
    const tempResult = validateRegistrationEmail('spammer@10minutemail.com');
    expect(tempResult.valid).toBe(false);
    expect(tempResult.reason).toBe('disposable_email');

    const payload = buildInvalidEmailErrorPayload(tempResult);
    expect(payload.success).toBe(false);
    expect(payload.code).toBe(INVALID_EMAIL_ERROR_CODE);
    expect(payload.error).toContain('Email tidak sah');
    expect(payload.error).toContain('Invalid email');
    expect(payload.errorId).toContain('Email tidak sah');
    expect(payload.errorEn).toContain('Invalid email');

    const customResult = validateRegistrationEmail('user@unverified-domain.xyz');
    expect(customResult.valid).toBe(false);
    expect(customResult.reason).toBe('unverified_provider');
  });

  it('blocks plus-addressing aliases even on allowed domains', () => {
    const res = validateRegistrationEmail('someone+2@gmail.com');
    expect(res.valid).toBe(false);
    expect(res.reason).toBe('plus_alias');
  });

  it('allows verified Google Workspace OAuth accounts while still blocking disposable domains', () => {
    expect(
      validateRegistrationEmail('owner@mybusiness.co.id', { verifiedGoogleOAuth: true }).valid
    ).toBe(true);

    expect(
      validateRegistrationEmail('fake@mailinator.com', { verifiedGoogleOAuth: true }).valid
    ).toBe(false);

    expect(
      validateRegistrationEmail('owner@mybusiness.co.id', { verifiedGoogleOAuth: false }).valid
    ).toBe(false);
  });

  it('detects verified Google OAuth identities only from server auth user metadata', () => {
    expect(hasVerifiedGoogleOAuthIdentity({ app_metadata: { provider: 'google' } })).toBe(true);
    expect(hasVerifiedGoogleOAuthIdentity({ identities: [{ provider: 'google' }] })).toBe(true);
    expect(hasVerifiedGoogleOAuthIdentity({ app_metadata: { provider: 'email' } })).toBe(false);
    expect(hasVerifiedGoogleOAuthIdentity(null)).toBe(false);
  });

  it('allows internal whitelist accounts only when explicitly opted in', () => {
    expect(
      validateRegistrationEmail('demo@idcashier.com', { allowInternalWhitelist: true }).valid
    ).toBe(true);
    expect(
      validateRegistrationEmail('demo@idcashier.com', { allowInternalWhitelist: false }).valid
    ).toBe(false);
  });

  it('keeps allowlist free of disposable patterns', () => {
    expect(ALLOWED_EMAIL_DOMAINS.every((domain) => !isKnownDisposableDomain(domain))).toBe(true);
  });
});
