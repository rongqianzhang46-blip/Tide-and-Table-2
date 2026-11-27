<?php
require_once __DIR__ . '/../config/guest.php';
require_once __DIR__ . '/../config/reviews.php';
$data = guest_post();
try {
    $pdo = database();
    $order = review_token_order($pdo, $data['token'] ?? null);
    $query = $pdo->prepare('SELECT oi.food_id AS id,MAX(oi.food_name) AS name,MAX(f.image_path) AS image_path,MAX(r.id IS NOT NULL) AS reviewed FROM order_items oi JOIN foods f ON f.id=oi.food_id LEFT JOIN reviews r ON r.order_id=oi.order_id AND r.food_id=oi.food_id WHERE oi.order_id=? GROUP BY oi.food_id ORDER BY oi.food_id');
    $query->execute([$order['id']]);
    $items = $query->fetchAll();
    foreach ($items as &$item) { $item['id'] = (int) $item['id']; $item['reviewed'] = (bool) $item['reviewed']; }
    unset($item);
    review_json(['order_reference' => 'TT-' . str_pad((string) $order['id'], 6, '0', STR_PAD_LEFT), 'status' => $order['status'], 'can_review' => $order['status'] === 'completed', 'items' => $items, 'allowed_tags' => REVIEW_TAGS]);
} catch (Throwable $error) { review_error($error); }
