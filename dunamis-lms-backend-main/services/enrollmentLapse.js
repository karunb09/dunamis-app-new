// What happens to an enrollment whose fee goes unpaid. Thirty days after the
// due date it goes "away": off the class lists, reminders stop, seat held.
// Thirty days after that the seat is released and the unpaid month written off.
// Paying while away puts the learner straight back in their batch.
// A fixed plan whose last month goes by unpaid is closed at the next run: there
// is nothing left to pay for, and a live enrollment would stop the learner
// buying the course again.

const Assessment = require("../model/assessment.model");
const CronRun = require("../model/cronRun.model");
const Student = require("../model/student.model");
const {
  ACCESS_GRACE_DAYS,
  AWAY_AFTER_DAYS,
  SEAT_HOLD_DAYS,
  getInstallmentCharges,
  recomputeStudentMode,
} = require("./enrollmentService");
const {
  applyRostersToSlots,
  rollingRange,
  setRosterMemberStatus,
} = require("../utils/classRoster");
const { createDashboardNotice, notifyEvent } = require("../utils/notificationService");
const { loadRoutingDirectory } = require("./staffRouting");
const { brandCard, brandAttachments, escapeHtml } = require("../mail/emailLayout");
const { formatUserName } = require("../utils/formatName");

const DAY_MS = 86400000;
const LAPSE_JOB = "enrollmentLapse";
const RELEASE_REASON = "Lapsed — seat released";
const PLAN_ENDED_REASON = "Plan ended unpaid";

const DASHBOARD_URL = process.env.OPS_DASHBOARD_URL || "https://dashboard.dunamisindia.co.in";
const STUDENT_FEES_URL =
  process.env.STUDENT_FEES_URL || "https://dunamisindia.co.in/student/fees";
const COURSES_URL = process.env.DEMO_EMAIL_COURSES_URL || "https://dunamisindia.co.in/courses";

const idOf = (value) => String(value?._id || value || "");
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const dateLabel = (value) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

// The clocks only run from the day this job first ran, so learners already long
// overdue when it shipped get the full 30 + 30 days rather than losing their
// seat on day one. The job's heartbeat row is created on first boot.
const lapseLiveSince = async () => {
  const row = await CronRun.findOne({ name: LAPSE_JOB }).select("createdAt").lean();
  return row?.createdAt || null;
};

const seatReleaseDate = (awayAt) => new Date(new Date(awayAt).getTime() + SEAT_HOLD_DAYS * DAY_MS);

// A pause, an away spell: the learning clock gets the same credit the billing
// clock got, so an assessment that fell due while they were off was never late.
const shiftOpenAssessment = async ({ studentId, courseId, days, byUserId = null, reason }) => {
  if (!(days > 0)) return null;
  const assessment = await Assessment.findOne({
    studentId,
    courseId,
    status: { $in: ["Pending", "Sent", "Submitted", "Overdue"] },
  }).sort({ dueDate: 1 });
  if (!assessment) return null;

  const fromDate = new Date(assessment.dueDate);
  const toDate = new Date(fromDate.getTime() + days * DAY_MS);
  assessment.dueDate = toDate;
  if (assessment.status === "Overdue") assessment.status = "Pending";
  assessment.dueDateAdjustments.push({ byUserId, fromDate, toDate, days, reason });
  await assessment.save();
  return assessment;
};

// Classes stopped when access was cut, a week after the missed due date — not
// when the lapse job noticed three weeks later.
const daysOffSince = (missedDueDate, at) =>
  Math.max(0, Math.floor((at - new Date(missedDueDate)) / DAY_MS) - ACCESS_GRACE_DAYS);

// Puts an away learner back in their held seat and credits the time off to
// their learning clocks. Returns false if the enrollment was no longer away.
const bringBack = async ({ studentId, enrollmentId, courseId, at, daysOff, byUserId = null }) => {
  const result = await Student.updateOne(
    { _id: studentId, enrolledCourses: { $elemMatch: { _id: enrollmentId, status: "away" } } },
    {
      $set: {
        "enrolledCourses.$.status": "in-progress",
        "enrolledCourses.$.awayAt": null,
        "enrolledCourses.$.resumedAt": at,
      },
      $inc: { "enrolledCourses.$.pausedDaysTotal": daysOff },
    }
  );
  if (!result.modifiedCount) return false;

  await shiftOpenAssessment({
    studentId,
    courseId,
    days: daysOff,
    byUserId,
    reason: `Back after ${plural(daysOff, "day")} away`,
  });
  const roster = await setRosterMemberStatus({
    studentId,
    courseId,
    status: "active",
    fromStatuses: ["paused"],
  });
  if (roster) await applyRostersToSlots({ teacherId: roster.teacherId, ...rollingRange() });
  await recomputeStudentMode(studentId);
  return true;
};

