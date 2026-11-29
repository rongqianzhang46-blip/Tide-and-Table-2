'use strict';
// 餐點內容統一由 PHP / MySQL 提供，不保留前端固定資料備援。
let dishes = [];
const $ = id => document.getElementById(id);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const menuParameters = new URLSearchParams(window.location.search || '');
let currentCategory = menuParameters.get('category') || 'All';
let currentPage = menuParameters.get('page') || '1';
let currentSort = menuParameters.get('sort') || 'default';
let currentSearch = menuParameters.get('q') ?? menuParameters.get('search') ?? '';
let menuPagination = {page:1,pages:0,per_page:6,total:0,total_all:0,categories:[]};
function menuQuery(page=currentPage) {
  const query=new URLSearchParams({page:String(page),category:currentCategory,sort:currentSort});
  if(currentSearch)query.set('q',currentSearch);
  return query.toString();
}
function menuPageURL(page=currentPage) {
  return `${window.location.pathname || 'index.html'}?${menuQuery(page)}`;
}
const grid = $('food-grid');
const cardObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  entries.forEach(entry => { if(entry.isIntersecting) {entry.target.classList.remove('awaiting-reveal');cardObserver.unobserve(entry.target);} });
}, {threshold:0.06}) : null;

function renderMenu() {
  if (cardObserver) cardObserver.disconnect();
  const {pages,total,per_page} = menuPagination;
  const start = (currentPage - 1) * per_page;
  grid.replaceChildren();
  dishes.forEach(dish => {
    const card = document.createElement('article');
    card.className = 'food-card';card.setAttribute('id',`dish-${dish.id}`);
    // 資料庫文字須跳脫後才插入 HTML，避免將餐點內容當成程式執行。
    card.innerHTML = `<button class="photo-button" type="button" aria-label="Enlarge photo of ${escapeHtml(dish.name)}"><img src="${escapeHtml(dish.image_path)}" alt="${escapeHtml(dish.name)}" width="1050" height="1400" loading="lazy"><span class="card-number">${String(dish.id).padStart(2,'0')}</span><span class="zoom-label" aria-hidden="true">↗</span></button><div class="w3-container card-content"><div class="card-meta"><span class="card-category">${escapeHtml(dish.category)}</span>${window.OceanReviews?.rating(dish)||''}</div><h3>${escapeHtml(dish.name)}</h3>${window.OceanReviews?.description(dish,'menu')||`<p class="food-description">${escapeHtml(dish.description)}</p>`}${window.OceanReviews?.summary(dish)||''}<div class="card-bottom"><p class="food-note">${escapeHtml(dish.note)}</p><div class="food-card-footer"><span class="food-price">NT$${dish.price}</span><button class="button primary cart-add" type="button">Add to Cart +</button></div></div></div>`;
    card.querySelector('button').addEventListener('click', () => openPhoto(dish));
    card.querySelector('.review-summary')?.addEventListener('click', () => window.OceanReviews.open(dish.id));
    card.querySelector('.card-rating')?.addEventListener('click', () => window.OceanReviews.open(dish.id));
    card.querySelector('.cart-add').addEventListener('click', () => {
      const added=window.TideCart?.add(dish.id,dish.name);
      $('cart-feedback').textContent=added ? `${dish.name} added to your cart.` : 'A dish can have up to 99 portions in your cart.';
    });
    grid.append(card);
    window.OceanReviews?.bindDescription(card);
    if(cardObserver && !reduceMotion.matches) {card.classList.add('awaiting-reveal');cardObserver.observe(card);}
  });
  $('menu-status').textContent = total ? `Showing ${start+1}–${Math.min(start+dishes.length,total)} of ${total} dishes` : 'No dishes match your selection.';
  const pagination = $('pagination');
  pagination.replaceChildren();
  if (!pages) return;
  function pageButton(label,page,accessibleLabel) {
    const b = document.createElement('button');
    b.textContent = label;b.setAttribute('aria-label',accessibleLabel);
    if(page < 1 || page > pages) b.disabled = true;
    if(typeof label === 'number' && page === currentPage) b.setAttribute('aria-current','page');
    b.addEventListener('click', () => {
      if(!b.disabled)window.location.assign(`${menuPageURL(page)}#menu`);
    });
    pagination.append(b);
  }
  pageButton('←',currentPage-1,'Previous menu page');
  for(let i=1;i<=pages;i++) pageButton(i,i,`Menu page ${i}`);
  pageButton('→',currentPage+1,'Next menu page');
}
function applyMenuCategory(button) {
  currentCategory = button.dataset.category;currentPage=1;
  $('filters').querySelectorAll('button').forEach(b => {
    const selected = b === button;
    b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));
  });
  loadMenu();
}
$('menu-sort').addEventListener('change', event=>{currentSort=event.target.value;currentPage=1;loadMenu();});
$('filters').addEventListener('click',event=>{
  const button=event.target.closest('[data-category]');
  if(button)applyMenuCategory(button);
});

