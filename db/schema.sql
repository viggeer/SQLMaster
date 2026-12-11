-- SQLMASTER_STATEMENT
CREATE DATABASE IF NOT EXISTS `sqlmaster`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  `is_blocked` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `last_login_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`topics` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(100) NOT NULL,
  `description` TEXT NOT NULL,
  `order_index` INT NOT NULL,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`datasets` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(30) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `description` TEXT NOT NULL,
  `init_script` MEDIUMTEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_datasets_code` (`code`),
  CONSTRAINT `chk_datasets_code` CHECK (`code` REGEXP '^[a-z][a-z0-9_]{1,29}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`theory_materials` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `topic_id` INT UNSIGNED NOT NULL,
  `dataset_id` INT UNSIGNED NULL,
  `title` VARCHAR(200) NOT NULL,
  `content` TEXT NOT NULL,
  `order_index` INT NOT NULL,
  `is_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_theory_materials_topic_order` (`topic_id`, `order_index`),
  KEY `idx_theory_materials_dataset` (`dataset_id`),
  CONSTRAINT `fk_theory_materials_topic`
    FOREIGN KEY (`topic_id`) REFERENCES `sqlmaster`.`topics` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_theory_materials_dataset`
    FOREIGN KEY (`dataset_id`) REFERENCES `sqlmaster`.`datasets` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`tasks` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `topic_id` INT UNSIGNED NOT NULL,
  `dataset_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `difficulty` ENUM('beginner', 'intermediate', 'advanced') NOT NULL,
  `reference_query` TEXT NOT NULL,
  `is_order_significant` TINYINT(1) NOT NULL DEFAULT 0,
  `order_index` INT NOT NULL,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tasks_topic_order` (`topic_id`, `order_index`),
  KEY `idx_tasks_dataset` (`dataset_id`),
  KEY `idx_tasks_difficulty` (`difficulty`),
  CONSTRAINT `fk_tasks_topic`
    FOREIGN KEY (`topic_id`) REFERENCES `sqlmaster`.`topics` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_tasks_dataset`
    FOREIGN KEY (`dataset_id`) REFERENCES `sqlmaster`.`datasets` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`task_hints` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `task_id` INT UNSIGNED NOT NULL,
  `step` TINYINT UNSIGNED NOT NULL,
  `content` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_task_hints_task_step` (`task_id`, `step`),
  CONSTRAINT `chk_task_hints_step` CHECK (`step` BETWEEN 1 AND 3),
  CONSTRAINT `fk_task_hints_task`
    FOREIGN KEY (`task_id`) REFERENCES `sqlmaster`.`tasks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`submissions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `task_id` INT UNSIGNED NOT NULL,
  `code` TEXT NOT NULL,
  `status` ENUM('correct', 'incorrect', 'error') NOT NULL,
  `feedback` TEXT NULL,
  `execution_time_ms` INT UNSIGNED NULL,
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_submissions_user_submitted` (`user_id`, `submitted_at`),
  KEY `idx_submissions_task` (`task_id`),
  KEY `idx_submissions_user_task_status` (`user_id`, `task_id`, `status`),
  CONSTRAINT `fk_submissions_user`
    FOREIGN KEY (`user_id`) REFERENCES `sqlmaster`.`users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_submissions_task`
    FOREIGN KEY (`task_id`) REFERENCES `sqlmaster`.`tasks` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SQLMASTER_STATEMENT
CREATE TABLE IF NOT EXISTS `sqlmaster`.`sandboxes` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `dataset_id` INT UNSIGNED NOT NULL,
  `schema_name` VARCHAR(64) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sandboxes_user_dataset` (`user_id`, `dataset_id`),
  UNIQUE KEY `uq_sandboxes_schema_name` (`schema_name`),
  CONSTRAINT `fk_sandboxes_user`
    FOREIGN KEY (`user_id`) REFERENCES `sqlmaster`.`users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sandboxes_dataset`
    FOREIGN KEY (`dataset_id`) REFERENCES `sqlmaster`.`datasets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
