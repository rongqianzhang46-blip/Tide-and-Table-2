<?php
declare(strict_types=1);
require_once __DIR__ . '/database.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_name('tide_guest');
session_set_cookie_params([
    'httponly' => true,
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'samesite' => 'Strict',
    'path' => rtrim(dirname(dirname($_SERVER['SCRIPT_NAME'])), '/') . '/',
]);
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
$_SESSION['guest_owner'] ??= bin2hex(random_bytes(32));

function json_response(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function guest_post(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        header('Allow: POST');
        json_response(['error' => 'Method not allowed.'], 405);
    }
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || !hash_equals($_SESSION['csrf'], $token)) {
        json_response(['error' => 'Your checkout session expired. Reload this page and review your order again.'], 403);
    }
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
        json_response(['error' => 'Please send JSON data.'], 415);
    }
    $body = file_get_contents('php://input', false, null, 0, 32769);
    if ($body === false || strlen($body) > 32768) {
        json_response(['error' => 'The request is too large.'], 413);
    }
    try {
        $data = json_decode($body, true, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        json_response(['error' => 'Invalid request data.'], 400);
    }
    if (!is_array($data) || array_is_list($data)) {
        json_response(['error' => 'Invalid request data.'], 400);
    }
    return $data;
}
