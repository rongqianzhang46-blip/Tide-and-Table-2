<?php
require_once __DIR__ . '/../config/reviews.php';
review_get();
try {
    $foods = array_values(array_filter(reviewed_foods(database()), fn($food) => $food['review_count'] >= 3));
    // Compare unrounded fractions, then count, then a deterministic food ID.
    usort($foods, fn($a, $b) => ($b['rating_sum'] * $a['review_count'] <=> $a['rating_sum'] * $b['review_count']) ?: ($b['review_count'] <=> $a['review_count']) ?: ($a['id'] <=> $b['id']));
    review_json(['foods' => array_slice($foods, 0, 3)]);
} catch (Throwable $error) { review_error($error); }
