const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8000;
const JWT_SECRET = process.env.JWT_SECRET || 'default_secret_74d8ef27_6fbf_4610_89f0_f7fbe4551fe5';

// Khởi tạo PostgreSQL Connection Pool (Tương thích Supabase)
const pool = new Pool({
    connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
    ssl: {
        rejectUnauthorized: false // Bắt buộc cho các kết nối SSL đám mây của Supabase
    }
});

// Khởi tạo cơ sở dữ liệu Postgres (Tạo bảng và dữ liệu mẫu nếu chưa có)
async function initDatabase() {
    let client;
    try {
        client = await pool.connect();
        console.log('Kết nối thành công tới database PostgreSQL!');

        // 1. Tạo bảng tasks
        await client.query(`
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
        `);

        // 2. Tạo bảng settings
        await client.query(`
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
        `);

        // 3. Khởi tạo tài khoản quản trị mặc định (Mật khẩu: admin123)
        const res = await client.query('SELECT 1 FROM settings LIMIT 1');
        if (res.rowCount === 0) {
            const defaultHash = '$2a$10$6EuSRdQHmF/UW.RRPqyPcOM4dxRiVtKuRMolfiiskqrkJIvK3IW8i';
            await client.query(`
                INSERT INTO settings ("adminPasswordHash", "adminEmail", "reminderDaysBefore") 
                VALUES ($1, $2, $3);
            `, [defaultHash, 'admin@example.com', 3]);
            console.log('Khởi tạo tài khoản quản trị mặc định thành công! (Mật khẩu: admin123)');
        }
    } catch (err) {
        console.error('Lỗi khởi tạo cơ sở dữ liệu PostgreSQL:', err.message);
    } finally {
        if (client) client.release();
    }
}

// Chạy tự động khởi tạo cơ sở dữ liệu
initDatabase();

// Middleware xác thực Token JWT
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: 'Chưa đăng nhập quản trị' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Phiên làm việc hết hạn hoặc không hợp lệ' });
        req.user = user;
        next();
    });
}

// --- CÁC API VỀ TÀI KHOẢN & XÁC THỰC ---

