// Starts a throwaway API for the regression tests: in-memory MongoDB, the
// demo seed, and dist/main.js on a free port. E-mail and BOG stay off, and
// the process runs outside backend/ so a local .env (real keys) isn't read.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(join(root, 'package.json'));
const { MongoMemoryServer } = require('mongodb-memory-server');

export const ADMIN = { email: 'admin-e2e@example.com', password: 'Admin-e2e-123!' };
export const USER = { email: 'user@example.com', password: 'User1234!' };

const freePort = () => new Promise((resolve) => {
  const srv = createServer();
  srv.listen(0, () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
});

function run(script, env, cwd, { wait } = {}) {
  const child = spawn(process.execPath, [join(root, 'dist', script)], { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  if (!wait) return { child, log: () => log };
  return new Promise((resolve, reject) => {
    child.on('exit', (code) => (code === 0 ? resolve(log) : reject(new Error(`${script} exited ${code}\n${log}`))));
  });
}

export async function startApi() {
  const mongo = await MongoMemoryServer.create();
  const port = await freePort();
  const cwd = mkdtempSync(join(tmpdir(), 'prenta-e2e-'));
  const env = {
    PATH: process.env.PATH,
    SYSTEMROOT: process.env.SYSTEMROOT,
    NODE_ENV: 'test',
    PORT: String(port),
    MONGODB_URI: `${mongo.getUri()}prenta-e2e`,
    JWT_SECRET: 'e2e-secret-that-is-long-enough-1234567890',
    FILES_SECRET: 'e2e-files-secret',
    CORS_ORIGINS: 'http://localhost:5173',
    SEED_ADMIN_EMAIL: ADMIN.email,
    SEED_ADMIN_PASSWORD: ADMIN.password,
    RESEND_API_KEY: '',
    BOG_CLIENT_ID: '',
    BOG_CLIENT_SECRET: '',
    GOOGLE_CLIENT_ID: '',
  };
  await run('database/seed.js', env, cwd, { wait: true });
  const api = run('main.js', env, cwd);
  const base = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) break;
    } catch { /* not up yet */ }
    if (api.child.exitCode !== null) throw new Error(`API exited\n${api.log()}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  return {
    base,
    log: api.log,
    async stop() {
      api.child.kill();
      await mongo.stop();
    },
  };
}

/** fetch + JSON with an optional bearer token. */
export function client(base) {
  return async function call(method, path, { token, body, headers = {} } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, data, headers: res.headers };
  };
}
