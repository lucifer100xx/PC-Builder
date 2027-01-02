const assert=require('node:assert/strict'),I=require('../js/intelligence'),C=require('../js/core');
const catalog=require('../data/components.json'),h=require('../data/price-history.json');
const a={id:'test',category:'gpu',name:'A',brand:'X',specs:{length_mm:310},offers:[{price:110,shop:'A',stock:true,stock_label:'in',checked_at:'2026-12-25'}]};
const b={id:'other',category:'case',name:'B',brand:'Y',specs:{gpu_clearance_mm:290},offers:[{price:150,shop:'B',stock_label:'in',stock:true,checked_at:'2026-12-25'}]};
const e={component_id:'test',date:'2026-12-23',shop:'A',new_price:120,new_stock:'in',change:-10,pct:-7};
assert.equal(I.ageDays('2026-12-22','2026-12-26'),4);
assert.equal(I.ageDays('bad','2026-12-26'),null);
assert.equal(I.safeHttps('javascript:alert(1)'),null);
assert.equal(I.allowedImage({component_id:'other',approved:true,url:'https://example.com/a.jpg',source:'https://example.com',credit:'X',license:'https://example.com/license'},'test'),null);
assert.equal(I.allowedImage({component_id:'test',approved:false,url:'https://example.com/a.jpg',source:'https://example.com',credit:'X',license:'https://example.com/license'},'test'),null);
const images=require('../data/product-images.json').images;
assert.ok(Object.keys(images).filter(id=>catalog.components.find(c=>c.id===id)&&I.allowedImage(images[id],id)).length>=78);
assert.deepEqual(I.historyPoints(a,[e,{...e,shop:'B',new_price:1},{...e,date:'2026-12-24',new_stock:'out',new_price:2}], 'A',7,'2026-12-26').map(x=>x.price),[120,110]);
assert.equal(I.trackedLow(a,[e],'A','2026-12-26'),110);
assert.equal(I.bestDeal([a],[{...e,date:'2026-12-25',new_price:110}],'2026-12-26').c.id,'test');
assert.equal(I.bestDeal([a],[{...e,date:'2026-12-25',new_price:120}],'2026-12-26'),null);
assert.equal(I.watchMatches([{id:'test',target:115}],[a],C.cheapestOffer,'2026-12-26').length,1);
assert.equal(I.watchMatches([{id:'test',target:115}],[a],C.cheapestOffer,'2027-01-10').length,0);
assert.deepEqual(I.priceFilter([a,b],{brand:'Y',min:'120',max:'200'},C.cheapestPrice),[b]);
assert.equal(I.compareRows([a,b]).find(r=>r.key==='length_mm').values[1],'Not listed');
assert.equal(C.checkCompatibility({gpu:a,case:b}).ok,false);
assert.deepEqual(C.decodeBuild('cpu:test@A',{test:a}),{});
assert.deepEqual(C.decodeBuild('gpu:test@%ZZ',{test:a}),{});
assert.equal(C.buildTotals({gpu:{component:a,offer:{price:1,bundle:true,stock:true}}}).chosenTotal,110);
assert.equal(I.marketStats(h.entries,catalog.generated_at).down,h.entries.filter(e=>e.date===catalog.generated_at.slice(0,10)&&e.change<0).length);
console.log('All 19 Price Intelligence assertions passed.');
const norm=I.normalizeCatalog(catalog.components);
assert.equal(new Set(norm.rows.map(c=>c.id)).size,catalog.components.length);
assert.equal(Object.keys(norm.aliases).length,26);
const alias=norm.aliases['case-valuetop-v200'];
const byId=Object.fromEntries(norm.rows.map(c=>[c.id,c]));
assert.equal(C.decodeBuild('case:case-valuetop-v200@PQS',byId,norm.aliases).case.component.name,alias.find(c=>c.offers.some(o=>o.shop==='PQS')).name);
assert.deepEqual(C.decodeBuild('case:case-thermaltake-arcus-380-tg-mid-tower@UCC',byId,norm.aliases),{});
console.log('Collision and legacy share safety assertions passed.');

const bundleFixture=[{id:'x',name:'CPU',offers:[{bundle:true,price:80,stock_label:'in'},{bundle:true,price:70,stock_label:'unknown'},{bundle:true,price:1,stock_label:'out'},{bundle:true,price:0,stock_label:'in'},{bundle:false,price:100,stock_label:'in'}]}];
const bundleResults=require('../js/intelligence.js').bundleOffers(bundleFixture);
require('node:assert/strict').deepEqual(bundleResults.map(x=>x.o.price),[80,70]);
require('node:assert/strict').deepEqual(require('../js/intelligence.js').bundleOffers(bundleFixture,true).map(x=>x.o.price),[80]);
console.log('Verified conditional bundle ranking and stock filtering.');

// Bundle merge: standalone combo listings join catalog bundle offers,
// dedupe by shop+URL+price, out-of-stock dropped, bundle query matching.
const intel=require('../js/intelligence.js');
const merged=intel.mergeBundleOffers(bundleFixture,[
 {title:'Ryzen 5 5600G + B450M Combo',shop:'Onix',price:29600,stock_label:'in',url:'https://www.onixbd.com/x',checked_at:'2026-12-29',type:'combo',includes:['Ryzen 5 5600G','B450M'],component_id:'x'},
 {title:'dup',shop:'Onix',price:29600,stock_label:'in',url:'https://www.onixbd.com/x',type:'combo'},
 {title:'oos combo',shop:'Onix',price:100,stock_label:'out',url:'https://www.onixbd.com/y',type:'combo'},
 {title:'bad price',shop:'Onix',price:0,stock_label:'in',url:'https://www.onixbd.com/z',type:'combo'},
]);
assert.deepEqual(merged.map(r=>r.price),[80,29600,70]);
assert.equal(merged[1].type,'combo');
assert.equal(intel.isBundleQuery('bundle'),true);
assert.equal(intel.isBundleQuery('5600g combo'),true);
assert.equal(intel.isBundleQuery('বান্ডেল'),true);
assert.equal(intel.isBundleQuery('ryzen 5600'),false);
assert.equal(intel.bundleMatches(merged[1],'bundle'),true);
assert.equal(intel.bundleMatches(merged[1],'5600g combo'),true);
assert.equal(intel.bundleMatches(merged[1],'intel bundle'),false);
console.log('Verified bundle merge, dedupe and bundle search matching.');

// Seller previews are source links, not claims of a reusable license.
const sellerPhoto={component_id:'test',approved:true,source_type:'seller',source_title:'Sample exact model',url:'https://example.com/model.webp',source:'https://example.com/model',credit:'Example'};
assert.equal(I.allowedImage(sellerPhoto,'test').license,null);
assert.equal(I.allowedImage(sellerPhoto,'test').seller,true);
assert.equal(I.allowedImage({...sellerPhoto,url:'https://other.example/model.webp'},'test'),null);
assert.equal(I.allowedImage({...sellerPhoto,source_title:''},'test'),null);
const fs=require('node:fs'),path=require('node:path');
for(const [id,photo] of Object.entries(images)){
 assert.ok(I.allowedImage(photo,id),id);
 if(photo.local_url)assert.ok(fs.existsSync(path.join(__dirname,'..',photo.local_url)),photo.local_url);
}
const index=require('../data/index.json');
assert.deepEqual(index.parts.flatMap(f=>require('../data/'+f)),catalog.components);
console.log('Verified seller-preview attribution, local images and snapshot parity.');
