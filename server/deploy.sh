#!/usr/bin/env bash
# Ships the website forms service (this folder) to bigdb and restarts it. NOT run automatically.
# The site itself goes live through its own pipeline; run this only after changing something in server/.
# Deploys what is committed and pushed, from a clean checkout, so the server always matches a commit on GitHub.
# Prerequisite (once, see README.md): the compose service blocks, the database + roles, the .env on the server.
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
rsync -az --delete --exclude node_modules --exclude .env --exclude '.build' --exclude test server/ "$HOST:$DEST/"
# Any failing step stops the deploy (ssh returns the remote exit code; nothing is swallowed).
# 1) build the new image, 2) apply migrations as a one-shot job with the owner credentials, 3) start the service.
ssh "$HOST" "set -e; cd /root/vasdream-infra && echo $sha > $DEST/.build && docker compose build -q vasdream-site-api && docker compose run --rm --no-deps vasdream-site-migrate && docker compose up -d --no-deps vasdream-site-api"
# Healthy means: the database answers AND this very commit is the one answering (the health reply carries the .build sha).
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 3
  out=$(ssh "$HOST" 'docker exec vasdream-site-api wget -qO- http://127.0.0.1:3980/api/health' 2>/dev/null || true)
  case "$out" in *'"db":true'*"\"build\":\"$sha\""*) echo "healthy: $out"; lab-fact vasdream-site --deploy HEAD || echo "warning: lab-fact failed (deploy itself succeeded)"; exit 0;; esac
done
echo "service did not become healthy on $sha; last reply: ${out:-none}; check: ssh $HOST docker logs --tail 50 vasdream-site-api"
exit 1
