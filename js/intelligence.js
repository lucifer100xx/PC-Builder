/* Price Intelligence — pure helpers shared by browser and tests. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.PCBIntel=api})(typeof self!=='undefined'?self:this,function(){
'use strict';
const DAY=86400000;
const dateKey=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):null;
const validPrice=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
function ageDays(checked,now){let d=dateKey(checked),n=dateKey(now);if(!d||!n)return null;let a=(Date.parse(n)-Date.parse(d))/DAY;return Number.isFinite(a)&&a>=0?Math.floor(a):null}
function safeHttps(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
function allowedImage(image,id){
  if(!image||image.component_id!==id||image.approved!==true||!image.source||!image.credit)return null;
  const url=safeHttps(image.url),source=safeHttps(image.source);
  if(!url||!source)return null;
  const license=safeHttps(image.license);
  // A seller-hosted public preview is NOT a CC license. Restrict new previews to
  // the same seller hostname as the verified listing; no arbitrary external images.
  const seller=image.source_type==='seller';
  if(seller&&(!image.source_title||new URL(url).hostname!==new URL(source).hostname))return null;
  if(!seller&&!license)return null;
  const local=!seller&&/^[a-z0-9-]+$/.test(id)&&image.local_url==='assets/products/'+id+'.webp'?image.local_url:null;
  // Legacy seller links used the listing URL as “license”. Do not present that as a license.
  const realLicense=license&&new URL(license).hostname==='creativecommons.org'?license:null;
  return {url:local||url,source,license:realLicense,credit:String(image.credit).slice(0,100),changes:String(image.changes||"Unmodified").slice(0,150),seller:seller||!realLicense};
}
function historyPoints(component,entries,shop,windowDays,now){
  const n=dateKey(now);if(!n)return [];
  const values=new Map(),cut=Date.parse(n)-(Math.max(1,windowDays)-1)*DAY;
  // Change feed is observations, not a continuous daily series. Old price date unknown.
  for(const e of entries||[]){
    const d=dateKey(e.date);
    if(e.component_id!==component.id||e.shop!==shop||!d||!validPrice(e.new_price)||e.new_stock!=='in'||e.bundle===true||e.new_bundle===true||Date.parse(d)<cut||d>n)continue;
    values.set(d,{date:d,price:e.new_price,shop});
  }
  for(const o of component.offers||[]){
    const d=dateKey(o.checked_at);
    if(o.shop===shop&&d&&o.stock_label==='in'&&!o.bundle&&validPrice(o.price)&&Date.parse(d)>=cut&&d<=n)values.set(d,{date:d,price:o.price,shop});
  }
  return [...values.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
function trackedLow(component,entries,shop,now){const pts=historyPoints(component,entries,shop,36500,now);return pts.length?Math.min(...pts.map(p=>p.price)):null}
function marketStats(entries,now){const n=dateKey(now),list=(entries||[]).filter(x=>dateKey(x.date)===n);return{down:list.filter(x=>x.change<0).length,up:list.filter(x=>x.change>0).length,stock:list.filter(x=>x.old_stock!==x.new_stock).length}}
function bestDeal(components,entries,now){
  const by=new Map(components.map(c=>[c.id,c])),cut=Date.parse(dateKey(now))-6*DAY;
  return (entries||[]).filter(e=>e.change<0&&e.pct<0&&e.new_stock==='in'&&e.bundle!==true&&Date.parse(dateKey(e.date))>=cut).map(e=>{
    const c=by.get(e.component_id);if(!c)return null;
    const o=(c.offers||[]).find(o=>o.shop===e.shop&&o.stock_label==='in'&&!o.bundle&&o.price===e.new_price&&ageDays(o.checked_at,now)!==null&&ageDays(o.checked_at,now)<=3);
    return o?{c,o,e}:null
  }).filter(Boolean).sort((a,b)=>a.e.pct-b.e.pct)[0]||null
}
function priceFilter(items,opts,priceFn){
  let min=opts.min===''||opts.min==null?null:Number(opts.min),max=opts.max===''||opts.max==null?null:Number(opts.max);
  return items.filter(c=>{const p=priceFn(c);if(opts.brand&&c.brand!==opts.brand)return false;if(min!==null&&(p==null||p<min))return false;if(max!==null&&(p==null||p>max))return false;return true});
}
function normalizeCatalog(items){
  const counts=new Map();for(const c of items)counts.set(c.id,(counts.get(c.id)||0)+1);
  const taken=new Set(items.filter(c=>counts.get(c.id)===1).map(c=>c.id));
  const aliases={};const rows=items.map(c=>{
    if(counts.get(c.id)===1)return c;
    // Preserve distinct variants: no speculative merge of kits, colors or models.
    let h=2166136261;for(const ch of String(c.name).toLowerCase()+'|'+JSON.stringify(c.specs||{})){h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0}
    let id=c.id+'--'+h.toString(36),n=1;while(taken.has(id))id=c.id+'--'+h.toString(36)+'-'+n++;
    taken.add(id);const row={...c,id,legacy_id:c.id};(aliases[c.id]||(aliases[c.id]=[])).push(row);return row;
  });return {rows,aliases};
}
function remapHistory(entries,aliases){
 return entries.map(e=>{const candidates=aliases[e.component_id];if(!candidates)return e;
 const m=candidates.filter(c=>c.name===e.name&&c.offers.some(o=>o.shop===e.shop));return m.length===1?{...e,component_id:m[0].id}:e;});
}
function compareRows(items){let keys=[...new Set(items.flatMap(c=>Object.keys(c.specs||{})))].sort();return keys.map(key=>({key,values:items.map(c=>c.specs?.[key]??'Not listed')}))}
function watchMatches(saved,components,cheapest,now){
 const by=new Map(components.map(x=>[x.id,x]));
 return saved.filter(w=>validPrice(w.target)).map(w=>{const c=by.get(w.id),offer=c&&cheapest(c);return c&&offer&&offer.stock_label==='in'&&!offer.bundle&&ageDays(offer.checked_at,now)!==null&&ageDays(offer.checked_at,now)<=3&&offer.price<=w.target?{id:w.id,component:c,offer,target:w.target}:null}).filter(Boolean)
}
// Only seller-level bundle flags are evidence of a conditional offer.
function bundleOffers(components, confirmedOnly=false){
 return components.flatMap(c=>(c.offers||[]).filter(o=>o.bundle===true&&validPrice(o.price)&&o.stock!==false&&o.stock!=='out_of_stock'&&o.stock_label!=='out'&&(!confirmedOnly||o.stock_label==='in')).map(o=>({c,o})))
 .sort((a,b)=>Number(b.o.stock_label==='in')-Number(a.o.stock_label==='in')||a.o.price-b.o.price||a.c.name.localeCompare(b.c.name));
}
// Merge catalog bundle offers with standalone verified bundle/combo listings
// (data/bundle-offers.json). Dedupes same shop+URL+price. Bundle prices are
// conditional and must never act as standalone/BEST prices.
function mergeBundleOffers(components, standalone, confirmedOnly=false){
 const rows=bundleOffers(components,confirmedOnly).map(({c,o})=>({c,title:c.name,shop:o.shop,price:o.price,regular_price:o.regular_price||null,stock_label:o.stock_label||'unknown',url:o.url||null,checked_at:o.checked_at||null,type:'conditional',includes:[c.name],note:'Seller-flagged conditional/bundle offer — confirm terms with the shop.',component_id:c.id}));
 const byId=new Map((components||[]).map(c=>[c.id,c]));
 const seen=new Set(rows.map(r=>[r.shop,r.url,r.price].join('|')));
 for(const b of standalone||[]){
  if(!b||!validPrice(b.price)||!b.title||!b.shop||b.stock_label==='out')continue;
  if(confirmedOnly&&b.stock_label!=='in')continue;
  const key=[b.shop,b.url,b.price].join('|'); if(seen.has(key))continue; seen.add(key);
  rows.push({c:b.component_id?byId.get(b.component_id)||null:null,title:String(b.title),shop:String(b.shop),price:b.price,regular_price:validPrice(b.regular_price)?b.regular_price:null,stock_label:b.stock_label==='in'?'in':'unknown',url:safeHttps(b.url),checked_at:dateKey(b.checked_at),type:b.type||'combo',includes:Array.isArray(b.includes)?b.includes.map(String):[],note:String(b.note||''),warranty:b.warranty||null,component_id:b.component_id||null});
 }
 return rows.sort((a,b)=>Number(b.stock_label==='in')-Number(a.stock_label==='in')||a.price-b.price||a.title.localeCompare(b.title));
}
const BUNDLE_WORDS=/(\b(bundle|combo|package|bandel)\b|বান্ডেল|কম্বো|প্যাকেজ)/i;
function isBundleQuery(q){return BUNDLE_WORDS.test(String(q||''))}
function bundleMatches(row,q){
 const query=String(q||'').trim().toLowerCase(); if(!query)return true;
 const rest=query.replace(BUNDLE_WORDS,'').replace(/\s+/g,' ').trim();
 if(!rest)return true;
 const hay=(row.title+' '+row.shop+' '+(row.includes||[]).join(' ')+' '+(row.c?row.c.name+' '+row.c.category:'')).toLowerCase();
 return rest.split(' ').every(t=>hay.includes(t));
}
return{bundleOffers,mergeBundleOffers,isBundleQuery,bundleMatches,dateKey,ageDays,safeHttps,allowedImage,historyPoints,trackedLow,marketStats,bestDeal,priceFilter,compareRows,watchMatches,normalizeCatalog,remapHistory}
});
