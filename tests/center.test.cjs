const {test}=require('node:test');
const assert=require('node:assert/strict');
const {documentFrom}=require('./helpers/dom-model.cjs');
const base=process.env.TIDE_TEST_URL||'http://localhost:8890/';
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');

function requester(){
  const cookies=new Map();
  return async(route,body,headers={})=>{
    const response=await fetch(new URL(route,base),{redirect:'manual',method:body?'POST':'GET',headers:{Cookie:[...cookies].map(([key,value])=>`${key}=${value}`).join('; '),...headers},body});
    for(const header of response.headers.getSetCookie()){const pair=header.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
    const text=await response.text();return {response,text,doc:documentFrom(text)};
  };
}
test('Unified center preserves guest cart, admin authentication, tabs, filters and CSRF',async()=>{
  const request=requester();
  const center='admin/center.php';
  let result=await request(center);
  assert.equal(result.response.status,200);
  assert.ok(result.doc.getElementById('username'));
  assert.ok(result.doc.getElementById('password'));
  assert.equal(result.doc.querySelectorAll('.center-tabs a').length,0,'Initial admin screen shows only login, without functional tabs');
  result=await request(center+'?tab=cart');
  assert.equal(result.response.status,200);
  assert.match(result.response.headers.get('cache-control'),/no-store/);
  assert.equal(result.response.headers.get('x-frame-options'),'DENY');
  assert.equal(result.doc.querySelectorAll('.center-tabs a').length,0,'Guest cart does not expose management tabs');
  assert.equal(result.doc.getElementById('cart-app-root').getAttribute('content'),'../');
  assert.ok(result.doc.getElementById('checkout-form'));
  assert.equal(result.doc.querySelector('.shop-header'),null,'Only the unified header is shown');
  assert.ok(result.doc.querySelector('script[src="../cart.js?v='+result.doc.querySelector('script').getAttribute('src').split('?v=')[1]+'"]'));
  assert.equal((await request(center+'?tab=../../config/database.php')).response.status,404);
  for(const tab of ['orders','reviews','menu']){
    const denied=await request(center+'?tab='+tab);
    assert.equal(denied.response.status,303);assert.equal(denied.response.headers.get('location'),'center.php?tab=login&next='+tab);
  }
  result=await request(center+'?tab=login&next=orders');
  assert.equal(result.doc.querySelectorAll('.center-tabs a').length,0);
  const form=result.doc.querySelector('form');
  assert.equal(form.getAttribute('action'),'center.php?tab=login&next=orders');
  const token=form.querySelector('[name="csrf"]').value;
  result=await request(center+'?tab=login&next=orders',new URLSearchParams({csrf:'forged',username:'president',password:'irrelevant'}));assert.equal(result.response.status,403);
  result=await request(center+'?tab=login&next=orders',new URLSearchParams({csrf:token,username:process.env.TIDE_ADMIN_USER||'president',password:process.env.TIDE_ADMIN_PASSWORD||'dsz524'}));
  assert.equal(result.response.status,303);assert.equal(result.response.headers.get('location'),'center.php?tab=orders');
  result=await request(center+'?tab=orders');assert.equal(result.response.status,200);
  assert.equal(result.doc.querySelectorAll('.center-tabs a').length,4,'Tabs appear after successful authentication');
  assert.ok(result.text.includes('Guest orders'));assert.equal(result.doc.querySelector('[aria-current="page"]').textContent,'Orders');
  assert.equal(result.doc.querySelector('.skip-link').getAttribute('href'),'#admin-main');
  assert.equal((await request('admin/index.php')).response.status,200,'Original backend shares the same admin session');
  result=await request(center+'?tab=reviews&q=%3Cscript%3E&rating=5&status=hidden');
  assert.equal(result.response.status,200);
  const filters=result.doc.querySelector('.review-filter');assert.equal(filters.getAttribute('action'),'center.php');assert.equal(filters.querySelector('[name="tab"]').value,'reviews');
  assert.equal(filters.querySelector('[name="q"]').value,'<script>');assert.ok(!result.text.includes('<script>alert'));
  const csrf=result.doc.querySelector('[name="csrf"]').value;
  for(const tab of ['order-status','review-action','review-link','logout']){
    const blocked=await request(center+'?tab='+tab,new URLSearchParams({csrf:'forged',id:'1',action:'delete',status:'completed'}));assert.equal(blocked.response.status,403);
  }
  result=await request(center+'?tab=menu');assert.equal(result.response.status,200);assert.ok(result.doc.getElementById('food-count'));
  assert.ok(result.doc.querySelector('a[href="center.php?tab=food"]'));
  result=await request(center+'?tab=logout',new URLSearchParams({csrf}));assert.equal(result.response.status,303);assert.equal(result.response.headers.get('location'),'center.php?tab=login');
  result=await request(center+'?tab=login');assert.equal(result.doc.querySelectorAll('.center-tabs a').length,0,'Logout returns to the login-only interface');
  assert.equal((await request(center+'?tab=orders')).response.status,303);
  assert.equal((await request(center+'?tab=reviews')).response.status,303);
  assert.equal((await request(center+'?tab=cart')).response.status,200,'Cart remains available after admin logout');
});

test('Unified center submits status updates, private links and review moderation within its own routes',async()=>{
  const prefix='__reviews_integration_'+randomBytes(8).toString('hex');
  const fixture=action=>JSON.parse(execFileSync(process.env.TIDE_PHP||'/Applications/MAMP/bin/php/php8.3.36/bin/php',[path.join(root,'tests/review-fixture.php'),JSON.stringify({prefix,action})],{cwd:root,encoding:'utf8'}));
  const request=requester();const center='admin/center.php';
  const before=await (await fetch(new URL('api/foods.php',base))).json();
  const [foodId]=fixture('create');
  try{
    const settings=JSON.parse((await request('api/checkout.php')).text);
    const post=async(route,payload)=>request(route,JSON.stringify(payload),{'Content-Type':'application/json','X-CSRF-Token':settings.csrf});
    const items=[{id:foodId,quantity:1}];
    const quote=JSON.parse((await post('api/checkout.php',{items})).text).quote;
    const placed=await post('api/orders.php',{items,fingerprint:quote.fingerprint,request_key:randomBytes(32).toString('hex'),customer_name:'Test Center Guest',phone:'0900000000',delivery_address:'Test Center Campus',notes:prefix});
    assert.equal(placed.response.status,201);
    const order=JSON.parse(placed.text).order;
    const login=await request(center+'?tab=login');const token=login.doc.querySelector('[name="csrf"]').value;
    await request(center+'?tab=login',new URLSearchParams({csrf:token,username:process.env.TIDE_ADMIN_USER||'president',password:process.env.TIDE_ADMIN_PASSWORD||'dsz524'}));
    let result=await request(center+'?tab=orders&id='+order.id);
    const csrf=result.doc.querySelector('[name="csrf"]').value;
    assert.equal(result.doc.querySelector('form[action="center.php?tab=order-status"]').getAttribute('method'),'post');
    result=await request(center+'?tab=order-status',new URLSearchParams({csrf,id:String(order.id),status:'completed',expected_status:'received'}));
    assert.equal(result.response.status,303);assert.equal(result.response.headers.get('location'),'center.php?tab=orders&id='+order.id);
    const tokenValue=order.review_url.split('=')[1];
    const reviewed=await post('api/submit-review.php',{token:tokenValue,food_id:foodId,rating:5,comment:'Center moderation test'});
    assert.equal(reviewed.response.status,201);const reviewId=JSON.parse(reviewed.text).id;
    result=await request(center+'?tab=reviews&id='+reviewId);
    assert.equal(result.response.status,200);assert.ok(result.doc.querySelector('form[action="center.php?tab=review-action"]'));
    for(const action of ['hide','restore','delete']){
      result=await request(center+'?tab=review-action',new URLSearchParams({csrf,id:String(reviewId),action}));
      assert.equal(result.response.status,303);assert.equal(result.response.headers.get('location'),'center.php?tab=reviews');
    }
    result=await request(center+'?tab=review-link',new URLSearchParams({csrf,id:String(order.id)}));
    assert.equal(result.response.status,303);assert.equal(result.response.headers.get('location'),'center.php?tab=orders&id='+order.id);
    result=await request(center+'?tab=orders&id='+order.id);
    assert.match(result.doc.getElementById('admin-private-link').value,/^\.\.\/review\.html#token=[a-f0-9]{64}$/);
    await request(center+'?tab=logout',new URLSearchParams({csrf}));
  }finally{
    fixture('cleanup');
    assert.deepEqual(await (await fetch(new URL('api/foods.php',base))).json(),before);
  }
});
