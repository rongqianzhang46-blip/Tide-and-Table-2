USE tide_and_table;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    request_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    guest_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    customer_name VARCHAR(80) NOT NULL,
    phone VARCHAR(25) NOT NULL,
    delivery_address VARCHAR(300) NOT NULL,
    notes TEXT NOT NULL,
    subtotal DECIMAL(14,2) UNSIGNED NOT NULL,
    discount DECIMAL(14,2) UNSIGNED NOT NULL DEFAULT 0,
    delivery_fee DECIMAL(14,2) UNSIGNED NOT NULL,
    total DECIMAL(14,2) UNSIGNED NOT NULL,
    coupon_code VARCHAR(30) NOT NULL DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'received',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_order_request (request_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id BIGINT UNSIGNED NOT NULL,
    food_id INT UNSIGNED NULL,
    food_name VARCHAR(200) NOT NULL,
    quantity SMALLINT UNSIGNED NOT NULL,
    unit_price DECIMAL(10,2) UNSIGNED NOT NULL,
    subtotal DECIMAL(14,2) UNSIGNED NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_items_food FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
