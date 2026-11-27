<?php
declare(strict_types=1);
require_once __DIR__ . '/ordering.php';

const MYSTERY_REWARD_CHANCE_PERCENT = 5;

class MysteryBoxUnavailable extends RuntimeException {}

function draw_mystery_box(PDO $pdo, ?callable $random = null): array
{
    // The optional random source is for CLI tests only; the HTTP endpoint never accepts it.
    $random ??= static fn(int $min, int $max): int => random_int($min, $max);
    $pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    $pdo->beginTransaction();
    try {
        $count = (int) $pdo->query('SELECT COUNT(*) FROM foods WHERE deleted_at IS NULL')->fetchColumn();
        if ($count === 0) throw new MysteryBoxUnavailable('No dishes are available right now. Please check back soon.');
        // A uniform integer index gives each available row exactly the same probability.
        // One consistent snapshot prevents count/selection races with administrator edits.
        $index = $random(0, $count - 1);
        $query = $pdo->prepare('SELECT id,name,description,category,price,image_path,note FROM foods WHERE deleted_at IS NULL ORDER BY id LIMIT 1 OFFSET ?');
        $query->bindValue(1, $index, PDO::PARAM_INT);
        $query->execute();
        $dish = $query->fetch();
        if (!$dish) throw new RuntimeException('The selected dish could not be read.');
        $dish['id'] = (int) $dish['id'];
        $dish['price'] = (float) $dish['price'];
        $reward = $random(1, 100) <= MYSTERY_REWARD_CHANCE_PERCENT
            ? ['code' => TIDE_OCEAN_COUPON, 'discount_percent' => TIDE_OCEAN_DISCOUNT_PERCENT]
            : null;
        $pdo->commit();
        return ['dish' => $dish, 'reward' => $reward, 'available_count' => $count];
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}