// Called from fulfillPaidTransaction: a payment on an away enrollment rejoins
// the batch.
const restoreAwayEnrollment = async (transaction) => {
  const student = await Student.findById(transaction.studentId).select("enrolledCourses");
  const enrollment = (student?.enrolledCourses || []).find(
    (ec) =>
      idOf(ec.courseId) === idOf(transaction.courseId) &&
      ec.active !== false &&
      ec.status === "away"
  );
  if (!enrollment) return false;

  const paidAt = transaction.paidAt || new Date();
  return bringBack({
    studentId: student._id,
    enrollmentId: enrollment._id,
    courseId: transaction.courseId,
    at: paidAt,
    daysOff: daysOffSince(transaction.rejoin?.missedDueDate || transaction.dueDate || paidAt, paidAt),
    byUserId: transaction.collectedByUserId || null,
  });
};

const placeOf = (payment) =>
  payment.branchId ? { branchId: payment.branchId } : { courseId: idOf(payment.courseId) };

const notifyAway = async ({ student, entry, releaseOn, directory }) => {
  const user = student.userId;
  const courseName = entry.payment.courseId?.name || "your course";
  const name = formatUserName(user?.name, "A learner");

  const learnerTitle = `We miss you in ${courseName}`;
  const learnerMessage = `Your ${courseName} fee has been unpaid since ${dateLabel(entry.dueDate)}, so we've taken you off the class list for now. Your seat is kept for you until ${dateLabel(releaseOn)}. Pay this month's fee to rejoin your batch. Missed months aren't charged.`;

  const staffTitle = "Learner away";
  const staffMessage = `${name} has been taken off the ${courseName} class list: fee unpaid since ${dateLabel(
    entry.dueDate
  )}. Their seat is held until ${dateLabel(releaseOn)}. Please follow up.`;

  await createDashboardNotice({
    title: learnerTitle,
    message: learnerMessage,
    userIds: [user._id],
    creatorId: user._id,
    contentType: "Reminder",
  });

  await notifyEvent({
    event: "learnerAway",
    context: placeOf(entry.payment),
    directory,
    title: staffTitle,
    message: staffMessage,
    subject: `${staffTitle}: ${name} — ${courseName}`,
    html: brandCard({
      title: staffTitle,
      intro: staffMessage,
      details: `<p style="margin:0;"><strong>Phone:</strong> ${escapeHtml(user?.mobileNo || "—")}<br/><strong>Email:</strong> ${escapeHtml(user?.email || "—")}</p>`,
      ctaText: "Open away learners",
      ctaHref: `${DASHBOARD_URL}/admin/financials`,
      footnote: "You're receiving this because you're responsible for this learner's branch or course.",
    }),
    attachments: brandAttachments(),
    learners: [user],
    learnerTitle,
    learnerMessage,
    learnerSubject: learnerTitle,
    learnerHtml: brandCard({
      title: learnerTitle,
      intro: learnerMessage,
      details: `<p style="margin:0;"><strong>Course:</strong> ${escapeHtml(courseName)}</p>`,
      ctaText: "Pay and rejoin",
      ctaHref: STUDENT_FEES_URL,
      footnote: "You can also pay in cash at your centre.",
    }),
    learnerAttachments: brandAttachments(),
    creatorId: user._id,
  });
};

