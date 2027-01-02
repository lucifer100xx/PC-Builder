/* PC Builder — UI. Data: data/components.json (see README for schema). */
'use strict';
const C = window.PCBCore;
const I = window.PCBIntel;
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
  data: null, byId: {}, category: 'all', query: '', sort: 'shops',
  inStockOnly: false, shown: PAGE, selection: {}, pickerSlot: null, pickerShown: PAGE,
  lastView: 'home', priceUpdates: [], updatesFilter: 'all', updatesQuery: '', brand: '', min: '', max: '', images: {}, favourites: [], savedBuilds: [], compareIds: [], budget: null, detailId: null, historyDays: 30, historyShop: '', bundleOnly: false, bundleExpanded: false, bundleList: [],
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
  if (encoded) state.selection = C.decodeBuild(encoded, state.byId,state.aliases);
  if(encoded&&Object.keys(state.selection).length<encoded.split(',').filter(Boolean).length)$('#share-msg').textContent='Some old build entries are ambiguous or unavailable. Re-select these parts.';
  if (params.get('q')) { state.query = params.get('q'); $('#search').value = state.query; state.category = 'all'; }
}
function buildComponents() {
  const out = {};
  for (const [slot, v] of Object.entries(state.selection)) out[slot] = v.component;
  return out;
}
function addToBuild(component, offer) {
  const slot = component.category;
  if (!C.SLOTS.includes(slot)||!C.cheapestOffer(component)) return;
  if (offer && !C.isEligible(offer)) return;
  state.selection[slot] = { component, offer: offer || C.cheapestOffer(component) };
  saveBuild(); renderBuildSummary(); renderBuild(); return true;
}

