# Kịch bản & Dữ liệu Demo Đồ án — LMS-mini (Học viện Katori Edu)

**Thời lượng:** ~10–12 phút | **Luồng xuyên suốt:** `ADMIN` → `STAFF` → `TEACHER` → `STUDENT` → **AI Gemini**
**File Excel đi kèm (đã tạo sẵn):** `d:\DATN\LMS-mini\demo_import_students.xlsx`

---

## 0. Checklist chuẩn bị trước giờ demo (5 phút)

- [ ] Chạy `run.bat` đảm bảo Backend (`http://localhost:3000`) và Frontend (`http://localhost:8080`) đều đang chạy.
- [ ] Kiểm tra kết nối Internet (cần cho **Gmail SMTP**, **Cloudinary**, **Gemini AI**).
- [ ] Mở sẵn trình duyệt ở `http://localhost:8080/login` (tắt autofill hoặc xóa sẵn ô email nếu đang điền `hv1@lms.vn`).
- [ ] Chuẩn bị sẵn file **`d:\DATN\LMS-mini\demo_import_students.xlsx`** trên máy để chọn khi demo Import học viên.
- [ ] **Lưu ý dữ liệu test cũ trong DB:** Hiện đang có 1 lớp test bảo mật (`TC Hack 096185`) và 2 tài khoản test (`e2e_staff_096185`, `e2e_student_096185`). Khi trình bày trước hội đồng nên tập trung vào **`SAL2907`**, **`IT2907`** và lớp mới tạo `WEB2026_DEMO` (hoặc ẩn/xóa bản ghi test trước nếu muốn DB sạch sẽ).

---

## 1. Tài khoản Demo (đã kiểm tra tồn tại trong DB — Mật khẩu: `123456`)

| Vai trò | Username | Email | Họ tên | Dùng ở màn nào |
| :--- | :--- | :--- | :--- | :--- |
| **ADMIN** | `admin` | `admin@gmail.com` | ROOT_LMS | Màn 1, Màn 2, Màn 4 |
| **HEAD_STAFF** | `trung08042003@gmail.com` | `trung08042003@gmail.com` | Nguyễn Linh | *(Dự phòng giới thiệu)* |
| **STAFF** | `staff_demo` | `staff@lms.vn` | Giáo vụ Demo | Màn 3 (Tạo lớp & Import Excel) |
| **TEACHER** | `teacher_demo` | `gv@lms.vn` | Giảng viên Demo | Màn 4, Màn 5 |
| **STUDENT** | `student1_demo` | `hv1@lms.vn` | Học viên Demo 1 | Màn 6 (Đã có điểm `SAL2907: 6.0 Đạt`) |
| **STUDENT (để import)** | `hv3`, `hv4`, `hv5`, `hv6` | `hv3@lms.vn`..`hv6@lms.vn` | Học viên 03–06 | Đã có sẵn trong file `demo_import_students.xlsx` |

---

## 2. Kịch bản Demo chi tiết từng màn (12 phút)

### Lời mở đầu (30 giây — nói trước khi bắt đầu click)
> *"Em xin kính chào quý thầy cô trong hội đồng. Hôm nay em xin demo hệ thống Quản lý Đào tạo **LMS-mini — Học viện Katori Edu**. Đề tài giải quyết bài toán quản lý trọn vẹn vòng đời một khóa đào tạo: từ tổ chức Bộ môn – Khóa học – Ca học, xếp lớp và import học viên hàng loạt, theo dõi điểm danh – tiến độ E-learning, tổng kết – công bố bảng điểm, cho đến tích hợp trợ lý học tập **AI Gemini**. Toàn bộ hệ thống được phân quyền chặt chẽ theo 5 vai trò bằng JWT và RBAC ở cả Frontend lẫn Backend. Em xin bắt đầu demo theo một luồng khép kín từ góc nhìn Quản trị viên đến Học viên ạ."*

---

