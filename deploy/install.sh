#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  One-command installer / updater for the website on an Ubuntu VPS
#  (tested for Oracle Cloud Ubuntu 22.04 / 24.04, x86_64 and ARM "Ampere").
#
#    tar xzf sparky3d.tar.gz && sudo bash sparky3d/deploy/install.sh
#
#  First run : installs Node.js 24, PostgreSQL, Caddy (automatic HTTPS),
#              opens the firewall, creates the database, asks for your keys,
#              builds and starts the site, and sets up nightly backups.
#  Re-run    : with a newer package = zero-fuss update (keys + data are kept,
#              the previous version is kept for instant rollback).
#
#  Non-interactive: pass values as environment variables, e.g.
#    sudo DOMAIN=your-domain.example FAL_KEY=... CASHFREE_CLIENT_ID=... \
#         CASHFREE_CLIENT_SECRET=... bash sparky3d/deploy/install.sh
#
#  Settings kept in /etc/sparky3d/app.env and re-applied on every run:
#    SITE_URL                    https://<domain>  (DOMAIN defaults to this)
#    TLS_CERT_FILE, TLS_KEY_FILE certificate for Caddy, e.g. a Cloudflare
#                                Origin Certificate (empty = Let's Encrypt)
#    CLOUDFLARE_PROXY            true = trust Cloudflare's CF-Connecting-IP, so
#                                logs, rate limits and orders see visitor IPs
#    FIREWALL_CLOUDFLARE_ONLY    true = ports 80/443 only accept Cloudflare
#    SITE_THEME                  sparky = Sparky3D Craft Co look (empty = Yours3D)
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail

EMAIL="${LETSENCRYPT_EMAIL:-}"
APP="sparky3d"
APP_USER="sparky3d"
BASE="/opt/${APP}"
RELEASES="${BASE}/releases"
CURRENT="${BASE}/current"
ENV_DIR="/etc/${APP}"
ENV_FILE="${ENV_DIR}/app.env"
BACKUP_DIR="/var/backups/${APP}"
PORT="3000"
DB_NAME="sparky3d"
DB_USER="sparky3d"
KEEP_RELEASES=3
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# The domain: DOMAIN=… if given, else the one this server already serves.
if [[ -z "${DOMAIN:-}" && -f "$ENV_FILE" ]]; then
  DOMAIN="$(grep -E '^SITE_URL=' "$ENV_FILE" | tail -n1 | cut -d= -f2- | sed -E 's#^https?://##; s#[/:].*$##' || true)"
fi
DOMAIN="${DOMAIN:-your-domain.example}"

c_step=$'\033[1;35m'; c_ok=$'\033[1;32m'; c_warn=$'\033[1;33m'; c_err=$'\033[1;31m'; c_off=$'\033[0m'
step() { printf '\n%s==> %s%s\n' "$c_step" "$*" "$c_off"; }
ok()   { printf '%s  ✓ %s%s\n' "$c_ok" "$*" "$c_off"; }
warn() { printf '%s  ! %s%s\n' "$c_warn" "$*" "$c_off"; }
die()  { printf '%s  ✗ %s%s\n' "$c_err" "$*" "$c_off" >&2; exit 1; }
trap 'die "Failed at line $LINENO: $BASH_COMMAND"' ERR

# ── Preflight ────────────────────────────────────────────────────────────────
[[ $EUID -eq 0 ]] || die "Run with sudo:  sudo bash $0"
[[ -f "$SRC/package.json" && -f "$SRC/next.config.ts" ]] || die "Run this from the extracted package (couldn't find the app in $SRC)."
# shellcheck disable=SC1091
. /etc/os-release
[[ "${ID:-}" == "ubuntu" || "${ID:-}" == "debian" || "${ID_LIKE:-}" == *debian* ]] \
  || die "This installer supports Ubuntu/Debian. On Oracle Cloud, create the instance with an Ubuntu image."
command -v systemctl >/dev/null && [[ -d /run/systemd/system ]] || die "systemd is required."
export DEBIAN_FRONTEND=noninteractive
INTERACTIVE=0
if [[ "${NONINTERACTIVE:-0}" != "1" ]] && { [[ -t 0 ]] || (: </dev/tty) 2>/dev/null; }; then INTERACTIVE=1; fi
cd /tmp  # neutral cwd (postgres tools complain about unreadable home dirs)

echo "Installing ${APP} for https://${DOMAIN}"

# ── Swap (Oracle "Always Free" AMD shapes have only 1 GB RAM) ───────────────
step "Memory"
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
swap_mb=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
if (( mem_mb + swap_mb < 3500 )) && [[ ! -f /swapfile ]]; then
  fallocate -l 3G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=3072 status=none
  chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  ok "added 3 GB swap (RAM: ${mem_mb} MB)"
else
  ok "RAM ${mem_mb} MB, swap ${swap_mb} MB"
fi