/* ---------- offer rows (design card) ---------- */
function offerRow(o, component, isBest, detailed) {
  const stock = C.inStock(o);
  const age = I.ageDays(o.checked_at, todayDhaka());
  const badges = [
    isBest ? `<span class="best-tag">${C.confirmedInStock(o)?'BEST':'VERIFY'}</span>` : '',
    o.tray_box ? '<span class="badge warn">Tray</span>' : '',
    o.bundle ? '<span class="bundle-badge">PC bundle only</span>' : '',
  ].join('');
  const regular = o.regular_price && o.regular_price > o.price
    ? `<s>${taka(o.regular_price)}</s>` : '';
  const meta = detailed ? `<div class="offer-meta">
      ${o.warranty ? `<span>Warranty: ${esc(o.warranty)}</span>` : ''}
      ${o.checked_at ? `<span>Checked: ${esc(String(o.checked_at).slice(0, 10))}</span>` : ''}
      ${age === null || age > 3 ? '<span class="fresh-tag">Price freshness: verify with store</span>' : ''}
      ${I.safeHttps(o.url) ? `<a href="${esc(I.safeHttps(o.url))}" target="_blank" rel="noopener nofollow">দোকানে দেখুন ↗</a>` : ''}
    </div>` : '';
  return `<div class="offer ${isBest ? 'best' : ''} ${stock ? '' : 'oos'} ${o.bundle?'bundle-offer-row':''}">
      <span class="stock-dot ${stock ? '' : 'out'}"></span>
      <span class="shop">${esc(o.shop)}${badges}</span>
      <span class="stock">${o.stock_label === 'preorder' ? 'Pre-order' : C.confirmedInStock(o) ? 'In stock' : stock ? 'Stock যাচাই করুন' : 'Out of stock'}</span>
      <span class="price">${regular}${taka(o.price)}</span>
      ${detailed && C.isEligible(o) ? addButton(component,o,'add-btn') : ''}
    </div>${o.bundle?' <p class="bundle-terms">Conditional component price · full PC purchase may be required. Excluded from build totals.</p>':''}${meta}`;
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
function addButton(c,o,cls=''){
  if(!o||!C.isEligible(o))return '';
  const chosen=state.selection[c.category];
  const selected=chosen?.component.id===c.id&&chosen?.offer?.shop===o.shop;
  return `<button type="button" class="${cls} quick-add ${selected?'is-added':''}" data-add="${esc(c.id)}" data-shop="${esc(o.shop)}" ${selected?'disabled':''} aria-label="${selected?'Added to build':'Add to build'}: ${esc(c.name)} at ${esc(o.shop)}">${selected?'✓ Added':'+ Add to build'}</button>`;
}
let toastTimer;
function buildFeedback(c,o){
  const toast=$('#build-toast');clearTimeout(toastTimer);
  toast.innerHTML=`<span class="toast-check" aria-hidden="true">✓</span><div><strong>Added to your build</strong><small title="${esc(c.name)}">${esc(c.name)}</small><small class="toast-price">${taka(o.price)} · ${esc(o.shop)}</small></div><button class="btn ghost" data-goto="build">View build</button>`;
  toast.hidden=false;toastTimer=setTimeout(()=>{toast.hidden=true},5000);
}
function bundleBadge(c){
  const n=I.bundleOffers([c]).length;
  return n?`<span class="bundle-badge">${n} PC bundle offer${n===1?'':'s'}</span>`:'';
}
function featuredCard(c) {
  const offer=C.cheapestOffer(c), cheap=C.cheapestPrice(c);
  return `<article class="card featured search-feature">
    <div class="comp-head">${art(c)}
      <div>
        <h2 class="comp-name">${esc(c.name)}</h2>
        <p class="comp-sub">${esc(specLine(c))}</p>
        ${cheap != null
          ? `<span class="cheapest-pill">${C.confirmedInStock(offer)?'Best stand-alone':'Verify stock'} ${taka(cheap)}</span>`
          : '<span class="cheapest-pill none">No stand-alone offer</span>'}
        ${bundleBadge(c)}
      </div>
    </div>
    <div class="search-feature-actions">${addButton(c,offer,'btn black')}<button class="btn ghost" data-detail="${esc(c.id)}">Compare all shops</button></div>
    ${offersHtml(c, 5, true)}
    <div style="text-align:center;margin-top:10px"><button class="link-btn" data-detail="${esc(c.id)}">সব দোকানের দাম দেখুন (${(c.offers || []).length}টি) →</button></div>
  </article>`;
}
function miniCard(c) {
  const cheap = C.cheapestOffer(c);
  const inStockShops = (c.offers || []).filter(o => C.confirmedInStock(o) && !o.bundle).length;
  const saved = state.favourites.some(x=>x.id===c.id), compared=state.compareIds.includes(c.id);
  return `<article class="card mini"><button class="mini-link" data-detail="${esc(c.id)}">
    <span class="comp-head">${art(c)}
      <span><span class="comp-name">${esc(c.name)}</span>
      <span class="comp-sub" style="display:block">${esc(specLine(c))}</span></span>
    </span></button><div class="mini-foot">
      ${cheap ? `<span class="cheapest-pill" style="margin:0">${C.confirmedInStock(cheap)?'Best price':'Verify stock'} ${taka(cheap.price)}</span>`
              : '<span class="cheapest-pill none" style="margin:0">No eligible offer</span>'}
      ${bundleBadge(c)}
      <span class="shops">${inStockShops}/${(c.offers || []).length} in stock</span>
      ${cheap && (I.ageDays(cheap.checked_at,todayDhaka())===null||I.ageDays(cheap.checked_at,todayDhaka())>3)?'<span class="fresh-tag">Verify price</span>':''}
    </div><div class="mini-actions"><button data-fav="${esc(c.id)}" aria-pressed="${saved}">${saved?'Saved':'♡ Save'}</button><button data-spec="${esc(c.id)}" aria-pressed="${compared}">${compared?'Added':'Compare'}</button>${addButton(c,cheap)}</div></article>`;
}
/* ---------- home ---------- */
function currentList() {
  const list=C.filterComponents(state.data.components, {
    category: state.category, query: state.query,
    sort: state.sort, inStockOnly: state.inStockOnly&&!state.bundleOnly,
  });
  if(!state.bundleOnly)return I.priceFilter(list,state,C.cheapestPrice);
  const offerMatches=o=>(state.min===''||o.price>=Number(state.min))&&(state.max===''||o.price<=Number(state.max));
  const price=c=>{const rows=I.bundleOffers([c],state.inStockOnly).filter(x=>offerMatches(x.o));return rows.length?Math.min(...rows.map(x=>x.o.price)):null};
  let result=I.priceFilter(list.filter(c=>price(c)!==null),{...state,min:'',max:''},price);
  if(state.sort==='cheapest'||state.sort==='expensive')result.sort((a,b)=>(state.sort==='cheapest'?1:-1)*(price(a)-price(b)));
  return result;
}
function renderChips() {
  const cats = [{ id: 'all', label: 'All' }, ...C.CATEGORIES];
  $('#chips').innerHTML = cats.map(c =>
    `<button class="chip ${state.category === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('');
}
function renderHome() {
  renderChips();
  renderMarket();
  const list = currentList();
  const totalOffers = state.data.components.reduce((n, c) => n + (c.offers || []).length, 0);
  const updated = state.data.generated_at ? String(state.data.generated_at).slice(0, 10) : '';
  $('#counts').textContent =
    `${state.data.components.length.toLocaleString('en-IN')} components · ${state.data.shops.length} shops · ` +
    `${totalOffers.toLocaleString('en-IN')} prices${updated ? ' · updated ' + updated : ''}`;
  const featured = state.query&&!state.bundleOnly ? (list.find(c => C.cheapestOffer(c)) || list[0]) : null;
  $('#bundle-only').setAttribute('aria-pressed',String(state.bundleOnly));
  const bundleShown=renderBundles(list)||0;
  $('#featured').innerHTML = featured ? featuredCard(featured) : '';
  $('#list-title').textContent = state.query
    ? `“${state.query}” — ${list.length}টি পাওয়া গেছে`
    : state.bundleOnly?'Components with PC bundle offers':(state.category === 'all' ? 'সব Components' : catLabel(state.category));
  const rest = list.filter(c => c !== featured);
  $('#list').innerHTML = rest.slice(0, state.shown).map(miniCard).join('');
  $('#list-empty').hidden = list.length > 0 || bundleShown > 0;
  const more = $('#load-more');
  more.hidden = rest.length <= state.shown;
  more.textContent = `আরো দেখুন (${rest.length - state.shown}টি বাকি)`;
  renderBuildSummary();
}
function bundleTypeLabel(t){return t==='full-pc'?'Combo PC':t==='combo'?'Component combo':'PC bundle only'}
function renderBundles(list){
 const root=$('#bundle-discovery');
 const bundleQuery=I.isBundleQuery(state.query);
 // Bundle section is global: category/search filters must not hide bundle
 // offers. Query text (minus bundle/combo words) still narrows by product.
 let offers=I.mergeBundleOffers(state.data.components,state.bundleList,state.inStockOnly);
 offers=offers.filter(r=>I.bundleMatches(r,state.query));
 if(state.category!=='all'&&!state.bundleOnly&&!bundleQuery)offers=offers.filter(r=>r.c&&r.c.category===state.category);
 if(state.brand)offers=offers.filter(r=>r.c&&r.c.brand===state.brand);
 offers=offers.filter(r=>(state.min===''||r.price>=Number(state.min))&&(state.max===''||r.price<=Number(state.max)));
 const total=I.mergeBundleOffers(state.data.components,state.bundleList,false).length;
 const chip=$('#bundle-only'); if(chip)chip.textContent=`PC bundle offers (${total})`;
 root.hidden=!offers.length;
 if(!offers.length){root.innerHTML='';return 0}
 const showAll=state.bundleExpanded||state.bundleOnly||bundleQuery;
 const shown=showAll?offers:offers.slice(0,6);
 root.innerHTML=`<div class="bundle-heading"><div><div class="eyebrow">CONDITIONAL DEALS</div><h2>PC Bundle Offers <span class="bundle-count">${offers.length}</span></h2><p>Bundle-only component prices, component combos and combo PCs. Not stand-alone prices — never counted as cheapest or in build totals.</p></div>${!showAll&&offers.length>6?`<button class="btn ghost" data-bundle-expand aria-expanded="${state.bundleExpanded}">View all ${offers.length}</button>`:state.bundleExpanded?`<button class="btn ghost" data-bundle-expand aria-expanded="true">Show less</button>`:''}</div>
 <div class="bundle-grid">${shown.map(r=>`<article class="bundle-card"><div class="bundle-top"><span class="bundle-badge">${esc(bundleTypeLabel(r.type))}</span><span class="hint">${r.stock_label==='in'?'Listed in stock':'Verify stock'}</span></div><div class="bundle-part">${r.c?art(r.c):icon('cpu')}<div>${r.c?`<button class="bundle-name" data-detail="${esc(r.c.id)}">${esc(r.title)}</button>`:`<span class="bundle-name">${esc(r.title)}</span>`}<p class="muted">${esc(r.shop)}${r.c?' · '+esc(catLabel(r.c.category)):''}</p></div></div><div class="bundle-price"><strong>${taka(r.price)}</strong><span>${r.type==='conditional'?'Conditional price':'Bundle price'}${r.regular_price?' · Regular '+taka(r.regular_price):''}</span></div>${r.includes&&r.includes.length?`<ul class="bundle-includes">${r.includes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<p class="bundle-note">${esc(r.note||'Confirm required parts and full package cost with seller.')} Checked ${esc(r.checked_at||'unknown')}.${r.warranty?' Warranty: '+esc(r.warranty)+'.':''}</p><div class="bundle-actions">${r.c?`<button class="btn ghost" data-detail="${esc(r.c.id)}">Compare prices</button>`:''}${r.url?`<a class="btn black" href="${esc(r.url)}" target="_blank" rel="noopener nofollow">Shop offer ↗</a>`:''}</div></article>`).join('')}</div>`;
 return offers.length;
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
  return { cls: '', text: 'No known conflicts · verify specs' };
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
  const sticky=$('#sticky-build'); sticky.hidden=!t.count; sticky.innerHTML=t.count?`<div><small>${t.count} component(s) · estimated mix</small><strong>${taka(t.cheapestMixTotal)}</strong></div><button class="btn" data-goto="build">View build</button>`:'';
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
        ${C.isEligible(o) ? '' : 'disabled'}>${esc(o.shop)} — ${taka(o.price)}${o.tray_box ? ' (Tray)' : ''}${o.bundle ? ' (Bundle — excluded)' : ''}${C.inStock(o) ? '' : ' (Out of stock)'}</option>`).join('');
    return `<div class="card slot">${art(sel.component)}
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
        ? '<span class="ok">✓ No known compatibility conflicts</span> — verify unlisted specs before buying.'
        : compat.issues.map(i =>
            `<div class="${i.level === 'error' ? 'err' : 'warn'}">${i.level === 'error' ? '✕' : '⚠'} ${esc(i.msg)}</div>`).join('')}
    <div class="muted">Estimated load ~${w.load}W (CPU ${w.cpuTdp}W + GPU ${w.gpuTdp}W + বাকি 100W) · Recommended PSU ${w.recommended}W+ · Estimated; CPU/GPU power and physical clearance may be missing. Check actual manufacturer specs, BIOS support and connectors.</div>
  </div>`;

  const t = C.buildTotals(state.selection);
  const complete=C.SLOTS.filter(x=>!C.OPTIONAL_SLOTS.includes(x)).every(x=>state.selection[x]);
  $('#budget-status').textContent=state.budget ? `${taka(Math.abs(state.budget-t.chosenTotal))} ${state.budget>=t.chosenTotal?'remaining':'over budget'}${complete?'':' · incomplete build'}` : 'Set a spending target to track your build.';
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
function showDetail(id,keep=false) {
  const c = state.byId[id];
  if (!c) return;
  if(!keep||state.detailId!==id){state.historyDays=30;state.historyShop=(C.cheapestOffer(c)||c.offers?.[0]||{}).shop||'';} state.detailId=id;
  const cheap = C.cheapestPrice(c);
  $('#detail-body').innerHTML = `<article class="card featured detail-card" style="margin-top:14px">
    <div class="comp-head">${art(c)}
      <div><h2 class="comp-name">${esc(c.name)}</h2>
      <p class="comp-sub">${esc(catLabel(c.category))} · ${esc(specLine(c))}</p>
      ${cheap != null ? `<span class="cheapest-pill">Cheapest ${taka(cheap)}</span>`
                      : '<span class="cheapest-pill none">In stock নেই</span>'}</div>
    </div>
    <div class="market-actions"><button class="btn ghost" data-fav="${esc(c.id)}">${state.favourites.some(x=>x.id===c.id)?'Remove saved':'♡ Save part'}</button><button class="btn ghost" data-spec="${esc(c.id)}">Select for specs comparison</button>${addButton(c,C.cheapestOffer(c),'btn black')}</div>
    ${imageCredit(c)}${offersHtml(c, Infinity, true)}
    <p class="fineprint">সাজানো: confirmed in-stock সস্তা আগে (BEST badge), তারপর stock-যাচাই-বাকি, out-of-stock সবার শেষে। Tray মানে box/cooler ছাড়া processor — warranty যাচাই করুন।</p>
  </article>`+historyCard(c);
  if(!keep)switchView('detail');
}
function renderCompare(q) {
  renderSpecCompare();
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
  return `<div class="card upd-row">${state.byId[e.component_id]?art(state.byId[e.component_id]):icon(e.category)}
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
    const test={...buildComponents(),[state.pickerSlot]:c};const known=C.checkCompatibility(test);
    return `<button class="pick-row" data-pick-id="${esc(c.id)}">
      ${art(c)}<span style="flex:1;min-width:0"><span class="nm">${esc(c.name)}</span>
      <span class="sb" style="display:block">${esc(specLine(c))}</span><span class="hint">${known.ok?"No known conflict":"⚠ Known compatibility conflict"}</span></span>
      <span class="pr">${cheap ? taka(cheap.price) : 'In stock নেই'}
      ${cheap ? `<small>${esc(cheap.shop)}</small>` : ''}</span></button>`;
  }).join('') || '<p class="empty">কিছু পাওয়া যায়নি।</p>';
  const more = $('#picker-more');
  more.hidden = list.length <= state.pickerShown;
  more.textContent = `আরো দেখুন (${list.length - state.pickerShown}টি বাকি)`;
}

/* ---------- navigation ---------- */
function switchView(name) {
  if(!state.data)return;
  if (name !== 'detail') state.lastView = name;
  for (const v of ['home', 'build', 'compare', 'updates', 'profile', 'detail']) {
    $('#view-' + v).hidden = v !== name;
  }
  document.querySelectorAll('.bottomnav button').forEach(b =>
    b.classList.toggle('active', b.dataset.view === (name === 'detail' ? state.lastView : name)));
  window.scrollTo({ top: 0 });
  if (name === 'home') renderHome();
  if (name === 'build') {$('#build-toast').hidden=true;renderBuild();}
  if (name === 'compare') renderCompare($('#compare-search').value);
  if (name === 'updates') renderUpdates();
  if (name === 'profile') renderSaved();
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
      state.query = e.target.value.trim(); state.shown = PAGE; state.bundleExpanded=false;
      if (state.query) state.category = 'all';
      renderHome();
    }, 150);
  });
  $('#bundle-only').addEventListener('click',()=>{state.bundleOnly=!state.bundleOnly;state.bundleExpanded=false;state.shown=PAGE;renderHome()});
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
    if(!state.data)return;
    if(e.target.closest('[data-bundle-expand]')){state.bundleExpanded=!state.bundleExpanded;renderBundles(currentList());$('#bundle-discovery [data-bundle-expand]')?.focus();return}
    const detail = e.target.closest('[data-detail]');
    if (detail) return showDetail(detail.dataset.detail);
    const goto = e.target.closest('[data-goto]');
    if (goto) return switchView(goto.dataset.goto);
    const pick = e.target.closest('[data-pick]');
    if (pick) return openPicker(pick.dataset.pick);
    const pickId = e.target.closest('[data-pick-id]');
    if (pickId) {
      const c=state.byId[pickId.dataset.pickId];if(!C.cheapestOffer(c))return;const test=C.checkCompatibility({...buildComponents(),[state.pickerSlot]:c});if(!test.ok&&!confirm('Known compatibility conflict. Add anyway for comparison?'))return;addToBuild(c);
      $('#picker').hidden = true; switchView('build'); return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      const c = state.byId[add.dataset.add];
      if(!c)return;
      const offer=(c.offers||[]).find(o=>o.shop===add.dataset.shop&&C.isEligible(o));
      if(!offer||!C.SLOTS.includes(c.category))return;
      const existing=state.selection[c.category];
      if(existing&&existing.component.id!==c.id&&!confirm('Replace '+existing.component.name+' with '+c.name+'?'))return;
      const known=C.checkCompatibility({...buildComponents(),[c.category]:c});
      if(!known.ok&&!confirm('Known compatibility conflict. Add anyway for comparison?'))return;
      if(!addToBuild(c,offer))return;
      if(!$('#view-home').hidden&&(state.query||state.bundleOnly)){
        // Keep browse/search state and scroll; refresh selection labels in place.
        document.querySelectorAll('[data-add]').forEach(b=>{
          const item=state.byId[b.dataset.add],chosen=item&&state.selection[item.category];
          if(!b.classList.contains('quick-add')||!item)return;
          const added=chosen?.component.id===item.id&&chosen?.offer?.shop===b.dataset.shop;
          b.disabled=added;b.classList.toggle('is-added',added);b.textContent=added?'✓ Added':'+ Add to build';b.setAttribute('aria-label',(added?'Added to build: ':'Add to build: ')+item.name+' at '+b.dataset.shop);
        });
        buildFeedback(c,offer);
      }else{switchView('build')}
      return;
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
    entry.offer = (entry.component.offers || []).find(o => o.shop === sel.value && C.isEligible(o)) || entry.offer;
    saveBuild(); renderBuild(); renderBuildSummary();
  });
}

