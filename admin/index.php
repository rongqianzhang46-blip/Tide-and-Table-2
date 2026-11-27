<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
try {
    $foods = database()->query('SELECT * FROM foods WHERE deleted_at IS NULL ORDER BY id')->fetchAll();
} catch (Throwable $error) {
    error_log('Tide admin menu list: ' . $error->getMessage());
    abort_page(503, 'The menu is temporarily unavailable. Please try again later.');
}
$flash = $_SESSION['flash'] ?? '';
unset($_SESSION['flash']);
page_header('Menu dashboard');
?>
<div class="page-heading"><div><span class="eyebrow">YOUR MENU, ON YOUR WAVELENGTH</span><h1>Menu dashboard</h1><p class="muted">Welcome, <?= e($_SESSION['admin_name']) ?>. A fresh menu starts here.</p></div><a class="button primary" href="food.php">Add new food +</a></div>
<?php if ($flash): ?><p class="notice success" role="status"><?= e($flash) ?></p><?php endif; ?>
<div class="menu-summary"><strong id="food-count"><?= count($foods) ?></strong><span>food items on the menu</span></div>
<?php if (!$foods): ?><section class="panel"><h2>A fresh start</h2><p>Add your first food item to bring the menu to life.</p></section><?php endif; ?>
<div class="admin-food-grid">
<?php foreach ($foods as $food): ?>
<article class="food-card admin-food" data-food-id="<?= (int) $food['id'] ?>">
  <img src="../<?= e($food['image_path']) ?>" alt="<?= e($food['name']) ?>" loading="lazy" width="400" height="200">
  <div class="admin-food-content">
    <span class="card-category"><?= e($food['category']) ?></span>
    <h2><?= e($food['name']) ?></h2>
    <p class="food-description"><?= e($food['description']) ?></p>
    <details class="admin-image-details"><summary>Image details</summary><p class="image-path"><?= e($food['image_path']) ?></p></details>
    <div class="card-bottom">
      <p class="food-note"><?= e($food['note']) ?></p>
      <div class="admin-food-footer">
        <strong class="food-price">NT$<?= e(rtrim(rtrim(number_format((float) $food['price'], 2, '.', ''), '0'), '.')) ?></strong>
        <div class="food-actions"><a class="button secondary" href="food.php?id=<?= (int) $food['id'] ?>">Edit</a><a class="button danger-outline" href="delete.php?id=<?= (int) $food['id'] ?>">Delete</a></div>
      </div>
    </div>
  </div>
</article>
<?php endforeach; ?>
</div>
<?php page_footer(); ?>
