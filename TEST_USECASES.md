# Kịch bản Kiểm thử Use Case — Các Luồng Chính Hệ thống LMS-mini (Học viện Katori Edu)

Tài liệu này liệt kê **đầy đủ các luồng nghiệp vụ chính** theo đúng cấu trúc chức năng và 5 vai trò trong hệ thống (`ADMIN`, `HEAD_STAFF`, `STAFF`, `TEACHER`, `STUDENT`), kèm phần kiểm thử các tính năng nâng cấp (Import lỗi, Cronjob, AI Gemini).

## 1. Tài khoản Demo mặc định (Mật khẩu: `123456`)

| Vai trò | Tên đăng nhập / Email | Phạm vi quyền |
| :--- | :--- | :--- |
| **ADMIN** | `admin` | Toàn quyền hệ thống |
| **HEAD_STAFF** | `trung08042003@gmail.com` | Quản lý giáo vụ, bộ môn, khóa học, lớp học, người dùng |
| **STAFF** | `staff_demo` | Quản lý học viên, lớp học, ghi danh, import danh sách |
| **TEACHER** | `teacher_demo` | Quản lý khóa học, bài học, điểm danh, lịch dạy, chấm bài, điểm tổng kết |
| **STUDENT** | `student1_demo` | Học bài, xem video, làm Quiz, nộp bài, xem điểm, điểm danh, Code Playground |

---

## 2. Nhóm 1 — Xác thực & Hồ sơ cá nhân (Tất cả vai trò)

### UC-01: Đăng nhập, Đăng xuất & Đổi mật khẩu bắt buộc
- [ ] Truy cập `/login`, nhập sai tài khoản/mật khẩu → báo lỗi rõ ràng.
- [ ] Đăng nhập với tài khoản bị khóa (`locked`) → hệ thống chặn đăng nhập.
- [ ] Đăng nhập đúng (`admin` / `123456`) → chuyển hướng vào `/dashboard`.
- [ ] Tài khoản mới có cờ `forcePasswordChange` → hiển thị modal bắt buộc đổi mật khẩu trước khi dùng hệ thống.
- [ ] Bấm Đăng xuất → xóa phiên và quay về `/login`.

### UC-02: Quên mật khẩu & Xác thực OTP qua Email
- [ ] Tại `/forgot-password`, nhập email không tồn tại → báo lỗi.
- [ ] Nhập email tồn tại trong hệ thống → nhận mã OTP 6 số qua Gmail SMTP.
- [ ] Nhập đúng OTP + mật khẩu mới → đổi mật khẩu thành công, đăng nhập lại bằng mật khẩu mới.

### UC-03: Cập nhật Hồ sơ cá nhân (`/profile`)
- [ ] Chỉnh sửa họ tên, số điện thoại, ảnh đại diện (upload lên Cloudinary).
- [ ] Tải lại trang → thông tin đã lưu vẫn chính xác.

---

## 3. Nhóm 2 — Quản trị Hệ thống & Đào tạo (`ADMIN` / `HEAD_STAFF`)

### UC-04: Xem Dashboard thống kê thời gian thực (`/dashboard`)
- [ ] Kiểm tra các thẻ thống kê (tổng số khóa học, lớp học, học viên, giảng viên).
- [ ] Kiểm tra biểu đồ tỷ lệ điểm danh (lấy dữ liệu thật từ `/api/attendance/summary`).
- [ ] Kiểm tra thông báo realtime (chuông thông báo / Socket.IO).

### UC-05: Quản lý Người dùng (`/admin/users`)
- [ ] Tìm kiếm, lọc người dùng theo vai trò (`ADMIN`, `HEAD_STAFF`, `STAFF`, `TEACHER`, `STUDENT`) và trạng thái.
- [ ] Thêm mới người dùng (kiểm tra trùng `username` / `email` → báo lỗi).
- [ ] Sửa thông tin, phân quyền vai trò, khóa / mở khóa tài khoản.
- [ ] Kiểm tra tài khoản `STAFF` không thể tự nâng quyền lên `ADMIN` (chặn leo thang quyền ở BE).

