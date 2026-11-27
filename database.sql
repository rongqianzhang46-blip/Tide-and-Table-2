-- Tide & Table: Phase II menu migration (MySQL 5.7 / 8.0).
-- Creates only project tables and test data; never drops existing data.
CREATE DATABASE IF NOT EXISTS tide_and_table CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tide_and_table;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS foods (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) UNSIGNED NOT NULL,
    image_path VARCHAR(255) NOT NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_foods_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Admin access and non-destructive food removal.
CREATE TABLE IF NOT EXISTS admins (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    username VARCHAR(80) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_admins_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Compatible with MySQL 5.7 / 8.0 and safe to run on the existing foods table.
SET @tide_add_deleted_at = IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'foods' AND COLUMN_NAME = 'deleted_at') = 0,
    'ALTER TABLE foods ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL',
    'SELECT 1'
);
PREPARE tide_schema_update FROM @tide_add_deleted_at;
EXECUTE tide_schema_update;
DEALLOCATE PREPARE tide_schema_update;

-- Local project test account: president / dsz524
-- Never overwrite an existing administrator password during repeat imports.
INSERT INTO admins (username, password_hash)
SELECT 'president', '$2y$10$Nfj2Uur2tB70AX52nd9xiuU4kiemSVMMOaqNy1SSYLxA.6v.apE/y'
WHERE NOT EXISTS (SELECT 1 FROM admins WHERE username = 'president');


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


