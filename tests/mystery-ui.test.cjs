const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');
const {documentFrom}=require('./helpers/dom-model.cjs');
const root=path.resolve(__dirname,'..');const source=fs.readFileSync(path.join(root,'mystery-box.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function screen({count=20,reduced=true,manualTimers=false}={}){
  const document=documentFrom(fs.readFileSync(path.join(root,'index.html'),'utf8'));
  let available=count,fail=0,hold=false,resolver,serial=0;const calls=[],added=[],copied=[],timers=new Map();let nextTimer=0;
  const window={matchMedia:()=>({matches:reduced}),TideCart:{add:id=>{added.push(id);return true;}}};
  const setTimer=manualTimers?(callback,ms)=>{const id=++nextTimer;timers.set(id,{callback,ms});return id;}:setTimeout;
  const clearTimer=manualTimers?id=>timers.delete(id):clearTimeout;
  const context=vm.createContext({window,document,crypto:require('node:crypto').webcrypto,AbortController,Date,Promise,setTimeout:setTimer,clearTimeout:clearTimer,navigator:{clipboard:{writeText:async code=>{copied.push(code);}}},
    fetch:async(route,options)=>{
      assert.equal(route,'api/mystery-box.php');const payload=options.body?JSON.parse(options.body):null;calls.push(payload);
      if(!payload)return {ok:true,json:async()=>({csrf:'csrf-token',available_count:available,reward_chance_percent:5})};
      const make=()=>{
        if(fail)return {ok:false,status:fail,json:async()=>({error:'Please try again.',...(fail===409?{available_count:0}:{})})};
        serial++;return {ok:true,json:async()=>({available_count:available,dish:{id:serial,name:serial===1?'Meal <script>test</script>':'Another meal',category:'Main Dishes',price:100,description:'A delicious surprise.',image_path:'images/ramen.jpg'},reward:serial===1?{code:'OCEAN10',discount_percent:10}:null})};
      };
      if(hold)return new Promise(resolve=>{resolver=()=>{hold=false;resolve(make());};});return make();
    },
  });vm.runInContext(source,context);
  return {document,calls,added,copied,setCount:value=>{available=value;},setFailure:value=>{fail=value;},hold:()=>{hold=true;},release:()=>resolver(),advance:async()=>{const entry=[...timers].find(([,timer])=>timer.ms<10000);assert.ok(entry,'Animation timer is scheduled');timers.delete(entry[0]);entry[1].callback();await tick();}};
}
test('Chest locks both opening controls, reveals server result, copies real coupon and draws again',async()=>{
  const app=screen();await tick();const $=id=>app.document.getElementById(id);
  assert.equal($('mystery-result').hidden,true);assert.equal($('mystery-chest').disabled,false);
  app.hold();const opening=$('mystery-open').fire('click');await tick();
  assert.equal($('mystery-chest').disabled,true);assert.equal($('mystery-open').disabled,true);
  await $('mystery-chest').fire('click');await $('mystery-open').fire('click');assert.equal(app.calls.filter(Boolean).length,1);
  app.release();await opening;
  assert.equal($('mystery-result').hidden,false);assert.equal($('mystery-food-name').textContent,'Meal <script>test</script>');assert.equal($('mystery-food-name').querySelector('script'),null);
  assert.equal($('mystery-peek-name').textContent,$('mystery-food-name').textContent);
  assert.equal($('mystery-peek-name').querySelector('script'),null);
  assert.equal($('mystery-peek').hidden,true);
  assert.equal($('mystery-scene').classList.contains('has-reward'),true);assert.equal($('mystery-reward').hidden,false);
  await $('mystery-add').fire('click');assert.deepEqual(app.added,[1]);
  await $('mystery-copy').fire('click');assert.deepEqual(app.copied,['OCEAN10']);
  await $('mystery-again').fire('click');assert.equal($('mystery-food-name').textContent,'Another meal');assert.equal($('mystery-reward').hidden,true);assert.equal($('mystery-code').textContent,'');assert.equal($('mystery-scene').classList.contains('has-reward'),false);
  const draws=app.calls.filter(Boolean);assert.equal(draws.length,2);assert.notEqual(draws[0].request_key,draws[1].request_key);
});
test('Empty catalog and request failures stay closed and can be retried without losing the request key',async()=>{
  const app=screen({count:0});await tick();const $=id=>app.document.getElementById(id);
  assert.equal($('mystery-open').disabled,true);assert.match($('mystery-status').textContent,/No dishes/);
  await $('mystery-open').fire('click');assert.equal(app.calls.filter(Boolean).length,0);
  app.setCount(1);await $('mystery-refresh').fire('click');assert.equal($('mystery-open').disabled,false);
  app.setFailure(503);await $('mystery-open').fire('click');assert.equal($('mystery-result').hidden,true);assert.equal($('mystery-scene').classList.contains('is-shaking'),false);
  assert.equal($('mystery-peek').hidden,true);
  const key=app.calls.filter(Boolean)[0].request_key;
  app.setFailure(0);await $('mystery-open').fire('click');assert.equal(app.calls.filter(Boolean)[1].request_key,key);assert.equal($('mystery-result').hidden,false);
  app.setFailure(409);await $('mystery-again').fire('click');assert.equal($('mystery-open').disabled,true);assert.equal($('mystery-refresh').hidden,false);assert.equal($('mystery-result').hidden,true);
});
test('Animation progresses from shake to opening to result and blocks clicks during all stages',async()=>{
  const app=screen({reduced:false,manualTimers:true});await tick();const $=id=>app.document.getElementById(id);
  const lid=$('mystery-lid-face');
  assert.equal(lid.getAttribute('d'),lid.getAttribute('data-lid-closed'));
  const opening=$('mystery-chest').fire('click');await tick();assert.equal($('mystery-scene').classList.contains('is-shaking'),true);assert.equal($('mystery-result').hidden,true);
  await app.advance();assert.equal($('mystery-scene').classList.contains('is-open'),true);assert.equal($('mystery-result').hidden,true);
  assert.equal($('mystery-peek').hidden,false);
  assert.equal($('mystery-peek-name').textContent,'Meal <script>test</script>');
  assert.equal(lid.getAttribute('d'),lid.getAttribute('data-lid-open'));
  await $('mystery-open').fire('click');assert.equal(app.calls.filter(Boolean).length,1);
  await app.advance();await opening;assert.equal($('mystery-result').hidden,false);assert.equal($('mystery-again').disabled,false);
  assert.equal($('mystery-peek').hidden,true);
  assert.equal($('mystery-peek-name').textContent,$('mystery-food-name').textContent);
  const again=$('mystery-again').fire('click');await tick();
  assert.equal(lid.getAttribute('d'),lid.getAttribute('data-lid-closed'));
  assert.equal($('mystery-peek').hidden,true);
  await app.advance();await app.advance();await app.advance();await again;
  assert.equal(lid.getAttribute('d'),lid.getAttribute('data-lid-open'));
});
