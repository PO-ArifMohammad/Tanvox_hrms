/**
 * Typed, validated environment. Fails fast at boot if something required is missing,
 * instead of surfacing as a confusing runtime error on the first request.
 */
export interface AppEnv {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  /** Network address to listen on: this computer only, unless HOST says otherwise */
  host: string;
  /** How many proxies stand in front of the API; decides which client address is believed */
  trustProxy: number;
  /** Swagger pages at /api/docs */
  apiDocs: boolean;
  corsOrigins: string[];
  appUrl: string;
  databaseUrl: string;
  jwtAccessSecret: string;
  jwtAccessTtl: string;
  refreshTokenTtlDays: number;
  storageDir: string;
  smtp: { host?: string; port: number; user?: string; pass?: string; from: string };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const MIN_SECRET_LENGTH = 32;

/** The key that signs every session. Whoever knows it can sign in as anyone, so the example value is never accepted. */
function signingSecret(): string {
  const secret = required('JWT_ACCESS_SECRET');
  if (secret.length < MIN_SECRET_LENGTH || /change-me|example/i.test(secret)) {
    throw new Error(
      'JWT_ACCESS_SECRET must be your own random value of 32 or more characters. Create one with:\n' +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"',
    );
  }
  return secret;
}

/** Cookies are marked Secure whenever people reach the portal over https. */
export function usesHttps(): boolean {
  return process.env.NODE_ENV === 'production' || (process.env.APP_URL ?? '').startsWith('https://');
}

/** Passwords and session cookies must never cross the network unencrypted. */
function assertHttps(env: AppEnv): AppEnv {
  if (env.nodeEnv !== 'production') return env;
  const plain = [env.appUrl, ...env.corsOrigins].filter((url) => !url.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url));
  if (plain.length) throw new Error(`APP_URL and CORS_ORIGINS must use https:// in production: ${plain.join(', ')}`);
  return env;
}

export function loadEnv(): AppEnv {
  const nodeEnv = (process.env.NODE_ENV ?? 'development') as AppEnv['nodeEnv'];
  return assertHttps({
    nodeEnv,
    port: Number(process.env.PORT ?? 4000),
    host: process.env.HOST || 'localhost',
    trustProxy: Number(process.env.TRUST_PROXY ?? 1),
    apiDocs: process.env.API_DOCS === 'true' && nodeEnv !== 'production',
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
    appUrl: process.env.APP_URL ?? 'http://localhost:5173',
    databaseUrl: required('DATABASE_URL'),
    jwtAccessSecret: signingSecret(),
    jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
    storageDir: process.env.STORAGE_DIR ?? './storage',
    smtp: {
      host: process.env.SMTP_HOST || undefined,
      port: Number(process.env.SMTP_PORT ?? 587),
      user: process.env.SMTP_USER || undefined,
      pass: process.env.SMTP_PASS || undefined,
      from: process.env.MAIL_FROM ?? 'HRM Portal <no-reply@hrm.local>',
    },
  });
}
