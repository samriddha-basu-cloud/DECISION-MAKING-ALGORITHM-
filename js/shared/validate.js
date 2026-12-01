// Field validation shared by the browser (instant alerts) and the API (authoritative checks).
// Every function returns an error message, or '' when the value is valid.

export const LIMITS = { name: 80, institute: 120, email: 254, passwordMin: 8, passwordMax: 128 };

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
// Practical email check: local@domain.tld, no spaces, one @, a dot in the domain, TLD of 2+ letters.
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
export const normalizeEmail = (v) => String(v ?? '').trim().toLowerCase();

export function checkName(v) {
  const s = clean(v);
  if (!s) return 'Please enter your name.';
  if (s.length < 2) return 'Name must be at least 2 characters.';
  if (s.length > LIMITS.name) return `Name must be at most ${LIMITS.name} characters.`;
  if (!NAME_RE.test(s)) return 'Name can contain only letters, spaces, dots, apostrophes and hyphens.';
  return '';
}

export function checkInstitute(v) {
  const s = clean(v);
  if (!s) return 'Please enter your institute.';
  if (s.length < 2) return 'Institute must be at least 2 characters.';
  if (s.length > LIMITS.institute) return `Institute must be at most ${LIMITS.institute} characters.`;
  if (!/[\p{L}]/u.test(s)) return 'Institute name must contain letters.';
  if (/[<>{}]/.test(s)) return 'Institute name contains characters that are not allowed.';
  return '';
}

export function checkEmail(v) {
  const s = normalizeEmail(v);
  if (!s) return 'Please enter your email address.';
  if (s.length > LIMITS.email) return 'Email address is too long.';
  if (!EMAIL_RE.test(s) || s.includes('..')) return 'Please enter a valid email address, like name@example.com.';
  return '';
}

/** Strength 0–4 used by the meter. */
export function passwordStrength(p) {
  const s = String(p ?? '');
  let score = 0;
  if (s.length >= 8) score++;
  if (s.length >= 12) score++;
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) score++;
  if (/\d/.test(s) && /[^A-Za-z0-9]/.test(s)) score++;
  return Math.min(score, 4);
}

export function checkPassword(v, { forSignIn = false } = {}) {
  const s = String(v ?? '');
  if (!s) return 'Please enter your password.';
  if (forSignIn) return s.length > LIMITS.passwordMax ? 'Password is too long.' : '';
  if (s.length < LIMITS.passwordMin) return `Password must be at least ${LIMITS.passwordMin} characters.`;
  if (s.length > LIMITS.passwordMax) return `Password must be at most ${LIMITS.passwordMax} characters.`;
  if (/^\s|\s$/.test(s)) return 'Password cannot start or end with a space.';
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'Password must contain at least one letter and one number.';
  return '';
}

export function checkConfirm(password, confirm) {
  if (!String(confirm ?? '')) return 'Please re-enter your password.';
  return password === confirm ? '' : 'Passwords do not match.';
}
