# Setup A to Z: from this repo to a live website

This is the complete, step-by-step setup for taking this repo live on its own domain: accounts, domain, Cloudflare, DNS, certificate, VPS, install, email, payments, analytics, search engines, backups and day-to-day updates.

It is written for an **AI agent (Claude Code or similar) working with the site owner**. Every step is marked:

- **[OWNER]**: the person must do it themselves: buying things, creating accounts, typing passwords or OTPs, KYC, accepting terms, approving payments. The agent explains exactly what to click and waits.
- **[AGENT]**: the agent can do it (terminal, SSH, code, files), after the owner has given access.
- **[CHECK]**: a command or test that proves the step worked. Don't move on until it passes.

Read `CLAUDE.md`, `AGENTS.md` and `docs/ai-context/HANDOFF.md` first. HANDOFF explains what the code is and how to turn it into the resin art site. This file is only about **getting it online and keeping it running**.

Everywhere below, replace:

| Placeholder | Meaning | Example |
| --- | --- | --- |
| `your-domain.example` | the site's domain | `artistname.in` |
| `SERVER_IP` | the VPS public IP | `140.x.x.x` |
| `C:\keys\server.key` | the SSH private key file on the owner's PC | |

---

## Ground rules for the agent

1. **Never** put a password, API key, token, certificate key or customer data in the repo, in chat, in logs or in a commit. Secrets live only in `/etc/sparky3d/app.env` on the server (and `.env.local` on the PC, which is git-ignored).
2. **Never** type the owner's passwords, OTPs, bank, card, PAN or Aadhaar details anywhere. Ask the owner to do those screens.
3. **Ask before** anything that costs money, publishes something, or changes DNS for a domain that is already live.
4. **Back up the database before every deploy** (the installer also does this).
5. Run the tests before every deploy: `npm test`, and for bigger changes `npm run build && npm run test:e2e`.
6. Commit and push after every change, and keep `docs/ai-context/HANDOFF.md` up to date with what is live.
7. Don't invent facts about the artist (prices, delivery times, reviews, materials). Ask.

---

## A. Accounts the owner needs (make a list first)

**[OWNER]** Use one business Gmail for everything (for example `artistname.studio@gmail.com`), so nothing is tied to a personal account. Turn on 2-step verification on it.

| # | Account | Needed for | Cost |
| --- | --- | --- | --- |
| 1 | GitHub | the code (this private repo) | free |
| 2 | Domain registrar (Cloudflare Registrar, GoDaddy, Hostinger, Namecheap, BigRock) | the domain | about ₹700–1,200/year for `.in` or `.com` |
| 3 | Cloudflare | DNS, HTTPS, protection, tunnel | free plan is enough |
| 4 | Oracle Cloud (or another VPS) | the server | Oracle Always Free can be ₹0; others ₹400–1,500/month |
| 5 | Payment gateway: Cashfree or Razorpay | online payments | % per payment, no monthly fee |
| 6 | Google Search Console, Google Analytics 4, Google Merchant Center | Google search, stats, free product listings | free |
| 7 | Bing Webmaster Tools | Bing + ChatGPT search | free |
| 8 | Email: Zoho Mail free / Google Workspace, and Brevo | a `hello@your-domain.example` address, order emails | free tiers available |
| 9 | Optional: fal.ai or Anthropic | the AI preview studio | pay per use; can stay off |

The agent should keep a simple checklist of which ones exist. **Never write the passwords down in any file.**

---

## B. Get the code running on the PC

