# HANDOFF: resin art website (started from the Yours3D codebase)

This repo is a full copy of the code behind **yours3dindia.com**: a working Indian online shop for custom 3D printed figurines. It has a customer site, an admin panel, payments, analytics and a lot of SEO work. It was given to you to turn into a **website for a resin artist**. Keep the engine, replace the 3D-figurine business with the resin art business.

Nothing from Yours3D's servers, customers or accounts is in here: no passwords, keys, server addresses, customer photos or customer data. Every real customer photo and video in `public/` was swapped for a grey placeholder with the same file name, so the site still builds. Replace them with the artist's real work.

## Stack

- Next.js 16 (App Router), React, TypeScript, Tailwind. **Read `AGENTS.md` first**: this Next.js version differs from what you know; check `node_modules/next/dist/docs/` before writing code.
- Database: Postgres via Drizzle (`lib/db`, migrations in `drizzle/`). With no `DATABASE_URL` it uses an embedded PGlite database in `.data/pglite` (fine for one small server).
- Tests: Vitest unit tests (`npm test`) and Playwright end-to-end tests (`npm run build` then `npm run test:e2e`).
- Settings: copy `.env.example` to `.env.local`. Only `ADMIN_PASSWORD` is needed to start; set `DEMO_MODE=true` to try the AI studio with no AI cost.

```
npm install
npm run dev            # http://localhost:3000, admin at /admin
npm test               # unit tests
npm run build && npm run test:e2e
```

## What it already does (keep and reuse)

**Customer site**
- Home, products, product pages with sizes and prices, cart, checkout, order page with status timeline.
- Payments: Cashfree payment links or Razorpay (keys in env), or WhatsApp-only ordering.
- Gallery / recent orders, reviews page (real reviews only), FAQ page, about, contact.
- Gift guides (`/gifts/[slug]`, content in `lib/gifts.ts`), buying guides (`/guides/[slug]`, `lib/guides.ts`), occasion dates (`lib/occasions.ts`).
- Corporate / bulk enquiry form, price calculator, comparison page, videos pages.
- Policies: privacy, terms, refund, shipping (edited in Admin → Pages; starter drafts in `lib/policies.ts`).
- AI design studio (`/studio`, `lib/ai/`): customer uploads a photo, chats with an assistant, gets image previews. Built for figurines; adapt (e.g. "see your resin piece with your colours") or switch it off.

**Admin (`/admin`, password protected)**
- Follow-up queue for leads with WhatsApp links, orders and statuses, refunds, bills and cards.
- Products (photos, sizes, prices, show/hide), gallery, reviews, pages/policies, settings (brand name, phone, city, social links, tracking IDs), price list, shipping.
- Analytics: visits, sources, conversions, profit after costs, "Don't count this WiFi" for the owner's own visits.
- Ads: Meta and Google Ads spend sync, Google Ads conversions, GA4 server-side purchases (all optional, set in Admin → Settings).
- Order emails through Brevo (key in env), Telegram/WhatsApp alerts.

**SEO (most of the work, keep all of it)**
- Per-page titles and meta descriptions, canonical URLs, `sitemap.xml` with images and real `lastmod` dates (`lib/page-dates.ts`), `robots.txt`.
- Structured data (`lib/structured-data.ts`): Organization/OnlineStore with `sameAs` listings, Product with offers and reviews, FAQPage, BreadcrumbList.
- `llms.txt`, product feeds for Google Shopping and ChatGPT (`/feeds/...`).
- IndexNow (`scripts/indexnow.mjs`; put your own key file `public/<32-hex>.txt`).
- Fast pages: images through `lib/img.ts`, no heavy client JS on public pages.

## Things that are 3D-printing only (remove or adapt)

