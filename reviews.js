'use strict';
window.OceanReviews=(() => {
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const $=id=>document.getElementById(id);
  const starPath='M24 3C25 3 28 15 30 17C32 19 45 17 45 19C45 21 34 27 33 29C32 32 38 44 36 45C34 46 26 36 24 36C21 36 13 46 11 45C9 44 16 32 15 29C14 27 3 21 3 19C3 17 16 19 18 17C20 15 23 3 24 3Z';
  const star=()=>`<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="${starPath}"/></svg>`;
  function stars(rating=null) {
    const value=Number(rating)||0;
    return `<span class="starfish-display" role="img" aria-label="${rating===null?'No rating':(Math.round(value*10)/10).toFixed(1)+' out of 5 starfish'}">${Array.from({length:5},(_,i)=>`<span class="starfish-icon">${star()}<span class="starfish-fill" style="width:${Math.max(0,Math.min(1,value-i))*100}%">${star()}</span></span>`).join('')}</span>`;
  }
  const ratingLabel=food=>(Math.floor((Number(food.rating_sum)*20+Number(food.review_count))/(2*Number(food.review_count)))/10).toFixed(1);
  function rating(food) {
    const count=Number(food.review_count)||0;
    const label=count?`${ratingLabel(food)} out of 5, ${count} ${count===1?'review':'reviews'}`:'No reviews yet';
    return `<button class="card-rating" type="button" aria-label="View reviews for ${esc(food.name)}: ${esc(label)}" title="${esc(label)}">${stars(count?food.average_rating:null)}<span>${count?ratingLabel(food)+' ('+count+')':'New'}</span></button>`;
  }
  function summary(food) {
    return `<button class="review-summary" type="button" aria-label="View reviews for ${esc(food.name)}"><span class="view-reviews-label">View Reviews ↗</span></button>`;
  }
  function description(food,prefix='menu') {
    const id=`${prefix}-description-${food.id}`;
    return `<div class="card-description"><p id="${esc(id)}" class="food-description">${esc(food.description)}</p><button class="description-toggle" type="button" aria-expanded="false" aria-controls="${esc(id)}" hidden>Read More</button></div>`;
  }
  function measureDescription(block) {
    const button=block.querySelector('.description-toggle');
    if(!button || button.getAttribute('aria-expanded')==='true')return;
    const paragraph=block.querySelector('.food-description');
    button.hidden=!(paragraph.scrollHeight>paragraph.clientHeight+1);
  }
  function bindDescription(card) {
    const block=card.querySelector('.card-description');if(!block)return;
    const button=block.querySelector('.description-toggle');
    button.addEventListener('click',()=>{
      const expanded=button.getAttribute('aria-expanded')!=='true';
      block.classList.toggle('is-expanded',expanded);
      button.setAttribute('aria-expanded',String(expanded));
      button.textContent=expanded?'Read Less':'Read More';
      if(!expanded)measureDescription(block);
    });
    if(window.requestAnimationFrame)window.requestAnimationFrame(()=>measureDescription(block));else measureDescription(block);
  }
  window.addEventListener?.('resize',()=>{
    document.querySelectorAll('.card-description').forEach(measureDescription);
  });
  function compareFoods(a,b,sort) {
    const ac=Number(a.review_count)||0,bc=Number(b.review_count)||0;
    if(sort==='top_rated') return ((bc>0)-(ac>0)) || (ac&&bc ? (Number(b.rating_sum)*ac-Number(a.rating_sum)*bc) : 0) || bc-ac || a.id-b.id;
    if(sort==='most_reviewed') return bc-ac || a.id-b.id;
    return a.id-b.id;
  }
  async function request(route,data,csrf) {
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
    try {
      const response=await fetch(route,{method:data?'POST':'GET',cache:'no-store',credentials:'same-origin',headers:data?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:data?JSON.stringify(data):undefined,signal:controller.signal});
      let result;
      try {result=await response.json();}catch {throw new Error('Ocean Reviews is temporarily unavailable. Please try again.');}
      if(!response.ok){const error=new Error(result.error||'Please try again.');error.status=response.status;throw error;}
      return result;
    }catch(error){if(error.name==='AbortError')throw new Error('The request timed out. Your input has been kept. Please try again.');throw error;}
    finally{clearTimeout(timer);}
  }
  const date=value=>new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'Asia/Taipei'}).format(new Date(value));
  const dialog=$('ocean-reviews-dialog');
  let activeId=null,page=1,version=0;
  async function loadReviews() {
    const current=++version;
    $('reviews-status').textContent='Loading Ocean Reviews…';$('reviews-retry').hidden=true;
    $('review-list').replaceChildren();$('review-pagination').replaceChildren();
    try {
      const data=await request(`api/reviews.php?food_id=${activeId}&sort=${encodeURIComponent($('review-sort').value)}&page=${page}`);
      if(current!==version || !dialog.open)return;
      const food=data.food;
      if(typeof window.updateOceanReviewStats==='function')window.updateOceanReviewStats(food);
      $('review-food-name').textContent=food.name;$('review-food-photo').src=food.image_path;$('review-food-photo').alt=food.name;
      $('review-food-summary').innerHTML=stars(food.average_rating)+(food.review_count?`<strong>${ratingLabel(food)} / 5 · ${food.review_count} reviews</strong>`:'<span>No reviews yet</span>');
      $('rating-distribution').replaceChildren();
      for(let rating=5;rating>=1;rating--){
        const count=Number(data.distribution[rating])||0;
        const row=document.createElement('div');row.className='distribution-row';
        row.innerHTML=`<span>${rating}</span><progress value="${count}" max="${data.total||1}" aria-label="${rating} starfish: ${count} reviews"></progress><span>${count} (${data.total?Math.round(count/data.total*100):0}%)</span>`;
        $('rating-distribution').append(row);
      }
      for(const review of data.reviews){
        const article=document.createElement('article');article.className='ocean-review';
        article.innerHTML=`<div class="review-author"><strong>${esc(review.display_name)}</strong><span class="verified-order">Verified Order</span></div>${stars(review.rating)}<time datetime="${esc(review.created_at)}">${esc(date(review.created_at))}</time><div class="review-tags">${review.tags.map(tag=>`<span>${esc(tag)}</span>`).join('')}</div>${review.comment?`<p class="review-comment">${esc(review.comment)}</p>`:''}`;
        $('review-list').append(article);
      }
      $('reviews-status').textContent=data.total?'':'No reviews yet. Be the first to share your experience!';
      page=data.page;
      if(data.pages>1){
        for(const [step,label] of [[-1,'← Previous'],[1,'Next →']]){
          const button=document.createElement('button');button.type='button';button.className='button secondary';button.textContent=label;button.disabled=page+step<1||page+step>data.pages;
          button.addEventListener('click',()=>{page+=step;loadReviews();});$('review-pagination').append(button);
        }
        const label=document.createElement('span');label.textContent=`Page ${page} of ${data.pages}`;$('review-pagination').append(label);
      }
    }catch(error){if(current===version){$('reviews-status').textContent=error.message;$('reviews-retry').hidden=false;}}
  }
  function open(foodId){
    if(!dialog)return;
    activeId=foodId;page=1;$('review-sort').value='recent';
    $('review-food-name').textContent='Ocean Reviews';$('review-food-photo').removeAttribute('src');$('review-food-photo').alt='';$('review-food-summary').replaceChildren();$('rating-distribution').replaceChildren();
    if(typeof window.showDialog==='function')window.showDialog(dialog);else dialog.showModal();
    loadReviews();
  }
  if(dialog){
    $('review-sort').addEventListener('change',()=>{page=1;loadReviews();});
    $('reviews-retry').addEventListener('click',loadReviews);
    dialog.addEventListener('close',()=>{
      version++;
      if(typeof window.renderMenu==='function')window.renderMenu();
      document.querySelector(`#dish-${activeId} .review-summary`)?.focus();
    });
  }
  let favoritesVersion=0;
  let favoritesRefreshedAt=Date.now();
  async function loadFavorites(){
    const grid=$('favorites-grid');if(!grid)return;
    const current=++favoritesVersion;favoritesRefreshedAt=Date.now();
    $('favorites-status').textContent='Discovering Ocean Favorites…';$('favorites-retry').hidden=true;
    try {
      const data=await request('api/top-rated.php');if(current!==favoritesVersion)return;grid.replaceChildren();
      const titles=['Ocean Champion','Campus Favorite','Rising Tide'];
      data.foods.forEach((food,index)=>{
        const card=document.createElement('article');card.className=`favorite-card favorite-rank-${index+1}`;
        card.innerHTML=`<button class="photo-button" type="button" aria-label="Enlarge photo of ${esc(food.name)}"><img src="${esc(food.image_path)}" alt="${esc(food.name)}" width="400" height="240" loading="lazy"><span class="favorite-rank">${star()}<span>#${index+1} · ${titles[index]}</span></span><span class="zoom-label" aria-hidden="true">↗</span></button><div class="favorite-copy"><div class="card-meta"><span class="card-category">${esc(food.category)}</span>${rating(food)}</div><h3>${esc(food.name)}</h3>${description(food,'favorite')}${summary(food)}<div class="card-bottom"><p class="food-note" ${food.note?'':'hidden'}>${esc(food.note)}</p><div class="food-card-footer"><strong class="food-price">NT$${food.price}</strong><button class="button primary favorite-add" type="button">Add to Cart +</button></div></div></div>`;
        card.querySelector('.photo-button').addEventListener('click',()=>window.openPhoto?.(food));
        card.querySelector('.review-summary').addEventListener('click',()=>open(food.id));
        card.querySelector('.card-rating').addEventListener('click',()=>open(food.id));
        card.querySelector('.favorite-add').addEventListener('click',()=>{$('favorites-status').textContent=window.TideCart?.add(food.id,food.name)?`${food.name} added to your cart.`:'A dish can have up to 99 portions.';});grid.append(card);bindDescription(card);
      });
      $('favorites-status').textContent=data.foods.length?'':'Our ocean favorites are still waiting to be discovered!';
    }catch(error){if(current===favoritesVersion){$('favorites-status').textContent=error.message;$('favorites-retry').hidden=false;}}
  }
  $('favorites-retry')?.addEventListener('click',loadFavorites);
  loadFavorites();
  const refreshOnReturn=()=>{if(!document.hidden && Date.now()-favoritesRefreshedAt>1500)loadFavorites();};
  window.addEventListener?.('focus',refreshOnReturn);
  document.addEventListener?.('visibilitychange',refreshOnReturn);

  async function initialiseReviewPage(){
    const list=$('eligible-foods');if(!list)return;
    const status=$('eligibility-status');const retry=$('eligibility-retry');
    const token=new URLSearchParams(location.hash.slice(1)).get('token');
    if(!/^[a-f0-9]{64}$/.test(token||'')){status.textContent='This private review link is invalid. Use the link saved from your order confirmation.';return;}
    status.textContent='Checking your order…';retry.hidden=true;
    try {
      const session=await request('api/checkout.php');
      const data=await request('api/review-eligibility.php',{token},session.csrf);
      $('review-order-reference').textContent=`${data.order_reference} · ${data.status.charAt(0).toUpperCase()+data.status.slice(1)}`;
      status.textContent=data.can_review?'Only dishes purchased in this order can be reviewed.':'You can leave a review once your order is completed.';
      if(data.status==='cancelled')status.textContent='This order was cancelled and cannot be reviewed.';
      list.replaceChildren();
      data.items.forEach(item=>{
        const article=document.createElement('article');article.className='shop-panel review-form-card';
        article.innerHTML=`<div class="review-dish"><img src="${esc(item.image_path)}" alt="${esc(item.name)}" width="100" height="100"><div><h2>${esc(item.name)}</h2><span class="verified-order">Verified Order</span></div></div>`;
        if(item.reviewed){const p=document.createElement('p');p.className='review-submitted';p.textContent='Already Reviewed · Review Submitted';article.append(p);}
        else if(data.can_review){
          const form=document.createElement('form');form.className='ocean-review-form';
          const labels=['Disappointing','Could Be Better','Pretty Good','Loved It!','Absolutely Amazing!'];
          form.innerHTML=`<h3>Write a Review</h3><label>Display Name <span>(optional)</span><input name="display_name" maxlength="60" autocomplete="nickname" placeholder="Anonymous Ocean Guest"></label><fieldset class="starfish-picker"><legend>Starfish Rating <span>(required)</span></legend><div class="starfish-options">${labels.map((label,index)=>`<label class="starfish-option"><input type="radio" name="rating" value="${index+1}" required aria-label="${index+1} — ${label}">${star()}</label>`).join('')}</div><p class="rating-label" aria-live="polite">Choose your starfish rating.</p></fieldset><fieldset class="tag-picker"><legend>Quick Review Tags <span>(optional · choose up to 5)</span></legend><div class="quick-review-tags">${data.allowed_tags.map(tag=>`<label class="tag-option"><input type="checkbox" name="tags" value="${esc(tag)}"><span>${esc(tag)}</span></label>`).join('')}</div></fieldset><label>Your Review <span>(optional)</span><textarea name="comment" rows="4" maxlength="1000" placeholder="Tell us about your meal…"></textarea></label><p class="review-character-count" aria-live="polite">0 / 500</p><p class="review-form-status" role="status" aria-live="polite"></p><button class="button primary" type="submit">Submit Review ↗</button>`;
          const options=[...form.querySelectorAll('.starfish-option')];const picker=form.querySelector('.starfish-options');
          const paint=value=>{options.forEach((option,index)=>option.classList.toggle('selected',index<value));form.querySelector('.rating-label').textContent=value?`${value} / 5 — ${labels[value-1]}`:'Choose your starfish rating.';};
          const selected=()=>Number(form.querySelector('[name="rating"]:checked')?.value)||0;
          options.forEach((option,index)=>{option.addEventListener('pointerenter',()=>paint(index+1));option.querySelector('input').addEventListener('change',()=>{paint(selected());option.classList.remove('starfish-pop');void option.offsetWidth;option.classList.add('starfish-pop');});});
          picker.addEventListener('pointerleave',()=>paint(selected()));
          const message=form.querySelector('.review-form-status');
          form.querySelectorAll('[name="tags"]').forEach(input=>input.addEventListener('change',()=>{if(form.querySelectorAll('[name="tags"]:checked').length>5){input.checked=false;message.textContent='Choose up to five review tags.';}else message.textContent='';}));
          const comment=form.querySelector('[name="comment"]');
          comment.addEventListener('input',()=>{const count=Array.from(comment.value).length;form.querySelector('.review-character-count').textContent=`${count} / 500`;comment.setCustomValidity(count>500?'Use at most 500 characters.':'');});
          let submitting=false;
          form.addEventListener('submit',async event=>{
            event.preventDefault();if(submitting||!form.reportValidity())return;
            submitting=true;const submit=form.querySelector('[type="submit"]');submit.disabled=true;message.textContent='Sharing your wave of feedback…';
            try {
              const result=await request('api/submit-review.php',{token,food_id:item.id,rating:selected(),display_name:form.querySelector('[name="display_name"]').value,comment:comment.value,tags:[...form.querySelectorAll('[name="tags"]:checked')].map(input=>input.value)},session.csrf);
              const success=document.createElement('p');success.className='review-submitted';success.setAttribute('role','status');success.textContent=result.message+' Review Submitted.';form.replaceWith(success);
            }catch(error){message.textContent=error.message;submitting=false;submit.disabled=false;}
          });
          article.append(form);
        }
        list.append(article);
      });
    }catch(error){status.textContent=error.message;retry.hidden=false;}
  }
  $('eligibility-retry')?.addEventListener('click',initialiseReviewPage);
  initialiseReviewPage();
  return {star,stars,rating,summary,description,bindDescription,compareFoods,open,refreshFavorites:loadFavorites};
})();
