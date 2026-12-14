#!/usr/bin/env bash
# Installs the packed node into a throwaway n8n, the way a self-hosted user
# installs a community package, and executes a workflow that calls every
# operation against DeepSearch's free sandbox. Needs network access; no account.
#
#   test/e2e/run-e2e.sh            # uses n8n 2.50.9 in $TMPDIR/n8n-nodes-deepsearch-e2e
#   N8N_VERSION=2.51.0 test/e2e/run-e2e.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
package="$(cd "$here/../.." && pwd)"
work="${E2E_DIR:-${TMPDIR:-/tmp}/n8n-nodes-deepsearch-e2e}"
n8n_version="${N8N_VERSION:-2.50.9}"

export N8N_USER_FOLDER="$work/home"
export N8N_ENCRYPTION_KEY="e2e-local-only-key"
export N8N_DIAGNOSTICS_ENABLED=false
export N8N_VERSION_NOTIFICATIONS_ENABLED=false
export N8N_LOG_LEVEL=warn
# Its own task-broker port, so a running n8n editor does not block the run.
export N8N_RUNNERS_BROKER_PORT="${N8N_RUNNERS_BROKER_PORT:-5779}"

rm -rf "$work/home" "$work/out"
mkdir -p "$work/runtime" "$work/pack" "$work/out" "$N8N_USER_FOLDER/.n8n/nodes"

(cd "$package" && npm run build >/dev/null && npm pack --pack-destination "$work/pack" >/dev/null 2>&1)
tarball="$(ls -t "$work/pack"/*n8n-nodes-deepsearch-*.tgz | head -1)"

cd "$work/runtime"
if [ ! -x node_modules/.bin/n8n ] || [ "$(node_modules/.bin/n8n --version)" != "$n8n_version" ]; then
	[ -f package.json ] || npm init -y >/dev/null
	npm install "n8n@$n8n_version" --no-audit --no-fund >/dev/null
	npm install-scripts approve sqlite3 isolated-vm >/dev/null 2>&1 || true
	npm rebuild sqlite3 isolated-vm >/dev/null
fi

(cd "$N8N_USER_FOLDER/.n8n/nodes" && echo '{"name":"installed-nodes","private":true}' >package.json &&
	npm install "$tarball" --no-audit --no-fund >/dev/null 2>&1)

node "$here/build-workflow.mjs" "$work/out" >/dev/null
node_modules/.bin/n8n import:credentials --input="$work/out/credentials.json" >/dev/null 2>&1
node_modules/.bin/n8n import:workflow --input="$work/out/workflow.json" >/dev/null 2>&1
# n8n prints the execution result only at info level.
N8N_LOG_LEVEL=info node_modules/.bin/n8n execute --id=dsE2eWorkflow0001 >"$work/out/run.txt" 2>&1 || true

node "$here/check-run.mjs" "$work/out/run.txt"