### Màn 1 (Phút 0–1): Đăng nhập, Thương hiệu & Dashboard (`ADMIN`)
- **Thao tác:**
  1. Mở `http://localhost:8080/login`.
  2. Đăng nhập `admin` / `123456`.
  3. Tại `/dashboard`, chỉ vào các thẻ KPI, biểu đồ tỷ lệ điểm danh và chuông thông báo góc trên.
- **Lời dẫn thuyết trình:**
  > *"Đây là màn hình đăng nhập của Học viện Katori Edu — hệ thống cũng hỗ trợ luồng quên mật khẩu gửi mã OTP 6 số thật qua Gmail SMTP và ép đổi mật khẩu lần đầu cho tài khoản mới. Sau khi đăng nhập với quyền ADMIN, thầy cô thấy màn hình Dashboard tổng hợp số liệu đào tạo theo thời gian thực: tổng số khóa học, lớp học, học viên, biểu đồ tỷ lệ điểm danh lấy trực tiếp từ dữ liệu thật trong cơ sở dữ liệu, và chuông thông báo realtime qua Socket.IO."*
- **Câu chuyển sang Màn 2:**
  > *"Để vận hành một lớp học chuẩn chỉnh, trước tiên em xin giới thiệu nhanh phần chuẩn hóa cơ cấu đào tạo ở thanh menu bên trái."*
- **Kết quả kỳ vọng:** Vào `/dashboard` mượt, sidebar active nền sáng chữ xanh rõ nét, không lỗi console.

---

### Màn 2 (Phút 1–3): Quản trị Cơ cấu Đào tạo (`ADMIN`)
- **Thao tác:** Lướt nhanh 3 màn (mỗi màn 20–30 giây) hoặc tạo mới 1 mục nếu hội đồng muốn xem CRUD:
  1. **Quản lý Bộ môn** (`/admin/departments`): Show 3 bộ môn hiện có (*Bộ môn Công nghệ phần mềm*, *Bộ môn Hệ thống thông tin & Mạng*, *Bộ môn Kinh tế số & TMĐT*).
  2. **Quản lý Danh mục** (`/admin/categories`): Show 6 danh mục (*Front-end, Backend, DevOps, Lập trình Web, Lập trình Mobile, SaleIT*).
  3. **Quản lý Ca học** (`/admin/shifts`): Show `Ca 1` (`06:30–08:30`) → `Ca 7` (`19:30–21:30`).
- **Dữ liệu mẫu nếu cần bấm Thêm mới:**
  - Bộ môn mới: `Bộ môn Trí tuệ Nhân tạo` — Mô tả: `Phụ trách các học phần AI, Data Science & Prompt Engineering.`
  - Ca học mới: `Ca 8` — `21:00` đến `22:30`
- **Lời dẫn thuyết trình:**
  > *"Hệ thống chuẩn hóa cấu trúc đào tạo theo 3 danh mục nền: **Bộ môn** (phân công trưởng bộ môn và giảng viên trực thuộc), **Danh mục khóa học** (phân loại lĩnh vực như Front-end, Backend, Mobile, SaleIT), và **Ca học** (từ Ca 1 đến Ca 7). Việc tách chuẩn như vậy giúp khi mở lớp mới không phải nhập tay giờ học, đồng thời là cơ sở để Backend tự động kiểm tra trùng lịch học viên và giảng viên."*
- **Câu chuyển sang Màn 3:**
  > *"Sau khi có nền tảng cơ cấu đào tạo, em xin chuyển sang nghiệp vụ của Giáo vụ: tạo lớp học mới và import danh sách học viên hàng loạt từ Excel."*

---