// 原模板選單改為 class 控制，切換回桌面時不會被 inline display 隱藏。
const sidebar = $('mySidebar');
const overlay = $('myOverlay');
const mobileQuery = window.matchMedia('(max-width: 1199px)');
let previousMenuFocus;
function syncSidebar() {
  sidebar.inert = mobileQuery.matches && !sidebar.classList.contains('open');
}
function closeMenu(restore = true) {
  sidebar.classList.remove('open');overlay.hidden=true;
  $('open-nav').setAttribute('aria-expanded','false');document.body.classList.remove('nav-open');
  if(restore && previousMenuFocus && mobileQuery.matches) previousMenuFocus.focus({preventScroll:true});
  syncSidebar();
}
function openMenu() {
  previousMenuFocus=document.activeElement;sidebar.inert=false;
  sidebar.classList.add('open');overlay.hidden=false;
  $('open-nav').setAttribute('aria-expanded','true');document.body.classList.add('nav-open');
  $('close-nav').focus({preventScroll:true});
}
$('open-nav').addEventListener('click',openMenu);
$('close-nav').addEventListener('click',() => closeMenu());
overlay.addEventListener('click',() => closeMenu());
mobileQuery.addEventListener('change',() => {closeMenu(false);syncSidebar();});
const navLinks=[...sidebar.querySelectorAll('.nav-links a')];
const navSections=[...document.querySelectorAll('main>section[id]')];
let activeNavId='';
let navigationTarget=null;
let navigationTimer;
let navigationVersion=0;
let navFramePending=false;
function setActiveNavigation(id){
  if(activeNavId===id)return;activeNavId=id;
  navLinks.forEach(link=>{
    const active=link.hash===`#${id}`;link.classList.toggle('active',active);
    if(active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
  });
}
function syncActiveNavigation(){
  navFramePending=false;if(navigationTarget)return;
  const offset=mobileQuery.matches?105:65;
  let active=navSections[0];
  for(const section of navSections){if(section.getBoundingClientRect().top<=offset)active=section;}
  const pageHeight=document.documentElement?.scrollHeight || 0;
  if(pageHeight && window.scrollY+window.innerHeight>=pageHeight-4)active=navSections[navSections.length-1];
  if(active)setActiveNavigation(active.id);
}
function finishNavigation(){navigationTarget=null;clearTimeout(navigationTimer);syncActiveNavigation();}
function navigateToSection(id){
  const target=$(id);if(!target)return;
  const version=++navigationVersion;
  clearTimeout(navigationTimer);navigationTarget=id;setActiveNavigation(id);closeMenu(false);
  if(window.location.hash!==`#${id}`)window.history.pushState(null,'',`#${id}`);
  // 先讓手機選單關閉所造成的版面變化完成，再計算一次目的位置。
  requestAnimationFrame(()=>{
    if(version!==navigationVersion)return;
    const offset=mobileQuery.matches?82:25;
    const top=Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset);
    window.scrollTo({top,behavior:reduceMotion.matches?'instant':'smooth'});
    if(reduceMotion.matches){finishNavigation();return;}
    navigationTimer=setTimeout(()=>{if(version===navigationVersion)finishNavigation();},1100);
  });
}
sidebar.querySelectorAll('a').forEach(link=>link.addEventListener('click',event=>{
  if(!link.hash)return;event.preventDefault();navigateToSection(link.hash.slice(1));
}));
window.addEventListener('scroll',()=>{
  if(navFramePending || navigationTarget)return;
  navFramePending=true;requestAnimationFrame(syncActiveNavigation);
},{passive:true});
window.addEventListener('scrollend',()=>{
  if(!navigationTarget)return;
  const offset=mobileQuery.matches?82:25;
  const target=$(navigationTarget);
  const atBottom=window.scrollY+window.innerHeight>=(document.documentElement?.scrollHeight || Infinity)-4;
  const remaining=target?Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset)-window.scrollY:Infinity;
  if(target && (Math.abs(remaining)<4 || atBottom))finishNavigation();
});
window.addEventListener('wheel',()=>{if(navigationTarget)finishNavigation();},{passive:true});
window.addEventListener('touchstart',()=>{if(navigationTarget)finishNavigation();},{passive:true});
document.addEventListener('keydown',event => {
  if(!sidebar.classList.contains('open')) return;
  if(event.key==='Escape') {event.preventDefault();closeMenu();}
  if(event.key==='Tab') {
    const links = [...sidebar.querySelectorAll('a,button')].filter(e=>e.getClientRects().length);
    const first = links[0],last=links[links.length-1];
    if(event.shiftKey && document.activeElement===first) {event.preventDefault();last.focus();}
    else if(!event.shiftKey && document.activeElement===last) {event.preventDefault();first.focus();}
  }
});
syncSidebar();
setActiveNavigation('home');

