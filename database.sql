-- Tệp khởi tạo Cơ sở dữ liệu MySQL cho Hệ thống Quản lý Công việc
-- Tên cơ sở dữ liệu mặc định: task_management

CREATE DATABASE IF NOT EXISTS task_management DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE task_management;

-- 1. Bảng lưu trữ danh sách công việc
CREATE TABLE IF NOT EXISTS tasks (
    stt INT AUTO_INCREMENT PRIMARY KEY,
    taskName VARCHAR(255) NOT NULL,
    description TEXT,
    status ENUM('Đang thực hiện', 'Hoàn thành', 'Quá hạn') NOT NULL DEFAULT 'Đang thực hiện',
    priority ENUM('Khẩn', 'Thường') NOT NULL DEFAULT 'Thường',
    startDate DATE,
    dueDate DATE,
    lead VARCHAR(100) NOT NULL,            -- Người chủ trì
    collaborators TEXT,                    -- Danh sách người phối hợp (lưu dưới dạng chuỗi JSON của mảng tên)
    notes TEXT,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Bảng lưu trữ cấu hình hệ thống & thông tin tài khoản admin
CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    adminPasswordHash VARCHAR(255) NOT NULL, -- Mật khẩu băm (mã hóa bcrypt) của admin
    adminEmail VARCHAR(100) NOT NULL,        -- Email của admin để nhận thông báo nhắc nhở
    reminderDaysBefore INT DEFAULT 3,        -- Gửi cảnh báo trước hạn bao nhiêu ngày
    smtpHost VARCHAR(100),
    smtpPort INT DEFAULT 587,
    smtpUser VARCHAR(100),
    smtpPass VARCHAR(255),
    smtpSecure TINYINT(1) DEFAULT 0          -- 1 = Sử dụng SSL/TLS, 0 = STARTTLS hoặc không mã hóa
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Khởi tạo tài khoản Quản trị viên mặc định
-- Mật khẩu mặc định là: admin123
-- Admin có thể đổi mật khẩu này sau trong phần Cài đặt của hệ thống.
INSERT INTO settings (adminPasswordHash, adminEmail, reminderDaysBefore)
SELECT '$2a$10$6EuSRdQHmF/UW.RRPqyPcOM4dxRiVtKuRMolfiiskqrkJIvK3IW8i', 'admin@example.com', 3
FROM dual
WHERE NOT EXISTS (SELECT 1 FROM settings);
