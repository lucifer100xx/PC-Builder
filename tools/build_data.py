#!/usr/bin/env python3
"""PC Builder data pipeline.

Merges per-shop scrape files  ~/workspace/pcbandhu-data/offers-*.json
into  data/components.json  (the schema the site loads).

Input tolerance: each offers file may be
  - a list of offer dicts, or
  - {"offers": [...]}, or {"components": [{..., "offers": [...]}]}
Offer fields accepted (first present wins):
  shop: shop / shop_name / store        price: price / current_price / sale_price
  regular_price: regular_price / mrp    stock: stock / in_stock / availability
  url: url / link / product_url         name: name / title / product_name
  category, model_key, brand, specs{...}, warranty, tray_box, bundle,
  checked_at / scraped_at / updated_at
Grouping: canonical key = category + normalised name token set (see
canonical_key; model_key alone was inconsistent across shops and split the
same product into duplicate cards). Variant tokens (capacity, wattage,
chipset/socket implied by model, DDR, Wi-Fi, RGB, OC, colour, CL, V1/V2)
are kept, so genuinely different variants never merge; tray/box offers of
the same model merge and stay labelled per offer.
Per shop per component the best STANDALONE offer and the best BUNDLE offer
both survive (a shop's bundle price must never be deduped away by its
standalone listing, and vice versa). Bundle evidence: raw bundle/is_bundle
flag, or clear seller wording in name/URL/note ("bundle with pc", "combo",
"price valid only with pc bundle", ...).
Sanity filters: price must be 100..2,000,000 BDT; standalone offers whose
price is <0.35x or >3x the standalone median (when >=4 standalone offers)
are dropped as likely scrape errors. Bundle/combo offers are exempt: their
price legitimately covers more (or less) than the single component.
Usage: python3 tools/build_data.py [--input-dir DIR] [--output FILE]

Price history: every run diffs the new components against the previous
data/components.json snapshot (or --prev-file) and appends price/stock
changes to data/price-history.json (newest first, deduped, last 90 days).
The daily cron therefore records "ajke dam komlo/barlo" automatically —
no extra step. Seed/backfill a past day with:
  --prev-file <old components.json> --history-date YYYY-MM-DD
"""
import argparse, glob, json, pathlib, re, statistics, sys
from datetime import datetime, timezone, timedelta
try:
    from zoneinfo import ZoneInfo
    DHAKA = ZoneInfo("Asia/Dhaka")
except Exception:  # pragma: no cover
    DHAKA = timezone(timedelta(hours=6))

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOPS = ["Star Tech", "Skyland", "PC House", "UltraTech", "Potaka IT",
         "Four Star IT", "PQS", "Onix", "Ryans", "Techland", "UCC",
         "Computer Source", "PCB Store", "Vibe Gaming"]
CATEGORIES = {"cpu", "gpu", "motherboard", "ram", "ssd", "psu", "case",
              "cooler", "monitor", "hdd"}
CATEGORY_ALIASES = {"processor": "cpu", "graphics-card": "gpu", "graphics": "gpu",
                    "mainboard": "motherboard", "memory": "ram", "storage": "ssd",
                    "power-supply": "psu", "casing": "case", "display": "monitor",
                    "hard-disk": "hdd", "hard-drive": "hdd"}
SPEC_KEYS = ["socket", "ddr", "form_factor", "wattage", "capacity", "chipset", "tdp", "length_mm", "gpu_clearance_mm", "cooler_height_mm", "max_cooler_height_mm", "cores", "threads", "vram", "interface"]


def first(d, *keys):
    for k in keys:
        if d.get(k) not in (None, ""):
            return d[k]
    return None


def norm_category(raw):
    c = re.sub(r"[^a-z]+", "-", str(raw or "").lower()).strip("-")
    c = CATEGORY_ALIASES.get(c, c)
    return c if c in CATEGORIES else None


def norm_name(name):
    s = re.sub(r"[^a-z0-9]+", " ", str(name or "").lower())
    s = re.sub(r"\b(with|for|the|and|new|original|official|warranty|bd|bangladesh)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")[:80]


# Filler / category-generic words that shops add or omit for the SAME product.
GENERIC_TOKENS = {"with", "for", "the", "and", "new", "original", "official",
                  "warranty", "bd", "bangladesh", "edition", "series"}