/* ---------- boot ---------- */
async function boot() {
  bindRequestForm();
  loadPreferences();
  $('#theme-select').onchange=e=>applyTheme(e.target.value,true);
  try {
    const res = await fetch('data/index.json');
    if (!res.ok) throw new Error(res.status);
    const idx = await res.json();
    const parts = await Promise.all((idx.parts || []).map(f =>
      fetch('data/' + f).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
    state.data = { generated_at: idx.generated_at, shops: idx.shops,
                   components: parts.flat() };
  } catch (e) {
    $('#counts').textContent = 'Data load হয়নি — internet check করে refresh করুন।'; $('#market-overview').innerHTML='<div class="card pad">Price index could not load. Please refresh. <button class="btn ghost" id="retry-data">Retry</button></div>'; $('#retry-data').onclick=()=>location.reload();
    return;
  }
  try {
    const h = await fetch('data/price-history.json');
    if (h.ok) state.priceUpdates = (await h.json()).entries || [];
  } catch (e) { state.priceUpdates = []; }
  const normalized=I.normalizeCatalog(state.data.components||[]);state.data.components=normalized.rows;state.aliases=normalized.aliases;state.priceUpdates=I.remapHistory(state.priceUpdates,state.aliases);
  state.data.shops = state.data.shops || [];
  for (const c of state.data.components) state.byId[c.id] = c;
  try{const ir=await fetch('data/product-images.json');if(ir.ok)state.images=(await ir.json()).images||{}}catch{}
  try{const br=await fetch('data/bundle-offers.json');if(br.ok)state.bundleList=(await br.json()).offers||[]}catch{state.bundleList=[]}
  loadBuild(); bind(); bindIntelligence(); renderHome(); renderImageCredits(); renderBuild(); setTimeout(renderReadyBuilds,60);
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

/* ---------- Price Intelligence V2 ---------- */
function todayDhaka(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;}
function getLocal(k,fallback){try{return JSON.parse(localStorage.getItem(k)||'null')??fallback}catch{return fallback}}
function putLocal(k,value){try{localStorage.setItem(k,JSON.stringify(value));return true}catch{return false}}
function loadPreferences(){
  const fav=getLocal('pcbuilder-v2-favourites',[]),builds=getLocal('pcbuilder-v2-builds',[]);
  state.favourites=Array.isArray(fav)?fav.filter(x=>x&&typeof x.id==='string').slice(0,500):[];
  state.savedBuilds=Array.isArray(builds)?builds.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&typeof x.encoded==='string').slice(0,50):[];
  state.budget=Number(getLocal('pcbuilder-v2-budget',0))||null;
  applyTheme(getLocal('pcbuilder-v2-theme','atelier'));
  $('#build-budget').value=state.budget||'';
}
function applyTheme(value, persist=false){
 const theme=value==='marketplace'?'marketplace':'atelier';
 document.documentElement.dataset.theme=theme;
 $('#theme-select').value=theme;
 const photo=$('#hero-photo');
 photo.src=theme==='marketplace'?'assets/design/marketplace.webp':'assets/design/atelier.webp';
 photo.alt=theme==='marketplace'?'Illustrative arrangement of PC hardware':'Illustrative desktop PC build';
 $('meta[name=theme-color]').content=theme==='marketplace'?'#b84512':'#252525';
 if(persist)putLocal('pcbuilder-v2-theme',theme);
}
function categoryArt(cat){
 const valid=Object.prototype.hasOwnProperty.call(ICONS,cat)?cat:'cpu';
 return `<span class="category-photo"><img src="assets/design/categories/${valid}.webp" alt="" width="160" height="160" loading="lazy" decoding="async"><small>Illustration</small></span>`;
}
function art(c){
 const img=I.allowedImage(state.images[c.id]||c.image,c.id);
 if(!img)return `<span class="product-art category-only">${categoryArt(c.category)}</span>`;
 return `<span class="product-art"><img class="exact-photo" src="${esc(img.url)}" alt="${esc(c.name)}" width="120" height="120" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()" title="${esc(img.credit)}">${categoryArt(c.category)}</span>`;
}
function imageCredit(c){const im=I.allowedImage(state.images[c.id]||c.image,c.id);return im?`<a class="source-credit" href="${esc(im.source)}" target="_blank" rel="noopener noreferrer">Photo source: ${esc(im.credit)}</a>${im.license?`<a class="source-credit" href="${esc(im.license)}" target="_blank" rel="noopener noreferrer">License</a>`:'<span class="source-credit">Seller photo preview; reuse license not asserted.</span>'}<span class="source-credit">${esc(im.changes)}</span>`:'<span class="source-credit">Exact-model photo not available. AI-generated category illustration only.</span>'}
function renderMarket(){
  const filtered=state.bundleOnly||state.query||state.category!=='all'||state.brand||state.min||state.max||state.inStockOnly;
  $('#market-overview').hidden=!!filtered;$('#market-deal').hidden=!!filtered;$('#design-hero').hidden=!!filtered;$('#feature-strip').hidden=!!filtered;
  if(filtered)return;
  const today=todayDhaka(),last=I.dateKey(state.data.generated_at),m=I.marketStats(state.priceUpdates,last||today);
  const age=I.ageDays(state.data.generated_at,today);
  $('#market-overview').innerHTML=`<div class="market-title"><div><div class="eyebrow">BANGLADESH PC MARKET</div><h2>Today’s market</h2><p class="muted">Latest price index · ${esc(last||'date unknown')}${last!==today?' (last snapshot)':''}</p></div></div><div class="market-stats">${[[m.down,'Price drops'],[m.up,'Price increases'],[state.data.shops.length,'Shops tracked'],[age===null?'Unknown':age===0?'Today':age+'d ago','Last update']].map(([v,t])=>`<div class="stat-card"><strong>${esc(v)}</strong><span>${esc(t)}</span></div>`).join('')}</div>`;
  const deal=I.bestDeal(state.data.components,state.priceUpdates,today);
  const c=deal?.c||state.data.components.filter(x=>C.cheapestOffer(x)&&C.confirmedInStock(C.cheapestOffer(x))).sort((a,b)=>b.offers.length-a.offers.length)[0]||state.data.components.find(x=>C.cheapestOffer(x));
  if(!c){$('#market-deal').innerHTML='<div class="empty">No verified offers available.</div>';return}
  const o=deal?.o||C.cheapestOffer(c),sorted=C.sortOffers(c.offers).filter(x=>C.isEligible(x)).slice(0,4);
  $('#market-deal').innerHTML=`<div class="market-deal"><article class="deal-card"><h2>${deal?'Featured price drop':'Featured component'}</h2><div class="deal-body">${art(c)}<div><p class="deal-name">${esc(c.name)}</p><p class="muted">${esc(specLine(c))}</p><span class="deal-tag">${deal?'↓ '+Math.abs(deal.e.pct)+'% · '+esc(deal.e.date):C.confirmedInStock(o)?'Confirmed stock':'Verify stock'}</span><p class="deal-price">${taka(o.price)}</p><span class="muted">at ${esc(o.shop)} · ${esc(I.dateKey(o.checked_at)||'unknown date')}</span></div></div><div class="market-actions"><button class="btn black" data-detail="${esc(c.id)}">View details &amp; history</button><button class="btn ghost" data-fav="${esc(c.id)}">${state.favourites.some(x=>x.id===c.id)?'Saved':'♡ Save'}</button></div></article><article class="deal-card"><div class="row between"><h2>Compare sellers</h2><button class="link-btn" data-detail="${esc(c.id)}">View all</button></div>${sorted.map((v,i)=>`<div class="market-offer"><span class="shopmark">${esc(v.shop.slice(0,1))}</span><div><strong>${esc(v.shop)}</strong><small>${C.confirmedInStock(v)?(v===C.cheapestOffer(c)?'Best confirmed price':'In stock'):'Verify stock'}</small></div><span class="price">${taka(v.price)}</span></div>`).join('')}<p class="muted" style="font-size:12px">Prices are estimates; always verify the product page before buying.</p></article></div>`;
}
function historyCard(c){
  const shops=[...new Set((c.offers||[]).map(o=>o.shop))],now=todayDhaka();if(!shops.includes(state.historyShop))state.historyShop=shops[0]||'';
  const pts=I.historyPoints(c,state.priceUpdates,state.historyShop,state.historyDays,now),low=I.trackedLow(c,state.priceUpdates,state.historyShop,now);
  let chart='<p class="empty">Not enough confirmed in-stock historical observations to chart. No estimated or invented points.</p>';
  if(pts.length>=2){
    const min=Math.min(...pts.map(p=>p.price)),max=Math.max(...pts.map(p=>p.price)),range=Math.max(1,max-min),start=Date.parse(pts[0].date),span=Math.max(1,Date.parse(pts.at(-1).date)-start);
    const xy=pts.map(p=>[47+(Date.parse(p.date)-start)/span*338,126-(p.price-min)/range*92]);
    chart=`<svg class="price-chart" viewBox="0 0 400 154" role="img" aria-label="Confirmed price observations for ${esc(state.historyShop)}"><line class="gridline" x1="47" x2="385" y1="34" y2="34"/><line class="gridline" x1="47" x2="385" y1="126" y2="126"/><text x="2" y="36">${esc(taka(max))}</text><text x="2" y="128">${esc(taka(min))}</text><polyline class="trend" points="${xy.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ')}"/>${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4" fill="currentColor"><title>${esc(pts[i].date)}: ${esc(taka(pts[i].price))}</title></circle>`).join('')}<text x="47" y="148">${esc(pts[0].date.slice(5))}</text><text x="385" y="148" text-anchor="end">${esc(pts.at(-1).date.slice(5))}</text></svg>`;
  }
  return `<section class="card history-card"><h3>Price history</h3><p class="muted">Actual recorded observations, not a daily estimate. Select one seller.</p><div class="history-controls"><select id="history-shop" aria-label="Seller">${shops.map(n=>`<option ${n===state.historyShop?'selected':''} value="${esc(n)}">${esc(n)}</option>`).join('')}</select><select id="history-days" aria-label="Date range">${[7,30,90].map(d=>`<option value="${d}" ${d===state.historyDays?'selected':''}>${d} days</option>`).join('')}</select></div><div class="history-stats"><div class="stat-card"><strong>${taka(low)}</strong><span>Lowest recorded eligible observation</span></div><div class="stat-card"><strong>${pts.length}</strong><span>Observations in selected period</span></div></div>${chart}<p class="fineprint">Historical feed records changes only. Older records did not capture bundle flags; verify historical context. No guarantee of full price history or all-time market minimum.</p></section>`;
}
function renderSpecCompare(){
 const list=state.compareIds.map(id=>state.byId[id]).filter(Boolean);
 $('#spec-compare').innerHTML=`<div class="row between"><h3 style="margin:0">Specification comparison</h3><button class="btn ghost" id="clear-specs">Clear</button></div><p class="muted">Select 2–4 components using Compare. Specs are only shown where recorded; missing values are not guessed.</p>${list.length?`<div class="spec-wrap"><table class="spec-table"><thead><tr><th>Specification</th>${list.map(c=>`<th>${art(c)}<br>${esc(c.name)}<br><button class="link-btn" data-spec="${esc(c.id)}">Remove</button></th>`).join('')}</tr></thead><tbody><tr><th>Price</th>${list.map(c=>`<td>${taka(C.cheapestPrice(c))}</td>`).join('')}</tr>${I.compareRows(list).map(r=>`<tr><th>${esc(r.key.replaceAll('_',' '))}</th>${r.values.map(v=>`<td>${esc(Array.isArray(v)?v.join(', '):v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="empty">No parts selected.</p>'}`;
}
function renderSaved(){
 const fav=state.favourites.map(w=>({w,c:state.byId[w.id]})).filter(x=>x.c);
 const alerts=I.watchMatches(state.favourites,state.data.components,C.cheapestOffer,todayDhaka());
 $('#saved-area').innerHTML=`<section class="card pad"><h3>Price watch &amp; saved parts</h3><p class="muted">Targets are stored on this device. Matches are checked when the website loads; no background push notification is connected.</p>${alerts.length?`<div class="notice">${alerts.map(a=>`<p>Target reached: ${esc(a.component.name)} · ${taka(a.offer.price)} at ${esc(a.offer.shop)}</p>`).join('')}</div>`:''}
 ${fav.length?fav.map(({w,c})=>`<div class="saved-watch"><div style="flex:1;min-width:0"><button class="link-btn" data-detail="${esc(c.id)}">${esc(c.name)}</button><br><strong>${taka(C.cheapestPrice(c))}</strong></div><label><span class="hint">Target price</span><input aria-label="Target price for ${esc(c.name)}" type="number" min="1" max="2000000" data-target="${esc(c.id)}" value="${esc(w.target||'')}" placeholder="BDT"></label><button class="btn ghost" data-fav="${esc(c.id)}">Remove</button></div>`).join(''):'<p class="empty">Save a component to watch its price.</p>'}</section><section class="card pad" style="margin-top:14px"><h3>Saved builds</h3>${state.savedBuilds.length?state.savedBuilds.map(b=>`<div class="stored-build"><div><strong>${esc(b.name)}</strong><br><span class="hint">${esc(b.date||'')}</span></div><div class="row gap"><button class="btn ghost" data-build-load="${esc(b.id)}">Load</button><button class="btn ghost" data-build-duplicate="${esc(b.id)}">Duplicate</button><button class="btn danger" data-build-delete="${esc(b.id)}">Delete</button></div></div>`).join(''):'<p class="empty">Save your current build in the Build tab.</p>'}</section>`;
}
function rerenderCurrent(){
 if(!$('#view-detail').hidden&&state.detailId)showDetail(state.detailId,true);
 else if(!$('#view-profile').hidden)renderSaved();
 else if(!$('#view-compare').hidden)renderCompare($('#compare-search').value);
 else if(!$('#view-home').hidden)renderHome();
}
function bindIntelligence(){
 const brands=[...new Set(state.data.components.map(x=>x.brand).filter(Boolean))].sort();
 $('#brand-filter').innerHTML='<option value="">All brands</option>'+brands.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join('');

 $('#filter-open').onclick=()=>{$('#filter-sheet').hidden=false;$('#brand-filter').focus()};
 $('#filter-close').onclick=()=>{$('#filter-sheet').hidden=true;$('#filter-open').focus()};
 $('#filter-sheet').onclick=e=>{if(e.target.id==='filter-sheet')$('#filter-close').click()};
 $('#filter-apply').onclick=()=>{
  let min=$('#min-price').value,max=$('#max-price').value;
  if(min!==''&&(!Number.isFinite(+min)||+min<0)||max!==''&&(!Number.isFinite(+max)||+max<0)||min!==''&&max!==''&&+min>+max){$('#filter-error').textContent='Enter a valid minimum and maximum.';return}
  state.brand=$('#brand-filter').value;state.min=min;state.max=max;state.shown=PAGE;$('#filter-error').textContent='';$('#filter-close').click();renderHome()
 };
 $('#filter-reset').onclick=()=>{$('#brand-filter').value='';$('#min-price').value='';$('#max-price').value='';$('#filter-apply').click()};
 $('#build-budget').onchange=e=>{const n=Number(e.target.value);state.budget=Number.isFinite(n)&&n>0?n:null;putLocal('pcbuilder-v2-budget',state.budget);renderBuild()};
 $('#save-build').onclick=()=>{if(!Object.keys(state.selection).length){$('#share-msg').textContent='Add at least one component.';return}const n=$('#build-name').value.trim()||'My PC Build';if(state.savedBuilds.length>=50){$('#share-msg').textContent='Saved build limit reached.';return}state.savedBuilds.push({id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),name:n,encoded:C.encodeBuild(state.selection),date:todayDhaka()});$('#share-msg').textContent=putLocal('pcbuilder-v2-builds',state.savedBuilds)?'Build saved on this device.':'Device storage unavailable.'};
 $('#print-build').onclick=()=>window.print();
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#filter-sheet').hidden)$('#filter-close').click();if(!$('#picker').hidden)$('#picker-close').click()}});
 document.addEventListener('click',e=>{
  const fav=e.target.closest('[data-fav]');if(fav){const id=fav.dataset.fav;if(!state.byId[id])return;const ix=state.favourites.findIndex(w=>w.id===id);if(ix>=0)state.favourites.splice(ix,1);else if(state.favourites.length<500)state.favourites.push({id,target:null});putLocal('pcbuilder-v2-favourites',state.favourites);rerenderCurrent();return}
  const spec=e.target.closest('[data-spec]');if(spec){const id=spec.dataset.spec;if(!state.byId[id])return;const i=state.compareIds.indexOf(id);if(i>=0)state.compareIds.splice(i,1);else if(state.compareIds.length<4)state.compareIds.push(id);else{alert('Select up to four parts. Remove one first.');return}rerenderCurrent();return}
  if(e.target.closest('#clear-specs')){state.compareIds=[];renderCompare($('#compare-search').value);return}
  const load=e.target.closest('[data-build-load]'),duplicate=e.target.closest('[data-build-duplicate]'),remove=e.target.closest('[data-build-delete]');
  if(load){const b=state.savedBuilds.find(x=>x.id===load.dataset.buildLoad);if(b){if(Object.keys(state.selection).length&&!confirm('Replace current build with this saved build?'))return;state.selection=C.decodeBuild(b.encoded,state.byId,state.aliases);saveBuild();renderBuildSummary();switchView('build')}}
  if(duplicate){const b=state.savedBuilds.find(x=>x.id===duplicate.dataset.buildDuplicate);if(b&&state.savedBuilds.length<50){state.savedBuilds.push({...b,id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),name:(b.name+' copy').slice(0,80)});putLocal('pcbuilder-v2-builds',state.savedBuilds);renderSaved()}}
  if(remove&&confirm('Delete this saved build?')){state.savedBuilds=state.savedBuilds.filter(x=>x.id!==remove.dataset.buildDelete);putLocal('pcbuilder-v2-builds',state.savedBuilds);renderSaved()}
 });
 document.addEventListener('change',e=>{
  if(e.target.id==='history-shop'||e.target.id==='history-days'){state.historyShop=$('#history-shop').value;state.historyDays=Number($('#history-days').value);showDetail(state.detailId,true)}
  if(e.target.matches('[data-target]')){const w=state.favourites.find(x=>x.id===e.target.dataset.target);if(w){const n=Number(e.target.value);w.target=Number.isFinite(n)&&n>0&&n<=2000000?n:null;putLocal('pcbuilder-v2-favourites',state.favourites);renderSaved()}}
 });
 document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.classList.contains('exact-photo')&&e.target.closest('.product-art'))e.target.closest('.product-art').classList.add('missing')},true);
}

function renderImageCredits(){const credits=Object.entries(state.images).filter(([id,v])=>I.allowedImage(v,id));const node=$('#photo-credits');node.innerHTML=credits.map(([id,v])=>`<p>${esc(state.byId[id]?.name||id)}: <a href="${esc(v.source)}" rel="noopener noreferrer" target="_blank">${esc(v.credit)}</a> · ${v.license?`<a href="${esc(v.license)}" rel="noopener noreferrer" target="_blank">License</a>`:"Seller preview (reuse license not asserted)"} · ${esc(v.changes||'Unmodified')}</p>`).join('');}
