-- Выполнить один раз под root:  mysql -u root -p < setup.sql
CREATE DATABASE IF NOT EXISTS bbmo_01_23 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'student'@'localhost' IDENTIFIED BY 'ChangeMe123!';
GRANT ALL PRIVILEGES ON bbmo_01_23.* TO 'student'@'localhost';
FLUSH PRIVILEGES;
