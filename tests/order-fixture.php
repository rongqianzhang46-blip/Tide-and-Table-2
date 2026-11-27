<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/../config/database.php';
$fixture = json_decode($argv[1] ?? '', true, 512, JSON_THROW_ON_ERROR);
if (!preg_match('/^__order_integration_[a-f0-9]{16}$/D', $fixture['prefix'] ?? '') || !is_array($fixture['keys'] ?? null)) {
    throw new RuntimeException('Invalid test fixture.');
}
$pdo = database();
$rows = [];
foreach ($fixture['keys'] as $key) {
    if (!is_string($key) || !preg_match('/^[a-f0-9]{64}$/D', $key)) {
        throw new RuntimeException('Invalid fixture key.');
    }
    $query = $pdo->prepare('SELECT * FROM orders WHERE request_key = ? AND notes = ?');
    $query->execute([$key, $fixture['prefix']]);
    $order = $query->fetch();
    if (!$order) continue;
    $query = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id');
    $query->execute([$order['id']]);
    $order['items'] = $query->fetchAll();
    $rows[] = $order;
    if (($fixture['action'] ?? '') === 'cleanup') {
        $pdo->prepare('DELETE FROM orders WHERE id = ? AND request_key = ? AND notes = ?')->execute([$order['id'], $key, $fixture['prefix']]);
    }
}
echo json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
