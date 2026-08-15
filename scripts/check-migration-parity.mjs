import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const MIGRATION_FILE = /^(\d{14})_.+\.sql$/;

export async function localMigrationVersions(directory = 'supabase/migrations') {
  const entries = await readdir(directory, { withFileTypes: true });
  const versions = entries
    .filter(entry => entry.isFile())
    .map(entry => entry.name.match(MIGRATION_FILE)?.[1])
    .filter(Boolean);
  if (versions.length === 0) throw new Error(`No migration files found in ${directory}`);
  if (new Set(versions).size !== versions.length) throw new Error('Duplicate local migration versions detected');
  return versions.sort();
}

export function remoteMigrationVersions(rawOutput) {
  let parsed;
  try {
    parsed = JSON.parse(rawOutput);
  } catch {
    throw new Error('Supabase migration output was not valid JSON');
  }
  if (!parsed || !Array.isArray(parsed.migrations)) {
    throw new Error('Supabase migration JSON did not contain a migrations array');
  }
  const versions = parsed.migrations
    .map(migration => String(migration?.remote ?? '').trim())
    .filter(Boolean);
  if (new Set(versions).size !== versions.length) throw new Error('Duplicate remote migration versions detected');
  if (versions.some(version => !/^\d{14}$/.test(version))) throw new Error('Remote migration history contained an invalid version');
  return versions.sort();
}

export function compareMigrationVersions(local, remote) {
  const localSet = new Set(local);
  const remoteSet = new Set(remote);
  return {
    localOnly: local.filter(version => !remoteSet.has(version)),
    remoteOnly: remote.filter(version => !localSet.has(version)),
  };
}

export function assertDeferredMigrationsAreNonExecutable(local, deferred) {
  const executableDeferred = deferred.filter(version => local.includes(version));
  if (executableDeferred.length) {
    throw new Error(
      `Deferred migrations must remain outside supabase/migrations: ${executableDeferred.join(', ')}`,
    );
  }
}

export async function deferredMigrationVersions(path = 'supabase/deferred-migrations.json') {
  const parsed = JSON.parse(await readFile(path, 'utf8'));
  const versions = Object.keys(parsed);
  if (versions.some(version => !/^\d{14}$/.test(version))) {
    throw new Error('Deferred migration configuration contained an invalid version');
  }
  return versions.sort();
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  const reportPath = process.argv[2];
  if (!reportPath) throw new Error('Usage: node scripts/check-migration-parity.mjs <migration-list.json|->');
  const [local, remote, deferred] = await Promise.all([
    localMigrationVersions(),
    (reportPath === '-' ? readStdin() : readFile(reportPath, 'utf8')).then(remoteMigrationVersions),
    deferredMigrationVersions(),
  ]);
  assertDeferredMigrationsAreNonExecutable(local, deferred);
  const { localOnly, remoteOnly } = compareMigrationVersions(local, remote);
  if (deferred.length) {
    console.warn(`Registered non-executable deferred migrations: ${deferred.join(', ')}`);
  }
  if (localOnly.length || remoteOnly.length) {
    console.error('Supabase migration parity check failed. Function deployment is blocked.');
    if (localOnly.length) console.error(`Local migrations missing remotely: ${localOnly.join(', ')}`);
    if (remoteOnly.length) console.error(`Remote migrations missing locally: ${remoteOnly.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Supabase migration parity verified (${local.length} versions).`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`Supabase migration parity check failed: ${error.message}`);
    process.exitCode = 1;
  });
}
