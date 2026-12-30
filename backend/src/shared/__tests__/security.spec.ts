import { connectionOptions, isLocalDatabase, assertDisposableDatabase } from '../database/connection';
import { loadEnv } from '../config/env';
import { recogniseFile } from '../storage/file-type';
import { toCsv } from '../utils/csv';

const REMOTE = 'postgresql://u:p@db.example.org:5432/hrm';
const LOCAL = 'postgresql://u:p@localhost:54329/hrm?schema=public';
const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

describe('database link', () => {
  it('is encrypted and verified for every database on another machine', () => {
    expect(connectionOptions(REMOTE)).toMatchObject({ ssl: { rejectUnauthorized: true } });
    expect(connectionOptions('postgresql://u:p@aws-1.pooler.supabase.com:5432/postgres').ssl?.ca).toContain('BEGIN CERTIFICATE');
    expect(connectionOptions(REMOTE, 'my-ca').ssl?.ca).toBe('my-ca');
    expect(connectionOptions(LOCAL).ssl).toBeUndefined();
  });

  it('does not mistake a look-alike address for a local or Supabase one', () => {
    expect(isLocalDatabase('postgresql://u:p@localhost.evil.com/hrm')).toBe(false);
    expect(connectionOptions('postgresql://u:p@supabase.com.evil.com/hrm').ssl?.ca).toBeUndefined();
  });

  it('keeps the seed and clean scripts away from hosted databases', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.ALLOW_REMOTE_DB;
    expect(() => assertDisposableDatabase(REMOTE, 'clear every table')).toThrow(/not on this computer/);
    expect(() => assertDisposableDatabase(LOCAL, 'clear every table')).not.toThrow();
    process.env.NODE_ENV = 'production';
    expect(() => assertDisposableDatabase(LOCAL, 'clear every table')).toThrow(/production/);
  });
});

describe('signing key', () => {
  const start = (secret: string) => { process.env.DATABASE_URL = LOCAL; process.env.JWT_ACCESS_SECRET = secret; return loadEnv(); };

  it('must be private and long, in every environment', () => {
    process.env.NODE_ENV = 'development';
    expect(() => start('change-me-access-secret-at-least-32-characters')).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => start('short')).toThrow(/JWT_ACCESS_SECRET/);
    expect(start('0123456789abcdef0123456789abcdef').host).toBe('localhost');
  });
});

describe('uploads', () => {
  const file = (originalname: string, mimetype: string, content: string | number[]) => ({ originalname, mimetype, buffer: Buffer.from(content as string) });

  it('accepts a file whose name, type and content agree', () => {
    expect(recogniseFile(file('Offer letter.PDF', 'application/pdf', '%PDF-1.7 …'))?.extension).toBe('.pdf');
    expect(recogniseFile(file('me.jpeg', 'image/jpeg', [0xff, 0xd8, 0xff, 0xe0, 0]))?.extension).toBe('.jpg');
  });

  it('refuses disguised, renamed and unknown files', () => {
    expect(recogniseFile(file('certificate.pdf', 'application/pdf', 'MZ program'))).toBeNull();
    expect(recogniseFile(file('page.html', 'application/pdf', '%PDF-1.7'))).toBeNull();
    expect(recogniseFile(file('page.html', 'text/html', '<script>'))).toBeNull();
    expect(recogniseFile(file('x', 'constructor', 'x'))).toBeNull();
    expect(recogniseFile(file('data.csv', 'text/csv', [77, 90, 0, 1]))).toBeNull();
  });
});

it('CSV cells cannot start a formula, also after a tab or line break', () => {
  expect(toCsv(['a'], [['=1+1'], ['\t=1+1']])).toBe("a\r\n'=1+1\r\n'\t=1+1\r\n");
});
