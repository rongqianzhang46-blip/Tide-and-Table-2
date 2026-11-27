<?php
require_once __DIR__ . '/../config/guest.php';
require_once __DIR__ . '/../config/reviews.php';
$data = guest_post();
$pdo = null;
try {
    $pdo = database();
    review_token_order($pdo, $data['token'] ?? null);
    limit_review_submissions($pdo, $data['token']);
    if (!is_int($data['rating'] ?? null) || $data['rating'] < 1 || $data['rating'] > 5) throw new ReviewError('Choose a starfish rating from 1 to 5.');
    if (!is_int($data['food_id'] ?? null) || $data['food_id'] < 1 || $data['food_id'] > 4294967295) throw new ReviewError('Please choose a purchased dish.');
    $name = $data['display_name'] ?? '';
    $comment = $data['comment'] ?? '';
    if (!is_string($name) || !is_string($comment) || mb_strlen(trim($name)) > 60 || mb_strlen($comment) > 500) throw new ReviewError('Use at most 60 characters for your display name and 500 for your review.');
    $name = trim($name) ?: 'Anonymous Ocean Guest';
    $tags = $data['tags'] ?? [];
    if (!is_array($tags) || !array_is_list($tags) || count($tags) > 5) throw new ReviewError('Choose up to five review tags.');
    foreach ($tags as $tag) if (!is_string($tag) || !in_array($tag, REVIEW_TAGS, true)) throw new ReviewError('Please choose tags from the available options.');
    if (count(array_unique($tags)) !== count($tags)) throw new ReviewError('Choose each review tag only once.');
    $pdo->beginTransaction();
    $order = review_token_order($pdo, $data['token'], true);
    if ($order['status'] !== 'completed') throw new ReviewError('You can leave a review once your order is completed.', 403);
    $query = $pdo->prepare('SELECT id FROM order_items WHERE order_id=? AND food_id=? LIMIT 1');
    $query->execute([$order['id'], $data['food_id']]);
    if (!$query->fetchColumn()) throw new ReviewError('You can only review dishes purchased in this order.', 403);
    $query = $pdo->prepare('INSERT INTO reviews (food_id,order_id,display_name,rating,comment) VALUES (?,?,?,?,?)');
    $query->execute([$data['food_id'], $order['id'], $name, $data['rating'], trim(str_replace(["\r\n", "\r"], "\n", $comment))]);
    $id = (int) $pdo->lastInsertId();
    $query = $pdo->prepare('INSERT INTO review_tags (review_id,tag) VALUES (?,?)');
    foreach ($tags as $tag) $query->execute([$id, $tag]);
    $pdo->commit();
    review_json(['id' => $id, 'message' => 'Thank you for sharing a little wave of feedback!'], 201);
} catch (Throwable $error) {
    if ($pdo && $pdo->inTransaction()) $pdo->rollBack();
    review_error($error);
}
