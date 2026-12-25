/* PC Builder — UI. Data: data/components.json (see README for schema). */
'use strict';
const C = window.PCBCore;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const taka = C.formatTaka;
const PAGE = 48;

/* Own illustrated line icons per category (no copied images). */
const ICONS = {
  cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/><path d="M9.5 6.5V3M12 6.5V3M14.5 6.5V3M9.5 21v-3.5M12 21v-3.5M14.5 21v-3.5M6.5 9.5H3M6.5 12H3M6.5 14.5H3M21 9.5h-3.5M21 12h-3.5M21 14.5h-3.5"/>',
  gpu: '<rect x="3" y="8" width="18" height="8" rx="2"/><circle cx="9" cy="12" r="2.4"/><path d="M15 10.5h3.5M15 13.5h3.5M6 16v2.5M18 16v2.5"/>',
  motherboard: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="7" y="7" width="5" height="5"/><path d="M15 7h2M15 10.5h2M7 16h10M7 13.5h4"/>',
  ram: '<rect x="3" y="8" width="18" height="7" rx="1.5"/><path d="M6.5 8v7M10.5 8v7M14.5 8v7M18 8v7M5 18.5h2M9 18.5h2M13 18.5h2M17 18.5h2"/>',
  ssd: '<rect x="5" y="6" width="14" height="12" rx="2"/><rect x="8" y="9" width="5" height="6" rx="1"/><path d="M15.5 10h1.5M15.5 14h1.5"/>',
  psu: '<rect x="4" y="6" width="16" height="12" rx="2"/><circle cx="12" cy="12" r="3.2"/><path d="M12 8.8v6.4M8.8 12h6.4"/>',
  case: '<rect x="7" y="3.5" width="10" height="17" rx="2"/><circle cx="12" cy="8" r="1.6"/><path d="M10 14.5h4M10 17.5h4"/>',
  cooler: '<circle cx="12" cy="12" r="3"/><path d="M12 9V4.5M14.6 10.5l3.9-2.2M14.6 13.5l3.9 2.2M12 15v4.5M9.4 13.5l-3.9 2.2M9.4 10.5L5.5 8.3"/>',
  monitor: '<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M12 16.5V20M8.5 20h7"/>',
  hdd: '<rect x="4" y="6" width="16" height="12" rx="2"/><circle cx="10.5" cy="12" r="3.4"/><path d="M16.5 8.5 12 11"/>',
};
const icon = cat => `<span class="iconbox" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[cat] || ICONS.cpu}</svg></span>`;
const catLabel = id => (C.CATEGORIES.find(c => c.id === id) || {}).label || id;

const state = {
  data: null, byId: {}, category: 'cpu', query: '', sort: 'shops',
  inStockOnly: false, shown: PAGE, selection: {}, pickerSlot: null, pickerShown: PAGE,
  lastView: 'home', priceUpdates: [], updatesFilter: 'all', updatesQuery: '',
};

/* ---------- build persistence / share ---------- */
function saveBuild() {
  try { localStorage.setItem('pcbuilder-build', C.encodeBuild(state.selection)); } catch (e) { /* private mode */ }
}
function loadBuild() {
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('build');
  let encoded = fromUrl;
  if (!encoded) { try { encoded = localStorage.getItem('pcbuilder-build'); } catch (e) { /* ignore */ } }
  if (encoded) state.selection = C.decodeBuild(encoded, state.byId);
  if (params.get('q')) { state.query = params.get('q'); $('#search').value = state.query; state.category = 'all'; }
}
function buildComponents() {
  const out = {};
  for (const [slot, v] of Object.entries(state.selection)) out[slot] = v.component;
  return out;
}
function addToBuild(component, offer) {
  const slot = component.category;
  if (!C.SLOTS.includes(slot)) return;
  state.selection[slot] = { component, offer: offer || C.cheapestOffer(component) };
  saveBuild(); renderBuildSummary(); renderBuild();
}

