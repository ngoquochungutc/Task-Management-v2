-- TẬP LỆNH KHỞI TẠO CƠ SỞ DỮ LIỆU POSTGRESQL (SUPABASE)
-- Hệ thống Quản lý Công việc - Phòng KHTH Bệnh viện Sản Nhi Quảng Ninh

-- 1. Tạo bảng công việc (tasks)
CREATE TABLE IF NOT EXISTS tasks (
    stt SERIAL PRIMARY KEY,
    "taskName" VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'Đang thực hiện' CHECK (status IN ('Đang thực hiện', 'Hoàn thành', 'Quá hạn')),
    priority VARCHAR(50) NOT NULL DEFAULT 'Thường' CHECK (priority IN ('Khẩn', 'Thường')),
    "startDate" DATE,
    "dueDate" DATE,
    lead VARCHAR(100) NOT NULL,
    collaborators TEXT,
    notes TEXT,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tạo bảng cấu hình hệ thống (settings)
CREATE TABLE IF NOT EXISTS settings (
    id SERIAL PRIMARY KEY,
    "adminPasswordHash" VARCHAR(255) NOT NULL,
    "adminEmail" VARCHAR(100) NOT NULL,
    "reminderDaysBefore" INT DEFAULT 3,
    "smtpHost" VARCHAR(100),
    "smtpPort" INT DEFAULT 587,
    "smtpUser" VARCHAR(100),
    "smtpPass" VARCHAR(255),
    "smtpSecure" BOOLEAN DEFAULT FALSE
);

-- 3. Khởi tạo tài khoản quản trị mặc định (Mật khẩu: admin123)
-- Sử dụng mệnh đề INSERT ... SELECT để tránh ghi đè dữ liệu nếu đã tồn tại bản ghi.
INSERT INTO settings ("adminPasswordHash", "adminEmail", "reminderDaysBefore")
SELECT '$2a$10$6EuSRdQHmF/UW.RRPqyPcOM4dxRiVtKuRMolfiiskqrkJIvK3IW8i', 'admin@example.com', 3
WHERE NOT EXISTS (SELECT 1 FROM settings);
