const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const sql=fs.readFileSync(path.join(root,'database.sql'),'utf8');
const rows=[...sql.matchAll(/^SELECT ('(?:[^']|'')*'(?:, '(?:[^']|'')*'){6}), NULL$/gm)].map(match=>{
 const values=[...match[1].matchAll(/'((?:[^']|'')*)'/g)].map(m=>m[1].replace(/''/g,"'"));
 return {id:Number(values[0]),name:values[1],description:values[2],category:values[3],price:values[4],image_path:values[5],note:values[6]};
});
test('All twenty seed descriptions meet word limits and live PHP serves the same complete copy',async()=>{
 assert.equal(rows.length,20);const response=await fetch((process.env.TIDE_TEST_URL||'http://localhost:8890/')+'api/foods.php');assert.equal(response.status,200);const foods=(await response.json()).dishes;
 for(const row of rows){
  const count=row.description.split(/\s+/).length;assert.ok(count>=15&&count<=25,row.name);
  assert.ok(row.note.split(/\s+/).length>=5&&row.note.split(/\s+/).length<=12,row.name);assert.ok(!/[\u2026]|\.\.\./.test(row.description+row.note));
  const food=foods.find(food=>food.id===row.id);assert.ok(food);for(const key of ['name','description','category','image_path','note'])assert.equal(food[key],row[key]);assert.equal(food.price,Number(row.price));
 }
});
test('SQL copy update is repeatable, preserves other fields and unrelated dishes, and guards renamed IDs',()=>{
 const result=JSON.parse(execFileSync('/Applications/MAMP/bin/php/php8.3.36/bin/php',[path.join(__dirname,'menu-copy-service.php')],{input:JSON.stringify(rows),encoding:'utf8'}));
 assert.equal(result.rows.length,21);
 for(const expected of rows){const row=result.rows.find(row=>row.id===expected.id);assert.equal(row.description,expected.description);assert.equal(row.note,expected.note);assert.equal(row.name,expected.name);assert.equal(row.price,'13.00');assert.equal(row.category,'Fixture');assert.equal(row.image_path,'images/fixture.jpg');}
 assert.equal(result.rows.at(-1).description,'Keep description');assert.equal(result.rows.at(-1).note,'Keep note');
 assert.equal(result.renamed.description,'Keep renamed description');assert.equal(result.renamed.note,'Keep renamed note');
});
