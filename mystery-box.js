'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const scene=$('mystery-scene');if(!scene)return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let busy=false,available=0,session=null,result=null,requestKey=null;
  const money=value=>'NT$'+Number(value).toLocaleString('en-US',{maximumFractionDigits:2});
  const pause=milliseconds=>motion.matches?Promise.resolve():new Promise(resolve=>setTimeout(resolve,milliseconds));
  function setChestOpen(value){
    // Keep the same opaque lid in the SVG at every stage, including reduced motion.
    $('mystery-lid').querySelectorAll('[data-lid-open]').forEach(path=>{
      path.setAttribute('d',path.getAttribute(value?'data-lid-open':'data-lid-closed'));
    });
    scene.classList.toggle('is-open',value);
  }
  function status(message){$('mystery-status').textContent=message;}
  function controls(value){
    busy=value;scene.setAttribute('aria-busy',String(value));
    $('mystery-chest').disabled=value||available===0||!!result;
    $('mystery-open').disabled=value||available===0;
    $('mystery-open').hidden=!!result&&!value;
    $('mystery-open').textContent=value?'Opening your surprise…':'Open Mystery Box';
    $('mystery-again').disabled=value;
    $('mystery-refresh').disabled=value;
    $('mystery-add').disabled=value;
  }
  async function request(data){
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
    try {
      const response=await fetch('api/mystery-box.php',{method:data?'POST':'GET',cache:'no-store',credentials:'same-origin',headers:data?{'Content-Type':'application/json','X-CSRF-Token':session.csrf}:{},body:data?JSON.stringify(data):undefined,signal:controller.signal});
      let body;
      try{body=await response.json();}catch{throw new Error('Your ocean surprise is temporarily unavailable. Please try again.');}
      if(!response.ok){const error=new Error(body.error||'Please try again.');error.status=response.status;error.empty=body.available_count===0;throw error;}
      return body;
    }catch(error){if(error.name==='AbortError')throw new Error('The ocean is taking a little longer. Please try again.');throw error;}
    finally{clearTimeout(timeout);}
  }
  async function initialise(){
    if(busy)return;
    controls(true);$('mystery-refresh').hidden=true;status('Checking for fresh ocean finds…');
    try{
      session=await request();available=session.available_count;
      $('mystery-availability').textContent=`${available} available ${available===1?'dish':'dishes'} · Every dish has an equal chance.`;
      status(available?'A little ocean adventure is waiting for you.':'No dishes are available right now. Please check back soon.');
      $('mystery-refresh').hidden=available>0;
    }catch(error){available=0;status(error.message);$('mystery-refresh').hidden=false;}
    finally{controls(false);}
  }
  function reveal(data){
    result=data;
    $('mystery-peek').hidden=true;
    $('mystery-photo').src=data.dish.image_path;$('mystery-photo').alt=data.dish.name;
    $('mystery-food-name').textContent=data.dish.name;$('mystery-food-category').textContent=data.dish.category;
    $('mystery-food-price').textContent=money(data.dish.price);
    $('mystery-food-description').textContent=data.dish.description;
    $('mystery-food-note').textContent=data.dish.note||'';
    $('mystery-food-note').hidden=!data.dish.note;
    $('mystery-cart-status').textContent='';$('mystery-copy-status').textContent='';
    $('mystery-reward').hidden=!data.reward;
    $('mystery-code').textContent=data.reward?data.reward.code:'';
    if(data.reward)$('mystery-reward-description').textContent=`Enjoy ${data.reward.discount_percent}% off your food subtotal. Enter this code at checkout.`;
    $('mystery-result').hidden=false;
    $('mystery-availability').textContent=`${data.available_count} available ${data.available_count===1?'dish':'dishes'} · Every dish has an equal chance.`;
    status(data.reward?'You Found a Hidden Treasure! Your meal and a little extra ocean luck are ready.':'The ocean picked something delicious for you.');
    $('mystery-food-name').focus({preventScroll:true});
    $('mystery-result').scrollIntoView({behavior:motion.matches?'instant':'smooth',block:'nearest'});
  }
  async function open(again=false){
    if(busy || available===0 || (result&&!again))return;
    controls(true);
    $('mystery-peek').hidden=true;
    $('mystery-peek-name').textContent='';
    if(again){
      result=null;$('mystery-result').hidden=true;setChestOpen(false);scene.classList.remove('has-reward','is-revealed');
      await pause(300);
    }
    scene.classList.add('is-shaking');$('mystery-refresh').hidden=true;
    status('Listening to the ocean… Finding your surprise.');
    try{
      if(!requestKey){const bytes=crypto.getRandomValues(new Uint8Array(32));requestKey=Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');}
      let data;
      const started=Date.now();
      try{data=await request({request_key:requestKey});}
      catch(error){
        if(error.status!==403)throw error;
        session=await request();data=await request({request_key:requestKey});
      }
      if(!data.dish || !Number.isSafeInteger(data.dish.id) || !Number.isFinite(data.dish.price) || typeof data.dish.name!=='string' || typeof data.dish.description!=='string' || !/^images\/[^\\?#]+$/u.test(data.dish.image_path) || data.dish.image_path.split('/').some(part=>part==='.'||part==='..'))throw new Error('This surprise could not be displayed. Please try again.');
      available=data.available_count;
      await pause(Math.max(0,600-(Date.now()-started)));
      scene.classList.remove('is-shaking');setChestOpen(true);
      scene.classList.toggle('has-reward',!!data.reward);
      $('mystery-peek-name').textContent=data.dish.name;
      $('mystery-peek').hidden=false;
      status(`Your ocean pick: ${data.dish.name}. Revealing your dish…`);
      // Warm the photo cache while the name is displayed; this is the same server draw.
      $('mystery-photo').src=data.dish.image_path;
      await pause(1700);
      scene.classList.add('is-revealed');reveal(data);requestKey=null;
    }catch(error){
      $('mystery-peek').hidden=true;
      setChestOpen(false);scene.classList.remove('is-shaking','has-reward','is-revealed');
      if(error.empty){available=0;$('mystery-availability').textContent='Every available dish will have an equal chance when the menu returns.';}
      status(error.message||'Your surprise could not be opened. Please try again.');$('mystery-refresh').hidden=false;
    }finally{controls(false);}
  }
  $('mystery-chest').addEventListener('click',()=>open());
  $('mystery-open').addEventListener('click',()=>open());
  $('mystery-again').addEventListener('click',()=>open(true));
  $('mystery-refresh').addEventListener('click',initialise);
  $('mystery-add').addEventListener('click',()=>{
    if(busy||!result)return;
    $('mystery-cart-status').textContent=window.TideCart?.add(result.dish.id,result.dish.name)?`${result.dish.name} added to your cart.`:'A dish can have up to 99 portions in your cart.';
  });
  $('mystery-copy').addEventListener('click',async()=>{
    if(!result?.reward)return;
    const code=result.reward.code;
    try{await navigator.clipboard.writeText(code);$('mystery-copy-status').textContent='Code copied. A little ocean luck, saved!';}
    catch{
      const node=$('mystery-code');const selection=window.getSelection?.();
      if(selection&&document.createRange){const range=document.createRange();range.selectNodeContents(node);selection.removeAllRanges();selection.addRange(range);}
      $('mystery-copy-status').textContent=`Select and copy your code: ${code}`;
    }
  });
  initialise();
})();
