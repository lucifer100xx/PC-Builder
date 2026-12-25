/* Optional DOM integration test. npm install --no-save jsdom@26 */
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),errors=[];
const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{url:'https://pcbuilder.test/',runScripts:'outside-only',virtualConsole:vc,beforeParse(w){
 w.fetch=async file=>{const p=path.resolve(root,String(file));try{return{ok:true,json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))}}catch{return{ok:false,status:404}}};
 w.scrollTo=()=>{};w.confirm=()=>true;w.alert=()=>{};
}});
const w=dom.window,d=w.document,$=s=>d.querySelector(s),sleep=n=>new Promise(r=>setTimeout(r,n));
for(const f of ['js/config.js','js/core.js','js/intelligence.js','js/app.js'])w.eval(fs.readFileSync(path.join(root,f),'utf8'));
(async()=>{
 for(let i=0;i<40&&!$('#list .mini');i++)await sleep(50);
 assert.ok($('#market-overview').textContent.includes('Today’s market'));
 assert.equal(d.querySelectorAll('#list .mini').length,48);
 assert.ok(!$('#list-empty').hidden===false);
 $('#search').value='Ryzen 5 5600X';$('#search').dispatchEvent(new w.Event('input',{bubbles:true}));await sleep(250);
 assert.ok($('#list-title').textContent.includes('Ryzen 5 5600X'));
 const photo=$('#featured img')||$('#list img');assert.ok(photo&&photo.src.toLowerCase().includes('5600x'));
 $('#featured [data-detail]').click();assert.equal($('#view-detail').hidden,false);
 assert.ok($('#detail-body').textContent.includes('Price history'));
 $('#detail-body [data-fav]').click();d.querySelector('.bottomnav [data-view=profile]').click();
 assert.ok($('#saved-area').textContent.includes('5600X'));
 const target=$('[data-target]');target.value='20000';target.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(JSON.parse(w.localStorage.getItem('pcbuilder-v2-favourites'))[0].target,20000);
 d.querySelector('.bottomnav [data-view=home]').click();
 $('#search').value='';$('#search').dispatchEvent(new w.Event('input',{bubbles:true}));await sleep(250);
 const first=$('#list [data-spec]');first.click();d.querySelector('.bottomnav [data-view=compare]').click();
 assert.ok($('#spec-compare table'));d.querySelector('.bottomnav [data-view=home]').click();
 $('#filter-open').click();$('#min-price').value='1000';$('#max-price').value='2000';$('#filter-apply').click();
 assert.ok($('#filter-sheet').hidden);assert.ok(!$('#list-empty').hidden===false||$('#list').children.length>0);
 const build=$('#list [data-add]');assert.ok(build);build.click();assert.equal($('#view-build').hidden,false);assert.ok($('#build-totals').textContent.includes('Cheapest mix'));
 $('#build-name').value='Test build';$('#save-build').click();assert.equal(JSON.parse(w.localStorage.getItem('pcbuilder-v2-builds')).length,1);
 $('#theme-toggle').click();assert.equal(d.documentElement.dataset.theme,'dark');
 assert.equal(errors.length,0,errors.map(x=>x.message).join('\n'));console.log('DOM flow passed: boot, search/image, details/history, save/target, compare, filter, build, save build, theme.');
 dom.window.close();
})().catch(e=>{console.error(e,errors.map(x=>x.stack));dom.window.close();process.exitCode=1});
