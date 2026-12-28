const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  console.log('Bắt đầu bổ sung dữ liệu demo phong phú (idempotent)...');
  const passwordHash = await bcrypt.hash('123456', 10);

  // 1. Departments
  const deptDefs = [
    {
      code: 'AI',
      name: 'Bộ môn Trí tuệ Nhân tạo & KHDL',
      description: 'Phụ trách các học phần AI, Machine Learning, Data Science và LLM.',
    },
    {
      code: 'QA',
      name: 'Bộ môn Kiểm thử & Đảm bảo Chất lượng',
      description: 'Phụ trách Manual Testing, Automation Testing (Playwright/Selenium) và QA quy trình.',
    },
  ];
  const depts = {};
  for (const d of deptDefs) {
    depts[d.code] = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, description: d.description },
      create: d,
    });
  }
  const cnpmDept = await prisma.department.findFirst({ where: { name: { contains: 'Công nghệ' } } });

  // 2. Categories
  const catNames = [
    { name: 'Trí tuệ Nhân tạo', description: 'AI, Machine Learning, Prompt Engineering, Gemini API' },
    { name: 'Kiểm thử phần mềm', description: 'Manual Test, Automation Test, API Testing, Performance' },
  ];
  const cats = {};
  for (const c of catNames) {
    cats[c.name] = await prisma.category.upsert({
      where: { name: c.name },
      update: { description: c.description },
      create: c,
    });
  }
  const webCat = await prisma.category.findFirst({ where: { name: 'Lập trình Web' } });

  // 3. Teachers
  const teacherDefs = [
    { username: 'gv_tuan', email: 'tuan.tran@katori.edu.vn', fullName: 'ThS. Trần Minh Tuấn', phoneNumber: '0912345001', deptId: cnpmDept?.id || depts.AI.id },
    { username: 'gv_lan', email: 'lan.nguyen@katori.edu.vn', fullName: 'ThS. Nguyễn Thị Lan', phoneNumber: '0912345002', deptId: depts.AI.id },
    { username: 'gv_duc', email: 'duc.pham@katori.edu.vn', fullName: 'KS. Phạm Hoàng Đức', phoneNumber: '0912345003', deptId: depts.QA.id },
    { username: 'gv_mai', email: 'mai.vu@katori.edu.vn', fullName: 'ThS. Vũ Phương Mai', phoneNumber: '0912345004', deptId: cnpmDept?.id || depts.QA.id },
  ];
  const teachers = {};
  for (const t of teacherDefs) {
    teachers[t.username] = await prisma.user.upsert({
      where: { username: t.username },
      update: { fullName: t.fullName, roles: ['TEACHER'], status: 'active', departmentId: t.deptId, forcePasswordChange: false },
      create: {
        username: t.username,
        email: t.email,
        fullName: t.fullName,
        phoneNumber: t.phoneNumber,
        password: passwordHash,
        roles: ['TEACHER'],
        status: 'active',
        isEmailVerified: true,
        forcePasswordChange: false,
        departmentId: t.deptId,
      },
    });
  }

  // Assign department heads
  await prisma.department.update({ where: { code: 'AI' }, data: { headId: teachers.gv_lan.id } });
  await prisma.department.update({ where: { code: 'QA' }, data: { headId: teachers.gv_duc.id } });

  const admin = await prisma.user.findUnique({ where: { username: 'admin' } });
  const staff = await prisma.user.findUnique({ where: { username: 'staff_demo' } });

  // 4. Extra Students with realistic Vietnamese names
  const studentDefs = [
    { username: 'sv_an', email: 'an.nguyen@katori.edu.vn', fullName: 'Nguyễn Minh An', phoneNumber: '0981112001' },
    { username: 'sv_binh', email: 'binh.tran@katori.edu.vn', fullName: 'Trần Quốc Bình', phoneNumber: '0981112002' },
    { username: 'sv_chi', email: 'chi.le@katori.edu.vn', fullName: 'Lê Thảo Chi', phoneNumber: '0981112003' },
    { username: 'sv_dung', email: 'dung.pham@katori.edu.vn', fullName: 'Phạm Anh Dũng', phoneNumber: '0981112004' },
    { username: 'sv_ha', email: 'ha.hoang@katori.edu.vn', fullName: 'Hoàng Thu Hà', phoneNumber: '0981112005' },
    { username: 'sv_huy', email: 'huy.vo@katori.edu.vn', fullName: 'Võ Gia Huy', phoneNumber: '0981112006' },
    { username: 'sv_khanh', email: 'khanh.do@katori.edu.vn', fullName: 'Đỗ Ngọc Khánh', phoneNumber: '0981112007' },
    { username: 'sv_linh', email: 'linh.bui@katori.edu.vn', fullName: 'Bùi Phương Linh', phoneNumber: '0981112008' },
  ];
  const students = [];
  for (const s of studentDefs) {
    const u = await prisma.user.upsert({
      where: { username: s.username },
      update: { fullName: s.fullName, roles: ['STUDENT'], status: 'active', forcePasswordChange: false },
      create: {
        ...s,
        password: passwordHash,
        roles: ['STUDENT'],
        status: 'active',
        isEmailVerified: true,
        forcePasswordChange: false,
        creatorId: admin?.id,
      },
    });
    students.push(u);
  }

  // 5. Helper to ensure course with lesson/video/quiz/homework/gradeConfig
  async function ensureCourse(data) {
    let course = await prisma.course.findFirst({ where: { title: data.title } });
    if (!course) {
      course = await prisma.course.create({
        data: {
          title: data.title,
          description: data.description,
          status: 'active',
          teacherId: data.teacherId,
          creatorId: admin?.id,
          categoryId: data.categoryId,
          departmentId: data.departmentId,
          lessonCount: data.lessons.length,
          duration: data.lessons.length * 2,
        },
      });
    }
    await prisma.gradeConfig.upsert({
      where: { courseId: course.id },
      update: { attendanceWeight: 10, homeworkWeight: 30, quizWeight: 20, examWeight: 40, passingScore: 5 },
      create: { courseId: course.id, attendanceWeight: 10, homeworkWeight: 30, quizWeight: 20, examWeight: 40, passingScore: 5 },
    });

    const createdLessons = [];
    for (let i = 0; i < data.lessons.length; i++) {
      const ld = data.lessons[i];
      let lesson = await prisma.lesson.findFirst({ where: { courseId: course.id, title: ld.title } });
      if (!lesson) {
        lesson = await prisma.lesson.create({
          data: {
            courseId: course.id,
            title: ld.title,
            content: ld.content,
            status: 'published',
            order: i + 1,
            sessionNumber: i + 1,
            duration: 90,
          },
        });
        await prisma.video.create({
          data: {
            lessonId: lesson.id,
            title: `Video: ${ld.title}`,
            url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            duration: 600,
            order: 1,
          },
        });
        const quiz = await prisma.quiz.create({
          data: { lessonId: lesson.id, title: `Quiz buổi ${i + 1}: ${ld.title}` },
        });
        for (let q = 0; q < ld.questions.length; q++) {
          await prisma.question.create({
            data: {
              quizId: quiz.id,
              content: ld.questions[q].content,
              options: ld.questions[q].options,
              correctAnswer: ld.questions[q].correctAnswer,
              order: q + 1,
            },
          });
        }
        await prisma.homework.create({
          data: {
            lessonId: lesson.id,
            title: `Bài tập thực hành buổi ${i + 1}`,
            description: ld.hwDesc,
            level: 'Khá',
            order: 1,
          },
        });
      }
      createdLessons.push(lesson);
    }
    return { course, lessons: createdLessons };
  }

  const nestCourse = await ensureCourse({
    title: 'Backend chuyên sâu với NestJS & MongoDB',
    description: 'Thiết kế REST API chuẩn, JWT/RBAC, Prisma ORM với MongoDB Replica Set và triển khai Docker.',
    teacherId: teachers.gv_tuan.id,
    categoryId: webCat?.id || cats['Trí tuệ Nhân tạo'].id,
    departmentId: cnpmDept?.id || depts.AI.id,
    lessons: [
      {
        title: 'Kiến trúc Module, Controller & Provider',
        content: 'NestJS tổ chức ứng dụng theo kiến trúc Module. Controller tiếp nhận HTTP request, Service xử lý nghiệp vụ và Provider hỗ trợ Dependency Injection.',
        hwDesc: 'Khởi tạo module Users có CRUD đầy đủ và validate DTO.',
        questions: [
          { content: 'Decorator nào định nghĩa Controller trong NestJS?', options: ['@Controller()', '@Service()', '@Entity()', '@Route()'], correctAnswer: 0 },
          { content: 'Dependency Injection giúp ích gì nhất?', options: ['Tăng dung lượng ảnh', 'Giảm phụ thuộc cứng và dễ test', 'Bỏ qua TypeScript', 'Tự động xóa database'], correctAnswer: 1 },
        ],
      },
      {
        title: 'Xác thực JWT & Phân quyền RBAC',
        content: 'Sử dụng JwtAuthGuard để xác thực token và RolesGuard để kiểm tra quyền truy cập theo từng vai trò ADMIN, TEACHER, STUDENT.',
        hwDesc: 'Áp dụng Guard bảo vệ endpoint tạo/sửa/xóa khóa học.',
        questions: [
          { content: 'Mã lỗi HTTP nào trả về khi thiếu quyền RBAC?', options: ['200 OK', '401 Unauthorized', '403 Forbidden', '500 Server Error'], correctAnswer: 2 },
          { content: 'JWT thường được gửi trong header nào?', options: ['Content-Type', 'Authorization: Bearer <token>', 'Accept-Language', 'Origin'], correctAnswer: 1 },
        ],
      },
    ],
  });

  const qaCourse = await ensureCourse({
    title: 'Kiểm thử phần mềm tự động (Automation Testing)',
    description: 'Viết test case E2E với Playwright, kiểm thử API bằng Postman/Newman và tích hợp CI/CD.',
    teacherId: teachers.gv_duc.id,
    categoryId: cats['Kiểm thử phần mềm'].id,
    departmentId: depts.QA.id,
    lessons: [
      {
        title: 'Tổng quan quy trình kiểm thử & Test Case',
        content: 'Xây dựng Test Plan, phân tích giá trị biên, phân lớp tương đương và quản lý bug theo mức độ nghiêm trọng.',
        hwDesc: 'Viết tối thiểu 10 test case cho màn hình Đăng nhập và Quên mật khẩu.',
        questions: [
          { content: 'Kỹ thuật nào chia dữ liệu đầu vào thành các nhóm tương đương?', options: ['Phân lớp tương đương', 'Stress Test', 'Load Test', 'Mutation Test'], correctAnswer: 0 },
          { content: 'Kiểm thử hồi quy (Regression Test) nhằm mục đích gì?', options: ['Kiểm tra giao diện màu sắc', 'Đảm bảo code mới không làm hỏng chức năng cũ', 'Tối ưu SEO', 'Sao lưu dữ liệu'], correctAnswer: 1 },
        ],
      },
    ],
  });

  // 6. Helper to ensure class + schedule + enrollments
  async function ensureClass(cfg) {
    let cls = await prisma.class.findFirst({ where: { title: cfg.title } });
    if (!cls) {
      cls = await prisma.class.create({
        data: {
          title: cfg.title,
          courseId: cfg.courseId,
          teacherId: cfg.teacherId,
          managerId: staff?.id || admin?.id,
          startDate: new Date(cfg.startDate),
          endDate: new Date(cfg.endDate),
          sessionCount: cfg.sessionCount,
          status: cfg.status,
        },
      });
      await prisma.classSchedule.create({
        data: {
          classId: cls.id,
          dayOfWeek: cfg.dayOfWeek,
          shift: cfg.shift,
          startTime: cfg.startTime,
          endTime: cfg.endTime,
        },
      });
    }
    for (const st of cfg.students) {
      await prisma.enrollment.upsert({
        where: { studentId_classId: { studentId: st.id, classId: cls.id } },
        update: {},
        create: {
          studentId: st.id,
          classId: cls.id,
          courseId: cfg.courseId,
          status: cfg.status === 'finished' ? 'completed' : 'active',
        },
      });
    }
    return cls;
  }

  // Class 1: Active class with rich attendance
  const clsWeb = await ensureClass({
    title: 'WEB26A',
    courseId: nestCourse.course.id,
    teacherId: teachers.gv_tuan.id,
    startDate: '2026-12-01',
    endDate: '2027-02-15',
    sessionCount: 16,
    status: 'active',
    dayOfWeek: [2, 4, 6],
    shift: 'CA6',
    startTime: '17:30',
    endTime: '19:30',
    students: students.slice(0, 6),
  });

  const attMatrix = ['present', 'present', 'late', 'excused', 'present', 'absent'];
  for (let s = 1; s <= 4; s++) {
    for (let i = 0; i < 6; i++) {
      const status = attMatrix[(i + s) % attMatrix.length];
      await prisma.attendance.upsert({
        where: {
          classId_studentId_sessionNumber: {
            classId: clsWeb.id,
            studentId: students[i].id,
            sessionNumber: s,
          },
        },
        update: {},
        create: {
          classId: clsWeb.id,
          studentId: students[i].id,
          sessionNumber: s,
          date: new Date(Date.UTC(2026, 11, 2 + s * 2)),
          status,
          note: status === 'excused' ? 'Xin phép nghỉ có lý do' : status === 'late' ? 'Muộn 15 phút' : null,
        },
      });
    }
  }

  // Class 2: Gathering class
  await ensureClass({
    title: 'TEST26B',
    courseId: qaCourse.course.id,
    teacherId: teachers.gv_duc.id,
    startDate: '2027-01-10',
    endDate: '2027-03-10',
    sessionCount: 12,
    status: 'gathering',
    dayOfWeek: [3, 5],
    shift: 'CA7',
    startTime: '19:30',
    endTime: '21:30',
    students: students.slice(5, 8),
  });

  // Class 3: Finished class with published ClassResult + ExamScore (mix Đạt / Không Đạt)
  const clsNestDone = await ensureClass({
    title: 'NEST26K',
    courseId: nestCourse.course.id,
    teacherId: teachers.gv_tuan.id,
    startDate: '2026-10-01',
    endDate: '2026-11-30',
    sessionCount: 12,
    status: 'finished',
    dayOfWeek: [2, 4],
    shift: 'CA5',
    startTime: '15:00',
    endTime: '17:00',
    students: students.slice(0, 5),
  });

  const doneStats = [
    { att: 10, hw: 9.0, quiz: 9.5, exam: 9.0, total: 9.2, eligible: true, passed: true },
    { att: 9.0, hw: 8.5, quiz: 8.5, exam: 8.0, total: 8.35, eligible: true, passed: true },
    { att: 8.5, hw: 7.5, quiz: 8.0, exam: 7.0, total: 7.5, eligible: true, passed: true },
    { att: 10, hw: 6.0, quiz: 5.0, exam: 8.0, total: 7.0, eligible: false, passed: false }, // Không đạt vì chưa đạt 100% quiz
    { att: 5.0, hw: 4.0, quiz: 4.0, exam: 4.5, total: 4.3, eligible: false, passed: false }, // Nghỉ quá 20% + điểm thấp
  ];

  for (let i = 0; i < 5; i++) {
    const st = students[i];
    const row = doneStats[i];
    await prisma.examScore.upsert({
      where: { classId_studentId: { classId: clsNestDone.id, studentId: st.id } },
      update: { score: row.exam },
      create: { classId: clsNestDone.id, studentId: st.id, score: row.exam, note: 'Điểm thi cuối khóa K26' },
    });
    await prisma.classResult.upsert({
      where: { classId_studentId: { classId: clsNestDone.id, studentId: st.id } },
      update: {
        attendanceScore: row.att,
        homeworkScore: row.hw,
        quizScore: row.quiz,
        examScore: row.exam,
        totalScore: row.total,
        isEligibleForExam: row.eligible,
        isPassed: row.passed,
        status: 'published',
        publishedAt: new Date(),
      },
      create: {
        classId: clsNestDone.id,
        studentId: st.id,
        attendanceScore: row.att,
        homeworkScore: row.hw,
        quizScore: row.quiz,
        examScore: row.exam,
        totalScore: row.total,
        isEligibleForExam: row.eligible,
        isPassed: row.passed,
        status: 'published',
        calculatedAt: new Date(),
        publishedAt: new Date(),
      },
    });
  }

  // 7. Sample Notifications for admin
  if (admin) {
    const existingNoti = await prisma.notification.count({ where: { userId: admin.id } });
    if (existingNoti < 3) {
      await prisma.notification.createMany({
        data: [
          {
            userId: admin.id,
            title: 'Lớp NEST26K đã công bố bảng điểm',
            message: 'Bảng điểm tổng kết lớp NEST26K (5 học viên, tỉ lệ đạt 60%) đã được công bố.',
            type: 'success',
            link: `/admin/class/${clsNestDone.id}`,
          },
          {
            userId: admin.id,
            title: 'Lớp WEB26A đang diễn ra',
            message: 'Lớp WEB26A đã hoàn tất điểm danh 4 buổi đầu với 6 học viên.',
            type: 'info',
            link: `/admin/class/${clsWeb.id}`,
          },
          {
            userId: admin.id,
            title: 'Lớp TEST26B sắp khai giảng',
            message: 'Lớp Kiểm thử tự động TEST26B hiện có 3 học viên đăng ký.',
            type: 'warning',
            link: '/admin/classes',
          },
        ],
      });
    }
  }

  // Print final counts
  console.log('\n=== TỔNG SỐ BẢN GHI SAU KHI SEED ===');
  for (const m of ['department', 'category', 'shift', 'user', 'course', 'lesson', 'quiz', 'question', 'video', 'homework', 'class', 'enrollment', 'attendance', 'gradeConfig', 'examScore', 'classResult', 'notification']) {
    console.log(`${m}: ${await prisma[m].count()}`);
  }
  console.log('Hoàn tất seed dữ liệu demo!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
