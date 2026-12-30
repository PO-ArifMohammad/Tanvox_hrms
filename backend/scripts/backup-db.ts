/**
 * Saves every table (and the uploaded files) to a dated folder. Read-only on the database.
 *
 *   npm run db:backup
 *
 * BACKUP_DIR        where backups go (default: ../../hrm-portal-backups, outside the project)
 * BACKUP_KEEP_DAYS  older backups are removed (default 30)
 *
 * A backup holds personal data and password hashes: keep it private and copy it off this computer.
 */
import 'dotenv/config';
import { cp, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Client } from 'pg';
import { connectionOptions } from '../src/shared/database/connection';

const ROOT = resolve(process.env.BACKUP_DIR ?? resolve(__dirname, '..', '..', '..', 'hrm-portal-backups'));
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS ?? 30);
const NAME = /^backup-(\d{4}-\d{2}-\d{2})T[\d-]+$/;

async function main() {
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const target = resolve(ROOT, `backup-${stamp}`);
  // Written under another name first, so a backup that stopped half way is never mistaken for a good one.
  const partial = `${target}.partial`;
  await mkdir(partial, { recursive: true });

  const db = new Client(connectionOptions(process.env.DATABASE_URL!));
  await db.connect();
  const counts: Record<string, number> = {};
  try {
    // One snapshot, so the tables agree with each other.
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { rows: tables } = await db.query<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1`);
    for (const { tablename } of tables) {
      const { rows } = await db.query<{ row: string }>(`SELECT row_to_json(t)::text AS row FROM public."${tablename}" t`);
      await writeFile(resolve(partial, `${tablename}.jsonl.gz`), gzipSync(rows.map((r) => r.row).join('\n')));
      counts[tablename] = rows.length;
    }
    await db.query('COMMIT');
  } finally {
    await db.end();
  }

  const uploads = resolve(process.env.STORAGE_DIR ?? resolve(__dirname, '..', 'storage'));
  if (existsSync(uploads)) await cp(uploads, resolve(partial, 'uploads'), { recursive: true });
  await writeFile(resolve(partial, 'manifest.json'), JSON.stringify({ takenAt: new Date().toISOString(), counts }, null, 2));
  await rename(partial, target);

  const oldest = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  for (const name of await readdir(ROOT)) {
    const day = NAME.exec(name)?.[1];
    if (day && day < oldest) await rm(resolve(ROOT, name), { recursive: true, force: true });
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`Backed up ${Object.keys(counts).length} tables (${total} rows) to ${target}`);
}

main().catch((err: Error) => {
  console.error(`Backup failed: ${err.message}`);
  process.exitCode = 1;
});
