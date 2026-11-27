<?php
require_once __DIR__ . '/../config/reviews.php';
review_get();
try {
    $id = review_int($_GET['food_id'] ?? null);
    $page = review_int($_GET['page'] ?? '1', 1000000);
    $sort = $_GET['sort'] ?? 'recent';
    $sorts = ['recent' => 'r.created_at DESC,r.id DESC', 'highest' => 'r.rating DESC,r.created_at DESC,r.id DESC', 'lowest' => 'r.rating ASC,r.created_at DESC,r.id DESC'];
    if (!is_string($sort) || !isset($sorts[$sort])) throw new ReviewError('Please choose a valid review order.');
    $pdo = database();
    $pdo->beginTransaction();
    $food = reviewed_foods($pdo, $id)[0] ?? null;
    if (!$food) throw new ReviewError('This dish is no longer available.', 404);
    $pages = max(1, (int) ceil($food['review_count'] / 5));
    $page = min($page, $pages);
    $where = " FROM reviews r JOIN orders o ON o.id=r.order_id AND o.status='completed' WHERE r.food_id=? AND r.status='published'";
    $query = $pdo->prepare('SELECT r.id,r.display_name,r.rating,r.comment,UNIX_TIMESTAMP(r.created_at) AS review_timestamp' . $where . ' ORDER BY ' . $sorts[$sort] . ' LIMIT 5 OFFSET ?');
    $query->bindValue(1, $id, PDO::PARAM_INT);
    $query->bindValue(2, ($page - 1) * 5, PDO::PARAM_INT);
    $query->execute();
    $rows = review_rows_with_tags($pdo, $query->fetchAll());
    foreach ($rows as &$row) $row['verified_order'] = true;
    unset($row);
    $query = $pdo->prepare('SELECT r.rating,COUNT(*) AS total' . $where . ' GROUP BY r.rating');
    $query->execute([$id]);
    $distribution = array_fill(1, 5, 0);
    foreach ($query->fetchAll() as $row) $distribution[(int) $row['rating']] = (int) $row['total'];
    $pdo->commit();
    review_json(['food' => $food, 'distribution' => $distribution, 'reviews' => $rows, 'page' => $page, 'pages' => $pages, 'total' => $food['review_count']]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    review_error($error);
}