# ── System packages ──────────────────────────────────────────────────────────
step "System packages"
apt-get update -qq
apt-get install -y -qq curl ca-certificates gnupg rsync openssl dnsutils iptables python3 \
  postgresql postgresql-contrib debian-keyring debian-archive-keyring apt-transport-https >/dev/null
ok "base packages + PostgreSQL"

# Node 24 LTS — the same major version (and npm) the site is developed with.
if ! command -v node >/dev/null || (( $(node -p 'process.versions.node.split(".")[0]') < 24 )); then
  curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
ok "Node.js $(node -v)"

if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi
ok "Caddy $(caddy version | awk '{print $1}')"

# ── Configuration (kept across updates) ──────────────────────────────────────
step "Configuration"
install -d -m 0750 "$ENV_DIR"
touch "$ENV_FILE" && chmod 0600 "$ENV_FILE"
get_env() { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; }
set_env() { # set_env KEY VALUE — replace or append
  local k="$1" v="$2"
  if grep -qE "^${k}=" "$ENV_FILE"; then
    local tmp; tmp="$(mktemp)"; awk -v k="$k" -v v="$v" -F= 'BEGIN{OFS="="} $1==k {print k, v; next} {print}' "$ENV_FILE" > "$tmp"
    cat "$tmp" > "$ENV_FILE" && rm -f "$tmp"
  else
    printf '%s=%s\n' "$k" "$v" >> "$ENV_FILE"
  fi
}
ask() { # ask VAR "Prompt" secret(0/1) — env var > existing value > prompt
  local var="$1" prompt="$2" secret="${3:-0}" current value=""
  current="$(get_env "$var")"
  if [[ -n "${!var:-}" ]]; then set_env "$var" "${!var}"; return; fi
  [[ -n "$current" || $INTERACTIVE -eq 0 ]] && return
  if [[ "$secret" == "1" ]]; then read -r -s -p "  $prompt: " value </dev/tty; echo; else read -r -p "  $prompt: " value </dev/tty; fi
  if [[ -n "$value" ]]; then set_env "$var" "$value"; fi
  return 0
}

FIRST_INSTALL=0
if [[ -z "$(get_env ADMIN_PASSWORD)" ]]; then
  FIRST_INSTALL=1
  ADMIN_PASSWORD_NEW="${ADMIN_PASSWORD:-$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | head -c 20)}"
  set_env ADMIN_PASSWORD "$ADMIN_PASSWORD_NEW"
fi
[[ -n "$(get_env ADMIN_SESSION_SECRET)" ]] || set_env ADMIN_SESSION_SECRET "$(openssl rand -hex 32)"
set_env NODE_ENV production
set_env SITE_URL "https://${DOMAIN}"
[[ -n "$(get_env DEMO_MODE)" ]] || set_env DEMO_MODE false
[[ -n "$(get_env PAYMENT_PROVIDER)" ]] || set_env PAYMENT_PROVIDER cashfree

if [[ $INTERACTIVE -eq 1 ]]; then echo "  (Press Enter to skip anything — you can add it later with: sudo sparky3d config)"; fi
ask FAL_KEY "fal.ai API key (powers the AI studio)" 1
ask CASHFREE_CLIENT_ID "Cashfree App ID (x-client-id)" 0
ask CASHFREE_CLIENT_SECRET "Cashfree Secret Key" 1
if [[ -n "$(get_env CASHFREE_CLIENT_ID)" && -z "$(get_env CASHFREE_ENV)" ]]; then
  CF_ENV_IN="${CASHFREE_ENV:-}"
  if [[ -z "$CF_ENV_IN" && $INTERACTIVE -eq 1 ]]; then
    read -r -p "  Are these Cashfree TEST (sandbox) keys? [y/N]: " yn </dev/tty
    [[ "$yn" =~ ^[Yy] ]] && CF_ENV_IN=sandbox || CF_ENV_IN=production
  fi
  set_env CASHFREE_ENV "${CF_ENV_IN:-production}"
fi
if [[ -n "${CASHFREE_ENV:-}" ]]; then set_env CASHFREE_ENV "$CASHFREE_ENV"; fi
if [[ -n "${LLM_MODEL:-}" ]]; then set_env LLM_MODEL "$LLM_MODEL"; fi
# Key for /api/ad-spend/sync (daily ad spend read in the owner's Chrome).
if [[ -n "${AD_SPEND_SYNC_KEY:-}" ]]; then set_env AD_SPEND_SYNC_KEY "$AD_SPEND_SYNC_KEY"; fi
# Look of the shop: empty = Yours3D, "sparky" = Sparky3D Craft Co (sparky3dcraft.tech).
if [[ -n "${SITE_THEME:-}" ]]; then set_env SITE_THEME "$SITE_THEME"; fi
ok "settings in $ENV_FILE"

