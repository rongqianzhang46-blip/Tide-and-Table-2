const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {documentFrom}=require('./helpers/dom-model.cjs');
const root=path.resolve(__dirname,'..');const source=fs.readFileSync(path.join(root,'reviews.js'),'utf8');
const tags=['Delicious','Great Portion','Worth the Price','Fresh Ingredients','Perfect Study Break','Would Order Again','Too Salty','Too Sweet','Small Portion','Could Be Better'];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function screen(page='review.html',state='completed',favorites=[]){
  const document=documentFrom(fs.readFileSync(path.join(root,page),'utf8'));
  const calls=[];let fail=false;
  const food={id:1,name:'Test <script>dish</script>',image_path:'images/ramen.jpg',price:100,average_rating:4.75,review_count:4,rating_sum:19};
  const window={TideCart:{add:()=>true}};
  const context=vm.createContext({window,document,location:{hash:'#token='+'a'.repeat(64)},URLSearchParams,AbortController,setTimeout,clearTimeout,Intl,Date,console,
    fetch:async(route,options)=>{
      const payload=options.body?JSON.parse(options.body):null;calls.push({route,payload});let value,status=200;
      if(route==='api/checkout.php')value={csrf:'token'};
      else if(route==='api/review-eligibility.php')value={order_reference:'TT-000100',status:state,can_review:state==='completed',allowed_tags:tags,items:[{id:1,name:food.name,image_path:food.image_path,reviewed:false},{id:2,name:'Already reviewed dish',image_path:food.image_path,reviewed:true}]};
      else if(route==='api/submit-review.php'){status=fail?503:201;value=fail?{error:'Please try again. Input is kept.'}:{message:'Thank you for sharing a little wave of feedback!'};}
      else if(route==='api/top-rated.php')value={foods:favorites};
      else if(route.startsWith('api/reviews.php'))value={food,distribution:{1:0,2:0,3:0,4:1,5:3},total:4,page:1,pages:2,reviews:[{id:1,display_name:'<script>Guest</script>',rating:5,comment:'Lovely <img src=x onerror=alert(1)>',tags:['Delicious'],verified_order:true,created_at:'2026-11-26T00:00:00+00:00'}]};
      else throw Error(route);
      return {ok:status<400,status,json:async()=>value};
    },
  });vm.runInContext(source,context);
  return {document,window,calls,fail:value=>{fail=value;}};
}
test('Uncompleted order has no review form; reviewed dishes cannot be submitted again',async()=>{
  const app=screen('review.html','received');await tick();
  assert.equal(app.document.querySelectorAll('.ocean-review-form').length,0);
  assert.match(app.document.getElementById('eligibility-status').textContent,/once your order is completed/);
});
test('Real review markup supports rating preview, required selection, tag limit, Unicode count and failure retention',async()=>{
  const app=screen();await tick();const doc=app.document;
  const form=doc.querySelector('.ocean-review-form');assert.ok(form);
  assert.equal(doc.querySelectorAll('.ocean-review-form').length,1);
  await form.fire('submit');assert.ok(!app.calls.some(call=>call.route==='api/submit-review.php'));
  const options=form.querySelectorAll('.starfish-option');assert.equal(options.length,5);
  await options[3].fire('pointerenter');assert.match(form.querySelector('.rating-label').textContent,/Loved It/);
  const rating=options[4].querySelector('input');rating.checked=true;await rating.fire('change');
  assert.equal(options.filter(option=>option.classList.contains('selected')).length,5);
  assert.match(form.querySelector('.rating-label').textContent,/Absolutely Amazing/);
  await form.querySelector('.starfish-options').fire('pointerleave');assert.equal(options[4].classList.contains('selected'),true);
  const checks=form.querySelectorAll('[name="tags"]');
  for(const checkbox of checks.slice(0,6)){checkbox.checked=true;await checkbox.fire('change');}
  assert.equal(checks.filter(input=>input.checked).length,5);assert.match(form.querySelector('.review-form-status').textContent,/up to five/);
  const comment=form.querySelector('[name="comment"]');comment.value='海'.repeat(501);await comment.fire('input');assert.match(form.querySelector('.review-character-count').textContent,/501 \/ 500/);
  await form.fire('submit');assert.ok(!app.calls.some(call=>call.route==='api/submit-review.php'));
  comment.value='A lovely meal 🌊';await comment.fire('input');
  form.querySelector('[name="display_name"]').value='Ocean Guest';
  app.fail(true);await form.fire('submit');
  assert.equal(comment.value,'A lovely meal 🌊');assert.equal(rating.checked,true);assert.equal(form.querySelector('[type="submit"]').disabled,false);
  app.fail(false);await form.fire('submit');
  assert.equal(doc.querySelectorAll('.ocean-review-form').length,0);assert.match(doc.querySelector('.review-form-card').textContent,/Thank you for sharing/);
  const submission=app.calls.filter(call=>call.route==='api/submit-review.php').at(-1).payload;assert.equal(submission.rating,5);assert.equal(submission.tags.length,5);
});
test('Public modal escapes reviews, displays distribution and sends safe sort/page queries',async()=>{
  const app=screen('index.html');await tick();
  assert.match(app.document.getElementById('favorites-status').textContent,/still waiting to be discovered/);
  app.window.OceanReviews.open(1);await tick();
  assert.equal(app.document.getElementById('ocean-reviews-dialog').open,true);
  assert.equal(app.document.getElementById('rating-distribution').querySelectorAll('progress').length,5);
  const list=app.document.getElementById('review-list');assert.equal(list.querySelectorAll('script,img').length,0);assert.match(list.textContent,/<script>Guest<\/script>/);
  const sort=app.document.getElementById('review-sort');sort.value='lowest';await sort.fire('change');await tick();
  assert.ok(app.calls.some(call=>call.route.includes('sort=lowest')));
  await app.document.getElementById('review-pagination').querySelectorAll('button')[1].fire('click');await tick();assert.ok(app.calls.some(call=>call.route.includes('page=2')));
});
test('Food sorting compares unrounded fractions, puts unrated last and uses stable IDs',()=>{
  const app=screen();const compare=app.window.OceanReviews.compareFoods;
  const a={id:1,review_count:5,rating_sum:24},b={id:2,review_count:8,rating_sum:38},none={id:0,review_count:0,rating_sum:0};
  assert.ok(compare(a,b,'top_rated')<0,'4.8 outranks 4.75 even though both display 4.8 and the latter has more reviews');
  assert.ok(compare(a,none,'top_rated')<0);assert.ok(compare(b,a,'most_reviewed')<0);
  assert.ok(compare(a,{...a,id:3},'top_rated')<0);
  assert.ok(app.window.OceanReviews.summary({name:'Meal',average_rating:4.35,rating_sum:87,review_count:20}).includes('4.4 / 5'));
});

