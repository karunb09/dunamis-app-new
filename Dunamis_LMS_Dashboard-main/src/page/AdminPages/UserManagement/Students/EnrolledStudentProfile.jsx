import { useParams, useLocation } from "react-router-dom";
import { FiBook, FiCheckCircle, FiAward, FiGrid, FiClipboard, FiEdit3, FiCalendar, FiCreditCard, FiCheckSquare } from "react-icons/fi";
import { useStudentById } from "../../../../hooks/useStudents";
import IconTabBar from "../../../../components/IconTabBar";
import PhoneProfile from "../../../../components/PhoneProfile";
import PersonAvatar from "../../../../components/cards/PersonAvatar";
import useSection from "../../../../hooks/useSection";
import { getPendingInstallments } from "../../../../utils/feeStatus";
import { formatLastLogin, lastLoginTitle } from "../../../../utils/lastLogin";
import { resolveImageUrl } from "../../../../utils/resolveImageUrl";

import OverviewTab from "./EnrolledStudentsDetailTabs/OverviewTab";
import CoursesTab from "./EnrolledStudentsDetailTabs/CourseTab";
import AssessmentsTab from "./EnrolledStudentsDetailTabs/AssesmentTab";
import AssignmentsTab from "./EnrolledStudentsDetailTabs/AssignmentsTab";
import SchedulesTab from "./EnrolledStudentsDetailTabs/SchedulesTab";
import CertificationsTab from "./EnrolledStudentsDetailTabs/CertificationsTab";
import PaymentsTab from "./EnrolledStudentsDetailTabs/PaymentsTab";
import AttendanceHomeworkTab from "./EnrolledStudentsDetailTabs/AttendanceHomeworkTab";

const TABS = [
  { id: "overview", label: "Overview", icon: FiGrid },
  { id: "courses", label: "Courses", icon: FiBook },
  { id: "assessments", label: "Assessments", icon: FiClipboard },
  { id: "assignments", label: "Assignments", icon: FiEdit3 },
  { id: "schedules", label: "Schedules", icon: FiCalendar },
  { id: "attendance", label: "Attendance & Homework", icon: FiCheckSquare },
  { id: "certifications", label: "Certifications", icon: FiAward },
  { id: "payments", label: "Payments", icon: FiCreditCard },
];

const StudentProfile = () => {
  const { id } = useParams();
  const location = useLocation();

  const { activeTab, section, openSection } = useSection(TABS);

  const { data: currentStudent, isLoading: loading, error, refetch } = useStudentById(id);
  const studentFromState = location.state?.student;
  const student = currentStudent || studentFromState;

  if (loading) {
    return <p className="p-6 text-gray-500">Loading student details...</p>;
  }

  if (error) {
    return (
      <p className="p-6 text-red-500">
        {typeof error === "string" ? error : error?.message || "Failed to load student."}
      </p>
    );
  }

  if (!student) {
    return <p className="p-6 text-red-500">Student data not found.</p>;
  }

  const firstName = student?.userId?.name?.firstName || "";
  const lastName = student?.userId?.name?.lastName || "";
  const fullName = `${firstName} ${lastName}`.trim();
  const { email, mobileNo: phone, lastLoginAt } = student?.userId || {};
  const photo = resolveImageUrl(student?.userId?.image, "");
  const statusLabel = student?.userId?.accountStatus === "active" ? "Active" : "Enrolled";

  const activeEnrolledCourses = Array.isArray(student?.enrolledCourses)
    ? student.enrolledCourses.filter((course) => course.active !== false)
    : [];
  const enrolledCount = activeEnrolledCourses.length;
  const completedCoursesCount = activeEnrolledCourses.filter(course => course.status === "completed").length;
  const assignmentsCount = Array.isArray(student?.assignment) ? student.assignment.length : 0;

  const pendingCount = getPendingInstallments(student).length;
  const notes = {
    courses: enrolledCount,
    assignments: assignmentsCount,
    payments: pendingCount ? `${pendingCount} outstanding` : undefined,
  };

  return (
    <div className="min-w-0 space-y-4 sm:p-6 md:space-y-6">
      <PhoneProfile
        name={fullName}
        photo={photo}
        subtitle={`${statusLabel} • Last login: ${formatLastLogin(lastLoginAt)}`}
        phone={phone}
        email={email}
        facts={[
          { label: "Courses enrolled", value: String(enrolledCount) },
          { label: "Courses completed", value: String(completedCoursesCount) },
          { label: "Last login", value: lastLoginTitle(lastLoginAt) },
        ]}
        sections={TABS.map((tab) => ({ ...tab, note: notes[tab.id] }))}
        section={section}
        onSectionChange={openSection}
      />

      <div className="hidden items-start justify-between gap-3 rounded-[30px] border border-slate-200 bg-white p-6 shadow-xs md:flex">
        <div className="flex min-w-0 items-center gap-4">
          <PersonAvatar src={photo} name={fullName} className="h-16 w-16 rounded-full text-lg" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Student</p>
            <h1 className="truncate text-xl font-semibold text-slate-900">{fullName}</h1>
            <p className="truncate text-sm text-slate-600">{email || "-"}</p>
            <p className="text-sm text-slate-500">{phone || "-"}</p>
            <p
              className="mt-1 text-xs text-slate-500"
              title={lastLoginTitle(lastLoginAt)}
            >
              Last login:{" "}
              <span className={lastLoginAt ? "font-medium text-slate-700" : "font-medium text-slate-400"}>
                {formatLastLogin(lastLoginAt)}
              </span>
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ring-1 ${
            statusLabel === "Active"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-sky-50 text-sky-700 ring-sky-200"
          }`}
        >
          {statusLabel}
        </span>
      </div>

      {/* Stats */}
      <div className="hidden grid-cols-3 gap-4 md:grid">
        {[
          { icon: FiBook, tone: "bg-sky-50 text-sky-600", label: "Courses Enrolled", value: enrolledCount },
          { icon: FiCheckCircle, tone: "bg-emerald-50 text-emerald-600", label: "Courses Completed", value: completedCoursesCount },
          { icon: FiAward, tone: "bg-amber-50 text-amber-600", label: "Assignments", value: assignmentsCount },
        ].map(({ icon: Icon, tone, label, value }) => (
          <div
            key={label}
            className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs sm:flex-row sm:gap-3 sm:p-4 sm:text-left"
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
              <Icon className="text-base sm:text-lg" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold leading-none text-slate-900 sm:text-xl">{value}</p>
              <p className="mt-1 text-[11px] leading-tight text-slate-500 sm:text-sm">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className={`${section === "about" ? "hidden" : "block"} md:flex md:items-start md:gap-6`}>
        <div className="hidden md:block md:shrink-0">
          <IconTabBar orientation="vertical" tabs={TABS} activeTab={activeTab} onChange={openSection} />
        </div>

        <div className="min-w-0 flex-1">
          {activeTab === "overview" && <OverviewTab studentId={id} />}
          {activeTab === "courses" && <CoursesTab student={student} onRefresh={refetch} />}
          {activeTab === "assessments" && <AssessmentsTab student={student} />}
          {activeTab === "assignments" && <AssignmentsTab student={student} />}
          {activeTab === "schedules" && <SchedulesTab student={student} />}
          {activeTab === "attendance" && <AttendanceHomeworkTab studentId={id} />}
          {activeTab === "certifications" && <CertificationsTab student={student} />}
          {activeTab === "payments" && <PaymentsTab student={student} onRefresh={refetch} />}
        </div>
      </div>
    </div>
  );
};

export default StudentProfile;