### Màn 3 (Phút 3–5): Tạo Lớp học & Import Học viên Excel (`STAFF` hoặc `ADMIN`)
- **Thao tác:**
  1. *(Tùy chọn)* Đăng xuất và đăng nhập `staff_demo` / `123456` để minh họa phân quyền Giáo vụ (hoặc làm tiếp trên `admin`).
  2. Vào **Quản lý Lớp học** (`/admin/classes` hoặc `/staff/classes`) → bấm **Tạo lớp học mới**:
     - Tên lớp: `WEB2026_DEMO`
     - Khóa học: `Fullstack ReactJS & NodeJS`
     - Giảng viên: `Giảng viên Demo` (`teacher_demo`)
     - Giáo vụ quản lý: `Giáo vụ Demo` (`staff_demo`)
     - Ca học: `Ca 6 (17:30 - 19:30)` — Ngày học: `Thứ 2, Thứ 4, Thứ 6`
     - Trạng thái: `active` (Đang diễn ra)
  3. Mở **Chi tiết lớp `WEB2026_DEMO`** → vào mục **Import học viên**:
     - Chỉ nút **Tải File Mẫu** (`template_import_students.xlsx` — 1 cột duy nhất: `Username / Email học viên`).
     - Upload file **`d:\DATN\LMS-mini\demo_import_students.xlsx`**.
     - File gồm **6 dòng**:
       - `hv3` → **Hợp lệ**
       - `hv4@lms.vn` → **Hợp lệ**
       - `hv5` → **Hợp lệ**
       - `hv6` → **Hợp lệ**
       - `hv3` → **Lỗi** (*Bị trùng lặp trong file*)
       - `khong_ton_tai_999@lms.vn` → **Lỗi** (*Tài khoản không tồn tại*)
     - Bấm nút **Xuất 2 dòng lỗi (.xlsx)** để tải file danh sách lỗi kèm cột lý do.
     - Bấm **Lưu / Ghi danh** để ghi danh 4 học viên hợp lệ vào lớp.
- **Lời dẫn thuyết trình:**
  > *"Với file mẫu này, giáo vụ chỉ cần nhập 1 cột duy nhất là **Username hoặc Email học viên** — hệ thống linh hoạt chấp nhận cả hai để tiện tra cứu. Khi em tải file `demo_import_students.xlsx` gồm 6 dòng lên, hệ thống lập tức chạy **4 điều kiện kiểm tra cho từng dòng độc lập**: (1) không trùng lặp trong file, (2) tài khoản tồn tại và đúng vai trò `STUDENT`, (3) chưa có trong lớp, và (4) **không trùng lịch** với lớp đang học khác (cùng ca, trùng thứ, chồng ngày). Thầy cô thấy 4 dòng hợp lệ vẫn sáng xanh sẵn sàng ghi danh, còn 2 dòng lỗi (`hv3` bị trùng và `khong_ton_tai_999@lms.vn` không tồn tại) được đánh dấu riêng — hệ thống **không dừng cả lô** mà cho phép xuất riêng file Excel chứa các dòng lỗi kèm lý do để giáo vụ rà soát."*
- **Câu chuyển sang Màn 4:**
  > *"Khi lớp đã có học viên và bắt đầu giảng dạy, em xin chuyển sang các ràng buộc nghiệp vụ quan trọng nhất: quản lý điểm danh theo vòng đời lớp học và quy trình tính – công bố bảng điểm tổng kết."*

---

