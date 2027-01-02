const { scheduleWithHeartbeat } = require("../utils/cronHeartbeat");
const Student = require("../model/student.model");
const {
  getPendingInstallmentEntries,
  ACCESS_GRACE_DAYS,
} = require("../services/enrollmentService");
const { createDashboardNotice, notifyEvent } = require("../utils/notificationService");
const { loadRoutingDirectory } = require("../services/staffRouting");
const { brandCard, brandAttachments } = require("../mail/emailLayout");
const { formatUserName } = require("../utils/formatName");

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "N/A";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

const DASHBOARD_URL = process.env.OPS_DASHBOARD_URL || "https://dashboard.dunamisindia.co.in";

// Students pay on the website portal, never the admin dashboard.
const STUDENT_FEES_URL =
  process.env.STUDENT_FEES_URL || "https://dunamisindia.co.in/student/fees";

const buildInstallmentEmail = ({ title, intro, courseName, amount, dueDate }) => `
  <div style="max-width:640px;margin:0 auto;padding:24px;background:#f8fafc;font-family:Arial,sans-serif;">
    <div style="background:#fff;border-radius:16px;padding:28px;box-shadow:0 10px 30px rgba(15,23,42,0.08);">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#f97316;">Dunamis LMS</p>
      <h1 style="margin:0 0 14px;color:#111827;font-size:24px;line-height:1.25;">${escapeHtml(title)}</h1>
      <p style="margin:0 0 18px;color:#334155;font-size:15px;line-height:1.7;">${escapeHtml(intro)}</p>
      <div style="border:1px solid #e2e8f0;border-radius:14px;background:#f8fafc;padding:18px 20px;">
        <p style="margin:0 0 8px;color:#334155;"><strong>Course:</strong> ${escapeHtml(courseName)}</p>
        <p style="margin:0 0 8px;color:#334155;"><strong>Amount:</strong> INR ${Number(amount || 0).toLocaleString("en-IN")}</p>
        <p style="margin:0;color:#334155;"><strong>Due date:</strong> ${formatDate(dueDate)}</p>
      </div>
      <div style="margin:24px 0 8px;text-align:center;">
        <a href="${escapeHtml(STUDENT_FEES_URL)}"
           style="display:inline-block;background:#ea580c;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 32px;border-radius:999px;">
          Pay this installment
        </a>
      </div>
      <p style="margin:12px 0 0;text-align:center;color:#64748b;font-size:12px;line-height:1.6;">
        You can also pay in cash at your centre.<br/>
        If the button does not work, open ${escapeHtml(STUDENT_FEES_URL)}
      </p>
    </div>
  </div>
`;

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getCourseName = (payment) => payment.courseId?.name || "your course";

const sendInstallmentReminder = async ({ student, payment, type, directory }) => {
  const studentUser = student.userId;
  if (!studentUser?._id) return;

  const isOverdue = type === "overdue";
  const courseName = getCourseName(payment);
  const amount = payment.installmentAmount || payment.amount;
  const studentName = formatUserName(studentUser.name, "A student");
  const title = isOverdue ? "Installment overdue" : "Installment reminder";
  // Access is only paused once the grace window in enrollmentService runs out,
  // so a day-one reminder must not claim classes are already blocked.
  const message = isOverdue
    ? `Your installment for ${courseName} was due on ${formatDate(
        payment.dueDate
      )}. Please pay within ${ACCESS_GRACE_DAYS} days of the due date to keep your classes running.`
    : `Your next installment for ${courseName} is due on ${formatDate(payment.dueDate)}.`;

  // The learner's portal copy is kept alongside the sheet's email.
  await createDashboardNotice({
    title,
    message,
    userIds: [studentUser._id],
    creatorId: studentUser._id,
    contentType: "Reminder",
  });

  const staffTitle = isOverdue ? "Student installment overdue" : "Student fee due soon";
  const staffMessage = isOverdue
    ? `${studentName} has an overdue installment for ${courseName} (due ${formatDate(payment.dueDate)}).`
    : `${studentName}'s installment for ${courseName} is due on ${formatDate(payment.dueDate)}.`;

  await notifyEvent({
    event: "feeReminder",
    context: payment.branchId
      ? { branchId: payment.branchId }
      : { courseId: payment.courseId?._id || payment.courseId },
    directory,
    title: staffTitle,
    message: staffMessage,
    subject: `${staffTitle}: ${studentName} — ${courseName}`,
    html: brandCard({
      title: staffTitle,
      intro: staffMessage,
      details: `<p style="margin:0;"><strong>Amount:</strong> Rs. ${escapeHtml(amount)}</p>`,
      ctaText: "Open dues",
      ctaHref: `${DASHBOARD_URL}/admin/financials`,
      footnote: "You're receiving this because you're responsible for this learner's branch or course.",
    }),
    attachments: brandAttachments(),
    learners: [studentUser],
    learnerTitle: title,
    learnerMessage: message,
    learnerSubject: `${title}: ${courseName}`,
    learnerHtml: buildInstallmentEmail({
      title,
      intro: message,
      courseName,
      amount,
      dueDate: payment.dueDate,
    }),
    learnerAttachments: [],
    creatorId: studentUser._id,
  });
};

const checkInstallmentReminders = async () => {
  const now = new Date();
  const reminderWindow = new Date(now);
  reminderWindow.setDate(reminderWindow.getDate() + 7);

  try {
    const directory = await loadRoutingDirectory();
    const students = await Student.find({
      payments: {
        $elemMatch: {
          paymentType: "Installment",
          PaymentStatus: "completed",
          monthlyPaymentStatus: "pending",
          dueDate: { $lte: reminderWindow },
        },
      },
    })
      .populate("userId", "name email mobileNo")
      .populate("payments.courseId", "name code");

    for (const student of students) {
      // Paused and discontinued courses aren't billing, so they have no entries;
      // an away learner has had their "we miss you" email and is followed up by
      // staff instead.
      for (const { payment, dueDate, away } of getPendingInstallmentEntries(student, now)) {
        if (away || dueDate > reminderWindow) continue;

        if (dueDate < now && !payment.overdueNoticeSentAt) {
          await sendInstallmentReminder({ student, payment, type: "overdue", directory });
          await Student.updateOne(
            { _id: student._id, "payments._id": payment._id },
            { $set: { "payments.$.overdueNoticeSentAt": new Date() } }
          );
        } else if (dueDate >= now && !payment.reminderSentAt) {
          await sendInstallmentReminder({ student, payment, type: "reminder", directory });
          await Student.updateOne(
            { _id: student._id, "payments._id": payment._id },
            { $set: { "payments.$.reminderSentAt": new Date() } }
          );
        }
      }
    }
  } catch (error) {
    console.error("Error checking installment reminders:", error.message);
  }
};

scheduleWithHeartbeat("installmentReminder", "0 8 * * *", checkInstallmentReminders);

module.exports = { checkInstallmentReminders };
