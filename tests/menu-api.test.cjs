// Run with Node.js 18+: node --test tests/menu-api.test.cjs
// Read-only HTTP checks against the running MAMP project.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.env.TIDE_TEST_URL || 'http://localhost:8890/';
const root = path.resolve(__dirname, '..');

test('Apache serves this project entry point and current script', async () => {
  for (const name of ['index.html', 'script.js']) {
    const response = await fetch(new URL(name, base));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-cache/);
    assert.equal(await response.text(), await fs.readFile(path.join(root, name), 'utf8'));
  }
});

test('Homepage loads a versioned script and revalidates cached assets', async () => {
  const response = await fetch(new URL('index.html', base));
  const html = await response.text();
  const script = html.match(/<script src="(script\.js[^"]*)" defer><\/script>/);
  assert.ok(script, 'Homepage includes the application script');
  const url = new URL(script[1], base);
  assert.ok(url.searchParams.get('v'), 'Updated asset URL bypasses old script cache');
  const asset = await fetch(url);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('cache-control'), /must-revalidate/);
  assert.equal(await asset.text(), await fs.readFile(path.join(root, 'script.js'), 'utf8'));
});

test('PHP returns typed menu data and all original photos are available', async () => {
  const response = await fetch(new URL('api/foods.php', base));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const { dishes } = await response.json();
  assert.ok(dishes.length >= 10);
  assert.equal(new Set(dishes.map(dish => dish.id)).size, dishes.length);
  for (const dish of dishes) {
    assert.ok(Number.isSafeInteger(dish.id) && dish.id > 0);
    assert.ok(Number.isFinite(dish.price) && dish.price >= 0);
    for (const key of ['name', 'description', 'category', 'note', 'image_path']) {
      assert.equal(typeof dish[key], 'string');
    }
    assert.ok(dish.name && dish.description && dish.category);
    assert.ok(dish.image_path.startsWith('images/'));
    const image = await fetch(new URL(dish.image_path, base));
    assert.equal(image.status, 200, dish.image_path);
    assert.match(image.headers.get('content-type'), /^image\//);
  }
  assert.equal(dishes.find(dish => dish.id === 1).name, 'Taiwanese Crispy Fried Chicken Rice');
  assert.equal(dishes.find(dish => dish.id === 10).name, 'Basque Burnt Cheesecake');
});

test('Menu endpoint rejects writes', async () => {
  const response = await fetch(new URL('api/foods.php', base), { method: 'POST' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET');
  assert.deepEqual(await response.json(), { error: 'Method not allowed.' });
});

test('Shopping page and versioned cart assets are deployed and load before menu actions', async () => {
  const page = await fetch(new URL('cart.html', base));
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.equal(html, await fs.readFile(path.join(root, 'cart.html'), 'utf8'));
  for (const name of ['cart.js', 'cart.css']) {
    const match = html.match(new RegExp(name.replace('.', '\\.') + '\\?v=[a-f0-9]+'));
    assert.ok(match, `${name} uses a versioned URL`);
    const asset = await fetch(new URL(match[0], base));
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('cache-control'), /must-revalidate/);
    assert.equal(await asset.text(), await fs.readFile(path.join(root, name), 'utf8'));
  }
  const homepage = await (await fetch(new URL('index.html', base))).text();
  assert.ok(homepage.indexOf('<script src="cart.js') < homepage.indexOf('<script src="script.js'));
});

test('Ocean Reviews page and versioned public assets are deployed without exposing private links', async () => {
  const response = await fetch(new URL('review.html', base));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  const html = await response.text();
  assert.equal(html, await fs.readFile(path.join(root, 'review.html'), 'utf8'));
  assert.ok(!html.includes('#token='), 'Static page has no embedded token');
  for (const name of ['reviews.js', 'reviews.css']) {
    const reference = html.match(new RegExp(name.replace('.', '\\.') + '\\?v=[a-f0-9]+'));
    assert.ok(reference, `${name} uses a versioned URL`);
    const asset = await fetch(new URL(reference[0], base));
    assert.equal(asset.status, 200);
    assert.equal(await asset.text(), await fs.readFile(path.join(root, name), 'utf8'));
  }
  const menu = (await (await fetch(new URL('api/foods.php', base))).json()).dishes;
  for (const food of menu) {
    assert.ok(Number.isInteger(food.review_count));
    assert.equal(food.average_rating === null, food.review_count === 0);
    assert.ok(!('token_hash' in food) && !('review_url' in food));
  }
});

test('Ocean Mystery Box replaces all obsolete wheel markup and loads versioned assets', async () => {
  const response=await fetch(new URL('index.html',base));
  const html=await response.text();
  assert.ok(html.includes('id="ocean-mystery-box"'));
  assert.ok(html.includes('Ocean Mystery Box'));
  assert.ok(html.includes('Open Mystery Box'));
  assert.ok(!/id="(?:wheel|spin-button|meal-dialog)"|href="#lucky-wheel"/.test(html));
  for(const name of ['mystery-box.js','mystery-box.css']){
    const reference=html.match(new RegExp(name.replace('.','\\.')+'\\?v=[a-f0-9]+'));
    assert.ok(reference,`${name} uses a versioned URL`);
    const asset=await fetch(new URL(reference[0],base));assert.equal(asset.status,200);
    assert.equal(await asset.text(),await fs.readFile(path.join(root,name),'utf8'));
  }
  const script=await fs.readFile(path.join(root,'script.js'),'utf8');
  assert.ok(!/wheelLabels|wheelOptions|buildWheel|randomMealIndex|playSpin/.test(script));
  const css=await fs.readFile(path.join(root,'style.css'),'utf8');
  assert.ok(!/\.wheel-frame|#spin-button|\.meal-dialog/.test(css));
});
