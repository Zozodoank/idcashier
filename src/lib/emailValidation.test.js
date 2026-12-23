import { describe, expect, it } from 'vitest';
import {
  ALLOWED_EMAIL_DOMAINS,
  INVALID_EMAIL_ERROR_CODE,
  isAllowedRegistrationEmail,
  isKnownDisposableDomain,
  validateRegistrationEmail,
} from './emailValidation';

describe('emailValidation (frontend)', () => {
  it('allows major phone-verified email providers (Google, Yahoo, Microsoft, Apple, Zoho, etc.)', () => {
    const validEmails = [
      'owner@gmail.com',
      'OWNER@GMAIL.COM',
      '  toko.ku@googlemail.com  ',
      'kasir@yahoo.com',
      'usaha@yahoo.co.id',
      'shop@ymail.com',
      'shop@rocketmail.com',
      'merchant@outlook.com',
      'merchant@outlook.co.id',
      'merchant@hotmail.com',
      'merchant@live.com',
      'merchant@msn.com',
      'owner@icloud.com',
      'owner@me.com',
      'owner@zoho.com',
      'owner@zohomail.com',
      'owner@aol.com',
      'owner@qq.com',
      'owner@163.com',
      'owner@naver.com',
    ];

    for (const email of validEmails) {
      const result = validateRegistrationEmail(email);
      expect(result.valid).toBe(true);
      expect(result.reason).toBeNull();
      expect(isAllowedRegistrationEmail(email)).toBe(true);
    }
  });

  it('blocks known temporary / disposable / spam email domains with bilingual warnings', () => {
    const disposableEmails = [
      'abuse1@tempmail.com',
      'abuse2@temp-mail.org',
      'abuse3@10minutemail.com',
      'abuse4@guerrillamail.com',
      'abuse5@mailinator.com',
      'abuse6@yopmail.com',
      'abuse7@sub.yopmail.com',
      'abuse8@sharklasers.com',
      'abuse9@maildrop.cc',
      'abuse10@getnada.com',
      'abuse11@mohmal.com',
      'abuse12@trashmail.com',
      'abuse13@mytemp.email',
      'abuse14@super-tempmail-new.xyz',
    ];

    for (const email of disposableEmails) {
      const result = validateRegistrationEmail(email);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('disposable_email');
      expect(result.code).toBe(INVALID_EMAIL_ERROR_CODE);
      expect(result.titleId).toBe('Email tidak sah');
      expect(result.titleEn).toBe('Invalid email');
      expect(result.messageId).toContain('Email tidak sah');
      expect(result.messageEn).toContain('Invalid email');
      expect(result.message).toContain('Email tidak sah');
      expect(result.message).toContain('Invalid email');
    }
  });

  it('blocks unknown / unverified custom domains and subdomain spoofing', () => {
    const blockedEmails = [
      'user@randomdomain.xyz',
      'user@my-spam-domain.top',
      'user@gmail.com.evil.com',
      'user@sub.gmail.com',
      'user@mail.yahoo.com',
      'user@protonmail.com',
      'user@example.com',
    ];

    for (const email of blockedEmails) {
      const result = validateRegistrationEmail(email);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('unverified_provider');
      expect(result.messageId).toContain('Email tidak sah');
      expect(result.messageEn).toContain('Invalid email');
    }
  });

  it('blocks plus-addressing aliases used to register multiple accounts from one mailbox', () => {
    const result = validateRegistrationEmail('attacker+trial2@gmail.com');
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('plus_alias');
    expect(result.messageId).toContain('Email tidak sah');
    expect(result.messageEn).toContain('Invalid email');
  });

  it('blocks malformed emails and Unicode homograph spoofing', () => {
    const malformed = [
      '',
      'not-an-email',
      'user@',
      '@gmail.com',
      'user..name@gmail.com',
      '.user@gmail.com',
      'user.@gmail.com',
      'user@gm\u0430il.com', // Cyrillic 'а' homograph
      'user@gmail',
    ];

    for (const email of malformed) {
      const result = validateRegistrationEmail(email);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('invalid_format');
      expect(result.messageId).toContain('Email tidak sah');
      expect(result.messageEn).toContain('Invalid email');
    }
  });

  it('detects disposable keyword patterns and keeps allowlist clean', () => {
    expect(isKnownDisposableDomain('mailinator.com')).toBe(true);
    expect(isKnownDisposableDomain('fresh-throwaway.io')).toBe(true);
    expect(isKnownDisposableDomain('gmail.com')).toBe(false);
    expect(ALLOWED_EMAIL_DOMAINS.every((d) => !isKnownDisposableDomain(d))).toBe(true);
  });
});
