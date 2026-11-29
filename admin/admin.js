'use strict';
const upload = document.getElementById('image');
const preview = document.getElementById('image-preview');
if (upload && preview) {
  const original = preview.src;
  let objectUrl;
  upload.addEventListener('change', () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const file = upload.files[0];
    preview.src = file ? (objectUrl = URL.createObjectURL(file)) : original;
  });
}

const privateLink=document.getElementById('admin-private-link');
const privateCopy=document.getElementById('admin-copy-review-link');
if(privateLink && privateCopy){
  privateLink.value=new URL(privateLink.value,location.href).href;
  privateCopy.addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(privateLink.value);document.getElementById('admin-link-status').textContent='Private link copied.';}
    catch{privateLink.focus();privateLink.select();document.getElementById('admin-link-status').textContent='Select and copy the private link.';}
  });
}

(() => {
  const trigger=document.getElementById('admin-menu-toggle');
  const panel=document.getElementById('admin-navigation-panel');
  const header=document.getElementById('admin-navigation');
  const overlay=document.getElementById('admin-nav-overlay');
  if(!trigger||!panel||!header||!overlay)return;
  const mobile=window.matchMedia('(max-width: 1199px)');
  document.documentElement.classList.add('admin-nav-ready');trigger.hidden=false;
  function setOpen(open,focus=false){
    open=!!open&&mobile.matches;
    header.classList.toggle('is-open',open);document.body.classList.toggle('admin-menu-open',open);
    trigger.setAttribute('aria-expanded',String(open));trigger.setAttribute('aria-label',open?'Close admin navigation':'Open admin navigation');
    trigger.textContent=open?'×':'☰';overlay.hidden=!open;panel.inert=mobile.matches&&!open;
    if(focus)(open?panel.querySelector('a'):trigger)?.focus();
  }
  trigger.addEventListener('click',()=>setOpen(!header.classList.contains('is-open'),true));
  overlay.addEventListener('click',()=>setOpen(false,true));
  document.addEventListener('keydown',event=>{
    if(!header.classList.contains('is-open'))return;
    if(event.key==='Escape'){event.preventDefault();setOpen(false,true);}
    if(event.key==='Tab'){
      const controls=[trigger,...panel.querySelectorAll('a,button')];const first=controls[0],last=controls.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  mobile.addEventListener('change',()=>setOpen(false));setOpen(false);
})();
