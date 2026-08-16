import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  assertDeferredMigrationsAreNonExecutable,
  compareMigrationVersions,
  deferredMigrationVersions,
  remoteMigrationVersions,
} from './check-migration-parity.mjs';

test('matching migration histories pass', () => {
  assert.deepEqual(compareMigrationVersions(['20260810000000', '20260811000000'], ['20260810000000', '20260811000000']), {
    localOnly: [],
    remoteOnly: [],
  });
});

test('a local migration missing remotely blocks deployment', () => {
  assert.deepEqual(compareMigrationVersions(['20260810000000', '20260811000000'], ['20260810000000']), {
    localOnly: ['20260811000000'],
    remoteOnly: [],
  });
});

test('a remote migration missing locally blocks deployment', () => {
  assert.deepEqual(compareMigrationVersions(['20260810000000'], ['20260810000000', '20260811000000']), {
    localOnly: [],
    remoteOnly: ['20260811000000'],
  });
});

test('an executable migration cannot be hidden by the deferred registry', () => {
  assert.throws(
    () => assertDeferredMigrationsAreNonExecutable(
      ['20260810000000', '20260811000000'],
      ['20260811000000'],
    ),
    /must remain outside supabase\/migrations: 20260811000000/,
  );
  assert.deepEqual(compareMigrationVersions(['20260810000000', '20260811000000'], ['20260810000000']), {
    localOnly: ['20260811000000'],
    remoteOnly: [],
  });
});

test('the deferred migration registry names the separate customer-intake work', async () => {
  assert.deepEqual(await deferredMigrationVersions(), ['20260812205501']);
  const placeholder = await readFile(
    'supabase/deferred_migrations/20260812205501_customer_intake_consent_checkin.sql',
    'utf8',
  );
  assert.match(placeholder, /Intentionally deferred/);
});

test('linked JSON extracts only applied remote versions', () => {
  assert.deepEqual(remoteMigrationVersions(JSON.stringify({ migrations: [
    { local: '20260810000000', remote: '20260810000000' },
    { local: '20260811000000', remote: '' },
  ] })), ['20260810000000']);
});

test('malformed CLI output fails closed', () => {
  assert.throws(() => remoteMigrationVersions('not-json'), /not valid JSON/);
  assert.throws(() => remoteMigrationVersions('{}'), /migrations array/);
});

test('workflow deploys only from main after the hard parity gate and never applies migrations', async () => {
  const workflow = await readFile('.github/workflows/deploy-supabase.yml', 'utf8');
  assert.match(workflow, /push:\n\s+branches: \[main\]/);
  assert.match(workflow, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  const parityCheck = workflow.indexOf('node scripts/check-migration-parity.mjs');
  const firstDeploy = workflow.indexOf('supabase functions deploy');
  assert.ok(parityCheck >= 0 && firstDeploy > parityCheck, 'parity check must run before function deployment');
  assert.doesNotMatch(workflow, /supabase\s+(db\s+push|migration\s+(up|repair))/);
});

test('workflow inspects migrations through the Supavisor session-pooler secret', async () => {
  const workflow = await readFile('.github/workflows/deploy-supabase.yml', 'utf8');
  assert.match(workflow, /SUPABASE_DB_URL:\s*\$\{\{ secrets\.SUPABASE_DB_URL \}\}/);
  assert.match(workflow, /supabase migration list \\\n\s+--db-url "\$SUPABASE_DB_URL" \\\n\s+--output-format json/);
  assert.doesNotMatch(workflow, /supabase migration list[^\n]*--linked/);
  assert.match(workflow, /session pooler URL on port 5432/);
});
