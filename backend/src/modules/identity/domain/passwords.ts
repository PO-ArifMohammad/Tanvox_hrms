import { randomBytes, randomInt, createHash } from 'node:crypto';
import { bcryptCompare, bcryptHash } from '../../../shared/utils/bcrypt-pool';

const BCRYPT_ROUNDS = 12;

export const PASSWORD_RULES = 'Use at least 8 characters with an uppercase letter, a lowercase letter and a number';

export function isStrongPassword(pw: string): boolean {
  return pw.length >= 8 && pw.length <= 128 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
}

/** Passwords that satisfy the rules above and are still guessed first; compared without case and symbols. */
const COMMON_PASSWORDS = new Set([
  'password1', 'password12', 'password123', 'password1234', 'passw0rd', 'passw0rd1', 'welcome1', 'welcome12', 'welcome123', 'admin123', 'admin1234',
  'admin12345', 'qwerty12', 'qwerty123', 'qwerty1234', 'abcd1234', 'abc12345', 'abcd12345', 'letmein1', 'letmein123', 'changeme1', 'changeme123',
  'test1234', 'test12345', 'demo1234', 'user1234', 'login123', 'india123', 'india1234', 'employee1', 'employee123', 'company123', 'iloveyou1',
]);

export function isCommonPassword(pw: string): boolean {
  return COMMON_PASSWORDS.has(pw.toLowerCase().replace(/[^a-z0-9]/g, ''));
}

export function hashPassword(pw: string): Promise<string> {
  return bcryptHash(pw, BCRYPT_ROUNDS);
}

export function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcryptCompare(pw, hash);
}

/** Readable one-time password, e.g. "Kite-4821-Moss" — shown once to the admin who created the account. */
export function generateTempPassword(): string {
  const words = ['Kite', 'Moss', 'Pine', 'Reef', 'Dune', 'Fern', 'Opal', 'Sage', 'Teak', 'Wren', 'Lark', 'Cove'];
  const w = () => words[randomInt(words.length)];
  return `${w()}-${randomInt(1000, 9999)}-${w()}`;
}

export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