/* ---------- offer rows (design card) ---------- */
function offerRow(o, component, isBest, detailed) {
  const stock = C.inStock(o);
  const badges = [
    isBest ? '<span class="best-tag">BEST</span>' : '',
    o.tray_box ? '<span class="badge warn">Tray</span>' : '',
    o.bundle ? '<span class="badge warn">Bundle</span>' : '',
  ].join('');
  const regular = o.regular_price && o.regular_price > o.price
    ? `<s>${taka(o.regular_price)}</s>` : '';
  const meta = detailed ? `<div class="offer-meta">
      ${o.warranty ? `<span>Warranty: ${esc(o.warranty)}</span>` : ''}
      ${o.checked_at ? `<span>Checked: ${esc(String(o.checked_at).slice(0, 10))}</span>` : ''}
      ${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener nofollow">দোকানে দেখুন ↗</a>` : ''}
    </div>` : '';
  return `<div class="offer ${isBest ? 'best' : ''} ${stock ? '' : 'oos'}">
      <span class="stock-dot ${stock ? '' : 'out'}"></span>
      <span class="shop">${esc(o.shop)}${badges}</span>
      <span class="stock">${o.stock_label === 'unknown' ? 'Stock যাচাই করুন' : o.stock_label === 'preorder' ? 'Pre-order' : stock ? 'In stock' : 'Out of stock'}</span>
      <span class="price">${regular}${taka(o.price)}</span>
      ${detailed && stock ? `<button class="add-btn" data-add="${esc(component.id)}" data-shop="${esc(o.shop)}">Build-এ নিন</button>` : ''}
    </div>${meta}`;
}
function offersHtml(component, limit, detailed) {
  const sorted = C.sortOffers(component.offers);
  const best = C.cheapestOffer(component);
  return `<div class="offers">${sorted.slice(0, limit).map(o =>
    offerRow(o, component, best && o === best, detailed)).join('')}</div>`;
}
function specLine(c) {
  const s = c.specs || {};
  return [s.capacity, s.socket, s.ddr, s.chipset, s.form_factor,
    s.wattage ? s.wattage + 'W' : '']
    .filter(Boolean).join(' · ') || catLabel(c.category);
}
function featuredCard(c) {
  const cheap = C.cheapestPrice(c);
  return `<article class="card featured">
    <div class="comp-head">${icon(c.category)}
      <div>
        <h2 class="comp-name">${esc(c.name)}</h2>
        <p class="comp-sub">${esc(specLine(c))}</p>
        ${cheap != null
          ? `<span class="cheapest-pill">Cheapest ${taka(cheap)}</span>`
          : '<span class="cheapest-pill none">In stock নেই</span>'}
      </div>
    </div>
    ${offersHtml(c, 5, false)}
    <div style="text-align:center;margin-top:10px"><button class="link-btn" data-detail="${esc(c.id)}">সব দোকানের দাম দেখুন (${(c.offers || []).length}টি) →</button></div>
  </article>`;
}
function miniCard(c) {
  const cheap = C.cheapestOffer(c);
  const inStockShops = (c.offers || []).filter(o => C.confirmedInStock(o)).length;
  return `<button class="card mini" data-detail="${esc(c.id)}">
    <span class="comp-head">${icon(c.category)}
      <span><span class="comp-name">${esc(c.name)}</span>
      <span class="comp-sub" style="display:block">${esc(specLine(c))}</span></span>
    </span>
    <span class="mini-foot">
      ${cheap ? `<span class="cheapest-pill" style="margin:0">Cheapest ${taka(cheap.price)}</span>`
              : '<span class="cheapest-pill none" style="margin:0">In stock নেই</span>'}
      <span class="shops">${inStockShops}/${(c.offers || []).length} দোকানে আছে</span>
    </span></button>`;
}

/* ---------- home ---------- */
function currentList() {
  return C.filterComponents(state.data.components, {
    category: state.category, query: state.query,
    sort: state.sort, inStockOnly: state.inStockOnly,
  });
}
function renderChips() {
  const cats = [{ id: 'all', label: 'All' }, ...C.CATEGORIES];
  $('#chips').innerHTML = cats.map(c =>
    `<button class="chip ${state.category === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('');
}
function renderHome() {
  renderChips();
  const list = currentList();
  const totalOffers = state.data.components.reduce((n, c) => n + (c.offers || []).length, 0);
  const updated = state.data.generated_at ? String(state.data.generated_at).slice(0, 10) : '';
  $('#counts').textContent =
    `${state.data.components.length.toLocaleString('en-IN')} components · ${state.data.shops.length} shops · ` +
    `${totalOffers.toLocaleString('en-IN')} prices${updated ? ' · updated ' + updated : ''}`;
  const featured = list.find(c => C.cheapestOffer(c)) || list[0];
  $('#featured').innerHTML = featured ? featuredCard(featured) : '';
  $('#list-title').textContent = state.query
    ? `“${state.query}” — ${list.length}টি পাওয়া গেছে`
    : (state.category === 'all' ? 'সব Components' : catLabel(state.category));
  const rest = list.filter(c => c !== featured);
  $('#list').innerHTML = rest.slice(0, state.shown).map(miniCard).join('');
  $('#list-empty').hidden = list.length > 0;
  const more = $('#load-more');
  more.hidden = rest.length <= state.shown;
  more.textContent = `আরো দেখুন (${rest.length - state.shown}টি বাকি)`;
  renderBuildSummary();
}
function renderReadyBuilds() {
  const tiers = C.readyBuilds(state.data.components);
  $('#ready-builds').innerHTML = tiers.map(t => {
    if (!t.build) return `<div class="card ready"><div class="budget">${taka(t.budget)} BUDGET</div>
      <p class="muted">এই budget-এ compatible set পাওয়া যায়নি।</p></div>`;
    const rows = Object.entries(t.build).map(([slot, c]) =>
      `<li><span>${catLabel(slot)}:</span> ${esc(c.name)} — ${taka(C.cheapestPrice(c))}</li>`).join('');
    const sel = {};
    for (const [slot, c] of Object.entries(t.build)) sel[slot] = { component: c, offer: C.cheapestOffer(c) };
    return `<div class="card ready">
      <div class="budget">${taka(t.budget)} BUDGET · আনুমানিক</div>
      <div class="total">${taka(t.total)}</div>
      <ul>${rows}</ul>
      <button class="btn black" data-ready="${esc(C.encodeBuild(sel))}">এই build-টা নিন</button>
    </div>`;
  }).join('');
}

