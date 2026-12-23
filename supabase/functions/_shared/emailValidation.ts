/**
 * Server-side strict email validation for account registration.
 *
 * Mirrors src/lib/emailValidation.js so frontend and Supabase Edge Functions
 * enforce the exact same policy: only major email providers known to require
 * phone number / strong identity verification are allowed for new signups.
 */

export const ALLOWED_EMAIL_DOMAINS: readonly string[] = Object.freeze([
  // Google
  'gmail.com',
  'googlemail.com',

  // Yahoo & AOL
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

  // Microsoft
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

  // Apple iCloud
  'icloud.com',
  'me.com',
  'mac.com',

  // Zoho Mail (phone-verified)
  'zoho.com',
  'zohomail.com',
  'zohomail.in',
  'zohomail.eu',
  'zohomail.com.au',

  // Major phone-verified Asian providers
  'qq.com',
  'foxmail.com',
  '163.com',
  '126.com',
  'yeah.net',
  'naver.com',
  'kakao.com',
  'daum.net',
  'hanmail.net',
]);

export const ALLOWED_EMAIL_DOMAIN_SET = new Set<string>(ALLOWED_EMAIL_DOMAINS);

// Internal system/demo accounts that must never be blocked from login or recovery flows.
export const INTERNAL_WHITELIST_EMAILS = new Set<string>([
  'demo@idcashier.com',
  'testing@idcashier.com',
  'jho.j80@gmail.com',
]);

export const KNOWN_DISPOSABLE_DOMAINS: readonly string[] = Object.freeze([
  '10minutemail.com',
  '10minutemail.net',
  '10minutemail.org',
  '10minmail.com',
  '20minutemail.com',
  '33mail.com',
  'anonymbox.com',
  'binkmail.com',
  'bobmail.info',
  'burnermail.io',
  'crazymailing.com',
  'discard.email',
  'discardmail.com',
  'disposablemail.com',
  'dispostable.com',
  'dropmail.me',
  'emailfake.com',
  'emailondeck.com',
  'emailtemporario.com.br',
  'fakeinbox.com',
  'fakemail.net',
  'fakemailgenerator.com',
  'generator.email',
  'getairmail.com',
  'getnada.com',
  'grr.la',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'harakirimail.com',
  'inboxbear.com',
  'inboxkitten.com',
  'jetable.org',
  'luxusmail.org',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'mailinator2.com',
  'mailnesia.com',
  'mailnull.com',
  'mailtemp.net',
  'mailtothis.com',
  'meltmail.com',
  'mintemail.com',
  'minuteinbox.com',
  'moakt.cc',
  'moakt.co',
  'moakt.com',
  'moakt.ws',
  'mohmal.com',
  'mohmal.im',
  'mohmal.in',
  'mytemp.email',
  'nada.email',
  'nada.ltd',
  'pokemail.net',
  'sharklasers.com',
  'spam4.me',
  'spambog.com',
  'spambog.de',
  'spambog.ru',
  'spambox.us',
  'spamgourmet.com',
  'temp-mail.io',
  'temp-mail.org',
  'temp-mail.ru',
  'tempail.com',
  'tempemail.net',
  'tempinbox.com',
  'tempmail.com',
  'tempmail.de',
  'tempmail.email',
  'tempmail.net',
  'tempmail.org',
  'tempmail.plus',
  'tempmailaddress.com',
  'tempmailo.com',
  'tempomail.fr',
  'tempr.email',
  'throwawaymail.com',
  'tmailor.com',
  'tmpmail.net',
  'tmpmail.org',
  'trashmail.at',
  'trashmail.com',
  'trashmail.de',
  'trashmail.me',
  'trashmail.net',
  'trashmail.org',
  'wegwerfmail.de',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
]);

const KNOWN_DISPOSABLE_DOMAIN_SET = new Set<string>(KNOWN_DISPOSABLE_DOMAINS);

const DISPOSABLE_KEYWORD_PATTERNS: readonly RegExp[] = [
  /temp[-_.]?mail/i,
  /tmp[-_.]?mail/i,
  /trash[-_.]?mail/i,
  /throw[-_.]?away/i,
  /dispos(able|e)/i,
  /guerrilla[-_.]?mail/i,
  /mailinator/i,
  /yopmail/i,
  /10min(ute)?/i,
  /fake[-_.]?(mail|inbox)/i,
  /burner[-_.]?mail/i,
  /minute[-_.]?inbox/i,
  /spam[-_.]?(box|gourmet|free|hole|la|me|bog)/i,
  /mohmal/i,
  /sharklasers/i,
  /maildrop/i,
  /getnada/i,
];

