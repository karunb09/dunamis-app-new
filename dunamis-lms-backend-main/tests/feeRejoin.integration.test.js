"use strict";

// A learner who stops paying is never charged for months they could not attend
// ("buy and use"). Inside the 7-day grace nothing changes. After it:
// - running course, back after 30+ days: one month from the payment day;
// - running course, a shorter gap: the due date moves by the days classes were off;
// - fixed course: the plan's dates never move, missed months are skipped, and a
//   plan whose last month went by has nothing left to pay.
// Thirty days unpaid the enrollment goes "away" (off the class list, seat
// held); thirty more and the seat is released. Paying while away rejoins.
//
// Run with:  npm run test:integration

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.MAIL_HOST = "";
process.env.CASHFREE_CLIENT_ID = process.env.CASHFREE_CLIENT_ID || "test-client-id";
process.env.CASHFREE_CLIENT_SECRET = process.env.CASHFREE_CLIENT_SECRET || "test-client-secret";

const { startMemoryMongo, stopMemoryMongo, clearCollections } = require("./helpers/db");

const mongoose = require("mongoose");
const Assessment = require("../model/assessment.model");
const ClassRoster = require("../model/classRoster.model");
const Course = require("../model/course.model");
const CronRun = require("../model/cronRun.model");
const Slot = require("../model/slot.model");
const Student = require("../model/student.model");
const Teacher = require("../model/teacher.model");
const User = require("../model/user.model");
const AdminNotice = require("../model/adminNotice.model");
const {
  addOneIstMonth,
  aggregateOutstandingInstallments,
  buildPaymentAccessStatus,
  getOverdueInstallmentPayments,
  getPayableInstallments,
  hasLiveEnrollment,
  loadValidatedEnrollmentContext,
} = require("../services/enrollmentService");
const { buildFeesSummary } = require("../services/studentFees");
const {
  PLAN_ENDED_REASON,
  RELEASE_REASON,
  runEnrollmentLapse,
} = require("../services/enrollmentLapse");
const { heldSeatCounts, registerRosterMembership } = require("../utils/classRoster");
const PaymentTransaction = require("../model/paymentTransaction.model");
const { fulfillPaidTransaction } = require("../services/paymentService");
const { createInstallmentOrder } = require("../controller/studentPayments.controller");
const { recordCashInstallment } = require("../controller/payments.controller");
const cashfree = require("../utils/cashfreeClient");
const { COMMUNICATION_MATRIX, MATRIX_ROWS } = require("../utils/communicationMatrix");

const DAY_MS = 86400000;
const oid = () => new mongoose.Types.ObjectId();
const daysAgo = (n) => new Date(Date.now() - n * DAY_MS);
const daysAhead = (n) => new Date(Date.now() + n * DAY_MS);
const istDay = (date) => new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const drain = () => new Promise((resolve) => setTimeout(resolve, 80));

const mockRes = () => {
  const res = { statusCode: null, body: null };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  return res;
};

let seq = 0;
let adminUserId;

const payCash = async (body) => {
  const res = mockRes();
  await recordCashInstallment({ body, user: { userId: adminUserId } }, res);
  await drain();
  return res;
};

