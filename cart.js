'use strict';
// 只保存餐點 ID 與數量；顧客電話、地址不寫入瀏覽器儲存空間。
window.TideCart = (() => {
  const key = 'tide-table-cart-v1';
  let memory = [];
  let storageAvailable = true;
  const couponKey = 'tide-table-coupon-v1';
  let savedCoupon = '';
  let notificationTimer;
  const notification=document.getElementById('cart-toast');
  function dismissNotification(){
    if(notification)notification.hidden=true;
    clearTimeout(notificationTimer);
  }
  function notify(message,error=false){
    if(!notification)return;
    clearTimeout(notificationTimer);
    document.getElementById('cart-toast-message').textContent=message;
    notification.classList.toggle('cart-toast-error',error);
    notification.hidden=false;
    notificationTimer=setTimeout(dismissNotification,4000);
  }
  document.getElementById('cart-toast-close')?.addEventListener('click',dismissNotification);
  function coupon(value) {
    try {
      if(arguments.length){
        savedCoupon=String(value).trim().toUpperCase().slice(0,32);
        savedCoupon ? localStorage.setItem(couponKey,savedCoupon) : localStorage.removeItem(couponKey);
      }else{
        savedCoupon=String(localStorage.getItem(couponKey)||'').slice(0,32);
      }
    }catch{/* Preserve the in-memory code if browser storage is unavailable. */}
    return savedCoupon;
  }
  const normalise = value => {
    if (!Array.isArray(value)) return [];
    const rows = new Map();
    value.slice(0, 100).forEach(item => {
      if (item && Number.isSafeInteger(item.id) && item.id > 0 && item.id <= 4294967295 && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99) rows.set(item.id, {id:item.id, quantity:item.quantity});
    });
    return [...rows.values()].sort((a,b) => a.id-b.id);
  };
  function items() {
    try {
      if (storageAvailable) memory = normalise(JSON.parse(localStorage.getItem(key) || '[]'));
    } catch { storageAvailable = false; }
    return memory.map(item => ({...item}));
  }
  function badges() {
    const count = items().reduce((sum,item) => sum+item.quantity,0);
    document.querySelectorAll('[data-cart-count]').forEach(node => {node.textContent=String(count);});
    const floating=document.getElementById('floating-cart');
    floating?.setAttribute?.('aria-label',`View cart, ${count} ${count===1?'item':'items'}`);
    floating?.setAttribute?.('title',`View cart (${count})`);
    const note = document.getElementById('cart-storage-note');
    if (note) note.hidden=storageAvailable;
  }
  function save(value) {
    memory=normalise(value);
    try { if (storageAvailable) localStorage.setItem(key,JSON.stringify(memory)); }
    catch { storageAvailable=false; }
    badges();window.dispatchEvent(new Event('tidecart:change'));
  }
  function setQuantity(id,quantity) {
    if (!Number.isSafeInteger(id) || id<1 || id>4294967295 || !Number.isInteger(quantity) || quantity<0 || quantity>99) return false;
    const current=items().filter(item=>item.id!==id);
    if (quantity>0) current.push({id,quantity});
    if (current.length>100) return false;
    save(current);return true;
  }
  function add(id,name='Item') {
    const current=items().find(item=>item.id===id);
    const added=setQuantity(id,(current?.quantity || 0)+1);
    notify(added?`${name} added to your cart.`:current?.quantity===99?'A dish can have up to 99 portions in your cart.':'This dish could not be added. Please check your cart.',!added);
    return added;
  }
  function complete(ordered) {
    const quantities=new Map(ordered.map(item=>[item.id,item.quantity]));
    save(items().map(item=>({...item,quantity:Math.max(0,item.quantity-(quantities.get(item.id)||0))})).filter(item=>item.quantity>0));
  }
  window.addEventListener('storage',event=>{if(event.key===key || event.key===null){badges();window.dispatchEvent(new Event('tidecart:change'));}});
  badges();
  return {items,add,setQuantity,complete,coupon};
})();

