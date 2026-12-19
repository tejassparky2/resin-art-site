# Resin art shop: website, admin and SEO (started from the Yours3D codebase)

Customers upload a photo (or an idea), chat with an AI design assistant, see
figurine previews in minutes, tweak them, and place an order. You run the
business from `/admin`: follow-ups, orders, products & prices, gallery,
FAQ and business details — no code changes needed.

## What's inside

| Area | Where | What it does |
| --- | --- | --- |
| Home page | `/` | Hero, how it works, products & prices, gallery, FAQ — all from the admin panel |
| Design studio | `/studio` → `/s/[id]` | AI chat, photo upload, 2-style previews, edits, free "on the base" preview with engraved text, order card |
| My designs / images | `/chats`, `/images` | Everything this browser designed (anonymous, no login) |
| Order page | `/order/[id]` | Status timeline, pay button (Cashfree or Razorpay), WhatsApp |
| Admin | `/admin` | Follow-up queue with WhatsApp links & alerts, orders & statuses, products (photos, sizes, prices, show/hide, delete), gallery, settings, FAQ, chat costs, launch checklist |
| Health | `/api/health` | JSON readiness probe for uptime monitors |

**How the AI works** — the assistant runs on the Vercel AI SDK tool loop. It
can: ask tap-to-answer questions, create two figurine previews from a photo
(stylized + semi-realistic), make quick pointed edits, restyle a whole
design, make an existing design print-ready, show the order card, file the
order, and hand the customer to your team on WhatsApp. Prices always come
from your catalog; business facts only from your settings — anything
missing, it says "our team will confirm" instead of guessing.

**Safety & cost controls** — per-IP rate limits, per-session image caps
(4 preview pairs / 15 image operations), the server owns chat history
(clients can't forge tool results or reset limits), uploads are verified by
file content, admin is password-protected with signed cookies, and security
headers are set.

## Run it locally (no keys needed)

```bash
npm install
cp .env.example .env.local     # then set DEMO_MODE=true and ADMIN_PASSWORD
npm run dev                    # http://localhost:3000 — admin at /admin
```

With `DEMO_MODE=true` everything works end to end (chat, uploads, previews,
orders, admin) using a scripted assistant and sample art — no AI calls, no
cost. The studio shows a **Demo mode** badge.

## Go live

1. **Keys** — in `.env.local` (or your host's environment):
   - `FAL_KEY` — your fal.ai key. It powers **both** image generation and the
     chat assistant (via fal's OpenAI-compatible LLM router).
   - `DEMO_MODE=false`
   - `ADMIN_PASSWORD` — long and random.
   - `SITE_URL=https://your-domain`
2. **Verify the AI** — `npm run check:ai` checks that the chat model exists on
   your fal account, that tool calling and photo understanding work, and (with
   `-- --images`) runs one real edit (~$0.004). If the default model id isn't
   available it lists the ones that are; set `LLM_MODEL` accordingly.
3. **Admin setup** — sign in at `/admin` and follow the launch checklist:
   edit the **sample products & prices** (they are placeholders!), add your
   WhatsApp, email, city, delivery times and any policies the assistant may
   quote, then upload gallery photos of real prints.
4. **Payments (optional)** — set `CASHFREE_CLIENT_ID` / `CASHFREE_CLIENT_SECRET`
   (and `CASHFREE_ENV=sandbox` for test keys); orders then get a Cashfree
   payment link (UPI/cards/netbanking). Each link carries the webhook URL
   `/api/webhooks/cashfree`; the server re-checks the link with Cashfree's API
   before marking an order **Paid**, also when the customer returns to their
   order page, and via **Check payment** in `/admin/orders`. Razorpay is
   supported as an alternative. Without keys, orders are confirmed & paid on
   WhatsApp and you mark them paid in `/admin/orders`.

### Hosting options

- **Oracle Cloud / any Ubuntu VPS (recommended)** — one-command installer with
  PostgreSQL, HTTPS, backups and rollback: see [deploy/ORACLE-VPS.md](deploy/ORACLE-VPS.md).
- **VPS / single server (manual)** — `npm ci && npm run build && npm start`
  (or `docker build -t yours3d . && docker run -p 3000:3000 -v yi3d-data:/app/.data --env-file .env yours3d`).
  Without `DATABASE_URL`, data lives in the embedded Postgres in
  `PGLITE_DIR` (default `.data/pglite`) — **back this folder up**.
  Put it behind HTTPS (Caddy/Nginx).
- **Vercel / serverless** — set `DATABASE_URL` to a hosted Postgres (Neon,
  Supabase…). The embedded database is not persistent on serverless.
  Previews take 1–2 minutes, so the chat route needs a plan that allows
  `maxDuration = 300`.

Migrations in `./drizzle` run automatically on first start.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build / server |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright, needs `npm run build` first; runs in demo mode on port 3100 with a fresh database) |
| `npm run verify` | Typecheck + lint + unit + build + E2E |
| `npm run check:ai` | Live check of your AI keys |
| `npm run package:deploy` | Build `deploy/dist/sparky3d.tar.gz` for the VPS installer |
| `npm run db:generate` | New migration after editing `lib/db/schema.ts` |

## Code map

```
app/(site)/            public pages (home, my designs/images, order, privacy)
app/s/[id]/            the studio
app/admin/             admin panel + server actions (actions.ts)
app/api/chat/          agent endpoint (+ /[id]/messages recovery, /[id]/contact)
app/api/upload, files  photo upload / serving (stored in Postgres)
app/api/webhooks/      Razorpay webhook
components/studio/     chat UI, cards, composer, base preview canvas
lib/ai/                agent, tools, prompt, model selection, fal pipelines, demo model
lib/data/              database queries (site, sessions, orders)
lib/db/                schema, client (Postgres or embedded PGlite), seed
tests/unit, tests/e2e  Vitest + Playwright
```
