<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_once __DIR__ . '/../config/reviews.php';
$search = isset($_GET['q']) && is_string($_GET['q']) ? trim($_GET['q']) : '';
$status = isset($_GET['status']) && is_string($_GET['status']) ? $_GET['status'] : '';
$foodId = filter_var($_GET['food_id'] ?? '0', FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 4294967295]]);
$rating = filter_var($_GET['rating'] ?? '0', FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 5]]);
$page = filter_var($_GET['page'] ?? '1', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000000]]);
$detail = isset($_GET['id']) ? filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : null;
if ($foodId === false || $rating === false || $page === false || $detail === false || mb_strlen($search) > 200 || !in_array($status, ['', 'published', 'hidden', 'deleted'], true)) abort_page(400, 'Please choose valid review filters.');
try {
    $pdo = database();
    $stats = $pdo->query("SELECT COUNT(*) AS total,COALESCE(SUM(r.status='published'),0) AS published,COALESCE(SUM(r.status='hidden'),0) AS hidden,AVG(CASE WHEN r.status='published' AND o.status='completed' AND f.deleted_at IS NULL THEN r.rating ELSE NULL END) AS average FROM reviews r JOIN orders o ON o.id=r.order_id JOIN foods f ON f.id=r.food_id")->fetch();
    $foods = $pdo->query('SELECT id,name FROM foods ORDER BY name')->fetchAll();
    $conditions = ['1=1']; $params = [];
    if ($search !== '') { $conditions[] = '(f.name LIKE ? OR r.comment LIKE ?)'; $params[] = '%' . $search . '%'; $params[] = '%' . $search . '%'; }
    if ($status !== '') { $conditions[] = 'r.status=?'; $params[] = $status; }
    if ($foodId) { $conditions[] = 'r.food_id=?'; $params[] = $foodId; }
    if ($rating) { $conditions[] = 'r.rating=?'; $params[] = $rating; }
    if ($detail !== null) { $conditions[] = 'r.id=?'; $params[] = $detail; }
    $where = ' FROM reviews r JOIN foods f ON f.id=r.food_id JOIN orders o ON o.id=r.order_id WHERE ' . implode(' AND ', $conditions);
    $query = $pdo->prepare('SELECT COUNT(*)' . $where); $query->execute($params); $total = (int) $query->fetchColumn();
    if ($detail !== null && !$total) abort_page(404, 'This review could not be found.');
    $pages = max(1, (int) ceil($total / 20)); $page = min($page, $pages);
    $query = $pdo->prepare('SELECT r.id,r.order_id,r.display_name,r.rating,r.comment,r.status,UNIX_TIMESTAMP(r.created_at) AS review_timestamp,f.name AS food_name,o.status AS order_status' . $where . ' ORDER BY r.created_at DESC,r.id DESC LIMIT 20 OFFSET ?');
    foreach ($params as $index => $value) $query->bindValue($index + 1, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
    $query->bindValue(count($params) + 1, ($page - 1) * 20, PDO::PARAM_INT); $query->execute();
    $rows = review_rows_with_tags($pdo, $query->fetchAll());
} catch (Throwable $error) { error_log('Tide review list: ' . $error->getMessage()); abort_page(503, 'Reviews are temporarily unavailable. Please try again later.'); }
$flash = $_SESSION['flash'] ?? ''; unset($_SESSION['flash']);
page_header('Reviews Management');
?>
<div class="page-heading"><div><span class="eyebrow">A LITTLE WAVE OF FEEDBACK</span><h1>Reviews Management</h1><p class="muted">Moderate visibility while preserving every guest's original words and rating.</p></div></div>
<?php if ($flash): ?><p class="notice success" role="status"><?= e($flash) ?></p><?php endif; ?>
<div class="review-admin-stats"><?php foreach (['total' => 'Total Reviews', 'published' => 'Published Reviews', 'hidden' => 'Hidden Reviews', 'average' => 'Overall Average Rating'] as $key => $label): ?><div class="panel"><strong><?= $key === 'average' ? ($stats[$key] === null ? 'No ratings yet' : e(number_format((float) $stats[$key], 1)) . ' / 5') : (int) $stats[$key] ?></strong><span><?= $label ?></span></div><?php endforeach; ?></div>
<p class="muted">Total includes archived reviews. Only published reviews on completed orders for available dishes contribute to the overall average.</p>
<form method="get" class="panel review-filter"><label>Search<input name="q" maxlength="200" value="<?= e($search) ?>" placeholder="Search reviews" aria-describedby="review-search-help"><small id="review-search-help">Food name or review text</small></label><label>Food<select name="food_id"><option value="0">All foods</option><?php foreach ($foods as $food): ?><option value="<?= (int) $food['id'] ?>" <?= $foodId === (int) $food['id'] ? 'selected' : '' ?>><?= e($food['name']) ?></option><?php endforeach; ?></select></label><label>Rating<select name="rating"><option value="0">All ratings</option><?php for ($value = 5; $value >= 1; $value--): ?><option value="<?= $value ?>" <?= $rating === $value ? 'selected' : '' ?>><?= $value ?> / 5</option><?php endfor; ?></select></label><label>Status<select name="status"><?php foreach (['' => 'All statuses', 'published' => 'Published', 'hidden' => 'Hidden', 'deleted' => 'Deleted'] as $value => $label): ?><option value="<?= e($value) ?>" <?= $status === $value ? 'selected' : '' ?>><?= $label ?></option><?php endforeach; ?></select></label><button class="button primary" type="submit">Filter</button><a href="reviews.php">Reset</a></form>
<?php if (!$rows): ?><section class="panel"><h2>No reviews found.</h2><p>Reviews from completed orders will appear here.</p></section><?php endif; ?>
<div class="review-admin-list">
<?php foreach ($rows as $review): ?><article class="panel" data-review-id="<?= $review['id'] ?>"><div class="page-heading"><div><span class="eyebrow">Review #<?= $review['id'] ?> · <?= e(ucfirst($review['status'])) ?></span><h2><?= e($review['food_name']) ?></h2></div><strong><?= $review['rating'] ?> / 5</strong></div><p><?= e($review['display_name']) ?> · <time datetime="<?= e($review['created_at']) ?>"><?= e((new DateTimeImmutable($review['created_at']))->setTimezone(new DateTimeZone('Asia/Taipei'))->format('Y-m-d H:i')) ?></time></p><p>Order: <a href="orders.php?id=<?= (int) $review['order_id'] ?>">TT-<?= e(str_pad((string) $review['order_id'], 6, '0', STR_PAD_LEFT)) ?></a> · <?= e(ucfirst($review['order_status'])) ?></p><div class="review-admin-tags"><?php foreach ($review['tags'] as $tag): ?><span><?= e($tag) ?></span><?php endforeach; ?></div><p class="review-comment"><?= e($detail === null && mb_strlen($review['comment']) > 140 ? mb_substr($review['comment'], 0, 140) . '…' : $review['comment']) ?></p><div class="food-actions"><a class="button secondary" href="reviews.php?id=<?= $review['id'] ?>">View</a><?php if ($review['status'] !== 'deleted'): ?><form method="post" action="review-action.php"><?php csrf_input(); ?><input type="hidden" name="id" value="<?= $review['id'] ?>"><input type="hidden" name="action" value="<?= $review['status'] === 'published' ? 'hide' : 'restore' ?>"><button class="button secondary" type="submit"><?= $review['status'] === 'published' ? 'Hide' : 'Restore' ?></button></form><button class="button danger-outline" type="button" data-delete-review="<?= $review['id'] ?>" data-food-name="<?= e($review['food_name']) ?>">Delete</button><noscript><a href="review-delete.php?id=<?= $review['id'] ?>">Confirm deletion</a></noscript><?php endif; ?></div></article><?php endforeach; ?>
</div><nav class="order-pagination" aria-label="Review pages"><?php foreach ([-1 => '← Previous', 1 => 'Next →'] as $offset => $label): if ($page + $offset < 1 || $page + $offset > $pages) continue; $args = ['q' => $search, 'food_id' => $foodId, 'rating' => $rating, 'status' => $status, 'page' => $page + $offset]; ?><a class="button secondary" href="?<?= e(http_build_query($args)) ?>"><?= $label ?></a><?php endforeach; ?><span>Page <?= $page ?> of <?= $pages ?></span></nav>
<dialog id="review-delete-dialog" class="admin-review-dialog" aria-labelledby="delete-review-title"><h2 id="delete-review-title">Delete this review?</h2><p id="delete-review-food"></p><p>The review will be archived. The guest cannot review this dish again for the same order.</p><form action="review-action.php" method="post"><?php csrf_input(); ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" id="delete-review-id"><div class="form-actions"><button class="button danger" type="submit">Yes, delete review</button><button class="button secondary" type="button" id="cancel-delete-review">Cancel</button></div></form></dialog>
<script src="reviews.js?v=37b37e5b5362" defer></script>
<?php page_footer(); ?>