### Màn 4 (Phút 5–7): Ràng buộc Điểm danh & Bảng điểm tổng kết (`TEACHER` / `ADMIN`)
- **Thao tác:**
  1. Vào **Quản lý Lớp học** (`/teacher/classes` hoặc `/admin/classes`).
  2. Mở menu `⋮` của lớp **`IT2907`** (*Đang diễn ra*):
     - Show đủ 3 mục: **Xem chi tiết**, **Điểm danh nhanh**, **Chấm bài tập**.
  3. Mở menu `⋮` của lớp **`SAL2907`** (*Đã kết thúc*):
     - Nhấn mạnh mục **Điểm danh nhanh đã tự động ẩn** (và phía Backend `POST /api/attendance/batch` cũng chặn `400 BadRequestException` nếu gọi API trực tiếp!).
     - Vẫn giữ nút **Chấm bài tập** để giảng viên hoàn tất chấm bài và tổng kết điểm sau khóa học.
  4. Bấm **Xem chi tiết** lớp **`SAL2907`** (`/admin/class/6b01adf1e23d331c36adf034`) → mở tab **Bảng điểm**:
     - Chỉ công thức **GradeConfig**: `Chuyên cần 20% + Bài tập 20% + Quiz 20% + Thi 40% | Điểm đạt: ≥ 5`.
     - Chỉ bảng điểm 2 học viên:
       - `Học viên Demo 1`: CC `10.0`, BT `10.0`, Quiz `10.0`, Thi *Chưa có* → Tổng **`6.0` (Đạt)**
       - `Học viên Demo 2`: CC `10.0`, BT `0.0`, Quiz `0.0`, Thi `8.5` → Tổng **`5.4` (Không Đạt** — do chưa đủ điều kiện dự thi)
     - Bấm **Tính điểm tổng kết** → xác nhận popconfirm → thông báo thành công.
     - Bấm **Công bố kết quả** → xác nhận popconfirm → thông báo đã công bố.
     - Chỉ thêm 2 nút xuất báo cáo: **Xuất Bảng Điểm** và **Xuất DS Dự Thi**.
- **Lời dẫn thuyết trình:**
  > *"Ở màn Quản lý Lớp học, thầy cô có thể so sánh trực tiếp 2 lớp: lớp **`IT2907` đang diễn ra** có đủ 3 thao tác (*Xem chi tiết, Điểm danh nhanh, Chấm bài tập*); còn lớp **`SAL2907` đã kết thúc** thì nút **Điểm danh nhanh đã tự động ẩn** — và ở tầng Backend nếu gọi thẳng API điểm danh cũng bị chặn lỗi `400`. Riêng nút **Chấm bài tập** vẫn mở để giảng viên hoàn tất hậu kỳ và tổng kết điểm.
  > Vào tab **Bảng điểm** của `SAL2907`, công thức trọng số hiện rõ là **Chuyên cần 20% + Bài tập 20% + Quiz 20% + Thi 40%, điểm đạt ≥ 5**. Em xin lưu ý trường hợp **Học viên Demo 2**: dù điểm tổng là **`5.4` (lớn hơn 5)** nhưng vẫn bị **Không Đạt**. Lý do là hệ thống áp dụng **điều kiện kép** để chống học đối phó: học viên bắt buộc phải đủ chuyên cần (vắng ≤ 20%), hoàn thành 100% video bài giảng và làm đạt 100% Quiz E-learning thì mới đủ điều kiện dự thi (`isEligibleForExam = true`) và qua môn. Cuối cùng giảng viên bấm **Tính điểm tổng kết**, sau đó xác nhận **Công bố kết quả** — lúc này học viên mới xem được điểm, và có thể xuất ngay bảng điểm hoặc danh sách dự thi ra Excel."*
- **Câu chuyển sang Màn 5:**
  > *"Bên cạnh các nghiệp vụ quản lý truyền thống, điểm nhấn công nghệ của đồ án là việc tích hợp trợ lý học tập **AI Google Gemini** hỗ trợ trực tiếp cho cả giảng viên và học viên."*

---