CATEGORY_FILLER = {
    "cpu": {"processor", "socket", "oem", "tray", "box", "graphics", "desktop",
            "am4", "am5", "lga1700", "lga1851", "lga1200", "gaming", "core",
            "cores", "thread", "threads", "fan", "included", "not", "bundle",
            "global", "rebox", "radeon", "rx", "vega", "gen", "coffee", "pc",
            "lake", "raptor", "alder", "rocket", "comet"},
    "gpu": {"graphics", "card", "geforce", "vga", "gpu",
            "gddr5", "gddr6", "gddr6x", "gddr7"},
    "motherboard": {"motherboard", "amd", "intel", "socket", "micro",
                    "am4", "am5", "lga1700", "lga1851", "lga1200",
                    "matx", "microatx", "atx"},
    "ram": {"desktop", "ram", "memory", "gaming", "heatsink"},
    "ssd": {"ssd", "nvme", "m2", "pcie", "internal", "desktop", "2280"},
    "hdd": {"hdd", "desktop", "internal", "inch", "sata", "surveillance", "enterprise"},
    "psu": {"power", "supply", "atx", "psu", "emachines",
            "semimodular", "nonmodular", "fullmodular"},
    "case": {"gaming", "casing", "case", "midtower", "mid", "tower",
             "chassis", "desktop", "mini"},
    "cooler": {"cpu", "cooler", "cooling", "air", "performance", "120mm"},
    "monitor": {"monitor", "display", "inch", "frameless", "gaming", "1ms", "rapid",
                "fhd", "qhd", "uhd", "ips", "va", "tn", "oled", "led"},
}


def canonical_tokens(name, category, brand=""):
    """Order-insensitive identity tokens for a product name.

    Normalises spelling variants (80+/80 Plus, semi-/non-/full-modular,
    micro-ATX/mATX, G.Skill/G-Skill, Value-Top, 1stPlayer, TUF Gaming)
    and drops filler words shops add/omit. Everything else — capacity,
    wattage, DDR, Wi-Fi, RGB, OC, colour, CL timing, V1/V2 — stays, so
    different variants keep different keys.
    """
    s = str(name or "").lower()
    s = s.replace("80+", "80plus").replace("80 plus", "80plus")
    s = re.sub(r"g[.\- ]skill", "gskill", s)
    s = re.sub(r"value[ \-]top", "valuetop", s)
    s = re.sub(r"1st[ ]?player", "1stplayer", s)
    s = re.sub(r"semi[ \-]modular", "semimodular", s)
    s = re.sub(r"non[ \-]modular", "nonmodular", s)
    s = re.sub(r"full[ \-]modular", "fullmodular", s)
    s = re.sub(r"micro[ \-]?atx", "matx", s)
    s = re.sub(r"m[ \-]atx", "matx", s)
    s = re.sub(r"gen[ ]?(\d)", r"gen\1", s)
    s = re.sub(r"tuf gaming", "tuf", s)
    s = re.sub(r"zotac gaming", "zotac", s)
    s = re.sub(r"wi[ \-]?fi[ ]?[56]e?\b", "wifi", s)
    s = re.sub(r"wifi[56]e\b", "wifi", s)
    s = s.replace("grey", "gray")
    if category == "cpu":
        s = re.sub(r"\b\d+[ \-]?(core|cores|thread|threads)\b", " ", s)
        s = re.sub(r"\bvega[ ]?\d+\b", " ", s)
        s = re.sub(r"\bradeon[ ]?\d+m\b", " ", s)
        s = re.sub(r"\b\d+(st|nd|rd|th)\b", " ", s)
    if category == "case":
        s = s.replace("power supply", "psu")
    if category == "hdd":
        s = re.sub(r"\b\d+[ ]?rpm\b", " ", s)
    filler = GENERIC_TOKENS | CATEGORY_FILLER.get(category, set())
    toks = set()
    for t in re.sub(r"[^a-z0-9]+", " ", s).split():
        if t in filler:
            continue
        if category == "gpu" and re.fullmatch(r"\d+g", t):
            t = t + "b"  # "8G" == "8GB"
        toks.add(t)
    if category == "psu":  # "ATLAS 650 650W" == "ATLAS 650W"
        toks = {t for t in toks if not (t.isdigit() and f"{t}w" in toks)}
    # Brand helps when a shop title omits it; no-op when already present.
    for t in re.sub(r"[^a-z0-9]+", " ", str(brand or "").lower()).split():
        if t not in filler:
            toks.add(t)
    return toks


