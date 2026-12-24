-- AgriHub database schema (MySQL 8.0+ or MariaDB 10.6+)
--
--   mysql -u root -p -e "CREATE DATABASE agrihub_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
--   mysql -u root -p agrihub_db < database/schema.sql
--   mysql -u root -p agrihub_db < database/seed_demo_data.sql   (sample records, optional)
--
-- Every price is in Bangladeshi taka. Running this file again changes nothing: it never drops a table.
-- A database made from an older copy of this file has different columns; create a new one instead.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `role` ENUM('admin', 'farmer', 'supplier', 'buyer') NOT NULL DEFAULT 'buyer',
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `phone` VARCHAR(25) DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `business_name` VARCHAR(150) DEFAULT NULL COMMENT 'Farm, company or shop name',
  `tax_or_nid_no` VARCHAR(80) DEFAULT NULL COMMENT 'Trade licence or national ID number',
  `address` TEXT DEFAULT NULL,
  `is_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL UNIQUE,
  `slug` VARCHAR(120) NOT NULL UNIQUE,
  `description` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per harvest lot.
CREATE TABLE IF NOT EXISTS `products` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `farmer_id` INT UNSIGNED NOT NULL,
  `category_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `batch_number` VARCHAR(60) NOT NULL UNIQUE,
  `harvest_date` DATE DEFAULT NULL,
  `expiry_date` DATE DEFAULT NULL,
  `unit_price` DECIMAL(10,2) NOT NULL COMMENT 'Taka per unit',
  `unit_type` ENUM('kg', 'ton', 'bag', 'crate', 'liter', 'box') NOT NULL DEFAULT 'kg',
  `quantity_available` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `storage_temp_celsius` DECIMAL(4,1) DEFAULT NULL,
  `is_organic` TINYINT(1) NOT NULL DEFAULT 0,
  `image_url` MEDIUMTEXT DEFAULT NULL COMMENT 'https link, site path, or an inline png/jpeg/webp',
  `status` ENUM('active', 'low_stock', 'out_of_stock', 'archived') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_products_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_products_stock` CHECK (`quantity_available` >= 0),
  CONSTRAINT `chk_products_price` CHECK (`unit_price` >= 0),
  INDEX `idx_products_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- total_amount = subtotal - discount_amount + shipping_fee + tax_amount (helpers/pricing.php)
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `order_number` VARCHAR(50) NOT NULL UNIQUE,
  `invoice_number` VARCHAR(50) DEFAULT NULL UNIQUE,
  `buyer_id` INT UNSIGNED NOT NULL,
  `contact_name` VARCHAR(150) DEFAULT NULL,
  `contact_phone` VARCHAR(25) DEFAULT NULL,
  `delivery_zone` ENUM('dhaka', 'regional') NOT NULL DEFAULT 'dhaka',
  `subtotal` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `coupon_code` VARCHAR(30) DEFAULT NULL,
  `shipping_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payment_method` ENUM('bkash_nagad', 'bank_escrow', 'cod') NOT NULL DEFAULT 'cod',
  `payment_status` ENUM('pending', 'escrow_held', 'paid', 'refunded') NOT NULL DEFAULT 'pending',
  `order_status` ENUM('placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled') NOT NULL DEFAULT 'placed',
  `delivery_address` TEXT NOT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_orders_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  INDEX `idx_orders_status` (`order_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `order_id` INT UNSIGNED NOT NULL,
  `product_id` INT UNSIGNED NOT NULL,
  `quantity` DECIMAL(10,2) NOT NULL,
  `unit_price` DECIMAL(10,2) NOT NULL COMMENT 'Price when the order was placed',
  `subtotal` DECIMAL(12,2) NOT NULL,
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `logistics_shipments` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `tracking_code` VARCHAR(60) NOT NULL UNIQUE,
  `order_id` INT UNSIGNED NOT NULL UNIQUE,
  `supplier_id` INT UNSIGNED NOT NULL,
  `vehicle_number` VARCHAR(40) DEFAULT NULL,
  `driver_name` VARCHAR(100) DEFAULT NULL,
  `driver_phone` VARCHAR(25) DEFAULT NULL,
  `temperature_celsius` DECIMAL(4,1) DEFAULT NULL COMMENT 'Latest reading',
  `target_temp_celsius` DECIMAL(4,1) DEFAULT NULL,
  `origin_hub` VARCHAR(150) NOT NULL,
  `destination_hub` VARCHAR(150) NOT NULL,
  `status` ENUM('assigned', 'dispatched', 'in_transit', 'customs_inspection', 'arrived', 'delivered', 'delayed') NOT NULL DEFAULT 'assigned',
  `dispatched_at` DATETIME DEFAULT NULL,
  `estimated_delivery` DATETIME DEFAULT NULL,
  `delivered_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_shipments_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_shipments_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  INDEX `idx_shipments_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shipment_checkpoints` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `shipment_id` INT UNSIGNED NOT NULL,
  `recorded_at` DATETIME NOT NULL,
  `location` VARCHAR(150) NOT NULL,
  `note` VARCHAR(255) DEFAULT NULL,
  `temperature_celsius` DECIMAL(4,1) DEFAULT NULL,
  CONSTRAINT `fk_checkpoints_shipment` FOREIGN KEY (`shipment_id`) REFERENCES `logistics_shipments` (`id`) ON DELETE CASCADE,
  INDEX `idx_checkpoints_time` (`shipment_id`, `recorded_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `warehouses` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `code` VARCHAR(40) NOT NULL UNIQUE,
  `name` VARCHAR(150) NOT NULL,
  `region` VARCHAR(100) NOT NULL,
  `address` TEXT NOT NULL,
  `capacity_tons` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `occupied_tons` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `temp_range_celsius` VARCHAR(40) NOT NULL,
  `manager_name` VARCHAR(120) DEFAULT NULL,
  `status` ENUM('operational', 'near_capacity', 'maintenance') NOT NULL DEFAULT 'operational',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Messages from the contact page (src/lib/inquiries.ts).
CREATE TABLE IF NOT EXISTS `inquiries` (
  `id` CHAR(36) PRIMARY KEY,
  `reference` VARCHAR(40) NOT NULL UNIQUE,
  `name` VARCHAR(120) NOT NULL,
  `organization` VARCHAR(150) NOT NULL DEFAULT '',
  `email` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(25) NOT NULL DEFAULT '',
  `role` ENUM('farmer', 'buyer', 'supplier', 'other') NOT NULL DEFAULT 'other',
  `message` TEXT NOT NULL,
  `status` ENUM('new', 'in_progress', 'closed') NOT NULL DEFAULT 'new',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_inquiries_status` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `action` VARCHAR(80) NOT NULL,
  `ip_address` VARCHAR(45) NOT NULL,
  `user_agent` VARCHAR(255) DEFAULT NULL,
  `details` JSON DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  INDEX `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Counters for sign-in, registration, reset and contact limits.
CREATE TABLE IF NOT EXISTS `rate_limits` (
  `bucket` CHAR(64) PRIMARY KEY,
  `hits` INT UNSIGNED NOT NULL DEFAULT 1,
  `window_started_at` DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Replies to requests sent with X-Idempotency-Key, so a retry never writes twice.
CREATE TABLE IF NOT EXISTS `idempotency_keys` (
  `user_id` INT UNSIGNED NOT NULL,
  `idempotency_key` VARCHAR(120) NOT NULL,
  `endpoint` VARCHAR(160) NOT NULL,
  `status_code` SMALLINT UNSIGNED DEFAULT NULL COMMENT 'NULL while the first request is running',
  `response` MEDIUMTEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`, `idempotency_key`),
  CONSTRAINT `fk_idempotency_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  INDEX `idx_idempotency_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
