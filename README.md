# PC Builder — pcbuilder.zerostudio.tech

Bangladesh PC component price index + compatibility-checked builder.
Compares prices across 14 shops (Star Tech, Skyland, PC House, UltraTech,
Potaka IT, Four Star IT, PQS, Onix, Ryans, Techland, UCC, Computer Source,
PCB Store, Vibe Gaming). Design: minimal monochrome editorial (Design 8).

Static site, no build step: plain HTML/CSS/JS, deployable to Vercel as-is.

## Layout

```
index.html                  app shell (Home / Build / Compare / Profile / Detail)
css/style.css               Design 8 styles
js/core.js                  pure logic (search, compare sort, compatibility,
                            totals, ready builds) — also loaded by Node tests
js/app.js                   UI rendering, picker, share, localStorage
data/components.json        THE data file the site loads (see schema below)
assets/                     icon.svg, icon-192/512.png, og.png (own artwork)
manifest.webmanifest, sw.js PWA (offline shell; prices network-first)
robots.txt, sitemap.xml     SEO (static sitemap — single-page app, one URL;
                            regenerate per-component if SEO pages are added)
vercel.json                 cache + security headers
tools/build_data.py         merge scraped offers -> data/components.json
tools/deploy.py             Vercel deploy helper (connector CLI)
tests/test_core.js          plain Node tests:  node tests/test_core.js
```

## Data schema (`data/components.json`)

```json
{
  "generated_at": "2026-12-22T10:15:00+06:00",
  "shops": ["Star Tech", "...14 names..."],
  "components": [{
    "id": "cpu-ryzen-5-5600",
    "category": "cpu",            // cpu|gpu|motherboard|ram|ssd|psu|case|cooler|monitor|hdd
    "name": "AMD Ryzen 5 5600",
    "brand": "AMD",
    "specs": { "socket": "AM4", "ddr": "DDR4", "form_factor": "mATX",
               "wattage": 550, "capacity": "16GB", "chipset": "B550", "tdp": 65 },
    "offers": [{
      "shop": "PQS", "price": 11900, "regular_price": null,
      "stock": true, "warranty": "3 years", "url": "https://...",
      "tray_box": false, "bundle": false, "checked_at": "2026-12-22"
    }]
  }]
}
```

Rules the UI enforces: out-of-stock and bundle offers are **never** shown as
"cheapest"; tray offers are badged; offers sort in-stock non-bundle cheapest
first, OOS last. `specs.form_factor` on a case may list supported sizes
(`"ATX,mATX,ITX"`); `specs.socket` on a cooler may list supported sockets.
Live data (22 Dec 2026): 1,554 canonical components / 2,109 offers from
14 shops, merged from `~/workspace/pcbandhu-data/offers-*.json`.
`data/components.json` is the full merged file (tests/local); the site
loads chunked `data/index.json` + `data/part-*.json` (deploy upload limit).
Stock `unknown` is labelled "Stock যাচাই করুন", never claimed in stock.

## Daily data update pipeline

1. Scrapers drop per-shop files in `~/workspace/pcbandhu-data/offers-*.json`
   (list of offers, or `{"offers": [...]}`, or `{"components": [...]}`;
   field-name variants are tolerated — see `tools/build_data.py` docstring).
2. Merge + canonical grouping (category + `model_key`, fallback normalised
   name), per-shop dedupe (cheapest in-stock non-bundle wins), specs merge,
   sanity filters (price ৳100–20,00,000; median-outlier drop):
   ```
   python3 tools/build_data.py            # defaults: pcbandhu-data -> data/components.json
   python3 tools/build_data.py --input-dir DIR --output FILE
   ```
3. Sanity-check the printed summary (components/offers/dropped counts),
   spot-check a few cheapest prices against shop pages.
4. Deploy (below). Prices are cached 5 min at the edge; the service worker
   fetches fresh prices first and only falls back to cache offline.

Cron `pcbuilder-daily-price-update` runs daily ~11:53 Asia/Dhaka:
refresh 14 shops → `build_data.py` → tests → `deploy.py` → verify.
Report only on publish/fail.

**Price Updates section** (bottom nav → Updates, `?view=updates`): only
components whose price/stock changed, grouped by date, filter
komeche/bereche/stock + search. `build_data.py` automatically diffs the new
snapshot against the previous `data/components.json` and appends changes to
`data/price-history.json` (deduped, last 90 days) — the daily cron needs no
extra step. Backfill a past day:
`python3 tools/build_data.py --prev-file <old components.json> --history-date YYYY-MM-DD`

## Deploy

```
python3 tools/deploy.py
```
Uploads the static files and creates a production deployment on Vercel
project **`pcbuilder`** via the connector CLI (same pattern as BazarDam).
Prereqs (one-time, coordinator/user): Vercel project `pcbuilder` exists,
domain `pcbuilder.zerostudio.tech` attached to it, Cloudflare DNS CNAME
`pcbuilder` → Vercel target added. Alternative: drag-and-drop / `vercel --prod`
from this folder, or connect the GitHub repo for push-to-deploy.

## GitHub (user step)

Create repo **`lucifer100xx/PCBuilder`** (github.com/new — Muse cannot create
repos), then push this folder and optionally git-link it in Vercel so pushes
auto-deploy:
```
git init && git add -A && git commit -m "PC Builder v1"
git remote add origin https://github.com/lucifer100xx/PCBuilder.git
git push -u origin main
```

## Features

- Search English/Banglish/Bangla synonyms (graphics card = GPU, processor =
  CPU, memory = RAM, storage = SSD, casing, power supply, প্রসেসর…)
- Category chips, sort (cheapest / expensive / name / most shops), in-stock filter
- Component detail: multi-shop compare, warranty, checked date, shop link
- Custom build: 10 slots (HDD/GPU/cooler/monitor optional), choose component
  + shop offer per slot; compatibility (socket, DDR, form factor, PSU watt
  estimate = CPU+GPU TDP + 100W, recommended = load × 1.4 rounded to 50W)
- Cheapest-mix total vs best single-shop totals + savings
- Budget ready builds (৳40k/60k/80k/120k) computed from data, labelled আনুমানিক
- Share build via URL (`?view=build&build=cpu:<id>@<shop>,...`) + copy summary
- "Shop add করুন" customer request form (home): new shop / missing component /
  price correction -> Supabase `pcbuilder_requests` (insert-only RLS, no public
  read; admin views in Supabase Table Editor, see tools/requests.sql).
  Client spam guards: validation, honeypot, max 3 requests/device/day.
- localStorage persistence, PWA offline basics, SEO meta/OG/JSON-LD