def canonical_key(name, category, brand="", model_key="", specs=None):
    toks = canonical_tokens(name, category, brand)
    if len(toks) < 2:  # unusable title: fall back to the shop model_key
        toks = canonical_tokens(model_key, category, brand)
    # Spec fields fill variant tokens some titles omit (e.g. a B650M board
    # title without "DDR5"); they never remove a token a title states, so
    # DDR4 vs DDR5 / capacity / wattage variants stay separate.
    specs = specs if isinstance(specs, dict) else {}
    if category in ("motherboard", "ram") and specs.get("ddr"):
        toks.add(str(specs["ddr"]).lower())
    if category in ("ram", "ssd", "hdd", "gpu") and specs.get("capacity"):
        toks |= canonical_tokens(str(specs["capacity"]), category)
    if category == "psu" and specs.get("wattage"):
        m = re.search(r"\d+", str(specs["wattage"]))
        if m:
            toks.add(f"{m.group()}w")
    return (category, tuple(sorted(toks)))


SHOP_ALIASES = {"Onix Computers": "Onix", "Onix Computer": "Onix"}

def norm_stock_label(v):
    if isinstance(v, bool):
        return "in" if v else "out"
    if v is None:
        return "unknown"
    s = str(v).lower()
    if "pre" in s and "order" in s:
        return "preorder"
    if any(w in s for w in ("out", "unavailable", "sold")):
        return "out"
    if s in ("in", "in stock", "instock", "available", "yes", "true"):
        return "in"
    return "unknown"

def norm_tray(v):
    if isinstance(v, bool):
        return v
    return str(v or "").lower() in ("tray", "oem", "oem/tray", "true", "yes")


def to_price(v):
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str):
        digits = re.sub(r"[^0-9.]", "", v.replace(",", ""))
        try:
            return int(float(digits))
        except ValueError:
            return None
    return None


def iter_offers(payload):
    """Yield (component_hint_dict, offer_dict) from any supported shape."""
    if isinstance(payload, list):
        for item in payload:
            yield from iter_offers(item)
    elif isinstance(payload, dict):
        if isinstance(payload.get("offers"), list) and payload.get("name"):
            for offer in payload["offers"]:
                yield payload, offer
        elif isinstance(payload.get("offers"), list):
            for offer in payload["offers"]:
                yield {}, offer
        elif isinstance(payload.get("components"), list):
            for comp in payload["components"]:
                yield from iter_offers(comp)
        elif payload.get("price") is not None or payload.get("current_price") is not None:
            yield {}, payload


def offer_index(components):
    idx = {}
    for comp in components or []:
        for offer in comp.get("offers") or []:
            idx[(comp.get("id"), offer.get("shop"))] = (comp, offer)
    return idx


def diff_components(prev_components, new_components, date_str):
    """Price/stock changes between two snapshots. New or removed offers are
    skipped (a new shop would flood the feed); only same component+shop
    offers whose price or stock_label actually changed are recorded."""
    prev, new = offer_index(prev_components), offer_index(new_components)
    entries = []
    for key in sorted(set(prev) & set(new), key=lambda k: (str(k[0]), str(k[1]))):
        _, old = prev[key]
        comp, cur = new[key]
        if old.get("price") == cur.get("price") and \
                old.get("stock_label") == cur.get("stock_label"):
            continue
        change = (cur.get("price") or 0) - (old.get("price") or 0)
        entries.append({
            "date": date_str,
            "component_id": comp.get("id"),
            "name": comp.get("name"),
            "category": comp.get("category"),
            "shop": cur.get("shop"),
            "old_price": old.get("price"),
            "new_price": cur.get("price"),
            "change": change,
            "pct": round(change * 100.0 / old["price"], 1) if old.get("price") else None,
            "old_stock": old.get("stock_label"),
            "old_bundle": bool(old.get("bundle")), "new_bundle": bool(cur.get("bundle")),
            "new_stock": cur.get("stock_label"),
            "url": cur.get("url"),
        })
    # Biggest taka move first within the day (stock-only changes last).
    entries.sort(key=lambda e: -abs(e["change"] or 0))
    return entries


