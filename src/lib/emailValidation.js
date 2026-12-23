/**
 * Strict email validation for account registration.
 *
 * Blocks temporary, disposable, spam, and unverified custom email domains by
 * allowing only major email providers known to require phone number / strong
 * identity verification during account creation.
 */

export const ALLOWED_EMAIL_DOMAINS = Object.freeze([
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

export const ALLOWED_EMAIL_DOMAIN_SET = new Set(ALLOWED_EMAIL_DOMAINS);

// Explicit list of well-known disposable / temporary / spam email domains
// (used for clearer diagnostics and defense-in-depth alongside the strict allowlist).
export const KNOWN_DISPOSABLE_DOMAINS = Object.freeze([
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

const KNOWN_DISPOSABLE_DOMAIN_SET = new Set(KNOWN_DISPOSABLE_DOMAINS);

const DISPOSABLE_KEYWORD_PATTERNS = [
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

// Strict ASCII-only local part and domain checks to block Unicode homograph spoofing.
const LOCAL_PART_REGEX = /^[a-z0-9._%+-]+$/;
const DOMAIN_REGEX = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export const INVALID_EMAIL_ERROR_CODE = 'INVALID_EMAIL_DOMAIN';

export const EMAIL_VALIDATION_MESSAGES = Object.freeze({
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

/**
 * Normalize an email string for consistent comparison.
 * @param {string} email
 * @returns {string}
 */
export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

/**
 * Check whether a domain matches known disposable/temporary email providers.
 * @param {string} domain
 * @returns {boolean}
 */
export function isKnownDisposableDomain(domain) {
  const normalizedDomain = String(domain || '').trim().toLowerCase();
  if (!normalizedDomain) return false;

  if (KNOWN_DISPOSABLE_DOMAIN_SET.has(normalizedDomain)) {
    return true;
  }

  // Also check parent domain for subdomain disposable services (e.g. x.yopmail.com)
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
 * Build a combined bilingual error message (Indonesian + English).
 * @param {'invalid_format'|'disposable_email'|'unverified_provider'|'plus_alias'} reason
 * @returns {string}
 */
export function formatBilingualEmailError(reason = 'unverified_provider') {
  const msg = EMAIL_VALIDATION_MESSAGES[reason] || EMAIL_VALIDATION_MESSAGES.unverified_provider;
  return `${msg.id} | ${msg.en}`;
}

/**
 * Validate whether an email is allowed to register an account.
 *
 * @param {string} email
 * @returns {{
 *   valid: boolean,
 *   normalizedEmail: string,
 *   domain: string,
 *   reason: null | 'invalid_format' | 'disposable_email' | 'unverified_provider' | 'plus_alias',
 *   code: null | string,
 *   titleId: string | null,
 *   titleEn: string | null,
 *   messageId: string | null,
 *   messageEn: string | null,
 *   message: string | null
 * }}
 */
export function validateRegistrationEmail(email) {
  const normalizedEmail = normalizeEmail(email);

  const buildError = (reason, domain = '') => {
    const msg = EMAIL_VALIDATION_MESSAGES[reason] || EMAIL_VALIDATION_MESSAGES.unverified_provider;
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

  // Block plus-addressing aliases (e.g., user+trial2@gmail.com) used to create multiple accounts
  if (localPart.includes('+')) {
    return buildError('plus_alias', domain);
  }

  // Explicit disposable/temporary email detection first (for accurate reason/diagnostics)
  if (isKnownDisposableDomain(domain)) {
    return buildError('disposable_email', domain);
  }

  // Strict allowlist: only major phone-verified email providers are permitted
  if (!ALLOWED_EMAIL_DOMAIN_SET.has(domain)) {
    return buildError('unverified_provider', domain);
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

export function isAllowedRegistrationEmail(email) {
  return validateRegistrationEmail(email).valid;
}
