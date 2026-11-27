const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const php='/Applications/MAMP/bin/php/php8.3.36/bin/php';
const root=path.resolve(__dirname,'..');
function page(foods,parameters={}){
  return JSON.parse(execFileSync(php,['-r','require "config/menu.php"; $input=json_decode(stream_get_contents(STDIN),true); echo json_encode(menu_page($input[0],$input[1]));'],{cwd:root,input:JSON.stringify([foods,parameters]),encoding:'utf8'}));
}
const foods=Array.from({length:41},(_,i)=>({id:i+1,name:`Meal ${i+1}`,description:'Comfort food 海洋',category:i%2?'Desserts':'Main Dishes',note:'Fresh',review_count:i%3,rating_sum:(i%3)*((i%5)+1)}));
test('PHP filters and sorts before slicing six rows and adapts to catalog changes',()=>{
  let result=page(foods,{page:'2'});assert.equal(result.pagination.pages,7);assert.deepEqual(result.dishes.map(x=>x.id),[7,8,9,10,11,12]);
  result=page(foods,{category:'Desserts',page:'2',q:'海洋',sort:'most_reviewed'});
  assert.equal(result.pagination.total,20);assert.equal(result.pagination.pages,4);assert.equal(result.dishes.length,6);
  assert.ok(result.dishes.every(x=>x.category==='Desserts'));assert.equal(result.pagination.q,'海洋');
  assert.equal(page([...foods,...foods.map(x=>({...x,id:x.id+41}))],{page:'99'}).pagination.pages,14);
  assert.equal(page(foods.slice(0,7),{page:'7'}).pagination.page,2);
  for(const value of ['0','-1','x','1.5',[],{}])assert.equal(page(foods,{page:value}).pagination.page,1);
  assert.equal(page(foods,{page:'9999'}).pagination.page,7);
  result=page(foods,{q:'no such meal'});assert.equal(result.pagination.pages,0);assert.equal(result.pagination.page,1);assert.deepEqual(result.dishes,[]);
  assert.deepEqual(page([]).pagination.categories,[]);
  assert.equal(page(foods,{search:'Meal 41'}).dishes[0].id,41);
  const ranking=[{...foods[0],id:1,review_count:5,rating_sum:24},{...foods[0],id:2,review_count:8,rating_sum:38},{...foods[0],id:3,review_count:0,rating_sum:0}];
  assert.deepEqual(page(ranking,{sort:'top_rated'}).dishes.map(x=>x.id),[1,2,3]);
});
test('MAMP paginates the current MySQL catalog, preserves filters, handles bounds and keeps full cart API',async()=>{
  const base=process.env.TIDE_TEST_URL||'http://localhost:8890/';
  const get=async query=>{const response=await fetch(base+'api/foods.php'+query);assert.equal(response.status,200);return response.json();};
  const all=(await get('')).dishes;const expected=all.map(x=>x.id);const found=[];
  for(let number=1;number<=Math.ceil(all.length/6);number++){
    const response=await get('?page='+number);assert.ok(response.dishes.length<=6);assert.equal(response.pagination.total,all.length);assert.equal(response.pagination.page,number);
    found.push(...response.dishes.map(x=>x.id));
  }
  assert.deepEqual(found,expected);
  const category=all[0].category;const query=new URLSearchParams({page:'2',category,q:all[0].name,sort:'top_rated'});
  const filtered=await get('?'+query);assert.equal(filtered.pagination.category,category);assert.equal(filtered.pagination.q,all[0].name);assert.equal(filtered.pagination.sort,'top_rated');assert.ok(filtered.dishes.every(x=>x.category===category));assert.equal(filtered.pagination.page,1);
  assert.equal((await get('?page=99999')).pagination.page,Math.ceil(all.length/6));
  assert.equal((await get('?page=-1')).pagination.page,1);
  const invalid=await get('?page[]=2&category[]=x&sort[]=x&q[]=x');assert.equal(invalid.pagination.page,1);assert.equal(invalid.pagination.category,'All');
  assert.equal((await get('')).dishes.length,all.length,'Cart still receives every available meal');
});
