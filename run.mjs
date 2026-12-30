/**
 * One-step setup and start for testers, using a database on their own computer.
 *
 *   node run.mjs setup    first time only (needs the internet)
 *   node run.mjs start    every time; Ctrl+C or closing the window stops it
 */
import { execSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const backend = join(root, 'backend');
const frontend = join(root, 'frontend');
const envFile = join(backend, '.env');
const DB_PORT = 54329;

const run = (command, cwd) => execSync(command, { cwd, stdio: 'inherit' });
const launch = (command, cwd) => spawn(command, { cwd, stdio: 'inherit', shell: true });
const listening = (port) => new Promise((done) => {
  const socket = connect(port, 'localhost');
  socket.once('connect', () => { socket.destroy(); done(true); });
  socket.once('error', () => done(false));
});

async function waitFor(what, port) {
  for (let i = 0; i < 120; i++) {
    if (await listening(port)) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${what} did not start. Read the messages above.`);
}

/** Returns true when it started the database, so the caller knows whether to stop it. */
async function startDatabase() {
  if (await listening(DB_PORT)) return false;
  launch('npm run db:local', backend);
  await waitFor('The database', DB_PORT);
  await new Promise((r) => setTimeout(r, 3000));
  return true;
}

function stopDatabase() {
  const builds = join(backend, 'node_modules', '@embedded-postgres');
  const pgCtl = join(builds, readdirSync(builds)[0], 'native', 'bin', process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  run(`"${pgCtl}" stop -D "${join(backend, '.pgdata')}" -m fast`, backend);
}

async function hasAccounts() {
  const { Client } = createRequire(join(backend, 'package.json'))('pg');
  const db = new Client({ connectionString: `postgresql://hrm:hrm@localhost:${DB_PORT}/hrm` });
  await db.connect();
  try {
    const { rows } = await db.query('SELECT count(*)::int AS n FROM public."User"');
    return rows[0].n > 0;
  } finally {
    await db.end();
  }
}

async function setup() {
  if (!existsSync(envFile)) {
    const example = readFileSync(join(backend, '.env.example'), 'utf8');
    writeFileSync(envFile, example.replace(/^JWT_ACCESS_SECRET=.*$/m, `JWT_ACCESS_SECRET=${randomBytes(48).toString('hex')}`));
  }
  // The setup below must only ever run against the database on this computer.
  if (!/^DATABASE_URL=postgresql:\/\/hrm:hrm@localhost:54329\//m.test(readFileSync(envFile, 'utf8'))) {
    throw new Error('backend/.env points at another database. This setup is only for a local test copy.');
  }
  console.log('\nInstalling (a few minutes) ...');
  run('npm ci', backend);
  run('npm ci', frontend);
  run('npm run build', backend);
  const startedHere = await startDatabase();
  run('npm run db:deploy', backend);
  if (await hasAccounts()) console.log('\nAccounts already exist, so your test data was left as it is.');
  else run('npm run db:clean -- --yes', backend);
  if (startedHere) stopDatabase();
  console.log('\nSetup finished. NOTE DOWN the Super Admin e-mail and password shown above,');
  console.log('then close this window and double-click start.cmd.');
  process.exit(0);
}

async function start() {
  if (!existsSync(join(backend, 'dist', 'main.js'))) throw new Error('Run setup.cmd first.');
  if (await listening(4000) || await listening(5173)) throw new Error('Port 4000 or 5173 is in use. Is the portal already running?');
  await startDatabase();
  launch('node dist/main.js', backend);
  await waitFor('The API', 4000);
  launch('npm run dev -- --port 5173 --strictPort', frontend);
  await waitFor('The website', 5173);
  console.log('\n  HRM Portal is running:  http://localhost:5173');
  console.log('  Keep this window open. Close it to stop.\n');
  if (process.platform === 'win32') launch('start "" http://localhost:5173', root);
}

const command = { setup, start }[process.argv[2]];
if (!command) console.log('Use: node run.mjs setup | start');
else command().catch((err) => { console.error(`\n${err.message}`); process.exit(1); });
