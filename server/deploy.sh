#!/usr/bin/env bash
# Ships the website forms service (this folder) to bigdb and restarts it. NOT run automatically.
# The site itself goes live through its own pipeline; run this only after changing something in server/.
# Deploys what is committed and pushed, from a clean checkout, so the server always matches a commit on GitHub.
# Prerequisite (once, see README.md): the compose service block, the database + roles, the .env on the server.
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=vasgroup-bigdb
DEST=/root/vasdream-infra/vasdream-site-api
[ -z "$(git status --porcelain -- server)" ] || { echo "server/ has uncommitted changes; commit first"; exit 2; }
git fetch -q origin
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$branch" 2>/dev/null)" ] || { echo "HEAD is not pushed to origin/$branch; push first"; exit 2; }
sha=$(git rev-parse --short HEAD)
( cd server && nice -n 15 npm test >/dev/null ) || { echo "tests fail; not deploying"; exit 2; }
rsync -az --delete --exclude node_modules --exclude .env --exclude test server/ "$HOST:$DEST/"
ssh "$HOST" "cd /root/vasdream-infra && echo $sha > $DEST/.build && docker compose build -q vasdream-site-api && docker compose up -d --no-deps vasdream-site-api" 2>&1 | grep -v 'variable is not set' || true
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 3
  out=$(ssh "$HOST" 'docker exec vasdream-site-api wget -qO- http://127.0.0.1:3980/api/health' 2>/dev/null || true)
  case "$out" in *'"ok":true'*) echo "healthy: $out ($sha)"; exit 0;; esac
done
echo "service did not become healthy; check: ssh $HOST docker logs --tail 50 vasdream-site-api"; exit 1