/* ---------- build summary + build view ---------- */
function compatPill() {
  const comps = buildComponents();
  if (!Object.keys(comps).length) return { cls: '', text: 'Compatibility —' };
  const r = C.checkCompatibility(comps);
  if (!r.ok) return { cls: 'bad', text: 'Compatibility ✕ মিলছে না' };
  if (r.issues.length) return { cls: 'warn', text: 'Compatibility ⚠ যাচাই করুন' };
  return { cls: '', text: 'Compatibility OK' };
}
function renderBuildSummary() {
  const t = C.buildTotals(state.selection);
  const pill = compatPill();
  $('#build-summary').innerHTML = `<div class="build-card">
    <div class="row"><h2>Your Build</h2><span class="total">${taka(t.cheapestMixTotal)}</span></div>
    <p class="sub">${t.count} component${t.count === 1 ? '' : 's'} · cheapest mix</p>
    <div class="row">
      <span class="compat-pill ${pill.cls}">${pill.text}</span>
      <button class="btn outline-light" data-goto="build">View Build</button>
    </div></div>`;
}
function renderBuild() {
  $('#build-slots').innerHTML = C.SLOTS.map(slot => {
    const sel = state.selection[slot];
    const optional = C.OPTIONAL_SLOTS.includes(slot) ? ' (optional)' : '';
    if (!sel) return `<div class="card slot">${icon(slot)}
      <div class="slot-main"><div class="slot-label">${catLabel(slot)}${optional}</div>
      <p class="slot-empty">এখনো বেছে নেওয়া হয়নি</p></div>
      <button class="btn black" data-pick="${slot}">+ যোগ করুন</button></div>`;
    const offers = C.sortOffers(sel.component.offers);
    const opts = offers.map(o =>
      `<option value="${esc(o.shop)}" ${sel.offer && o.shop === sel.offer.shop ? 'selected' : ''}
        ${C.inStock(o) ? '' : 'disabled'}>${esc(o.shop)} — ${taka(o.price)}${o.tray_box ? ' (Tray)' : ''}${o.bundle ? ' (Bundle)' : ''}${C.inStock(o) ? '' : ' (Out of stock)'}</option>`).join('');
    return `<div class="card slot">${icon(slot)}
      <div class="slot-main"><div class="slot-label">${catLabel(slot)}${optional}</div>
        <div class="slot-name" title="${esc(sel.component.name)}">${esc(sel.component.name)}</div>
        <select data-offer="${slot}" aria-label="দোকান বেছে নিন">${opts}</select></div>
      <div class="slot-actions"><span class="price">${taka(sel.offer ? sel.offer.price : null)}</span>
        <button class="link-btn" data-pick="${slot}">বদলান</button>
        <button class="link-btn" data-remove="${slot}">বাদ দিন</button></div></div>`;
  }).join('');

  const comps = buildComponents();
  const compat = C.checkCompatibility(comps);
  const w = compat.wattage;
  $('#build-compat').innerHTML = `<div class="card compat-box">
    ${Object.keys(comps).length === 0
      ? '<span class="muted">Component যোগ করলে compatibility এখানে দেখা যাবে।</span>'
      : compat.ok && !compat.issues.length
        ? '<span class="ok">✓ Compatibility OK</span> — সব মিলেছে।'
        : compat.issues.map(i =>
            `<div class="${i.level === 'error' ? 'err' : 'warn'}">${i.level === 'error' ? '✕' : '⚠'} ${esc(i.msg)}</div>`).join('')}
    <div class="muted">Estimated load ~${w.load}W (CPU ${w.cpuTdp}W + GPU ${w.gpuTdp}W + বাকি 100W) · Recommended PSU ${w.recommended}W+</div>
  </div>`;

  const t = C.buildTotals(state.selection);
  const singleRows = t.singleShop.slice(0, 5).map(s =>
    `<tr><td>শুধু ${esc(s.shop)} থেকে সব</td><td>${taka(s.total)}</td></tr>`).join('');
  $('#build-totals').innerHTML = t.count ? `<div class="card totals"><table>
    <tr><td>আপনার বেছে নেওয়া দোকান অনুযায়ী</td><td>${taka(t.chosenTotal)}</td></tr>
    <tr><td><strong>Cheapest mix</strong> (প্রতিটা সবচেয়ে সস্তা দোকান থেকে)</td><td>${taka(t.cheapestMixTotal)}</td></tr>
    ${singleRows || '<tr><td class="muted">কোনো এক দোকানে সবগুলো নেই</td><td>—</td></tr>'}
    ${t.saveVsSingle != null && t.saveVsSingle > 0
      ? `<tr><td class="save">এক দোকানের চেয়ে সাশ্রয়</td><td class="save">${taka(t.saveVsSingle)}</td></tr>` : ''}
    ${t.saveVsChosen > 0
      ? `<tr><td class="save">Cheapest mix নিলে আরো সাশ্রয়</td><td class="save">${taka(t.saveVsChosen)}</td></tr>` : ''}
  </table></div>` : '';
}

