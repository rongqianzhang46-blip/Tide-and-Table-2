const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {documentFrom}=require('./helpers/dom-model.cjs');const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function screen(search='?page=2&category=Main+Dishes&q=Rice&sort=top_rated',storage=new Map()){
  const document=documentFrom(html),calls=[],navigations=[],listeners=new Map();
  const location={pathname:'/index.html',search,hash:'#menu',assign:url=>navigations.push(url)};
  const window={location,history:{replaceState(_a,_b,url){const parsed=new URL(url,'http://localhost:8890');location.pathname=parsed.pathname;location.search=parsed.search;location.hash=parsed.hash;},pushState(){}},matchMedia:()=>({matches:true,addEventListener(){}}),crypto:require('node:crypto').webcrypto,addEventListener:(name,fn)=>{const group=listeners.get(name)||[];group.push(fn);listeners.set(name,group);},dispatchEvent:event=>(listeners.get(event.type)||[]).forEach(fn=>fn(event))};
  const context=vm.createContext({window,document,location,URLSearchParams,Event,AbortController,setTimeout,clearTimeout,requestAnimationFrame:()=>0,getComputedStyle:()=>({transform:'none'}),console,
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    fetch:async route=>{calls.push(route);const q=new URL(route,'http://localhost:8890').searchParams;const number=Math.min(3,Math.max(1,Number(q.get('page'))||1));const start=(number-1)*6;
      return {ok:true,json:async()=>({dishes:Array.from({length:Math.min(6,14-start)},(_,i)=>({id:start+i+1,name:'Rice '+(start+i+1),category:'Main Dishes',description:'A warm meal',note:'Fresh',image_path:'images/ramen.jpg',price:100})),pagination:{page:number,pages:3,per_page:6,total:14,total_all:20,categories:['Main Dishes','Desserts'],category:q.get('category')||'All',q:q.get('q')||'',sort:q.get('sort')||'default'}})};
    }});
  vm.runInContext(fs.readFileSync(path.join(root,'cart.js'),'utf8'),context);
  vm.runInContext(fs.readFileSync(path.join(root,'script.js'),'utf8'),context);await tick();
  return {document,calls,navigations,window,storage,context};
}
test('Page buttons navigate whole documents with filter/search/sort intact; cart and coupon survive reload',async()=>{
  const app=await screen();const doc=app.document;assert.equal(doc.getElementById('food-grid').children.length,6);assert.equal(doc.getElementById('food-grid').children[0].id,'dish-7');
  assert.equal(doc.getElementById('menu-sort').value,'top_rated');assert.equal(doc.querySelector('[data-category="Main Dishes"]').getAttribute('aria-pressed'),'true');
  assert.equal(doc.getElementById('pagination').querySelector('[aria-current="page"]').textContent,'2');
  await doc.getElementById('food-grid').children[0].querySelector('.cart-add').fire('click');app.window.TideCart.add(7);app.window.TideCart.coupon('OCEAN10');
  for(const [label,page] of [['Previous menu page','1'],['Next menu page','3'],['Menu page 2','2']]){
    await doc.getElementById('pagination').querySelector('[aria-label="'+label+'"]').fire('click');
    const url=new URL(app.navigations.at(-1),'http://localhost:8890');assert.equal(url.searchParams.get('page'),page);assert.equal(url.searchParams.get('category'),'Main Dishes');assert.equal(url.searchParams.get('q'),'Rice');assert.equal(url.searchParams.get('sort'),'top_rated');assert.equal(url.hash,'#menu');
  }
  assert.equal(app.calls.length,1,'Pagination does not perform an in-place API switch');
  const next=await screen(new URL(app.navigations[1],'http://localhost').search,app.storage);
  assert.equal(next.document.getElementById('food-grid').children[0].id,'dish-13');assert.equal(next.window.TideCart.items()[0].quantity,2);assert.equal(next.window.TideCart.coupon(),'OCEAN10');
  const sort=doc.getElementById('menu-sort');sort.value='most_reviewed';await sort.fire('change');await tick();
  assert.equal(new URL(app.window.location.search,'http://localhost').searchParams.get('page'),'1');
  assert.ok(app.calls.at(-1).includes('q=Rice'));assert.ok(app.calls.at(-1).includes('sort=most_reviewed'));
  vm.runInContext("applyMenuCategory(document.querySelector('[data-category=\"Desserts\"]'))",app.context);await tick();
  assert.equal(new URLSearchParams(app.window.location.search).get('category'),'Desserts');assert.equal(new URLSearchParams(app.window.location.search).get('sort'),'most_reviewed');
});
test('First/last boundaries disable arrows and the PHP-normalized page is marked and saved in URL',async()=>{
  const first=await screen('?page=1');const buttons=first.document.getElementById('pagination').querySelectorAll('button');assert.equal(buttons[0].disabled,true);await buttons[0].fire('click');assert.equal(first.navigations.length,0);
  const last=await screen('?page=999');const end=last.document.getElementById('pagination').querySelectorAll('button');assert.equal(end.at(-1).disabled,true);assert.equal(last.document.getElementById('food-grid').children.length,2);assert.equal(last.document.querySelector('[aria-current="page"]').textContent,'3');assert.equal(new URLSearchParams(last.window.location.search).get('page'),'3');
});
test('Pagination navigations land at menu; refreshing from menu returns to top',()=>{
  const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for(const mobile of [false,true]){
    for(const [navigationType,expectedTop] of [['navigate',mobile?512:600],['reload',0]]){
      const calls=[],events={};const window={scrollY:100,location:{search:'?page=2&q=Rice',pathname:'/index.html',hash:'#menu'},history:{replaceState(...args){calls.push(args[2]);}},scrollTo:options=>calls.push(options),addEventListener:(name,fn)=>events[name]=fn,getComputedStyle:()=>({display:mobile?'flex':'none'}),performance:{getEntriesByType:()=>[{type:navigationType}]}};
      const document={getElementById:()=>({getBoundingClientRect:()=>({top:500})}),querySelector:()=>({getBoundingClientRect:()=>({height:72})})};
      vm.runInNewContext(source,{window,document,URLSearchParams});assert.equal(window.history.scrollRestoration,'manual');
      if(navigationType==='reload')assert.equal(calls[0],'/index.html?page=2&q=Rice');
      events.load();const loadCall=calls.at(-1);assert.equal(loadCall.behavior,'instant');assert.equal(loadCall.top,expectedTop);
      events.pageshow();const showCall=calls.at(-1);assert.equal(showCall.behavior,'instant');assert.equal(showCall.top,expectedTop);
    }
  }
  const window={location:{search:'',hash:''},addEventListener:()=>assert.fail('Initial home must not force scrolling')};
  vm.runInNewContext(source,{window,URLSearchParams,performance:{}});
});