- Print queue, printer bridge, filament stock, print alarms: `/admin/print`, `/admin/filament`, `/api/print*`, `/api/printer-hook`, `lib/print-*.ts`, `lib/printer-*.ts`, `lib/filament.ts`.
- Figurine-specific pages: `/3d-miniature-*`, `/custom-bobblehead`, `/custom-anime-figurine`, `/cake-topper`, `/gym-fitness-figurine`, `/travel-figurine`, `/3d-printed-*`, `/3d-printing-service`, `/send-gift-to-india`, the Bangalore/Delhi pages. Replace with resin pages (see below), and add 308 redirects only if old URLs were ever live (they weren't for this new site).
- Second shop theme "Sparky" (`SITE_THEME=sparky`, `lib/theme.ts`, `components/site/sparky-*`): a second brand on the same code. Remove it or keep it switched off.
- Yours3D copy and names: `lib/gifts.ts`, `lib/guides.ts`, `lib/faq-page.ts`, `lib/meta-text.ts`, `lib/product-aliases.ts`, `lib/sellers-compared.ts` (competitors), `lib/city.ts` (Bengaluru areas), `DEFAULT_SETTINGS` in `lib/site-types.ts`, the WhatsApp text in `app/admin/(panel)/corporate/page.tsx` ("Tejas from Yours3D"), test files that check Yours3D wording.

## First steps for the resin site

1. Ask the artist (through the owner) for the facts: brand name, city, phone/WhatsApp, email, what they make (e.g. resin wall art, clocks, trays, coasters, name plates, preserved flowers / wedding garland preservation, keychains, jewellery), sizes, prices, delivery area and time, payment methods, real photos and videos. **Never invent facts, prices, reviews or numbers.**
2. Rebrand: brand name and details in Admin → Settings and `DEFAULT_SETTINGS`; logos in `public/brand/`, favicons and `public/og-image-1200x630.png`; colours in the Tailwind theme.
3. Products: set up the resin products in Admin → Products with real photos.
4. Do keyword research for resin art in India (Google autocomplete, Search Console once live, competitors) and write pages around real searches: e.g. "resin art", "custom resin frame", "varmala / wedding flower preservation in resin", "resin name plate", "resin clock", "resin gifts". One page per real intent; no copied city "doorway" pages.
5. Rewrite gift guides, guides and FAQ for resin, keep the same structure (it ranks).
6. Replace every placeholder in `public/showcase/` and `public/videos/` with real work, or remove those sections.
7. Update tests as you change wording; keep `npm test` and the Playwright suite green before every deploy.
8. Deploy: **follow `docs/SETUP-A-TO-Z.md`** (domain, Cloudflare, certificate, VPS, tunnel, email, payments, search engines, backups). In short: `Dockerfile` or `deploy/install.sh` with `deploy/ORACLE-VPS.md` (any Ubuntu VPS; Caddy + optional Cloudflare Tunnel). Put secrets only in the server env file, never in the repo.
9. After launch: Google Search Console + Bing Webmaster Tools (verify, submit sitemap), IndexNow key, Google Business Profile if the artist has a studio people can visit, Instagram/Pinterest links in Admin → Settings (they go into `sameAs`).

## Rules that worked for Yours3D

- **Human copy.** Write like a person: short, specific, real details (sizes, days, materials). No AI filler words, no long dashes, no puffery. Never drop the keywords people search when rewriting.
- **Titles:** the page's own title ≤ 43 characters (the brand suffix adds the rest), lead with the search phrase. Meta descriptions ≤ 155 characters.
- **Real photos only.** No AI product photos, no stock images pretending to be the artist's work. Enhance real photos (light, sharpness) but keep them real.
- **Honesty:** no fake reviews, fake discounts or fake scarcity. Reviews only from real buyers. Only claims the artist confirms.
- **After every live change:** submit changed URLs to IndexNow, Bing Webmaster (URL submission) and Google Search Console (Request indexing).
- **Back up the database before every deploy.** Test before deploying.
- **Never commit** secrets, `.env` files, customer data or customer photos. Commit and push after every change; keep this file updated.
- **ChatGPT and Google search** brought most Yours3D orders: clear product pages with prices, FAQ answers, structured data and a ChatGPT/OpenAI product feed helped most.
