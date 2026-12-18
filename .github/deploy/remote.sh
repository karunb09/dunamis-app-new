# Runs on the VPS as root. .github/deploy/run.sh sends it over SSH.
set -e

# Load nvm so npm/node are available in non-interactive SSH sessions
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

cd /root/dunamis-app-new

# A retry waits here until the attempt it replaces has stopped. Without a terminal, the server
# keeps running a deploy after the runner gives up on it, so two could otherwise build at once.
exec 9>.git/deploy.lock
flock -w 300 9

# Compare with the last deploy that finished, not with the commit before this pull: a retry
# must still build what a timed-out attempt already pulled.
DEPLOYED_FILE=.git/deployed-head
LAST_DEPLOYED=$(cat "$DEPLOYED_FILE" 2>/dev/null || git rev-parse HEAD)

# npm 11 here drops the "libc" fields npm 10 writes, so each install leaves the lockfiles
# modified and the next pull that changes them aborts. The committed lockfile is the source of truth.
git checkout -- '*/package-lock.json'
git pull origin main

CHANGED=$(git diff "$LAST_DEPLOYED" HEAD --name-only 2>/dev/null) ||
  CHANGED=$(printf '%s/\n' Dunamis_LMS_Dashboard-main Dunamis_LMS_Website-main dunamis-lms-backend-main)

if [ -z "$CHANGED" ]; then
  echo "Already up to date. Nothing to do."
  git rev-parse HEAD > "$DEPLOYED_FILE"
  exit 0
fi

echo "Changed files:"
echo "$CHANGED"
echo "---"

NEEDS_RESTART=0

# Installs exactly what package-lock.json says. Never run npm audit fix here: it
# upgrades prod past the versions the tests ran on. Security bumps go through the lockfile.
# Not npm ci: that deletes node_modules under the running apps.
install_deps() {
  npm install --prefer-offline --no-audit --no-fund
}

# Dashboard (React/Vite — needs build)
if echo "$CHANGED" | grep -q "^Dunamis_LMS_Dashboard-main/"; then
  echo "--- Building dashboard ---"
  cd Dunamis_LMS_Dashboard-main
  install_deps
  npm run build
  cd ..
  NEEDS_RESTART=1
fi

# Website (Next.js — needs build)
if echo "$CHANGED" | grep -q "^Dunamis_LMS_Website-main/"; then
  echo "--- Building website ---"
  cd Dunamis_LMS_Website-main
  install_deps
  npm run build
  cd ..
  NEEDS_RESTART=1
fi

# Backend (Node/Express — no build, just install new packages)
if echo "$CHANGED" | grep -q "^dunamis-lms-backend-main/"; then
  echo "--- Installing backend dependencies ---"
  cd dunamis-lms-backend-main
  install_deps
  cd ..
  NEEDS_RESTART=1
fi

if [ "$NEEDS_RESTART" = "1" ]; then
  echo "--- Restarting PM2 ---"
  # 9>&-: a PM2 daemon started from here would otherwise hold the deploy lock for good.
  pm2 restart all 9>&-
  echo "Deploy complete."
else
  echo "No app changes detected. PM2 not restarted."
fi

git rev-parse HEAD > "$DEPLOYED_FILE"
