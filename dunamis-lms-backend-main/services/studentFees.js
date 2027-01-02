const PaymentTransaction = require("../model/paymentTransaction.model");
const { getCashfreeMode } = require("../utils/cashfreeClient");
const {
  getInstallmentCharges,
  addOneIstMonth,
  ACCESS_GRACE_DAYS,
  SEAT_HOLD_DAYS,
} = require("./enrollmentService");

const DAY_MS = 86400000;

// A fixed plan's last day: the end of its final month, counted from the
// installment about to be paid. Running courses have none.
const planEndsOn = (entry) => {
  if (entry.courseType === "running") return null;
  let end = entry.charge.dueDate;
  for (let n = entry.charge.installmentNo; n <= entry.installmentTotal; n += 1) {
    end = addOneIstMonth(end);
  }
  return end;
};

// Once inside this window the fee is treated as "due now" in the UI rather than
// a far-off upcoming payment. Matches the reminder cron's 7-day lookahead.
const DUE_SOON_DAYS = 7;

const serializeOrder = (transaction) => ({
  gateway: "cashfree",
  id: transaction.merchantOrderId,
  orderId: transaction.merchantOrderId,
  cashfreeOrderId: transaction.merchantOrderId,
  cfOrderId: transaction.cashfreeCfOrderId,
  paymentSessionId: transaction.paymentSessionId,
  amount: transaction.amount,
  currency: transaction.currency,
  mode: getCashfreeMode(),
  expiresAt: transaction.expiresAt,
});

const enrollmentKey = (courseId, slotId, sessionType) =>
  [courseId || "course", slotId || "slot", sessionType || "session"].join(":");

// Mirrors the admin badge in Dunamis_LMS_Dashboard-main/src/utils/feeStatus.js.
// "overdue" is the only state that actually costs the student class access.
const paymentStatusOf = (entry) => {
  if (entry.daysLate > ACCESS_GRACE_DAYS) return "overdue";
  if (entry.isOverdue) return "due";
  if (entry.daysUntilDue <= DUE_SOON_DAYS) return "due_soon";
  return "upcoming";
};

// One row per completed payment, newest first — the student's receipt list.
const buildHistory = (student) =>
  (student.payments || [])
    .filter((payment) => payment.PaymentStatus === "completed")
    .map((payment) => ({
      _id: payment._id,
      // Lets the receipt view pull the full lifecycle trail for this payment.
      transactionRef: payment.transactionRef || null,
      courseId: payment.courseId?._id || payment.courseId || null,
      courseName: payment.courseId?.name || "Course",
      courseCode: payment.courseId?.code || "",
      amount: payment.amount,
      paidAt: payment.paidAt || payment.createdAt,
      paymentType: payment.paymentType,
      planLabel: payment.planLabel || null,
      paymentMode: payment.paymentMode || "Online",
      installmentNo: payment.installmentNo,
      installmentTotal: payment.installmentTotal,
      courseType: payment.courseType || "fixed",
      transactionId: payment.transactionId || payment.cashfreePaymentId || null,
      orderId: payment.cashfreeOrderId || null,
      gateway: payment.paymentGateway || "cashfree",
      feeStatus: payment.feeStatus,
      sessionType: payment.sessionType,
    }))
    .sort((a, b) => new Date(b.paidAt || 0) - new Date(a.paidAt || 0));