# ── Cloudflare + certificate ─────────────────────────────────────────────────
step "Cloudflare & certificate"
# Cloudflare's published ranges (downloaded live; built-in copy as fallback).
CF_V4_FALLBACK="173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22"
CF_V6_FALLBACK="2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32"
cf_fetch() { curl -fsS --max-time 10 "https://www.cloudflare.com/ips-$1" 2>/dev/null | tr -d '\r' | grep -E '^[0-9a-fA-F:.]+/[0-9]{1,3}$' | xargs || true; }
CF_V4="$(cf_fetch v4)"
CF_V6="$(cf_fetch v6)"
if (( $(wc -w <<<"$CF_V4") < 10 || $(wc -w <<<"$CF_V6") < 5 )); then
  CF_V4="$CF_V4_FALLBACK"; CF_V6="$CF_V6_FALLBACK"
  warn "couldn't download Cloudflare's IP list — using the built-in copy"
fi
in_cloudflare() { # in_cloudflare IP → exit 0 if IP is Cloudflare's
  python3 -c 'import ipaddress, sys; ip = ipaddress.ip_address(sys.argv[1]); sys.exit(0 if any(ip in ipaddress.ip_network(n) for n in sys.argv[2:]) else 1)' \
    "$1" $CF_V4 $CF_V6 2>/dev/null
}
PUBLIC_IP="$(curl -4 -s --max-time 5 https://api.ipify.org || true)"
dns_status() { # dns_status HOST → here | cloudflare | elsewhere | none
  local ips ip
  ips="$(dig +short A "$1" @1.1.1.1 2>/dev/null | grep -E '^[0-9.]+$' || true)"
  if [[ -z "$ips" ]]; then echo none; return; fi
  if [[ -n "$PUBLIC_IP" ]] && grep -qx "$PUBLIC_IP" <<<"$ips"; then echo here; return; fi
  for ip in $ips; do in_cloudflare "$ip" || { echo elsewhere; return; }; done
  echo cloudflare
}
if [[ "$DOMAIN" == *localhost* ]]; then DNS_APEX=here; DNS_WWW=none; else
  DNS_APEX="$(dns_status "$DOMAIN")"; DNS_WWW="$(dns_status "www.${DOMAIN}")"
fi

# The app's local port: APP_PORT=… (default 3000) — set another one to run a
# second shop (or next to another app on 3000) on the same server.
if [[ -n "${APP_PORT:-}" ]]; then
  [[ "$APP_PORT" =~ ^[0-9]{2,5}$ ]] || die "APP_PORT must be a port number."
  set_env APP_PORT "$APP_PORT"
fi
PORT="$(get_env APP_PORT)"; PORT="${PORT:-3000}"

for k in TLS_CERT_FILE TLS_KEY_FILE CLOUDFLARE_PROXY FIREWALL_CLOUDFLARE_ONLY; do
  if [[ -n "${!k:-}" ]]; then set_env "$k" "${!k}"; fi
done
# A certificate set up by hand in the current Caddyfile is adopted, not lost.
if [[ -z "$(get_env TLS_CERT_FILE)" && -f /etc/caddy/Caddyfile ]]; then
  tls_line="$(grep -m1 -E '^[[:space:]]*tls[[:space:]]+/[^[:space:]]+[[:space:]]+/[^[:space:]]+[[:space:]]*$' /etc/caddy/Caddyfile || true)"
  if [[ -n "$tls_line" ]]; then
    read -r _ tls_c tls_k <<<"$tls_line"
    if [[ -f "$tls_c" && -f "$tls_k" ]]; then
      set_env TLS_CERT_FILE "$tls_c"; set_env TLS_KEY_FILE "$tls_k"; ok "kept the certificate already in the Caddyfile"
    fi
  fi
fi
if [[ -z "$(get_env CLOUDFLARE_PROXY)" ]]; then
  if [[ "$DNS_APEX" == cloudflare ]]; then set_env CLOUDFLARE_PROXY true; else set_env CLOUDFLARE_PROXY false; fi
fi
if [[ -z "$(get_env FIREWALL_CLOUDFLARE_ONLY)" ]]; then set_env FIREWALL_CLOUDFLARE_ONLY false; fi
CF_PROXY="$(get_env CLOUDFLARE_PROXY)"
CF_ONLY="$(get_env FIREWALL_CLOUDFLARE_ONLY)"
TLS_CERT="$(get_env TLS_CERT_FILE)"
TLS_KEY="$(get_env TLS_KEY_FILE)"
if [[ "$CF_ONLY" == true && "$CF_PROXY" != true ]]; then
  die "FIREWALL_CLOUDFLARE_ONLY=true needs CLOUDFLARE_PROXY=true (visitors must come through Cloudflare)."
fi

