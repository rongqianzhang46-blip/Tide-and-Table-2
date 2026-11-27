<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!$id) abort_page(400, 'Choose a valid review.');
try {
    $query = database()->prepare('SELECT r.id,r.comment,r.display_name,f.name FROM reviews r JOIN foods f ON f.id=r.food_id WHERE r.id=? AND r.status<>?');
    $query->execute([$id, 'deleted']);
    $review = $query->fetch();
    if (!$review) abort_page(404, 'This review is no longer available.');
} catch (Throwable $error) { error_log($error->getMessage()); abort_page(503, 'Reviews are temporarily unavailable.'); }
page_header('Delete review');
?>
<section class="panel confirmation-panel"><span class="eyebrow">ONE LAST CHECK</span><h1>Delete this review?</h1><h2><?= e($review['name']) ?></h2><p><?= e($review['display_name']) ?></p><p class="review-comment"><?= e($review['comment']) ?></p><p>The review will be archived and excluded from public ratings. This order cannot submit another review for the same dish.</p><form action="review-action.php" method="post"><?php csrf_input(); ?><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="action" value="delete"><div class="form-actions"><button class="button danger" type="submit">Yes, delete review</button><a class="button secondary" href="reviews.php">Cancel</a></div></form></section>
<?php page_footer(); ?>