### Màn 5 (Phút 7–9.5): Demo 4 tính năng Gemini AI (`TEACHER` / `ADMIN`)
- **Thao tác:** Bấm nút **Robot (Trợ lý học tập AI)** ở góc dưới bên phải.
- **Dữ liệu Copy-Paste lần lượt qua 4 tab:**

  1. **Tab `Chat`:**
     ```text
     Giải thích ngắn gọn sự khác nhau giữa Authentication (JWT) và Authorization (RBAC) trong hệ thống LMS?
     ```
  2. **Tab `Tóm tắt`:**
     - **Tiêu đề:** `Tổng quan RESTful API`
     - **Nội dung:**
       ```text
       RESTful API là chuẩn thiết kế giao tiếp giữa Frontend và Backend qua giao thức HTTP.
       Các phương thức chính gồm GET (đọc), POST (tạo mới), PUT/PATCH (cập nhật), DELETE (xóa).
       Dữ liệu thường trao đổi dưới định dạng JSON và mỗi request cần stateless (không lưu trạng thái phiên trên server).
       Bảo mật API thường kết hợp JWT (JSON Web Token) để xác thực người dùng và RBAC để phân quyền theo vai trò.
       ```
     - **Câu hỏi cụ thể:** `Tại sao REST API cần stateless?`
  3. **Tab `Tạo Quiz`:**
     - **Chủ đề:** `RESTful API và bảo mật JWT trong NestJS`
     - **Số câu:** `3`
     - → Bấm **Tạo câu hỏi trắc nghiệm AI** (chỉ 3 câu hỏi 4 đáp án A–D kèm tag xanh đáp án đúng và giải thích).
  4. **Tab `Chấm AI` (có quản lý Rubric):**
     - Chỉ khung **Tiêu chí & Trọng số (Rubric)** mặc định (`50 / 25 / 15 / 10` = `Tổng: 100%`). Thử sửa 1 số trọng số để thấy badge đổi màu vàng, rồi chỉnh lại `100%`.
     - **Đề bài:**
       ```text
       Trình bày vai trò của JWT và RBAC trong việc bảo vệ API của hệ thống LMS.
       ```
     - **Bài làm của học viên:**
       ```text
       JWT (JSON Web Token) dùng để xác thực danh tính người dùng sau khi đăng nhập. Server ký một token chứa userId và roles, client gửi token trong header Authorization Bearer cho mỗi request.
       RBAC (Role-Based Access Control) dùng để phân quyền theo vai trò như ADMIN, TEACHER, STUDENT. Ví dụ học viên chỉ được xem bảng điểm của mình và bị chặn 403 nếu cố gọi API công bố điểm.
       ```
     - **Thang điểm tối đa:** `10`
     - → Bấm **Chấm điểm & Nhận xét bằng AI** (show điểm tổng, điểm chi tiết từng tiêu chí, điểm mạnh, điểm cần cải thiện).
- **Lời dẫn thuyết trình:**
  > *"Ở góc dưới bên phải là **Trợ lý học tập AI** sử dụng **Google Gemini API**. Với quyền Giảng viên/Admin, công cụ cung cấp đủ 4 tab:
  > - **Chat & Tóm tắt** hỗ trợ giải đáp kiến thức và rút gọn nội dung bài học dài bằng tiếng Việt.
  > - **Tạo Quiz** tự động sinh bộ câu hỏi trắc nghiệm 4 đáp án có cấu trúc JSON, đánh dấu sẵn đáp án đúng và lời giải thích để giảng viên tiết kiệm thời gian ra đề.
  > - **Chấm AI theo Rubric** là tính năng em tâm đắc nhất: giảng viên được toàn quyền thêm, xóa, chỉnh tên và trọng số từng tiêu chí (cảnh báo khi tổng lệch 100%). Em đặt `temperature = 0.2` để tăng tính nhất quán, không gửi tên/mã học viên để tránh thiên vị, và AI chỉ **đề xuất điểm nháp kèm điểm mạnh – điểm cần cải thiện**; quyền chốt điểm cuối cùng vẫn thuộc về giảng viên. Về kỹ thuật, Backend có cơ chế **tự động fallback** qua nhiều model Flash khi gặp lỗi `404 / 429 / 503`."*
- **Câu chuyển sang Màn 6:**
  > *"Để khép kín vòng đời và kiểm chứng phân quyền thực tế, em xin đăng xuất và đăng nhập lại bằng tài khoản Học viên Demo 1."*

---

