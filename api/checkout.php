<?php
require_once __DIR__ . '/../config/guest.php';
require_once __DIR__ . '/../config/ordering.php';
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    json_response(['csrf' => $_SESSION['csrf'], 'delivery_fee_cents' => TIDE_DELIVERY_CENTS, 'free_delivery_over_cents' => TIDE_FREE_DELIVERY_OVER_CENTS]);
}
$data = guest_post();
try {
    json_response(['quote' => order_quote(database(), $data)]);
} catch (InvalidArgumentException $error) {
    json_response(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('Tide checkout quote: ' . $error->getMessage());
    json_response(['error' => 'Checkout is temporarily unavailable. Your cart has been kept. Please try again.'], 503);
}
