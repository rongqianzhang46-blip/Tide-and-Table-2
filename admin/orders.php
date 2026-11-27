<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_once __DIR__ . '/../config/ordering.php';
$id = null;
$page = filter_var($_GET['page'] ?? '1', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000000]]);
if ($page === false) abort_page(400, 'Please choose a valid page.');
if (isset($_GET['id'])) {
    $id = filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false) abort_page(400, 'Please choose a valid order.');
}
$search = isset($_GET['q']) && is_string($_GET['q']) ? trim($_GET['q']) : '';
$status = isset($_GET['status']) && is_string($_GET['status']) ? $_GET['status'] : '';
if (mb_strlen($search) > 200 || !in_array($status, ['', 'received', 'completed', 'cancelled'], true)) abort_page(400, 'Please choose valid order filters.');
try {
    if ($id !== null) {
        $query = database()->prepare('SELECT * FROM orders WHERE id = ?');
        $query->execute([$id]);
        $order = $query->fetch();
        if (!$order) abort_page(404, 'This order could not be found.');
        $receipt = order_receipt(database(), $order);
    } else {
        $conditions = []; $params = [];
        if ($search !== '') {
            $conditions[] = "(CONCAT('TT-', LPAD(id, 6, '0')) LIKE ? OR customer_name LIKE ? OR phone LIKE ?)";
            $params = array_fill(0, 3, '%' . $search . '%');
        }
        if ($status !== '') { $conditions[] = 'status = ?'; $params[] = $status; }
        $where = $conditions ? ' WHERE ' . implode(' AND ', $conditions) : '';
        $query = database()->prepare('SELECT COUNT(*) FROM orders' . $where);
        $query->execute($params); $total = (int) $query->fetchColumn();
        $pages = max(1, (int) ceil($total / 20));
        $page = min($page, $pages);
        $query = database()->prepare('SELECT id, customer_name, total, status, created_at FROM orders' . $where . ' ORDER BY id DESC LIMIT 20 OFFSET ?');
        foreach ($params as $index => $value) $query->bindValue($index + 1, $value, PDO::PARAM_STR);
        $query->bindValue(count($params) + 1, ($page - 1) * 20, PDO::PARAM_INT);
        $query->execute();
        $orders = $query->fetchAll();
    }
} catch (Throwable $error) {
    error_log('Tide admin orders: ' . $error->getMessage());
    abort_page(503, 'Orders are temporarily unavailable. Please try again later.');
}
$flash = $_SESSION['flash'] ?? ''; unset($_SESSION['flash']);
$privateLink = $_SESSION['private_review_link'] ?? null; unset($_SESSION['private_review_link']);
$statusLabels = ['received' => 'Received', 'completed' => 'Completed', 'cancelled' => 'Cancelled'];
$statusBadge = static function (string $status) use ($statusLabels): string {
    $known = array_key_exists($status, $statusLabels);
    return '<span class="order-status-badge order-status-' . ($known ? $status : 'unknown') . '">'
        . e($statusLabels[$status] ?? 'Unknown') . '</span>';
};
page_header($id === null ? 'Guest orders' : $receipt['order_number']);
?>
<div class="page-heading"><div><span class="eyebrow">GOOD FOOD, ON ITS WAY</span><h1><?= $id === null ? 'Guest orders' : e($receipt['order_number']) ?></h1><p class="muted">Orders from your virtual restaurant.</p></div><?php if ($id !== null): ?><a href="orders.php" class="back-link">← All orders</a><?php endif; ?></div>
<?php if ($flash): ?><p class="notice success" role="status"><?= e($flash) ?></p><?php endif; ?>
<?php if ($id !== null): ?>
<section class="panel"><h2>Order status</h2><p><?= $statusBadge($order['status']) ?></p><form method="post" action="update-order-status.php"><?php csrf_input(); ?><input type="hidden" name="id" value="<?= (int) $id ?>"><input type="hidden" name="expected_status" value="<?= e($order['status']) ?>"><label for="order-status">Status<select id="order-status" name="status"><?php foreach ($statusLabels as $value=>$label): ?><option value="<?= $value ?>" <?= $order['status']===$value?'selected':'' ?>><?= $label ?></option><?php endforeach; ?></select></label><button class="button primary" type="submit">Update status</button></form><p class="muted">Only completed orders can submit reviews. Cancelling an order removes its reviews from public ratings.</p></section>
<section class="panel"><h2>Private review link</h2><p class="muted">For an older order or a lost link, create a replacement only after verifying the guest. This invalidates any previously saved link for this order.</p><form method="post" action="create-review-link.php"><?php csrf_input(); ?><input type="hidden" name="id" value="<?= (int) $id ?>"><button class="button secondary" type="submit">Create / replace private link</button></form><?php if ($privateLink && (int) $privateLink['order_id'] === (int) $id): ?><label for="admin-private-link">New private link<input id="admin-private-link" readonly value="<?= e('../' . $privateLink['url']) ?>"></label><a class="button secondary" href="<?= e('../' . $privateLink['url']) ?>">Open review page</a><button id="admin-copy-review-link" class="button secondary" type="button">Copy private link</button><p id="admin-link-status" role="status" aria-live="polite"></p><?php endif; ?></section>
<section class="panel"><h2>Delivery details</h2><p><?= e($receipt['customer_name']) ?><br><?= e($receipt['phone']) ?><br><?= nl2br(e($receipt['delivery_address'])) ?></p><?php if ($receipt['notes'] !== ''): ?><p>Notes: <?= nl2br(e($receipt['notes'])) ?></p><?php endif; ?><p>Status: <?= $statusBadge($receipt['status']) ?></p><ul><?php foreach ($receipt['items'] as $item): ?><li><?= (int) $item['quantity'] ?> × <?= e($item['name']) ?> — NT$<?= e(decimal_amount($item['subtotal_cents'])) ?></li><?php endforeach; ?></ul><p>Subtotal: NT$<?= e(decimal_amount($receipt['subtotal_cents'])) ?><br>Discount: NT$<?= e(decimal_amount($receipt['discount_cents'])) ?> <?= e($receipt['coupon_code']) ?><br>Delivery: NT$<?= e(decimal_amount($receipt['delivery_fee_cents'])) ?></p><strong>Total: NT$<?= e(whole_bill_amount($receipt['total_cents'])) ?></strong></section>
<?php else: ?>
<div class="menu-summary"><strong><?= $total ?></strong><span><?= $search !== '' || $status !== '' ? 'matching orders' : 'guest orders received' ?></span></div>
<form method="get" class="panel review-filter order-filter"><label>Search<input name="q" maxlength="200" value="<?= e($search) ?>" placeholder="Find an order" aria-describedby="order-search-help"><small id="order-search-help">Order number, guest name or phone</small></label><label>Status<select name="status"><?php foreach (['' => 'All statuses'] + $statusLabels as $value => $label): ?><option value="<?= e($value) ?>" <?= $status === $value ? 'selected' : '' ?>><?= e($label) ?></option><?php endforeach; ?></select></label><button class="button primary" type="submit">Filter</button><a href="orders.php">Reset</a></form>
<?php if (!$orders): ?><section class="panel"><h2>No orders found.</h2><p>Try another search or status filter. New guest orders will appear here after checkout.</p></section><?php endif; ?>
<div class="orders-list"><?php foreach ($orders as $order): ?><article class="panel order-row"><div><h2>TT-<?= e(str_pad((string) $order['id'], 6, '0', STR_PAD_LEFT)) ?></h2><p><?= e($order['customer_name']) ?> · <?= e($order['created_at']) ?></p><?= $statusBadge($order['status']) ?></div><div><strong>NT$<?= e(whole_bill_amount(cents($order['total']))) ?></strong><p><a class="button secondary" href="orders.php?id=<?= (int) $order['id'] ?>">View details</a></p></div></article><?php endforeach; ?></div>
<nav class="order-pagination" aria-label="Order pages"><?php if ($page > 1): ?><a class="button secondary" href="orders.php?<?= e(http_build_query(['q' => $search, 'status' => $status, 'page' => $page - 1])) ?>">← Previous</a><?php endif; ?><span>Page <?= $page ?> of <?= $pages ?></span><?php if ($page < $pages): ?><a class="button secondary" href="orders.php?<?= e(http_build_query(['q' => $search, 'status' => $status, 'page' => $page + 1])) ?>">Next →</a><?php endif; ?></nav>
<?php endif; ?>
<?php page_footer(); ?>
