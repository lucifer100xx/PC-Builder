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

## V2 — Price Intelligence (review branch)

The cream + forest-green redesign keeps the original static Vercel architecture, request intake, 14-shop price data, PWA, existing saved builds and share URL format. No production deployment has been run by this change.

### New functionality
- Market overview based on the latest real snapshot, featured verified recent price drop (or a plainly labelled featured part), seller comparisons, date/source/stock freshness warnings.
- Responsive cards, mobile filter bottom sheet (brand, min/max), compact navigation, sticky selected-build total, smooth reduced-motion-aware transitions and persistent light/dark theme.
- Per-seller 7/30/90-day actual price observations and lowest recorded eligible observation, not fabricated continuous or all-time prices. Old diff feed did not track bundle flags; historical context is explicitly qualified.
- Device-local favorite parts and target price watch (checks on page load; no background push). Compare up to four component specs, preserving missing specification values. No unsupported benchmark scores.
- Named local builds, duplicate/load/delete, manual budget tracking, purpose-based estimated ready builds, print-to-PDF. Existing pure compatibility logic preserved; now checks GPU/case and cooler/case fit if dimensions exist. The catalog currently lacks many power/clearance fields; no guarantee of full compatibility.
- Exact-model approved product thumbnails on list/detail/build/compare, lazy loading, fallback, source and license attribution. The current repository did not contain product photo fields. Four exact-model licensed Wikimedia photographs are seeded as optimized local WebP thumbnails with original licenses and credits. Other components intentionally show labelled category placeholders until approved imagery is supplied. Do not confuse a category illustration with a product photo.
- Catalog normalization separates 26 existing duplicate ID groups at runtime. Old shared links resolve by unique seller when possible; ambiguous variants are not guessed. This avoids silently substituting a different model. Original raw catalog and price history remain untouched.
- PWA shell updated for new JS/CSS, missing raster icon references removed, data cache updated.

### Owner workflow
- `python tools/audit_catalog.py` generates a read-only coverage/staleness/duplicate QA report.
- Manage requests through the original Supabase table editor with existing RLS. No public admin interface, credentials or data access were added.
- To import images in bulk, obtain exact-model URLs and permission/license from approved sources. See `tools/import_product_images.py --help`; dry-run before `--write`. Independent `data/product-images.json` survives price refreshes; source/credit/license required for each entry.
- Price-history pipeline adds bundle flags on new observations and preserves new optional spec fields when scraper data provides them. Full daily history before the first recorded observation is not available.
- Run `node tests/test_core.js`, `node tests/test_intelligence.js`, and optional `node tests/test_dom.js` with jsdom 26. See V2_STATUS.md for test scope and release limitations.

### Before public launch
Expand exact-model approved photo coverage; collect reliable spec/benchmark and historical snapshots, complete true background price-alert delivery if desired, and configure owner-only admin/backend rather than exposing credentials. Verify the existing daily production scrape/deploy job uses this branch's source after review and test the hosted preview before merging main.

### V2.1 search & PC bundle offers
Search results can be added directly (with the specific eligible seller) without leaving search. The PC bundle discovery section, filter, and seller links distinguish conditional component prices from standalone prices; the former never enter estimated build totals. Check the seller for full PC purchase requirements and availability.

### V2.2 bundle offers + pictures (2026-12-29)
- `data/bundle-offers.json`: verified standalone bundle/combo listings
  (Techland "price valid only with PC bundle" CPUs, Onix component combos and
  combo PCs) merged with catalog bundle-flagged offers in the PC Bundle
  Offers section. Search `bundle` / `combo` / `বান্ডেল` surfaces them all;
  category filters no longer hide them. Bundle prices are never BEST/
  cheapest and never enter custom-build totals.
- `tools/build_data.py`: per shop, best standalone AND best bundle offer both
  survive dedupe; bundle evidence also detected from seller wording
  ("bundle with PC", "combo", ...) in name/URL/note; bundle offers are exempt
  from the standalone median-outlier filter. Daily cron must keep these rules
  or bundle offers disappear again.
- Pictures: exact-model only via `data/product-images.json` +
  `tools/import_product_images.py` (approved records, credit/source/license,
  lazy-load, category-icon fallback). Remote shop/manufacturer URLs are used
  so GitHub + live + cron stay consistent; local WebP copies remain for the
  original 14. Daily runs should add newly verified exact-model photos for
  popular components and never use a wrong-model/generic photo.

### V2.3 — Hardware Atelier + Smart Marketplace
- Two selectable design themes only: Hardware Atelier (default, graphite and warm neutral) and Smart Marketplace (orange commercial layout). Older light/dark settings migrate to Atelier. Desktop header navigation, mobile bottom navigation, photographic illustrative hero and clearer component cards, build workspace, budget and compare flows. The existing ledger of local saved builds, favourites, price targets, share links and price history is not reset.
- 10 original AI category illustrations and 2 original hero artworks. They are labelled illustrations, not model-identification imagery. Exact-model source previews use the existing seller listings; if unavailable or blocked, the category illustration appears instead.
- Product image manifest merges the public production site's already-existing 98 records with 75 new exact-model seller previews, 173 records total. New entries carry public source/title, seller, and image URL; source page and image share a hostname, title/model identity was checked, and the image returned an image content type during collection. They are seller-hosted previews, not a claim of a redistribution license. 34 existing deployed WebP images are retained locally; Creative Commons records retain attribution and licenses.
- Synced the public production snapshot of 2027-01-02 06:01 UTC into the repository before publishing the new UI, to prevent a fresh deploy from reverting prices to Dec 25. Same 1,554 model rows, 2,109 offers, 14 shops, 17 standalone bundle records, and all prior history entries; latest snapshot has 68 history observations. No additional price or stock data was invented.
- Daily refresh/deployment should start from the current main source, retain `css/designs.css`, hero/category WebP files, the merged manifest and local product images; never replace the manifest wholesale. Refreshing prices does not change the chosen theme.
