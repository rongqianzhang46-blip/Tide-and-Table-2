<?php
declare(strict_types=1);
// CLI-only cleanup, restricted to temporary rows created by admin.test.cjs.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/../config/database.php';
$fixture = json_decode($argv[1] ?? '', true, 512, JSON_THROW_ON_ERROR);
if (!preg_match('/^__admin_integration_[a-f0-9]{16}$/D', $fixture['prefix'] ?? '')) {
    throw new RuntimeException('Invalid test marker.');
}
$pdo = database();
// A query by exact test marker also cleans up if HTTP response failed after INSERT.
$query = $pdo->prepare('SELECT id, image_path FROM foods WHERE LEFT(name, ?) = ?');
$query->execute([strlen($fixture['prefix']), $fixture['prefix']]);
foreach ($query->fetchAll() as $food) {
    $fixture['images'][] = $food['image_path'];
    $pdo->prepare('DELETE FROM foods WHERE id = ?')->execute([$food['id']]);
}
foreach ($fixture['images'] ?? [] as $image) {
    if (!preg_match('~^images/uploads/[a-f0-9]{32}\.(jpg|png|webp)$~D', $image)) {
        continue;
    }
    $query = $pdo->prepare('SELECT COUNT(*) FROM foods WHERE image_path = ?');
    $query->execute([$image]);
    $path = dirname(__DIR__) . '/' . $image;
    if ((int) $query->fetchColumn() === 0 && is_file($path)) {
        unlink($path);
    }
}
echo "Temporary test rows and unreferenced test photos cleaned up.\n";
