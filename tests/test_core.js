/* Plain Node tests: node tests/test_core.js
   Logic tests use synthetic fixtures; data tests check merged real data. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../js/core.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'components.json'), 'utf8'));
let n = 0;
const ok = (cond, msg) => { assert(cond, msg); n++; console.log('ok -', msg); };

ok(data.shops.length === 14 && data.shops.includes('Vibe Gaming'), '14 shops incl Vibe Gaming');
ok(data.components.length > 1000, `real components >1000 (got ${data.components.length})`);
const offers = data.components.flatMap(c => c.offers);
ok(offers.length > 1500, `real offers >1500 (got ${offers.length})`);
ok(new Set(offers.map(o => o.shop)).size === 14, 'all 14 shops have offers');
ok(offers.filter(o => o.shop === 'Vibe Gaming').length >= 30, 'Vibe Gaming offers present');
const r5600 = data.components.find(c => c.category === 'cpu' && /Ryzen 5 5600(?!G|X|GT)/.test(c.name));
ok(r5600 && C.cheapestOffer(r5600).shop === 'PC House' && C.cheapestPrice(r5600) === 12100,
  'Ryzen 5600 headline cheapest = PC House 12100 in-stock (PQS 11900 stock-unknown, no badge)');
ok(r5600.offers.some(o => o.shop === 'PQS' && o.price === 11900 && o.stock_label === 'unknown'),
  'Ryzen 5600 cheaper stock-unknown offer still in compare list');
// Duplicate-card merge: Antec G650 was 3 cards, now one card with all shops.
const g650 = data.components.filter(c => /antec g650/i.test(c.name));
ok(g650.length === 1 && ['Star Tech', 'Four Star IT', 'PC House'].every(sh =>
  g650[0].offers.some(o => o.shop === sh)), 'Antec G650 single card, all shops merged');
// Variant separation: Wi-Fi vs non-Wi-Fi board, Ti vs non-Ti GPU stay apart.
ok(data.components.filter(c => /B840M DS3H/i.test(c.name)).length === 2,
  'B840M DS3H WiFi vs non-WiFi separate cards');
ok(data.components.some(c => /RTX 5060 Ti Twin Edge OC/i.test(c.name)) &&
   data.components.some(c => /RTX 5060 Twin Edge 8GB/i.test(c.name)),
  'RTX 5060 Ti vs non-Ti separate cards');
ok(offers.every(o => o.price > 0 && o.url && o.checked_at), 'every offer price/url/checked_at');
ok(offers.filter(o => o.stock_label === 'out').every(o => o.stock === false), 'OOS labelled out');

const find = q => C.filterComponents(data.components, { query: q });
ok(find('graphics card').length >= 3 && find('graphics card').every(c => c.category === 'gpu'), '"graphics card" -> GPU');
ok(find('processor').some(c => c.category === 'cpu'), '"processor" -> CPU');
ok(find('memory').every(c => c.category === 'ram'), '"memory" -> RAM');
ok(find('power supply').every(c => c.category === 'psu'), '"power supply" -> PSU');
ok(find('casing').every(c => c.category === 'case'), '"casing" -> Case');
ok(find('ryzen 5600').length >= 1, 'multi-token AND search');
ok(find('প্রসেসর').some(c => c.category === 'cpu'), 'Bangla processor -> CPU');

const cpu = { id: 'cpu-x', category: 'cpu', name: 'CPU X', brand: 'AMD', specs: { socket: 'AM4', tdp: 65 },
  offers: [{ shop: 'A', price: 12000, stock: true }, { shop: 'B', price: 11000, stock: true, bundle: true },
           { shop: 'C', price: 9000, stock: false }] };
ok(C.cheapestOffer(cpu).shop === 'A', 'bundle/OOS never cheapest');
const sorted = C.sortOffers(cpu.offers);
ok(sorted[0].shop === 'A' && sorted[sorted.length - 1].stock === false, 'eligible first, OOS last');
ok(C.cheapestOffer({ offers: [{ shop: 'X', price: 100, stock: false }] }) === null, 'OOS-only no cheapest');
// Badge priority: cheaper stock-unknown must not beat confirmed in-stock.
const badge = { offers: [
  { shop: 'UnknownCheap', price: 9000, stock: true, stock_label: 'unknown' },
  { shop: 'InStock', price: 10000, stock: true, stock_label: 'in' },
  { shop: 'BundleCheap', price: 8000, stock: true, stock_label: 'in', bundle: true },
  { shop: 'OOSCheap', price: 7000, stock: false, stock_label: 'out' }] };
ok(C.cheapestOffer(badge).shop === 'InStock', 'badge prefers confirmed in-stock over cheaper unknown');
ok(C.sortOffers(badge.offers).map(o => o.shop).join(',') === 'InStock,UnknownCheap,BundleCheap,OOSCheap',
  'sort: in-stock, unknown, bundle, OOS');
ok(C.cheapestOffer({ offers: [{ shop: 'U', price: 5000, stock: true, stock_label: 'unknown' }] }).shop === 'U',
  'unknown-only still headline (no in-stock option)');
ok(C.buildTotals({ cpu: { component: { ...cpu, offers: badge.offers }, offer: null } }).cheapestMixTotal === 10000,
  'cheapest-mix uses in-stock badge price');

const board = { id: 'mb-x', category: 'motherboard', name: 'B550M', specs: { socket: 'AM4', ddr: 'DDR4', form_factor: 'Micro-ATX' },
  offers: [{ shop: 'A', price: 14000, stock: true }, { shop: 'B', price: 15000, stock: true }] };
const ram = { id: 'ram-x', category: 'ram', name: '16GB DDR4', specs: { ddr: 'DDR4' },
  offers: [{ shop: 'A', price: 12000, stock: true }] };
const gpu = { id: 'gpu-x', category: 'gpu', name: 'GPU X', specs: { tdp: 115 },
  offers: [{ shop: 'A', price: 40000, stock: true }] };
const psu = { id: 'psu-x', category: 'psu', name: '650W', specs: { wattage: 650 },
  offers: [{ shop: 'A', price: 6000, stock: true }] };
const pcCase = { id: 'case-x', category: 'case', name: 'Case', specs: { form_factor: 'ATX, Micro-ATX' },
  offers: [{ shop: 'A', price: 5000, stock: true }] };
const good = { cpu, motherboard: board, ram, gpu, psu, case: pcCase };
ok(C.checkCompatibility(good).ok, 'compatible build passes');
ok(!C.checkCompatibility({ ...good, motherboard: { ...board, specs: { socket: 'AM5', ddr: 'DDR5' } } }).ok,
  'socket/DDR mismatch fails');
const weak = C.checkCompatibility({ cpu: { specs: { tdp: 120 } }, gpu: { specs: { tdp: 200 } }, psu: { specs: { wattage: 350 } } });
ok(!weak.ok && weak.wattage.load === 420 && weak.wattage.recommended === 600, 'PSU watt math');

const sel = { cpu: { component: cpu, offer: cpu.offers[0] },
              motherboard: { component: board, offer: board.offers[1] } };
const t = C.buildTotals(sel);
ok(t.chosenTotal === 27000 && t.cheapestMixTotal === 26000, 'build totals math');
ok(t.bestSingle && t.bestSingle.shop === 'A' && t.bestSingle.total === 26000, 'best single shop');
ok(t.saveVsChosen === 1000, 'save vs chosen');

const ready = C.readyBuilds(data.components, [60000, 80000, 120000]);
const built = ready.filter(r => r.build);
ok(built.length >= 1, `ready builds computed (${built.length}/3 tiers)`);
for (const r of built) {
  ok(r.total <= r.budget, `ready build <= ${r.budget} (got ${r.total})`);
  ok(C.checkCompatibility(r.build).ok, `ready build ${r.budget} compatible`);
}

const byId = Object.fromEntries(data.components.map(c => [c.id, c]));
const enc = C.encodeBuild({ cpu: { component: r5600, offer: C.cheapestOffer(r5600) } });
const dec = C.decodeBuild(enc, byId);
ok(dec.cpu && dec.cpu.component.id === r5600.id && dec.cpu.offer.shop === 'PC House', 'share URL round-trip');
ok(Object.keys(C.decodeBuild('cpu:nope@X,garbage', byId)).length === 0, 'bad share ignored');
ok(C.formatTaka(11900) === '৳11,900', 'taka formatting');
// Customer request validation ("Shop add koro" form)
ok(C.validateRequest({type:'shop',shop_name:'Vibe Gaming',website:'vibegaming.com.bd'}).ok,
  'valid shop request, bare domain accepted');
ok(C.validateRequest({type:'shop',shop_name:'X',website:'vibegaming.com.bd'}).value.website === 'https://vibegaming.com.bd',
  'website normalised to https');
ok(!C.validateRequest({type:'shop',shop_name:'',website:'x.com'}).ok, 'shop request needs name');
ok(!C.validateRequest({type:'shop',shop_name:'Ab',website:'not a link'}).ok, 'bad website rejected');
ok(C.validateRequest({type:'component',component_name:'Ryzen 5 5600'}).ok, 'missing component request ok');
ok(!C.validateRequest({type:'price_correction',component_name:''}).ok, 'price correction needs component');
ok(C.validateRequest({type:'bogus',shop_name:'Ab',website:'ab.com.bd'}).value.type === 'shop',
  'unknown type falls back to shop');
// Price updates feed
const history = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'price-history.json'), 'utf8'));
ok(Array.isArray(history.entries) && history.entries.length >= 10, 'price history seeded (>=10 entries)');
ok(history.entries.every(e => e.date && e.name && e.shop && e.old_price > 0 && e.new_price > 0),
  'every history entry has date/name/shop/prices');
const i7 = history.entries.find(e => /i7-12700(?!K)/.test(e.name) && e.shop === 'Onix');
ok(i7 && i7.old_price === 33500 && i7.new_price === 29500 && i7.change === -4000,
  '23 Dec i7-12700 drop recorded 33500 -> 29500');
const drops23 = history.entries.filter(e => e.date === '2026-12-23' && e.change < 0);
ok(drops23.length === 8, `23 Dec exactly 8 price drops (got ${drops23.length})`);
const stock23 = history.entries.filter(e => e.date === '2026-12-23' && e.change === 0);
ok(stock23.length === 2 && stock23.every(e => e.old_stock === 'unknown' && e.new_stock === 'in'),
  '23 Dec 2 stock unknown->in changes');
const feed = [
  { date: '2026-12-23', name: 'Ryzen 5 5600', category: 'cpu', shop: 'Onix', old_price: 13000, new_price: 12000, change: -1000, pct: -7.7 },
  { date: '2026-12-23', name: 'RTX 5060', category: 'gpu', shop: 'Star Tech', old_price: 50000, new_price: 52000, change: 2000, pct: 4 },
  { date: '2026-12-22', name: 'RAM 16GB', category: 'ram', shop: 'Ryans', old_price: 6000, new_price: 6000, change: 0, pct: 0, old_stock: 'out', new_stock: 'in' },
];
ok(C.priceUpdateKind(feed[0]) === 'down' && C.priceUpdateKind(feed[1]) === 'up' &&
   C.priceUpdateKind(feed[2]) === 'stock', 'price update kinds down/up/stock');
ok(C.filterPriceUpdates(feed, { filter: 'down' }).length === 1, 'filter komeche only');
ok(C.filterPriceUpdates(feed, { filter: 'up' })[0].shop === 'Star Tech', 'filter bereche only');
ok(C.filterPriceUpdates(feed, { query: 'ryzen' }).length === 1, 'updates search by name');
ok(C.filterPriceUpdates(feed, { query: 'graphics card' }).length === 1, 'updates search synonym gpu');
const sum = C.latestPriceSummary(feed);
ok(sum.date === '2026-12-23' && sum.down === 1 && sum.up === 1 && sum.stock === 0, 'latest day summary');
const grouped = C.groupPriceUpdates(feed);
ok(grouped.length === 2 && grouped[0].date === '2026-12-23' &&
   grouped[0].entries[0].name === 'RTX 5060', 'grouped by date, biggest move first');
console.log(`\nAll ${n} tests passed.`);
