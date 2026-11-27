<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_post();
verify_csrf();
require_once __DIR__ . '/../config/reviews.php';
$id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!$id) abort_page(422, 'Choose a valid order.');
try {
    $pdo = database(); $pdo->beginTransaction();
    $query = $pdo->prepare('SELECT id FROM orders WHERE id=? FOR UPDATE'); $query->execute([$id]);
    if (!$query->fetchColumn()) { $pdo->rollBack(); abort_page(404, 'This order could not be found.'); }
    // Explicit administrator recovery for older orders, never part of the order list API.
    unset($_SESSION['review_links'][$id]);
    $url = review_link_for_owner($pdo, $id);
    $pdo->commit();
    $_SESSION['private_review_link'] = ['order_id' => $id, 'url' => $url];
    redirect('orders.php?id=' . $id);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Tide private review link: ' . $error->getMessage());
    abort_page(503, 'A private link could not be created. Please try again later.');
}
