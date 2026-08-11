#!/usr/bin/env bash
set -u

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

export SUPABASE_TELEMETRY_DISABLED=true

cleanup() {
  supabase test db --linked --agent no supabase/tests/race_cleanup.sql >/dev/null 2>&1 || true
}
trap cleanup EXIT

supabase test db --linked --agent no supabase/tests/race_setup.sql

set +e
supabase test db --linked --agent no supabase/tests/race_client_a.sql > /tmp/nail-source-race-a.log 2>&1 &
pid_a=$!
supabase test db --linked --agent no supabase/tests/race_client_b.sql > /tmp/nail-source-race-b.log 2>&1 &
pid_b=$!
wait "$pid_a"
status_a=$?
wait "$pid_b"
status_b=$?
set -e

if { [[ $status_a -eq 0 ]] && [[ $status_b -ne 0 ]]; } ||
   { [[ $status_b -eq 0 ]] && [[ $status_a -ne 0 ]]; }; then
  echo "PASS: exactly one concurrent client acquired the overlapping range"
  exit 0
fi

echo "FAIL: expected one race winner and one exclusion-constraint loser" >&2
echo "client A status: $status_a" >&2
echo "client B status: $status_b" >&2
exit 1
