const { escapeHtml, brandCard, brandAttachments } = require("./emailLayout");
const { formatTime } = require("./attendanceReportEmail");

const STUDENT_DASHBOARD_URL =
  process.env.STUDENT_DASHBOARD_URL || "https://dunamisindia.co.in/student";
const STUDENT_FEES_URL =
  process.env.STUDENT_FEES_URL || "https://dunamisindia.co.in/student/fees";
const DASHBOARD_URL = process.env.DASHBOARD_URL || "https://dashboard.dunamisindia.co.in";

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });

const sessionLabel = (sessionType) =>
  sessionType === "premium" ? "One-to-one session" : "Group session";

const line = (label, value) =>
  `<p style="margin:0 0 8px;color:#334155;"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`;

const classDetails = ({ courseName, instructorName, slot }) => `
    <p style="margin:0 0 12px;color:#0f172a;font-weight:700;font-size:16px;">Your class starts in 15 minutes</p>
    ${line("Course", courseName || "Your course")}
    ${line("Instructor", instructorName || "Your instructor")}
    ${line("Date", formatDate(slot?.date))}
    ${line("Time", `${formatTime(slot?.startTime)} – ${formatTime(slot?.endTime)}`)}
    ${line("Session", sessionLabel(slot?.sessionType))}
  `;

// Sent ~15 minutes before an enrolled class starts. Never carries the join
// link: a learner whose access is paused could still join from the email.
const classReminderEmailTemplate = ({
  studentName,
  courseName,
  instructorName,
  slot,
  accessPaused = false,
} = {}) => {
  const course = courseName || "Dunamis";
  const name = studentName || "there";
  const details = classDetails({ courseName, instructorName, slot });

  if (accessPaused) {
    return {
      subject: `Pay your fee to join your ${course} class`,
      html: brandCard({
        title: `Hi ${name}, your class access is paused`,
        intro:
          "Your class starts in 15 minutes, but your access is paused because a fee is overdue. Pay your fee to join. Your classes open again as soon as the payment goes through.",
        details,
        ctaText: "Pay Fee",
        ctaHref: STUDENT_FEES_URL,
        footnote: "Already paid, or need help? Contact the Dunamis team.",
      }),
      attachments: brandAttachments(),
    };
  }

  return {
    subject: `Your ${course} class starts in 15 minutes`,
    html: brandCard({
      title: `Hi ${name}, your class is about to begin`,
      intro:
        "Open your dashboard and tap Join the Class. Log in with your email and password if you are asked to. You can join a couple of minutes early.",
      details,
      ctaText: "Open My Dashboard",
      ctaHref: STUDENT_DASHBOARD_URL,
      footnote: "Contact the Dunamis team if you cannot log in or join.",
    }),
    attachments: brandAttachments(),
  };
};

// Asks an instructor to replace a class's join link. Deliberately gives no
// reason beyond privacy: instructors are not told about a learner's fees.
const newClassLinkEmailTemplate = ({ instructorName, courseName, schedule } = {}) => ({
  subject: `Please set a new Google Meet link for your ${courseName} class`,
  html: brandCard({
    title: `Hi ${instructorName || "there"}, please set a new class link`,
    intro: `Please set a new Google Meet link for your ${courseName} class (${schedule}). Create a new meeting and save it under My Courses → Class join links.`,
    details: [
      line("Class", courseName),
      line("Timing", schedule),
      `<p style="margin:0;color:#334155;">Students will see the new link in their dashboard, so there's no need to send it to them.</p>`,
    ].join(""),
    ctaText: "Set New Link",
    ctaHref: `${DASHBOARD_URL}/teacher/courses`,
    footnote: "Please use only the new meeting from your next class, and stop using the old link.",
  }),
  attachments: brandAttachments(),
});

// Demo guests have no login, so a demo's email still carries its link.
const classJoinLinkEmailTemplate = ({
  studentName,
  courseName,
  instructorName,
  slot,
  meetingLink,
} = {}) => {
  const link = String(meetingLink || "").trim();
  const details = `
    ${classDetails({ courseName, instructorName, slot })}
    <p style="margin:0;color:#334155;word-break:break-all;"><strong>Link:</strong> ${escapeHtml(link)}</p>
  `;

  return {
    subject: `Your ${courseName || "Dunamis"} class starts in 15 minutes`,
    html: brandCard({
      title: `Hi ${studentName || "there"}, your class is about to begin`,
      intro:
        "Use the button below to join. It opens the same room your instructor is in, so you can join a couple of minutes early.",
      details,
      ctaText: "Join Class",
      ctaHref: link,
      footnote:
        "If the link does not open, copy it into your browser. Contact the Dunamis team if you cannot join.",
    }),
    attachments: brandAttachments(),
  };
};

module.exports = {
  classJoinLinkEmailTemplate,
  classReminderEmailTemplate,
  newClassLinkEmailTemplate,
};
