const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const base=process.env.TIDE_TEST_URL||'http://localhost:8890/';
const php=process.env.TIDE_PHP||'/Applications/MAMP/bin/php/php8.3.36/bin/php';
const root=path.resolve(__dirname,'..');

test('Guest checkout calculates authoritative totals, persists atomic orders and safely retries',async()=>{
  const prefix='__order_integration_'+randomBytes(8).toString('hex');
  const keys=[];
  const newKey=()=>{const key=randomBytes(32).toString('hex');keys.push(key);return key;};
  const inspect=action=>JSON.parse(execFileSync(php,[path.join(root,'tests/order-fixture.php'),JSON.stringify({prefix,keys,action})],{cwd:root,encoding:'utf8'}));
  function guest(){
    let cookie='';let csrf='';
    return {
      async request(route,data,extra={}){
        const response=await fetch(new URL(route,base),{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data!==undefined?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{}),...extra},body:data===undefined?undefined:JSON.stringify(data)});
        for(const header of response.headers.getSetCookie())if(header.startsWith('tide_guest='))cookie=header.split(';')[0];
        const body=await response.json();
        if(body.csrf)csrf=body.csrf;
        return {response,body};
      },
    };
  }
  const client=guest();
  const menu=(await(await fetch(new URL('api/foods.php',base))).json()).dishes;
  assert.ok(menu.length>=20,'User-added menu remains complete');
  const food=menu[0],second=menu[1];
  const items=[{id:food.id,quantity:2},{id:second.id,quantity:1}];
  const details={customer_name:'Test Guest',phone:'0900000000',delivery_address:'Test Campus, Building A, Room 101',notes:prefix};
  try{
    let {response,body}=await client.request('api/checkout.php');
    assert.equal(response.status,200);assert.equal(body.delivery_fee_cents,4000);assert.equal(body.free_delivery_over_cents,50000);
    ({response}=await client.request('api/checkout.php',{items},{'X-CSRF-Token':'forged'}));assert.equal(response.status,403);
    for(const invalid of [[],[{id:food.id,quantity:0}],[{id:food.id,quantity:100}],[{id:food.id,quantity:1.5}],[{id:food.id,quantity:'1'}],[{id:food.id,quantity:1},{id:food.id,quantity:2}],[{id:4294967295,quantity:1}]]){
      ({response}=await client.request('api/checkout.php',{items:invalid}));assert.equal(response.status,422);
    }
    ({response}=await client.request('api/checkout.php',{items,coupon_code:'FAKE'}));assert.equal(response.status,422);
    ({response,body}=await client.request('api/checkout.php',{items,coupon_code:' ocean10 '}));
    assert.equal(response.status,200);
    const quote=body.quote;
    const subtotal=Math.round(food.price*100)*2+Math.round(second.price*100);
    assert.equal(quote.subtotal_cents,subtotal);
    assert.equal(quote.discount_cents,Math.floor((subtotal+5)/10));
    assert.equal(quote.delivery_fee_cents,subtotal>50000?0:4000);
    assert.equal(quote.total_cents,subtotal-quote.discount_cents+quote.delivery_fee_cents);
    const hundred=menu.find(item=>item.price===100);
    if(hundred){
      const boundary=await client.request('api/checkout.php',{items:[{id:hundred.id,quantity:5}]});
      assert.equal(boundary.body.quote.delivery_fee_cents,4000,'Exactly 500 is below the over-500 free-delivery rule');
      const free=await client.request('api/checkout.php',{items:[{id:hundred.id,quantity:6}]});assert.equal(free.body.quote.delivery_fee_cents,0);
    }
    const payload={...details,items,coupon_code:'OCEAN10',fingerprint:quote.fingerprint,request_key:newKey()};
    ({response}=await client.request('api/orders.php',{...payload,phone:'bad'}));assert.equal(response.status,422);
    ({response}=await client.request('api/orders.php',{...payload,fingerprint:'0'.repeat(64)}));assert.equal(response.status,409);
    ({response}=await client.request('api/orders.php',{...payload,items:[...items,{id:4294967295,quantity:1}]}));assert.equal(response.status,422);
    assert.equal(inspect('inspect').length,0,'Rejected submissions leave no orders or partial rows');
    ({response,body}=await client.request('api/orders.php',{...payload,total_cents:1,total:0,subtotal:0,items:items.map(item=>({...item,unit_price:0,price:0}))}));
    assert.equal(response.status,201);
    const receipt=body.order;
    assert.equal(receipt.total_cents,quote.total_cents,'Client-supplied prices and totals are ignored');
    assert.match(receipt.order_number,/^TT-\d+$/);
    assert.equal(receipt.items.length,2);
    const stored=inspect('inspect');assert.equal(stored.length,1);
    assert.equal(Math.round(Number(stored[0].total)*100),receipt.total_cents);
    assert.equal(stored[0].items.length,2);
    assert.equal(stored[0].items[0].food_name,food.name);
    assert.equal(stored[0].items[0].quantity,2);
    // Orders and delivery details are visible only through the authenticated admin area.
    let adminCookie='';
    const adminRequest=async(route,body)=>{
      const result=await fetch(new URL(route,base),{redirect:'manual',method:body?'POST':'GET',headers:adminCookie?{Cookie:adminCookie}:{},body});
      for(const header of result.headers.getSetCookie())if(header.startsWith('tide_admin='))adminCookie=header.split(';')[0];
      return result;
    };
    let adminResponse=await adminRequest('admin/orders.php');assert.equal(adminResponse.status,303);
    adminResponse=await adminRequest('admin/login.php');
    const loginHtml=await adminResponse.text();
    const adminToken=loginHtml.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
    adminResponse=await adminRequest('admin/login.php',new URLSearchParams({csrf:adminToken,username:process.env.TIDE_ADMIN_USER||'president',password:process.env.TIDE_ADMIN_PASSWORD||'dsz524'}));
    assert.equal(adminResponse.status,303);
    adminResponse=await adminRequest('admin/orders.php');assert.equal(adminResponse.status,200);assert.ok((await adminResponse.text()).includes(receipt.order_number));
    adminResponse=await adminRequest(`admin/orders.php?id=${receipt.id}`);assert.equal(adminResponse.status,200);
    const orderHtml=await adminResponse.text();assert.ok(orderHtml.includes(prefix));assert.ok(orderHtml.includes(food.name));
    const logoutToken=orderHtml.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
    await adminRequest('admin/logout.php',new URLSearchParams({csrf:logoutToken}));
    ({response,body}=await client.request('api/orders.php',payload));
    assert.equal(response.status,200);assert.equal(body.replayed,true);assert.equal(body.order.id,receipt.id);
    assert.equal(inspect('inspect').length,1,'Retry creates no duplicate order');
    const outsider=guest();await outsider.request('api/checkout.php');
    ({response,body}=await outsider.request('api/orders.php',payload));assert.equal(response.status,409);assert.equal(body.order,undefined,'Other sessions cannot retrieve an order by its request key');
    ({response}=await client.request('api/orders.php'));assert.equal(response.status,405);
  } finally {
    const cleaned=inspect('cleanup');console.log(`Cleaned up ${cleaned.length} temporary guest order(s).`);
    assert.equal(inspect('inspect').length,0);
    const after=(await(await fetch(new URL('api/foods.php',base))).json()).dishes;
    assert.deepEqual(after,menu,'All user-provided dishes are preserved');
  }
});

test('PHP final bill display rounds at fifty cents without changing stored decimal amounts',()=>{
  const code="require 'config/ordering.php'; echo json_encode(array_map(fn($c)=>[whole_bill_amount($c),decimal_amount($c)], [0,49,50,9850,100049,100050]));";
  const values=JSON.parse(execFileSync(php,['-r',code],{cwd:root,encoding:'utf8'}));
  assert.deepEqual(values,[['0','0.00'],['0','0.49'],['1','0.50'],['99','98.50'],['1,000','1000.49'],['1,001','1000.50']]);
});