// One teacher, one recurring class, one learner on its roster with a pending
// installment due `dueDate`.
async function seed({
  courseType = "running",
  planMonths = 6,
  installmentNo = 1,
  dueDate,
  status = "in-progress",
  awayAt = null,
  memberStatus = "active",
  maxStudents = 4,
}) {
  seq += 1;
  const user = await User.create({
    name: { firstName: "Riya", lastName: `Learner${seq}` },
    password: "x",
    mobileNo: 9300000000 + seq,
    email: `rejoin${seq}@test.com`,
    accountType: "student",
  });
  const teacherUser = await User.create({
    name: { firstName: "Asha", lastName: `Teacher${seq}` },
    password: "x",
    mobileNo: 9400000000 + seq,
    email: `rejoin-teacher${seq}@test.com`,
    accountType: "teacher",
  });
  const teacher = await Teacher.create({ userId: teacherUser._id, teacherDetail: oid() });

  const course = await Course.create({
    name: `Guitar ${seq}`,
    code: `GTR${seq}`,
    mode: "online",
    courseType,
    ...(courseType === "fixed"
      ? { startDate: daysAgo(400), endDate: daysAhead(400) }
      : {}),
    teacher: [teacher._id],
    price: [
      {
        sessionType: "standard",
        monthlyFee: 2000,
        fullPayment: 2000 * planMonths,
        installments: planMonths,
        tenurePlans: [
          { months: planMonths, monthlyFee: 2000, fullPayment: 2000 * planMonths, isActive: true },
        ],
      },
    ],
  });

  const parentAvailabilityId = oid();
  const slot = await Slot.create({
    courseId: course._id,
    date: daysAhead(2),
    startTime: "10:00",
    endTime: "11:00",
    createdBy: teacher._id,
    slotType: "enrolled",
    sessionType: "standard",
    maxStudents,
    parentAvailabilityId,
  });

  const student = await Student.create({
    userId: user._id,
    enrolledCourses: [
      { courseId: course._id, slotId: slot._id, joinedAt: daysAgo(200), status, awayAt },
    ],
    payments: [
      {
        courseId: course._id,
        slotId: slot._id,
        teacherId: teacher._id,
        parentAvailabilityId,
        sessionType: "standard",
        deliveryMode: "online",
        amount: 2000,
        installmentAmount: 2000,
        PaymentStatus: "completed",
        paymentType: "Installment",
        planType: "monthly",
        planMonths,
        courseType,
        installmentNo,
        installmentTotal: planMonths,
        dueDate,
        monthlyPaymentStatus: "pending",
        feeStatus: "Paid",
        paidAt: daysAgo(200),
      },
    ],
  });

  await ClassRoster.create({
    teacherId: teacher._id,
    courseId: course._id,
    parentAvailabilityId,
    sessionType: "standard",
    startTime: "10:00",
    endTime: "11:00",
    recurringDays: ["monday", "thursday"],
    maxStudents,
    students: [{ studentId: student._id, status: memberStatus }],
  });

  return { user, teacher, course, slot, student, parentAvailabilityId };
}

const loadStudent = (id) =>
  Student.findById(id)
    .populate("payments.courseId", "name code")
    .populate("enrolledCourses.courseId", "name code mode");

const latestPayment = (student) =>
  [...student.payments].sort((a, b) => b.installmentNo - a.installmentNo)[0];

const memberStatus = async (studentId) => {
  const roster = await ClassRoster.findOne({ "students.studentId": studentId }).lean();
  return roster.students.find((m) => String(m.studentId) === String(studentId)).status;
};

before(startMemoryMongo);
after(stopMemoryMongo);
beforeEach(async () => {
  await clearCollections();
  const admin = await User.create({
    name: { firstName: "Admin", lastName: "Desk" },
    password: "x",
    mobileNo: 9500000000 + seq,
    email: `rejoin-admin${seq}@test.com`,
    accountType: "superadmin",
  });
  adminUserId = admin._id;
});

test("inside the grace week a late payment keeps the billing day", async () => {
  const dueDate = daysAgo(5);
  const { student } = await seed({ dueDate });
  const [entry] = getPayableInstallments(await loadStudent(student._id));

  assert.equal(entry.charge.rejoin, null);
  assert.equal(entry.charge.installmentNo, 2);
  assert.equal(entry.charge.dueDate.getTime(), dueDate.getTime());
});

