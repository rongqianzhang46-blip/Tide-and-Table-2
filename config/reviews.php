<?php
declare(strict_types=1);
require_once __DIR__ . '/database.php';
const REVIEW_TAGS = ['Delicious', 'Great Portion', 'Worth the Price', 'Fresh Ingredients', 'Perfect Study Break', 'Would Order Again', 'Too Salty', 'Too Sweet', 'Small Portion', 'Could Be Better'];

class ReviewError extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 422) { parent::__construct($message); }
}

function review_json(array $value, int $status = 200): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    http_response_code($status);
    echo json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function review_error(Throwable $error): never
{
    if ($error instanceof ReviewError) review_json(['error' => $error->getMessage()], $error->status);
    if ($error instanceof PDOException && $error->getCode() === '23000') review_json(['error' => 'This dish has already been reviewed for this order.'], 409);
    error_log('Ocean Reviews: ' . $error->getMessage());
    review_json(['error' => 'Ocean Reviews is temporarily unavailable. Please try again.'], 503);
}

function review_get(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        header('Allow: GET');
        review_json(['error' => 'Method not allowed.'], 405);
    }
}

function review_int(mixed $value, int $max = 4294967295): int
{
    $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => $max]]);
    if ($id === false || $id === null) throw new ReviewError('Please choose a valid item.');
    return $id;
}

// Aggregate once per menu request; no per-card database queries.
function reviewed_foods(PDO $pdo, ?int $id = null): array
{
    $sql = "SELECT f.id,f.name,f.description,f.category,f.price,f.image_path,f.note,
        s.average_rating,COALESCE(s.review_count,0) AS review_count,COALESCE(s.rating_sum,0) AS rating_sum
        FROM foods f LEFT JOIN (
          SELECT r.food_id,COUNT(*) AS review_count,SUM(r.rating) AS rating_sum,
            AVG(CAST(r.rating AS DECIMAL(20,10))) AS average_rating
          FROM reviews r JOIN orders o ON o.id=r.order_id AND o.status='completed'
          WHERE r.status='published' GROUP BY r.food_id
        ) s ON s.food_id=f.id WHERE f.deleted_at IS NULL";
    if ($id !== null) $sql .= ' AND f.id=?';
    $query = $pdo->prepare($sql . ' ORDER BY f.id');
    $query->execute($id === null ? [] : [$id]);
    $foods = $query->fetchAll();
    foreach ($foods as &$food) {
        $food['id'] = (int) $food['id'];
        $food['price'] = (float) $food['price'];
        $food['review_count'] = (int) $food['review_count'];
        $food['rating_sum'] = (int) $food['rating_sum'];
        $food['average_rating'] = $food['average_rating'] === null ? null : (float) $food['average_rating'];
    }
    unset($food);
    return $foods;
}

function review_rows_with_tags(PDO $pdo, array $rows): array
{
    if (!$rows) return [];
    $query = $pdo->prepare('SELECT review_id,tag FROM review_tags WHERE review_id IN (' . implode(',', array_fill(0, count($rows), '?')) . ') ORDER BY tag');
    $query->execute(array_column($rows, 'id'));
    $tags = [];
    foreach ($query->fetchAll() as $tag) $tags[$tag['review_id']][] = $tag['tag'];
    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $row['rating'] = (int) $row['rating'];
        $row['tags'] = $tags[$row['id']] ?? [];
        if (isset($row['review_timestamp'])) {
            $row['created_at'] = gmdate('c', (int) $row['review_timestamp']);
            unset($row['review_timestamp']);
        }
    }
    unset($row);
    return $rows;
}

function review_token_order(PDO $pdo, mixed $token, bool $lock = false): array
{
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) throw new ReviewError('This private review link is invalid.', 404);
    // Every submitting request locks the order first, sharing the status-update lock.
    $query = $pdo->prepare('SELECT o.id,o.status FROM orders o JOIN order_review_tokens t ON t.order_id=o.id WHERE t.token_hash=?' . ($lock ? ' FOR UPDATE' : ''));
    $query->execute([hash('sha256', $token)]);
    $order = $query->fetch();
    if (!$order) throw new ReviewError('This private review link is invalid.', 404);
    return $order;
}

function review_link_for_owner(PDO $pdo, int $orderId): string
{
    // Called only after the original guest owner or an administrator is authenticated.
    $cached = $_SESSION['review_links'][$orderId] ?? null;
    if (is_string($cached)) {
        $query = $pdo->prepare('SELECT token_hash FROM order_review_tokens WHERE order_id=?');
        $query->execute([$orderId]);
        $hash = $query->fetchColumn();
        if (is_string($hash) && hash_equals($hash, hash('sha256', $cached))) return 'review.html#token=' . $cached;
    }
    $token = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO order_review_tokens (order_id,token_hash) VALUES (?,?) ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),attempts=0,window_started=NULL')->execute([$orderId, hash('sha256', $token)]);
    $_SESSION['review_links'][$orderId] = $token;
    return 'review.html#token=' . $token;
}

function limit_review_submissions(PDO $pdo, string $token): void
{
    $hash = hash('sha256', $token);
    $pdo->prepare('UPDATE order_review_tokens SET attempts=CASE WHEN window_started IS NULL OR window_started < DATE_SUB(NOW(), INTERVAL 1 MINUTE) THEN 1 ELSE LEAST(attempts+1,60000) END, window_started=CASE WHEN window_started IS NULL OR window_started < DATE_SUB(NOW(), INTERVAL 1 MINUTE) THEN NOW() ELSE window_started END WHERE token_hash=?')->execute([$hash]);
    $query = $pdo->prepare('SELECT attempts FROM order_review_tokens WHERE token_hash=?');
    $query->execute([$hash]);
    if ((int) $query->fetchColumn() > 20) throw new ReviewError('Too many attempts. Please wait a minute before trying again.', 429);
}
