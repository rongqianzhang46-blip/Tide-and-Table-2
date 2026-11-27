<?php
declare(strict_types=1);
// 金額全程以整數分計算，避免浮點數誤差。免運門檻採折扣前餐點小計。
const TIDE_DELIVERY_CENTS = 4000;
const TIDE_FREE_DELIVERY_OVER_CENTS = 50000;
const TIDE_OCEAN_COUPON = 'OCEAN10';
const TIDE_OCEAN_DISCOUNT_PERCENT = 10;

function cents(string $decimal): int
{
    [$whole, $fraction] = array_pad(explode('.', $decimal, 2), 2, '');
    return (int) $whole * 100 + (int) str_pad(substr($fraction, 0, 2), 2, '0');
}

function decimal_amount(int $amount): string
{
    return intdiv($amount, 100) . '.' . str_pad((string) ($amount % 100), 2, '0', STR_PAD_LEFT);
}

// Round only the displayed final bill; stored amounts and discount calculations stay in cents.
function whole_bill_amount(int $amount): string
{
    return number_format(intdiv($amount + 50, 100), 0, '.', ',');
}

function order_quote(PDO $pdo, array $data, bool $lock = false): array
{
    $items = $data['items'] ?? null;
    if (!is_array($items) || !array_is_list($items) || count($items) < 1 || count($items) > 100) {
        throw new InvalidArgumentException('Your cart must contain between 1 and 100 different dishes.');
    }
    $quantities = [];
    foreach ($items as $item) {
        if (!is_array($item) || !isset($item['id'], $item['quantity']) || !is_int($item['id']) || $item['id'] < 1 || $item['id'] > 4294967295
            || !is_int($item['quantity']) || $item['quantity'] < 1 || $item['quantity'] > 99 || isset($quantities[$item['id']])) {
            throw new InvalidArgumentException('Choose each dish once, with a quantity between 1 and 99.');
        }
        $quantities[$item['id']] = $item['quantity'];
    }
    ksort($quantities);
    $coupon = $data['coupon_code'] ?? '';
    if (!is_string($coupon) || strlen($coupon) > 30) {
        throw new InvalidArgumentException('Please enter a valid coupon code.');
    }
    $coupon = strtoupper(trim($coupon));
    if ($coupon !== '' && $coupon !== TIDE_OCEAN_COUPON) {
        throw new InvalidArgumentException('This coupon code is not valid.');
    }
    $query = $pdo->prepare('SELECT id, name, price FROM foods WHERE deleted_at IS NULL AND id IN (' . implode(',', array_fill(0, count($quantities), '?')) . ') ORDER BY id' . ($lock ? ' FOR UPDATE' : ''));
    $query->execute(array_keys($quantities));
    $foods = $query->fetchAll();
    if (count($foods) !== count($quantities)) {
        throw new InvalidArgumentException('A dish is no longer available. Reload the menu and remove unavailable items before checking out.');
    }
    $subtotal = 0;
    $lines = [];
    foreach ($foods as $food) {
        $id = (int) $food['id'];
        $unit = cents($food['price']);
        $line = $unit * $quantities[$id];
        $subtotal += $line;
        $lines[] = ['id' => $id, 'name' => $food['name'], 'quantity' => $quantities[$id], 'unit_price_cents' => $unit, 'subtotal_cents' => $line];
    }
    $discount = $coupon === TIDE_OCEAN_COUPON ? intdiv($subtotal * TIDE_OCEAN_DISCOUNT_PERCENT + 50, 100) : 0;
    $fee = $subtotal > TIDE_FREE_DELIVERY_OVER_CENTS ? 0 : TIDE_DELIVERY_CENTS;
    $quote = ['items' => $lines, 'subtotal_cents' => $subtotal, 'discount_cents' => $discount, 'delivery_fee_cents' => $fee, 'total_cents' => $subtotal - $discount + $fee, 'coupon_code' => $coupon];
    $quote['fingerprint'] = hash('sha256', json_encode($quote, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
    return $quote;
}

function customer_details(array $data): array
{
    $customer = [];
    foreach (['customer_name' => 80, 'phone' => 25, 'delivery_address' => 300, 'notes' => 1000] as $key => $max) {
        $value = $data[$key] ?? '';
        if (!is_string($value)) {
            throw new InvalidArgumentException('Please check your delivery details.');
        }
        $value = trim(str_replace(["\r\n", "\r"], "\n", $value));
        if (mb_strlen($value) > $max || ($key !== 'notes' && $value === '')) {
            throw new InvalidArgumentException('Enter your full name, phone number and delivery address within the displayed limits.');
        }
        $customer[$key] = $value;
    }
    $digits = preg_replace('/\D/', '', $customer['phone']);
    if (!preg_match('/^\+?[0-9 ()-]{7,25}$/D', $customer['phone']) || strlen($digits) < 7 || strlen($digits) > 15) {
        throw new InvalidArgumentException('Enter a valid phone number with 7 to 15 digits.');
    }
    if (mb_strlen($customer['delivery_address']) < 5) {
        throw new InvalidArgumentException('Please enter a complete delivery address.');
    }
    return $customer;
}

function order_receipt(PDO $pdo, array $order): array
{
    $query = $pdo->prepare('SELECT food_id AS id, food_name AS name, quantity, unit_price, subtotal FROM order_items WHERE order_id = ? ORDER BY id');
    $query->execute([$order['id']]);
    $items = [];
    foreach ($query->fetchAll() as $item) {
        $items[] = ['id' => $item['id'] === null ? null : (int) $item['id'], 'name' => $item['name'], 'quantity' => (int) $item['quantity'], 'unit_price_cents' => cents($item['unit_price']), 'subtotal_cents' => cents($item['subtotal'])];
    }
    $receipt = ['id' => (int) $order['id'], 'order_number' => 'TT-' . str_pad((string) $order['id'], 6, '0', STR_PAD_LEFT), 'status' => $order['status'], 'created_at' => $order['created_at'], 'items' => $items];
    foreach (['customer_name', 'phone', 'delivery_address', 'notes', 'coupon_code'] as $key) {
        $receipt[$key] = $order[$key];
    }
    foreach (['subtotal', 'discount', 'delivery_fee', 'total'] as $key) {
        $receipt[$key . '_cents'] = cents($order[$key]);
    }
    return $receipt;
}