test("running course, back after three months: one month's fee, billing restarts on the payment day", async () => {
  const { student, course } = await seed({ dueDate: daysAgo(90), installmentNo: 2 });

  const summary = await buildFeesSummary(await loadStudent(student._id));
  assert.equal(summary.dues.length, 1);
  assert.equal(summary.totals.outstanding, 2000, "one month, not three");
  assert.equal(summary.dues[0].rejoin.kind, "restart");
  assert.equal(summary.welcomeBack, true);
  assert.match(summary.message, /restart your classes/);

  const res = await payCash({ studentId: student._id, courseId: course._id, amount: 2000 });
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));

  const after = await loadStudent(student._id);
  const paid = latestPayment(after);
  assert.equal(paid.installmentNo, 3);
  assert.equal(istDay(paid.dueDate), istDay(addOneIstMonth(new Date())), "a month from today");
  assert.equal(paid.dueDateAdjustments.length, 1);
  assert.match(paid.dueDateAdjustments[0].reason, /^Back after 90 days/);
  assert.equal(buildPaymentAccessStatus(after).accessRestricted, false);
});

test("running course, 15 days late: the billing day moves by the 8 days classes were off", async () => {
  const dueDate = daysAgo(15);
  const { student, course } = await seed({ dueDate });

  const [entry] = getPayableInstallments(await loadStudent(student._id));
  assert.equal(entry.charge.rejoin.kind, "shift");
  assert.equal(entry.charge.rejoin.daysOff, 8);

  const res = await payCash({ studentId: student._id, courseId: course._id, amount: 2000 });
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));

  const paid = latestPayment(await loadStudent(student._id));
  assert.equal(
    istDay(paid.dueDate),
    istDay(addOneIstMonth(new Date(dueDate.getTime() + 8 * DAY_MS)))
  );
  assert.match(paid.dueDateAdjustments[0].reason, /billing day moved by 8 days/);
});

test("fixed course, back after a break: missed months are skipped and the plan still ends on time", async () => {
  const dueDate = daysAgo(70);
  const { student, course } = await seed({ courseType: "fixed", dueDate, installmentNo: 2 });
  const twoMonthsOn = addOneIstMonth(addOneIstMonth(dueDate));

  const summary = await buildFeesSummary(await loadStudent(student._id));
  const [due] = summary.dues;
  assert.equal(due.installmentNo, 5, "installments 3 and 4 skipped");
  assert.equal(due.rejoin.kind, "skip");
  assert.equal(due.rejoin.skippedInstallments, 2);
  assert.equal(due.monthsLeft, 2);
  assert.equal(istDay(due.planEndsOn), istDay(addOneIstMonth(addOneIstMonth(twoMonthsOn))));
  assert.equal(summary.totals.outstanding, 2000);

  const res = await payCash({ studentId: student._id, courseId: course._id, amount: 2000 });
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));
  assert.equal(res.body.installmentNo, 5);

  const paid = latestPayment(await loadStudent(student._id));
  assert.equal(paid.installmentNo, 5);
  assert.equal(istDay(paid.dueDate), istDay(addOneIstMonth(twoMonthsOn)), "schedule unchanged");
  assert.match(paid.dueDateAdjustments[0].reason, /2 missed months not charged/);
});

test("a fixed plan whose last month went by unpaid has nothing to pay and doesn't lock the portal", async () => {
  const { student, course } = await seed({
    courseType: "fixed",
    planMonths: 3,
    installmentNo: 1,
    dueDate: daysAgo(100),
  });
  const loaded = await loadStudent(student._id);

  assert.equal(getPayableInstallments(loaded).length, 0);
  assert.equal(buildPaymentAccessStatus(loaded).accessRestricted, false);

  const summary = await buildFeesSummary(loaded);
  assert.equal(summary.dues.length, 0);
  assert.equal(summary.ended.length, 1);
  assert.equal(String(summary.ended[0].courseId), String(course._id));
  assert.equal(summary.settled.length, 0, "an unpaid ended plan is not 'settled'");

  const res = await payCash({ studentId: student._id, courseId: course._id, amount: 2000 });
  assert.equal(res.statusCode, 400);
});

