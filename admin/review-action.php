<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_post();
verify_csrf();
$id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$action = field('action');
$actions = ['hide' => ['published', 'hidden'], 'restore' => ['hidden', 'published'], 'delete' => [null, 'deleted']];
if (!$id || !isset($actions[$action])) abort_page(422, 'Choose a valid review action.');
try {
    [$from, $to] = $actions[$action];
    $query = database()->prepare('UPDATE reviews SET status=? WHERE id=? AND ' . ($from === null ? "status IN ('published','hidden')" : 'status=?'));
    $query->execute($from === null ? [$to, $id] : [$to, $id, $from]);
    if ($query->rowCount() !== 1) abort_page(409, 'This review changed or was already deleted. Reload the review list.');
    $_SESSION['flash'] = 'Review ' . ($to === 'published' ? 'restored' : $to) . '. Public ratings and Ocean Favorites are updated automatically.';
    redirect('reviews.php');
} catch (Throwable $error) {
    error_log('Tide review moderation: ' . $error->getMessage());
    abort_page(503, 'This review could not be updated. Please try again later.');
}
