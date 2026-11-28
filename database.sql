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
SELECT '1', 'Taiwanese Crispy Fried Chicken Rice', 'Crispy spiced chicken with fluffy rice, a fried egg, and fresh vegetables, bringing savory flavor and crunch to every bite.', 'Main Dishes', '100.00', 'images/crispy-chicken-rice.jpg', 'Refuel after class with a crispy favorite.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 1);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '2', 'Japanese Cold Soba Noodles', 'Chilled buckwheat noodles with seaweed, green onions, wasabi, and savory dipping sauce for a light, refreshing Japanese meal.', 'Light Meals', '90.00', 'images/cold-soba.jpg', 'Cool down between study sessions.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 2);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '3', 'Golden Baked Cheese Gratin', 'Creamy gratin baked beneath a golden cheese crust, pairing a crisp topping with a smooth, rich center.', 'Main Dishes', '110.00', 'images/cheese-gratin.jpg', 'Cheesy comfort for your next assignment break.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 3);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '4', 'Fresh Strawberry Cream Tart', 'Crisp pastry filled with whipped cream and fresh strawberries, finished with powdered sugar for a fruity, creamy dessert.', 'Desserts', '80.00', 'images/strawberry-tart.jpg', 'Exams done? Celebrate with something sweet.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 4);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '5', 'Japanese Udon Noodles', 'Thick, chewy udon noodles served on a bamboo tray with savory dipping sauce, highlighting their simple flavor and smooth texture.', 'Light Meals', '90.00', 'images/udon.jpg', 'Take a study break with chewy noodles.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 5);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '6', 'Hainanese Chicken Rice', 'Tender chicken with fragrant rice, fresh cucumber, and a savory egg, offering the delicate flavors of a Southeast Asian classic.', 'Main Dishes', '110.00', 'images/hainanese-chicken.jpg', 'An easy lunch pick for your study group.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 6);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '7', 'Refreshing Kumquat Lemonade', 'Iced kumquat lemonade with fresh citrus slices, balancing tangy fruit and gentle sweetness for a bright, refreshing drink.', 'Drinks', '65.00', 'images/kumquat-lemonade.jpg', 'Refresh your afternoon study session.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 7);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '8', 'Japanese Ramen', 'Japanese noodles in rich broth with savory meat, egg, and seaweed, bringing bold flavor and comforting warmth to every bowl.', 'Main Dishes', '120.00', 'images/ramen.jpg', 'Keep your late study night warm.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 8);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '9', 'Colorful Ice Cream Delight', 'Creamy ice cream with chewy mochi, sweet red beans, and silky grass jelly, combining playful textures and traditional Taiwanese flavors.', 'Desserts', '65.00', 'images/ice-cream.jpg', 'A sweet little break between classes.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 9);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '10', 'Basque Burnt Cheesecake', 'Creamy Basque cheesecake with a caramelized crust and soft center, balancing toasted sugar flavors with smooth, delicate sweetness.', 'Desserts', '80.00', 'images/basque-cheesecake.jpg', 'Celebrate the week with a creamy slice.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 10);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '15', 'Black Tea Float', 'Iced black tea topped with creamy soft serve, blending fragrant tea and milky sweetness as the ice cream melts.', 'Drinks', '70.00', 'images/uploads/350ea2d677104c821b708c056b623e1b.jpg', 'Make your study break a little sweeter.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 15);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '16', 'Pepperoni Pizza', 'Crisp pizza crust layered with tomato sauce, melted cheese, and savory pepperoni, ready to share with your favorite people.', 'Main Dishes', '200.00', 'images/uploads/d7d18b8053cb83bb6244427517b02ad3.jpg', 'Share a slice on group project night.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 16);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '17', 'Iced Matcha Latte', 'Earthy matcha blended with creamy milk and light milk foam, balancing gentle bitterness and smooth sweetness in every chilled sip.', 'Drinks', '70.00', 'images/uploads/11923dd667d96942fb6ded42b5cdfa87.jpg', 'Find a calm moment between classes.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 17);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '18', 'Iced Black Tea Latte', 'Aromatic black tea blended with creamy milk and silky foam, with rich tea flavor and gentle sweetness served over ice.', 'Drinks', '60.00', 'images/uploads/88e5f20642c0d9a2e14dc1f88995b785.jpg', 'A creamy boost for busy campus days.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 18);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '19', 'Japanese Fried Chicken (Karaage)', 'Crispy Japanese fried chicken with a juicy center, served with shredded cabbage and creamy mayonnaise for a savory snack.', 'Light Meals', '60.00', 'images/uploads/76dd34ea3a7df62638e9a7636251a56c.jpg', 'Crunch through your next study break.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 19);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '20', 'Egg Donburi', 'Soft, fluffy eggs simmered in a savory Japanese-style sauce, served over warm steamed rice for a simple yet satisfying meal.', 'Light Meals', '70.00', 'images/uploads/042b2647fa6560a45ce6e718c259143c.jpg', 'A comforting bowl to brighten your busy day.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 20);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '21', 'Hong Kong-Style Shrimp and Scrambled Egg Rice', 'Juicy shrimp and silky scrambled eggs over fluffy rice, combining savory flavor and tender textures in a Hong Kong classic.', 'Main Dishes', '150.00', 'images/uploads/44d2bcb16a84190bfd137307ef1e34a6.jpg', 'Fuel up before your next class.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 21);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '22', 'Vietnamese Rice Noodle Soup (Pho)', 'Soft rice noodles in aromatic broth with tender meat and fresh vegetables, bringing comforting warmth and rich Vietnamese flavors.', 'Main Dishes', '100.00', 'images/uploads/11d648d50348612aa69fcc8025cec668.jpg', 'Warm up after a long campus day.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 22);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '23', 'Japanese Rice Ball (Onigiri)', 'Japanese rice shaped with a lightly torched topping and crispy seaweed, combining fluffy grains, savory flavor, and a smoky finish.', 'Light Meals', '50.00', 'images/uploads/c9151006a1d334410843263124c62787.jpg', 'A quick bite before your next class.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 23);