if [[ -n "$TLS_CERT$TLS_KEY" ]]; then
  # Checked before Caddy is touched, so a typo can't take the site down.
  [[ -f "$TLS_CERT" && -f "$TLS_KEY" ]] || die "TLS_CERT_FILE and TLS_KEY_FILE in $ENV_FILE must both point to existing files."
  openssl x509 -noout -in "$TLS_CERT" 2>/dev/null || die "$TLS_CERT is not a PEM certificate."
  [[ "$(openssl x509 -noout -pubkey -in "$TLS_CERT" | sha256sum)" == "$(openssl pkey -pubout -in "$TLS_KEY" 2>/dev/null | sha256sum)" ]] \
    || die "$TLS_KEY is not the private key of $TLS_CERT."
  openssl x509 -noout -checkhost "$DOMAIN" -in "$TLS_CERT" | grep -q "does match" || die "$TLS_CERT does not cover $DOMAIN."
  openssl x509 -noout -checkend $((30 * 86400)) -in "$TLS_CERT" >/dev/null || warn "$TLS_CERT expires within 30 days — renew it."
  # Caddy runs as 'caddy': it may read the key, other users may not.
  chown root:caddy "$TLS_KEY" && chmod 0640 "$TLS_KEY" && chmod 0644 "$TLS_CERT"
  ok "certificate $TLS_CERT (valid until $(openssl x509 -noout -enddate -in "$TLS_CERT" | cut -d= -f2))"
else
  ok "certificate: automatic (Let's Encrypt)"
fi
if [[ "$CF_PROXY" == true ]]; then ok "behind Cloudflare: visitor IPs come from CF-Connecting-IP"; fi

# ── Firewall: Oracle Ubuntu images REJECT everything except SSH ─────────────
step "Firewall (ports 80, 443)"
# 80/443 go through our own chain: open to all, or to Cloudflare's ranges
# only. A fresh chain is filled first and then swapped in, so there's no gap.
# Loopback is exempt, so the server can check its own HTTPS (see Caddy below).
fw_web() { # fw_web iptables|ip6tables "CIDRs"
  local T="$1" ranges="$2" new old r p c
  local -a web=(! -i lo -p tcp -m multiport --dports 80,443 -m conntrack --ctstate NEW)
  if $T -C INPUT "${web[@]}" -j SPARKY3D-WEB-A 2>/dev/null; then
    new=SPARKY3D-WEB-B; old=SPARKY3D-WEB-A
  else
    new=SPARKY3D-WEB-A; old=SPARKY3D-WEB-B
  fi
  $T -N "$new" 2>/dev/null || $T -F "$new"
  if [[ "$CF_ONLY" == true ]]; then
    for r in $ranges; do $T -A "$new" -s "$r" -j ACCEPT; done
    $T -A "$new" -j DROP
  else
    $T -A "$new" -j ACCEPT
  fi
  $T -I INPUT "${web[@]}" -j "$new"
  while $T -D INPUT "${web[@]}" -j "$old" 2>/dev/null; do :; done
  # (and the older form of the jump, without the loopback exemption)
  for c in "$old" "$new"; do
    while $T -D INPUT -p tcp -m multiport --dports 80,443 -m conntrack --ctstate NEW -j "$c" 2>/dev/null; do :; done
  done
  if $T -F "$old" 2>/dev/null; then $T -X "$old"; fi
  # Open-to-all rules from older installs (or added by hand) would bypass it.
  for p in 80 443; do
    while $T -D INPUT -p tcp -m state --state NEW --dport "$p" -j ACCEPT 2>/dev/null; do :; done
    while $T -D INPUT -p tcp --dport "$p" -j ACCEPT 2>/dev/null; do :; done
  done
}
fw_web iptables "$CF_V4"
if ip -6 addr show scope global 2>/dev/null | grep -q inet6 && command -v ip6tables >/dev/null; then fw_web ip6tables "$CF_V6"; fi
if command -v netfilter-persistent >/dev/null; then
  netfilter-persistent save >/dev/null 2>&1 && ok "iptables rules saved"
elif [[ -d /etc/iptables ]]; then
  iptables-save > /etc/iptables/rules.v4 && ok "iptables rules saved"
else
  ok "iptables rules applied"
fi
if [[ "$CF_ONLY" == true ]]; then ok "80/443 accept Cloudflare only (SSH unchanged)"; else ok "80/443 open to everyone"; fi
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp >/dev/null && ufw allow 443/tcp >/dev/null && ok "ufw: 80/443 allowed"
fi
warn "Also allow TCP 80 and 443 in Oracle Cloud: VCN → Subnet → Security List → Add Ingress Rules (0.0.0.0/0)."

# ── PostgreSQL ───────────────────────────────────────────────────────────────
step "Database"
systemctl enable --now postgresql >/dev/null 2>&1 || true
DB_PASS="$(get_env DATABASE_URL | sed -nE 's#^postgres://[^:]+:([^@]+)@.*#\1#p')"
[[ -n "$DB_PASS" ]] || DB_PASS="$(openssl rand -hex 24)"
if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
  sudo -u postgres psql -qc "ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}'" >/dev/null
else
  sudo -u postgres psql -qc "CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}'" >/dev/null
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
  # UTF-8 is required (customer messages contain emoji and ₹).
  sudo -u postgres createdb -O "$DB_USER" -E UTF8 -T template0 --locale=C.UTF-8 "$DB_NAME" 2>/dev/null \
    || sudo -u postgres createdb -O "$DB_USER" -E UTF8 -T template0 --locale=C "$DB_NAME"
