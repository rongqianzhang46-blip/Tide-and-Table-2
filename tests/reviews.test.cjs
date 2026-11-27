const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes,createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const base=process.env.TIDE_TEST_URL||'http://localhost:8890/';
const php=process.env.TIDE_PHP||'/Applications/MAMP/bin/php/php8.3.36/bin/php';
function client(){
  const cookies=new Map();let csrf;
  return {get csrf(){return csrf;},async request(route,payload,headers={}){
    const form=payload instanceof URLSearchParams;
    const response=await fetch(new URL(route,base),{redirect:'manual',method:payload===undefined?'GET':'POST',headers:{Cookie:[...cookies].map(([k,v])=>`${k}=${v}`).join('; '),...(payload!==undefined&&!form?{'Content-Type':'application/json','X-CSRF-Token':csrf||''}:{}),...headers},body:payload===undefined?undefined:form?payload:JSON.stringify(payload)});
    for(const cookie of response.headers.getSetCookie()){const pair=cookie.split(';')[0];const eq=pair.indexOf('=');cookies.set(pair.slice(0,eq),pair.slice(eq+1));}
    const text=await response.text();let body;
    if(response.headers.get('content-type')?.includes('application/json'))body=JSON.parse(text);
    if(body?.csrf)csrf=body.csrf;
    return {status:response.status,body,text,response};
  }};
}
test('Ocean Reviews verified lifecycle, moderation, statistics, favorites, privacy and rate limits',async t=>{
  const prefix='__reviews_integration_'+randomBytes(8).toString('hex');
  const fixture=action=>JSON.parse(execFileSync(php,[path.join(root,'tests/review-fixture.php'),JSON.stringify({prefix,action})],{cwd:root,encoding:'utf8'}));
  const guest=client(),admin=client();
  const publicClient=client();
  const baseline=(await publicClient.request('api/foods.php')).body.dishes;
  const [a,b,c]=fixture('create');
  let adminCsrf;
  const issued=[];
  const status=async(order,to,expected=order.status)=>{
    const result=await admin.request('admin/update-order-status.php',new URLSearchParams({csrf:adminCsrf,id:String(order.id),status:to,expected_status:expected}));
    if(result.status===303)order.status=to;
    return result;
  };
  const makeOrder=async(ids=[a,b])=>{
    const items=ids.map(id=>({id,quantity:2}));
    const quote=(await guest.request('api/checkout.php',{items})).body.quote;
    const payload={items,fingerprint:quote.fingerprint,request_key:randomBytes(32).toString('hex'),customer_name:'Private Test Buyer',phone:'0900000000',delivery_address:'Private Test Campus Address',notes:prefix};
    const result=await guest.request('api/orders.php',payload);assert.equal(result.status,201,result.text);
    assert.match(result.body.order.review_url,/^review\.html#token=[a-f0-9]{64}$/);
    const order={id:result.body.order.id,status:'received',token:result.body.order.review_url.split('=')[1],payload,url:result.body.order.review_url};issued.push(order);return order;
  };
  const submit=(order,id,rating=5,extra={})=>guest.request('api/submit-review.php',{token:order.token,food_id:id,rating,...extra});
  const foods=async()=>(await publicClient.request('api/foods.php')).body.dishes;
  const food=async id=>(await foods()).find(row=>row.id===id);
  const favorites=async()=>(await publicClient.request('api/top-rated.php')).body.foods;
  const moderate=async(id,action)=>{
    const result=await admin.request('admin/review-action.php',new URLSearchParams({csrf:adminCsrf,id:String(id),action}));assert.equal(result.status,303,result.text);
  };
  try{
    await guest.request('api/checkout.php');
    let first;
    await t.test('Private links, no-review state and received/cancelled eligibility',async()=>{
      assert.equal((await food(a)).average_rating,null);assert.equal((await food(a)).review_count,0);
      assert.ok(!(await favorites()).some(row=>row.id===a));
      const invalid=await guest.request('api/submit-review.php',{token:'0'.repeat(64),food_id:a,rating:5});assert.equal(invalid.status,404);
      first=await makeOrder();
      const replay=await guest.request('api/orders.php',first.payload);assert.equal(replay.body.order.review_url,first.url);
      const info=await guest.request('api/review-eligibility.php',{token:first.token});assert.equal(info.status,200);assert.equal(info.body.can_review,false);assert.equal(info.body.items.length,2);
      for(const secret of ['Private Test Buyer','0900000000','Private Test Campus Address'])assert.ok(!info.text.includes(secret));
      assert.equal((await submit(first,a)).status,403);
      assert.equal((await guest.request('api/submit-review.php',{token:first.token,food_id:a,rating:5},{'X-CSRF-Token':'forged'})).status,403);
      for(const route of ['admin/reviews.php','admin/review-delete.php?id=1'])assert.equal((await publicClient.request(route)).status,303);
      for(const route of ['admin/review-action.php','admin/update-order-status.php'])assert.equal((await publicClient.request(route,new URLSearchParams({id:'1',action:'delete'}))).status,303);
      const login=await admin.request('admin/login.php');const token=login.text.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
      const logged=await admin.request('admin/login.php',new URLSearchParams({csrf:token,username:process.env.TIDE_ADMIN_USER||'president',password:process.env.TIDE_ADMIN_PASSWORD||'dsz524'}));assert.equal(logged.status,303);
      adminCsrf=(await admin.request('admin/orders.php')).text.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
      assert.equal((await admin.request('admin/update-order-status.php',new URLSearchParams({csrf:'forged',id:String(first.id),status:'completed',expected_status:'received'}))).status,403);
      assert.equal((await status(first,'cancelled')).status,303);assert.equal((await submit(first,a)).status,403);
      assert.equal((await status(first,'completed')).status,303);
      assert.equal((await status(first,'received','received')).status,409,'Stale status form cannot overwrite another update');
      assert.equal((await guest.request('api/review-eligibility.php',{token:first.token})).body.can_review,true);
    });
    let firstReview;
    await t.test('Strict validation, optional text/tags, persistence, uniqueness and public privacy',async()=>{
      assert.equal((await submit(first,c)).status,403);
      for(const rating of [0,6,2.5,'5',true])assert.equal((await submit(first,a,rating)).status,422);
      for(const tags of [['Unknown'],['Delicious','Delicious'],['Delicious','Great Portion','Worth the Price','Fresh Ingredients','Perfect Study Break','Would Order Again']])assert.equal((await submit(first,a,5,{tags})).status,422);
      assert.equal((await submit(first,a,5,{comment:'a'.repeat(501)})).status,422);
      assert.equal((await submit(first,a,5,{display_name:'n'.repeat(61)})).status,422);
      const comment='Lovely <img src=x onerror=alert(1)> meal';
      const result=await submit(first,a,5,{display_name:'<script>alert(1)</script>',comment,tags:['Delicious','Perfect Study Break'],order_id:1,status:'hidden'});
      assert.equal(result.status,201,result.text);firstReview=result.body.id;
      assert.equal((await submit(first,a,1)).status,409,'Multiple portions still permit one review');
      assert.equal((await submit(first,b,4)).status,201,'Text and tags are optional');
      const stored=fixture('inspect');const token=stored.tokens.find(row=>Number(row.order_id)===first.id);
      assert.equal(token.token_hash,createHash('sha256').update(first.token).digest('hex'));assert.notEqual(token.token_hash,first.token);
      assert.equal(stored.reviews.find(row=>Number(row.id)===firstReview).order_id,first.id);
      const result2=await publicClient.request(`api/reviews.php?food_id=${a}`);
      assert.equal(result2.body.reviews[0].comment,comment);assert.equal(result2.body.reviews[0].display_name,'<script>alert(1)</script>');
      assert.deepEqual([...result2.body.reviews[0].tags].sort(),['Delicious','Perfect Study Break'].sort());
      assert.equal(result2.body.reviews[0].verified_order,true);assert.equal(result2.body.distribution['5'],1);
      for(const key of ['order_id','phone','delivery_address','customer_name','token_hash'])assert.ok(!result2.text.includes('"'+key+'"'));
      assert.equal((await publicClient.request(`api/reviews.php?food_id=${b}`)).body.reviews[0].display_name,'Anonymous Ocean Guest');
      assert.equal((await publicClient.request(`api/reviews.php?food_id=${a}&sort=invalid`)).status,422);
    });
    await t.test('Different orders, raw average ranking, minimum counts and paginated review sorting',async()=>{
      const ratings=[[5,5,5],[4,5,4],[5,5,4],[5,5,5],[5,5,4],[5,5,4]];
      for(const values of ratings){const order=await makeOrder([a,b,c]);await status(order,'completed');for(const [index,id] of [a,b,c].entries())assert.equal((await submit(order,id,values[index])).status,201);}
      const extra=await makeOrder([b]);await status(extra,'completed');assert.equal((await submit(extra,b,5)).status,201);
      assert.equal((await food(a)).review_count,7);assert.equal((await food(a)).rating_sum,34);
      assert.equal((await food(b)).review_count,8);assert.equal((await food(b)).rating_sum,39);
      const ranked=await favorites();assert.deepEqual(ranked.slice(0,3).map(row=>row.id),[b,a,c]);
      const recent=await publicClient.request(`api/reviews.php?food_id=${a}`);assert.equal(recent.body.reviews.length,5);assert.equal(recent.body.pages,2);
      assert.equal((await publicClient.request(`api/reviews.php?food_id=${a}&page=2`)).body.reviews.length,2);
      assert.equal((await publicClient.request(`api/reviews.php?food_id=${a}&sort=highest`)).body.reviews[0].rating,5);
      assert.equal((await publicClient.request(`api/reviews.php?food_id=${a}&sort=lowest`)).body.reviews[0].rating,4);
    });
    await t.test('Admin search, filters, escaping, CSRF and hide/restore/delete update statistics',async()=>{
      const listing=await admin.request('admin/reviews.php?q='+encodeURIComponent(prefix));assert.equal(listing.status,200);assert.ok(listing.text.includes('Reviews Management'));
      const detail=await admin.request(`admin/reviews.php?id=${firstReview}`);assert.ok(detail.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!detail.text.includes('<script>alert(1)</script>'));
      assert.ok(!detail.text.includes(first.token));assert.ok(!detail.text.includes('0900000000'));
      assert.equal((await admin.request('admin/review-action.php',new URLSearchParams({csrf:'forged',id:String(firstReview),action:'hide'}))).status,403);
      const original=fixture('inspect').reviews.find(row=>Number(row.id)===firstReview);
      await moderate(firstReview,'hide');assert.equal((await food(a)).review_count,6);assert.equal((await food(a)).rating_sum,29);
      assert.ok(!(await publicClient.request(`api/reviews.php?food_id=${a}`)).body.reviews.some(row=>row.id===firstReview));
      assert.equal((await submit(first,a)).status,409,'Hidden review still consumes its order-food slot');
      const filtered=await admin.request(`admin/reviews.php?food_id=${a}&rating=5&status=hidden&q=${encodeURIComponent(prefix)}`);assert.ok(filtered.text.includes(`data-review-id="${firstReview}"`));
      await moderate(firstReview,'restore');assert.equal((await food(a)).review_count,7);
      const confirm=await admin.request(`admin/review-delete.php?id=${firstReview}`);assert.equal(confirm.status,200);assert.equal((await food(a)).review_count,7,'Opening confirmation is not a deletion');
      await moderate(firstReview,'delete');assert.equal((await food(a)).review_count,6);assert.equal((await submit(first,a)).status,409);
      assert.equal((await admin.request('admin/review-action.php',new URLSearchParams({csrf:adminCsrf,id:String(firstReview),action:'restore'}))).status,409,'Deleted reviews cannot be restored or resubmitted');
      const archived=fixture('inspect').reviews.find(row=>Number(row.id)===firstReview);assert.equal(archived.comment,original.comment);assert.equal(archived.rating,original.rating);assert.equal(archived.status,'deleted');
    });
    await t.test('Cancelling orders and archiving foods remove ratings/favorites without destroying history',async()=>{
      const cReviews=fixture('inspect').reviews.filter(row=>row.food_id===c).slice(0,4);
      for(const row of cReviews)await moderate(row.id,'hide');
      assert.equal((await food(c)).review_count,2);assert.ok(!(await favorites()).some(row=>row.id===c),'Two reviews do not qualify');
      await moderate(cReviews[0].id,'restore');assert.equal((await food(c)).review_count,3);assert.ok((await favorites()).some(row=>row.id===c),'Three reviews qualify');
      for(const row of cReviews.slice(1))await moderate(row.id,'restore');
      const order=issued[1];const before=(await food(b)).review_count;
      await status(order,'cancelled');assert.equal((await food(b)).review_count,before-1);
      await status(order,'completed');assert.equal((await food(b)).review_count,before);
      const deleted=await admin.request('admin/delete.php',new URLSearchParams({csrf:adminCsrf,id:String(c)}));assert.equal(deleted.status,303);
      assert.ok(!(await favorites()).some(row=>row.id===c));assert.equal((await publicClient.request(`api/reviews.php?food_id=${c}`)).status,404);
      assert.ok(fixture('inspect').reviews.some(row=>row.food_id===c),'Historical reviews survive food soft deletion');
    });
    await t.test('Concurrent submissions are unique and administrator link recovery revokes the old token',async()=>{
      const order=await makeOrder([a]);await status(order,'completed');
      const one=client(),two=client();await one.request('api/checkout.php');await two.request('api/checkout.php');
      const payload={token:order.token,food_id:a,rating:5,comment:'🌊'.repeat(500)};
      const pair=await Promise.all([one.request('api/submit-review.php',payload),two.request('api/submit-review.php',payload)]);
      assert.deepEqual(pair.map(result=>result.status).sort(),[201,409]);
      assert.equal((await publicClient.request('admin/create-review-link.php',new URLSearchParams({id:String(order.id)}))).status,303);
      assert.equal((await admin.request('admin/create-review-link.php',new URLSearchParams({csrf:'forged',id:String(order.id)}))).status,403);
      assert.equal((await admin.request('admin/create-review-link.php',new URLSearchParams({csrf:adminCsrf,id:String(order.id)}))).status,303);
      const details=await admin.request(`admin/orders.php?id=${order.id}`);
      const replacement=details.text.match(/id="admin-private-link" readonly value="\.\.\/review\.html#token=([a-f0-9]{64})"/)[1];
      assert.notEqual(replacement,order.token);
      assert.equal((await guest.request('api/review-eligibility.php',{token:order.token})).status,404);
      assert.equal((await guest.request('api/review-eligibility.php',{token:replacement})).status,200);
      assert.equal((await guest.request('api/submit-review.php',{...payload,token:replacement})).status,409);
      assert.ok(!(await admin.request('admin/orders.php')).text.includes(replacement),'Order list never contains the private token');
      assert.ok(!(await admin.request(`admin/orders.php?id=${order.id}`)).text.includes(replacement),'Raw link is displayed once after explicit creation only');
    });
    await t.test('Persistent token-based submission limits cannot be bypassed with a new guest session',async()=>{
      const order=await makeOrder([a]);await status(order,'completed');
      for(let i=0;i<20;i++)assert.equal((await submit(order,a,0)).status,422);
      assert.equal((await submit(order,a,0)).status,429);
      const another=client();await another.request('api/checkout.php');
      assert.equal((await another.request('api/submit-review.php',{token:order.token,food_id:a,rating:5})).status,429);
    });
  } finally {
    const removed=fixture('cleanup');console.log(`Removed ${removed.reviews.length} temporary reviews and ${removed.order_count} temporary orders.`);
    assert.deepEqual((await publicClient.request('api/foods.php')).body.dishes,baseline,'All original foods and their review statistics are unchanged');
  }
});