### B1. Access to the repo
- **[OWNER]** Accept the GitHub invite to the private repo (or ask the repo owner to add your GitHub username as a collaborator).
- **[OWNER]** Install on Windows: [Git](https://git-scm.com/download/win), [Node.js 24 LTS](https://nodejs.org/), and Claude Code.
- **[AGENT]**
  ```powershell
  git clone https://github.com/tejassparky2/resin-art-site.git
  cd resin-art-site
  npm ci
  copy .env.example .env.local
  ```
  In `.env.local` set `ADMIN_PASSWORD` to a long random value (the owner chooses it and types it in themselves) and `DEMO_MODE=true` for local testing.
- **[AGENT]**
  ```powershell
  npm run dev
  ```
- **[CHECK]** http://localhost:3000 opens, and http://localhost:3000/admin accepts the password.
- **[CHECK]** `npm test` is all green.

### B2. Make it the resin site
Follow `docs/ai-context/HANDOFF.md` (rebrand, products, pages, photos, SEO). **You can go live with a simple first version** (home, products, about, contact, policies, real photos) and improve after. Don't wait for perfection, but don't launch with Yours3D text or grey placeholder images.

- **[CHECK]** Before the first deploy: `npm test` green, `npm run build` passes, and a search for `Yours3D`, `yours3d`, `figurine` and `Bengaluru` in `app/ lib/ components/` returns only things you meant to keep.

---

## C. Domain

### C1. Choose and buy
- **[OWNER]** Pick a short name people can spell after hearing it once. `.in` suits an Indian business; `.com` is fine too. Avoid hyphens.
- **[OWNER]** Buy it. Easiest path: buy it **inside Cloudflare** (Dashboard → Domain Registration → Register Domains, at cost price), and then step D2 isn't needed. Note: Cloudflare doesn't sell every ending (check `.in`). If it isn't available, buy at GoDaddy / Hostinger / Namecheap / BigRock.
- **[OWNER]** Turn on auto-renew and WHOIS privacy at the registrar. Use the business Gmail as the contact.

---

## D. Cloudflare (DNS + HTTPS + protection)

### D1. Add the site
- **[OWNER]** Sign up at https://dash.cloudflare.com → **Add a domain** → enter `your-domain.example` → choose the **Free** plan.
- Cloudflare scans existing DNS records. For a new domain, delete any parking-page records it imports (A/CNAME records that point at the registrar's parking page).

### D2. Point the domain to Cloudflare (only if bought outside Cloudflare)
- **[OWNER]** Cloudflare shows two nameservers (like `xxx.ns.cloudflare.com`). At the registrar → domain → **Nameservers** → "Custom" → paste both → save. Remove the registrar's own nameservers.
- **[CHECK]** **[AGENT]** After some minutes (up to 24 h):
  ```powershell
  nslookup -type=ns your-domain.example 1.1.1.1
  ```
  shows the two Cloudflare nameservers, and the Cloudflare dashboard says **Active**.

### D3. SSL/TLS settings (do these now, before the server is up)
**[OWNER]** clicks; the agent explains each one:
- SSL/TLS → Overview → mode **Full (strict)**.
- SSL/TLS → Edge Certificates → **Always Use HTTPS: On**; **Automatic HTTPS Rewrites: On**; **Minimum TLS Version: 1.2**.
- **HSTS: leave off until the site has run fine for 2 weeks.** Then turn it on with a 6-month max-age. (Turning it on too early can lock visitors out if something breaks.)
- Speed → Optimization: **Brotli on**. Leave Rocket Loader **off** (it can break Next.js pages).
- Caching → Configuration: Browser Cache TTL **Respect Existing Headers**.
- Security → Bots: leave **Bot Fight Mode off** at first. It can block Google's and payment gateways' callbacks. Turn on only if there's bot trouble, then test payments again.

### D4. Origin certificate (HTTPS between Cloudflare and the server)
- **[OWNER]** SSL/TLS → **Origin Server** → **Create Certificate** → "Generate private key and CSR with Cloudflare", key type RSA 2048, hostnames `your-domain.example` and `*.your-domain.example`, validity 15 years → Create.
- Cloudflare shows the **Origin Certificate** and the **Private Key** once. The owner copies both into two text files on their PC: `origin.pem` and `origin.key`. **The key must not be pasted into chat, email or the repo.** If it leaks, revoke it in the same screen and make a new one.
- The agent copies them to the server in step F3 (by `scp`, not by chat).

---

## E. The server (VPS)

### E1. Choose a server
Recommended: **Oracle Cloud Always Free, Ampere A1 (ARM)**, region **Mumbai or Hyderabad**, **Ubuntu 24.04**, 2 OCPU / 12 GB RAM (up to 4 OCPU / 24 GB is free). That is far more than this site needs. Yours3D runs on the same setup.

Notes:
- Oracle sign-up needs a card for verification (a small refundable hold). Sometimes Free capacity in a region is "out of capacity". Retry later or pick 1 OCPU / 6 GB.
- To avoid idle reclaim of free instances, many people upgrade the account to "Pay As You Go" (still ₹0 if you stay within Always Free limits). That's the owner's call.
- Any Ubuntu 22.04/24.04 VPS with 2 GB+ RAM works the same (Hetzner, DigitalOcean, Hostinger VPS, AWS Lightsail). The installer adds swap on small servers.

### E2. Create the instance
**[OWNER]** in Oracle Cloud (the agent can talk them through each screen):
1. Compute → Instances → **Create instance**.
2. Image: **Canonical Ubuntu 24.04**. Shape: **VM.Standard.A1.Flex**, 2 OCPU, 12 GB.
3. Networking: create a new VCN with a **public subnet**, and **assign a public IPv4 address**.
4. SSH keys: **Generate a key pair for me** → **download the private key** (and the public key). Save the private key as `C:\keys\server.key` on the PC. This file is the server's master key: never share it, never commit it.
5. Boot volume: 50 GB (default) is fine; up to 200 GB total is free.
6. Create. Note the **Public IP**.
7. Make the IP permanent: Instance → Attached VNICs → VNIC → IPv4 addresses → edit → **Reserved public IP**. Otherwise it can change if the instance is stopped.

### E3. Open the firewall in Oracle (only needed without the Tunnel, see step H)
**[OWNER]** Networking → Virtual Cloud Networks → your VCN → Subnet → Security List → **Add Ingress Rules**:
- Source `0.0.0.0/0`, TCP, destination port `80`
- Source `0.0.0.0/0`, TCP, destination port `443`

(Port 22 for SSH is open by default.)

### E4. First login and basics
**[AGENT]** on the PC (PowerShell):
```powershell
icacls C:\keys\server.key /inheritance:r /grant:r "$($env:USERNAME):(R)"
ssh -i C:\keys\server.key ubuntu@SERVER_IP
```
Then on the server:
```bash
sudo timedatectl set-timezone Asia/Kolkata
sudo apt update && sudo apt -y upgrade
sudo apt -y install unattended-upgrades && sudo dpkg-reconfigure -f noninteractive unattended-upgrades
sudo reboot
```
- **[CHECK]** You can SSH in again after a minute, and `uname -m` shows `aarch64` (ARM) or `x86_64`. Both work.

Security basics (the agent does them, after the owner confirms key login works):
- Only key login: `/etc/ssh/sshd_config` should have `PasswordAuthentication no` (Oracle images already do). **Test a second SSH window before closing the first** after any SSH change.

---

## F. Install the website on the server

The installer `deploy/install.sh` does everything on a fresh Ubuntu server: Node.js 24, PostgreSQL, Caddy (web server + HTTPS), firewall rules, a systemd service, nightly database backups, automatic rollback if a new version fails, and a helper command. The internal name is `sparky3d` (service name, database name, `/etc/sparky3d/app.env`, `sparky3d` command). You can leave that name as it is: visitors never see it. If you rename it, change `APP`, `APP_USER`, `DB_NAME` and `DB_USER` at the top of `deploy/install.sh` together, **before the first install only**.

### F1. Build the package on the PC
**[AGENT]**
```powershell
npm ci
npm test
npm run package:deploy
```
This makes `deploy\dist\sparky3d.tar.gz`.

### F2. Upload it
```powershell
scp -i C:\keys\server.key deploy\dist\sparky3d.tar.gz ubuntu@SERVER_IP:~
```

### F3. Upload the Cloudflare origin certificate (from step D4)
```powershell
scp -i C:\keys\server.key origin.pem origin.key ubuntu@SERVER_IP:~
```
On the server:
```bash
sudo mkdir -p /etc/caddy/certs
sudo mv ~/origin.pem /etc/caddy/certs/site.pem
sudo mv ~/origin.key /etc/caddy/certs/site.key
sudo chmod 600 /etc/caddy/certs/site.key
```
Then the owner deletes `origin.key` from the PC's Downloads, or moves it to a safe place.

### F4. Settings file (before the first install)
```bash
sudo mkdir -p /etc/sparky3d
sudo nano /etc/sparky3d/app.env
```
Start with:
```ini
SITE_URL=https://your-domain.example
TLS_CERT_FILE=/etc/caddy/certs/site.pem
TLS_KEY_FILE=/etc/caddy/certs/site.key
CLOUDFLARE_PROXY=true
FIREWALL_CLOUDFLARE_ONLY=true
DEMO_MODE=false
BACKUP_KEEP_DAYS=7
```
(The installer adds the database URL, admin password and the rest itself.)

### F5. Run the installer
```bash
tar xzf sparky3d.tar.gz
sudo DOMAIN=your-domain.example bash sparky3d/deploy/install.sh
```
It asks for the fal.ai key and the Cashfree keys. **Press Enter to skip all of them for now**; add them later with `sudo sparky3d config`. The owner types any key themselves.

It takes about 5–10 minutes (the build runs on the server). At the end it prints the **admin password**. **[OWNER]** saves it in a password manager. Show it again any time: `sudo sparky3d password`.

- **[CHECK]**
  ```bash
  sparky3d status                       # active (running) + {"ok":true,...}
  curl -s 127.0.0.1:3000/api/health     # {"ok":true,"db":true,...}
  ```

---

## G. DNS records (making the domain reach the server)

Choose **one** of these two ways. **Option H (Tunnel) is what Yours3D uses now and is recommended.** It's more reliable on Indian routes, the server needs no open web ports, and its IP stays hidden.

### G1. Simple way: A records
**[OWNER]** in Cloudflare → DNS → Records → Add:

| Type | Name | Content | Proxy |
| --- | --- | --- | --- |
| A | `@` | `SERVER_IP` | Proxied (orange cloud) |
| A | `www` | `SERVER_IP` | Proxied (orange cloud) |

Needs the Oracle ingress rules from E3.

- **[CHECK]** **[AGENT]**
  ```powershell
  curl.exe -sI https://your-domain.example | Select-String "HTTP/|server"
  curl.exe -sI https://www.your-domain.example | Select-String "HTTP/|location"
  ```
  First line `HTTP/1.1 200` (or 2), `server: cloudflare`. `www` should redirect to the main domain (or the other way round, whichever the installer set; one of them must be the canonical).

---

## H. Cloudflare Tunnel (recommended, instead of G1)

With the Tunnel the server makes an **outgoing** connection to Cloudflare, and Cloudflare sends visitors through it. The DNS records become CNAMEs to the tunnel. Caddy keeps running on the server exactly as before.

**[AGENT]** on the server:
```bash
# 1. Install cloudflared (official repo)
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update && sudo apt -y install cloudflared

# 2. Log in: prints a URL
sudo cloudflared tunnel login
```
**[OWNER]** opens that URL in the browser where they're signed in to Cloudflare, picks `your-domain.example` and clicks **Authorize**. (This saves `/root/.cloudflared/cert.pem` on the server.)

**[AGENT]**
```bash
# 3. Create the tunnel (name it after the site)
sudo cloudflared tunnel create site-a1
# note the tunnel ID it prints, and the credentials file /root/.cloudflared/<ID>.json

# 4. Config
sudo mkdir -p /etc/cloudflared
sudo cp /root/.cloudflared/<ID>.json /etc/cloudflared/
sudo tee /etc/cloudflared/config.yml >/dev/null <<'EOF'
tunnel: <ID>
credentials-file: /etc/cloudflared/<ID>.json
ingress:
  - hostname: your-domain.example
    service: https://127.0.0.1:443
    originRequest:
      originServerName: your-domain.example
  - hostname: www.your-domain.example
    service: https://127.0.0.1:443
    originRequest:
      originServerName: www.your-domain.example
  - service: http_status:404
EOF

# 5. Run it as a service that always restarts
sudo cloudflared --config /etc/cloudflared/config.yml service install
sudo mkdir -p /etc/systemd/system/cloudflared.service.d
printf '[Service]\nRestart=always\nRestartSec=5\n' | sudo tee /etc/systemd/system/cloudflared.service.d/restart.conf
sudo systemctl daemon-reload && sudo systemctl enable --now cloudflared
sudo systemctl status cloudflared --no-pager
```
`originServerName` makes Caddy pick the right certificate. With the Cloudflare origin certificate, set `noTLSVerify: true` under `originRequest` too if cloudflared refuses the origin cert (it is signed by Cloudflare's origin CA, which public trust stores don't include). The traffic never leaves the server (127.0.0.1).

**DNS**: if A records from G1 exist for `@` and `www`, the owner deletes them first (or edits them), then:
```bash
sudo cloudflared tunnel route dns site-a1 your-domain.example
sudo cloudflared tunnel route dns site-a1 www.your-domain.example
```
(or **[OWNER]** in Cloudflare DNS: CNAME `@` → `<ID>.cfargotunnel.com`, proxied; same for `www`).

**Real visitor IPs**: the installer's Caddyfile already trusts `127.0.0.1` as a proxy, so the visitor IP from Cloudflare still shows in logs and orders. **[CHECK]** `sparky3d access` shows real public IPs, not 127.0.0.1.

**Close the web ports** (optional, once the tunnel works): remove the 80/443 ingress rules from E3 in Oracle. Only SSH stays open.

**Health check** (restarts cloudflared if the site stops answering through Cloudflare):
```bash
sudo tee /usr/local/bin/site-tunnel-check >/dev/null <<'EOF'
#!/bin/sh
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 https://your-domain.example/api/health)
[ "$code" = "200" ] || systemctl restart cloudflared
EOF
sudo chmod +x /usr/local/bin/site-tunnel-check
echo '*/5 * * * * root /usr/local/bin/site-tunnel-check' | sudo tee /etc/cron.d/site-tunnel-check
```

- **[CHECK]** From the PC, 10 loads in a row return 200:
  ```powershell
  1..10 | % { curl.exe -s -o NUL -w "%{http_code} %{time_total}s`n" https://your-domain.example/ }
  ```
- **Rollback** if the tunnel misbehaves: put the A records from G1 back (proxied) and re-add the E3 rules.

---

## I. Certificates: summary

| Layer | What | Renewal |
| --- | --- | --- |
| Visitor → Cloudflare | Cloudflare's free edge certificate (automatic once the domain is active) | automatic |
| Cloudflare → server | Cloudflare **Origin Certificate** from D4, used by Caddy (`TLS_CERT_FILE` / `TLS_KEY_FILE`) | lasts 15 years; put a reminder in the owner's calendar |
| Without Cloudflare proxy (grey cloud) | leave `TLS_CERT_FILE` empty and set `LETSENCRYPT_EMAIL=` before installing; Caddy gets a free Let's Encrypt certificate itself | automatic |

- **[CHECK]** `curl.exe -sv https://your-domain.example 2>&1 | Select-String "subject|issuer|expire"`: issuer is a public CA (Google Trust Services / Let's Encrypt via Cloudflare), not "CloudFlare Origin" (that one should only be seen between Cloudflare and the server).

---

## J. First things in the admin panel

**[OWNER]** opens https://your-domain.example/admin and signs in. The agent guides:
1. **Settings**: brand name, phone, **WhatsApp number**, email, city/area, Instagram/Facebook/YouTube/Pinterest links (these also go into Google's `sameAs` data), GA4 ID, the "Don't count this WiFi" button on the owner's own internet.
2. **Products**: each product with **real photos**, sizes, prices, delivery time. Hide anything not ready.
3. **Pages**: privacy, terms, refund, shipping policies. Edit the starter drafts with the artist's real rules (refund %, handmade-variation note, delivery days, breakage-in-transit process).
4. **Gallery / Reviews**: only real work and real buyer reviews.
5. Place one test order end to end (WhatsApp-only mode first).

---

## K. Email

### K1. A real address on the domain
Pick one:
- **Zoho Mail free plan** (up to 5 users, one domain), or **Google Workspace** (paid, ₹~140+/user/month). **[OWNER]** signs up; the provider shows DNS records.
- Or only receiving: **Cloudflare Email Routing** (free): `hello@your-domain.example` → forwards to the business Gmail.

**[OWNER]** adds the provider's records in Cloudflare DNS (the agent reads them out from the provider's screen and checks them): MX records, **SPF** (`TXT @ "v=spf1 include:<provider> ~all"`; only **one** SPF record per domain, merge them if there are two), **DKIM** (TXT from the provider), and **DMARC** (`TXT _dmarc "v=DMARC1; p=none; rua=mailto:hello@your-domain.example"`).

### K2. Order emails (Brevo)
The site can send "paid / in progress / shipped / delivered" emails through Brevo.
- **[OWNER]** Brevo account → Senders, Domains → add `your-domain.example` → add the DKIM/DMARC records it shows in Cloudflare → verify → create an API key (SMTP & API → API keys).
- **[AGENT]** `sudo sparky3d config` → the owner pastes `BREVO_API_KEY=` themselves → save (service restarts).
- **[CHECK]** Mark a test order as paid in admin → an email arrives (check spam).

---

## L. Payments

### L1. Cashfree (what this code uses first)
- **[OWNER]** Sign up at Cashfree Payments as a business (sole proprietor is fine). KYC needs PAN, bank account, address proof, and the **live website with policies, contact page, product prices**. That's why J comes first.
- **[OWNER]** Developers → API Keys → **Test** keys first. **[AGENT]** `sudo sparky3d config` → owner sets `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_ENV=sandbox` → save.
- **[CHECK]** Test order → Pay → use Cashfree test UPI/card → order turns **Paid** in `/admin/orders` by itself.
- After KYC approval: production keys, `CASHFREE_ENV=production`. Whitelist `your-domain.example` in the Cashfree dashboard if asked. One real ₹1–10 test payment, then refund it.

### L2. Razorpay (alternative)
Used only if Cashfree keys are empty: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Same test → live order of steps.

With no gateway at all, orders are confirmed on WhatsApp and marked paid by hand. That's fine to launch with.

---

## M. AI studio (optional)

The design studio uses AI (fal.ai for images, Anthropic or fal for chat). It costs money per use. **Ask the owner before turning it on.** Options:
- Leave it off: no `FAL_KEY` / `ANTHROPIC_API_KEY`; hide or remove `/studio` links (HANDOFF explains).
- Turn it on: owner creates the key and sets it with `sudo sparky3d config`; set a monthly spend limit in the provider's dashboard. **[CHECK]** `npm run check:ai` locally with the same key.
- `DEMO_MODE` must be **false** on the live server.

---

## N. Get found: Google, Bing, ChatGPT

Do these on launch day. **[OWNER]** signs in and clicks; **[AGENT]** gives exact values and checks.

1. **Google Search Console** → Add property → **Domain** → `your-domain.example` → it shows a TXT record → add it in Cloudflare DNS (the Cloudflare quick-setup button also works) → Verify. Then Sitemaps → submit `https://your-domain.example/sitemap.xml`. Use **URL Inspection → Request indexing** for the home page and main product pages.
2. **Google Analytics 4** → create a property → Web data stream for the domain → copy the `G-XXXXXXX` ID → Admin → Settings in the site. **[CHECK]** Realtime report shows your own visit (before you mark the WiFi as "don't count").
3. **Bing Webmaster Tools** → **Import from Google Search Console** (fastest) → sitemaps come along. Bing also feeds ChatGPT search and Copilot.
4. **IndexNow** (instant ping to Bing/Yandex after changes): the key file is `public/<32 hex>.txt` in this repo. Make your own: a new random 32-character hex name, with the same text inside. Then after every deploy: `node scripts/indexnow.mjs https://your-domain.example`.
5. **Google Merchant Center** (free product listings in Google Shopping): add the business, verify/claim the website (via Search Console), add the product feed URL from `/feeds/...` (see `app/feeds`). Needs real prices, shipping and returns policy pages.
6. **Google Business Profile**: only if the artist has a place customers can visit, or serves a local area. Don't invent an address.
7. **Social profiles**: Instagram, Pinterest (very good for resin art), Facebook, YouTube. Same name, logo, website link, and add them in Admin → Settings.
8. **[CHECK]** after a few days: `site:your-domain.example` in Google shows pages; Search Console → Pages shows "Indexed".

---

## O. Backups

- The installer makes a database backup every night at 03:30 and before every deploy, in `/var/backups/sparky3d`, and keeps them `BACKUP_KEEP_DAYS` days.
- **[AGENT]** before each deploy: `df -h /`. Keep at least 5 GB free.
- **[OWNER] monthly**, or **[AGENT]** when asked: copy the latest backup off the server (it contains customer names and phone numbers, so store it privately, never in git):
  ```powershell
  scp -i C:\keys\server.key ubuntu@SERVER_IP:/var/backups/sparky3d/<latest>.sql.gz D:\site-backups\
  ```
- Product photos and uploads live in the database / app data. The backup covers them.
- **Restore**: `sudo sparky3d restore` lists backups; `sudo sparky3d restore FILE` restores (it takes a safety backup first).
- Oracle: also turn on a **boot volume backup policy** (Bronze) in the console. It's free within limits.

---

## P. Updating the site later (the normal loop)

**[AGENT]** every time:
```powershell
git pull
# make the change
npm test
npm run build            # for bigger changes also: npm run test:e2e
git add -A; git commit -m "what changed"; git push
npm run package:deploy
scp -i C:\keys\server.key deploy\dist\sparky3d.tar.gz ubuntu@SERVER_IP:~
ssh -i C:\keys\server.key ubuntu@SERVER_IP "df -h / && sudo sparky3d backup && rm -rf sparky3d && tar xzf sparky3d.tar.gz && sudo NONINTERACTIVE=1 bash sparky3d/deploy/install.sh"
```
Then:
- **[CHECK]** `curl.exe -s https://your-domain.example/api/health` → `"ok":true`, and open the changed page on the live site.
- Submit changed URLs: IndexNow (`node scripts/indexnow.mjs https://your-domain.example`), Bing Webmaster URL submission, Google Search Console → Request indexing.
- Update `docs/ai-context/HANDOFF.md` with what is now live. Commit, push.

If the new version fails to start, the installer switches back to the previous one by itself. Manual rollback: `sudo sparky3d rollback`.

---

## Q. Everyday server commands

```bash
sparky3d status          # running? + health
sparky3d logs            # live app logs (Ctrl+C to stop)
sparky3d access          # web access log with visitor IPs
sudo sparky3d config     # edit keys/settings, then restarts
sudo sparky3d backup     # backup now
sudo sparky3d password   # show admin password
sudo sparky3d rollback   # previous version
sudo sparky3d restore F  # restore a backup
systemctl status caddy cloudflared --no-pager
```

---

## R. Troubleshooting

| What you see | Check, in this order |
| --- | --- |
| Site doesn't load at all | `systemctl status cloudflared` (tunnel), `sparky3d status`, `systemctl status caddy`; without tunnel: Oracle ingress 80/443 (E3) |
| Cloudflare error **1033** | tunnel down: `sudo systemctl restart cloudflared`, check `journalctl -u cloudflared -n 50` |
| Cloudflare error **521 / 522** | Caddy down, or (A-record setup) the firewall blocks Cloudflare: re-run the installer |
| Cloudflare error **525 / 526** | SSL mode not Full (strict), or wrong/missing origin cert in `TLS_CERT_FILE` |
| Error **502** | the app is down: `sparky3d logs`; `sudo sparky3d rollback` if it broke after a deploy |
| Redirect loop | SSL mode is "Flexible": set **Full (strict)** |
| Payments not turning Paid | Cashfree keys/env (sandbox vs production), domain whitelisted, Bot Fight Mode off; press **Check payment** on the order |
| Emails go to spam | SPF/DKIM/DMARC for the sending domain (K1, K2) |
| Disk full | `df -h /`; lower `BACKUP_KEEP_DAYS`; delete old `/var/backups/sparky3d` files after copying them off; `sudo journalctl --vacuum-time=7d` |
| Build fails on the server (out of memory) | the installer adds swap; on 1 GB servers build fails: use 2 GB+ |

---

## S. Launch-day checklist

- [ ] Domain active on Cloudflare, SSL **Full (strict)**, Always HTTPS on
- [ ] `https://your-domain.example` and `www` both work, one redirects to the other
- [ ] `/api/health` is ok; 10 loads in a row return 200
- [ ] Admin password saved by the owner; `DEMO_MODE=false`
- [ ] Brand, phone, WhatsApp, email, social links set in Admin → Settings
- [ ] Real products with real photos and prices; no Yours3D text, no grey placeholders
- [ ] Policies (privacy, terms, refund, shipping) written with the artist's real rules
- [ ] One test order works end to end (WhatsApp; payments when ready)
- [ ] Email on the domain works; SPF, DKIM, DMARC in place
- [ ] Search Console verified + sitemap; Bing imported; GA4 shows visits; IndexNow key is the site's own
- [ ] Nightly backup exists in `/var/backups/sparky3d`; first copy taken off the server
- [ ] `docs/ai-context/HANDOFF.md` updated with what is live, and pushed

---

## T. Who does what, in one table

| Step | Owner | Agent |
| --- | --- | --- |
| Accounts, payments, KYC, passwords, OTPs, accepting terms | ✔ | explains, waits |
| Buy domain, Cloudflare sign-up, nameservers | ✔ | checks with `nslookup` |
| Cloudflare SSL settings, origin certificate | ✔ clicks | lists the exact settings |
| Oracle instance + SSH key download | ✔ | guides screen by screen |
| Server setup, installer, tunnel, health checks | runs nothing, approves | ✔ |
| DNS records | ✔ (or agent via `cloudflared route dns`) | gives exact values, checks |
| Keys in `sudo sparky3d config` | ✔ types the secret | opens the editor, restarts, checks |
| Code changes, tests, deploys, indexing | approves | ✔ |
| Search Console, GA4, Bing, Merchant Center sign-in and verify | ✔ | gives values, checks |
