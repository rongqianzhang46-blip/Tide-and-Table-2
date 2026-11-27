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
if (!is_string($tab) || !in_array($tab, ['cart', ...array_values(CENTER_ROUTES)], true)) {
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

function center_navigation(string $tab): string
{
    $loggedIn = !empty($_SESSION['admin_id']);
    $active = match ($tab) {
        'menu', 'food', 'delete-food' => 'login',
        'order-status', 'review-link' => 'orders',
        'review-action', 'review-delete' => 'reviews',
        default => $tab,
    };
    $html = '<header class="center-header"><div class="center-top"><a class="center-brand" href="../index.html"><img src="../images/tide-mark.svg" width="42" height="42" alt=""/><span>Tide &amp; Table<small>SERVICE CENTER</small></span></a><div class="center-account"><a href="../index.html">Website home ↗</a>';
    if (!$loggedIn) return $html . '</div></div></header>';
    if ($loggedIn) $html .= '<form action="center.php?tab=logout" method="post"><input type="hidden" name="csrf" value="' . e(csrf_token()) . '"/><button type="submit" class="button secondary">Log out</button></form>';
    $html .= '</div></div><nav class="center-tabs" aria-label="Service center sections">';
    foreach (['cart' => 'Cart', 'login' => $loggedIn ? 'Admin' : 'Admin Login', 'orders' => 'Orders', 'reviews' => 'Reviews'] as $section => $label) {
        $target = $section === 'login' && $loggedIn ? 'menu' : $section;
        $html .= '<a href="center.php?tab=' . $target . '"' . ($active === $section ? ' aria-current="page"' : '') . '>' . $label . ($section === 'cart' ? ' (<span data-cart-count="">0</span>)' : '') . '</a>';
    }
    return $html . '</nav></header>';
}

function center_transform_html(string $html): string
{
    if (trim($html) === '') return $html;
    $tab = $_GET['tab'] ?? 'login'; $cart = $tab === 'cart';
    $document = new DOMDocument('1.0', 'UTF-8');
    $previous = libxml_use_internal_errors(true);
    $document->loadHTML('<?xml encoding="UTF-8">' . $html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors(); libxml_use_internal_errors($previous);
    foreach (iterator_to_array($document->childNodes) as $node) if ($node->nodeType === XML_PI_NODE) $document->removeChild($node);
    foreach (['href', 'src', 'action'] as $attribute) {
        foreach ($document->getElementsByTagName('*') as $element) {
            if (!$element->hasAttribute($attribute)) continue;
            $value = $element->getAttribute($attribute);
            if ($cart) {
                if ($value !== '' && !preg_match('~^(?:[a-z][a-z0-9+.-]*:|/|#|\.\./)~i', $value)) $element->setAttribute($attribute, '../' . $value);
            } elseif ($attribute !== 'src') {
                $element->setAttribute($attribute, center_url($value));
            }
        }
    }
    foreach ($document->getElementsByTagName('form') as $form) {
        if (strtolower($form->getAttribute('method')) !== 'get') continue;
        $form->setAttribute('action', 'center.php');
        $field = $document->createElement('input'); $field->setAttribute('type', 'hidden');
        $field->setAttribute('name', 'tab'); $field->setAttribute('value', $tab); $form->appendChild($field);
    }
    $head = $document->getElementsByTagName('head')->item(0);
    $asset = $document->createElement('link'); $asset->setAttribute('rel', 'stylesheet');
    $asset->setAttribute('href', 'center.css?v=' . substr(hash_file('sha256', __DIR__ . '/center.css'), 0, 12)); $head->appendChild($asset);
    if ($cart) {
        $meta = $document->createElement('meta'); $meta->setAttribute('id', 'cart-app-root'); $meta->setAttribute('content', '../'); $head->appendChild($meta);
    } else {
        $script = $document->createElement('script');
        $script->setAttribute('src', '../cart.js?v=' . substr(hash_file('sha256', dirname(__DIR__) . '/cart.js'), 0, 12));
        $script->setAttribute('defer', ''); $head->appendChild($script);
    }
    $title = $document->getElementsByTagName('title')->item(0);
    if ($title) $title->nodeValue = 'Service Center — ' . $title->textContent;
    $header = $document->getElementsByTagName('header')->item(0);
    $fragment = $document->createDocumentFragment(); $fragment->appendXML(center_navigation($tab));
    if ($header) $header->parentNode->replaceChild($fragment, $header);
    return $document->saveHTML();
}

ob_start('center_transform_html');
if ($tab === 'cart') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') { header('Allow: GET'); abort_page(405, 'Please use the cart to check out.'); }
    readfile(__DIR__ . '/../cart.html');
} else {
    $file = array_search($tab, CENTER_ROUTES, true);
    require __DIR__ . '/' . $file;
}
