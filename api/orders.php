<?php
require_once __DIR__ . '/../config/guest.php';
require_once __DIR__ . '/../config/ordering.php';
require_once __DIR__ . '/../config/reviews.php';
$data = guest_post();
$key = $data['request_key'] ?? '';
if (!is_string($key) || !preg_match('/^[a-f0-9]{64}$/D', $key)) {
    json_response(['error' => 'Please review your order before submitting it.'], 422);
}
$owner = hash('sha256', $_SESSION['guest_owner']);
$pdo = null;
try {
    $pdo = database();
    $pdo->beginTransaction();
    // PHP Session 鎖與資料庫唯一鍵共同防止連點及網路重試造成重複訂單。
    $query = $pdo->prepare('SELECT * FROM orders WHERE request_key = ? FOR UPDATE');
    $query->execute([$key]);
    $existing = $query->fetch();
    if ($existing) {
        if (!hash_equals($existing['guest_hash'], $owner)) {
            $pdo->rollBack();
            json_response(['error' => 'Please reload checkout and try again.'], 409);
        }
        $receipt = order_receipt($pdo, $existing);
        $receipt['review_url'] = review_link_for_owner($pdo, (int) $existing['id']);
        $pdo->commit();
        json_response(['order' => $receipt, 'replayed' => true]);
    }
    $customer = customer_details($data);
    $quote = order_quote($pdo, $data, true);
    if (!is_string($data['fingerprint'] ?? null) || !hash_equals($quote['fingerprint'], $data['fingerprint'])) {
        $pdo->rollBack();
        json_response(['error' => 'Your order changed. Review the latest prices and total before placing it.', 'quote' => $quote], 409);
    }
    $query = $pdo->prepare('INSERT INTO orders (request_key, guest_hash, customer_name, phone, delivery_address, notes, subtotal, discount, delivery_fee, total, coupon_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $query->execute([$key, $owner, $customer['customer_name'], $customer['phone'], $customer['delivery_address'], $customer['notes'], decimal_amount($quote['subtotal_cents']), decimal_amount($quote['discount_cents']), decimal_amount($quote['delivery_fee_cents']), decimal_amount($quote['total_cents']), $quote['coupon_code']]);
    $id = $pdo->lastInsertId();
    $insert = $pdo->prepare('INSERT INTO order_items (order_id, food_id, food_name, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)');
    foreach ($quote['items'] as $item) {
        $insert->execute([$id, $item['id'], $item['name'], $item['quantity'], decimal_amount($item['unit_price_cents']), decimal_amount($item['subtotal_cents'])]);
    }
    $query = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
    $query->execute([$id]);
    $receipt = order_receipt($pdo, $query->fetch());
    $receipt['review_url'] = review_link_for_owner($pdo, (int) $id);
    $pdo->commit();
    json_response(['order' => $receipt], 201);
} catch (Throwable $error) {
    if ($pdo && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($error instanceof InvalidArgumentException) {
        json_response(['error' => $error->getMessage()], 422);
    }
    error_log('Tide place order: ' . $error->getMessage());
    json_response(['error' => 'We could not confirm your order. Your cart has been kept. Retry to safely check the same order.'], 503);
}
