<?php
declare(strict_types=1);

// Shared catalog remains available to the cart; menu requests opt into pagination.
function menu_page(array $foods, array $parameters): array
{
    $text = static fn(string $key, string $default = ''): string =>
        isset($parameters[$key]) && is_string($parameters[$key]) ? trim($parameters[$key]) : $default;
    $category = $text('category', 'All');
    $search = mb_substr($text('q', $text('search')), 0, 200);
    $sort = $text('sort', 'default');
    if (!in_array($sort, ['default', 'top_rated', 'most_reviewed'], true)) $sort = 'default';
    $categories = array_values(array_unique(array_column($foods, 'category')));
    $filtered = array_values(array_filter($foods, static function (array $food) use ($category, $search): bool {
        return ($category === 'All' || $food['category'] === $category)
            && ($search === '' || mb_stripos(implode(' ', [$food['name'], $food['description'], $food['category'], $food['note']]), $search) !== false);
    }));
    usort($filtered, static function (array $a, array $b) use ($sort): int {
        $ac = $a['review_count']; $bc = $b['review_count'];
        if ($sort === 'top_rated') {
            return (($bc > 0) <=> ($ac > 0))
                ?: ($ac && $bc ? ($b['rating_sum'] * $ac <=> $a['rating_sum'] * $bc) : 0)
                ?: ($bc <=> $ac) ?: ($a['id'] <=> $b['id']);
        }
        return ($sort === 'most_reviewed' ? $bc <=> $ac : 0) ?: ($a['id'] <=> $b['id']);
    });
    $total = count($filtered);
    $pages = (int) ceil($total / 6);
    $requested = filter_var($text('page', '1'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $page = min($requested === false ? 1 : $requested, max(1, $pages));
    return [
        'dishes' => array_slice($filtered, ($page - 1) * 6, 6),
        'pagination' => ['page' => $page, 'pages' => $pages, 'per_page' => 6, 'total' => $total,
            'total_all' => count($foods), 'categories' => $categories,
            'category' => $category, 'q' => $search, 'sort' => $sort],
    ];
}
