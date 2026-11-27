<?php
declare(strict_types=1);

// The same header is used by both direct admin pages and center.php routes.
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
    $html = '<header class="center-header"><div class="center-top"><a class="center-brand" href="' . $home . '"><img src="../images/tide-mark.svg" width="42" height="42" alt=""/><span>Tide &amp; Table<small>ADMIN CENTER</small></span></a><div class="center-account"><a href="../index.html">View Website ↗</a>';
    if (!$loggedIn) return $html . '</div></div></header>';
    $html .= '<form action="center.php?tab=logout" method="post"><input type="hidden" name="csrf" value="' . e(csrf_token()) . '"/><button type="submit" class="button secondary">Log out</button></form></div></div><nav class="center-tabs" aria-label="Admin navigation">';
    foreach (['menu' => 'Dashboard', 'orders' => 'Orders', 'reviews' => 'Reviews'] as $tab => $label) {
        $html .= '<a href="center.php?tab=' . $tab . '"' . ($active === $tab ? ' aria-current="page"' : '') . '>' . $label . '</a>';
    }
    return $html . '</nav></header>';
}