const LOCAL_PART_REGEX = /^[a-z0-9._%+-]+$/;
const DOMAIN_REGEX = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export const INVALID_EMAIL_ERROR_CODE = 'INVALID_EMAIL_DOMAIN';

export type EmailValidationReason =
  | 'invalid_format'
  | 'disposable_email'
  | 'unverified_provider'
  | 'plus_alias';

export interface EmailValidationResult {
  valid: boolean;
  normalizedEmail: string;
  domain: string;
  reason: EmailValidationReason | null;
  code: string | null;
  titleId: string | null;
  titleEn: string | null;
  messageId: string | null;
  messageEn: string | null;
  message: string | null;
}

export interface EmailValidationOptions {
  /**
   * Set to true ONLY when the caller's Supabase Auth user record has been
   * server-verified as a genuine Google OAuth identity (e.g. Google Workspace).
   * Never trust a client-supplied oauthProvider flag for this option.
   */
  verifiedGoogleOAuth?: boolean;
  /**
   * Allow internal system accounts (e.g. demo@idcashier.com) during login/sync.
   */
  allowInternalWhitelist?: boolean;
}

export const EMAIL_VALIDATION_MESSAGES: Record<
  EmailValidationReason,
  { titleId: string; titleEn: string; id: string; en: string }
> = Object.freeze({
  invalid_format: Object.freeze({
    titleId: 'Email tidak sah',
    titleEn: 'Invalid email',
    id: 'Email tidak sah. Silakan masukkan alamat email dengan format yang benar dari penyedia email terpercaya (seperti Gmail, Yahoo, Outlook/Hotmail, atau iCloud).',
    en: 'Invalid email. Please enter a properly formatted email address from a trusted phone-verified provider (such as Gmail, Yahoo, Outlook/Hotmail, or iCloud).',
  }),
  disposable_email: Object.freeze({
    titleId: 'Email tidak sah',
    titleEn: 'Invalid email',
    id: 'Email tidak sah. Email sementara (temporary/disposable) atau berpotensi spam tidak diperbolehkan. Gunakan email resmi dari penyedia besar yang memerlukan verifikasi nomor telepon (seperti Google/Gmail, Yahoo, Microsoft/Outlook, atau iCloud).',
    en: 'Invalid email. Temporary, disposable, or spam-prone email addresses are not allowed. Please use an official email from a major phone-verified provider (such as Google/Gmail, Yahoo, Microsoft/Outlook, or iCloud).',
  }),
  unverified_provider: Object.freeze({
    titleId: 'Email tidak sah',
    titleEn: 'Invalid email',
    id: 'Email tidak sah. Hanya penyedia email besar yang memerlukan verifikasi nomor telepon yang diizinkan (seperti Gmail, Yahoo, Outlook/Hotmail, iCloud, Zoho, dll.). Email sementara, spam, atau tidak terverifikasi tidak diperbolehkan.',
    en: 'Invalid email. Only major email providers that require phone verification are allowed (such as Gmail, Yahoo, Outlook/Hotmail, iCloud, Zoho, etc.). Temporary, spam, or unverified email domains are not permitted.',
  }),
  plus_alias: Object.freeze({
    titleId: 'Email tidak sah',
    titleEn: 'Invalid email',
    id: 'Email tidak sah. Alamat email dengan tanda "+" (alias/sub-addressing) tidak diperbolehkan untuk pendaftaran. Gunakan alamat email utama Anda.',
    en: 'Invalid email. Email addresses with "+" aliases (sub-addressing) are not allowed for registration. Please use your primary email address.',
  }),
});

export function normalizeEmail(email: unknown): string {
  return String(email || '').trim().toLowerCase();
}

export function isKnownDisposableDomain(domain: string): boolean {
  const normalizedDomain = String(domain || '').trim().toLowerCase();
  if (!normalizedDomain) return false;

  if (KNOWN_DISPOSABLE_DOMAIN_SET.has(normalizedDomain)) {
    return true;
  }

  const parts = normalizedDomain.split('.');
  for (let i = 1; i < parts.length - 1; i += 1) {
    const parent = parts.slice(i).join('.');
    if (KNOWN_DISPOSABLE_DOMAIN_SET.has(parent)) {
      return true;
    }
  }

  return DISPOSABLE_KEYWORD_PATTERNS.some((pattern) => pattern.test(normalizedDomain));
}