// 原生 dialog 提供焦點限制、Escape 關閉和觸發按鈕焦點還原。
function showDialog(dialog) {if(!dialog.open) dialog.showModal();document.body.classList.add('modal-open');}
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))document.body.classList.remove('modal-open');});
  dialog.addEventListener('click',event => {
    const rect=dialog.getBoundingClientRect();
    if(event.target===dialog && (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom))dialog.close();
  });
});
function openPhoto(dish) {
  $('enlarged-photo').src=dish.image_path;$('enlarged-photo').alt=dish.name;
  $('photo-title').textContent=dish.name;$('photo-category').textContent=dish.category;$('photo-price').textContent=`NT$${dish.price}`;
  $('photo-description').textContent=dish.description+' '+dish.note;showDialog($('photo-dialog'));
}

// localStorage 在 file:// 或隱私模式可能遭禁止，改以本分頁記憶並清楚提示限制。
const treasureKey='tide-table-treasure-v1';
const memoryStorage = new Map();
let storageAvailable=true;
try {localStorage.setItem('tide-table-storage-check','1');localStorage.removeItem('tide-table-storage-check');} catch {storageAvailable=false;}
function readStorage(key) {try {return storageAvailable?localStorage.getItem(key):memoryStorage.get(key)||null;} catch {storageAvailable=false;return memoryStorage.get(key)||null;}}
function writeStorage(key,value) {memoryStorage.set(key,value);try {if(storageAvailable)localStorage.setItem(key,value);}catch {storageAvailable=false;}showStorageNote();}
function showStorageNote() {
  $('storage-note').hidden=storageAvailable;
  $('storage-note').textContent='Browser storage is unavailable. Treasure discovery is remembered only while this tab stays open.';
}
window.addEventListener('storage',event=>{if(event.key===treasureKey)syncTreasure();});

