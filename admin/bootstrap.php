<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; img-src 'self' blob:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('Referrer-Policy: same-origin');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_name('tide_admin');
session_set_cookie_params([
    'httponly' => true,
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'samesite' => 'Strict',
    'path' => rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/',
]);
session_start();

function e(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function field(string $name): string
{
    return isset($_POST[$name]) && is_string($_POST[$name])
        ? str_replace(["\r\n", "\r"], "\n", trim($_POST[$name])) : '';
}

function redirect(string $target): never
{
    if (defined('TIDE_CENTER')) {
        $tab = $_GET['tab'] ?? '';
        if ($target === 'login.php' && in_array($tab, ['orders', 'reviews', 'menu'], true)) $target .= '?next=' . $tab;
        if ($target === 'index.php' && $tab === 'login' && in_array($_GET['next'] ?? '', ['orders', 'reviews', 'menu'], true)) {
            $target = match ($_GET['next']) { 'orders' => 'orders.php', 'reviews' => 'reviews.php', default => 'index.php' };
        }
        $target = center_url($target);
    }
    header('Location: ' . $target, true, 303);
    exit;
}

function csrf_token(): string
{
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function csrf_input(): void
{
    echo '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

function abort_page(int $status, string $message): never
{
    http_response_code($status);
    page_header('Unable to continue');
    echo '<section class="panel"><h1>Unable to continue</h1><p>' . e($message) . '</p><a class="button primary" href="index.php">Back to dashboard</a></section>';
    page_footer();
    exit;
}

function verify_csrf(): void
{
    if (field('csrf') === '' || !hash_equals(csrf_token(), field('csrf'))) {
        abort_page(403, 'Your form has expired. Reload the page and try again.');
    }
}

function require_post(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        header('Allow: POST');
        abort_page(405, 'Please use the form to submit this action.');
    }
}

function require_admin(): void
{
    $now = time();
    if (empty($_SESSION['admin_id']) || $now - ($_SESSION['last_active'] ?? 0) > 1800
        || $now - ($_SESSION['signed_in'] ?? 0) > 28800) {
        unset($_SESSION['admin_id'], $_SESSION['admin_name']);
        redirect('login.php');
    }
    try {
        $query = database()->prepare('SELECT username FROM admins WHERE id = ?');
        $query->execute([$_SESSION['admin_id']]);
        $username = $query->fetchColumn();
        if ($username === false) {
            unset($_SESSION['admin_id'], $_SESSION['admin_name']);
            redirect('login.php');
        }
        $_SESSION['admin_name'] = $username;
        $_SESSION['last_active'] = $now;
    } catch (Throwable $error) {
        error_log('Tide admin authorization: ' . $error->getMessage());
        abort_page(503, 'The service is temporarily unavailable. Please try again later.');
    }
}

function food_id(): int
{
    $value = $_SERVER['REQUEST_METHOD'] === 'POST' ? ($_POST['id'] ?? null) : ($_GET['id'] ?? null);
    $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4294967295]]);
    if ($id === false || $id === null) {
        abort_page(400, 'Please choose a valid food item.');
    }
    return $id;
}

function find_food(int $id, bool $lock = false): array
{
    $query = database()->prepare('SELECT * FROM foods WHERE id = ? AND deleted_at IS NULL' . ($lock ? ' FOR UPDATE' : ''));
    $query->execute([$id]);
    $food = $query->fetch();
    if (!$food) {
        throw new OutOfBoundsException('This food item is no longer available.');
    }
    return $food;
}

function page_header(string $title): void
{
    ?>
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($title) ?> — Tide &amp; Table</title><link rel="icon" href="../images/tide-mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="../style.css"><link rel="stylesheet" href="admin.css?v=75b909cba537"><script src="admin.js?v=c3947018819a" defer></script></head>
<body class="admin-page"><a class="skip-link" href="#admin-main">Skip to content</a>
<header class="admin-header"><a class="admin-brand" href="index.php"><img src="../images/tide-mark.svg" alt="" width="42" height="42"><span>Tide &amp; Table<small>MENU MANAGEMENT</small></span></a>
<nav aria-label="Admin navigation"><a href="../index.html">View website ↗</a><a href="center.php">Service Center</a>
<?php if (!empty($_SESSION['admin_id'])): ?><a href="index.php">Dashboard</a><a href="orders.php">Orders</a><a href="reviews.php">Reviews</a><form action="logout.php" method="post"><?php csrf_input(); ?><button class="button secondary" type="submit">Log out</button></form><?php endif; ?>
</nav></header><main id="admin-main" class="admin-main">
<?php
}

function page_footer(): void
{
    echo '</main><footer class="admin-footer">Tide &amp; Table · A little taste of escape.</footer></body></html>';
}