/**
 * Checks whether a Supabase auth user object (fetched directly from Auth API)
 * has a genuine Google OAuth identity (e.g. personal Gmail or Google Workspace).
 */
export function hasVerifiedGoogleOAuthIdentity(authUser: any): boolean {
  if (!authUser || typeof authUser !== 'object') return false;
  if (authUser.app_metadata?.provider === 'google') return true;
  if (Array.isArray(authUser.app_metadata?.providers) && authUser.app_metadata.providers.includes('google')) {
    return true;
  }
  if (Array.isArray(authUser.identities)) {
    return authUser.identities.some((identity: any) => identity?.provider === 'google');
  }
  return false;
}

export function validateRegistrationEmail(
  email: unknown,
  options: EmailValidationOptions = {}
): EmailValidationResult {
  const normalizedEmail = normalizeEmail(email);

  const buildError = (reason: EmailValidationReason, domain = ''): EmailValidationResult => {
    const msg = EMAIL_VALIDATION_MESSAGES[reason];
    return {
      valid: false,
      normalizedEmail,
      domain,
      reason,
      code: INVALID_EMAIL_ERROR_CODE,
      titleId: msg.titleId,
      titleEn: msg.titleEn,
      messageId: msg.id,
      messageEn: msg.en,
      message: `${msg.id} | ${msg.en}`,
    };
  };

  if (options.allowInternalWhitelist && INTERNAL_WHITELIST_EMAILS.has(normalizedEmail)) {
    const domain = normalizedEmail.split('@')[1] || '';
    return {
      valid: true,
      normalizedEmail,
      domain,
      reason: null,
      code: null,
      titleId: null,
      titleEn: null,
      messageId: null,
      messageEn: null,
      message: null,
    };
  }

  if (!normalizedEmail || normalizedEmail.length > 254) {
    return buildError('invalid_format');
  }

  const atParts = normalizedEmail.split('@');
  if (atParts.length !== 2) {
    return buildError('invalid_format');
  }

  const [localPart, domain] = atParts;

  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !LOCAL_PART_REGEX.test(localPart)
  ) {
    return buildError('invalid_format', domain);
  }

  if (
    !domain ||
    domain.length > 253 ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..') ||
    !DOMAIN_REGEX.test(domain)
  ) {
    return buildError('invalid_format', domain);
  }

  if (localPart.includes('+')) {
    return buildError('plus_alias', domain);
  }

  if (isKnownDisposableDomain(domain)) {
    return buildError('disposable_email', domain);
  }

  if (!ALLOWED_EMAIL_DOMAIN_SET.has(domain)) {
    // Allow genuine Google Workspace accounts signed in via verified Google OAuth.
    if (!options.verifiedGoogleOAuth) {
      return buildError('unverified_provider', domain);
    }
  }

  return {
    valid: true,
    normalizedEmail,
    domain,
    reason: null,
    code: null,
    titleId: null,
    titleEn: null,
    messageId: null,
    messageEn: null,
    message: null,
  };
}

export function isAllowedRegistrationEmail(
  email: unknown,
  options: EmailValidationOptions = {}
): boolean {
  return validateRegistrationEmail(email, options).valid;
}

export function buildInvalidEmailErrorPayload(validation: EmailValidationResult) {
  return {
    success: false,
    code: validation.code || INVALID_EMAIL_ERROR_CODE,
    reason: validation.reason || 'unverified_provider',
    error: validation.message || `${EMAIL_VALIDATION_MESSAGES.unverified_provider.id} | ${EMAIL_VALIDATION_MESSAGES.unverified_provider.en}`,
    errorId: validation.messageId || EMAIL_VALIDATION_MESSAGES.unverified_provider.id,
    errorEn: validation.messageEn || EMAIL_VALIDATION_MESSAGES.unverified_provider.en,
    titleId: validation.titleId || EMAIL_VALIDATION_MESSAGES.unverified_provider.titleId,
    titleEn: validation.titleEn || EMAIL_VALIDATION_MESSAGES.unverified_provider.titleEn,
  };
}