CREATE TABLE IF NOT EXISTS order_review_tokens (
    order_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    window_started DATETIME NULL,
    attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (order_id),
    UNIQUE KEY uq_review_token_hash (token_hash),
    CONSTRAINT fk_review_token_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    food_id INT UNSIGNED NOT NULL,
    order_id BIGINT UNSIGNED NOT NULL,
    display_name VARCHAR(60) NOT NULL DEFAULT 'Anonymous Ocean Guest',
    rating TINYINT UNSIGNED NOT NULL,
    comment VARCHAR(500) NOT NULL DEFAULT '',
    status ENUM('published','hidden','deleted') NOT NULL DEFAULT 'published',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_review_order_food (order_id, food_id),
    KEY idx_review_public (food_id, status, created_at),
    KEY idx_review_status (status, created_at),
    CONSTRAINT fk_review_food FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE RESTRICT,
    CONSTRAINT fk_review_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
    CONSTRAINT ck_review_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS review_tags (
    review_id BIGINT UNSIGNED NOT NULL,
    tag VARCHAR(40) NOT NULL,
    PRIMARY KEY (review_id, tag),
    CONSTRAINT fk_review_tag FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Preserve existing rows on repeat imports, including later administrator edits.
START TRANSACTION;
INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '1', 'Taiwanese Crispy Fried Chicken Rice', 'Enjoy a delicious Taiwanese classic featuring golden, crispy fried chicken seasoned with savory spices. Served with fluffy rice, a fried egg, and fresh vegetables, this satisfying meal delivers the perfect combination of crunchy textures and rich flavors.', 'Main Dishes', '100.00', 'images/crispy-chicken-rice.jpg', 'A long day of classes calls for a crispy, satisfying meal!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 1);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '2', 'Japanese Cold Soba Noodles', 'Enjoy a refreshing Japanese classic featuring chilled buckwheat noodles topped with shredded seaweed. Served with a savory dipping sauce, wasabi, and fresh green onions, this light and flavorful dish is the perfect choice for a refreshing and satisfying meal.', 'Light Meals', '90.00', 'images/cold-soba.jpg', 'Need a refreshing break from studying? This light and cool dish is just what you need!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 2);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '3', 'Golden Baked Cheese Gratin', 'Indulge in a rich and creamy baked dish topped with a generous layer of melted cheese, baked to golden perfection. With its crispy, cheesy surface and smooth, creamy texture, every bite is warm, comforting, and full of delicious flavor.', 'Main Dishes', '110.00', 'images/cheese-gratin.jpg', 'Need some comfort while working on that assignment? Let this cheesy goodness brighten your day!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 3);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '4', 'Fresh Strawberry Cream Tart', 'Treat yourself to a delightful strawberry tart featuring a golden, crispy pastry crust filled with fluffy whipped cream and topped with fresh, juicy strawberries. Lightly dusted with powdered sugar, this sweet and refreshing dessert offers the perfect balance of fruity flavors and creamy textures.', 'Desserts', '80.00', 'images/strawberry-tart.jpg', 'Finished your exams or just need a little treat? You deserve something sweet!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 4);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '5', 'Japanese Udon Noodles', 'Savor the authentic taste of Japanese udon noodles, featuring thick, smooth strands with a delightfully chewy texture. Served on a traditional bamboo tray with a rich, savory dipping sauce, this dish highlights the natural flavor of udon and offers a simple yet satisfying Japanese dining experience.', 'Light Meals', '90.00', 'images/udon.jpg', 'Craving something simple and satisfying? Take a break with these chewy noodles!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 5);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '6', 'Hainanese Chicken Rice', 'Discover the irresistible flavors of Hainanese chicken rice, featuring tender, juicy chicken served with fragrant, flavorful rice. Accompanied by fresh cucumber and a savory egg, this classic Southeast Asian dish brings together delicate aromas, rich flavors, and a satisfying taste in every bite.', 'Main Dishes', '110.00', 'images/hainanese-chicken.jpg', 'Ordering with classmates? This classic meal is always a satisfying choice!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 6);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '7', 'Refreshing Kumquat Lemonade', 'Brighten your day with a refreshing blend of tangy kumquats and zesty lemons. Served over ice with fresh citrus slices, this vibrant drink delivers the perfect balance of sweet and sour flavors. Every sip is bursting with citrus freshness, making it an ideal choice to cool down and recharge.', 'Drinks', '65.00', 'images/kumquat-lemonade.jpg', 'Feeling sleepy during an afternoon study session? Take a sip and refresh your mind!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 7);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '8', 'Japanese Ramen', 'Dive into a comforting bowl of Japanese ramen, featuring tender noodles soaked in a rich, flavorful broth. Topped with savory slices of meat, a perfectly cooked egg, and crispy seaweed, this hearty dish delivers a delicious combination of bold flavors and satisfying textures in every bite.', 'Main Dishes', '120.00', 'images/ramen.jpg', 'Pulling an all-nighter? A warm bowl of ramen makes the perfect study companion!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 8);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '9', 'Colorful Ice Cream Delight', 'Treat yourself to a colorful ice cream delight featuring a beautiful blend of creamy flavors. Served with chewy mochi, sweet red beans, and silky grass jelly, this dessert brings together a variety of delightful textures. Every spoonful offers a playful mix of sweetness, creaminess, and traditional Taiwanese flavors.', 'Desserts', '65.00', 'images/ice-cream.jpg', 'Need a little happiness between classes? Treat yourself to a colorful scoop of sweetness!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 9);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '10', 'Basque Burnt Cheesecake', 'Indulge in the rich and creamy goodness of Basque burnt cheesecake, featuring a beautifully caramelized top and a soft, velvety center. Baked at high temperatures to create its signature golden-brown crust, this irresistible dessert offers a perfect balance of deep caramelized flavors and smooth, delicate sweetness.', 'Desserts', '80.00', 'images/basque-cheesecake.jpg', 'Made it through another busy week? Celebrate with a slice of creamy goodness!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 10);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '15', 'Black Tea Float', 'Refreshing iced black tea topped with creamy soft-serve ice cream. As the ice cream slowly melts, it creates a smooth blend of rich tea flavor and milky sweetness — a perfect treat for a relaxing study break.', 'Drinks', '70.00', 'images/uploads/350ea2d677104c821b708c056b623e1b.jpg', 'A little sweetness makes every study break better!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 15);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '16', 'Pepperoni Pizza', 'A classic pizza topped with savory pepperoni, melted cheese, and rich tomato sauce on a crispy, golden crust. Perfect for sharing with friends or satisfying your cravings after a long day of classes.', 'Main Dishes', '200.00', 'images/uploads/d7d18b8053cb83bb6244427517b02ad3.jpg', 'Group project night? Grab a slice and share the good vibes!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 16);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '17', 'Iced Matcha Latte', 'Rich, earthy matcha blended with creamy milk and topped with a delicate layer of milk foam. A refreshing balance of gentle bitterness and smooth sweetness, perfect for a quiet moment between classes.', 'Drinks', '70.00', 'images/uploads/11923dd667d96942fb6ded42b5cdfa87.jpg', 'Take a sip, slow down, and enjoy a moment of calm between classes.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 17);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '18', 'Iced Black Tea Latte', 'A smooth blend of aromatic black tea and creamy milk, topped with a silky layer of milk foam. Rich in tea flavor with a gentle sweetness, it''s a comforting drink to brighten your busy day.', 'Drinks', '60.00', 'images/uploads/88e5f20642c0d9a2e14dc1f88995b785.jpg', 'A creamy little pick-me-up for your busiest campus days!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 18);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '19', 'Japanese Fried Chicken (Karaage)', 'Golden, crispy Japanese-style fried chicken with a tender and juicy center, served with shredded cabbage and creamy mayonnaise. A savory and satisfying bite, perfect for sharing with friends or enjoying as an afternoon snack.', 'Light Meals', '60.00', 'images/uploads/76dd34ea3a7df62638e9a7636251a56c.jpg', 'Crunch away your study stress with every delicious bite!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 19);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '20', 'Egg Drop Soup', 'Silky ribbons of egg simmered in a savory broth with fresh green onions and shredded seaweed. Light yet flavorful, this comforting soup is a perfect addition to any meal.', 'Light Meals', '45.00', 'images/uploads/042b2647fa6560a45ce6e718c259143c.jpg', 'Warm up your day with a little bowl of comfort.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 20);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '21', 'Hong Kong-Style Shrimp and Scrambled Egg Rice', 'Juicy shrimp and silky scrambled eggs served over a bed of fluffy rice. Rich in savory flavor with a soft, creamy texture, this Hong Kong-style classic is a comforting and satisfying choice for lunch or dinner.', 'Main Dishes', '150.00', 'images/uploads/44d2bcb16a84190bfd137307ef1e34a6.jpg', 'Fuel up for your next class with this comforting favorite!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 21);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '22', 'Vietnamese Rice Noodle Soup (Pho)', 'Soft rice noodles served in a rich, aromatic broth with tender meat and fresh vegetables. Packed with savory flavors, this Vietnamese classic is a warm and satisfying meal for any time of the day.', 'Main Dishes', '100.00', 'images/uploads/11d648d50348612aa69fcc8025cec668.jpg', 'A warm bowl of goodness after a long day on campus.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 22);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '23', 'Japanese Rice Ball (Onigiri)', 'A Japanese-style rice ball with a golden, lightly torched topping, served with crispy seaweed. The combination of fluffy rice, rich savory flavors, and a hint of smokiness makes it a simple yet satisfying meal.', 'Light Meals', '50.00', 'images/uploads/c9151006a1d334410843263124c62787.jpg', 'Short on time between classes? Grab a little bite of happiness!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 23);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '24', 'Assorted Sushi Platter', 'A delicious selection of Japanese sushi featuring shrimp, seared salmon, and savory meat over seasoned rice. Enjoy a variety of flavors and textures in every bite, perfect for sharing with friends or treating yourself.', 'Main Dishes', '45.00', 'images/uploads/d3d0da00d20553588d03c2fe7a3787fc.jpg', 'Make your lunch break a little more exciting, one bite at a time!', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 24);

COMMIT;