/* ---------- detail / compare ---------- */
function showDetail(id) {
  const c = state.byId[id];
  if (!c) return;
  const cheap = C.cheapestPrice(c);
  $('#detail-body').innerHTML = `<article class="card featured" style="margin-top:14px">
    <div class="comp-head">${icon(c.category)}
      <div><h2 class="comp-name">${esc(c.name)}</h2>
      <p class="comp-sub">${esc(catLabel(c.category))} · ${esc(specLine(c))}</p>
      ${cheap != null ? `<span class="cheapest-pill">Cheapest ${taka(cheap)}</span>`
                      : '<span class="cheapest-pill none">In stock নেই</span>'}</div>
    </div>
    ${offersHtml(c, Infinity, true)}
    <p class="fineprint">সাজানো: confirmed in-stock সস্তা আগে (BEST badge), তারপর stock-যাচাই-বাকি, out-of-stock সবার শেষে। Tray মানে box/cooler ছাড়া processor — warranty যাচাই করুন।</p>
  </article>`;
  switchView('detail');
}
function renderCompare(q) {
  const list = C.filterComponents(state.data.components, { query: q || '', sort: 'cheapest' });
  $('#compare-results').innerHTML = list.slice(0, PAGE).map(miniCard).join('') ||
    '<p class="empty">কিছু পাওয়া যায়নি।</p>';
}

