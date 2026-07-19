# HƯỚNG DẪN ĐẨY LÊN GITHUB VÀ DEPLOY LÊN VERCEL LIÊN KẾT SUPABASE

Tài liệu này hướng dẫn bạn từng bước từ cấu hình Git, đẩy dự án lên GitHub cho đến việc kết nối Supabase và triển khai (deploy) hoàn chỉnh lên Vercel.

---

## BƯỚC 1: ĐẨY DỰ ÁN LÊN GITHUB

Trước khi bắt đầu, hãy đảm bảo rằng tệp `.gitignore` đã có trong thư mục gốc của dự án (đã được cấu hình tự động để bỏ qua thư mục `node_modules` và tệp `.env`).

1. **Khởi tạo Git trong thư mục dự án**:
   Mở terminal (PowerShell hoặc Command Prompt) tại thư mục `d:\Task_Management` và chạy các lệnh sau:
   ```bash
   # Khởi tạo kho chứa Git cục bộ
   git init

   # Thêm toàn bộ mã nguồn vào vùng chờ (Staging Area)
   git add .

   # Ghi nhận phiên bản mã nguồn đầu tiên
   git commit -m "Initial commit - Prepare project for Vercel and Supabase"
   ```

2. **Tạo Repository mới trên GitHub**:
   - Truy cập trang [GitHub](https://github.com/) và đăng nhập tài khoản của bạn.
   - Nhấn nút **New** (hoặc truy cập `https://github.com/new`) để tạo một repository mới.
   - Đặt tên cho kho chứa (ví dụ: `Task-Management`) và cấu hình chế độ hiển thị (**Public** hoặc **Private**). Không tích chọn khởi tạo README, .gitignore hoặc License.
   - Nhấn **Create repository**.

3. **Liên kết mã nguồn cục bộ với GitHub và tải lên**:
   Sao chép các lệnh được GitHub cung cấp (phần "or push an existing repository from the command line") và chạy tại terminal:
   ```bash
   # Đổi tên nhánh mặc định thành main (khuyên dùng)
   git branch -M main

   # Thêm liên kết từ xa tới kho chứa GitHub (thay URL bên dưới bằng liên kết GitHub của bạn)
   git remote add origin https://github.com/USERNAME/REPOSITORY_NAME.git

   # Đẩy mã nguồn lên GitHub
   git push -u origin main
   ```

---

## BƯỚC 2: CẤU HÌNH CƠ SỞ DỮ LIỆU TRÊN SUPABASE

Hệ thống của bạn đã sử dụng driver PostgreSQL tương thích tốt với Supabase.

1. **Tạo dự án mới trên Supabase**:
   - Truy cập [Supabase](https://supabase.com/) và đăng nhập/đăng ký.
   - Nhấn **New Project** và chọn Tổ chức của bạn.
   - Nhập tên dự án (ví dụ: `Task Management`) và đặt mật khẩu cơ sở dữ liệu (hãy lưu trữ lại mật khẩu này).
   - Chọn khu vực máy chủ (khuyên dùng **Singapore - ap-southeast-1** để tối ưu tốc độ tại Việt Nam).
   - Nhấn **Create new project** và đợi dự án khởi tạo xong (mất khoảng 1 - 2 phút).

2. **Lấy Connection String**:
   - Sau khi dự án khởi tạo xong, truy cập vào mục **Project Settings** (biểu tượng bánh răng ở góc dưới bên trái) -> chọn **Database**.
   - Kéo xuống phần **Connection string** và chọn tab **URI**.
   - Sao chép chuỗi kết nối hiển thị. Chuỗi này sẽ có định dạng:
     `postgresql://postgres.[YOUR-PROJECT-ID]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres`
     *(Lưu ý: Thay thế `[YOUR-PASSWORD]` bằng mật khẩu cơ sở dữ liệu bạn đã đặt ở bước trên).*

> [!NOTE]
> Hệ thống có cơ chế tự động khởi tạo bảng (`initDatabase` trong `api/index.js`). Khi ứng dụng kết nối tới Supabase lần đầu tiên, nó sẽ tự động chạy các câu lệnh SQL để tạo bảng `tasks`, `settings` và tài khoản quản trị mặc định. Bạn không cần phải chạy thủ công các tệp SQL trên Supabase Editor trừ phi muốn nạp dữ liệu mẫu riêng.

---

## BƯỚC 3: DEPLOY LÊN VERCEL

Dự án đã được tích hợp tệp cấu hình `vercel.json` định cấu hình serverless functions và định tuyến tĩnh cho frontend.

1. **Đăng nhập và liên kết GitHub trên Vercel**:
   - Truy cập [Vercel](https://vercel.com/) và đăng nhập bằng tài khoản GitHub của bạn.
   - Tại trang Dashboard của Vercel, nhấn **Add New...** -> chọn **Project**.
   - Tìm kiếm repository bạn vừa đẩy lên ở Bước 1 và nhấn **Import**.

2. **Cấu hình Dự án trên Vercel**:
   - **Framework Preset**: Chọn **Other** (hoặc để mặc định).
   - **Root Directory**: Giữ nguyên `./` (thư mục gốc).
   - **Build and Output Settings**: Giữ nguyên mặc định.
   
3. **Cấu hình Biến môi trường (Environment Variables)**:
   Mở rộng phần **Environment Variables** và nhập các khóa sau:
   
   | Tên biến (Key) | Giá trị (Value) | Mô tả |
   | :--- | :--- | :--- |
   | `DATABASE_URL` | *Chuỗi URI lấy từ Supabase ở Bước 2* | Chuỗi kết nối đến CSDL PostgreSQL trên Supabase |
   | `JWT_SECRET` | *Một chuỗi ký tự ngẫu nhiên, dài và bảo mật* | Sử dụng để mã hóa token đăng nhập quản trị viên |
   | `NODE_ENV` | `production` | Thiết lập môi trường chạy sản phẩm |

4. **Triển khai**:
   - Nhấn **Deploy**.
   - Đợi quá trình build của Vercel kết thúc (khoảng dưới 1 phút).
   - Khi hoàn thành, bạn sẽ nhận được một đường dẫn truy cập công khai (URL dạng `.vercel.app`).

---

## BƯỚC 4: ĐĂNG NHẬP VÀ VẬN HÀNH HỆ THỐNG

1. **Đăng nhập Quản trị viên mặc định**:
   - Truy cập vào trang web sau khi deploy thành công.
   - Nhấp vào nút **Đăng nhập** ở góc trên cùng bên phải.
   - Nhập mật khẩu mặc định: `admin123`
   - Nhấp **Xác nhận Đăng nhập**. Sau khi đăng nhập thành công, bạn sẽ có quyền thêm, sửa, xóa các công việc.

2. **Thay đổi thông tin liên kết và bảo mật**:
   - Chuyển sang tab **Cấu hình kết nối** (Settings).
   - Bạn nên thay đổi **Email quản trị** và cập nhật **Mật khẩu mới** để nâng cao bảo mật hệ thống.
   - Bạn cũng có thể thiết lập cấu hình **SMTP Server** gửi email tự động tại đây nếu cần kích hoạt tính năng gửi thông báo nhắc nhở qua Email.

---

*Chúc bạn triển khai dự án thành công! Nếu gặp bất kỳ khó khăn nào trong quá trình thực hiện, vui lòng liên hệ trợ lý để được hướng dẫn thêm.*