function syncTreasure(){
  const found=readStorage(treasureKey)==='found';
  document.querySelectorAll('[data-treasure-trigger]').forEach(button=>{
    button.classList.toggle('discovered',found);
    button.setAttribute('aria-label',found?'View your discovered ocean treasure':'Explore the shimmering seashell');
  });
  $('treasure-hint').setAttribute('aria-label',found?'Find your saved ocean treasure':'Get a clue to the hidden ocean reward');
  $('treasure-clue').textContent=found?'':'A hidden treasure awaits. Can you find it?';
}
let treasureHintTimer;
$('treasure-hint').addEventListener('click',()=>{
  $('treasure-clue').textContent=readStorage(treasureKey)==='found'?'Your treasure is in the coral seashell. Tap it to view your code.':'Look beside the waves: the coral seashell with a pearl has a secret. Give it a tap!';
  const shell=$('treasure');
  clearTimeout(treasureHintTimer);
  shell.classList.remove('hint-active');void shell.offsetWidth;shell.classList.add('hint-active');
  shell.scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth',block:'center'});
  shell.focus({preventScroll:true});
  treasureHintTimer=setTimeout(()=>shell.classList.remove('hint-active'),9000);
});
function showOceanTreasure(trigger) {
  writeStorage(treasureKey,'found');syncTreasure();
  clearTimeout(treasureHintTimer);$('treasure').classList.remove('hint-active');
  trigger.classList.remove('celebrate');void trigger.offsetWidth;trigger.classList.add('celebrate');
  $('reward-eyebrow').textContent='A HIDDEN OCEAN TREASURE';$('reward-title').textContent='Congratulations!';
  $('reward-message').textContent='You found a hidden ocean treasure! Enjoy 10% OFF with your secret code.';
  $('coupon-area').hidden=false;$('reward-code').textContent='OCEAN10';$('copy-status').textContent='';$('copy-code').textContent='Copy code';
  $('reward-dialog').classList.remove('treasure-reward');
  showDialog($('reward-dialog'));
  void $('reward-dialog').offsetWidth;$('reward-dialog').classList.add('treasure-reward');
}
document.querySelectorAll('[data-treasure-trigger]').forEach(button=>button.addEventListener('click',()=>showOceanTreasure(button)));
$('copy-code').addEventListener('click',async()=>{
  const code=$('reward-code').textContent;
  let copied=false;
  try {if(navigator.clipboard && window.isSecureContext){await navigator.clipboard.writeText(code);copied=true;}}catch{/* file:// 或瀏覽器權限限制時使用本機備援。 */}
  if(!copied) {
    const input=document.createElement('textarea');input.value=code;input.setAttribute('aria-label','Coupon code');
    input.style.cssText='position:fixed;opacity:0;left:0;top:0';$('reward-dialog').append(input);input.focus();input.select();input.setSelectionRange(0,code.length);
    try {copied=document.execCommand('copy');}catch{/* 無權限時提供手動複製。 */}
    input.remove();$('copy-code').focus();
  }
  if($('reward-code').textContent!==code)return;
  $('copy-status').textContent=copied?'Code copied. A little ocean luck, saved!':`Please select and copy this code manually: ${code}`;
  $('copy-code').textContent=copied?'Copied!':'Try again';
});
$('contact-form').addEventListener('submit',event=>{
  event.preventDefault();if(!$('contact-form').reportValidity())return;
  $('message-preview').textContent=`From: ${$('name').value.trim()}\nEmail: ${$('email').value.trim()}\n\n${$('message').value.trim()}`;
  $('form-status').textContent='Preview opened. No message has been sent or saved.';showDialog($('message-dialog'));
});
// 點擊：兩圈透明水波從點擊位置向外擴散，保留原有操作。
let clickWaterLayer;
document.addEventListener('click',event=>{
  if(reduceMotion.matches || event.button!==0 || event.detail===0)return;
  if(!clickWaterLayer){
    clickWaterLayer=document.createElement('div');clickWaterLayer.className='click-water-layer';clickWaterLayer.setAttribute('aria-hidden','true');
  }
  const host=document.querySelector('dialog[open]') || document.body;
  if(clickWaterLayer.parentNode!==host)host.append(clickWaterLayer);
  while(clickWaterLayer.children.length>=10)clickWaterLayer.children[0].remove();
  const ripple=document.createElement('span');ripple.className='click-water-ripple';
  ripple.style.left=`${event.clientX}px`;ripple.style.top=`${event.clientY}px`;
  for(let i=0;i<2;i++){
    const ring=document.createElement('span');ring.className='click-water-ring';ripple.append(ring);
  }
  clickWaterLayer.append(ripple);setTimeout(()=>ripple.remove(),1400);
});

