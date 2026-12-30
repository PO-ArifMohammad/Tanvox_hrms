/**
 * Starts a portable PostgreSQL server for local development — no Docker or system install
 * needed. Data lives in backend/.pgdata and survives restarts. Stop with Ctrl+C.
 *
 *   npm run db:local
 *
 * Matches the default DATABASE_URL in .env.example (postgresql://hrm:hrm@localhost:54329/hrm).
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = Number(process.env.LOCAL_DB_PORT ?? 54329);
const DATA_DIR = resolve(__dirname, '..', '.pgdata');

async function main() {
  const pg = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: 'hrm', password: 'hrm', port: PORT, persistent: true, onLog: () => {},
    // Windows would pick its own code page, which cannot store ₹.
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });
  const fresh = !existsSync(resolve(DATA_DIR, 'PG_VERSION'));
  if (fresh) {
    console.log(`Initialising a new PostgreSQL cluster in ${DATA_DIR} …`);
    await pg.initialise();
  }
  await pg.start();
  if (fresh) await pg.createDatabase('hrm');
  console.log(`PostgreSQL is running on localhost:${PORT} (database "hrm", user "hrm"). Press Ctrl+C to stop.`);

  const stop = async () => {
    console.log('\nStopping PostgreSQL …');
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
