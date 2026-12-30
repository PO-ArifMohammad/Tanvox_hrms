/**
 * Loads a backup made by `npm run db:backup` into an empty database that already has the tables.
 *
 *   1. Point DATABASE_URL at the new, empty database
 *   2. npm run db:deploy
 *   3. npm run db:restore -- <backup folder>
 *
 * It refuses a database that already holds records, so it cannot overwrite anything.
 * Copy the backup's `uploads` folder to STORAGE_DIR yourself.
 */
import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Client } from 'pg';
import { connectionOptions } from '../src/shared/database/connection';

async function main() {
  if (!process.argv[2]) throw new Error('Say which backup folder to restore');
  const folder = resolve(process.argv[2]);
  const tables = (await readdir(folder)).filter((f) => f.endsWith('.jsonl.gz')).map((f) => f.replace('.jsonl.gz', ''));
  const manifest = JSON.parse(await readFile(resolve(folder, 'manifest.json'), 'utf8')) as { counts: Record<string, number> };

  const db = new Client(connectionOptions(process.env.DATABASE_URL!));
  await db.connect();
  try {
    await db.query('BEGIN');
    // Rows refer to each other (an employee's manager is an employee), so links are not checked while loading.
    await db.query('SET LOCAL session_replication_role = replica');
    for (const table of tables) {
      const existing = await db.query(`SELECT 1 FROM public."${table}" LIMIT 1`);
      if (existing.rowCount) throw new Error(`"${table}" already has records — restore only into an empty database`);
    }
    for (const table of tables) {
      const lines = gunzipSync(await readFile(resolve(folder, `${table}.jsonl.gz`))).toString().split('\n').filter(Boolean);
      for (const line of lines) await db.query(`INSERT INTO public."${table}" SELECT * FROM json_populate_record(NULL::public."${table}", $1::json)`, [line]);
      if (lines.length !== manifest.counts[table]) throw new Error(`"${table}" is incomplete in this backup`);
    }
    await db.query('COMMIT');
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    await db.end();
  }
  console.log(`Restored ${tables.length} tables from ${folder}`);
}

main().catch((err: Error) => {
  console.error(`Restore failed: ${err.message}`);
  process.exitCode = 1;
});