// 捲動：少量小氣泡固定由下往上穿過視窗，低透明度、不遮擋閱讀。
let scrollBubbleLayer;
let lastScrollBubbleY=Math.max(0,window.scrollY || 0);
let scrollBubbleDistance=0;
let lastScrollBubbleTime=-Infinity;
function spawnScrollBubbles(){
  if(!scrollBubbleLayer){
    scrollBubbleLayer=document.createElement('div');scrollBubbleLayer.className='scroll-bubble-layer';
    scrollBubbleLayer.setAttribute('aria-hidden','true');document.body.append(scrollBubbleLayer);
  }
  while(scrollBubbleLayer.children.length>4)scrollBubbleLayer.children[0].remove();
  const mainLeft=Math.max(0,$('main-content').getBoundingClientRect().left);
  const viewportRight=document.documentElement?.clientWidth || window.innerWidth;
  for(let i=0;i<2;i++){
    const bubble=document.createElement('span');bubble.className='scroll-direction-bubble';
    const edgeInset=16+Math.random()*4;
    const x=i===0 ? mainLeft+edgeInset : viewportRight-edgeInset;
    const y=window.innerHeight+25;
    bubble.style.cssText=`left:${x}px;top:${y}px;--bubble-size:${10+Math.random()*10}px;--bubble-travel:${-(window.innerHeight+60)}px;--bubble-sway:${(Math.random()-.5)*8}px;animation-duration:${3800+Math.random()*600}ms;animation-delay:${i*90}ms`;
    scrollBubbleLayer.append(bubble);
    bubble.addEventListener('animationend',()=>bubble.remove(),{once:true});
    setTimeout(()=>bubble.remove(),4700);
  }
}
window.addEventListener('scroll',()=>{
  const y=Math.max(0,window.scrollY || 0),delta=y-lastScrollBubbleY;lastScrollBubbleY=y;
  if(navigationTarget || reduceMotion.matches || !delta || document.querySelector('dialog[open]') || document.body.classList.contains('nav-open'))return;
  scrollBubbleDistance+=Math.abs(delta);
  const now=Date.now();
  if(scrollBubbleDistance<20 || now-lastScrollBubbleTime<1600)return;
  scrollBubbleDistance=0;lastScrollBubbleTime=now;spawnScrollBubbles();
},{passive:true});
reduceMotion.addEventListener('change',()=>{
  if(reduceMotion.matches){if(clickWaterLayer)clickWaterLayer.replaceChildren();if(scrollBubbleLayer)scrollBubbleLayer.replaceChildren();}
});

// 魚群共用固定感應範圍，整群一起游動，不逐隻觸發。
const fishSchools=[...document.querySelectorAll('[data-fish-school]')];
function setSchoolSwimming(school,playing){
  const active=playing && !reduceMotion.matches;
  school.classList.toggle('is-swimming',active);school.setAttribute('aria-pressed',String(active));
}
fishSchools.forEach(school=>{
  school.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')setSchoolSwimming(school,true);});
  school.addEventListener('pointerleave',event=>{if(event.pointerType!=='touch')setSchoolSwimming(school,false);});
  school.addEventListener('click',()=>setSchoolSwimming(school,!school.classList.contains('is-swimming')));
  school.addEventListener('keydown',event=>{if(event.key==='Enter' || event.key===' '){event.preventDefault();setSchoolSwimming(school,!school.classList.contains('is-swimming'));}});
  school.addEventListener('blur',()=>setSchoolSwimming(school,false));
});
reduceMotion.addEventListener('change',()=>{if(reduceMotion.matches)fishSchools.forEach(school=>setSchoolSwimming(school,false));});
if('IntersectionObserver' in window){
  const schoolObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(!entry.isIntersecting)setSchoolSwimming(entry.target,false);}));
  fishSchools.forEach(school=>schoolObserver.observe(school));
}

