import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a dedicated PostgreSQL database ending in _test.',
  );
}

let databaseName;
try {
  databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname)
    .replace(/^\/+/, '')
    .toLowerCase();
} catch {
  throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL.');
}

if (!databaseName.endsWith('_test')) {
  throw new Error(
    'Refusing database integration tests unless the database name ends in _test.',
  );
}

const env = { ...process.env, DATABASE_URL: testDatabaseUrl };
const commands = [
  ['run', 'db:generate', '--workspace', '@barrioball/api'],
  ['run', 'build', '--workspace', '@barrioball/api'],
  ['run', 'db:migrate:deploy', '--workspace', '@barrioball/api'],
];

for (const args of commands) {
  const result = spawnSync('npm', args, {
    cwd: workspaceRoot,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const tests = spawnSync(
  process.execPath,
  [
    '--test',
    resolve(workspaceRoot, 'tests/database.integration.test.mjs'),
    resolve(workspaceRoot, 'tests/identity-database.integration.test.mjs'),
    resolve(
      workspaceRoot,
      'tests/player-profile-database.integration.test.mjs',
    ),
    resolve(
      workspaceRoot,
      'tests/team-management-database.integration.test.mjs',
    ),
    resolve(
      workspaceRoot,
      'tests/field-availability-database.integration.test.mjs',
    ),
    resolve(
      workspaceRoot,
      'tests/booking-engine-database.integration.test.mjs',
    ),
  ],
  {
    cwd: workspaceRoot,
    env,
    stdio: 'inherit',
  },
);

if (tests.error) {
  throw tests.error;
}
process.exit(tests.status ?? 1);
