<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../config/database.php';
$data = json_decode($argv[1] ?? '', true, 32, JSON_THROW_ON_ERROR);
$prefix = $data['prefix'] ?? '';
if (!is_string($prefix) || !preg_match('/^__reviews_integration_[a-f0-9]{16}$/D', $prefix)) throw new RuntimeException('Invalid fixture marker.');
$pdo = database();
if (($data['action'] ?? '') === 'create') {
    $pdo->beginTransaction();
    $query = $pdo->prepare('INSERT INTO foods (name,description,category,price,image_path,note) VALUES (?,?,?,?,?,?)');
    $ids = [];
    foreach (['A','B','C'] as $name) {
        $query->execute([$prefix . $name, 'Temporary review test food', 'Review Test', 100, 'images/ramen.jpg', $prefix]);
        $ids[] = (int) $pdo->lastInsertId();
    }
    $pdo->commit();
    echo json_encode($ids); exit;
}
$query = $pdo->prepare('SELECT id FROM orders WHERE notes=?'); $query->execute([$prefix]); $ids = $query->fetchAll(PDO::FETCH_COLUMN);
$rows = []; $tokens = [];
foreach ($ids as $id) {
    $query = $pdo->prepare('SELECT r.* FROM reviews r WHERE order_id=? ORDER BY id'); $query->execute([$id]); $rows = array_merge($rows, $query->fetchAll());
    $query = $pdo->prepare('SELECT order_id,token_hash,attempts FROM order_review_tokens WHERE order_id=?'); $query->execute([$id]); $tokens = array_merge($tokens, $query->fetchAll());
}
if (($data['action'] ?? '') === 'cleanup') {
    $pdo->beginTransaction();
    foreach ($ids as $id) {
        $pdo->prepare('DELETE FROM reviews WHERE order_id=?')->execute([$id]);
        $pdo->prepare('DELETE FROM orders WHERE id=? AND notes=?')->execute([$id, $prefix]);
    }
    $pdo->prepare('DELETE FROM foods WHERE note=? AND LEFT(name,?)=?')->execute([$prefix, strlen($prefix), $prefix]);
    $pdo->commit();
}
echo json_encode(['order_count' => count($ids), 'reviews' => $rows, 'tokens' => $tokens], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