// About 插圖：桌面移入播放、移出暫停；觸控及鍵盤可切換。
const storyArt=$('story-art');
function setStoryAnimation(playing){
  const active=playing && !reduceMotion.matches;
  storyArt.classList.toggle('is-animating',active);
  storyArt.setAttribute('aria-pressed',String(active));
  storyArt.setAttribute('aria-label',active?'Pause the ocean illustration.':'Play the ocean illustration. Hover or tap to animate waves and fish.');
}
storyArt.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')setStoryAnimation(true);});
storyArt.addEventListener('pointerleave',event=>{if(event.pointerType!=='touch')setStoryAnimation(false);});
storyArt.addEventListener('click',()=>setStoryAnimation(!storyArt.classList.contains('is-animating')));
storyArt.addEventListener('blur',()=>setStoryAnimation(false));
reduceMotion.addEventListener('change',()=>{if(reduceMotion.matches)setStoryAnimation(false);});
if('IntersectionObserver' in window){
  const storyObserver=new IntersectionObserver(entries=>{if(!entries[0].isIntersecting)setStoryAnimation(false);});
  storyObserver.observe(storyArt);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function updateMenuFilters() {
  const filters=$('filters');
  const categories=new Set(menuPagination.categories);
  // 保留原本分類與排列，並容納資料庫未來新增的分類。
  filters.querySelectorAll('button').forEach(button=>categories.delete(button.dataset.category));
  categories.forEach(category=>{
    const button=document.createElement('button');
    button.className='filter-button';button.dataset.category=category;
    button.textContent=category;button.setAttribute('aria-pressed','false');filters.append(button);
  });
  filters.querySelector('[data-category="All"] span').textContent=menuPagination.total_all;
}

let menuRequestVersion=0;
async function loadMenu(quiet=false) {
  const version=++menuRequestVersion;
  $('menu-retry').hidden=true;
  if(!quiet)$('menu-status').textContent='Loading the menu…';
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  try {
    const response=await fetch(`api/foods.php?${menuQuery()}`, {cache:'no-store',signal:controller.signal});
    if(!response.ok)throw new Error('Menu request failed.');
    const data=await response.json();
    if(!Array.isArray(data.dishes) || !data.dishes.every(dish=>
      Number.isSafeInteger(dish.id) && dish.id>0 &&
      ['name','description','category','note','image_path'].every(key=>typeof dish[key]==='string') &&
      Number.isFinite(dish.price) && dish.price>=0 &&
      /^images\/[^\\?#]+$/u.test(dish.image_path) && !dish.image_path.split('/').some(part=>part==='.' || part==='..')
    ))throw new Error('Invalid menu response.');
    if(version!==menuRequestVersion)return;
    if(!data.pagination || data.pagination.per_page!==6)throw new Error('Invalid pagination response.');
    dishes=data.dishes;menuPagination=data.pagination;
    currentPage=menuPagination.page;currentCategory=menuPagination.category;currentSort=menuPagination.sort;currentSearch=menuPagination.q;
    $('menu-sort').value=currentSort;
    updateMenuFilters();
    $('filters').querySelectorAll('button').forEach(button=>{
      const selected=button.dataset.category===currentCategory;
      button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));
    });
    window.history.replaceState(null,'',menuPageURL()+window.location.hash);
    renderMenu();
  } catch {
    if(version!==menuRequestVersion)return;
    $('menu-status').textContent='The menu is temporarily unavailable. Please try again.';
    $('menu-retry').hidden=false;
  } finally {
    clearTimeout(timeout);
  }
}
// Re-read the server page when ratings change, so sorting and page boundaries stay correct.
function updateOceanReviewStats(food) {
  const dish=dishes.find(item=>item.id===food.id);
  if(dish)Object.assign(dish,{average_rating:food.average_rating,review_count:food.review_count,rating_sum:food.rating_sum});
  if(!$('ocean-reviews-dialog')?.open)loadMenu(true);
}
let reviewStatisticsAt=Date.now();
async function refreshOceanReviewStatistics() {
  if(document.hidden || Date.now()-reviewStatisticsAt<1500 || $('ocean-reviews-dialog')?.open)return;
  reviewStatisticsAt=Date.now();
  await loadMenu(true);
}
window.addEventListener('focus',refreshOceanReviewStatistics);
document.addEventListener('visibilitychange',refreshOceanReviewStatistics);
$('menu-retry').addEventListener('click',()=>loadMenu());
syncTreasure();showStorageNote();
loadMenu();