### UC-06: Quản lý Khoa & Bộ môn (`/admin/departments`)
- [ ] Thêm mới Bộ môn, sửa tên/mô tả, bổ nhiệm Trưởng bộ môn.
- [ ] Gán / gỡ Giảng viên trực thuộc Bộ môn.
- [ ] Tìm kiếm, lọc và xóa Bộ môn (không ảnh hưởng dữ liệu không liên quan).

### UC-07: Quản lý Danh mục khóa học (`/admin/categories`)
- [ ] Thêm, sửa, xóa danh mục khóa học.
- [ ] Kiểm tra danh mục mới xuất hiện trong dropdown khi tạo khóa học.

### UC-08: Quản lý Ca học (`/admin/shifts`)
- [ ] Thêm mới, sửa, xóa ca học (tên ca, giờ bắt đầu, giờ kết thúc).
- [ ] Kiểm tra ca học mới hiển thị khi xếp lịch cho lớp học.

---

## 4. Nhóm 3 — Quản lý Lớp học, Ghi danh & Import (`ADMIN` / `HEAD_STAFF` / `STAFF`)

### UC-09: Tạo & Quản lý Lớp học (`/admin/classes`, `/staff/classes`)
- [ ] Tạo lớp học mới: chọn khóa học, giảng viên phụ trách, giáo vụ quản lý, ngày bắt đầu/kết thúc, ca học, các ngày học trong tuần.
- [ ] Kiểm tra validate ngày kết thúc không được nhỏ hơn ngày bắt đầu.
- [ ] Xem chi tiết lớp học (`/admin/class/:id` hoặc `/staff/class/:id`).
- [ ] Chuyển trạng thái lớp học (`gathering` → `active` → `finished` / `cancelled`).

### UC-10: Ghi danh học viên vào lớp (thủ công & hàng loạt)
- [ ] Ghi danh 1 học viên vào lớp → học viên xuất hiện trong danh sách lớp và thấy khóa học trong `/student/my-courses`.
- [ ] Thử ghi danh trùng học viên đã có trong lớp → hệ thống chặn & báo lỗi.
- [ ] Gỡ học viên khỏi lớp → cập nhật lại sĩ số.

### UC-11: Import danh sách học viên hàng loạt từ Excel/CSV
- [ ] Mở chức năng Import học viên trong chi tiết lớp / quản lý người dùng.
- [ ] Tải file mẫu `.xlsx`.
- [ ] Thêm hỗn hợp dòng hợp lệ và dòng lỗi (sai định dạng email, thiếu trường bắt buộc, trùng lặp).
- [ ] Upload file: các dòng hợp lệ vẫn tiếp tục được xử lý, không dừng toàn bộ.
- [ ] Bấm nút **Xuất X dòng lỗi (.xlsx)** → tải về file Excel danh sách lỗi kèm cột lý do chi tiết.

---

## 5. Nhóm 4 — Giảng dạy, Khóa học & Điểm số (`TEACHER`)

### UC-12: Quản lý Khóa học & Nội dung bài học (`/manage-courses`, `/teacher/course/:id`)
- [ ] Tạo khóa học mới, upload ảnh bìa (Cloudinary), chọn danh mục, trạng thái (`draft` / `published`).
- [ ] Thêm chương/bài học, gắn **Video** (upload hoặc URL), tài liệu đính kèm.
- [ ] Tạo **Quiz** (bài kiểm tra trắc nghiệm), thêm/sửa/xóa câu hỏi và đáp án đúng.
- [ ] Kiểm tra API `GET /lessons` khi Học viên gọi không bị lộ trường `correctAnswer`.

### UC-13: Xem Lịch giảng dạy (`/teacher/schedule`)
- [ ] Xem lịch dạy theo tuần/tháng dựa trên ca học và các lớp được phân công.
- [ ] Chuyển giữa các tuần để kiểm tra hiển thị đúng lớp, đúng ca, đúng ngày.

### UC-14: Điểm danh lớp học (`/teacher/classes`)
- [ ] Ở lớp **Đang diễn ra (`active`)**: mở menu `⋮` → **Điểm danh nhanh** → chọn buổi học → đánh dấu `Có mặt / Đi muộn / Có phép / Vắng` → lưu.
- [ ] Kiểm tra dữ liệu điểm danh đồng bộ sang trang **Điểm danh** của học viên (`/student/attendance`) và biểu đồ Dashboard.
- [ ] Ở lớp **Đã kết thúc (`finished`)** hoặc **Đã hủy (`cancelled`)**:
  - **FE:** Menu `⋮` **không hiển thị** nút **Điểm danh nhanh**.
  - **BE:** Gọi trực tiếp `POST /api/attendance/batch` → trả về `400 BadRequestException`.