/* ---------- price updates ---------- */
const stockLabel = s => s === 'in' ? 'In stock' : s === 'out' ? 'Out of stock'
  : s === 'preorder' ? 'Pre-order' : 'Stock যাচাই করুন';
function updateRow(e) {
  const kind = C.priceUpdateKind(e);
  const badge = kind === 'down'
    ? `<span class="upd-badge down">▼ ${taka(Math.abs(e.change))} কমেছে${e.pct != null ? ` (${Math.abs(e.pct)}%)` : ''}</span>`
    : kind === 'up'
    ? `<span class="upd-badge up">▲ ${taka(Math.abs(e.change))} বেড়েছে${e.pct != null ? ` (${Math.abs(e.pct)}%)` : ''}</span>`
    : `<span class="upd-badge stock">${stockLabel(e.old_stock)} → ${stockLabel(e.new_stock)}</span>`;
  const stockNote = kind !== 'stock' && e.old_stock !== e.new_stock
    ? `<span class="upd-stock">${stockLabel(e.old_stock)} → ${stockLabel(e.new_stock)}</span>` : '';
  const name = state.byId[e.component_id]
    ? `<button class="upd-name" data-detail="${esc(e.component_id)}">${esc(e.name)}</button>`
    : `<span class="upd-name">${esc(e.name)}</span>`;
  return `<div class="card upd-row">${icon(e.category)}
    <div class="upd-main">${name}
      <div class="upd-sub">${esc(e.shop)} · ${esc(catLabel(e.category))}${stockNote}</div>
      <div class="upd-prices"><s>${taka(e.old_price)}</s> <span aria-hidden="true">→</span> <strong>${taka(e.new_price)}</strong></div>
    </div>
    <div class="upd-side">${badge}</div></div>`;
}
function renderUpdates() {
  const summary = C.latestPriceSummary(state.priceUpdates);
  $('#updates-summary').textContent = summary
    ? `${summary.date} · ${summary.down}টির দাম কমেছে · ${summary.up}টির বেড়েছে · ${summary.stock}টির stock বদলেছে`
    : 'এখনো কোনো দাম পরিবর্তন record হয়নি।';
  const filtered = C.filterPriceUpdates(state.priceUpdates,
    { filter: state.updatesFilter, query: state.updatesQuery });
  const groups = C.groupPriceUpdates(filtered);
  $('#updates-list').innerHTML = groups.length
    ? groups.map(g => `<h3 class="upd-date">${esc(g.date)} <span class="hint">${g.entries.length}টি পরিবর্তন</span></h3>
        ${g.entries.map(updateRow).join('')}`).join('')
    : '<p class="empty">এই filter-এ কোনো পরিবর্তন নেই।</p>';
}

