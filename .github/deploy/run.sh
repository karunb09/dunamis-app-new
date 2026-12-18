# Runs remote.sh on the VPS. A timeout or a lost SSH connection is retried once, 2 minutes
# later. A failure inside remote.sh is not: running it again would fail the same way.
set -u

key=$(mktemp)
trap 'rm -f "$key"' EXIT
printf '%s\n' "$VPC_SSH_KEY" > "$key"

for attempt in 1 2; do
  # The host key is not pinned, as with the ssh-action this replaces.
  timeout 10m ssh -i "$key" -o BatchMode=yes -o ConnectTimeout=30 \
    -o ServerAliveInterval=15 -o ServerAliveCountMax=4 \
    -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR \
    "root@$VPC_HOST" 'f=$(mktemp) && cat > "$f" && bash "$f" < /dev/null; rc=$?; rm -f "$f"; exit $rc' \
    < "$(dirname "$0")/remote.sh"
  rc=$?
  case $rc in
    0) exit 0 ;;
    124) reason="took longer than 10 minutes" ;;
    255) reason="could not keep an SSH connection to the server" ;;
    *) exit "$rc" ;;
  esac
  if [ "$attempt" = 2 ]; then
    echo "::error::Deploy $reason, twice."
    exit "$rc"
  fi
  echo "::warning::Deploy $reason. Trying again in 2 minutes."
  sleep 120
done
