<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/mystery.php';
function check(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); }
$pdo = database();
// Connection-local temporary table shadows foods; real catalog rows are never changed.
$pdo->exec('CREATE TEMPORARY TABLE foods (id INT UNSIGNED PRIMARY KEY,name VARCHAR(200),description TEXT,category VARCHAR(100),price DECIMAL(10,2),image_path VARCHAR(255),note TEXT,deleted_at DATETIME NULL)');
try {
    try { draw_mystery_box($pdo); throw new RuntimeException('Empty catalog was accepted.'); }
    catch (MysteryBoxUnavailable) { check(!$pdo->inTransaction(), 'Empty catalog transaction remained open.'); }
    $insert = $pdo->prepare('INSERT INTO foods (id,name,description,category,price,image_path,note) VALUES (?,?,?,?,?,?,?)');
    $insert->execute([17, 'Single dish', 'Fresh description', 'Drinks', '70.00', 'images/ramen.jpg', '']);
    $one = draw_mystery_box($pdo, static fn($min, $max) => $min === 0 ? 0 : 6);
    check($one['dish']['id'] === 17 && $one['available_count'] === 1 && $one['reward'] === null, 'Single dish draw failed.');
    $pdo->exec("UPDATE foods SET name='Updated dish',price=75.50 WHERE id=17");
    $updated = draw_mystery_box($pdo, static fn($min, $max) => $max);
    check($updated['dish']['name'] === 'Updated dish' && $updated['dish']['price'] === 75.5, 'Updated data was not synchronized.');
    $pdo->exec('UPDATE foods SET deleted_at=NOW() WHERE id=17');
    try { draw_mystery_box($pdo); throw new RuntimeException('Archived dish remained eligible.'); }
    catch (MysteryBoxUnavailable) {}
    for ($i = 0; $i < 41; $i++) $insert->execute([1000 + $i, 'Food ' . $i, 'Test description', 'Test', '100.00', 'images/ramen.jpg', '']);
    $seen = [];
    for ($index = 0; $index < 41; $index++) {
        $draw = draw_mystery_box($pdo, static function ($min, $max) use ($index) {
            if ($min === 0) { check($max === 40, 'Meal range was capped or miscounted.'); return $index; }
            check($min === 1 && $max === 100, 'Reward range is not one hundred equally likely outcomes.'); return 6;
        });
        $seen[] = $draw['dish']['id'];
    }
    check(count(array_unique($seen)) === 41 && $seen[0] === 1000 && $seen[40] === 1040, 'Not every available dish can be selected.');
    $wins = 0;
    for ($chance = 1; $chance <= 100; $chance++) {
        $draw = draw_mystery_box($pdo, static fn($min, $max) => $min === 0 ? 0 : $chance);
        if ($draw['reward'] !== null) {
            $wins++;
            check($draw['reward']['code'] === TIDE_OCEAN_COUPON && $draw['reward']['discount_percent'] === TIDE_OCEAN_DISCOUNT_PERCENT, 'Reward is not connected to checkout settings.');
        }
    }
    check($wins === 5, 'Hidden reward probability is not exactly 5 out of 100.');
    $insert->execute([2000, 'Newly added dish', 'Live addition', 'Test', '130.00', 'images/ramen.jpg', '']);
    $added = draw_mystery_box($pdo, static fn($min, $max) => $max);
    check($added['available_count'] === 42 && $added['dish']['id'] === 2000, 'New dishes are not synchronized.');
    $pdo->exec('UPDATE foods SET deleted_at=NOW() WHERE id=2000');
    $removed = draw_mystery_box($pdo, static fn($min, $max) => $max);
    check($removed['available_count'] === 41 && $removed['dish']['id'] !== 2000, 'Removed dish remained eligible.');
    $broken = new class extends PDO {
        private bool $active = false;
        public function __construct() {}
        public function exec(string $statement): int|false { return 0; }
        public function beginTransaction(): bool { $this->active = true; return true; }
        public function inTransaction(): bool { return $this->active; }
        public function rollBack(): bool { $this->active = false; return true; }
        public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): PDOStatement|false { throw new PDOException('Simulated read failure'); }
    };
    try { draw_mystery_box($broken); throw new RuntimeException('Database read error was ignored.'); }
    catch (PDOException) { check(!$broken->inTransaction(), 'Failed read transaction was not rolled back.'); }
    echo json_encode(['passed' => true, 'eligible_indices_tested' => count($seen), 'reward_wins_out_of_100' => $wins, 'coupon_code' => TIDE_OCEAN_COUPON, 'failure_rollback' => true]);
} finally { $pdo->exec('DROP TEMPORARY TABLE foods'); }
