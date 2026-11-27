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
test('Admin navigation is separate from customer shopping and preserves authentication, filters and CSRF',async()=>{
  const request=requester();
  const center='admin/center.php';
  let result=await request(center);
  assert.equal(result.response.status,200);
  assert.ok(result.doc.getElementById('username'));
  assert.ok(result.doc.getElementById('password'));
  assert.equal(result.doc.querySelectorAll('.center-tabs a').length,0,'Initial admin screen shows only login, without functional tabs');
  assert.match(result.doc.querySelector('.center-brand').textContent,/ADMIN CENTER/);
  assert.equal(result.doc.querySelector('[data-cart-count]'),null);
  result=await request(center+'?tab=cart');
  assert.equal(result.response.status,303);
  assert.equal(result.response.headers.get('location'),'../cart.html');
  result=await request('cart.html');
  assert.equal(result.response.status,200);
  assert.ok(result.doc.getElementById('checkout-form'));
  assert.ok(result.doc.querySelector('.shop-header'));
  assert.equal(result.doc.querySelector('.center-header'),null);
  assert.ok(result.doc.querySelector('script[src="cart.js?v='+result.doc.querySelector('script').getAttribute('src').split('?v=')[1]+'"]'));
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
  assert.equal(result.doc.querySelectorAll('.center-tabs a').length,3,'Only management tabs appear after authentication');
  assert.ok(result.text.includes('Guest orders'));assert.equal(result.doc.querySelector('[aria-current="page"]').textContent,'Orders');
  assert.equal(result.doc.querySelector('.skip-link').getAttribute('href'),'#admin-main');
  const detailLink=result.doc.querySelector('.orders-list a')?.getAttribute('href');
  const detailId=detailLink?new URL(detailLink,base+'admin/').searchParams.get('id'):null;
  const detailRoutes=detailId?['admin/orders.php?id='+detailId,center+'?tab=orders&id='+detailId]:[];
  for(const route of ['admin/index.php','admin/food.php','admin/food.php?id=1','admin/delete.php?id=1','admin/orders.php','admin/reviews.php',center+'?tab=menu',center+'?tab=food',center+'?tab=orders',center+'?tab=reviews',...detailRoutes]){
    const page=await request(route);assert.equal(page.response.status,200,route);
    assert.equal(page.doc.querySelectorAll('header').length,1,route);
    const header=page.doc.querySelector('.center-header');assert.ok(header,route);
    assert.match(header.querySelector('.center-brand').textContent,/ADMIN CENTER/);
    assert.deepEqual(header.querySelectorAll('.center-tabs a').map(link=>link.textContent),['Dashboard','Orders','Reviews']);
    assert.ok(header.querySelector('a[href="../index.html"]').textContent.includes('View Website'));
    assert.ok(header.querySelector('form[action="center.php?tab=logout"]'));
    assert.equal(page.doc.querySelector('[data-cart-count]'),null);
    assert.equal(page.doc.getElementById('checkout-form'),null);
    assert.equal(page.doc.getElementById('cart-items'),null);
    assert.ok(!page.text.includes('cart.js'));
    assert.ok(!header.textContent.includes('Cart'));
    assert.equal(page.doc.querySelectorAll('link[href="'+page.doc.querySelectorAll('link').find(link=>link.getAttribute('href')?.startsWith('center.css')).getAttribute('href')+'"]').length,1);
    const active=route.includes('orders')?'Orders':route.includes('reviews')?'Reviews':'Dashboard';
    assert.equal(header.querySelector('[aria-current="page"]').textContent,active,route);
  }
  assert.equal((await request(center+'?tab=cart')).response.headers.get('location'),'../cart.html','Authenticated legacy cart also leaves the admin area');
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
  assert.equal((await request(center+'?tab=cart')).response.headers.get('location'),'../cart.html');
  for(const route of ['admin/index.php','admin/food.php','admin/food.php?id=1','admin/delete.php?id=1','admin/orders.php','admin/reviews.php',center+'?tab=menu',center+'?tab=food',center+'?tab=delete-food&id=1']){
    assert.equal((await request(route)).response.status,303,'Logout protects '+route);
  }
  const cart=await request('cart.html');assert.equal(cart.response.status,200);assert.ok(cart.doc.getElementById('checkout-form'));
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
    const filters=await request(center+'?tab=orders&q='+encodeURIComponent(order.order_number)+'&status=received');
    assert.equal(filters.response.status,200);assert.equal(filters.doc.querySelectorAll('.order-row').length,1);
    assert.ok(filters.doc.querySelector('.order-row').textContent.includes(order.order_number));
    assert.equal(filters.doc.querySelector('.order-filter').getAttribute('action'),'center.php');
    assert.equal(filters.doc.querySelector('.order-filter [name="tab"]').value,'orders');
    assert.equal((await request(center+'?tab=orders&q='+encodeURIComponent(order.order_number)+'&status=cancelled')).doc.querySelectorAll('.order-row').length,0);
    assert.equal((await request(center+'?tab=orders&status=forged')).response.status,400);
    assert.equal((await request(center+'?tab=orders&q=%27%20OR%201%3D1%20--')).doc.querySelectorAll('.order-row').length,0);
    assert.ok(!filters.text.includes('Menu dashboard'));
    assert.equal(filters.doc.querySelector('#admin-menu-toggle').getAttribute('aria-expanded'),'false');
    assert.equal(filters.doc.querySelector('.admin-footer .footer-treasure'),null);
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
