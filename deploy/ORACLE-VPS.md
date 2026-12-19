# Deploy to a VPS (Oracle Cloud or any Ubuntu server)

Works on an Oracle Cloud **Ubuntu 22.04 / 24.04** instance (your Ampere A1:
2 OCPU, 12 GB RAM is more than enough). The installer sets up everything:
Node.js 24, PostgreSQL, Caddy (automatic HTTPS), firewall, a systemd
service, nightly backups and a `sparky3d` helper command.

---

## 1. One-time Oracle Cloud setup (in the browser)

1. **Instance image must be Ubuntu.** (Compute → Instances → your instance →
   "Image". If it's Oracle Linux, create a new instance with Ubuntu 24.04.)
2. **Open ports 80 and 443** — Networking → Virtual Cloud Networks → your VCN
   → Subnet → Security List → **Add Ingress Rules**, twice:
   - Source CIDR `0.0.0.0/0`, IP Protocol TCP, Destination Port `80`
   - Source CIDR `0.0.0.0/0`, IP Protocol TCP, Destination Port `443`
   (The installer opens the ports inside Ubuntu too — Oracle needs both.)
3. Note the instance's **Public IP address**.

## 2. Point your domain at the server

`your-domain.example` runs through **Cloudflare** (orange-cloud proxy on,
SSL/TLS mode **Full (strict)**). In Cloudflare → DNS:

| Type | Name | Value | Proxy |
| --- | --- | --- | --- |
| A | `@` | your server's public IP | Proxied |
| A | `www` | your server's public IP | Proxied |

HTTPS between Cloudflare and the server uses a **Cloudflare Origin
Certificate** (SSL/TLS → Origin Server → Create certificate, for
`your-domain.example` and `*.your-domain.example`). Save it on the server as
`/etc/caddy/certs/yours3d.pem` and the key as `/etc/caddy/certs/yours3d.key`,
and set in `/etc/sparky3d/app.env`:

```ini
TLS_CERT_FILE=/etc/caddy/certs/yours3d.pem
TLS_KEY_FILE=/etc/caddy/certs/yours3d.key
CLOUDFLARE_PROXY=true
# optional: ports 80/443 only accept Cloudflare (hides the server from scans)
FIREWALL_CLOUDFLARE_ONLY=true
```

The installer checks the certificate matches its key and the domain before
it touches Caddy, locks the key down to `root:caddy 640`, trusts Cloudflare's
`CF-Connecting-IP` header only from Cloudflare's own IP ranges (so logs,
rate limits and orders show each visitor's real IP), and keeps these
settings on every update. Without `TLS_CERT_FILE`, Caddy gets a free
Let's Encrypt certificate automatically instead (DNS-only / grey cloud).

## 3. Upload and install (two commands)

On your Windows PC, in the project folder (`C:\Users\tejas\website\yourideas3d`):

```powershell
npm run package:deploy
scp -i C:\path\to\your-oracle-key.key deploy\dist\sparky3d.tar.gz ubuntu@YOUR_SERVER_IP:~
```

Then connect and run the installer:

```powershell
ssh -i C:\path\to\your-oracle-key.key ubuntu@YOUR_SERVER_IP
```

```bash
tar xzf sparky3d.tar.gz && sudo bash sparky3d/deploy/install.sh
```

It asks for (press Enter to skip any, add later):

- **fal.ai API key** — powers the AI design studio
- **Cashfree App ID** and **Secret Key** — online payments
- whether the Cashfree keys are **test (sandbox)** keys

After ~5 minutes it prints your **admin password** — save it.
Open **https://your-domain.example/admin**, sign in, and follow the launch
checklist (real products & prices, WhatsApp number, delivery info).

## 4. Cashfree

1. In the Cashfree Merchant Dashboard → **Developers → API Keys**, copy the
   **App ID** and **Secret Key** (Payment Gateway). Use **Test** keys first
   (answer "y" to the sandbox question), place a test order in the studio and
   pay with Cashfree's test methods — the order turns **Paid** in
   `/admin/orders` automatically.
2. Switch to **Production** keys once your Cashfree account is activated:
   `sudo sparky3d config` → set `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`
   and `CASHFREE_ENV=production` → save.
3. If Cashfree asks you to whitelist your domain, add `your-domain.example`
   in the dashboard.

How payment confirmation works: every payment link carries our webhook URL
(`https://your-domain.example/api/webhooks/cashfree`), and the customer is
returned to their order page. In both cases the server asks Cashfree's API
for the link status and only marks an order **Paid** when Cashfree says
`PAID`. You can also press **Check payment** on any order in `/admin/orders`.
Without Cashfree keys, orders are confirmed on WhatsApp and you mark them
paid yourself.

## 5. Everyday commands (on the server)

```bash
sparky3d status          # is it running? + health check
sparky3d logs            # live logs (Ctrl+C to exit)
sparky3d access          # web access log with visitor IPs
sudo sparky3d config     # edit keys/settings, then auto-restart
sudo sparky3d backup     # database backup now (also runs nightly at 03:30)
sudo sparky3d password   # show the admin password
sudo sparky3d rollback   # go back to the previous version
sudo sparky3d restore F  # restore a database backup file
```

Settings live in `/etc/sparky3d/app.env` (after changing `TLS_*`,
`CLOUDFLARE_PROXY` or `FIREWALL_CLOUDFLARE_ONLY`, re-run the installer); backups in `/var/backups/sparky3d`
(kept 14 days — copy them off the server now and then).

## 6. Updating the website later

Same two steps as the first install — your settings, keys, products,
orders and designs are kept:

```powershell
npm run package:deploy
scp -i C:\path\to\key deploy\dist\sparky3d.tar.gz ubuntu@YOUR_SERVER_IP:~
```

```bash
rm -rf sparky3d && tar xzf sparky3d.tar.gz && sudo bash sparky3d/deploy/install.sh
```

If a new version fails to start, the installer automatically switches back
to the previous one.

## Restore a backup

```bash
sudo sparky3d restore /var/backups/sparky3d/sparky3d-YYYY-MM-DD-HHMMSS-NNNN.sql.gz
```

It first takes a safety backup of the current data, then restores the file
you chose and restarts the site. Run `sudo sparky3d restore` without a file
to list the latest backups.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Site doesn't load at all | Oracle Security List ingress rules for 80/443 (step 1.2); `sparky3d status` |
| "Not secure" / certificate error | Cloudflare SSL must be **Full (strict)** with the Origin Certificate in `TLS_CERT_FILE`; without Cloudflare, check `dig +short your-domain.example` points here |
| Cloudflare error 521/522 | Caddy down (`sudo systemctl status caddy`) or Cloudflare's IPs blocked — re-run the installer to refresh the firewall |
| Studio says "being set up" | Add `FAL_KEY` with `sudo sparky3d config`, then run `npm run check:ai` locally with the same key |
| Payment button missing on orders | Cashfree keys not set, or the price is "quote" for that size |