fi
set_env DATABASE_URL "postgres://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}"
ok "PostgreSQL database '${DB_NAME}' ($(sudo -u postgres psql -tAc "SELECT pg_encoding_to_char(encoding) FROM pg_database WHERE datname='${DB_NAME}'"))"

# ── App user + new release ───────────────────────────────────────────────────
step "Building the website (this takes a few minutes)"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" "$BASE" "$RELEASES"
REL="${RELEASES}/$(date +%Y%m%d-%H%M%S)"
rsync -a --delete \
  --exclude node_modules --exclude .next --exclude .data --exclude '.env*' --exclude .git \
  --exclude test-results --exclude playwright-report --exclude deploy/dist \
  "$SRC/" "$REL/"
# Brand pack: files in /etc/sparky3d/brand/ (e.g. public/brand/mark.svg,
# favicons, site.webmanifest) replace the package's own, so one codebase can
# run several shops with their own logo.
if [[ -d "${ENV_DIR}/brand" ]]; then
  rsync -a "${ENV_DIR}/brand/" "$REL/" && ok "applied the brand pack from ${ENV_DIR}/brand"
fi
# Faster deploys (owner, 18 Dec 2026): reuse the live release's packages when package-lock.json is the same
# (hard links: npm writes new files, never edits these in place), and its build cache, so the server
# skips npm ci and next build only redoes what changed. Set FULL_BUILD=1 for a clean install and build.
LIVE_REL="$(readlink -f "$CURRENT" 2>/dev/null || true)"
REUSED=0
if [[ "${FULL_BUILD:-0}" != "1" && -n "$LIVE_REL" && -d "$LIVE_REL/node_modules" && -f "$LIVE_REL/package-lock.json" ]] \
  && cmp -s "$LIVE_REL/package-lock.json" "$REL/package-lock.json"; then
  cp -al "$LIVE_REL/node_modules" "$REL/node_modules" && REUSED=1 && ok "packages unchanged: reused them from $(basename "$LIVE_REL")"
fi
if [[ "${FULL_BUILD:-0}" != "1" && -n "$LIVE_REL" && -d "$LIVE_REL/.next/cache" ]]; then
  mkdir -p "$REL/.next" && cp -a "$LIVE_REL/.next/cache" "$REL/.next/cache" && ok "reused the build cache"
fi
chown -R "$APP_USER:$APP_USER" "$REL"
BUILD_T0=$SECONDS
BUILD_MEM=$(( mem_mb < 2500 ? 1536 : (mem_mb < 8000 ? 3072 : 4096) ))
sudo -u "$APP_USER" -H env HOME="$BASE" NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--max-old-space-size=${BUILD_MEM}" \
  bash -c "cd '$REL' && { [ $REUSED = 1 ] || npm ci --no-audit --no-fund --loglevel=error || npm install --no-audit --no-fund --loglevel=error; } \
    && echo \"packages ready after \$SECONDS s\" && { npm run build || { echo '--- Turbopack build failed; retrying with the webpack builder ---'; rm -rf .next && npx next build --webpack; }; }" \
  > "$REL/build.log" 2>&1 || { tail -n 40 "$REL/build.log"; die "Build failed (full log: $REL/build.log)"; }
ok "built $(basename "$REL") ($(grep -h "packages ready after" "$REL/build.log" | tail -1); build done after $(( SECONDS - BUILD_T0 )) s)"

# ── systemd service ──────────────────────────────────────────────────────────
NODE_BIN="$(command -v node)"
cat > "/etc/systemd/system/${APP}.service" <<UNIT
[Unit]
Description=${APP} website (Next.js)
# Only needs local PostgreSQL to start; outside APIs are called per request.
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=${APP_USER}
Group=${APP_USER}
WorkingDirectory=${CURRENT}
EnvironmentFile=${ENV_FILE}
Environment=NEXT_TELEMETRY_DISABLED=1
ExecStart=${NODE_BIN} ${CURRENT}/node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${PORT}
Restart=always
RestartSec=3
# Node exits with 143 on SIGTERM — a normal stop, not a failure.
SuccessExitStatus=143
TimeoutStopSec=20
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
UNIT

PREVIOUS="$(readlink -f "$CURRENT" 2>/dev/null || true)"
ln -sfn "$REL" "${CURRENT}.new" && mv -Tf "${CURRENT}.new" "$CURRENT"
systemctl daemon-reload
systemctl enable "$APP" >/dev/null 2>&1
systemctl restart "$APP"

step "Starting"
up=0
for _ in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/api/health" || true)"
  if [[ "$code" == "200" || "$code" == "503" ]]; then up=1; break; fi
  sleep 2
