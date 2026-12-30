// Called through the module object rather than destructured, so tests can stub
// the senders (see services/checkInReminder.js).
const notifications = require("../utils/notificationService");
const ClassRoster = require("../model/classRoster.model");
const CronRun = require("../model/cronRun.model");
const Student = require("../model/student.model");
const { formatTime } = require("../mail/attendanceReportEmail");
const { newClassLinkEmailTemplate } = require("../mail/classJoinLinkEmail");
const { ACCESS_GRACE_DAYS, getAccessBlockingInstallments } = require("./enrollmentService");
const { formatDaysLabel } = require("../utils/availabilityRules");
const { formatUserName } = require("../utils/formatName");
const { isOfflineClass } = require("../utils/meetingLink");

const JOB_NAME = "classLinkRefresh";
const DAY_MS = 24 * 60 * 60 * 1000;

const toId = (value) => String(value?._id || value || "");

// "studentId|courseId" → when that learner's access was cut for that course.
const loadLockDates = async (studentIds, now) => {
  const students = await Student.find({ _id: { $in: studentIds } })
    .select("payments enrolledCourses")
    .lean();

  return new Map(
    students.flatMap((student) =>
      getAccessBlockingInstallments(student, now).map((entry) => [
        `${toId(student)}|${toId(entry.payment.courseId)}`,
        entry.dueDate.getTime() + (ACCESS_GRACE_DAYS + 1) * DAY_MS,
      ])
    )
  );
};

// A class keeps one Meet link for months, so a learner whose access is paused
// still holds a working one. Their instructor is asked, once per pause, to
// replace it — without being told that fees, or which learner, are the reason.
async function askForNewClassLinks(now = new Date()) {
  const [rosters, job] = await Promise.all([
    ClassRoster.find({
      status: "active",
      branchId: null,
      meetingLink: { $nin: ["", null] },
      "students.status": "active",
    })
      .populate("courseId", "name mode")
      .populate({ path: "teacherId", select: "userId", populate: { path: "userId", select: "name email" } })
      .lean(),
    CronRun.findOne({ name: JOB_NAME }).select("createdAt").lean(),
  ]);

  const activeIds = (roster) =>
    roster.students.filter((member) => member.status === "active").map((member) => toId(member.studentId));
  const locks = await loadLockDates([...new Set(rosters.flatMap(activeIds))], now);

  // Reminder emails carried the link until this job was first deployed, so a
  // learner locked before that day may know any link set before it.
  const emailsStoppedAt = job?.createdAt?.getTime() ?? 0;

  const due = rosters.filter((roster) => {
    if (isOfflineClass({ course: roster.courseId }) || !roster.teacherId?.userId) return false;
    const lockDates = activeIds(roster)
      .map((studentId) => locks.get(`${studentId}|${toId(roster.courseId)}`))
      .filter(Boolean);
    if (!lockDates.length) return false;

    const knowsLinkUntil = Math.max(...lockDates, emailsStoppedAt);
    return (
      (roster.meetingLinkUpdatedAt?.getTime() ?? 0) < knowsLinkUntil &&
      (roster.meetingLinkChangeAskedAt?.getTime() ?? 0) < knowsLinkUntil
    );
  });

  const results = await Promise.allSettled(
    due.map(async (roster) => {
      const user = roster.teacherId.userId;
      const courseName = roster.courseId?.name || "Dunamis";
      const schedule = [formatDaysLabel(roster.recurringDays), formatTime(roster.startTime)]
        .filter(Boolean)
        .join(", ");
      const { subject, html, attachments } = newClassLinkEmailTemplate({
        instructorName: formatUserName(user.name, "there"),
        courseName,
        schedule,
      });

      await Promise.all([
        notifications.createDashboardNotice({
          title: "Please set a new Google Meet link",
          message: `Please set a new Google Meet link for your ${courseName} class (${schedule}). Create a new meeting and save it under My Courses → Class join links. Students will see it in their dashboard, so there's no need to send it to them.`,
          userIds: [user._id],
          contentType: "Reminder",
        }),
        notifications.sendEmails({ recipients: [user.email], subject, html, attachments }),
      ]);
      await ClassRoster.updateOne({ _id: roster._id }, { $set: { meetingLinkChangeAskedAt: now } });
    })
  );

  const failures = results.filter((result) => result.status === "rejected");
  console.log(
    `[ClassLinkRefresh] Asked for a new link for ${results.length - failures.length} class(es).`
  );

  // Thrown after the rest have gone out, so the heartbeat records the failure.
  if (failures.length) {
    throw new Error(
      `${failures.length} new-link request(s) failed: ${failures[0].reason?.message || failures[0].reason}`
    );
  }
}

module.exports = { JOB_NAME, askForNewClassLinks };