/* ---------- picker ---------- */
function openPicker(slot) {
  state.pickerSlot = slot; state.pickerShown = PAGE;
  $('#picker-title').textContent = `${catLabel(slot)} বেছে নিন`;
  $('#picker-search').value = '';
  $('#picker').hidden = false;
  renderPicker();
  $('#picker-search').focus();
}
function renderPicker() {
  const q = $('#picker-search').value;
  const list = C.filterComponents(state.data.components,
    { category: state.pickerSlot, query: q, sort: 'cheapest' });
  $('#picker-list').innerHTML = list.slice(0, state.pickerShown).map(c => {
    const cheap = C.cheapestOffer(c);
    return `<button class="pick-row" data-pick-id="${esc(c.id)}">
      <span><span class="nm">${esc(c.name)}</span>
      <span class="sb" style="display:block">${esc(specLine(c))}</span></span>
      <span class="pr">${cheap ? taka(cheap.price) : 'In stock নেই'}
      ${cheap ? `<small>${esc(cheap.shop)}</small>` : ''}</span></button>`;
  }).join('') || '<p class="empty">কিছু পাওয়া যায়নি।</p>';
  const more = $('#picker-more');
  more.hidden = list.length <= state.pickerShown;
  more.textContent = `আরো দেখুন (${list.length - state.pickerShown}টি বাকি)`;
}

/* ---------- navigation ---------- */
function switchView(name) {
  if (name !== 'detail') state.lastView = name;
  for (const v of ['home', 'build', 'compare', 'updates', 'profile', 'detail']) {
    $('#view-' + v).hidden = v !== name;
  }
  document.querySelectorAll('.bottomnav button').forEach(b =>
    b.classList.toggle('active', b.dataset.view === (name === 'detail' ? state.lastView : name)));
  window.scrollTo({ top: 0 });
  if (name === 'build') renderBuild();
  if (name === 'compare') renderCompare($('#compare-search').value);
  if (name === 'updates') renderUpdates();
}

/* ---------- share ---------- */
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  $('#share-msg').textContent = msg;
}
function summaryText() {
  const t = C.buildTotals(state.selection);
  const lines = ['আমার PC Build — PC Builder (pcbuilder.zerostudio.tech)'];
  for (const slot of C.SLOTS) {
    const sel = state.selection[slot];
    if (sel) lines.push(`${catLabel(slot)}: ${sel.component.name} — ${taka(sel.offer ? sel.offer.price : null)} (${sel.offer ? sel.offer.shop : ''})`);
  }
  lines.push(`মোট (আমার বেছে নেওয়া): ${taka(t.chosenTotal)}`);
  lines.push(`Cheapest mix: ${taka(t.cheapestMixTotal)}`);
  if (t.saveVsSingle > 0) lines.push(`এক দোকানের চেয়ে সাশ্রয়: ${taka(t.saveVsSingle)}`);
  lines.push('দাম আনুমানিক, কেনার আগে যাচাই করুন।');
  return lines.join('\n');
}

