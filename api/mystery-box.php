<?php
require_once __DIR__ . '/../config/guest.php';
require_once __DIR__ . '/../config/mystery.php';
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        json_response([
            'csrf' => $_SESSION['csrf'],
            'available_count' => (int) database()->query('SELECT COUNT(*) FROM foods WHERE deleted_at IS NULL')->fetchColumn(),
            'reward_chance_percent' => MYSTERY_REWARD_CHANCE_PERCENT,
        ]);
    } catch (Throwable $error) {
        error_log('Ocean Mystery Box availability: ' . $error->getMessage());
        json_response(['error' => 'The ocean is a little quiet right now. Please try again shortly.'], 503);
    }
}
$data = guest_post();
$key = $data['request_key'] ?? null;
if (!is_string($key) || !preg_match('/^[a-f0-9]{64}$/D', $key)) {
    json_response(['error' => 'Please reopen the mystery box and try again.'], 422);
}
try {
    // A retry of a lost response returns the original meal and reward, not a second roll.
    $previous = $_SESSION['mystery_box_last'] ?? null;
    if (is_array($previous) && hash_equals($previous['key'], $key)) {
        json_response($previous['result'] + ['replayed' => true]);
    }
    $result = draw_mystery_box(database());
    $_SESSION['mystery_box_last'] = ['key' => $key, 'result' => $result];
    json_response($result);
} catch (MysteryBoxUnavailable $error) {
    json_response(['error' => $error->getMessage(), 'available_count' => 0], 409);
} catch (Throwable $error) {
    error_log('Ocean Mystery Box draw: ' . $error->getMessage());
    json_response(['error' => 'Your ocean surprise could not be opened. Please try again.'], 503);
}