done
if [[ $up -ne 1 ]]; then
  journalctl -u "$APP" -n 40 --no-pager || true
  if [[ -n "$PREVIOUS" && -d "$PREVIOUS" && "$PREVIOUS" != "$REL" ]]; then
    ln -sfn "$PREVIOUS" "$CURRENT" && systemctl restart "$APP"
    die "New version didn't start — rolled back to $(basename "$PREVIOUS")."
  fi
  die "The site didn't start. Logs: journalctl -u ${APP} -f"
fi
HEALTH="$(curl -s "http://127.0.0.1:${PORT}/api/health")"
ok "running: $HEALTH"

# ── Caddy (HTTPS) ────────────────────────────────────────────────────────────
step "HTTPS (Caddy)"
WWW_BLOCK=0
if [[ "$DNS_WWW" == here || "$DNS_WWW" == cloudflare ]] || grep -qxF "www.${DOMAIN} {" /etc/caddy/Caddyfile 2>/dev/null; then
  WWW_BLOCK=1
  if [[ -n "$TLS_CERT" ]] && ! openssl x509 -noout -checkhost "www.${DOMAIN}" -in "$TLS_CERT" | grep -q "does match"; then
    warn "$TLS_CERT does not cover www.${DOMAIN} — HTTPS on www will fail until it does."
  fi
fi
site_tls() { if [[ -n "$TLS_CERT" ]]; then printf '\ttls %s %s\n' "$TLS_CERT" "$TLS_KEY"; fi; }
install -d -o caddy -g caddy -m 0755 /var/log/caddy
NEW_CADDYFILE="$(mktemp /etc/caddy/Caddyfile.new.XXXXXX)"
{
  if [[ -n "$EMAIL" || "$CF_PROXY" == true ]]; then
    echo "{"
    if [[ -n "$EMAIL" ]]; then printf '\temail %s\n' "$EMAIL"; fi
    if [[ "$CF_PROXY" == true ]]; then
      cat <<CADDY
	servers {
		# Behind Cloudflare: the visitor's IP is in CF-Connecting-IP, trusted
		# only when the connection really comes from Cloudflare's ranges or the
		# Cloudflare Tunnel on this server (127.0.0.1; your-domain.example since 11 Dec 2026).
		trusted_proxies static 127.0.0.1/32 ::1/128 ${CF_V4} ${CF_V6}
		client_ip_headers CF-Connecting-IP
	}
CADDY
    fi
    printf '}\n\n'
  fi
  printf '%s {\n' "$DOMAIN"
  site_tls
  cat <<CADDY
	encode zstd gzip
	log {
		output file /var/log/caddy/${DOMAIN}.log {
			roll_size 20MiB
			roll_keep 10
		}
	}
	reverse_proxy 127.0.0.1:${PORT} {
		# The visitor's real IP for the app (rate limits, order records);
		# replaces anything the browser sent.
		header_up X-Real-IP {client_ip}
		# Stream AI replies immediately (image generation can take 1–2 minutes).
		flush_interval -1
	}
}
CADDY
  if [[ $WWW_BLOCK -eq 1 ]]; then
    printf '\nwww.%s {\n' "$DOMAIN"
    site_tls
    printf '\tredir https://%s{uri} permanent\n}\n' "$DOMAIN"
  fi
  # Other sites on this server (e.g. a helpdesk) keep their own files here.
  if compgen -G "/etc/caddy/sites/*.caddy" >/dev/null; then
    printf '\nimport /etc/caddy/sites/*.caddy\n'
  fi
} > "$NEW_CADDYFILE"
chmod 0644 "$NEW_CADDYFILE"
# Log files must belong to 'caddy' (a root-owned one stops Caddy from loading).
find /var/log/caddy -maxdepth 1 -type f -name '*.log*' -exec chown caddy:caddy {} + 2>/dev/null || true
# Validate as the 'caddy' user, exactly as the service will load it — this
# also catches certificate or log files that Caddy can't read or write.
if ! caddy_out="$(runuser -u caddy -- env HOME=/var/lib/caddy caddy validate --config "$NEW_CADDYFILE" --adapter caddyfile 2>&1)"; then
  echo "$caddy_out" | tail -n 15
  mv -f "$NEW_CADDYFILE" /etc/caddy/Caddyfile.rejected
  die "The new Caddyfile didn't validate — the running one is untouched (new one saved as /etc/caddy/Caddyfile.rejected)."
fi
# reload is graceful (open connections finish). If it fails, Caddy keeps
# running the old config — never fall back to a restart here.
caddy_apply() { if systemctl is-active --quiet caddy; then systemctl reload caddy; else systemctl start caddy; fi; }
caddy_serving() { # HTTPS through Caddy on this machine reaches the app
  local code
  for _ in 1 2 3 4 5 6; do
    code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 5 --resolve "${DOMAIN}:443:127.0.0.1" "https://${DOMAIN}/api/health" || true)"
    if [[ "$code" == 200 || "$code" == 503 ]]; then return 0; fi
    sleep 2
  done
  return 1
}
systemctl enable caddy >/dev/null 2>&1
if [[ -f /etc/caddy/Caddyfile ]] && cmp -s "$NEW_CADDYFILE" /etc/caddy/Caddyfile; then
  rm -f "$NEW_CADDYFILE"
  systemctl is-active --quiet caddy || systemctl start caddy
  ok "Caddyfile unchanged"
