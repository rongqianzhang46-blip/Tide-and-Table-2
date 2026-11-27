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
