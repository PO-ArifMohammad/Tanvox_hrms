import { SUPABASE_CA } from './supabase-ca';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '']);

function hostOf(databaseUrl: string): string {
  return new URL(databaseUrl).hostname.toLowerCase();
}

export function isLocalDatabase(databaseUrl: string): boolean {
  return LOCAL_HOSTS.has(hostOf(databaseUrl));
}

/**
 * How to connect: a database on another machine is always reached over an encrypted link, and its
 * certificate is checked so nobody in between can pose as it. An `sslmode` in the address wins.
 * DATABASE_CA holds the certificate of a provider that does not use a public one (Supabase's is built in).
 */
export function connectionOptions(databaseUrl: string, customCa = process.env.DATABASE_CA) {
  const chosenInUrl = new URL(databaseUrl).searchParams.has('sslmode');
  if (chosenInUrl || isLocalDatabase(databaseUrl)) return { connectionString: databaseUrl };
  const isSupabase = /\.supabase\.(com|co)$/.test(hostOf(databaseUrl));
  const ca = customCa || (isSupabase ? SUPABASE_CA : undefined);
  return { connectionString: databaseUrl, ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) } };
}

/** Stops a script that wipes or fills a database from touching one that is not on this computer. */
export function assertDisposableDatabase(databaseUrl: string, action: string): void {
  if (process.env.NODE_ENV === 'production') throw new Error(`Refusing to ${action}: NODE_ENV is production`);
  if (!isLocalDatabase(databaseUrl) && process.env.ALLOW_REMOTE_DB !== 'true') {
    throw new Error(`Refusing to ${action}: the database is on ${hostOf(databaseUrl)}, not on this computer. Set ALLOW_REMOTE_DB=true only if you are certain.`);
  }
}