else
  CADDY_BACKUP=""
  if [[ -f /etc/caddy/Caddyfile ]]; then
    CADDY_BACKUP="/etc/caddy/Caddyfile.bak-$(date +%Y%m%d-%H%M%S)"
    cp -p /etc/caddy/Caddyfile "$CADDY_BACKUP"
    ls -1t /etc/caddy/Caddyfile.bak-* 2>/dev/null | tail -n +6 | xargs -r rm -f
  fi
  mv -f "$NEW_CADDYFILE" /etc/caddy/Caddyfile
  # With our own certificate, HTTPS must work right away; otherwise (Let's
  # Encrypt) the certificate may still be on its way, so only reload.
  if ! caddy_apply || { [[ -n "$TLS_CERT" ]] && ! caddy_serving; }; then
    journalctl -u caddy -n 12 --no-pager | tail -n 12 || true
    if [[ -n "$CADDY_BACKUP" ]]; then
      cp -p "$CADDY_BACKUP" /etc/caddy/Caddyfile
      caddy_apply || true
      die "Caddy didn't work with the new Caddyfile — the previous one is back in place (caddy: $(systemctl is-active caddy))."
    fi
    die "Caddy didn't start with the new Caddyfile."
  fi
  ok "Caddyfile updated (previous one saved as ${CADDY_BACKUP:-—})"
fi
if [[ -n "$TLS_CERT" ]]; then ok "HTTPS check through Caddy: $DOMAIN/api/health answers"; fi
ok "Caddy serving https://${DOMAIN}$([[ $WWW_BLOCK -eq 1 ]] && echo " (and www → redirect)" || true)"

# ── Nightly database backups ─────────────────────────────────────────────────
step "Backups"
install -d -m 0750 "$BACKUP_DIR"
# How many days of backups to keep: BACKUP_KEEP_DAYS=… (default 15), remembered in the env file.
# Yours3D (owner, 7 Dec 2026): 2 days, because each backup is ~0.8 GB and the disk filled up.
if [[ -n "${BACKUP_KEEP_DAYS:-}" ]]; then set_env BACKUP_KEEP_DAYS "$BACKUP_KEEP_DAYS"; fi
KEEP_DAYS="$(grep -E '^BACKUP_KEEP_DAYS=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
[[ "$KEEP_DAYS" =~ ^[0-9]+$ && "$KEEP_DAYS" -ge 1 ]] || KEEP_DAYS=15  # 15 = the old "-mtime +14" (Sparky3D unchanged)
cat > /usr/local/bin/${APP}-backup <<BACKUP
#!/usr/bin/env bash
set -euo pipefail
umask 077  # backups contain customer contact details
f="${BACKUP_DIR}/${DB_NAME}-\$(date +%F-%H%M%S)-\$\$.sql.gz"
sudo -u postgres pg_dump --no-owner "${DB_NAME}" | gzip > "\$f"
find "${BACKUP_DIR}" -name '*.sql.gz' -mtime +$((KEEP_DAYS - 1)) -delete
echo "Backup written: \$f"
BACKUP
chmod 0750 /usr/local/bin/${APP}-backup
cat > /etc/systemd/system/${APP}-backup.service <<UNIT
[Unit]
Description=${APP} database backup
[Service]
Type=oneshot
ExecStart=/usr/local/bin/${APP}-backup
UNIT
cat > /etc/systemd/system/${APP}-backup.timer <<UNIT
[Unit]
Description=Nightly ${APP} database backup
[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload && systemctl enable --now ${APP}-backup.timer >/dev/null 2>&1
ok "daily at 03:30 → ${BACKUP_DIR} (kept ${KEEP_DAYS} days)"

# ── Helper command ───────────────────────────────────────────────────────────
cat > /usr/local/bin/${APP} <<'HELPER'
#!/usr/bin/env bash
# Everyday commands for the website.
set -euo pipefail
APP=sparky3d; ENV_FILE=/etc/sparky3d/app.env; CURRENT=/opt/sparky3d/current; RELEASES=/opt/sparky3d/releases
case "${1:-help}" in
  status)   systemctl status "$APP" --no-pager; P="$(grep -E '^APP_PORT=' "$ENV_FILE" | cut -d= -f2-)"; curl -s "http://127.0.0.1:${P:-3000}/api/health"; echo ;;
  logs)     journalctl -u "$APP" -f ;;
  access)   sudo tail -f /var/log/caddy/*.log ;;
  restart)  sudo systemctl restart "$APP" && echo "restarted" ;;
  config)   sudo "${EDITOR:-nano}" "$ENV_FILE" && sudo systemctl restart "$APP" && echo "saved & restarted" ;;
  backup)   sudo /usr/local/bin/sparky3d-backup ;;
  password) sudo grep '^ADMIN_PASSWORD=' "$ENV_FILE" | cut -d= -f2- ;;
  check-ai)
    # Live test of the configured AI keys (chat model, tool calls, vision; --images = one real edit).
    shift
    sudo bash -c "set -a; . '$ENV_FILE'; set +a; cd '$CURRENT' && exec sudo -E -u sparky3d HOME=/opt/sparky3d npx tsx scripts/check-ai.ts $*" ;;
  restore)
    f="${2:-}"
    [[ -f "$f" ]] || { echo "Usage: sudo sparky3d restore /var/backups/sparky3d/<file>.sql.gz"; ls -1t /var/backups/sparky3d/*.sql.gz 2>/dev/null | head -5; exit 1; }
    # Work from a private copy, so nothing (e.g. the safety backup) can touch it.
    src="$(mktemp /tmp/sparky3d-restore.XXXXXX.sql.gz)"; sudo cp "$f" "$src"; sudo chmod 644 "$src"
    echo "Taking a safety backup of the current data first…"; sudo /usr/local/bin/sparky3d-backup
    sudo systemctl stop "$APP"
    cd /tmp
    sudo -u postgres dropdb --force sparky3d
    sudo -u postgres createdb -O sparky3d -E UTF8 -T template0 --locale=C.UTF-8 sparky3d 2>/dev/null \
      || sudo -u postgres createdb -O sparky3d -E UTF8 -T template0 --locale=C sparky3d
    # Restore as the app's own database user so it owns every table.
    { echo "SET ROLE sparky3d;"; zcat "$src"; } | sudo -u postgres psql -q -v ON_ERROR_STOP=1 sparky3d >/dev/null
    sudo rm -f "$src"
    sudo systemctl start "$APP" && echo "Restored $f" ;;
  rollback)
    cur="$(readlink -f "$CURRENT")"
    prev="$(ls -1d "$RELEASES"/*/ | sed 's#/$##' | grep -vx "$cur" | sort | tail -n1)"
    [[ -n "$prev" ]] || { echo "No previous version to roll back to."; exit 1; }
    sudo ln -sfn "$prev" "$CURRENT" && sudo systemctl restart "$APP" && echo "Rolled back to $(basename "$prev")" ;;
  *) echo "Usage: sparky3d {status|logs|access|restart|config|check-ai [--images]|backup|restore <file>|password|rollback}" ;;