### Màn 6 (Phút 9.5–12): Góc nhìn Học viên & Kiểm chứng phân quyền (`STUDENT`)
- **Thao tác:**
  1. Đăng xuất `admin`, đăng nhập **`student1_demo`** / `123456`.
  2. Vào **Khóa học của tôi** (`/student/my-courses`) → mở 1 khóa học đang học, chỉ thanh tiến độ (xem video ≥ 90% tự hoàn thành).
  3. Vào **Điểm danh** (`/student/attendance`) → show dữ liệu điểm danh đồng bộ.
  4. Vào **Bảng điểm của tôi** (`/student/grades`) → chỉ kết quả vừa công bố:
     - `SAL2907` — Sale sản phẩm phần mềm — **`6.0` — Đạt**
     - `IT2907` — Fullstack ReactJS & NodeJS — **`0.7` — Không Đạt**
  5. Bấm nút **Robot (Trợ lý học tập AI)** → nhấn mạnh học viên **chỉ thấy 2 tab (`Chat`, `Tóm tắt`)**, không thấy `Tạo Quiz` và `Chấm AI` (nếu gọi API trực tiếp cũng bị BE chặn `403`).
- **Lời dẫn thuyết trình & Kết thúc:**
  > *"Khi đăng nhập dưới vai trò Học viên, giao diện hoàn toàn tách biệt: học viên theo dõi các khóa học mình được ghi danh (xem video đạt **≥ 90%** hệ thống tự động đánh dấu hoàn thành bài học), xem lịch sử điểm danh đồng bộ, và tại mục **Bảng điểm của tôi** thấy ngay kết quả **`SAL2907: 6.0 — Đạt`** mà giảng viên vừa công bố. Đặc biệt, khi mở Trợ lý AI ở góc phải, học viên **chỉ thấy 2 tab Chat và Tóm tắt**, hoàn toàn không thấy `Tạo Quiz` hay `Chấm AI` — và ở Backend nếu cố gọi API quản trị/chấm điểm đều bị chặn `403 Forbidden`.
  > Trên đây là toàn bộ luồng nghiệp vụ khép kín của hệ thống **LMS-mini — Học viện Katori Edu**. Em xin chân thành cảm ơn quý thầy cô đã lắng nghe và rất mong nhận được câu hỏi góp ý từ hội đồng ạ!"*

---

## 3. Cheat-Sheet trả lời nhanh câu hỏi phản biện

1. **"Sao biết Import 10.000 dòng có 1 lỗi không làm sập cả lô?"**
   - Hệ thống kiểm tra từng dòng theo mảng định danh (`POST /classes/:id/validate-import`), gắn trạng thái riêng (`valid` / `invalid` / `enrolled`), ghi rõ lý do từng dòng, chỉ ghi danh các dòng `valid`, và cho phép xuất riêng file `.xlsx` các dòng lỗi.
2. **"Tại sao lớp kết thúc rồi vẫn cho chấm bài nhưng chặn điểm danh?"**
   - Điểm danh chỉ có nghĩa khi buổi học đang diễn ra nên bị khóa cả UI lẫn BE (`400 BadRequestException` với `finished`/`cancelled`). Chấm bài tập và nhập điểm thi cần thêm thời gian hậu kỳ để tổng kết, sau đó mới công bố bảng điểm.
3. **"Nếu AI chấm sai hoặc bị thiên vị thì sao?"**
   - AI dùng `temperature = 0.2`, chấm theo Rubric do giảng viên cấu hình, không gửi tên/mã học viên trong prompt để tránh thiên vị, và chỉ **đề xuất điểm nháp** (human-in-the-loop).
4. **"Làm sao chống học viên tự gọi API sửa điểm hoặc xem đáp án Quiz?"**
   - Mọi endpoint quản trị/chấm điểm đều có `DefaultAuthGuard` + kiểm tra role (`403 Forbidden`); API `GET /lessons` ẩn trường `correctAnswer` với `STUDENT`; Socket.IO xác thực JWT ngay lúc handshake.
5. **"Nếu model Gemini bị quá tải `503` hoặc ngừng hỗ trợ `404` thì sao?"**
   - `AiService` tự động fallback tuần tự qua danh sách model (`gemini-3.5-flash` → `gemini-3.5-flash-lite` → `gemini-flash-lite-latest` → `gemini-3.8-flash` → `gemini-flash-latest`) và hỗ trợ đổi nhanh qua biến môi trường `GEMINI_MODEL`.
