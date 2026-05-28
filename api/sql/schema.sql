CREATE TABLE IF NOT EXISTS admins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS brands (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  image_url VARCHAR(500) DEFAULT NULL,
  sort_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_brands_active (is_active),
  INDEX idx_brands_sort (sort_order)
);

CREATE TABLE IF NOT EXISTS device_models (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  brand_id INT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  sort_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_device_models_brand_slug (brand_id, slug),
  INDEX idx_device_models_brand (brand_id),
  INDEX idx_device_models_active (is_active),
  CONSTRAINT fk_device_models_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  image_url VARCHAR(500) DEFAULT NULL,
  sort_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  show_on_header TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_categories_parent (parent_id),
  INDEX idx_categories_active (is_active),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cover_categories (
  cover_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (cover_id, category_id),
  INDEX idx_cover_categories_category (category_id),
  CONSTRAINT fk_cover_categories_cover FOREIGN KEY (cover_id) REFERENCES covers(id) ON DELETE CASCADE,
  CONSTRAINT fk_cover_categories_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS covers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id INT UNSIGNED NULL,
  device_model_id INT UNSIGNED NULL,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  brand VARCHAR(80) DEFAULT NULL,
  model VARCHAR(120) NOT NULL,
  description TEXT,
  product_template_id INT UNSIGNED NULL,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0,
  sale_price DECIMAL(10, 2) DEFAULT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  stock INT UNSIGNED DEFAULT 0,
  applies_all_models TINYINT(1) DEFAULT 0,
  is_cover TINYINT(1) NOT NULL DEFAULT 1,
  is_featured TINYINT(1) DEFAULT 0,
  is_trending TINYINT(1) DEFAULT 0,
  is_bestseller TINYINT(1) DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_covers_active (is_active),
  INDEX idx_covers_all_models (applies_all_models),
  INDEX idx_covers_featured (is_featured),
  INDEX idx_covers_trending (is_trending),
  INDEX idx_covers_bestseller (is_bestseller),
  INDEX idx_covers_category (category_id),
  INDEX idx_covers_model (model),
  INDEX idx_covers_device_model (device_model_id),
  INDEX idx_covers_template (product_template_id),
  CONSTRAINT fk_covers_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_covers_device_model FOREIGN KEY (device_model_id) REFERENCES device_models(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS cover_device_models (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cover_id INT UNSIGNED NOT NULL,
  device_model_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cover_device_model (cover_id, device_model_id),
  INDEX idx_cover_device_models_cover (cover_id),
  INDEX idx_cover_device_models_model (device_model_id),
  CONSTRAINT fk_cover_device_models_cover FOREIGN KEY (cover_id) REFERENCES covers(id) ON DELETE CASCADE,
  CONSTRAINT fk_cover_device_models_model FOREIGN KEY (device_model_id) REFERENCES device_models(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cover_images (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cover_id INT UNSIGNED NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cover_images_cover (cover_id),
  INDEX idx_cover_images_sort (sort_order),
  CONSTRAINT fk_cover_images_cover FOREIGN KEY (cover_id) REFERENCES covers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS product_templates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  description_html MEDIUMTEXT NOT NULL,
  faq_json JSON DEFAULT NULL,
  benefits_json JSON DEFAULT NULL,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_product_templates_active (is_active)
);

CREATE TABLE IF NOT EXISTS product_reels (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cover_id INT UNSIGNED NOT NULL,
  video_url VARCHAR(500) NOT NULL,
  sort_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_product_reels_cover (cover_id),
  INDEX idx_product_reels_sort (sort_order),
  CONSTRAINT fk_product_reels_cover FOREIGN KEY (cover_id) REFERENCES covers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS files (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  url VARCHAR(500) NOT NULL,
  directory VARCHAR(255) NOT NULL,
  file_name VARCHAR(255) DEFAULT NULL,
  mime_type VARCHAR(100) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_files_directory (directory)
);

CREATE TABLE IF NOT EXISTS policies (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(140) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  content_html MEDIUMTEXT NOT NULL,
  sort_order INT DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_policies_slug (slug),
  INDEX idx_policies_sort (sort_order)
);

CREATE TABLE IF NOT EXISTS shorts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) DEFAULT NULL,
  video_url VARCHAR(500) NOT NULL,
  redirect_url VARCHAR(500) NOT NULL,
  thumbnail_url VARCHAR(500) DEFAULT NULL,
  likes_count INT UNSIGNED DEFAULT 0,
  views_count INT UNSIGNED DEFAULT 0,
  sort_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_shorts_active (is_active),
  INDEX idx_shorts_sort (sort_order)
);

CREATE TABLE IF NOT EXISTS short_likes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  short_id INT UNSIGNED NOT NULL,
  visitor_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_short_likes (short_id, visitor_id),
  CONSTRAINT fk_short_likes_short FOREIGN KEY (short_id) REFERENCES shorts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS hero_banners (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  image_url VARCHAR(500) NOT NULL,
  redirect_url VARCHAR(500) NOT NULL,
  sort_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_hero_banners_active (is_active),
  INDEX idx_hero_banners_sort (sort_order)
);

CREATE TABLE IF NOT EXISTS short_views (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  short_id INT UNSIGNED NOT NULL,
  visitor_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_short_views (short_id, visitor_id),
  CONSTRAINT fk_short_views_short FOREIGN KEY (short_id) REFERENCES shorts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS general_settings (
  id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
  store_name VARCHAR(200) NOT NULL DEFAULT 'COVER',
  logo_url VARCHAR(500) DEFAULT NULL,
  email VARCHAR(180) DEFAULT NULL,
  mobile VARCHAR(30) DEFAULT NULL,
  address TEXT,
  tagline VARCHAR(300) DEFAULT NULL,
  footer_text VARCHAR(500) DEFAULT NULL,
  primary_color VARCHAR(20) DEFAULT '#111111',
  marquee_tags JSON DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