const notifyClosed = async ({ student, entry, directory }) => {
  const user = student.userId;
  const courseName = entry.payment.courseId?.name || "your course";
  const name = formatUserName(user?.name, "A learner");
  const writtenOff = `Rs. ${Number(entry.amountDue || 0).toLocaleString("en-IN")} unpaid fee written off.`;
  const { ended } = entry.charge;

  const learnerTitle = ended
    ? `Your ${courseName} plan has ended`
    : `Your seat in ${courseName} has been released`;
  const learnerMessage = ended
    ? `Your ${courseName} plan has ended, and nothing more is owed. To keep learning, choose a new batch on our website.`
    : `We held your ${courseName} seat for ${SEAT_HOLD_DAYS} days. It has now been given up, and nothing more is owed. You're welcome back any time: choose a batch on our website to start again.`;
  const staffTitle = ended ? "Learner's plan ended unpaid" : "Learner's seat released";
  const staffMessage = ended
    ? `${name}'s ${courseName} plan ended with the fee unpaid since ${dateLabel(
        entry.dueDate
      )}, so they're off the class list. ${writtenOff} Please follow up about a new batch.`
    : `${name}'s seat in ${courseName} was released after ${SEAT_HOLD_DAYS} days away. ${writtenOff}`;

  await createDashboardNotice({
    title: learnerTitle,
    message: learnerMessage,
    userIds: [user._id],
    creatorId: user._id,
    contentType: "Reminder",
  });

  await notifyEvent({
    event: "seatReleased",
    context: placeOf(entry.payment),
    directory,
    title: staffTitle,
    message: staffMessage,
    subject: `${staffTitle}: ${name} — ${courseName}`,
    html: brandCard({
      title: staffTitle,
      intro: staffMessage,
      details: `<p style="margin:0;"><strong>Phone:</strong> ${escapeHtml(user?.mobileNo || "—")}<br/><strong>Email:</strong> ${escapeHtml(user?.email || "—")}</p>`,
      ctaText: "Open dashboard",
      ctaHref: `${DASHBOARD_URL}/admin/financials`,
      footnote: "You're receiving this because you're responsible for this learner's branch or course.",
    }),
    attachments: brandAttachments(),
    learners: [user],
    learnerTitle,
    learnerMessage,
    learnerSubject: learnerTitle,
    learnerHtml: brandCard({
      title: learnerTitle,
      intro: learnerMessage,
      details: `<p style="margin:0;"><strong>Course:</strong> ${escapeHtml(courseName)}</p>`,
      ctaText: "Browse courses",
      ctaHref: COURSES_URL,
      footnote: "Questions? Reply to this email or call your centre.",
    }),
    learnerAttachments: brandAttachments(),
    creatorId: user._id,
  });
};

const refreshRoster = async ({ studentId, payment, status, fromStatuses }) => {
  const roster = await setRosterMemberStatus({
    studentId,
    courseId: idOf(payment.courseId),
    status,
    fromStatuses,
  });
  if (roster) await applyRostersToSlots({ teacherId: roster.teacherId, ...rollingRange() });
};

const markAway = async ({ student, entry, enrollment, now }) => {
  const result = await Student.updateOne(
    {
      _id: student._id,
      enrolledCourses: { $elemMatch: { _id: enrollment._id, status: "in-progress" } },
    },
    { $set: { "enrolledCourses.$.status": "away", "enrolledCourses.$.awayAt": now } }
  );
  if (!result.modifiedCount) return false;

  await refreshRoster({ studentId: student._id, payment: entry.payment, status: "paused" });
  await recomputeStudentMode(student._id);
  return true;
};

// Ends the enrollment, frees the seat and writes off the unpaid month. Matching
// on the status it was read with leaves alone a learner who paid in the meantime.
const closeEnrollment = async ({ student, entry, enrollment, now }) => {
  const { ended } = entry.charge;
  const result = await Student.updateOne(
    {
      _id: student._id,
      enrolledCourses: { $elemMatch: { _id: enrollment._id, status: enrollment.status } },
    },
    {
      $set: {
        "enrolledCourses.$[ec].status": "discontinued",
        "enrolledCourses.$[ec].discontinuedAt": now,
        "enrolledCourses.$[ec].discontinuedReason": ended
          ? "Plan ended with the fee unpaid"
          : `Seat released after ${SEAT_HOLD_DAYS} days away`,
        "enrolledCourses.$[ec].lifecycleActorId": null,
        "payments.$[p].writtenOffAt": now,
        "payments.$[p].writtenOffReason": ended ? PLAN_ENDED_REASON : RELEASE_REASON,
        "payments.$[p].monthlyPaymentStatus": "completed",
      },
    },
    { arrayFilters: [{ "ec._id": enrollment._id }, { "p._id": entry.payment._id }] }
  );
  if (!result.modifiedCount) return false;

  await refreshRoster({
    studentId: student._id,
    payment: entry.payment,
    status: "removed",
    fromStatuses: ["active", "paused"],
  });
  await recomputeStudentMode(student._id);
  return true;
};