def update_price_history(prev_components, new_components, history_path, date_str):
    """Append today's diff to price-history.json. Returns new-entry count."""
    history = {"entries": []}
    if history_path.exists():
        try:
            history = json.loads(history_path.read_text())
        except Exception:
            history = {"entries": []}
    existing = history.get("entries") or []
    seen = {(e.get("date"), e.get("component_id"), e.get("shop"),
             e.get("old_price"), e.get("new_price"),
             e.get("old_stock"), e.get("new_stock")) for e in existing}
    fresh = [e for e in diff_components(prev_components, new_components, date_str)
             if (e["date"], e["component_id"], e["shop"], e["old_price"],
                 e["new_price"], e["old_stock"], e["new_stock"]) not in seen]
    cutoff = (datetime.strptime(date_str, "%Y-%m-%d") - timedelta(days=90)).strftime("%Y-%m-%d")
    merged = [e for e in fresh + existing if str(e.get("date") or "") >= cutoff]
    merged.sort(key=lambda e: (str(e.get("date")), abs(e.get("change") or 0)), reverse=True)
    history_path.parent.mkdir(parents=True, exist_ok=True)
    history_path.write_text(json.dumps(
        {"generated_at": datetime.now(DHAKA).isoformat(timespec="seconds"),
         "entries": merged[:2000]},
        ensure_ascii=False, separators=(",", ":")))
    return len(fresh)


BUNDLE_RE = re.compile(
    r"bundle\s*with\s*(a\s*)?pc|pc\s*bundle|with\s*pc\s*bundle|"
    r"only\s*with\s*(a\s*)?(full\s*)?pc|combo\s*(pc|offer|deal|pack)?\b|"
    r"component[- ]combo|bundle\s*offer", re.I)

