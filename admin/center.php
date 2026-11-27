<?php
declare(strict_types=1);
// Reuse existing templates, permission checks and mutation handlers; no iframe.
define('TIDE_CENTER', true);
const CENTER_ROUTES = [
    'login.php' => 'login', 'logout.php' => 'logout', 'index.php' => 'menu',
    'orders.php' => 'orders', 'reviews.php' => 'reviews', 'food.php' => 'food',
    'delete.php' => 'delete-food', 'update-order-status.php' => 'order-status',
    'create-review-link.php' => 'review-link', 'review-action.php' => 'review-action',
    'review-delete.php' => 'review-delete',
];
$tab = $_GET['tab'] ?? 'login';
// Preserve old customer bookmarks without serving customer UI in the admin area.
if ($tab === 'cart') {
    header('Cache-Control: no-store');
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        header('Allow: GET'); http_response_code(405); exit('Please open the customer cart.');
    }
    header('Location: ../cart.html', true, 303); exit;
}
if (!is_string($tab) || !in_array($tab, array_values(CENTER_ROUTES), true)) {
    http_response_code(404); exit('This section could not be found.');
}

function center_url(string $target): string
{
    $parts = parse_url($target);
    if ($parts === false || isset($parts['scheme']) || isset($parts['host'])) return $target;
    $path = $parts['path'] ?? '';
    if ($path === '' && !isset($parts['query'])) return $target;
    if ($path !== '' && !isset(CENTER_ROUTES[$path])) return $target;
    parse_str($parts['query'] ?? '', $args);
    $section = $path === '' ? ($_GET['tab'] ?? 'login') : CENTER_ROUTES[$path];
    if ($section === 'login' && in_array($_GET['next'] ?? '', ['orders', 'reviews', 'menu'], true)) $args['next'] = $_GET['next'];
    return 'center.php?' . http_build_query(['tab' => $section] + $args) . (isset($parts['fragment']) ? '#' . $parts['fragment'] : '');
}

require_once __DIR__ . '/bootstrap.php';

function center_transform_html(string $html): string
{
    if (trim($html) === '') return $html;
    $tab = $_GET['tab'] ?? 'login';
    $document = new DOMDocument('1.0', 'UTF-8');
    $previous = libxml_use_internal_errors(true);
    $document->loadHTML('<?xml encoding="UTF-8">' . $html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors(); libxml_use_internal_errors($previous);
    foreach (iterator_to_array($document->childNodes) as $node) if ($node->nodeType === XML_PI_NODE) $document->removeChild($node);
    foreach (['href', 'action'] as $attribute) {
        foreach ($document->getElementsByTagName('*') as $element) {
            if (!$element->hasAttribute($attribute)) continue;
            $value = $element->getAttribute($attribute);
            $element->setAttribute($attribute, center_url($value));
        }
    }
    foreach ($document->getElementsByTagName('form') as $form) {
        if (strtolower($form->getAttribute('method')) !== 'get') continue;
        $form->setAttribute('action', 'center.php');
        $field = $document->createElement('input'); $field->setAttribute('type', 'hidden');
        $field->setAttribute('name', 'tab'); $field->setAttribute('value', $tab); $form->appendChild($field);
    }
    return $document->saveHTML();
}

ob_start('center_transform_html');
$file = array_search($tab, CENTER_ROUTES, true);
require __DIR__ . '/' . $file;