### UC-15: Chấm bài tập, Cấu hình trọng số & Công bố bảng điểm (`/teacher/class/:id/assignments`)
- [ ] Mở danh sách bài nộp của lớp (kể cả khi lớp vừa chuyển sang `finished` để hoàn tất chấm).
- [ ] Cấu hình trọng số điểm (`GradeConfig`) cho lớp (chuyên cần, tiến độ, quiz, thi cuối khóa).
- [ ] Nhập điểm thi cuối khóa (`ExamScore`), tính điểm tổng kết tự động (`totalScore`, `isPassed`, `isEligibleForExam`).
- [ ] Công bố bảng điểm để học viên xem được ở `/student/grades`.

---

## 6. Nhóm 5 — Học tập của Học viên (`STUDENT`)

### UC-16: Xem Khóa học của tôi & Vào học (`/student/my-courses`, `/student/course/:id`)
- [ ] Chỉ thấy các khóa học thuộc lớp mà học viên đang được ghi danh.
- [ ] Xem chi tiết khóa học, danh sách bài học/video/quiz và thanh tiến độ `%`.

### UC-17: Học Video & Tự động hoàn thành bài học (`/student/course/:id/learning/:itemId`)
- [ ] Mở bài học video, phát video và kiểm tra lưu tiến độ.
- [ ] Xem đạt **≥ 90% thời lượng** → hệ thống tự đánh dấu hoàn thành bài học và cập nhật tiến độ khóa học.

### UC-18: Làm Quiz & Nộp bài tập (`/student/assignments`)
- [ ] Mở bài Quiz, chọn đáp án và nộp bài.
- [ ] Kiểm tra hệ thống chấm điểm tự động và hiển thị kết quả/điểm số.
- [ ] Kiểm tra giới hạn/lịch sử làm bài.

### UC-19: Xem Bảng điểm & Lịch sử điểm danh (`/student/grades`, `/student/attendance`)
- [ ] Xem điểm thành phần, điểm thi cuối khóa, điểm tổng kết, trạng thái `Đạt / Không đạt`.
- [ ] Xem lịch sử điểm danh từng buổi học của lớp (`Có mặt / Đi muộn / Có phép / Vắng`).

### UC-20: Thực hành lập trình trên Code Playground (`/code-playground`)
- [ ] Mở trang `/code-playground`, nhập mã nguồn và chạy thử nghiệm.

---

## 7. Nhóm 6 — Tính năng Nâng cấp & Trợ lý AI (Gemini)

### UC-21: Chatbot Trợ lý AI & Tóm tắt bài học (Tất cả vai trò)
- [ ] Bấm nút robot nổi ở góc dưới bên phải → mở Drawer **Trợ lý học tập AI**.
- [ ] `STUDENT` chỉ thấy 2 tab: **Chat** và **Tóm tắt**.
- [ ] Tab **Chat**: hỏi đáp kiến thức, nhận phản hồi tiếng Việt.
- [ ] Tab **Tóm tắt**: dán nội dung bài học + câu hỏi → nhận tóm tắt ý chính.

### UC-22: Tạo Quiz AI & Chấm bài tự luận theo Rubric (`TEACHER` / `STAFF` / `HEAD_STAFF` / `ADMIN`)
- [ ] Tab **Tạo Quiz**: nhập chủ đề + số câu → nhận danh sách câu hỏi 4 đáp án A–D kèm đáp án đúng & giải thích.
- [ ] Tab **Chấm AI**: thêm/sửa/xóa tiêu chí & trọng số Rubric (`Tổng: 100%`), nhập đề bài & bài làm → nhận điểm tổng, điểm chi tiết từng tiêu chí, nhận xét, điểm mạnh và cần cải thiện.

---

## 8. Lưu ý trước khi Demo / Push Git
- [ ] **Không commit** file `BE/apps/lms-project-server/.env`.
- [ ] Khởi động lại backend (`run.bat`) sau mỗi lần cập nhật code BE.