test("a fixed plan that ended unpaid is closed at the next run, so the course can be bought again", async () => {
  const { student, course } = await seed({
    courseType: "fixed",
    planMonths: 3,
    installmentNo: 1,
    dueDate: daysAgo(100),
  });
  // The job first ran today: the away clock hasn't started, but there is nothing
  // left to pay for and no seat worth holding.
  await CronRun.create({ name: "enrollmentLapse" });

  const preview = await runEnrollmentLapse({ dryRun: true });
  assert.deepEqual(preview.map((a) => a.action), ["ended"]);
  assert.equal(hasLiveEnrollment(await loadStudent(student._id), course._id), true, "a trial run writes nothing");

  await runEnrollmentLapse();

  const after = await loadStudent(student._id);
  assert.equal(after.enrolledCourses[0].status, "discontinued");
  assert.equal(after.payments[0].writtenOffReason, PLAN_ENDED_REASON);
  assert.equal(await memberStatus(student._id), "removed");
  assert.equal(hasLiveEnrollment(after, course._id), false);

  const notices = await AdminNotice.find({}).lean();
  assert.ok(notices.some((notice) => /plan has ended/.test(notice.title)), "the learner is told");
  assert.equal(notices.some((notice) => /We miss you/.test(notice.title)), false);

  const summary = await buildFeesSummary(after);
  assert.equal(summary.settled.length, 0, "a closed enrollment is not 'fully paid'");

  assert.deepEqual(await runEnrollmentLapse(), [], "closed once");
});

test("an away learner whose plan ends is closed without waiting out the seat hold", async () => {
  const { student } = await seed({
    courseType: "fixed",
    planMonths: 3,
    installmentNo: 1,
    dueDate: daysAgo(64),
    status: "away",
    awayAt: daysAgo(5),
    memberStatus: "paused",
  });

  const actions = await runEnrollmentLapse({ liveSince: daysAgo(100) });

  assert.deepEqual(actions.map((a) => a.action), ["ended"]);
  assert.equal(await memberStatus(student._id), "removed");
});

test("a learner missing only the plan's last month is not sent away days before it ends", async () => {
  // 30 days late can be a day short of the plan's end, or just past it,
  // depending on the month. Either way the learner hears once, not twice.
  const dueDate = new Date("2026-07-01T06:00:00.000Z");
  const { student } = await seed({ courseType: "fixed", planMonths: 3, installmentNo: 2, dueDate });
  const run = (at) => runEnrollmentLapse({ now: new Date(at), liveSince: daysAgo(900), dryRun: true });

  assert.deepEqual(await run("2026-07-31T07:00:00.000Z"), [], "30 days late, one day left");
  assert.deepEqual((await run("2026-08-01T07:00:00.000Z")).map((a) => a.action), ["ended"]);
  assert.ok(student);
});

test("30 days unpaid: away, off the class list, out of the dues total, still payable", async () => {
  const { student } = await seed({ dueDate: daysAgo(35) });

  const actions = await runEnrollmentLapse({ liveSince: daysAgo(100) });
  assert.deepEqual(actions.map((a) => a.action), ["away"]);

  const after = await loadStudent(student._id);
  assert.equal(after.enrolledCourses[0].status, "away");
  assert.ok(after.enrolledCourses[0].awayAt);
  assert.equal(await memberStatus(student._id), "paused");

  const owed = await aggregateOutstandingInstallments();
  assert.equal(owed.total[0]?.count || 0, 0);
  assert.equal(getOverdueInstallmentPayments(after).length, 0, "JS and Mongo agree");

  const away = await aggregateOutstandingInstallments({ away: true });
  assert.equal(away.total[0].count, 1);
  assert.equal(
    istDay(away.rows[0].seatReleaseAt),
    istDay(new Date(after.enrolledCourses[0].awayAt.getTime() + 30 * DAY_MS))
  );

  assert.equal(getPayableInstallments(after).length, 1);
  assert.ok(await AdminNotice.exists({ title: /We miss you/ }), "learner is told");

  assert.deepEqual(await runEnrollmentLapse({ liveSince: daysAgo(100) }), [], "idempotent");
});