esac
HELPER
chmod 0755 /usr/local/bin/${APP}

# ── Clean up old releases ────────────────────────────────────────────────────
while read -r old; do
  if [[ -n "$old" && "$(readlink -f "$CURRENT")" != "$(readlink -f "$old")" ]]; then rm -rf "$old"; fi
done < <(ls -1dt "$RELEASES"/*/ 2>/dev/null | tail -n +$((KEEP_RELEASES + 1)) || true)

# ── Summary ──────────────────────────────────────────────────────────────────
step "Done"
case "$DNS_APEX" in
  here) ok "DNS: ${DOMAIN} → ${PUBLIC_IP:-this server}" ;;
  cloudflare)
    ok "DNS: ${DOMAIN} → Cloudflare proxy (this server's IP stays hidden)"
    if [[ -z "$TLS_CERT" ]]; then warn "Tip: for Cloudflare SSL 'Full (strict)' use an Origin Certificate — set TLS_CERT_FILE and TLS_KEY_FILE in $ENV_FILE and re-run."; fi
    if [[ "$CF_PROXY" != true ]]; then warn "CLOUDFLARE_PROXY=false: logs and rate limits see Cloudflare's IPs. Set it to true in $ENV_FILE and re-run."; fi ;;
  *)
    warn "DNS: ${DOMAIN} does not point to this server (${PUBLIC_IP:-unknown IP}) or to Cloudflare yet."
    warn "Add an A record  @ → ${PUBLIC_IP:-<server IP>}  (and  www → same IP) at your DNS provider."
    if [[ -z "$TLS_CERT" ]]; then warn "HTTPS certificates are issued automatically as soon as DNS points here."; fi ;;
esac
echo
echo "  Website     https://${DOMAIN}"
echo "  Admin       https://${DOMAIN}/admin"
if [[ $FIRST_INSTALL -eq 1 ]]; then
  echo "  Admin pass  ${ADMIN_PASSWORD_NEW}   (save it! also: sudo sparky3d password)"
fi
if [[ -z "$(get_env FAL_KEY)" ]]; then warn "No FAL_KEY yet — the AI studio stays off until you add it: sudo sparky3d config"; fi
if [[ -z "$(get_env CASHFREE_CLIENT_ID)" ]]; then warn "No Cashfree keys — orders are confirmed on WhatsApp until you add them: sudo sparky3d config"; fi
echo
echo "  Manage:  sparky3d status | logs | access | restart | config | check-ai | backup | restore | password | rollback"
echo "  Update:  upload a new package and run this installer again."
echo
