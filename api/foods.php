<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed.']);
    exit;
}

require_once __DIR__ . '/../config/reviews.php';
require_once __DIR__ . '/../config/menu.php';

try {
    $dishes = reviewed_foods(database());
    $response = array_key_exists('page', $_GET) ? menu_page($dishes, $_GET) : ['dishes' => $dishes];
    echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    error_log('Tide & Table menu API: ' . $error->getMessage());
    http_response_code(503);
    echo json_encode(['error' => 'The menu is temporarily unavailable. Please try again later.']);
}
