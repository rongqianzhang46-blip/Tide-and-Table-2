const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../cart.js'),'utf8');
function page(storage){
  const listeners={};const badge={textContent:''};
  const window={addEventListener:(name,fn)=>{listeners[name]=fn;},dispatchEvent:event=>listeners[event.type]?.(event)};
  vm.runInNewContext(source,{window,document:{querySelectorAll:()=>[badge],getElementById:()=>null},localStorage:storage,Event});
  return {cart:window.TideCart,badge};
}
const plain=value=>JSON.parse(JSON.stringify(value));
test('Cart persists IDs and quantities, enforces bounds and removes only confirmed portions',()=>{
  const data=new Map();const storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
  let {cart,badge}=page(storage);
  assert.equal(cart.add(1),true);assert.equal(cart.add(1),true);assert.equal(cart.add(15),true);
  assert.equal(badge.textContent,'3');assert.deepEqual(plain(cart.items()),[{id:1,quantity:2},{id:15,quantity:1}]);
  ({cart}=page(storage));assert.equal(cart.items().length,2,'Navigation preserves the cart');
  assert.equal(cart.setQuantity(1,99),true);assert.equal(cart.add(1),false);assert.equal(cart.setQuantity(1,-1),false);
  const before=plain(cart.items());assert.deepEqual(plain(cart.items()),before,'Reading does not clear the cart');
  cart.complete([{id:1,quantity:2}]);assert.equal(cart.items()[0].quantity,97);
  cart.setQuantity(15,0);assert.equal(cart.items().length,1);
  cart.setQuantity(1,0);assert.deepEqual(plain(cart.items()),[]);
});
test('Corrupt storage and unavailable storage do not break cart controls',()=>{
  const {cart}=page({getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('blocked');}});
  assert.equal(cart.add(1),true);assert.deepEqual(plain(cart.items()),[{id:1,quantity:1}]);
  const malformed=page({getItem:()=>'{broken',setItem:()=>{}});assert.deepEqual(plain(malformed.cart.items()),[]);
});
test('Coupon survives document reload with quantities and can be cleared after checkout',()=>{
  const data=new Map();const storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  const first=page(storage);first.cart.add(1);first.cart.add(1);first.cart.coupon(' ocean10 ');
  const second=page(storage);assert.equal(second.cart.items()[0].quantity,2);assert.equal(second.cart.coupon(),'OCEAN10');
  second.cart.coupon('');assert.equal(page(storage).cart.coupon(),'');assert.equal(page(storage).cart.items()[0].quantity,2);
});