// The student fees page (and the chatbot's "what do I owe?") in one shape.
// Expects payments.courseId and enrolledCourses.courseId populated.
async function buildFeesSummary(student, asOf = new Date()) {
  const charges = getInstallmentCharges(student, asOf);
  const payable = charges.filter((entry) => !entry.charge.ended);

  // Fixed plans whose last month went by unpaid: nothing is left to buy, so the
  // page offers a new batch instead of a payment.
  const ended = charges
    .filter((entry) => entry.charge.ended)
    .map((entry) => ({
      courseId: entry.payment.courseId?._id || entry.payment.courseId || null,
      courseName: entry.payment.courseId?.name || "Course",
      courseCode: entry.payment.courseId?.code || "",
      lastDueDate: entry.dueDate,
    }));

  // Any checkout the student already started, so the page can resume it instead
  // of creating a second order for the same installment.
  const openOrders = await PaymentTransaction.find({
    studentId: student._id,
    status: { $in: ["created", "pending"] },
    expiresAt: { $gt: asOf },
  })
    .select(
      "merchantOrderId cashfreeCfOrderId paymentSessionId amount currency expiresAt courseId slotId sessionType installmentNo status"
    )
    .sort({ createdAt: -1 })
    .lean();

  const openOrderByEnrollment = new Map();
  for (const order of openOrders) {
    const key = enrollmentKey(order.courseId, order.slotId, order.sessionType);
    if (!openOrderByEnrollment.has(key)) openOrderByEnrollment.set(key, order);
  }

  const dues = payable.map((entry) => {
    const payment = entry.payment;
    const courseId = payment.courseId?._id || payment.courseId || null;
    const key = enrollmentKey(courseId, payment.slotId, payment.sessionType);
    const openOrder = openOrderByEnrollment.get(key) || null;
    const { charge } = entry;

    return {
      courseId,
      courseName: payment.courseId?.name || "Course",
      courseCode: payment.courseId?.code || "",
      slotId: payment.slotId || null,
      sessionType: payment.sessionType || null,
      deliveryMode: payment.deliveryMode || null,
      amount: entry.amountDue,
      dueDate: entry.dueDate,
      status: paymentStatusOf(entry),
      isOverdue: entry.isOverdue,
      daysLate: entry.daysLate,
      daysUntilDue: entry.daysUntilDue,
      // The installment the student is about to pay, not the one already paid.
      // After a break on a fixed plan it skips the months that went by.
      installmentNo: charge.installmentNo,
      installmentTotal: entry.installmentTotal,
      installmentsPaid: entry.installmentNo,
      courseType: entry.courseType || "fixed",
      termMonths: entry.termMonths || null,
      planMonths: entry.planMonths || entry.installmentTotal,
      planEndsOn: planEndsOn(entry),
      monthsLeft:
        entry.courseType === "running" ? null : entry.installmentTotal - charge.installmentNo + 1,
      away: entry.away,
      seatReleaseAt: entry.awayAt
        ? new Date(new Date(entry.awayAt).getTime() + SEAT_HOLD_DAYS * DAY_MS)
        : null,
      rejoin: charge.rejoin
        ? {
            kind: charge.rejoin.kind,
            daysOff: charge.rejoin.daysOff,
            skippedInstallments: charge.rejoin.skippedInstallments,
          }
        : null,
      activeOrder: openOrder
        ? { ...serializeOrder(openOrder), transactionId: openOrder._id }
        : null,
    };
  });

  // Late but inside the grace window keeps access; only "overdue" blocks.
  const blocking = dues.filter((due) => due.status === "overdue");
  const welcomeBack = blocking.some(
    (due) => due.away || ["restart", "skip"].includes(due.rejoin?.kind)
  );
  const late = dues.filter((due) => due.isOverdue);
  const history = buildHistory(student);

  // Enrollments with nothing left to pay still belong on the page, so a student
  // who has cleared a course can see it as settled.
  const duesByCourse = new Set(
    [...dues, ...ended].map((due) => String(due.courseId))
  );
  const settled = (student.enrolledCourses || [])
    .filter((enrollment) => enrollment.active !== false && enrollment.status !== "discontinued")
    .filter((enrollment) => {
      const courseId = enrollment.courseId?._id || enrollment.courseId;
      return courseId && !duesByCourse.has(String(courseId));
    })
    .map((enrollment) => ({
      courseId: enrollment.courseId?._id || enrollment.courseId,
      courseName: enrollment.courseId?.name || "Course",
      courseCode: enrollment.courseId?.code || "",
      joinedAt: enrollment.joinedAt,
      progress: enrollment.progress || 0,
    }));

  return {
    asOf,
    accessRestricted: blocking.length > 0,
    graceDays: ACCESS_GRACE_DAYS,
    welcomeBack,
    message: !blocking.length
      ? "Course access is active."
      : welcomeBack
      ? "Pay this month's fee to restart your classes. Missed months aren't charged."
      : "Course access is restricted until the overdue installment is paid.",
    totals: {
      outstanding: dues.reduce((sum, due) => sum + Number(due.amount || 0), 0),
      overdueAmount: late.reduce((sum, due) => sum + Number(due.amount || 0), 0),
      overdueCount: late.length,
      duesCount: dues.length,
      totalPaid: history.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      nextDueDate: dues[0]?.dueDate || null,
    },
    dues,
    ended,
    settled,
    history,
  };
}

module.exports = { buildFeesSummary, serializeOrder };
