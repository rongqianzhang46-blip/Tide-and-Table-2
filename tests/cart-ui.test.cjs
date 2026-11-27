// Executes real cart.js against a small DOM model, not a visual browser test.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../cart.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class Element{
  constructor(id=''){this.id=id;this.children=[];this.events={};this.dataset={};this.value='';this.hidden=false;this.disabled=false;this.classList={toggle(){}};this.actions=[];}
  addEventListener(name,handler){this.events[name]=handler;}
  replaceChildren(...nodes){this.children=nodes;}
  append(node){this.children.push(node);}
  set innerHTML(html){
    this.html=html;this.actions=[];
    for(const match of html.matchAll(/<button\b([^>]*)>/g)){
      const action=match[1].match(/data-action="([^"]+)"/);if(!action)continue;
      const button=new Element();button.dataset.action=action[1];button.disabled=/\bdisabled\b/.test(match[1]);button.parent=this;this.actions.push(button);
    }
  }
  get innerHTML(){return this.html||'';}
  querySelectorAll(){return [...this.actions,...this.children.flatMap(child=>child.querySelectorAll())];}
  closest(){return this.parent;}
  reportValidity(){return true;}
  scrollIntoView(){}
  focus(){this.focused=true;}
  reset(){}
}
function screen(billAdjustment=0){
  const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);};
  const listeners=new Map();const stored=new Map();
  const window={matchMedia:()=>({matches:true}),addEventListener:(name,fn)=>{const handlers=listeners.get(name)||[];handlers.push(fn);listeners.set(name,handlers);},dispatchEvent:event=>(listeners.get(event.type)||[]).forEach(fn=>fn(event))};
  let failed=false;let placedPayload;let orderRequests=0;const routes=[];
  const menu=[{id:1,name:'Comfort bowl',price:100,image_path:'images/ramen.jpg'},{id:2,name:'Tea <script>bad</script>',price:70,image_path:'images/kumquat-lemonade.jpg'}];
  const quoteFor=payload=>{
    const items=payload.items.map(item=>({...item,name:menu.find(food=>food.id===item.id).name,unit_price_cents:menu.find(food=>food.id===item.id).price*100,subtotal_cents:menu.find(food=>food.id===item.id).price*100*item.quantity}));
    const subtotal=items.reduce((sum,item)=>sum+item.subtotal_cents,0);
    return {items,subtotal_cents:subtotal,discount_cents:0,delivery_fee_cents:4000,total_cents:subtotal+4000+billAdjustment,coupon_code:'',fingerprint:'a'.repeat(64)};
  };
  const context=vm.createContext({window,document:{getElementById:get,createElement:()=>new Element(),querySelectorAll:selector=>selector==='[data-cart-count]'?[get('badge')]:[...nodes.values(),...get('cart-items').querySelectorAll()]},localStorage:{getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)},Event,crypto:require('node:crypto').webcrypto,AbortController,setTimeout,clearTimeout,
    fetch:async(route,options)=>{
      routes.push(route);route=route.replace(/^\.\.\//,'');
      let data;let status=200;
      const payload=options.body?JSON.parse(options.body):null;
      if(route==='api/foods.php')data={dishes:menu};
      else if(route==='api/checkout.php'&&!payload)data={csrf:'token',delivery_fee_cents:4000,free_delivery_over_cents:50000};
      else if(route==='api/checkout.php')data={quote:quoteFor(payload)};
      else if(route==='api/orders.php'){
        placedPayload=payload;orderRequests++;
        if(failed){status=503;data={error:'Temporary failure. Your cart is kept.'};}
        else data={order:{...quoteFor(payload),...payload,order_number:'TT-000123',review_url:'review.html#token='+'a'.repeat(64)}};
      }
      return {ok:status<400,status,json:async()=>data};
    },
    URL,location:{href:'http://localhost:8890/cart.html'},navigator:{clipboard:{writeText:async()=>{}}},
  });
  vm.runInContext(source,context);
  return {get,cart:window.TideCart,stored,routes,setFailure:value=>{failed=value;},payload:()=>placedPayload,requests:()=>orderRequests};
}
test('Cart UI reviews orders, preserves failed carts and clears only after confirmed success',async()=>{
  const app=screen();await tick();
  assert.equal(app.get('cart-empty').hidden,false);
  app.cart.add(1);app.cart.add(1);app.cart.add(2);
  assert.equal(app.get('badge').textContent,'3');
  assert.equal(app.get('cart-items').children.length,2);
  assert.ok(app.get('cart-items').children[1].innerHTML.includes('&lt;script&gt;'));
  app.get('customer-name').value='Test Guest';app.get('phone').value='0900000000';app.get('delivery-address').value='Test Campus';
  await app.get('checkout-form').events.submit({preventDefault(){}});
  assert.equal(app.get('order-review').hidden,false);assert.equal(app.get('place-order').disabled,false);
  app.setFailure(true);await app.get('place-order').events.click();
  assert.equal(app.cart.items().length,2,'Failed order preserves cart');
  assert.ok(app.stored.get('tide-table-pending-order-v1'));
  const firstKey=app.payload().request_key;
  app.setFailure(false);await app.get('place-order').events.click();
  assert.equal(app.payload().request_key,firstKey,'Retry reuses the same key');
  assert.equal(app.requests(),2);
  assert.equal(app.cart.items().length,0,'Confirmed order clears ordered items');
  assert.equal(app.get('order-confirmation').hidden,false);
  assert.equal(app.get('order-number').textContent,'TT-000123');
  assert.equal(app.get('order-number').focused,true);
  assert.equal(app.get('private-review-link').hidden,false);
  assert.match(app.get('open-review-link').href,/review\.html#token=[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify([...app.stored]).includes('token='),'Private review link is not stored in localStorage');
  assert.equal(app.get('cart-details').hidden,true);
  assert.equal(app.stored.has('tide-table-pending-order-v1'),false);
  assert.ok(!JSON.stringify([...app.stored]).includes('0900000000'),'Customer details are not stored in localStorage');
});
test('Changing quantity after review requires a new review',async()=>{
  const app=screen();await tick();app.cart.add(1);
  await app.get('checkout-form').events.submit({preventDefault(){}});
  assert.equal(app.get('place-order').disabled,false);
  app.cart.add(1);
  assert.equal(app.get('order-review').hidden,true);assert.equal(app.get('place-order').disabled,true);
  await app.get('place-order').events.click();assert.equal(app.requests(),0);
});

test('Public cart resolves its APIs, images and private-review links outside the admin area',async()=>{
  const app=screen();await tick();app.cart.add(1);
  assert.ok(app.get('cart-items').children[0].innerHTML.includes('src="images/ramen.jpg"'));
  await app.get('checkout-form').events.submit({preventDefault(){}});
  await app.get('place-order').events.click();
  assert.ok(app.routes.includes('api/foods.php'));
  assert.ok(app.routes.includes('api/checkout.php'));
  assert.ok(app.routes.includes('api/orders.php'));
  assert.equal(app.get('open-review-link').href,'http://localhost:8890/review.html#token='+'a'.repeat(64));
  assert.equal(app.get('order-confirmation').hidden,false);
});

test('Only the displayed final bill rounds to whole dollars in review and confirmation',async()=>{
  for(const [adjustment,expected] of [[49,'140'],[50,'141'],[99,'141']]){
    const app=screen(adjustment);await tick();app.cart.add(1);
    await app.get('checkout-form').events.submit({preventDefault(){}});
    assert.match(app.get('review-totals').innerHTML,new RegExp('<div class="total"><dt>Order total</dt><dd>NT\\$'+expected+'</dd>'));
    await app.get('place-order').events.click();
    assert.match(app.get('confirmation-totals').innerHTML,new RegExp('<div class="total"><dt>Order total</dt><dd>NT\\$'+expected+'</dd>'));
    assert.equal(app.payload().fingerprint,'a'.repeat(64),'The server quote is submitted unchanged');
  }
});