test("rollout: the away clock starts when the job first ran, not at the old due date", async () => {
  await seed({ dueDate: daysAgo(200) });

  assert.deepEqual(await runEnrollmentLapse(), [], "job never ran: nothing happens");

  await CronRun.create({ name: "enrollmentLapse" });
  assert.deepEqual(await runEnrollmentLapse(), [], "just shipped: clock starts today");

  assert.deepEqual(await runEnrollmentLapse({ liveSince: daysAgo(10) }), []);
  const actions = await runEnrollmentLapse({ liveSince: daysAgo(31), dryRun: true });
  assert.deepEqual(actions.map((a) => a.action), ["away"]);
  const unchanged = await Student.findOne().lean();
  assert.equal(unchanged.enrolledCourses[0].status, "in-progress", "dry run writes nothing");
});

test("30 days away: the seat is released and the unpaid month written off", async () => {
  const { student } = await seed({
    dueDate: daysAgo(65),
    status: "away",
    awayAt: daysAgo(31),
    memberStatus: "paused",
  });

  const actions = await runEnrollmentLapse({ liveSince: daysAgo(100) });
  assert.deepEqual(actions.map((a) => a.action), ["release"]);

  const after = await Student.findById(student._id).lean();
  assert.equal(after.enrolledCourses[0].status, "discontinued");
  assert.equal(after.payments[0].writtenOffReason, RELEASE_REASON);
  assert.equal(after.payments[0].monthlyPaymentStatus, "completed");
  assert.equal(await memberStatus(student._id), "removed");

  const away = await aggregateOutstandingInstallments({ away: true });
  assert.equal(away.total[0]?.count || 0, 0);
});

test("paying while away rejoins the same batch and credits the time off", async () => {
  const { student, course, teacher } = await seed({
    dueDate: daysAgo(40),
    status: "away",
    awayAt: daysAgo(5),
    memberStatus: "paused",
  });
  const assessmentDue = daysAhead(10);
  await Assessment.create({
    studentId: student._id,
    courseId: course._id,
    teacherId: teacher._id,
    dueDate: assessmentDue,
    status: "Pending",
  });

  const res = await payCash({ studentId: student._id, courseId: course._id, amount: 2000 });
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));

  const after = await Student.findById(student._id).lean();
  assert.equal(after.enrolledCourses[0].status, "in-progress");
  assert.equal(after.enrolledCourses[0].awayAt, null);
  assert.equal(after.enrolledCourses[0].pausedDaysTotal, 33, "40 days late less the grace week");
  assert.equal(await memberStatus(student._id), "active");

  const assessment = await Assessment.findOne({ studentId: student._id }).lean();
  assert.equal(assessment.dueDate.getTime(), assessmentDue.getTime() + 33 * DAY_MS);
});

test("paying online while away does the same as cash", async (t) => {
  const { user, student, course } = await seed({
    dueDate: daysAgo(40),
    status: "away",
    awayAt: daysAgo(5),
    memberStatus: "paused",
  });
  t.mock.method(cashfree, "createCashfreeOrder", async () => ({
    cf_order_id: 1,
    payment_session_id: "session",
    order_status: "ACTIVE",
    order_expiry_time: daysAhead(1).toISOString(),
  }));

  const res = mockRes();
  await createInstallmentOrder(
    {
      user: { accountType: "student", userId: String(user._id) },
      body: { courseId: String(course._id) },
    },
    res
  );
  assert.equal(res.statusCode, 200, res.body?.message);
  assert.equal(res.body.order.amount, 2000, "one month");

  await PaymentTransaction.updateOne(
    { _id: res.body.transactionId },
    { status: "paid", paidAt: new Date() }
  );
  const result = await fulfillPaidTransaction(res.body.transactionId);
  await drain();
  assert.equal(result.fulfilled, true, result.error);

  const after = await loadStudent(student._id);
  assert.equal(after.enrolledCourses[0].status, "in-progress");
  assert.equal(after.enrolledCourses[0].pausedDaysTotal, 33);
  assert.equal(await memberStatus(student._id), "active");
  assert.equal(
    istDay(latestPayment(after).dueDate),
    istDay(addOneIstMonth(new Date())),
    "a month from today"
  );
});

