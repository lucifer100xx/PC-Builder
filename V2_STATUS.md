# PC Builder V2 — Price Intelligence review

Base: 4f90c9eebeacd9a7d98fa19780d0777e28155e0e. Original 1,554 components, 2,109 offers, 14 shops and price-history files retained byte-for-byte. Found 26 groups of duplicate identifiers; browser catalog generates distinct stable variant suffixes and refuses ambiguous legacy links.

## Verified
- Original 61 tests pass; new Price Intelligence assertions (stock/freshness, safe source URLs, price history, watch, filter, comparison, dimension check, bundle total, legacy variant safety) pass.
- DOM flow: loading original chunked data, search, exact-model image metadata, detail and price history, saving and setting target, side-by-side comparison, filters, building and named save, theme switching.
- Local headless Chromium at desktop 1440px and mobile 320px / 390px: Home, detail and Build had no horizontal overflow; search, save, filter, add component, saved build, and dark theme worked; no uncaught JS errors. Physical-device and hosted deployment pending.

## Important limits
- 4/1,554 components have confirmed licensed photographs in the catalog manifest, not full image coverage. Remaining placeholders are explicitly labelled; no copied or mismatched product photos. All four source URLs returned HTTP 200 image/jpeg; cached as attributed 500px-or-smaller WebP assets bundled locally. A batch approved-image importer is available.
- Changes-only history isn't a full daily price series; no fabricated past data. Old entries lack bundle flags; new entries capture them. Real background alerts need a durable server/push service; local targets currently evaluated when opened.
- Workload recommendations are estimates, not independently benchmarked. Clearance and power checks depend on available actual specs; verify incomplete fields.
- Existing static site plus Supabase request intake does not support a secure full owner CMS without dedicated backend/auth. Original owner request management and read-only catalog QA retained. No new scrape/deploy scheduler, production deploy or DNS changes.

## V2.1 — search and bundle discovery
- Search result featured card and seller rows now offer direct Add to Build. Search stays open, selected seller and component update immediately, and a confirmation toast and sticky build summary show the result. Existing slot replacement and known compatibility conflicts require confirmation.
- Visible PC Bundle Offers section and filter show seller-flagged conditional prices only; current snapshot has 10 listed offers (7 confirmed in stock, 3 stock unknown). Bundle prices are not standalone prices or eligible build totals; details and source shop links expose terms to verify. No new scraped data or invented savings.
- Responsive animations and added states respect reduced-motion preference. DOM tests cover featured quick add, persistence, bundle expansion and confirmed-stock filtering. 61 core tests, V2 logic assertions and DOM checks pass. Browser flows passed at 320/390/1440px before final compact toast and filter placement polish; deployed site remains unchanged.