/* ---------- customer request: shop add / component / price fix ---------- */
function requestDeviceId() {
  try {
    let id = localStorage.getItem('pcbuilder-device');
    if (!id) { id = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('pcbuilder-device', id); }
    return id;
  } catch (e) { return null; }
}
function requestRateOk() { // max 3 requests / device / day (spam guard)
  try {
    const today = new Date().toISOString().slice(0, 10);
    const log = JSON.parse(localStorage.getItem('pcbuilder-req-log') || '[]').filter(d => d === today);
    return { ok: log.length < 3, log, today };
  } catch (e) { return { ok: true, log: [], today: '' }; }
}
function bindRequestForm() {
  const form = $('#request-form');
  if (!form) return;
  const typeSel = $('#req-type');
  const syncFields = () => {
    const isShop = typeSel.value === 'shop';
    document.querySelectorAll('[data-req-shop]').forEach(el => { el.hidden = !isShop; });
    document.querySelectorAll('[data-req-comp]').forEach(el => { el.hidden = isShop; });
  };
  typeSel.addEventListener('change', syncFields); syncFields();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#req-msg'), btn = $('#req-submit');
    if ($('#req-honeypot').value) { msg.textContent = '✓ Request পেয়েছি, ধন্যবাদ!'; return; } // bot trap
    const { ok, errors, value } = C.validateRequest({
      type: typeSel.value, shop_name: $('#req-shop').value, website: $('#req-website').value,
      component_name: $('#req-component').value, note: $('#req-note').value, contact: $('#req-contact').value,
    });
    if (!ok) { msg.textContent = '⚠ ' + errors.join(' '); return; }
    const rate = requestRateOk();
    if (!rate.ok) { msg.textContent = '⚠ আজকের request limit শেষ (দিনে ৩টি)। কাল আবার চেষ্টা করুন।'; return; }
    const cfg = window.PCB_SUPABASE;
    if (!cfg) { msg.textContent = '⚠ এখন পাঠানো যাচ্ছে না, পরে আবার চেষ্টা করুন।'; return; }
    btn.disabled = true; btn.textContent = 'পাঠানো হচ্ছে…';
    try {
      const res = await fetch(cfg.url + '/rest/v1/pcbuilder_requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.publishableKey,
          Authorization: 'Bearer ' + cfg.publishableKey, Prefer: 'return=minimal' },
        body: JSON.stringify({ ...value, device_id: requestDeviceId(), status: 'pending' }),
      });
      if (!res.ok) throw new Error(res.status);
      try { localStorage.setItem('pcbuilder-req-log', JSON.stringify([...rate.log, rate.today])); } catch (err) { /* ignore */ }
      form.reset(); syncFields();
      msg.textContent = '✓ Request পেয়েছি, ধন্যবাদ! যাচাই করে যোগ করা হবে।';
    } catch (err) {
      msg.textContent = '⚠ পাঠানো যায়নি — internet check করে আবার চেষ্টা করুন। আপনার লেখা মুছে যায়নি।';
    } finally {
      btn.disabled = false; btn.textContent = 'Request পাঠান';
    }
  });
  const cta = $('#profile-add-shop');
  if (cta) cta.addEventListener('click', () =>
    setTimeout(() => { const f = $('#request-form'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50));
}

/* ---------- events ---------- */
function bind() {
  document.querySelectorAll('.bottomnav button').forEach(b =>
    b.addEventListener('click', () => switchView(b.dataset.view)));
  $('#chips').addEventListener('click', e => {
    const chip = e.target.closest('[data-cat]');
    if (!chip) return;
    state.category = chip.dataset.cat; state.shown = PAGE; renderHome();
  });
  let debounce;
  $('#search').addEventListener('input', e => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.query = e.target.value.trim(); state.shown = PAGE;
      if (state.query) state.category = 'all';
      renderHome();
    }, 150);
  });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; state.shown = PAGE; renderHome(); });
  $('#instock-only').addEventListener('change', e => { state.inStockOnly = e.target.checked; state.shown = PAGE; renderHome(); });
  $('#load-more').addEventListener('click', () => { state.shown += PAGE; renderHome(); });
  $('#compare-search').addEventListener('input', e => renderCompare(e.target.value.trim()));
  $('#updates-search').addEventListener('input', e => {
    state.updatesQuery = e.target.value.trim(); renderUpdates();
  });
  $('#updates-filters').addEventListener('click', e => {
    const chip = e.target.closest('[data-ufilter]');
    if (!chip) return;
    state.updatesFilter = chip.dataset.ufilter;
    document.querySelectorAll('#updates-filters .chip').forEach(b =>
      b.classList.toggle('active', b === chip));
    renderUpdates();
  });
  $('#detail-back').addEventListener('click', () => switchView(state.lastView));
  $('#picker-close').addEventListener('click', () => { $('#picker').hidden = true; });
  $('#picker').addEventListener('click', e => { if (e.target.id === 'picker') $('#picker').hidden = true; });
  $('#picker-search').addEventListener('input', () => { state.pickerShown = PAGE; renderPicker(); });
  $('#picker-more').addEventListener('click', () => { state.pickerShown += PAGE; renderPicker(); });
  $('#share-build').addEventListener('click', () => {
    const url = `${location.origin}${location.pathname}?view=build&build=${C.encodeBuild(state.selection)}`;
    copyText(url, '✓ Share link copy হয়েছে — পাঠিয়ে দিন।');
  });
  $('#copy-summary').addEventListener('click', () => copyText(summaryText(), '✓ Summary copy হয়েছে।'));
  $('#clear-build').addEventListener('click', () => {
    state.selection = {}; saveBuild(); renderBuild(); renderBuildSummary();
  });
  document.addEventListener('click', e => {
    const detail = e.target.closest('[data-detail]');
    if (detail) return showDetail(detail.dataset.detail);
    const goto = e.target.closest('[data-goto]');
    if (goto) return switchView(goto.dataset.goto);
    const pick = e.target.closest('[data-pick]');
    if (pick) return openPicker(pick.dataset.pick);
    const pickId = e.target.closest('[data-pick-id]');
    if (pickId) {
      addToBuild(state.byId[pickId.dataset.pickId]);
      $('#picker').hidden = true; switchView('build'); return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      const c = state.byId[add.dataset.add];
      addToBuild(c, (c.offers || []).find(o => o.shop === add.dataset.shop));
      switchView('build'); return;
    }
    const remove = e.target.closest('[data-remove]');
    if (remove) {
      delete state.selection[remove.dataset.remove];
      saveBuild(); renderBuild(); renderBuildSummary(); return;
    }
    const ready = e.target.closest('[data-ready]');
    if (ready) {
      state.selection = C.decodeBuild(ready.dataset.ready, state.byId);
      saveBuild(); renderBuildSummary(); switchView('build');
    }
  });
  document.addEventListener('change', e => {
    const sel = e.target.closest('[data-offer]');
    if (!sel) return;
    const entry = state.selection[sel.dataset.offer];
    if (!entry) return;
    entry.offer = (entry.component.offers || []).find(o => o.shop === sel.value) || entry.offer;
    saveBuild(); renderBuild(); renderBuildSummary();
  });
}

