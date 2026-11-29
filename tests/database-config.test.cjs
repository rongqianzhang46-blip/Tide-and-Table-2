const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const php=process.env.TIDE_PHP||'/Applications/MAMP/bin/php/php8.3.36/bin/php';
function check(local,overrides={}){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'tide-db-config-'));
  try{
    fs.copyFileSync(path.join(__dirname,'../config/database.php'),path.join(folder,'database.php'));
    if(local)fs.writeFileSync(path.join(folder,'database.local.php'),"<?php return ['host'=>'127.0.0.1','port'=>'1','user'=>'local-only','password'=>'fixture-local-secret'];");
    const env={...process.env};for(const key of Object.keys(env))if(key.startsWith('TIDE_DB_'))delete env[key];Object.assign(env,overrides);
    return execFileSync(php,['-r',"require 'database.php';try{database();echo 'connected';}catch(Throwable $e){echo $e->getMessage();}"],{cwd:folder,env,encoding:'utf8'});
  }finally{fs.rmSync(folder,{recursive:true,force:true});}
}
test('An unconfigured deployment requires its password instead of assuming MAMP credentials',()=>{
  assert.equal(check(false),'TIDE_DB_PASSWORD must be set.');
});
test('Explicit deployment configuration never falls back to a machine-specific password',()=>{
  assert.equal(check(true,{TIDE_DB_HOST:'127.0.0.1',TIDE_DB_PASSWORD:''}),'TIDE_DB_PASSWORD must be set.');
  assert.equal(check(true,{TIDE_DB_HOST:'127.0.0.1'}),'TIDE_DB_PASSWORD must be set.');
});
