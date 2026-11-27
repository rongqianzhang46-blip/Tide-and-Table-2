const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const base = process.env.TIDE_TEST_URL || 'http://localhost:8890/';
const root = path.resolve(__dirname, '..');
const username = process.env.TIDE_ADMIN_USER || 'president';
const password = process.env.TIDE_ADMIN_PASSWORD || 'dsz524';
const php = process.env.TIDE_PHP || '/Applications/MAMP/bin/php/php8.3.36/bin/php';

test('Authenticated admin CRUD, photo uploads, CSRF, logout and public menu propagation', async () => {
  const prefix = '__admin_integration_' + randomBytes(8).toString('hex');
  const images = [];
  let cookie = '';
  async function request(route, options = {}) {
    const response = await fetch(new URL(route, base), {
      ...options, redirect: 'manual', headers: { ...options.headers, ...(cookie ? { Cookie: cookie } : {}) },
    });
    for (const header of response.headers.getSetCookie()) {
      if (header.startsWith('tide_admin=')) cookie = header.split(';')[0];
    }
    return response;
  }
  const csrf = html => {
    const match = html.match(/name="csrf" value="([a-f0-9]{64})"/);
    assert.ok(match, 'Form contains CSRF token');
    return match[1];
  };
  const menu = async () => (await (await fetch(new URL('api/foods.php', base))).json()).dishes;
  const before = await menu();
  let token;
  function form(overrides = {}, image) {
    const result = new FormData();
    for (const [key, value] of Object.entries({ csrf: token, name: prefix, description: 'Temporary integration test dish.', category: 'Integration Test', price: '12.50', note: 'Temporary fixture; removed after testing.', ...overrides })) result.set(key, value);
    if (image) result.set('image', image.blob, image.name);
    return result;
  }
  try {
    for (const route of ['admin/index.php', 'admin/food.php', 'admin/delete.php?id=1', 'admin/orders.php', 'admin/orders.php?id=1']) {
      const response = await request(route);
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), 'login.php');
    }
    for (const route of ['admin/food.php', 'admin/delete.php', 'admin/logout.php']) {
      const response = await request(route, { method: 'POST', body: new URLSearchParams({ id: '1' }) });
      assert.equal(response.status, 303, 'Unauthenticated mutations are blocked');
    }
    let response = await request('admin/login.php');
    token = csrf(await response.text());
    const oldCookie = cookie;
    response = await request('admin/login.php', { method: 'POST', body: new URLSearchParams({ csrf: 'forged', username, password }) });
    assert.equal(response.status, 403);
    response = await request('admin/login.php', { method: 'POST', body: new URLSearchParams({ csrf: token, username, password: 'incorrect-test-password' }) });
    assert.equal(response.status, 401);
    assert.match(await response.text(), /Unable to log in/);
    response = await request('admin/login.php', { method: 'POST', body: new URLSearchParams({ csrf: token, username, password }) });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), 'index.php');
    assert.notEqual(cookie, oldCookie, 'Session ID rotates on login');
    assert.match(response.headers.getSetCookie().join(';'), /HttpOnly/i);
    assert.match(response.headers.getSetCookie().join(';'), /SameSite=Strict/i);
    response = await request('admin/index.php');
    let html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, new RegExp(`id="food-count">${before.length}<`));
    token = csrf(html);
    response = await request('admin/food.php');
    html = await response.text();
    for (const name of ['name', 'description', 'category', 'price', 'note', 'image']) assert.ok(html.includes(`name="${name}"`));
    assert.match(html, /id="image-path" readonly/);
    for (const route of ['admin/food.php', 'admin/delete.php', 'admin/logout.php']) {
      response = await request(route, { method: 'POST', body: new URLSearchParams({ id: String(before[0].id), csrf: 'forged' }) });
      assert.equal(response.status, 403, 'Authenticated writes require CSRF');
    }
    response = await request('admin/food.php', { method: 'POST', body: form({ price: '-1' }) });
    assert.equal(response.status, 422);
    response = await request('admin/food.php', { method: 'POST', body: form({}, { blob: new Blob(['<?php echo "bad"; ?>'], { type: 'image/jpeg' }), name: 'fake.jpg' }) });
    assert.equal(response.status, 422, 'Executable disguised as image is rejected');
    response = await request('admin/food.php', { method: 'POST', body: form({}, { blob: new Blob([Buffer.alloc(8 * 1024 * 1024 + 1)], { type: 'image/png' }), name: 'oversized.png' }) });
    assert.equal(response.status, 422, 'Oversized upload is rejected');
    const photo = new Blob([await fs.readFile(path.join(root, 'images/ramen.jpg'))], { type: 'image/jpeg' });
    response = await request('admin/food.php', { method: 'POST', body: form({}, { blob: photo, name: '../../unsafe.php' }) });
    assert.equal(response.status, 303, 'Valid image content is safely renamed regardless of original filename');
    let added = (await menu()).find(d => d.name === prefix);
    assert.ok(added, 'New food reaches public PHP API');
    assert.equal((await menu()).length, before.length + 1);
    assert.equal(added.price, 12.5);
    assert.match(added.image_path, /^images\/uploads\/[a-f0-9]{32}\.jpg$/);
    images.push(added.image_path);
    response = await fetch(new URL(added.image_path, base));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /image\/jpeg/);
    const uploadedBytes = Buffer.from(await response.arrayBuffer());
    assert.equal(uploadedBytes[0], 0xff);
    assert.equal(uploadedBytes[1], 0xd8);
    response = await request(`admin/food.php?id=${added.id}`);
    html = await response.text();
    assert.ok(html.includes(added.image_path));
    const editedName = prefix + ' <script>alert(1)</script>';
    response = await request('admin/food.php', { method: 'POST', body: form({ id: String(added.id), name: editedName, description: 'Updated description', category: 'New Test Category', price: '99.75', note: 'Updated note\nSecond line', image_path: '../../malicious.php' }) });
    assert.equal(response.status, 303);
    let edited = (await menu()).find(d => d.id === added.id);
    assert.equal(edited.name, editedName);
    assert.equal(edited.description, 'Updated description');
    assert.equal(edited.category, 'New Test Category');
    assert.equal(edited.price, 99.75);
    assert.equal(edited.note, 'Updated note\nSecond line');
    assert.equal(edited.image_path, added.image_path, 'No replacement keeps current photo; submitted path is ignored');
    html = await (await request('admin/index.php')).text();
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.match(html, new RegExp(`id="food-count">${before.length + 1}<`));
    response = await request('admin/food.php', { method: 'POST', body: form({ id: String(added.id) }, { blob: photo, name: 'replacement.jpg' }) });
    assert.equal(response.status, 303);
    edited = (await menu()).find(d => d.id === added.id);
    assert.notEqual(edited.image_path, added.image_path);
    images.push(edited.image_path);
    response = await request(`admin/delete.php?id=${added.id}`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Yes, delete food/);
    assert.ok((await menu()).some(d => d.id === added.id), 'Opening confirmation does not delete');
    response = await request('admin/delete.php', { method: 'POST', body: new URLSearchParams({ csrf: token, id: String(added.id) }) });
    assert.equal(response.status, 303);
    assert.deepEqual(await menu(), before, 'Deleting test food restores original public menu exactly');
    response = await request(`admin/food.php?id=${added.id}`);
    assert.equal(response.status, 404);
    response = await request('admin/logout.php');
    assert.equal(response.status, 405, 'Logout requires POST');
    response = await request('admin/logout.php', { method: 'POST', body: new URLSearchParams({ csrf: token }) });
    assert.equal(response.status, 303);
    response = await request('admin/index.php');
    assert.equal(response.status, 303, 'Logged-out session cannot access dashboard');
  } finally {
    const output = execFileSync(php, [path.join(root, 'tests/admin-cleanup.php'), JSON.stringify({ prefix, images })], { cwd: root, encoding: 'utf8' });
    console.log(output.trim());
    assert.deepEqual(await menu(), before, 'Original public menu remains intact after cleanup');
  }
});