/* ---------- boot ---------- */
async function boot() {
  bind(); bindRequestForm();
  try {
    const res = await fetch('data/index.json');
    if (!res.ok) throw new Error(res.status);
    const idx = await res.json();
    const parts = await Promise.all((idx.parts || []).map(f =>
      fetch('data/' + f).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
    state.data = { generated_at: idx.generated_at, shops: idx.shops,
                   components: parts.flat() };
  } catch (e) {
    $('#counts').textContent = 'Data load হয়নি — internet check করে refresh করুন।';
    return;
  }
  try {
    const h = await fetch('data/price-history.json');
    if (h.ok) state.priceUpdates = (await h.json()).entries || [];
  } catch (e) { state.priceUpdates = []; }
  state.data.components = state.data.components || [];
  state.data.shops = state.data.shops || [];
  for (const c of state.data.components) state.byId[c.id] = c;
  loadBuild();
  renderHome(); renderReadyBuilds(); renderBuild();
  const view = new URLSearchParams(location.search).get('view');
  if (['home', 'build', 'compare', 'updates', 'profile'].includes(view)) switchView(view);
  const totalOffers = state.data.components.reduce((n, c) => n + (c.offers || []).length, 0);
  $('#profile-stats').textContent =
    `${state.data.components.length} components · ${state.data.shops.length} shops · ${totalOffers} prices` +
    (state.data.generated_at ? ` · updated ${String(state.data.generated_at).slice(0, 10)}` : '');
  $('#profile-shops').textContent = 'দোকানসমূহ: ' + state.data.shops.join(', ');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline is best-effort */ });
  }
}
document.addEventListener('DOMContentLoaded', boot);
