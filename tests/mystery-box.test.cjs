const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const php=process.env.TIDE_PHP||'/Applications/MAMP/bin/php/php8.3.36/bin/php';
const base=process.env.TIDE_TEST_URL||'http://localhost:8890/';

test('Server draw covers every catalog index, exact 5% boundary and live catalog edits',()=>{
  const result=JSON.parse(execFileSync(php,[path.join(root,'tests/mystery-service.php')],{cwd:root,encoding:'utf8'}));
  assert.equal(result.passed,true);assert.equal(result.eligible_indices_tested,41);assert.equal(result.reward_wins_out_of_100,5);
  assert.equal(result.failure_rollback,true);
});

test('Mystery API authenticates requests, retries consistently, syncs availability and uses a real checkout coupon',async()=>{
  let cookie='',csrf;
  async function request(route,data,extra={}){
    const response=await fetch(new URL(route,base),{method:data?'POST':'GET',headers:{...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json','X-CSRF-Token':csrf||''}:{}),...extra},body:data?JSON.stringify(data):undefined});
    for(const header of response.headers.getSetCookie())if(header.startsWith('tide_guest='))cookie=header.split(';')[0];
    const body=await response.json();if(body.csrf)csrf=body.csrf;return {response,body};
  }
  const baseline=(await request('api/foods.php')).body.dishes;
  let settings=await request('api/mystery-box.php');assert.equal(settings.response.status,200);assert.equal(settings.body.available_count,baseline.length);assert.equal(settings.body.reward_chance_percent,5);
  const key=randomBytes(32).toString('hex');
  assert.equal((await request('api/mystery-box.php',{request_key:key},{'X-CSRF-Token':'forged'})).response.status,403);
  assert.equal((await request('api/mystery-box.php',{request_key:'invalid'})).response.status,422);
  const first=await request('api/mystery-box.php',{request_key:key,food_id:4294967295,reward:true,chance:100});
  assert.equal(first.response.status,200);
  const expected=baseline.find(dish=>dish.id===first.body.dish.id);assert.ok(expected);
  for(const field of ['name','price','description','category','image_path','note'])assert.equal(first.body.dish[field],expected[field]);
  assert.equal(first.body.available_count,baseline.length);
  if(first.body.reward){assert.equal(first.body.reward.code,'OCEAN10');assert.equal(first.body.reward.discount_percent,10);}
  const replay=await request('api/mystery-box.php',{request_key:key});assert.equal(replay.body.replayed,true);assert.deepEqual(replay.body.dish,first.body.dish);assert.deepEqual(replay.body.reward,first.body.reward);
  const fresh=await request('api/mystery-box.php',{request_key:randomBytes(32).toString('hex')});assert.equal(fresh.response.status,200);assert.notEqual(fresh.body.replayed,true);
  const quote=await request('api/checkout.php',{items:[{id:expected.id,quantity:1}],coupon_code:'OCEAN10'});assert.equal(quote.response.status,200);assert.equal(quote.body.quote.discount_cents,Math.floor((Math.round(expected.price*100)+5)/10));
  const prefix='__reviews_integration_'+randomBytes(8).toString('hex');
  const fixture=action=>JSON.parse(execFileSync(php,[path.join(root,'tests/review-fixture.php'),JSON.stringify({prefix,action})],{cwd:root,encoding:'utf8'}));
  fixture('create');
  try{
    settings=await request('api/mystery-box.php');assert.equal(settings.body.available_count,baseline.length+3);
    const draw=await request('api/mystery-box.php',{request_key:randomBytes(32).toString('hex')});assert.equal(draw.body.available_count,baseline.length+3);
  }finally{fixture('cleanup');}
  assert.deepEqual((await request('api/foods.php')).body.dishes,baseline);
  assert.equal((await request('api/mystery-box.php')).body.available_count,baseline.length);
});