INSERT INTO foods (id, name, description, category, price, image_path, note, deleted_at)
SELECT '24', 'Assorted Sushi Platter', 'Japanese sushi with shrimp, seared salmon, and savory meat over seasoned rice, offering varied flavors and textures for sharing.', 'Main Dishes', '45.00', 'images/uploads/d3d0da00d20553588d03c2fe7a3787fc.jpg', 'Make your lunch break a little more exciting.', NULL
WHERE NOT EXISTS (SELECT 1 FROM foods WHERE id = 24);

-- Refresh only the descriptions and student notes of the twenty current dishes.
-- Names, IDs, images, prices, categories and availability are preserved.
UPDATE foods SET description='Crispy spiced chicken with fluffy rice, a fried egg, and fresh vegetables, bringing savory flavor and crunch to every bite.', note='Refuel after class with a crispy favorite.' WHERE id=1 AND name='Taiwanese Crispy Fried Chicken Rice';
UPDATE foods SET description='Chilled buckwheat noodles with seaweed, green onions, wasabi, and savory dipping sauce for a light, refreshing Japanese meal.', note='Cool down between study sessions.' WHERE id=2 AND name='Japanese Cold Soba Noodles';
UPDATE foods SET description='Creamy gratin baked beneath a golden cheese crust, pairing a crisp topping with a smooth, rich center.', note='Cheesy comfort for your next assignment break.' WHERE id=3 AND name='Golden Baked Cheese Gratin';
UPDATE foods SET description='Crisp pastry filled with whipped cream and fresh strawberries, finished with powdered sugar for a fruity, creamy dessert.', note='Exams done? Celebrate with something sweet.' WHERE id=4 AND name='Fresh Strawberry Cream Tart';
UPDATE foods SET description='Thick, chewy udon noodles served on a bamboo tray with savory dipping sauce, highlighting their simple flavor and smooth texture.', note='Take a study break with chewy noodles.' WHERE id=5 AND name='Japanese Udon Noodles';
UPDATE foods SET description='Tender chicken with fragrant rice, fresh cucumber, and a savory egg, offering the delicate flavors of a Southeast Asian classic.', note='An easy lunch pick for your study group.' WHERE id=6 AND name='Hainanese Chicken Rice';
UPDATE foods SET description='Iced kumquat lemonade with fresh citrus slices, balancing tangy fruit and gentle sweetness for a bright, refreshing drink.', note='Refresh your afternoon study session.' WHERE id=7 AND name='Refreshing Kumquat Lemonade';
UPDATE foods SET description='Japanese noodles in rich broth with savory meat, egg, and seaweed, bringing bold flavor and comforting warmth to every bowl.', note='Keep your late study night warm.' WHERE id=8 AND name='Japanese Ramen';
UPDATE foods SET description='Creamy ice cream with chewy mochi, sweet red beans, and silky grass jelly, combining playful textures and traditional Taiwanese flavors.', note='A sweet little break between classes.' WHERE id=9 AND name='Colorful Ice Cream Delight';
UPDATE foods SET description='Creamy Basque cheesecake with a caramelized crust and soft center, balancing toasted sugar flavors with smooth, delicate sweetness.', note='Celebrate the week with a creamy slice.' WHERE id=10 AND name='Basque Burnt Cheesecake';
UPDATE foods SET description='Iced black tea topped with creamy soft serve, blending fragrant tea and milky sweetness as the ice cream melts.', note='Make your study break a little sweeter.' WHERE id=15 AND name='Black Tea Float';
UPDATE foods SET description='Crisp pizza crust layered with tomato sauce, melted cheese, and savory pepperoni, ready to share with your favorite people.', note='Share a slice on group project night.' WHERE id=16 AND name='Pepperoni Pizza';
UPDATE foods SET description='Earthy matcha blended with creamy milk and light milk foam, balancing gentle bitterness and smooth sweetness in every chilled sip.', note='Find a calm moment between classes.' WHERE id=17 AND name='Iced Matcha Latte';
UPDATE foods SET description='Aromatic black tea blended with creamy milk and silky foam, with rich tea flavor and gentle sweetness served over ice.', note='A creamy boost for busy campus days.' WHERE id=18 AND name='Iced Black Tea Latte';
UPDATE foods SET description='Crispy Japanese fried chicken with a juicy center, served with shredded cabbage and creamy mayonnaise for a savory snack.', note='Crunch through your next study break.' WHERE id=19 AND name='Japanese Fried Chicken (Karaage)';
UPDATE foods SET name='Egg Donburi', description='Soft, fluffy eggs simmered in a savory Japanese-style sauce, served over warm steamed rice for a simple yet satisfying meal.', note='A comforting bowl to brighten your busy day.' WHERE id=20 AND name IN ('Egg Drop Soup', 'Egg Donburi');
UPDATE foods SET description='Juicy shrimp and silky scrambled eggs over fluffy rice, combining savory flavor and tender textures in a Hong Kong classic.', note='Fuel up before your next class.' WHERE id=21 AND name='Hong Kong-Style Shrimp and Scrambled Egg Rice';
UPDATE foods SET description='Soft rice noodles in aromatic broth with tender meat and fresh vegetables, bringing comforting warmth and rich Vietnamese flavors.', note='Warm up after a long campus day.' WHERE id=22 AND name='Vietnamese Rice Noodle Soup (Pho)';
UPDATE foods SET description='Japanese rice shaped with a lightly torched topping and crispy seaweed, combining fluffy grains, savory flavor, and a smoky finish.', note='A quick bite before your next class.' WHERE id=23 AND name='Japanese Rice Ball (Onigiri)';
UPDATE foods SET description='Japanese sushi with shrimp, seared salmon, and savory meat over seasoned rice, offering varied flavors and textures for sharing.', note='Make your lunch break a little more exciting.' WHERE id=24 AND name='Assorted Sushi Platter';
COMMIT;
