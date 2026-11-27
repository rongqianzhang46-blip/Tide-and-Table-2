const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {documentFrom}=require('./helpers/dom-model.cjs');
const root=path.resolve(__dirname,'..');
function screen(){
 const document=documentFrom(fs.readFileSync(path.join(root,'index.html'),'utf8'));const data=new Map(),timers=new Map();let serial=0;
 const window={addEventListener(){},dispatchEvent(){}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'cart.js'),'utf8'),{document,window,Event,localStorage:{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)},setTimeout:(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)});
 return {document,cart:window.TideCart,timers};
}
test('Successful additions show an escaped, dismissible notification, update the cart icon, and renew the timer',async()=>{
 const app=screen();const $=id=>app.document.getElementById(id);
 assert.equal($('cart-toast').hidden,true);
 assert.equal(app.cart.add(1,'Meal <script>test</script>'),true);
 assert.equal($('cart-toast').hidden,false);assert.match($('cart-toast-message').textContent,/Meal <script>test<\/script> added/);assert.equal($('cart-toast-message').querySelector('script'),null);
 assert.equal($('floating-cart').getAttribute('aria-label'),'View cart, 1 item');assert.equal($('floating-cart').querySelector('[data-cart-count]').textContent,'1');
 const initial=[...app.timers.keys()][0];app.cart.add(1,'Meal');assert.equal(app.timers.has(initial),false);assert.equal(app.timers.size,1);
 assert.equal($('floating-cart').getAttribute('aria-label'),'View cart, 2 items');
 const timer=[...app.timers.values()][0];assert.equal(timer.ms,4000);timer.fn();assert.equal($('cart-toast').hidden,true);
 app.cart.add(2,'Tea');await $('cart-toast-close').fire('click');assert.equal($('cart-toast').hidden,true);assert.equal(app.timers.size,0);
 assert.equal($('floating-cart').getAttribute('href'),'cart.html');
});
test('Rejected additions show a failure notice and do not increment quantities',()=>{
 const app=screen();app.cart.setQuantity(1,99);assert.equal(app.cart.add(1,'Meal'),false);
 assert.equal(app.document.getElementById('cart-toast').classList.contains('cart-toast-error'),true);assert.match(app.document.getElementById('cart-toast-message').textContent,/99 portions/);assert.equal(app.cart.items()[0].quantity,99);
 app.cart.add(2,'Tea');assert.equal(app.document.getElementById('cart-toast').classList.contains('cart-toast-error'),false);
});
