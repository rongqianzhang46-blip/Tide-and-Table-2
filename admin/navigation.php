<?php
declare(strict_types=1);
function admin_navigation(): string
{
    $loggedIn = !empty($_SESSION['admin_id']);
    $section = defined('TIDE_CENTER') ? ($_GET['tab'] ?? 'login') : basename($_SERVER['SCRIPT_NAME']);
    $active = match ($section) {
        'menu', 'food', 'delete-food', 'index.php', 'food.php', 'delete.php' => 'menu',
        'orders', 'order-status', 'review-link', 'orders.php', 'update-order-status.php', 'create-review-link.php' => 'orders',
        'reviews', 'review-action', 'review-delete', 'reviews.php', 'review-action.php', 'review-delete.php' => 'reviews',
        default => '',
    };
    $home = $loggedIn ? 'center.php?tab=menu' : 'center.php';
    $brand = '<a class="center-brand" href="' . $home . '"><img src="../images/tide-mark.svg" width="42" height="42" alt=""/><span>Tide &amp; Table<small>ADMIN CENTER</small></span></a>';
    $website = '<a class="button secondary admin-view-website" href="../index.html">View Website ↗</a>';
    if (!$loggedIn) return '<header class="center-header">' . $brand . '<div class="center-account">' . $website . '</div></header>';
    $html = '<header class="center-header" id="admin-navigation"><div class="center-top">' . $brand
        . '<button class="admin-menu-toggle" id="admin-menu-toggle" type="button" aria-controls="admin-navigation-panel" aria-expanded="false" aria-label="Open admin navigation" hidden>☰</button></div>'
        . '<div class="center-panel" id="admin-navigation-panel"><nav class="center-tabs" aria-label="Admin navigation">';
    foreach (['menu' => 'Dashboard', 'orders' => 'Orders', 'reviews' => 'Reviews'] as $tab => $label) {
        $html .= '<a href="center.php?tab=' . $tab . '"' . ($active === $tab ? ' aria-current="page"' : '') . '>' . $label . '</a>';
    }
    return $html . '</nav><div class="center-account">' . $website
        . '<form action="center.php?tab=logout" method="post"><input type="hidden" name="csrf" value="' . e(csrf_token()) . '"/><button type="submit" class="button secondary">Log out</button></form></div></div></header>'
        . '<div id="admin-nav-overlay" class="admin-nav-overlay" hidden></div>';
}