(() => {
  const list=document.getElementById('cart-items');
  if (!list) return;
  const $=id=>document.getElementById(id);
  const cart=window.TideCart;
  $('coupon-code').value=cart.coupon();
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const money=cents=>'NT$'+(cents/100).toLocaleString('en-US',{maximumFractionDigits:2});
  let foods=new Map();
  let session=null;
  let quote=null;
  let reviewedCart='';
  let busy=false;
  let loading=true;
  let pendingMemory=null;
  const pendingKey='tide-table-pending-order-v1';
  function pending(value) {
    if (arguments.length) {
      pendingMemory=value;
      try {value ? localStorage.setItem(pendingKey,JSON.stringify(value)) : localStorage.removeItem(pendingKey);} catch {}
      return value;
    }
    try {pendingMemory=JSON.parse(localStorage.getItem(pendingKey)||'null');} catch {}
    return pendingMemory;
  }
  function status(message,error=false) {
    $('cart-status').textContent=message;
    $('cart-status').classList.toggle('error',error);
  }
  function totals(value,label='Order total') {
    return `<dl class="cart-totals"><div><dt>Subtotal</dt><dd>${money(value.subtotal_cents)}</dd></div><div><dt>Discount${value.coupon_code ? ' ('+escape(value.coupon_code)+')' : ''}</dt><dd>−${money(value.discount_cents)}</dd></div><div><dt>Delivery</dt><dd>${value.delivery_fee_cents===0?'Free':money(value.delivery_fee_cents)}</dd></div><div class="total"><dt>${label}</dt><dd>${'NT$'+Math.round(value.total_cents/100).toLocaleString('en-US')}</dd></div></dl>`;
  }
  function invalidate() {
    quote=null;reviewedCart='';$('order-review').hidden=true;$('place-order').disabled=true;
  }
  function render() {
    const items=cart.items();
    invalidate();
    $('cart-empty').hidden=items.length>0 || loading;
    $('cart-details').hidden=items.length===0;
    $('checkout-section').hidden=items.length===0;
    list.replaceChildren();
    let subtotal=0;
    let missing=false;
    for (const item of items) {
      const food=foods.get(item.id);
      const row=document.createElement('article');row.className='cart-item';row.dataset.foodId=String(item.id);
      if (food) {
        const unit=Math.round(food.price*100);subtotal+=unit*item.quantity;
        row.innerHTML=`<img src="${escape(food.image_path)}" alt="${escape(food.name)}" width="120" height="100"><div class="cart-item-copy"><h2>${escape(food.name)}</h2><p>${money(unit)} each</p><div class="quantity-control"><button type="button" data-action="decrease" aria-label="Decrease quantity of ${escape(food.name)}" ${item.quantity===1?'disabled':''}>−</button><span aria-live="polite">${item.quantity}</span><button type="button" data-action="increase" aria-label="Increase quantity of ${escape(food.name)}" ${item.quantity===99?'disabled':''}>+</button></div></div><div class="cart-item-end"><strong>${money(unit*item.quantity)}</strong><button type="button" class="remove-item" data-action="remove" aria-label="Remove ${escape(food.name)}">Remove</button></div>`;
      } else {
        missing=true;
        row.innerHTML='<div class="cart-item-copy"><h2>Unavailable dish</h2><p>This dish was removed from the menu. Remove it to continue.</p></div><button type="button" class="remove-item" data-action="remove">Remove</button>';
      }
      row.querySelectorAll('[data-action]').forEach(button=>button.addEventListener('click',()=>{
        if (busy) return;
        const action=button.dataset.action;
        cart.setQuantity(item.id,action==='remove'?0:item.quantity+(action==='increase'?1:-1));
      }));
      list.append(row);
    }
    $('cart-subtotal').textContent=money(subtotal);
    $('review-order').disabled=loading || !session || missing || !items.length;
    if (missing && !loading) status('Remove unavailable dishes before checking out.',true);
  }
  async function api(route,payload) {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetch(route,{method:payload?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:payload?{'Content-Type':'application/json','X-CSRF-Token':session.csrf}:{},body:payload?JSON.stringify(payload):undefined,signal:controller.signal});
      const data=await response.json();
      if (!response.ok) {
        const error=new Error(data.error||'We could not complete this request. Please try again.');
        error.status=response.status;throw error;
      }
      return data;
    } finally {clearTimeout(timeout);}
  }
  function setBusy(value) {
    busy=value;
    document.querySelectorAll('#cart-items button, #checkout-form input, #checkout-form textarea, #checkout-form button').forEach(control=>{control.disabled=value;});
    if (!value) {
      $('place-order').disabled=!quote;
      $('review-order').disabled=!session || !cart.items().length || !cart.items().every(item=>foods.has(item.id));
      const quantities=new Map(cart.items().map(item=>[item.id,item.quantity]));
      list.querySelectorAll('[data-action]').forEach(button=>{
        const quantity=quantities.get(Number(button.closest('[data-food-id]').dataset.foodId));
        button.disabled=(button.dataset.action==='decrease' && quantity===1) || (button.dataset.action==='increase' && quantity===99);
      });
    }
  }
  async function initialise() {
    status('Loading your cart…');$('cart-retry').hidden=true;loading=true;
    try {
      const [menu,settings]=await Promise.all([api('api/foods.php'),api('api/checkout.php')]);
      foods=new Map(menu.dishes.map(food=>[food.id,food]));session=settings;loading=false;
      $('delivery-policy').textContent=`Delivery is ${money(settings.delivery_fee_cents)}, or free on orders over ${money(settings.free_delivery_over_cents)} before discounts.`;
      render();status('');
    } catch {
      loading=false;session=null;
      status('Your cart could not be loaded. Your saved items are still here. Please try again.',true);
      $('cart-retry').hidden=false;
    }
  }
  $('cart-retry').addEventListener('click',initialise);
  $('coupon-code').addEventListener('input',()=>{if(!busy){cart.coupon($('coupon-code').value);invalidate();}});
  window.addEventListener('tidecart:change',()=>{if(!busy){status('');render();}});
  $('checkout-form').addEventListener('submit',async event=>{
    event.preventDefault();if(busy || !$('checkout-form').reportValidity())return;
    const snapshot=cart.items();
    invalidate();setBusy(true);status('Checking current prices and delivery…');
    try {
      const data=await api('api/checkout.php',{items:snapshot,coupon_code:$('coupon-code').value});
      if (JSON.stringify(cart.items())!==JSON.stringify(snapshot)) throw new Error('Your cart changed in another tab. Please review it again.');
      data.quote.items.forEach(item=>{const food=foods.get(item.id);if(food){food.price=item.unit_price_cents/100;food.name=item.name;}});
      render();quote=data.quote;reviewedCart=JSON.stringify(snapshot);
      cart.coupon(quote.coupon_code);
      $('review-lines').replaceChildren();
      quote.items.forEach(item=>{const li=document.createElement('li');li.textContent=`${item.quantity} × ${item.name} — ${money(item.subtotal_cents)}`;$('review-lines').append(li);});
      $('review-totals').innerHTML=totals(quote);
      $('order-review').hidden=false;status('Review your order below, then choose Place order.');
    } catch(error) {status(error.message||'We could not check prices. Please try again.',true);}
    finally {setBusy(false);}
  });
  $('place-order').addEventListener('click',async()=>{
    if(busy || !quote || !$('checkout-form').reportValidity())return;
    const snapshot=cart.items();
    if(JSON.stringify(snapshot)!==reviewedCart){render();status('Your cart changed. Please review your order again.',true);return;}
    let attempt=pending();
    if (!attempt || !/^[a-f0-9]{64}$/.test(attempt.key)) {
      const bytes=crypto.getRandomValues(new Uint8Array(32));
      attempt={key:Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('')};pending(attempt);
    }
    setBusy(true);status('Placing your order…');
    try {
      const data=await api('api/orders.php',{items:snapshot,coupon_code:$('coupon-code').value,fingerprint:quote.fingerprint,request_key:attempt.key,customer_name:$('customer-name').value,phone:$('phone').value,delivery_address:$('delivery-address').value,notes:$('order-notes').value});
      const order=data.order;
      cart.complete(order.items);pending(null);quote=null;
      $('order-number').textContent=order.order_number;
      if (order.review_url && /^review\.html#token=[a-f0-9]{64}$/.test(order.review_url)) {
        const url=new URL(order.review_url,location.href).href;
        $('open-review-link').href=url;$('review-link-value').value=url;
        $('private-review-link').hidden=false;
      }

      $('confirmation-details').textContent=`${order.customer_name} · ${order.phone}\n${order.delivery_address}${order.notes?'\nNotes: '+order.notes:''}`;
      $('confirmation-lines').replaceChildren();
      order.items.forEach(item=>{const li=document.createElement('li');li.textContent=`${item.quantity} × ${item.name} — ${money(item.subtotal_cents)}`;$('confirmation-lines').append(li);});
      $('confirmation-totals').innerHTML=totals(order);
      $('checkout-form').reset();cart.coupon('');$('order-confirmation').hidden=false;
      status('Your order has been received.');
      $('order-confirmation').scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
      $('order-number').focus({preventScroll:true});
    } catch(error) {
      if(error.status && error.status<500){pending(null);invalidate();}
      status(error.message || 'We could not confirm your order. Your cart is kept. Retry to safely check the same order.',true);
    } finally {
      setBusy(false);
      if(!quote)render();
    }
  });
  $('copy-review-link').addEventListener('click',async()=>{
    const input=$('review-link-value');
    try {await navigator.clipboard.writeText(input.value);$('review-link-status').textContent='Private link copied. Save it to review your order later.';}
    catch {input.focus();input.select();$('review-link-status').textContent='Select and copy this private link to save it.';}
  });
  initialise();
})();