test("a learner moved to another instructor leaves and rejoins the class they are in now", async () => {
  const { student, course, parentAvailabilityId } = await seed({ dueDate: daysAgo(35) });
  // The payment still names the first instructor; the seat is with the new one.
  await ClassRoster.updateOne({ parentAvailabilityId }, { $set: { teacherId: oid() } });

  await runEnrollmentLapse({ liveSince: daysAgo(100) });
  assert.equal(await memberStatus(student._id), "paused");

  const res = await payCash({ studentId: student._id, courseId: course._id, amount: 2000 });
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));
  assert.equal(await memberStatus(student._id), "active");

  await Student.updateOne(
    { _id: student._id },
    { $set: { "enrolledCourses.0.status": "away", "enrolledCourses.0.awayAt": daysAgo(31) } }
  );
  await Student.updateOne(
    { _id: student._id, "payments.installmentNo": 2 },
    { $set: { "payments.$.dueDate": daysAgo(65) } }
  );
  await runEnrollmentLapse({ liveSince: daysAgo(100) });
  assert.equal(await memberStatus(student._id), "removed");
});

test("a learner whose seat was released can buy the same batch again", async () => {
  const { student, course, teacher, slot, parentAvailabilityId } = await seed({
    dueDate: daysAgo(65),
    status: "away",
    awayAt: daysAgo(31),
    memberStatus: "paused",
  });
  await runEnrollmentLapse({ liveSince: daysAgo(100) });
  assert.equal(await memberStatus(student._id), "removed");

  const roster = await registerRosterMembership({
    _id: oid(),
    studentId: student._id,
    teacherId: teacher._id,
    courseId: course._id,
    slotId: slot._id,
    parentAvailabilityId,
    sessionType: "standard",
    installmentNo: 1,
  });

  assert.equal(roster.students.length, 1);
  assert.equal(roster.students[0].status, "active");
});

test("an admin extending the due date brings an away learner back", async () => {
  const { student } = await seed({
    dueDate: daysAgo(3),
    status: "away",
    awayAt: daysAgo(4),
    memberStatus: "paused",
  });

  const actions = await runEnrollmentLapse({ liveSince: daysAgo(100) });
  assert.deepEqual(actions.map((a) => a.action), ["back"]);

  const after = await Student.findById(student._id).lean();
  assert.equal(after.enrolledCourses[0].status, "in-progress");
  assert.equal(await memberStatus(student._id), "active");
});

test("a paused or away learner keeps their seat: the class is full to newcomers", async () => {
  const { slot, course, teacher, parentAvailabilityId } = await seed({
    dueDate: daysAgo(35),
    status: "away",
    awayAt: daysAgo(1),
    memberStatus: "paused",
    maxStudents: 1,
  });

  const held = await heldSeatCounts([parentAvailabilityId]);
  assert.equal(held.get(String(parentAvailabilityId)), 1);

  const context = await loadValidatedEnrollmentContext({
    courseId: String(course._id),
    teacherId: String(teacher._id),
    slotId: String(slot._id),
    sessionType: "standard",
    deliveryMode: "online",
  });
  assert.equal(context.error?.message, "Selected slot is already full");

  await assert.rejects(
    registerRosterMembership({
      _id: oid(),
      studentId: oid(),
      teacherId: teacher._id,
      courseId: course._id,
      slotId: slot._id,
      parentAvailabilityId,
      sessionType: "standard",
    }),
    /full/
  );
});

test("the away and seat-released messages are rows of the communication matrix", () => {
  for (const event of ["learnerAway", "seatReleased"]) {
    assert.ok(COMMUNICATION_MATRIX[event], event);
    assert.ok(MATRIX_ROWS.some((row) => row.event === event), event);
  }
});