def detect_bundle(raw, name):
    if first(raw, "bundle", "is_bundle"):
        return True
    hay = " ".join(str(first(raw, k) or "") for k in
                   ("url", "link", "product_url", "note", "notes", "terms"))
    return bool(BUNDLE_RE.search(str(name) + " " + hay))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input-dir", default=str(pathlib.Path.home() / "workspace/pcbandhu-data"))
    ap.add_argument("--output", default=str(ROOT / "data" / "components.json"))
    ap.add_argument("--prev-file", default=None,
                    help="previous components.json snapshot to diff against "
                         "(default: the existing --output file)")
    ap.add_argument("--history-date", default=None,
                    help="date for history entries (default: today, Asia/Dhaka)")
    args = ap.parse_args()

    files = sorted(glob.glob(str(pathlib.Path(args.input_dir) / "offers-*.json")))
    if not files:
        print(f"No offers-*.json in {args.input_dir}", file=sys.stderr)
        return 1

    groups = {}   # (category, model_key) -> component dict under construction
    stats = {"files": len(files), "raw": 0, "kept": 0, "dropped_price": 0,
             "dropped_category": 0, "dropped_outlier": 0, "deduped": 0}

    for path in files:
        try:
            payload = json.loads(pathlib.Path(path).read_text())
        except Exception as e:
            print(f"SKIP {path}: {e}", file=sys.stderr)
            continue
        for hint, raw in iter_offers(payload):
            stats["raw"] += 1
            merged = {**hint, **{k: v for k, v in raw.items() if v not in (None, "")}}
            category = norm_category(first(merged, "category", "cat", "type"))
            if not category:
                stats["dropped_category"] += 1
                continue
            price = to_price(first(raw, "price", "current_price", "sale_price"))
            if price is None or not (100 <= price <= 2_000_000):
                stats["dropped_price"] += 1
                continue
            name = first(merged, "name", "title", "product_name") or "Unknown"
            model_key = first(merged, "model_key", "model", "sku") or norm_name(name)
            key = canonical_key(name, category,
                                first(merged, "brand", "manufacturer") or "",
                                model_key,
                                merged.get("specs") if isinstance(merged.get("specs"), dict) else {})
            comp = groups.setdefault(key, {
                "id": f"{category}-{slug(model_key)}", "category": category,
                "name": name, "brand": first(merged, "brand", "manufacturer") or "",
                "specs": {}, "_offers": {}})
            # prefer the longest (most descriptive) name / first non-empty brand
            if len(str(name)) > len(comp["name"]):
                comp["name"] = name
            if not comp["brand"]:
                comp["brand"] = first(merged, "brand", "manufacturer") or ""
            specs = merged.get("specs") if isinstance(merged.get("specs"), dict) else {}
            for k in SPEC_KEYS:
                v = specs.get(k, merged.get(k))
                if k == "wattage" and v not in (None, ""):
                    m = re.search(r"\d+", str(v))
                    v = int(m.group()) if m else None
                if v not in (None, "") and k not in comp["specs"]:
                    comp["specs"][k] = v

            shop = SHOP_ALIASES.get(first(raw, "shop", "shop_name", "store") or "Unknown", first(raw, "shop", "shop_name", "store") or "Unknown")
            offer = {
                "shop": shop, "price": price,
                "regular_price": to_price(first(raw, "regular_price", "mrp", "old_price")),
                "stock": norm_stock_label(first(raw, "stock", "in_stock", "availability")) in ("in", "unknown"),
                "stock_label": norm_stock_label(first(raw, "stock", "in_stock", "availability")),
                "warranty": first(raw, "warranty"),
                "url": first(raw, "url", "link", "product_url"),
                "tray_box": norm_tray(first(raw, "tray_box", "tray")),
                "bundle": detect_bundle(raw, name),
                "checked_at": first(raw, "checked_at", "scraped_at", "updated_at"),
            }
            rank = (0 if offer["stock_label"] == "in" and not offer["bundle"]
                    else 1 if offer["stock"] and not offer["bundle"]
                    else 2 if offer["stock"] else 3, price)
            slot = (shop, offer["bundle"])  # keep standalone AND bundle per shop
            existing = comp["_offers"].get(slot)
            if existing is None:
                comp["_offers"][slot] = (rank, offer)
            else:
                stats["deduped"] += 1
                if rank < existing[0]:
                    comp["_offers"][slot] = (rank, offer)

    components = []
    for comp in groups.values():
        offers = [o for _, o in comp["_offers"].values()]
        standalone = [o for o in offers if not o["bundle"]]
        if len(standalone) >= 4:  # outlier sanity vs standalone median only
            median = statistics.median(o["price"] for o in standalone)
            sane = [o for o in offers
                    if o["bundle"] or 0.35 * median <= o["price"] <= 3 * median]
            stats["dropped_outlier"] += len(offers) - len(sane)
            offers = sane or offers
        # Confirmed in-stock first, then stock-unknown, bundle, out-of-stock.
        def offer_rank(o):
            if o["stock_label"] == "out":
                return 3
            if o["bundle"]:
                return 2
            return 0 if o["stock_label"] == "in" else 1
        offers.sort(key=lambda o: (offer_rank(o), o["price"]))
        stats["kept"] += len(offers)
        components.append({"id": comp["id"], "category": comp["category"],
                           "name": comp["name"], "brand": comp["brand"],
                           "specs": comp["specs"], "offers": offers})
    components.sort(key=lambda c: (c["category"], c["name"].lower()))

    out = {"generated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
           "shops": SHOPS, "components": components}
    out_path = pathlib.Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    # Price history: diff against the previous snapshot BEFORE overwriting it.
    prev_path = pathlib.Path(args.prev_file) if args.prev_file else out_path
    prev_components = []
    if prev_path.exists():
        try:
            prev_components = json.loads(prev_path.read_text()).get("components") or []
        except Exception as e:
            print(f"history: previous snapshot unreadable ({e}), skipping diff", file=sys.stderr)
    history_date = args.history_date or datetime.now(DHAKA).strftime("%Y-%m-%d")
    added = update_price_history(prev_components, components,
                                 out_path.parent / "price-history.json", history_date)
    print(f"price-history: +{added} change(s) for {history_date}")
    out_path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    # Chunked parts for deploy (single-file upload arg limit) + index.
    for old in out_path.parent.glob("part-*.json"):
        old.unlink()
    parts, chunk, size = [], [], 0
    for comp in components:
        blob = json.dumps(comp, ensure_ascii=False, separators=(",", ":"))
        if chunk and size + len(blob) > 50000:
            parts.append(chunk); chunk, size = [], 0
        chunk.append(comp); size += len(blob)
    if chunk:
        parts.append(chunk)
    names = []
    for i, part in enumerate(parts):
        name = f"part-{i}.json"; names.append(name)
        (out_path.parent / name).write_text(json.dumps(part, ensure_ascii=False, separators=(",", ":")))
    (out_path.parent / "index.json").write_text(json.dumps(
        {"generated_at": out["generated_at"], "shops": SHOPS, "parts": names},
        ensure_ascii=False, separators=(",", ":")))
    print(f"{stats} -> {len(components)} components, {stats['kept']} offers -> {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
