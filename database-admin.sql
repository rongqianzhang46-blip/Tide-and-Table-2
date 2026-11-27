-- Run after the existing Phase II foods migration.
USE tide_and_table;
SET NAMES utf8mb4;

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