// The daily pass. With dryRun nothing is written or sent; the return value says
// what would happen, which is how the rollout is checked against prod first.
const runEnrollmentLapse = async ({ now = new Date(), liveSince, dryRun = false } = {}) => {
  const since = liveSince === undefined ? await lapseLiveSince() : liveSince;
  const clockFloor = since ? new Date(since) : now;

  const students = await Student.find({
    $or: [
      { "enrolledCourses.status": "away" },
      {
        payments: {
          $elemMatch: {
            paymentType: "Installment",
            PaymentStatus: "completed",
            monthlyPaymentStatus: "pending",
            writtenOffAt: null,
            dueDate: { $lt: new Date(now.getTime() - ACCESS_GRACE_DAYS * DAY_MS) },
          },
        },
      },
    ],
  })
    .populate("userId", "name email mobileNo")
    .populate("payments.courseId", "name code");

  const directory = dryRun ? null : await loadRoutingDirectory();
  const actions = [];
  const close = async (args) => {
    try {
      if (await closeEnrollment({ ...args, now })) await notifyClosed({ ...args, directory });
    } catch (error) {
      console.error(`[EnrollmentLapse] close ${args.student._id}:`, error.message);
    }
  };

  for (const student of students) {
    for (const entry of getInstallmentCharges(student, now)) {
      const enrollment = (student.enrolledCourses || []).find(
        (ec) =>
          idOf(ec.courseId) === idOf(entry.payment.courseId) &&
          ec.active !== false &&
          ["in-progress", "away"].includes(ec.status)
      );
      if (!enrollment) continue;

      const row = {
        studentId: student._id,
        name: formatUserName(student.userId?.name, "Learner"),
        courseId: idOf(entry.payment.courseId),
        courseName: entry.payment.courseId?.name || "Course",
        dueDate: entry.dueDate,
        daysLate: entry.daysLate,
        amount: entry.amountDue,
      };

      if (entry.charge.ended) {
        actions.push({ ...row, action: "ended" });
        if (!dryRun) await close({ student, entry, enrollment });
        continue;
      }

      if (enrollment.status === "in-progress") {
        // Only the plan's last month is unpaid: it ends within a day or so of the
        // 30, so they'd be asked to rejoin and then told it's over.
        if (entry.courseType !== "running" && entry.nextInstallmentNo >= entry.installmentTotal) continue;

        const clockStart = new Date(Math.max(entry.dueDate.getTime(), clockFloor.getTime()));
        if (now - clockStart < AWAY_AFTER_DAYS * DAY_MS) continue;

        const releaseOn = seatReleaseDate(now);
        actions.push({ ...row, action: "away", seatReleaseAt: releaseOn });
        if (dryRun) continue;
        try {
          if (await markAway({ student, entry, enrollment, now })) {
            await notifyAway({ student, entry, releaseOn, directory });
          }
        } catch (error) {
          console.error(`[EnrollmentLapse] away ${student._id}:`, error.message);
        }
        continue;
      }

      // An admin moved the due date out (extendDueDate): the learner has time
      // again, so they go back on the class list.
      if (entry.daysLate < AWAY_AFTER_DAYS) {
        actions.push({ ...row, action: "back" });
        if (dryRun) continue;
        await bringBack({
          studentId: student._id,
          enrollmentId: enrollment._id,
          courseId: entry.payment.courseId?._id || entry.payment.courseId,
          at: now,
          daysOff: Math.max(0, Math.floor((now - (enrollment.awayAt || now)) / DAY_MS)),
        });
        continue;
      }

      const awayAt = enrollment.awayAt || now;
      if (now < seatReleaseDate(awayAt)) continue;

      actions.push({ ...row, action: "release", awayAt });
      if (!dryRun) await close({ student, entry, enrollment });
    }
  }

  return actions;
};

module.exports = {
  LAPSE_JOB,
  PLAN_ENDED_REASON,
  RELEASE_REASON,
  lapseLiveSince,
  restoreAwayEnrollment,
  runEnrollmentLapse,
  seatReleaseDate,
  shiftOpenAssessment,
};
