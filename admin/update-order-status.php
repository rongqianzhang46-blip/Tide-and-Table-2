<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_post();
verify_csrf();
$id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$status = field('status');
$expected = field('expected_status');
if (!$id || !in_array($status, ['received', 'completed', 'cancelled'], true)) abort_page(422, 'Choose a valid order and status.');
try {
    $pdo = database();
    $pdo->beginTransaction();
    $query = $pdo->prepare('SELECT status FROM orders WHERE id=? FOR UPDATE');
    $query->execute([$id]);
    $current = $query->fetchColumn();
    if ($current === false) { $pdo->rollBack(); abort_page(404, 'This order could not be found.'); }
    if ($current !== $expected) { $pdo->rollBack(); abort_page(409, 'This order changed. Reload its details before updating the status.'); }
    $pdo->prepare('UPDATE orders SET status=? WHERE id=?')->execute([$status, $id]);
    $pdo->commit();
    $_SESSION['flash'] = 'Order status updated. Only completed orders can leave reviews.';
    redirect('orders.php?id=' . $id);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Tide order status: ' . $error->getMessage());
    abort_page(503, 'The order status could not be updated. Please try again later.');
}
