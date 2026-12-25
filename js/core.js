/* PC Builder — pure logic (browser + Node tests). No DOM here. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PCBCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORIES = [
    { id: 'cpu', label: 'CPU', bangla: 'প্রসেসর' },
    { id: 'gpu', label: 'GPU', bangla: 'গ্রাফিক্স কার্ড' },
    { id: 'motherboard', label: 'Motherboard', bangla: 'মাদারবোর্ড' },
    { id: 'ram', label: 'RAM', bangla: 'র‍্যাম' },
    { id: 'ssd', label: 'SSD', bangla: 'এসএসডি' },
    { id: 'psu', label: 'PSU', bangla: 'পাওয়ার সাপ্লাই' },
    { id: 'case', label: 'Case', bangla: 'কেসিং' },
    { id: 'cooler', label: 'Cooler', bangla: 'কুলার' },
    { id: 'monitor', label: 'Monitor', bangla: 'মনিটর' },
    { id: 'hdd', label: 'HDD', bangla: 'হার্ড ডিস্ক' },
  ];
  const SLOTS = ['cpu', 'motherboard', 'ram', 'gpu', 'ssd', 'psu', 'case', 'cooler', 'monitor', 'hdd'];
  const OPTIONAL_SLOTS = ['gpu', 'cooler', 'monitor', 'hdd'];

  // Banglish / English synonym groups -> canonical token(s)
  const SYNONYMS = {
    processor: 'cpu', procesor: 'cpu', প্রসেসর: 'cpu',
    graphics: 'gpu', graphic: 'gpu', গ্রাফিক্স: 'gpu', vga: 'gpu',
    mainboard: 'motherboard', mobo: 'motherboard', মাদারবোর্ড: 'motherboard',
    memory: 'ram', র‍্যাম: 'ram', রাম: 'ram',
    storage: 'ssd', nvme: 'ssd', এসএসডি: 'ssd',
    power: 'psu', পাওয়ার: 'psu',
    casing: 'case', কেসিং: 'case', chassis: 'case',
    display: 'monitor', মনিটর: 'monitor',
    fan: 'cooler', কুলার: 'cooler',
    harddisk: 'hdd', হার্ড: 'hdd',
  };
  // multi-word phrases checked before tokenising
  const PHRASES = [
    ['graphics card', 'gpu'], ['graphic card', 'gpu'], ['power supply', 'psu'],
    ['hard disk', 'hdd'], ['hard drive', 'hdd'], ['mother board', 'motherboard'],
  ];

  function normalizeQuery(q) {
    let s = ' ' + String(q || '').toLowerCase().trim() + ' ';
    for (const [phrase, canon] of PHRASES) s = s.split(phrase).join(' ' + canon + ' ');
    return s.trim().split(/\s+/).filter(Boolean).map(t => SYNONYMS[t] || t);
  }

  function searchText(c) {
    const specs = c.specs || {};
    return [c.name, c.brand, c.category, specs.socket, specs.ddr, specs.chipset,
      specs.capacity, specs.form_factor].filter(Boolean).join(' ').toLowerCase();
  }

  function matchesQuery(c, tokens) {
    if (!tokens.length) return true;
    const hay = searchText(c);
    const catIds = CATEGORIES.map(x => x.id);
    return tokens.every(t => catIds.includes(t) ? c.category === t : hay.includes(t));
  }

  function isEligible(o) { // can be "cheapest": not out of stock, not a bundle, sane price
    return o && o.stock !== false && o.stock !== 'out_of_stock' &&
      o.stock_label !== 'out' && !o.bundle &&
      typeof o.price === 'number' && o.price > 0;
  }
  function inStock(o) { // not out of stock (includes stock-unknown)
    return o && o.stock !== false && o.stock !== 'out_of_stock' && o.stock_label !== 'out';
  }
  function confirmedInStock(o) { // shop actually says in stock
    if (!inStock(o)) return false;
    return o.stock_label ? o.stock_label === 'in' : o.stock === true;
  }

  // Confirmed in-stock non-bundle first, then stock-unknown non-bundle,
  // then bundle, out-of-stock last. Bundle/OOS never cheapest.
  function sortOffers(offers) {
    const rank = o => (!inStock(o) ? 3 : o.bundle ? 2 : confirmedInStock(o) ? 0 : 1);
    return [...(offers || [])].sort((a, b) =>
      rank(a) - rank(b) || (a.price || Infinity) - (b.price || Infinity));
  }
  // Headline/BEST offer: cheapest CONFIRMED in-stock offer when one exists;
  // a cheaper stock-unknown offer stays visible in the compare list with its
  // honest label but does not take the badge. Falls back to cheapest
  // stock-unknown only when nothing is confirmed in stock.
  function cheapestOffer(c) {
    const eligible = (c.offers || []).filter(isEligible);
    if (!eligible.length) return null;
    const confirmed = eligible.filter(confirmedInStock);
    const pool = confirmed.length ? confirmed : eligible;
    return pool.reduce((m, o) => (o.price < m.price ? o : m));
  }
  function cheapestPrice(c) { const o = cheapestOffer(c); return o ? o.price : null; }

  function filterComponents(components, opts) {
    opts = opts || {};
    const tokens = normalizeQuery(opts.query || '');
    let out = components.filter(c =>
      (!opts.category || opts.category === 'all' || c.category === opts.category) &&
      (!opts.brand || c.brand === opts.brand) &&
      (!opts.inStockOnly || (c.offers || []).some(confirmedInStock)) &&
      matchesQuery(c, tokens));
    const sort = opts.sort || 'cheapest';
    const price = c => { const p = cheapestPrice(c); return p == null ? Infinity : p; };
    if (sort === 'cheapest') out.sort((a, b) => price(a) - price(b) || a.name.localeCompare(b.name));
    else if (sort === 'expensive') out.sort((a, b) => (price(b) === Infinity ? -1 : price(b)) - (price(a) === Infinity ? -1 : price(a)));
    else if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'shops') out.sort((a, b) => (b.offers || []).length - (a.offers || []).length);
    return out;
  }

  function specList(v) {
    if (Array.isArray(v)) return v.map(x => String(x).toLowerCase().trim());
    if (!v) return [];
    return String(v).split(/[,/]/).map(x => x.toLowerCase().trim()).filter(Boolean);
  }
  const norm = v => String(v || '').toLowerCase().replace(/[\s_-]/g, '');

  function estimateWattage(build) { // build: {slot: component}
    const cpuTdp = (build.cpu && build.cpu.specs && build.cpu.specs.tdp) || 65;
    const gpuTdp = (build.gpu && build.gpu.specs && build.gpu.specs.tdp) || 0;
    const load = cpuTdp + gpuTdp + 100; // board, drives, fans, USB
    const recommended = Math.ceil((load * 1.4) / 50) * 50; // 40% headroom, round to 50W
    return { cpuTdp, gpuTdp, load, recommended };
  }

  // Returns {ok, issues:[{level:'error'|'warn', msg}], wattage}
  function checkCompatibility(build) {
    const issues = [];
    const s = slot => (build[slot] && build[slot].specs) || {};
    if (build.cpu && build.motherboard && s('cpu').socket && s('motherboard').socket &&
        norm(s('cpu').socket) !== norm(s('motherboard').socket)) {
      issues.push({ level: 'error', msg: `CPU socket ${s('cpu').socket} ≠ motherboard socket ${s('motherboard').socket}` });
    }
    if (build.ram && build.motherboard && s('ram').ddr && s('motherboard').ddr &&
        norm(s('ram').ddr) !== norm(s('motherboard').ddr)) {
      issues.push({ level: 'error', msg: `RAM ${s('ram').ddr} ≠ motherboard ${s('motherboard').ddr} — মিলবে না` });
    }
    if (build.motherboard && build.case && s('motherboard').form_factor && s('case').form_factor) {
      const supported = specList(s('case').form_factor).map(norm);
      if (!supported.includes(norm(s('motherboard').form_factor))) {
        issues.push({ level: 'error', msg: `${s('motherboard').form_factor} motherboard এই case-এ বসবে না (case supports: ${s('case').form_factor})` });
      }
    }
    if (build.cooler && build.cpu && s('cooler').socket && s('cpu').socket) {
      const supported = specList(s('cooler').socket).map(norm);
      if (!supported.includes(norm(s('cpu').socket))) {
        issues.push({ level: 'warn', msg: `Cooler-এর socket list-এ ${s('cpu').socket} নেই — কেনার আগে যাচাই করুন` });
      }
    }
    if (build.gpu && build.case && Number(s('gpu').length_mm)>0 && Number(s('case').gpu_clearance_mm)>0 &&
      Number(s('gpu').length_mm)>Number(s('case').gpu_clearance_mm)) issues.push({level:'error',msg:'GPU length exceeds case clearance'});
    if (build.cooler && build.case && Number(s('cooler').cooler_height_mm)>0 && Number(s('case').max_cooler_height_mm)>0 &&
      Number(s('cooler').cooler_height_mm)>Number(s('case').max_cooler_height_mm)) issues.push({level:'error',msg:'CPU cooler exceeds case clearance'});
    const wattage = estimateWattage(build);
    if (build.psu && s('psu').wattage) {
      if (s('psu').wattage < wattage.load) {
        issues.push({ level: 'error', msg: `PSU ${s('psu').wattage}W কম — estimated load ~${wattage.load}W, recommended ${wattage.recommended}W+` });
      } else if (s('psu').wattage < wattage.recommended) {
        issues.push({ level: 'warn', msg: `PSU ${s('psu').wattage}W চলবে, তবে headroom কম — recommended ${wattage.recommended}W+ (load ~${wattage.load}W)` });
      }
    }
    if (!build.psu && (build.cpu || build.gpu)) {
      issues.push({ level: 'warn', msg: `PSU বেছে নিন — recommended ${wattage.recommended}W+ (estimated load ~${wattage.load}W)` });
    }
    return { ok: !issues.some(i => i.level === 'error'), issues, wattage };
  }

  // selection: {slot: {component, offer}} -> totals
  function buildTotals(selection) {
    const entries = Object.entries(selection).filter(([, v]) => v && v.component);
    let chosenTotal = 0, cheapestMixTotal = 0;
    const perShop = {}; // shop -> {total, count}
    for (const [, { component, offer }] of entries) {
      const chosen = offer && isEligible(offer) ? offer : cheapestOffer(component);
      if (chosen) chosenTotal += chosen.price;
      const cheap = cheapestOffer(component);
      if (cheap) cheapestMixTotal += cheap.price;
      const bestByShop = {};
      for (const o of (component.offers || []).filter(isEligible)) {
        if (!bestByShop[o.shop] || o.price < bestByShop[o.shop]) bestByShop[o.shop] = o.price;
      }
      for (const [shop, price] of Object.entries(bestByShop)) {
        perShop[shop] = perShop[shop] || { shop, total: 0, count: 0 };
        perShop[shop].total += price; perShop[shop].count += 1;
      }
    }
    const singleShop = Object.values(perShop)
      .filter(x => x.count === entries.length && entries.length > 0)
      .sort((a, b) => a.total - b.total);
    const bestSingle = singleShop[0] || null;
    return {
      count: entries.length, chosenTotal, cheapestMixTotal, singleShop, bestSingle,
      saveVsSingle: bestSingle ? bestSingle.total - cheapestMixTotal : null,
      saveVsChosen: chosenTotal - cheapestMixTotal,
    };
  }

  function sampleAcrossPrice(list, n) {
    const priced = list.filter(c => cheapestPrice(c) != null)
      .sort((a, b) => cheapestPrice(a) - cheapestPrice(b));
    if (priced.length <= n) return priced;
    const out = [], seen = new Set();
    for (let i = 0; i < n; i++) {
      const c = priced[Math.round(i * (priced.length - 1) / (n - 1))];
      if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
    }
    return out;
  }

  // Cheapest compatible set close to (but not over) each budget tier. Estimate only.
  function readyBuilds(components, tiers, options) {
    tiers = tiers || [40000, 60000, 80000, 120000];
    const byCat = {};
    for (const c of components) (byCat[c.category] = byCat[c.category] || []).push(c);
    return tiers.map(budget => {
      const needGpu = options?.purpose ? ['gaming','editing'].includes(options.purpose) : budget >= 60000;
      const pools = {
        cpu: sampleAcrossPrice(byCat.cpu || [], 10),
        motherboard: sampleAcrossPrice(byCat.motherboard || [], 10),
        ram: sampleAcrossPrice(byCat.ram || [], 6),
        gpu: needGpu ? sampleAcrossPrice(byCat.gpu || [], 10) : [null],
        ssd: sampleAcrossPrice(byCat.ssd || [], 5),
        psu: sampleAcrossPrice(byCat.psu || [], 6),
        case: sampleAcrossPrice(byCat.case || [], 5),
      };
      let best = null;
      const price = c => (c ? cheapestPrice(c) : 0);
      for (const cpu of pools.cpu) for (const motherboard of pools.motherboard) {
        if (cpu.specs && motherboard.specs && cpu.specs.socket && motherboard.specs.socket &&
            norm(cpu.specs.socket) !== norm(motherboard.specs.socket)) continue;
        for (const ram of pools.ram) {
          if (ram.specs && motherboard.specs && ram.specs.ddr && motherboard.specs.ddr &&
              norm(ram.specs.ddr) !== norm(motherboard.specs.ddr)) continue;
          const base = price(cpu) + price(motherboard) + price(ram);
          if (base > budget) continue;
          for (const gpu of pools.gpu) for (const ssd of pools.ssd) {
            const sub = base + price(gpu) + price(ssd);
            if (sub > budget) continue;
            for (const psu of pools.psu) {
              const watt = estimateWattage({ cpu, gpu });
              if (psu.specs && psu.specs.wattage && psu.specs.wattage < watt.recommended) continue;
              for (const pcCase of pools.case) {
                const total = sub + price(psu) + price(pcCase);
                if (total > budget) continue;
                const build = { cpu, motherboard, ram, ssd, psu, case: pcCase };
                if (gpu) build.gpu = gpu;
                if (!checkCompatibility(build).ok) continue;
                // prefer using more of the budget (better parts), tie-break cheaper
                if (!best || total > best.total) best = { budget, total, build };
              }
            }
          }
        }
      }
      return best || { budget, total: null, build: null };
    });
  }

  function encodeBuild(selection) {
    return Object.entries(selection).filter(([, v]) => v && v.component)
      .map(([slot, v]) => `${slot}:${v.component.id}@${encodeURIComponent(v.offer ? v.offer.shop : '')}`)
      .join(',');
  }
  function decodeBuild(str, byId, aliases) {
    const selection = {};
    for (const part of String(str || '').split(',').filter(Boolean)) {
      const m = part.match(/^(\w+):([^@]+)@?(.*)$/);
      if (!m || !SLOTS.includes(m[1])) continue;
      let shop='';try{shop=decodeURIComponent(m[3] || '')}catch{continue}
      let component = byId[m[2]];
      if (!component && aliases?.[m[2]]){const matches=aliases[m[2]].filter(c=>c.offers.some(o=>o.shop===shop));if(matches.length===1)component=matches[0];}
      if (!component || component.category !== m[1]) continue;
      const offer = (component.offers || []).find(o => o.shop === shop && isEligible(o)) || cheapestOffer(component);
      selection[m[1]] = { component, offer };
    }
    return selection;
  }

  // Customer request ("Shop add koro" / missing component / price fix).
  // Returns {ok, errors:[bangla msg], value:{...clean fields...}}.
  function validateRequest(input) {
    const v = input || {};
    const clean = (s, max) => String(s || '').trim().slice(0, max);
    const type = ['shop', 'component', 'price_correction'].includes(v.type) ? v.type : 'shop';
    const value = {
      type,
      shop_name: clean(v.shop_name, 80) || null,
      website: clean(v.website, 200) || null,
      component_name: clean(v.component_name, 160) || null,
      note: clean(v.note, 500) || null,
      contact: clean(v.contact, 80) || null,
    };
    const errors = [];
    if (type === 'shop') {
      if (!value.shop_name || value.shop_name.length < 2) errors.push('দোকানের নাম লিখুন।');
      if (!value.website) errors.push('দোকানের website / Facebook page-এর link দিন।');
    } else if (!value.component_name || value.component_name.length < 2) {
      errors.push('Component-এর নাম লিখুন।');
    }
    if (value.website) {
      const host = value.website.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) {
        errors.push('Website linkটা ঠিক মনে হচ্ছে না — যেমন: shopname.com.bd');
      } else if (!/^https?:\/\//i.test(value.website)) {
        value.website = 'https://' + value.website;
      }
    }
    return { ok: errors.length === 0, errors, value };
  }

  // ---- price updates (data/price-history.json entries) ----
  // entry: {date, component_id, name, category, shop, old_price, new_price,
  //         change, pct, old_stock, new_stock, url}
  function priceUpdateKind(e) {
    if ((e.change || 0) < 0) return 'down';
    if ((e.change || 0) > 0) return 'up';
    return 'stock';
  }
  function filterPriceUpdates(entries, opts) {
    opts = opts || {};
    const filter = opts.filter || 'all'; // all | down | up | stock
    const tokens = normalizeQuery(opts.query || '');
    return (entries || []).filter(e => {
      if (filter !== 'all' && priceUpdateKind(e) !== filter) return false;
      if (!tokens.length) return true;
      const hay = [e.name, e.shop, e.category].filter(Boolean).join(' ').toLowerCase();
      const catIds = CATEGORIES.map(x => x.id);
      return tokens.every(t => catIds.includes(t) ? e.category === t : hay.includes(t));
    });
  }
  // {date, down, up, stock, total} for the most recent day in the feed.
  function latestPriceSummary(entries) {
    const list = entries || [];
    if (!list.length) return null;
    const date = list.reduce((m, e) => (e.date > m ? e.date : m), list[0].date);
    const day = list.filter(e => e.date === date);
    return { date, total: day.length,
      down: day.filter(e => priceUpdateKind(e) === 'down').length,
      up: day.filter(e => priceUpdateKind(e) === 'up').length,
      stock: day.filter(e => priceUpdateKind(e) === 'stock').length };
  }
  // [{date, entries}] newest day first, biggest taka move first within a day.
  function groupPriceUpdates(entries) {
    const byDate = {};
    for (const e of entries || []) (byDate[e.date] = byDate[e.date] || []).push(e);
    return Object.keys(byDate).sort().reverse().map(date => ({
      date,
      entries: byDate[date].slice().sort((a, b) =>
        Math.abs(b.change || 0) - Math.abs(a.change || 0)),
    }));
  }

  function formatTaka(n) {
    if (n == null || isNaN(n)) return '—';
    return '৳' + Math.round(n).toLocaleString('en-IN');
  }

  return { CATEGORIES, SLOTS, OPTIONAL_SLOTS, normalizeQuery, matchesQuery, isEligible, inStock, confirmedInStock,
    sortOffers, cheapestOffer, cheapestPrice, filterComponents, estimateWattage,
    checkCompatibility, buildTotals, readyBuilds, encodeBuild, decodeBuild, formatTaka,
    validateRequest, priceUpdateKind, filterPriceUpdates, latestPriceSummary,
    groupPriceUpdates };
});