// Đăng nhập
app.post('/api/auth/login', async (req, res) => {
    const { password } = req.body;
    if (!password) return res.status(400).json({ error: 'Mật khẩu không được để trống' });

    try {
        const { rows } = await pool.query('SELECT "adminPasswordHash" FROM settings LIMIT 1');
        if (rows.length === 0) {
            return res.status(500).json({ error: 'Không tìm thấy cấu hình hệ thống' });
        }

        const isMatch = await bcrypt.compare(password, rows[0].adminPasswordHash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Mật khẩu quản trị không đúng' });
        }

        const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Kiểm tra phiên đăng nhập
app.get('/api/auth/check', authenticateToken, (req, res) => {
    res.json({ success: true, user: req.user });
});

// --- CÁC API VỀ CÔNG VIỆC (CRUD TASKS) ---

// Lấy toàn bộ danh sách công việc (Công khai)
app.get('/api/tasks', async (req, res) => {
    try {
        const todayStr = new Date().toISOString().substring(0, 10);
        // Tự động chuyển trạng thái "Quá hạn" cho các việc chưa hoàn thành và đã qua ngày hết hạn
        await pool.query(
            "UPDATE tasks SET status = 'Quá hạn' WHERE \"dueDate\" < $1 AND status = 'Đang thực hiện'",
            [todayStr]
        );

        const { rows } = await pool.query('SELECT * FROM tasks ORDER BY stt ASC');
        // Parse trường collaborators từ JSON string về Array
        const formattedTasks = rows.map(t => {
            let collaborators = [];
            try {
                collaborators = t.collaborators ? JSON.parse(t.collaborators) : [];
            } catch (e) {
                collaborators = t.collaborators ? t.collaborators.split(',').map(x => x.trim()) : [];
            }

            const formatToISO = (d) => {
                if (!d) return null;
                if (typeof d === 'string') return d.substring(0, 10);
                const year = d.getFullYear();
                const month = (d.getMonth() + 1).toString().padStart(2, '0');
                const day = d.getDate().toString().padStart(2, '0');
                return `${year}-${month}-${day}`;
            };

            return {
                ...t,
                startDate: formatToISO(t.startDate),
                dueDate: formatToISO(t.dueDate),
                collaborators
            };
        });
        res.json(formattedTasks);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Tạo công việc mới (Yêu cầu Admin)
app.post('/api/tasks', authenticateToken, async (req, res) => {
    const { taskName, description, status, priority, startDate, dueDate, lead, collaborators, notes } = req.body;
    if (!taskName || !lead) {
        return res.status(400).json({ error: 'Tên công việc và Người chủ trì không được để trống' });
    }

    try {
        const colJson = JSON.stringify(collaborators || []);
        const result = await pool.query(
            `INSERT INTO tasks ("taskName", description, status, priority, "startDate", "dueDate", lead, collaborators, notes) 
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING stt`,
            [taskName, description, status || 'Đang thực hiện', priority || 'Thường', startDate || null, dueDate || null, lead, colJson, notes || '']
        );
        res.json({ success: true, stt: result.rows[0].stt });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Chỉnh sửa công việc (Yêu cầu Admin)
app.put('/api/tasks/:stt', authenticateToken, async (req, res) => {
    const { stt } = req.params;
    const { taskName, description, status, priority, startDate, dueDate, lead, collaborators, notes } = req.body;

    if (!taskName || !lead) {
        return res.status(400).json({ error: 'Tên công việc và Người chủ trì không được để trống' });
    }

    try {
        const colJson = JSON.stringify(collaborators || []);
        const result = await pool.query(
            `UPDATE tasks 
             SET "taskName" = $1, description = $2, status = $3, priority = $4, "startDate" = $5, "dueDate" = $6, lead = $7, collaborators = $8, notes = $9
             WHERE stt = $10`,
            [taskName, description, status, priority, startDate || null, dueDate || null, lead, colJson, notes || '', stt]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Không tìm thấy công việc để chỉnh sửa' });
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Xóa/Hủy bỏ công việc (Yêu cầu Admin)
app.delete('/api/tasks/:stt', authenticateToken, async (req, res) => {
    const { stt } = req.params;

    try {
        const result = await pool.query('DELETE FROM tasks WHERE stt = $1', [stt]);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Không tìm thấy công việc để xóa' });
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- API CẤU HÌNH HỆ THỐNG ---

// Lấy cấu hình (Yêu cầu Admin, ẩn mật khẩu)
app.get('/api/settings', authenticateToken, async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT "adminEmail", "reminderDaysBefore", "smtpHost", "smtpPort", "smtpUser", "smtpSecure" FROM settings LIMIT 1'
        );
        res.json(rows[0] || {});
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Lưu cấu hình (Yêu cầu Admin)
app.post('/api/settings', authenticateToken, async (req, res) => {
    const { adminEmail, reminderDaysBefore, smtpHost, smtpPort, smtpUser, smtpPass, smtpSecure, newPassword } = req.body;

    if (!adminEmail) return res.status(400).json({ error: 'Email quản trị không được để trống' });

    try {
        // 1. Cập nhật các trường cấu hình cơ bản
        await pool.query(
            `UPDATE settings 
             SET "adminEmail" = $1, "reminderDaysBefore" = $2, "smtpHost" = $3, "smtpPort" = $4, "smtpUser" = $5, "smtpSecure" = $6
             WHERE id = 1`,
            [adminEmail, parseInt(reminderDaysBefore, 10) || 3, smtpHost || '', parseInt(smtpPort, 10) || 587, smtpUser || '', !!smtpSecure]
        );

        // 2. Cập nhật SMTP password nếu có
        if (smtpPass) {
            await pool.query('UPDATE settings SET "smtpPass" = $1 WHERE id = 1', [smtpPass]);
        }

        // 3. Thay đổi mật khẩu admin mới nếu có
        if (newPassword && newPassword.trim() !== '') {
            const salt = await bcrypt.genSalt(10);
            const hash = await bcrypt.hash(newPassword, salt);
            await pool.query('UPDATE settings SET "adminPasswordHash" = $1 WHERE id = 1', [hash]);
        }

        res.json({ success: true, message: 'Đã lưu cấu hình cài đặt!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- PHỤC VỤ CÁC TỆP TIN TĨNH HỖ TRỢ PHÁT TRIỂN CỤC BỘ ---
app.use(express.static(path.join(__dirname, '../public')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// --- ĐƯỜNG DẪN CẤU HÌNH VERCEL CRON JOBS GỬI NHẮC NHỞ HẠN CHÓT ---
app.get('/api/cron/reminders', async (req, res) => {
    const isLocal = req.headers.host && req.headers.host.includes('localhost');
    const isVercelCron = req.headers['x-vercel-cron'] === '1';

    if (!isLocal && !isVercelCron) {
        return res.status(401).json({ error: 'Từ chối truy cập: Đường dẫn này chỉ dành riêng cho tác vụ tự động' });
    }

    try {
        await checkAndSendEmailReminders();
        res.json({ success: true, message: 'Quét và gửi email nhắc nhở hạn chót thành công!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Khởi chạy Server
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`Server Express đang hoạt động tại cổng http://localhost:${PORT}`);
    });
}

module.exports = app;


// --- BỘ MÁY QUÉT VÀ GỬI EMAIL NHẮC NHỞ HẠN CHÓT ---
async function checkAndSendEmailReminders() {
    console.log('[Reminder Engine] Đang chạy quét kiểm tra hạn chót công việc...');
    let client;
    try {
        client = await pool.connect();
        
        // 1. Lấy cấu hình SMTP và Admin Email
        const configRes = await client.query('SELECT * FROM settings LIMIT 1');
        if (configRes.rowCount === 0) return;

        const config = configRes.rows[0];
        if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
            console.log('[Reminder Engine] Bỏ qua: SMTP chưa được cấu hình hoàn chỉnh.');
            return;
        }

        // 2. Lấy danh sách việc chưa hoàn tất và sắp hết hạn
        const today = new Date();
        today.setHours(0,0,0,0);

        const tasksRes = await client.query("SELECT * FROM tasks WHERE status != 'Hoàn thành'");
        const tasks = tasksRes.rows;

        // Thiết lập Transporter gửi mail
        const transporter = nodemailer.createTransport({
            host: config.smtpHost,
            port: config.smtpPort,
            secure: config.smtpSecure === true,
            auth: {
                user: config.smtpUser,
                pass: config.smtpPass
            },
            tls: {
                rejectUnauthorized: false
            }
        });

        for (const task of tasks) {
            if (!task.dueDate) continue;

            const dueDate = new Date(task.dueDate);
            dueDate.setHours(0,0,0,0);

            // Tính số ngày còn lại đến hạn
            const diffTime = dueDate.getTime() - today.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            // Chỉ nhắc nhở khi số ngày còn lại đúng bằng reminderDaysBefore
            if (diffDays === config.reminderDaysBefore) {
                console.log(`[Reminder Engine] Gửi nhắc nhở cho công việc: ${task.taskName} (STT: ${task.stt})`);

                const dateStr = dueDate.getDate().toString().padStart(2, '0') + '/' + (dueDate.getMonth() + 1).toString().padStart(2, '0') + '/' + dueDate.getFullYear();
                
                const subject = `[CẢNH BÁO HẠN CHÓT] Công việc sắp hết hạn trong ${diffDays} ngày: ${task.taskName}`;
                
                let collaboratorsList = '';
                try {
                    const cols = JSON.parse(task.collaborators);
                    collaboratorsList = cols.length > 0 ? cols.join(', ') : 'Không có';
                } catch (e) {
                    collaboratorsList = task.collaborators || 'Không có';
                }

                const htmlContent = `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
                        <div style="background-color: #ef4444; color: white; padding: 20px; font-size: 18px; font-weight: bold; text-align: center;">
                            CẢNH BÁO HẠN CHÓT CÔNG VIỆC
                        </div>
                        <div style="padding: 24px; color: #334155; line-height: 1.6;">
                            <p>Xin chào,</p>
                            <p>Hệ thống quản lý công việc xin thông báo công việc sau đây sẽ đến ngày hết hạn trong vòng <strong>${diffDays} ngày</strong> tới:</p>
                            
                            <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; width: 150px; border-bottom: 1px solid #f1f5f9;">Tên công việc:</td>
                                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #1e293b; font-weight: bold;">${task.taskName}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #f1f5f9;">Trạng thái:</td>
                                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9;"><span style="background-color: #fef3c7; color: #d97706; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: bold;">${task.status}</span></td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #f1f5f9;">Mức độ:</td>
                                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9;"><span style="background-color: #fee2e2; color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: bold;">${task.priority}</span></td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #f1f5f9;">Hạn chót:</td>
                                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #ef4444; font-weight: bold;">${dateStr}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #f1f5f9;">Người chủ trì:</td>
                                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #0f172a; font-weight: 500;">${task.lead}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #f1f5f9;">Người phối hợp:</td>
                                    <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9;">${collaboratorsList}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold;">Trích yếu:</td>
                                    <td style="padding: 8px 0; color: #64748b; font-style: italic;">${task.description || 'Không có'}</td>
                                </tr>
                            </table>
                            
                            <p style="margin-top: 24px; padding: 12px; background-color: #f8fafc; border-radius: 6px; font-size: 13px; color: #64748b; border-left: 4px solid #ef4444;">
                                <strong>Ghi chú chỉ đạo:</strong> ${task.notes || 'Không có chỉ đạo mới'}
                            </p>
                            
                            <p style="margin-top: 30px; font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
                                Thư điện tử được gửi tự động từ Hệ thống Quản lý Công việc Phòng KHTH Bệnh viện Sản Nhi Quảng Ninh.
                            </p>
                        </div>
                    </div>
                `;

                const recipients = [config.adminEmail];

                const leadEmailMatch = task.lead.match(/[\w.-]+@[\w.-]+\.\w+/);
                if (leadEmailMatch) {
                    recipients.push(leadEmailMatch[0]);
                }

                await transporter.sendMail({
                    from: `"Hệ thống Quản lý Công việc" <${config.smtpUser}>`,
                    to: recipients.join(','),
                    subject: subject,
                    html: htmlContent
                });
            }
        }
    } catch (err) {
        console.error('[Reminder Engine] Lỗi gửi email:', err.message);
    } finally {
        if (client) client.release();
    }
}

// Chạy thử kiểm tra một lần sau khi khởi động server cục bộ 5 giây (Hữu ích khi chạy thử ở local)
if (process.env.NODE_ENV !== 'production') {
    setTimeout(checkAndSendEmailReminders, 5000);
}