test('Ocean Favorites renders ranked meal cards with working review and cart actions',async()=>{
  const favorites=Array.from({length:3},(_,index)=>({id:index+1,name:`Favorite ${index+1}`,image_path:'images/ramen.jpg',price:100,average_rating:5,review_count:3,rating_sum:15}));
  const app=screen('index.html','completed',favorites);await tick();
  const grid=app.document.getElementById('favorites-grid');assert.equal(grid.children.length,3);
  for(const title of ['Ocean Champion','Campus Favorite','Rising Tide'])assert.ok(grid.textContent.includes(title));
  await grid.children[0].querySelector('.favorite-add').fire('click');assert.match(app.document.getElementById('favorites-status').textContent,/Favorite 1 added/);
  await grid.children[0].querySelector('.review-summary').fire('click');await tick();assert.equal(app.document.getElementById('ocean-reviews-dialog').open,true);
});

test('Full homepage filters and sorts before pagination',async()=>{
  const document=documentFrom(fs.readFileSync(path.join(root,'index.html'),'utf8'));
  const listeners=new Map(),storage=new Map();
  const window={location:{hash:''},history:{pushState(){}},matchMedia:()=>({matches:true,addEventListener(){}}),crypto:require('node:crypto').webcrypto,addEventListener:(event,handler)=>{const group=listeners.get(event)||[];group.push(handler);listeners.set(event,group);},dispatchEvent:event=>(listeners.get(event.type)||[]).forEach(fn=>fn(event))};
  const foods=Array.from({length:20},(_,index)=>({id:index+1,name:`Food ${index+1}`,description:'Test description',category:index%2?'Desserts':'Main Dishes',price:100,image_path:'images/ramen.jpg',note:'',review_count:3,average_rating:(index%5)+1,rating_sum:((index%5)+1)*3}));
  const context=vm.createContext({window,document,location:window.location,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},Event,URLSearchParams,AbortController,setTimeout,clearTimeout,requestAnimationFrame:()=>0,getComputedStyle:()=>({transform:'none'}),console,
    fetch:async route=>({ok:true,json:async()=>route==='api/top-rated.php'?{foods:[]}:{dishes:foods}}),
  });
  vm.runInContext(fs.readFileSync(path.join(root,'cart.js'),'utf8'),context);
  vm.runInContext(source,context);
  vm.runInContext(fs.readFileSync(path.join(root,'script.js'),'utf8'),context);
  await tick();
  assert.equal(document.getElementById('food-grid').children.length,6);
  const sort=document.getElementById('menu-sort');sort.value='top_rated';await sort.fire('change');
  assert.equal(document.getElementById('food-grid').children[0].id,'dish-5');
  const dessert=document.querySelector('[data-category="Desserts"]');
  vm.runInContext("applyMenuCategory(document.querySelector('[data-category=\"Desserts\"]'))",context);
  const visible=document.getElementById('food-grid').children;
  assert.ok(visible.every(card=>Number(card.id.replace('dish-',''))%2===0));assert.equal(visible[0].id,'dish-10');
  vm.runInContext('currentPage=2;renderMenu()',context);assert.equal(document.getElementById('food-grid').children.length,4);
  sort.value='most_reviewed';await sort.fire('change');assert.equal(vm.runInContext('currentPage',context),1);
  sort.value='top_rated';await sort.fire('change');

});
